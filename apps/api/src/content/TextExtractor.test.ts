import { describe, expect, it } from 'vitest';
import { minimalPdf } from '../test/fixtures.js';
import { TextExtractor } from './TextExtractor.js';

const file = (filename: string, data: string | Buffer, mimeType = 'application/octet-stream') => ({ filename, data: Buffer.from(data), mimeType });
const LONG = 'טקסט ארוך מספיק כדי שיהיה מה לבדוק';
const refusal = (f: ReturnType<typeof file>) => new TextExtractor().extract(f).then(() => 'read', (e) => [e.code, e.message]);

describe('TextExtractor: what can be read', () => {
  it('knows a readable file by its name, whatever the case', () => {
    expect(['a.pdf', 'A.PDF', 'Main.java', 'notes.v2.md'].map(TextExtractor.reads)).toEqual([true, true, true, true]);
    expect(['photo.png', 'all.zip', 'java', 'pdf.zip', ''].map(TextExtractor.reads)).toEqual([false, false, true, false, false]);
  });

  it('tells code from prose, so that a renamed variable does not hide a copy', async () => {
    const kind = async (name: string) => (await new TextExtractor().extract(file(name, LONG))).kind;
    expect(await Promise.all(['a.java', 'A.PY', 'a.txt', 'a.md'].map(kind))).toEqual(['code', 'code', 'prose', 'prose']);
    expect((await new TextExtractor().extract(file('a.pdf', minimalPdf('Strategy pattern homework answer')))).kind).toBe('prose');
  });

  it('reads a PDF by its type when the name does not say so', async () => {
    const pdf = file('homework', minimalPdf('Strategy pattern homework answer'), 'application/pdf');
    expect((await new TextExtractor().extract(pdf)).text).toContain('Strategy pattern');
    expect((await new TextExtractor().pages(pdf)).join()).toContain('Strategy pattern');
  });

  it('refuses what it cannot read, and says what to hand in instead', async () => {
    expect(await refusal(file('photo.png', LONG))).toEqual(['UNSUPPORTED_FILE', expect.stringContaining('PDF או קובץ טקסט')]);
    expect(await refusal(file('broken.pdf', LONG))).toEqual(['UNREADABLE_FILE', expect.stringContaining('לא הצלחנו לקרוא')]);
    expect(await refusal(file('a.txt', `  ${'x'.repeat(19)}\u0000\n`))).toEqual(['EMPTY_FILE', expect.stringContaining('PDF סרוק')]);
    expect(await refusal(file('a.txt', 'x'.repeat(20)))).toBe('read');
  });

  it('gives a text file as one page, and nothing for a file without text', async () => {
    const pages = (f: ReturnType<typeof file>) => new TextExtractor().pages(f);
    expect(await pages(file('a.MD', LONG))).toEqual([LONG]);
    expect(await pages(file('photo.png', LONG))).toEqual([]);
    expect(await pages(file('broken.pdf', LONG))).toEqual([]);
  });
});
