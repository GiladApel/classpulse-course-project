import type { EventfulRepository, Repository } from '../infra/Repository.js';
import type { PracticeAnswer, PushSubscription, QuizQuestion } from './types.js';

export interface QuizQuestionRepository extends Repository<QuizQuestion> {
  listByCourse(courseId: string): Promise<QuizQuestion[]>;
  delete(id: string): Promise<void>;
}

export interface PracticeAnswerRepository extends Pick<EventfulRepository<PracticeAnswer>, 'createWithEvent'> {
  listOfDay(courseId: string, studentNumber: string, day: string): Promise<PracticeAnswer[]>;
}

export interface PushSubscriptionRepository extends Repository<PushSubscription> {
  findByEndpoint(endpoint: string): Promise<PushSubscription | null>;
  listByUser(userId: string): Promise<PushSubscription[]>;
  /** Everyone who was not reminded yet on this day. */
  listNotReminded(day: string): Promise<PushSubscription[]>;
  delete(id: string): Promise<void>;
}
