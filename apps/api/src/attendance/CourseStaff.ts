import type { UserRepository } from '../admin/types.js';
import { ConflictError, DomainError } from '../shared/errors.js';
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
  constructor(
    private readonly courses: Pick<CourseRepository, 'update' | 'listByStaff'>,
    private readonly users: Pick<UserRepository, 'get' | 'findByEmail'>,
    private readonly enrollments: Pick<EnrollmentRepository, 'findByCourseAndStudent'>,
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
    // An assistant sees the grades and the rubrics, so nobody is both.
    if (user.studentNumber && (await this.enrollments.findByCourseAndStudent(course.id, user.studentNumber))) throw new ConflictError('IS_STUDENT', 'המייל הזה ברשימת הסטודנטים של הקורס');
    if (!course.assistantIds.includes(user.id)) {
      if (course.assistantIds.length >= MAX_ASSISTANTS) throw new ConflictError('STAFF_FULL', `עד ${MAX_ASSISTANTS} מתרגלים בקורס`);
      await this.courses.update(course.id, { assistantIds: [...course.assistantIds, user.id] });
    }
    return { id: user.id, name: user.name, email: user.email };
  }

  async remove(course: Course, userId: string): Promise<void> {
    await this.courses.update(course.id, { assistantIds: course.assistantIds.filter((id) => id !== userId) });
  }

  /** Whether the user runs any course, as its lecturer or an assistant. */
  async runsAnyCourse(userId: string): Promise<boolean> {
    return (await this.courses.listByStaff(userId)).length > 0;
  }
}
