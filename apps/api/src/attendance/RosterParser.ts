import { inflateRawSync } from 'node:zlib';
import * as XLSX from 'xlsx';
import { DomainError } from '../shared/errors.js';

/** A roster row has an email, a student ID or both; students are matched by the email they sign in with. */
export interface RosterRow {
  email: string;
  /** '' when the lecturer gave no ID. */
  studentNumber: string;
  name: string;
}

export interface SkippedRow {
  /** 1-based, as the lecturer sees it in the file. */
  line: number;
  text: string;
  reason: 'NO_EMAIL_OR_ID' | 'BAD_EMAIL' | 'DUPLICATE' | 'ASSISTANT';
}

export interface RosterParseResult {
  rows: RosterRow[];
  skipped: SkippedRow[];
}

// Student IDs are 9 digits (onboarding enforces it). Excel stores them as numbers and drops leading zeros,
// so 5-8 digit cells are padded back to 9.
const ID_CELL = /^\d{5,9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME = 80;
const MAX_EMAIL = 120;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const isEmail = (email: string) => email.length <= MAX_EMAIL && EMAIL.test(email);

// .xlsx is a zip ("PK"), legacy .xls an OLE file. Anything else is text.
const isSpreadsheet = (b: Buffer) =>
  (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0);

/** A sheet of 1,000 students unpacks to less than 1 MB. */
const MAX_UNPACKED_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 5000;

/**
 * An .xlsx is a zip, and half a megabyte of it can unpack to gigabytes that end the process. So every part is unpacked
 * here first, with a limit, whatever size the file says it has.
 */
function refuseZipBomb(zip: Buffer): void {
  let left = MAX_UNPACKED_BYTES;
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06'));
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const [method, packed, name, extra, comment, local] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    left -= method === 8 ? inflateRawSync(zip.subarray(start, start + packed), { maxOutputLength: Math.max(1, left) }).length : packed;
    if (left < 0) throw new RangeError('the unpacked file is too large');
    at += 46 + name + extra + comment;
  }
}

/** Excel's "CSV UTF-8" is UTF-8; its plain "CSV" on a Hebrew Windows is Windows-1255. */
function decodeText(b: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('windows-1255').decode(b);
  }
}

/**
 * Reads a course roster from a pasted list, CSV/TSV or an Excel sheet: one student per row, email, ID and name in any order.
 * `assistants` are the emails and IDs of the course's assistants, whose rows are skipped.
 */
export class RosterParser {
  fromText(text: string, assistants?: Set<string>): RosterParseResult {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/);
    return this.fromRows(lines.map((line) => this.cells(line)), assistants);
  }

  /** The first sheet of an .xlsx/.xls file, or a CSV/text file. */
  fromFile(data: Buffer, assistants?: Set<string>): RosterParseResult {
    if (!isSpreadsheet(data)) return this.fromText(decodeText(data), assistants);
    let book: XLSX.WorkBook;
    try {
      if (data[0] === 0x50) refuseZipBomb(data);
      book = XLSX.read(data, { type: 'buffer', raw: false, sheets: 0, sheetRows: MAX_ROWS });
    } catch {
      throw new DomainError('UNREADABLE_FILE', 'לא הצלחנו לקרוא את הקובץ. שמרו אותו כ-CSV ונסו שוב');
    }
    const sheet = book.Sheets[book.SheetNames[0]];
    if (!sheet) return { rows: [], skipped: [] };
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: true, defval: '' });
    return this.fromRows(rows.map((r) => r.map((c) => String(c ?? '').trim())), assistants);
  }

  fromRows(rows: string[][], assistants = new Set<string>()): RosterParseResult {
    const result: RosterParseResult = { rows: [], skipped: [] };
    const seen = new Set<string>();
    rows.forEach((cells, i) => {
      const filled = cells.map((c) => c.trim()).filter(Boolean);
      if (filled.length === 0) return;
      const text = filled.join(' ');
      const idCell = filled.find((c) => ID_CELL.test(c));
      const emailCell = filled.find((c) => c.includes('@'));
      if (emailCell !== undefined && !isEmail(emailCell)) {
        result.skipped.push({ line: i + 1, text, reason: 'BAD_EMAIL' });
        return;
      }
      if (!idCell && !emailCell) {
        // A header row ("מייל, ת.ז., שם") is expected and not worth reporting.
        if (i > 0 || filled.some((c) => /\d/.test(c))) result.skipped.push({ line: i + 1, text, reason: 'NO_EMAIL_OR_ID' });
        return;
      }
      const email = emailCell ? normalizeEmail(emailCell) : '';
      const studentNumber = idCell ? idCell.padStart(9, '0') : '';
      if (assistants.has(email) || assistants.has(studentNumber)) {
        result.skipped.push({ line: i + 1, text, reason: 'ASSISTANT' });
        return;
      }
      const keys = [email && `e:${email}`, studentNumber && `n:${studentNumber}`].filter(Boolean);
      if (keys.some((k) => seen.has(k))) {
        result.skipped.push({ line: i + 1, text, reason: 'DUPLICATE' });
        return;
      }
      keys.forEach((k) => seen.add(k));
      const name = filled
        .filter((c) => c !== idCell && c !== emailCell && !/^\d+$/.test(c))
        .join(' ')
        .slice(0, MAX_NAME);
      result.rows.push({ email, studentNumber, name });
    });
    return result;
  }

  /**
   * Splits a pasted or CSV line on tab, comma or semicolon. A line with none of them is space-separated:
   * the email and the ID are single words, and the other words are the name.
   */
  private cells(line: string): string[] {
    // A quoted CSV field with a comma inside ("Cohen, Dana") splits in two; both halves stay in the name.
    const unquoted = (c: string) => c.replace(/"/g, '').trim();
    if (/[\t,;]/.test(line)) return line.split(/[\t,;]/).map(unquoted);
    const words = line.trim().split(/\s+/);
    const keys = words.filter((w) => w.includes('@') || ID_CELL.test(w));
    return [...keys, words.filter((w) => !keys.includes(w)).join(' ')];
  }
}
