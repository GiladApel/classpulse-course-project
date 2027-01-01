import type { UserRepository } from '../admin/types.js';
import { isStaff } from '../attendance/CourseStaff.js';
import type { EnrollmentRepository } from '../attendance/repositories.js';
import type { Course } from '../attendance/types.js';
import type { Clock } from '../infra/Clock.js';
import type { ExportOutput, SpreadsheetExporter } from '../infra/export/SpreadsheetExporter.js';
import { DomainError } from '../shared/errors.js';
import type { AssignmentRepository, SubmissionRepository } from './repositories.js';

/** A real student ID; the 12-digit key of a student who signed in by email means nothing outside this system. */
const STUDENT_ID = /^\d{9}$/;

/**
 * A course's homework grades as the CSV that Moodle's grade import reads (FR-IN-03): a row per student with the email and
 * the ID to match by, and a column per homework. The header names are Moodle's own. An ungraded hand-in is an empty cell,
 * which Moodle leaves as it is. A roster row whose student never signed in has nothing to export.
 */
export class GradeExport {
  constructor(
    private readonly assignments: Pick<AssignmentRepository, 'listByCourse'>,
    private readonly submissions: Pick<SubmissionRepository, 'listHandIns'>,
    private readonly enrollments: Pick<EnrollmentRepository, 'listByCourse'>,
    private readonly users: Pick<UserRepository, 'listByStudentNumbers'>,
    private readonly csv: SpreadsheetExporter,
    private readonly clock: Clock,
  ) {}

  async moodle(course: Course): Promise<ExportOutput> {
    const homework = (await this.assignments.listByCourse(course.id)).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const graded: { title: string; totals: Map<string, number> }[] = [];
    for (const { id, title } of homework) {
      const totals = new Map((await this.submissions.listHandIns(id)).flatMap((h) => (h.total === null ? [] : [[h.studentNumber, h.total] as const])));
      if (totals.size > 0) graded.push({ title, totals });
    }
    if (graded.length === 0) throw new DomainError('NO_GRADES', 'עוד אין בקורס ציונים של שיעורי בית');

    const roster = new Map((await this.enrollments.listByCourse(course.id)).filter((e) => e.studentNumber).map((e) => [e.studentNumber, e.email]));
    const everyone = [...new Set([...roster.keys(), ...graded.flatMap((g) => [...g.totals.keys()])])].sort();
    const accounts = new Map((await this.users.listByStudentNumbers(everyone)).map((u) => [u.studentNumber, u]));
    const students = everyone.filter((s) => !isStaff(course, accounts.get(s)?.id ?? ''));
    const rows = students.map((s) => [roster.get(s) || accounts.get(s)?.email || '', STUDENT_ID.test(s) ? s : '', ...graded.map((g) => g.totals.get(s) ?? '')]);
    return this.csv.export({ name: 'grades', headers: ['Email address', 'ID number', ...graded.map((g) => g.title)], rows }, { title: 'Moodle', courseName: course.name, startedAt: this.clock.now() });
  }
}
