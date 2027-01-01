import type { SessionRepository } from '../attendance/repositories.js';
import type { MaterialRepository, PracticeQuestionRepository, RecordingRepository } from '../content/repositories.js';
import { TextExtractor } from '../content/TextExtractor.js';
import type { PollRepository } from '../engagement/repositories.js';
import { passagesOf } from './passages.js';
import type { PublishedFile, PublishedMaterial } from './repositories.js';
import type { PassageDraft } from './types.js';

/** What a course has published: summaries and transcripts, files, practice questions and closed polls. */
export class CourseMaterial implements PublishedMaterial {
  constructor(
    private readonly sessions: Pick<SessionRepository, 'listByCourse'>,
    private readonly recordings: Pick<RecordingRepository, 'listBySessions' | 'getTranscript'>,
    private readonly materials: Pick<MaterialRepository, 'listBySession' | 'getFile' | 'listIndexed' | 'markIndexed'>,
    private readonly practice: Pick<PracticeQuestionRepository, 'listBySession'>,
    private readonly polls: Pick<PollRepository, 'listBySession'>,
    private readonly extractor: Pick<TextExtractor, 'pages'>,
  ) {}

  async published(courseId: string): Promise<{ drafts: PassageDraft[]; files: PublishedFile[] }> {
    const lessons = await this.sessions.listByCourse(courseId);
    const drafts: PassageDraft[] = [];
    const files: PublishedFile[] = [];
    const indexed = await this.materials.listIndexed(lessons.map((l) => l.id));
    for (const r of (await this.recordings.listBySessions(lessons.map((l) => l.id))).filter((r) => r.published && r.summary)) {
      drafts.push(...passagesOf.summary(r.sessionId, r.id, r.summary!), ...passagesOf.transcript(r.sessionId, r.id, await this.recordings.getTranscript(r.id)));
    }
    for (const { id } of lessons) {
      drafts.push(...(await this.practice.listBySession(id)).map((q) => passagesOf.practice(id, q.id, q.question)));
      drafts.push(...(await this.polls.listBySession(id)).filter((p) => p.status === 'closed').map((p) => passagesOf.poll(id, p.id, p.question, p.options, p.correctIndex)));
      for (const m of (await this.materials.listBySession(id)).filter((m) => m.kind === 'file')) {
        files.push({ id: m.id, sessionId: id, indexed: indexed.has(m.id) || !TextExtractor.reads(m.filename) });
      }
    }
    return { drafts, files };
  }

  async readFile({ id, sessionId }: PublishedFile): Promise<PassageDraft[]> {
    return passagesOf.file(sessionId, id, await this.extractor.pages(await this.materials.getFile(id)));
  }

  async fileIndexed(id: string): Promise<void> {
    await this.materials.markIndexed(id);
  }
}
