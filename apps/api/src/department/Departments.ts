import type { UserRepository } from '../admin/types.js';
import type { CourseRepository } from '../attendance/repositories.js';
import type { Course } from '../attendance/types.js';
import type { CourseInsights, CourseNumbers } from '../learning/CourseInsights.js';
import { DomainError, NotFoundError } from '../shared/errors.js';

/** Who heads which department: one department per person, set by an admin. */
export interface DepartmentHeadRepository {
  list(): Promise<{ userId: string; department: string }[]>;
  /** '' takes the department away. */
  set(userId: string, department: string): Promise<void>;
}

export interface DepartmentCourse {
  id: string;
  code: string;
  name: string;
  lecturer: string;
  /** Null for a class too small to speak of without speaking of a person. */
  numbers: CourseNumbers | null;
}

/** With fewer students, an average tells about one of them. */
export const MIN_CLASS = 5;

/**
 * The department view (FR-IN-02). A head sees courses as numbers and never a student; a course is there only because its
 * own lecturer put it in the department, out of the departments that have a head.
 */
export class Departments {
  constructor(
    private readonly heads: DepartmentHeadRepository,
    private readonly courses: Pick<CourseRepository, 'listByDepartment' | 'update'>,
    private readonly users: Pick<UserRepository, 'get'>,
    private readonly insights: Pick<CourseInsights, 'numbers'>,
  ) {}

  /** The departments a course can be put in. */
  async names(): Promise<string[]> {
    return [...new Set((await this.heads.list()).map((h) => h.department))].sort((a, b) => a.localeCompare(b, 'he'));
  }

  /** The department each head runs, by user id. */
  async byHead(): Promise<Map<string, string>> {
    return new Map((await this.heads.list()).map((h) => [h.userId, h.department]));
  }

  async setHead(userId: string, department: string): Promise<void> {
    if (!(await this.users.get(userId))) throw new NotFoundError('User');
    await this.heads.set(userId, department);
  }

  /** The course's lecturer shares its numbers with the head of that department; '' stops it. */
  async assign(course: Course, department: string): Promise<void> {
    if (department && !(await this.names()).includes(department)) throw new DomainError('NO_DEPARTMENT', 'המחלקה הזאת לא קיימת');
    await this.courses.update(course.id, { department });
  }

  async report(department: string): Promise<DepartmentCourse[]> {
    const result = [];
    // One course at a time, like CourseInsights.attention: a whole department at once is too much for a small server.
    for (const { id, code, name, lecturerId } of await this.courses.listByDepartment(department)) {
      const numbers = await this.insights.numbers(id);
      result.push({ id, code, name, lecturer: (await this.users.get(lecturerId))?.name ?? '', numbers: numbers.students < MIN_CLASS ? null : numbers });
    }
    return result;
  }
}
