import { learningEvents } from '../events/learningEvents.js';
import type { Clock } from '../infra/Clock.js';
import { KeyedLock } from '../infra/KeyedLock.js';
import { DomainError, NotFoundError } from '../shared/errors.js';
import type { CheckInContext, CheckInRule } from './CheckInRule.js';
import type { AttendanceRepository } from './repositories.js';
import type { AttendanceRecord, Session } from './types.js';

export class CheckInRejected extends DomainError {}

export interface CheckInOutcome {
  record: AttendanceRecord;
  alreadyCheckedIn: boolean;
}

export class AttendanceService {
  /** Removing and approving read the record and then write it, so they run one at a time per student and lesson. */
  private readonly changes = new KeyedLock();

  constructor(
    private readonly baseRules: CheckInRule[],
    private readonly repo: AttendanceRepository,
    private readonly clock: Clock,
  ) {}

  /** Chain of Responsibility: the first reject stops the check-in. */
  async checkIn(ctx: CheckInContext): Promise<CheckInOutcome> {
    for (const rule of this.baseRules) {
      const result = await rule.check(ctx);
      if (result.kind === 'reject') {
        if (result.code === 'ALREADY_CHECKED_IN' && result.data?.recordId) {
          return { record: await this.mustGet(result.data.recordId), alreadyCheckedIn: true };
        }
        throw new CheckInRejected(result.code, result.message ?? result.code);
      }
    }

    try {
      const record = await this.createRecord({
        sessionId: ctx.session.id,
        studentId: ctx.studentId,
        studentNumber: ctx.studentNumber,
        studentName: ctx.studentName,
        deviceId: ctx.deviceId,
        method: 'qr',
        note: '',
      });
      return { record, alreadyCheckedIn: false };
    } catch (e) {
      // Two concurrent scans by the same student: the DB unique index wins, return the first record.
      const existing = await this.repo.findBySessionAndStudentNumber(ctx.session.id, ctx.studentNumber);
      if (existing) return { record: existing, alreadyCheckedIn: true };
      throw e;
    }
  }

  async manualApprove(session: Session, studentNumber: string, studentName: string, note: string): Promise<AttendanceRecord> {
    if (!studentNumber.trim() || !studentName.trim()) throw new DomainError('MISSING_STUDENT', 'צריך מספר סטודנט ושם');
    return this.changes.run(`${session.id}:${studentNumber}`, async () => {
      const existing = await this.repo.findBySessionAndStudentNumber(session.id, studentNumber);
      if (existing && existing.status !== 'removed') return existing;
      if (existing) return this.repo.updateWithEvent(existing.id, { status: 'present', method: 'manual', note }, learningEvents.checkedIn(existing, this.clock.now()));
      return this.createRecord({ sessionId: session.id, studentNumber, studentName, deviceId: '', method: 'manual', note });
    });
  }

  private createRecord(data: Omit<AttendanceRecord, 'id' | 'checkedInAt' | 'status'>): Promise<AttendanceRecord> {
    const now = this.clock.now();
    return this.repo.createWithEvent({ ...data, checkedInAt: now, status: 'present' }, learningEvents.checkedIn(data, now));
  }

  async remove(recordId: string, reason: string): Promise<AttendanceRecord> {
    const { sessionId, studentNumber } = await this.mustGet(recordId);
    return this.changes.run(`${sessionId}:${studentNumber}`, async () => {
      const record = await this.mustGet(recordId);
      const change = { status: 'removed' as const, note: reason };
      // Removing twice only changes the note: the check-in is already taken back.
      if (record.status === 'removed') return this.repo.update(recordId, change);
      return this.repo.updateWithEvent(recordId, change, learningEvents.removed(record, this.clock.now()));
    });
  }

  /** Marks a record for lecturer review (e.g. failed challenge). Removed records stay removed. */
  async flag(recordId: string, reason: string): Promise<AttendanceRecord> {
    const record = await this.mustGet(recordId);
    if (record.status === 'removed') return record;
    return this.repo.update(recordId, { status: 'flagged', note: reason });
  }

  /** Lecturer reviewed a flagged record and keeps it. */
  async confirm(recordId: string): Promise<AttendanceRecord> {
    const record = await this.mustGet(recordId);
    if (record.status !== 'flagged') return record;
    return this.repo.update(recordId, { status: 'present', note: '' });
  }

  async presentCount(sessionId: string): Promise<number> {
    return (await this.repo.listBySession(sessionId)).filter((r) => r.status !== 'removed').length;
  }

  /** Backchannel and polls are open to students checked in to the session (and not removed). */
  async requireParticipant(sessionId: string, studentNumber: string): Promise<AttendanceRecord> {
    const record = await this.repo.findBySessionAndStudentNumber(sessionId, studentNumber);
    if (!record || record.status === 'removed') throw new DomainError('NOT_CHECKED_IN', 'יש לסמן נוכחות בשיעור הזה קודם');
    return record;
  }

  async get(recordId: string): Promise<AttendanceRecord> {
    return this.mustGet(recordId);
  }

  listForSession(sessionId: string): Promise<AttendanceRecord[]> {
    return this.repo.listBySession(sessionId);
  }

  private async mustGet(id: string): Promise<AttendanceRecord> {
    const record = await this.repo.get(id);
    if (!record) throw new NotFoundError('Attendance record');
    return record;
  }
}
