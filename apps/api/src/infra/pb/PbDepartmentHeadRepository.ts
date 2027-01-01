import type PocketBase from 'pocketbase';
import type { DepartmentHeadRepository } from '../../department/Departments.js';

export class PbDepartmentHeadRepository implements DepartmentHeadRepository {
  constructor(private readonly pb: PocketBase) {}

  async list() {
    return (await this.pb.collection('department_heads').getFullList()).map((r) => ({ userId: r.user as string, department: r.department as string }));
  }

  async set(userId: string, department: string) {
    const heads = this.pb.collection('department_heads');
    const [row] = await heads.getFullList({ filter: this.pb.filter('user = {:u}', { u: userId }) });
    if (department) await (row ? heads.update(row.id, { department }) : heads.create({ user: userId, department }));
    else if (row) await heads.delete(row.id);
  }
}
