import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MockEmbeddings } from '../ai/MockEmbeddings.js';
import { MockProvider } from '../ai/MockProvider.js';
import { buildContainer, type Ports } from '../container.js';
import type { UserIdentity } from '../infra/pb/pbClient.js';
import { FixedClock } from '../infra/Clock.js';
import { CsvExporter } from '../infra/export/CsvExporter.js';
import type { ImageProcessor } from '../infra/ImageProcessor.js';
import { InMemoryAttendanceRepository } from '../infra/memory/InMemoryAttendanceRepository.js';
import {
  InMemoryChallengeRepository,
  InMemoryChallengeResponseRepository,
  InMemoryHeadcountRepository,
} from '../infra/memory/InMemoryChallengeRepositories.js';
import {
  InMemoryAssignmentRepository,
  InMemoryInsightsRepository,
  InMemoryMaterialRepository,
  InMemoryPracticeQuestionRepository,
  InMemoryRecordingRepository,
  InMemorySubmissionRepository,
} from '../infra/memory/InMemoryContentRepositories.js';
import { InMemoryCopilotQuestionRepository, InMemoryPassageRepository } from '../infra/memory/InMemoryCopilotRepositories.js';
import { InMemoryCourseRepository } from '../infra/memory/InMemoryCourseRepository.js';
import { InMemoryDepartmentHeadRepository } from '../infra/memory/InMemoryDepartmentHeadRepository.js';
import { InMemorySessionRepository } from '../infra/memory/InMemorySessionRepository.js';
import { InMemoryConceptRepository, InMemoryConceptTagRepository, InMemoryLearningEventReader } from '../infra/memory/InMemoryLearningRepositories.js';
import { InMemoryPersonalData } from '../infra/memory/InMemoryPersonalData.js';
import { InMemoryPracticeAnswerRepository, InMemoryPushSubscriptionRepository, InMemoryQuizQuestionRepository } from '../infra/memory/InMemoryPracticeRepositories.js';
import { InMemoryCourseSlotRepository, InMemoryEnrollmentRepository } from '../infra/memory/InMemoryEnrollmentRepositories.js';
import { InMemoryUserRepository } from '../infra/memory/InMemoryUserRepository.js';
import {
  InMemoryFeedPostRepository,
  InMemoryLessonFeedbackRepository,
  InMemoryLostSignalRepository,
  InMemoryPollRepository,
  InMemoryPollVoteRepository,
  InMemoryPostVoteRepository,
} from '../infra/memory/InMemoryEngagementRepositories.js';
import { UploadStore } from '../infra/UploadStore.js';
import { T0 } from './fixtures.js';

export class FakeImageProcessor implements ImageProcessor {
  async normalize(img: Buffer) {
    return img;
  }
}

export const USERS: Record<string, UserIdentity> = {
  lect: { id: 'lect1', name: 'ד״ר לוי', email: 'l@x', role: 'lecturer', studentNumber: '' },
  dana: { id: 'u1', name: 'דנה כהן', email: 'd@x', role: 'student', studentNumber: '111111111' },
  avi: { id: 'u2', name: 'אבי', email: 'a@x', role: 'student', studentNumber: '222222222' },
  rina: { id: 'u4', name: 'רינה', email: 'r@x', role: 'student', studentNumber: '444444444' },
  fresh: { id: 'u3', name: 'חדש', email: 'new@x.com', role: 'student', studentNumber: '' },
  boss: { id: 'adm1', name: 'מנהל', email: 'Boss@x', role: 'lecturer', studentNumber: '' },
};

let storeSeq = 0;

export function makeTestPorts(over: Partial<Ports> = {}) {
  const clock = new FixedClock(T0);
  const sessionRepo = new InMemorySessionRepository();
  const llm = new MockProvider();
  const attendanceRepo = new InMemoryAttendanceRepository(sessionRepo);
  const pollVoteRepo = new InMemoryPollVoteRepository();
  const submissionRepo = new InMemorySubmissionRepository();
  const lostRepo = new InMemoryLostSignalRepository();
  const practiceAnswerRepo = new InMemoryPracticeAnswerRepository();
  const ports: Ports = {
    clock,
    attendanceRepo,
    sessionRepo,
    courseRepo: new InMemoryCourseRepository([{ id: 'c1', code: 'I2SE', name: 'הנדסת תוכנה', lecturerId: 'lect1', assistantIds: [] }]),
    enrollmentRepo: new InMemoryEnrollmentRepository(),
    slotRepo: new InMemoryCourseSlotRepository(),
    userRepo: new InMemoryUserRepository(Object.values(USERS).map((u) => ({ ...u })), { lect1: { courses: 1 } }),
    departmentHeadRepo: new InMemoryDepartmentHeadRepository(),
    adminEmails: ['boss@x'],
    personalData: new InMemoryPersonalData(),
    headcountRepo: new InMemoryHeadcountRepository(),
    challengeRepo: new InMemoryChallengeRepository(),
    responseRepo: new InMemoryChallengeResponseRepository(),
    lostRepo,
    postRepo: new InMemoryFeedPostRepository(),
    postVoteRepo: new InMemoryPostVoteRepository(),
    feedbackRepo: new InMemoryLessonFeedbackRepository(),
    pollRepo: new InMemoryPollRepository(),
    pollVoteRepo,
    recordingRepo: new InMemoryRecordingRepository(),
    assignmentRepo: new InMemoryAssignmentRepository(),
    submissionRepo,
    insightsRepo: new InMemoryInsightsRepository(),
    practiceRepo: new InMemoryPracticeQuestionRepository(),
    materialRepo: new InMemoryMaterialRepository(),
    passageRepo: new InMemoryPassageRepository(),
    copilotRepo: new InMemoryCopilotQuestionRepository(),
    conceptRepo: new InMemoryConceptRepository(),
    conceptTagRepo: new InMemoryConceptTagRepository(),
    eventReader: new InMemoryLearningEventReader([attendanceRepo, pollVoteRepo, submissionRepo, lostRepo, practiceAnswerRepo]),
    quizRepo: new InMemoryQuizQuestionRepository(),
    practiceAnswerRepo,
    pushRepo: new InMemoryPushSubscriptionRepository(),
    uploads: new UploadStore(join(tmpdir(), `classpulse-test-${process.pid}-${++storeSeq}`)),
    exporters: new Map([['csv' as const, new CsvExporter()]]),
    llm,
    embeddings: new MockEmbeddings(),
    images: new FakeImageProcessor(),
    resolveUser: async (t: string) => USERS[t] ?? null,
    qrWindowSec: 10,
    ...over,
  };
  return { ports, clock, container: buildContainer(ports) };
}
