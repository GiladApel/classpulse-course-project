import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import type { PracticeAnswerRepository, PushSubscriptionRepository, QuizQuestionRepository } from '../../practice/repositories.js';
import type { PracticeAnswer, PushSubscription, QuizQuestion } from '../../practice/types.js';
import { compact, PbRepository, toDate } from './PbRepository.js';

export class PbQuizQuestionRepository extends PbRepository<QuizQuestion> implements QuizQuestionRepository {
  constructor(pb: PocketBase) {
    super(pb, 'quiz_questions');
  }

  async listByCourse(courseId: string) {
    return (await this.col.getFullList({ filter: this.pb.filter('course = {:c}', { c: courseId }) })).map((r) => this.toEntity(r));
  }

  async delete(id: string) {
    await this.col.delete(id);
  }

  protected toEntity(r: RecordModel): QuizQuestion {
    return { id: r.id, courseId: r.course, conceptId: r.concept, question: r.question, options: r.options, correctIndex: r.correct_index, explanation: r.explanation ?? '', source: r.source, createdAt: toDate(r.created_at)! };
  }

  protected toRecord(d: Partial<Omit<QuizQuestion, 'id'>>) {
    return compact({ course: d.courseId, concept: d.conceptId, question: d.question, options: d.options, correct_index: d.correctIndex, explanation: d.explanation, source: d.source, created_at: d.createdAt?.toISOString() });
  }
}

export class PbPracticeAnswerRepository extends PbRepository<PracticeAnswer> implements PracticeAnswerRepository {
  constructor(pb: PocketBase) {
    super(pb, 'practice_answers');
  }

  async listOfDay(courseId: string, studentNumber: string, day: string) {
    const filter = this.pb.filter('course = {:c} && student_number = {:n} && day = {:d}', { c: courseId, n: studentNumber, d: day });
    return (await this.col.getFullList({ filter })).map((r) => this.toEntity(r));
  }

  protected toEntity(r: RecordModel): PracticeAnswer {
    return { id: r.id, courseId: r.course, studentId: r.student || undefined, studentNumber: r.student_number, item: r.item, optionIndex: r.option_index, correct: r.correct, day: r.day, answeredAt: toDate(r.answered_at)! };
  }

  protected toRecord(d: Partial<Omit<PracticeAnswer, 'id'>>) {
    return compact({ course: d.courseId, student: d.studentId, student_number: d.studentNumber, item: d.item, option_index: d.optionIndex, correct: d.correct, day: d.day, answered_at: d.answeredAt?.toISOString() });
  }
}

export class PbPushSubscriptionRepository extends PbRepository<PushSubscription> implements PushSubscriptionRepository {
  constructor(pb: PocketBase) {
    super(pb, 'push_subscriptions');
  }

  findByEndpoint(endpoint: string) {
    return this.first('endpoint = {:e}', { e: endpoint });
  }

  async listByUser(userId: string) {
    return (await this.col.getFullList({ filter: this.pb.filter('user = {:u}', { u: userId }) })).map((r) => this.toEntity(r));
  }

  async listNotReminded(day: string) {
    return (await this.col.getFullList({ filter: this.pb.filter('reminded_day != {:d}', { d: day }) })).map((r) => this.toEntity(r));
  }

  async delete(id: string) {
    await this.col.delete(id);
  }

  protected toEntity(r: RecordModel): PushSubscription {
    return { id: r.id, userId: r.user, studentNumber: r.student_number, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth, createdAt: toDate(r.created_at)!, remindedDay: r.reminded_day ?? '' };
  }

  protected toRecord(d: Partial<Omit<PushSubscription, 'id'>>) {
    return compact({ user: d.userId, student_number: d.studentNumber, endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth, created_at: d.createdAt?.toISOString(), reminded_day: d.remindedDay });
  }
}
