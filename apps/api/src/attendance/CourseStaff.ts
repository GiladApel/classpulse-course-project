import type { ManagedUser, UserRepository } from '../admin/types.js';
import type { AssignmentRepository, SubmissionRepository } from '../content/repositories.js';
import { KeyedLock } from '../infra/KeyedLock.js';
import { ConflictError, DomainError, NotFoundError } from '../shared/errors.js';
import type { CourseRepository, EnrollmentRepository } from './repositories.js';
import { normalizeEmail } from './RosterParser.js';
import type { Course } from './types.js';

export interface StaffMember {
  id: string;
  name: string;
  email: string;
}

const MAX_ASSISTANTS = 20;

/** The lecturer of a course or one of its teaching assistants: whoever runs its lessons and sees its students. */
export const isStaff = (course: Pick<Course, 'lecturerId' | 'assistantIds'>, userId: string): boolean => course.lecturerId === userId || course.assistantIds.includes(userId);

/**
 * A course's teaching assistants (FR-IN-01). An assistant does in this course what the lecturer does, except deleting it
 * and changing its staff. It is a right in one course and not a role, so nothing else opens to them.
 */
export class CourseStaff {
  private readonly lock = new KeyedLock();

  constructor(
    private readonly courses: Pick<CourseRepository, 'get' | 'update' | 'listByStaff'>,
    private readonly users: Pick<UserRepository, 'get' | 'findByEmail'>,
    private readonly enrollments: Pick<EnrollmentRepository, 'findByCourseAndStudent' | 'findByCourseAndEmail'>,
    private readonly assignments: Pick<AssignmentRepository, 'listByCourse'>,
    private readonly submissions: Pick<SubmissionRepository, 'findByAssignmentAndStudent'>,
  ) {}

  async assistants(course: Course): Promise<StaffMember[]> {
    const users = await Promise.all(course.assistantIds.map((id) => this.users.get(id)));
    return users.flatMap((u) => (u ? [{ id: u.id, name: u.name, email: u.email }] : [])).sort((a, b) => a.name.localeCompare(b.name, 'he'));
  }

  /** The assistant must have signed in once: the right is given to an account, and not to whoever claims an email later. */
  async add(course: Course, email: string): Promise<StaffMember> {
    const user = await this.users.findByEmail(normalizeEmail(email));
    if (!user) throw new DomainError('USER_NOT_FOUND', 'אין באתר חשבון עם המייל הזה. בקשו מהמתרגל/ת להיכנס לאתר פעם אחת, ואז הוסיפו שוב');
    if (user.id === course.lecturerId) throw new ConflictError('IS_LECTURER', 'זה המייל של מרצה הקורס');
    if (await this.studiesIn(course, user)) throw new ConflictError('IS_STUDENT', 'זה סטודנט/ית בקורס הזה');
    await this.change(course.id, (ids) => {
      if (ids.includes(user.id)) return ids;
      if (ids.length >= MAX_ASSISTANTS) throw new ConflictError('STAFF_FULL', `עד ${MAX_ASSISTANTS} מתרגלים בקורס`);
      return [...ids, user.id];
    });
    return { id: user.id, name: user.name, email: user.email };
  }

  async remove(course: Course, userId: string): Promise<void> {
    await this.change(course.id, (ids) => ids.filter((id) => id !== userId));
  }

  /** One change at a time, on the list as it is now: two that overlap would otherwise undo each other. */
  private change(courseId: string, next: (ids: string[]) => string[]): Promise<void> {
    return this.lock.run(courseId, async () => {
      const course = await this.courses.get(courseId);
      if (!course) throw new NotFoundError('Course');
      await this.courses.update(courseId, { assistantIds: next(course.assistantIds) });
    });
  }

  /**
   * An assistant sees the grades and the rubrics, so nobody is both: on the roster (by email too, before their first
   * visit links them), or with homework in the course. A check-in alone may be somebody who tried it, and is allowed.
   */
  private async studiesIn(course: Course, { email, studentNumber }: ManagedUser): Promise<boolean> {
    if (await this.enrollments.findByCourseAndEmail(course.id, normalizeEmail(email))) return true;
    if (!studentNumber) return false;
    if (await this.enrollments.findByCourseAndStudent(course.id, studentNumber)) return true;
    for (const { id } of await this.assignments.listByCourse(course.id)) if (await this.submissions.findByAssignmentAndStudent(id, studentNumber)) return true;
    return false;
  }

  /** Owning a course does not count: a lecturer whose role an admin took away runs nothing. */
  async assistsAnyCourse(userId: string): Promise<boolean> {
    return (await this.courses.listByStaff(userId)).some((c) => c.assistantIds.includes(userId));
  }
}
