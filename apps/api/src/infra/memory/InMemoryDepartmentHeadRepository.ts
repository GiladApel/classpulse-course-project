import type { DepartmentHeadRepository } from '../../department/Departments.js';

export class InMemoryDepartmentHeadRepository implements DepartmentHeadRepository {
  private readonly heads = new Map<string, string>();

  async list() {
    return [...this.heads].map(([userId, department]) => ({ userId, department }));
  }

  async set(userId: string, department: string) {
    if (department) this.heads.set(userId, department);
    else this.heads.delete(userId);
  }
}
