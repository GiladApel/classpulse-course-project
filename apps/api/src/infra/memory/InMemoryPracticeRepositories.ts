import type { PracticeAnswerRepository, PushSubscriptionRepository, QuizQuestionRepository } from '../../practice/repositories.js';
import type { PracticeAnswer, PushSubscription, QuizQuestion } from '../../practice/types.js';
import { InMemoryRepository } from '../InMemoryRepository.js';

export class InMemoryQuizQuestionRepository extends InMemoryRepository<QuizQuestion> implements QuizQuestionRepository {
  async listByCourse(courseId: string) {
    return this.all().filter((q) => q.courseId === courseId);
  }

  async delete(id: string) {
    this.items.delete(id);
  }
}

export class InMemoryPracticeAnswerRepository extends InMemoryRepository<PracticeAnswer> implements PracticeAnswerRepository {
  async listOfDay(courseId: string, studentNumber: string, day: string) {
    return this.all().filter((a) => a.courseId === courseId && a.studentNumber === studentNumber && a.day === day);
  }
}

export class InMemoryPushSubscriptionRepository extends InMemoryRepository<PushSubscription> implements PushSubscriptionRepository {
  async findByEndpoint(endpoint: string) {
    return this.all().find((s) => s.endpoint === endpoint) ?? null;
  }

  async listByUser(userId: string) {
    return this.all().filter((s) => s.userId === userId);
  }

  async listNotReminded(day: string) {
    return this.all().filter((s) => s.remindedDay !== day);
  }

  async delete(id: string) {
    this.items.delete(id);
  }
}
