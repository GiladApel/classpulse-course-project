import type { CopilotQuestionRepository, PassageRepository } from '../../copilot/repositories.js';
import type { CopilotQuestion, Passage } from '../../copilot/types.js';
import { InMemoryRepository } from '../InMemoryRepository.js';

export class InMemoryPassageRepository extends InMemoryRepository<Passage> implements PassageRepository {
  async listByCourse(courseId: string) {
    return this.all().filter((p) => p.courseId === courseId);
  }

  async saveVector(id: string, vector: number[]) {
    await this.update(id, { vector });
  }

  async delete(id: string) {
    this.items.delete(id);
  }
}

export class InMemoryCopilotQuestionRepository extends InMemoryRepository<CopilotQuestion> implements CopilotQuestionRepository {
  async countByStudentSince(studentNumber: string, since: Date) {
    return this.all().filter((q) => q.studentNumber === studentNumber && q.at >= since).length;
  }

  async listByCourseSince(courseId: string, since: Date) {
    return this.all().filter((q) => q.courseId === courseId && q.at >= since);
  }
}
