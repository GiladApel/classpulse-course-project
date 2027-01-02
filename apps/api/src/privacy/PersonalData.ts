import type { UserRepository } from '../admin/types.js';
import type { UserAdminService } from '../admin/UserAdminService.js';
import type { Clock } from '../infra/Clock.js';
import type { ExportOutput } from '../infra/export/SpreadsheetExporter.js';
import { DomainError, NotFoundError } from '../shared/errors.js';
import type { PersonalDataStore } from './types.js';

/** What the file leaves out, and says so. */
export const LEFT_OUT = ['הצעת הציון של ה-AI למטלה שהוגשה: טיוטה שרק צוות הקורס רואה. אפשר לבקש אותה מהמרצה.', 'תמונות כיתה: נמחקות יממה אחרי השיעור ואינן מקושרות לשם.', 'קובצי ההגשות: שמותיהם כאן, והקבצים עצמם בדף המטלה.'];

/** A person's rights over their data (FR-EV-03): a copy for themselves, and deletion by an admin at their request. */
export class PersonalData {
  constructor(
    private readonly store: PersonalDataStore,
    private readonly users: Pick<UserRepository, 'get' | 'activity'>,
    private readonly admins: Pick<UserAdminService, 'isAdmin'>,
    private readonly clock: Clock,
  ) {}

  async copy(userId: string): Promise<ExportOutput> {
    const user = await this.users.get(userId);
    if (!user) throw new NotFoundError('User');
    const { name, email, studentNumber, role } = user;
    const file = { createdAt: this.clock.now().toISOString(), account: { name, email, studentNumber, role }, ...(await this.store.collect(user)), leftOut: LEFT_OUT };
    return { kind: 'file', filename: 'classpulse-my-data.json', contentType: 'application/json; charset=utf-8', data: Buffer.from(JSON.stringify(file, null, 2)) };
  }

  /** What stays says nothing about a person: a poll's totals, the number of hand-ins, a question's votes. */
  async erase(actorId: string, userId: string): Promise<number> {
    if (actorId === userId) throw new DomainError('OWN_ACCOUNT', 'אי אפשר למחוק את המשתמש של עצמך');
    const user = await this.users.get(userId);
    if (!user) throw new NotFoundError('User');
    if (this.admins.isAdmin(user.email)) throw new DomainError('ADMIN_USER', 'אי אפשר למחוק מנהל');
    const { courses, departments } = await this.users.activity(userId);
    if (courses + departments > 0) throw new DomainError('USER_TEACHES', 'המשתמש מלמד או מתרגל קורס, או עומד בראש מחלקה. קודם מעבירים את התפקיד, ואז מוחקים.');
    return this.store.erase(user);
  }
}
