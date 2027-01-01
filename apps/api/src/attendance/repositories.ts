import type { EventfulRepository, Repository } from '../infra/Repository.js';
import type { AttendanceRecord, Course, CourseSlot, Enrollment, Session } from './types.js';

export interface AttendanceRepository extends Repository<AttendanceRecord>, EventfulRepository<AttendanceRecord> {
  findBySessionAndStudentNumber(sessionId: string, studentNumber: string): Promise<AttendanceRecord | null>;
  findBySessionAndDevice(sessionId: string, deviceId: string): Promise<AttendanceRecord | null>;
  listBySession(sessionId: string): Promise<AttendanceRecord[]>;
  /** True if the student attended (and was not removed from) any session of the course. */
  attendedCourse(courseId: string, studentNumber: string): Promise<boolean>;
}

export interface SessionRepository extends Repository<Session> {
  countByCourse(courseId: string): Promise<number>;
  listByCourse(courseId: string): Promise<Session[]>;
  listActiveStartedBefore(time: Date): Promise<Session[]>;
  /** Ended lessons whose class photos are still kept, ended at or before `time`. */
  listPhotosToPurge(time: Date): Promise<Session[]>;
}

export interface CourseRepository {
  get(id: string): Promise<Course | null>;
  create(data: Omit<Course, 'id'>): Promise<Course>;
  update(id: string, data: Partial<Omit<Course, 'id' | 'lecturerId'>>): Promise<Course>;
  delete(id: string): Promise<void>;
  findByLecturerAndCode(lecturerId: string, code: string): Promise<Course | null>;
  /** The courses the user runs, as their lecturer or as an assistant. */
  listByStaff(userId: string): Promise<Course[]>;
  listByDepartment(department: string): Promise<Course[]>;
  /** The secret part of the calendar feed's address (hidden field, so not in `Course`); '' until it is made. */
  calendarKey(id: string): Promise<string>;
  setCalendarKey(id: string, key: string): Promise<void>;
  findByCalendarKey(key: string): Promise<Course | null>;
}

export interface EnrollmentRepository extends Repository<Enrollment> {
  findByCourseAndStudent(courseId: string, studentNumber: string): Promise<Enrollment | null>;
  findByCourseAndEmail(courseId: string, email: string): Promise<Enrollment | null>;
  /** Rows with this email in every course, for linking a user who signs in with it. */
  listByEmail(email: string): Promise<Enrollment[]>;
  listByCourse(courseId: string): Promise<Enrollment[]>;
  delete(id: string): Promise<void>;
}

export interface CourseSlotRepository {
  listByCourse(courseId: string): Promise<CourseSlot[]>;
  listByWeekday(weekday: number): Promise<CourseSlot[]>;
  /** The timetable is edited as a whole: the new slots replace all of the course's slots. */
  replaceForCourse(courseId: string, slots: Omit<CourseSlot, 'id' | 'courseId'>[]): Promise<CourseSlot[]>;
}
