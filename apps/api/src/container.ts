import type { UserRepository } from './admin/types.js';
import type { RequestLimits } from './http/auth.js';
import { AI_LIMITS, RateLimiter, REQUESTS_PER_MINUTE } from './infra/RateLimiter.js';
import { UserAdminService } from './admin/UserAdminService.js';
import { ConceptTagger } from './ai/ConceptTagger.js';
import { CourseTutor } from './ai/CourseTutor.js';
import type { EmbeddingProvider } from './ai/EmbeddingProvider.js';
import { FeedClusterer } from './ai/FeedClusterer.js';
import { HomeworkGuard } from './ai/HomeworkGuard.js';
import { HomeworkGuideGenerator } from './ai/HomeworkGuideGenerator.js';
import { HomeworkReviewer } from './ai/HomeworkReviewer.js';
import { LectureCoach } from './ai/LectureCoach.js';
import { LectureSummarizer } from './ai/LectureSummarizer.js';
import type { LLMProvider } from './ai/LLMProvider.js';
import { MeasuredEmbeddings, MeasuredProvider } from './ai/Measured.js';
import { LLMProviderFactory } from './ai/LLMProviderFactory.js';
import { McqGenerator } from './ai/McqGenerator.js';
import { PracticeQuestionGenerator } from './ai/PracticeQuestionGenerator.js';
import { FaceCounter } from './ai/FaceCounter.js';
import { FallbackPeopleCounter, type PeopleCounter } from './ai/PeopleCounter.js';
import { PeopleDetector } from './ai/PeopleDetector.js';
import { AttendanceExportService } from './attendance/AttendanceExportService.js';
import { AttendanceService } from './attendance/AttendanceService.js';
import { CourseService } from './attendance/CourseService.js';
import { CourseCalendar } from './attendance/CourseCalendar.js';
import { CourseStaff } from './attendance/CourseStaff.js';
import { DeviceBindingRule } from './attendance/DeviceBindingRule.js';
import { DuplicateStudentRule } from './attendance/DuplicateStudentRule.js';
import { LessonAccess } from './attendance/LessonAccess.js';
import { QrTokenService } from './attendance/QrTokenService.js';
import type { AttendanceRepository, CourseRepository, CourseSlotRepository, EnrollmentRepository, SessionRepository } from './attendance/repositories.js';
import { StudentLinker } from './attendance/StudentLinker.js';
import { RosterParser } from './attendance/RosterParser.js';
import { SessionActiveRule } from './attendance/SessionActiveRule.js';
import { SessionService } from './attendance/SessionService.js';
import { TokenRule } from './attendance/TokenRule.js';
import { type ChallengeOptions, ChallengeManager } from './challenge/ChallengeManager.js';
import type { ChallengeRepository, ChallengeResponseRepository, HeadcountRepository } from './challenge/repositories.js';
import type { Config } from './config.js';
import { CourseCopilot } from './copilot/CourseCopilot.js';
import { CourseLibrary, type MaterialWatcher } from './copilot/CourseLibrary.js';
import { CourseMaterial } from './copilot/CourseMaterial.js';
import { OpenHomework } from './copilot/OpenHomework.js';
import type { CopilotQuestionRepository, PassageRepository } from './copilot/repositories.js';
import { HomeworkAnalysisService } from './content/HomeworkAnalysisService.js';
import { MaterialService } from './content/MaterialService.js';
import { PracticeService } from './content/PracticeService.js';
import { LessonSignals } from './content/LessonSignals.js';
import { RecordingPipeline } from './content/RecordingPipeline.js';
import type {
  AssignmentRepository,
  InsightsRepository,
  MaterialRepository,
  PracticeQuestionRepository,
  RecordingRepository,
  SubmissionRepository,
} from './content/repositories.js';
import { TextExtractor } from './content/TextExtractor.js';
import { CommentsExportService } from './engagement/CommentsExportService.js';
import { ConfusionMeter } from './engagement/ConfusionMeter.js';
import { FeedService } from './engagement/FeedService.js';
import { FeedbackService } from './engagement/FeedbackService.js';
import { PollService } from './engagement/PollService.js';
import type {
  FeedPostRepository,
  LessonFeedbackRepository,
  LostSignalRepository,
  PollRepository,
  PollVoteRepository,
  PostVoteRepository,
} from './engagement/repositories.js';
import { GradeExport } from './content/GradeExport.js';
import { type DepartmentHeadRepository, Departments } from './department/Departments.js';
import { ConceptMap } from './learning/ConceptMap.js';
import { CourseInsights } from './learning/CourseInsights.js';
import { CourseQuestions } from './learning/CourseQuestions.js';
import { MasteryEstimator } from './learning/MasteryEstimator.js';
import type { ConceptRepository, ConceptTagRepository, LearningEventReader } from './learning/repositories.js';
import { RiskAssessor } from './learning/RiskAssessor.js';
import { QuizDrafter } from './ai/QuizDrafter.js';
import { PbPracticeAnswerRepository, PbPushSubscriptionRepository, PbQuizQuestionRepository } from './infra/pb/PbPracticeRepositories.js';
import { WebPushSender } from './infra/WebPushSender.js';
import { DailyPractice } from './practice/DailyPractice.js';
import { PracticeReminder } from './practice/PracticeReminder.js';
import { PracticeScheduler } from './practice/PracticeScheduler.js';
import type { PushSender } from './practice/PushSender.js';
import { QuizBank } from './practice/QuizBank.js';
import type { PracticeAnswerRepository, PushSubscriptionRepository, QuizQuestionRepository } from './practice/repositories.js';
import type { UserResolver } from './http/auth.js';
import { BackgroundQueue } from './infra/BackgroundQueue.js';
import { Metrics } from './infra/Metrics.js';
import { PbPersonalData } from './infra/pb/PbPersonalData.js';
import { PersonalData } from './privacy/PersonalData.js';
import type { PersonalDataStore } from './privacy/types.js';
import type { Clock } from './infra/Clock.js';
import { SystemClock } from './infra/Clock.js';
import { CsvExporter } from './infra/export/CsvExporter.js';
import { GoogleSheetsExporter } from './infra/export/GoogleSheetsExporter.js';
import type { ExportFormat, SpreadsheetExporter } from './infra/export/SpreadsheetExporter.js';
import { XlsxExporter } from './infra/export/XlsxExporter.js';
import { type ImageProcessor, SharpImageProcessor } from './infra/ImageProcessor.js';
import { PbAttendanceRepository } from './infra/pb/PbAttendanceRepository.js';
import { PbChallengeRepository, PbChallengeResponseRepository, PbHeadcountRepository } from './infra/pb/PbChallengeRepositories.js';
import { createSuperuserClient, resolveUser } from './infra/pb/pbClient.js';
import {
  PbAssignmentRepository,
  PbInsightsRepository,
  PbMaterialRepository,
  PbPracticeQuestionRepository,
  PbRecordingRepository,
  PbSubmissionRepository,
} from './infra/pb/PbContentRepositories.js';
import { PbCopilotQuestionRepository, PbPassageRepository } from './infra/pb/PbCopilotRepositories.js';
import { PbCourseRepository } from './infra/pb/PbCourseRepository.js';
import { PbCourseSlotRepository, PbEnrollmentRepository } from './infra/pb/PbEnrollmentRepositories.js';
import {
  PbFeedPostRepository,
  PbLessonFeedbackRepository,
  PbLostSignalRepository,
  PbPollRepository,
  PbPollVoteRepository,
  PbPostVoteRepository,
} from './infra/pb/PbEngagementRepositories.js';
import { PbDepartmentHeadRepository } from './infra/pb/PbDepartmentHeadRepository.js';
import { PbConceptRepository, PbConceptTagRepository, PbLearningEventReader } from './infra/pb/PbLearningRepositories.js';
import { PbSessionRepository } from './infra/pb/PbSessionRepository.js';
import { PbUserRepository } from './infra/pb/PbUserRepository.js';
import { UploadStore } from './infra/UploadStore.js';

export interface Container {
  clock: Clock;
  limits: RequestLimits;
  metrics: Metrics;
  tokens: QrTokenService;
  sessions: SessionService;
  courses: CourseService;
  linker: StudentLinker;
  staff: CourseStaff;
  departments: Departments;
  grades: GradeExport;
  calendar: CourseCalendar;
  attendance: AttendanceService;
  exports: AttendanceExportService;
  commentsExport: CommentsExportService;
  challenges: ChallengeManager;
  confusion: ConfusionMeter;
  feed: FeedService;
  feedback: FeedbackService;
  polls: PollService;
  recordings: RecordingPipeline;
  homework: HomeworkAnalysisService;
  practice: PracticeService;
  materials: MaterialService;
  copilot: CourseCopilot;
  /** The Copilot's searchable copy of the material; tests await library.idle(). */
  library: CourseLibrary;
  concepts: ConceptMap;
  insights: CourseInsights;
  quiz: QuizBank;
  daily: DailyPractice;
  reminder: PracticeReminder;
  admins: UserAdminService;
  personalData: PersonalData;
  /** Background AI jobs (summaries, reviews); tests await queue.idle(). */
  queue: BackgroundQueue;
  resolveUser: UserResolver;
}

export interface Ports {
  clock: Clock;
  attendanceRepo: AttendanceRepository;
  sessionRepo: SessionRepository;
  courseRepo: CourseRepository;
  enrollmentRepo: EnrollmentRepository;
  slotRepo: CourseSlotRepository;
  userRepo: UserRepository;
  departmentHeadRepo: DepartmentHeadRepository;
  adminEmails: string[];
  personalData: PersonalDataStore;
  headcountRepo: HeadcountRepository;
  challengeRepo: ChallengeRepository;
  responseRepo: ChallengeResponseRepository;
  lostRepo: LostSignalRepository;
  postRepo: FeedPostRepository;
  postVoteRepo: PostVoteRepository;
  feedbackRepo: LessonFeedbackRepository;
  pollRepo: PollRepository;
  pollVoteRepo: PollVoteRepository;
  recordingRepo: RecordingRepository;
  assignmentRepo: AssignmentRepository;
  submissionRepo: SubmissionRepository;
  insightsRepo: InsightsRepository;
  practiceRepo: PracticeQuestionRepository;
  materialRepo: MaterialRepository;
  passageRepo: PassageRepository;
  copilotRepo: CopilotQuestionRepository;
  conceptRepo: ConceptRepository;
  conceptTagRepo: ConceptTagRepository;
  eventReader: LearningEventReader;
  quizRepo: QuizQuestionRepository;
  practiceAnswerRepo: PracticeAnswerRepository;
  pushRepo: PushSubscriptionRepository;
  /** None when the server has no push keys. */
  pushSender?: PushSender;
  uploads: UploadStore;
  exporters: Map<ExportFormat, SpreadsheetExporter>;
  llm: LLMProvider;
  embeddings: EmbeddingProvider;
  /** Counts faces when the model cannot count the people; without it a failed count is left to the lecturer. */
  faceCounter?: PeopleCounter;
  images: ImageProcessor;
  resolveUser: UserResolver;
  qrWindowSec: number;
  challengeOptions?: Partial<ChallengeOptions>;
}

/** Composition root: the only place that knows concrete classes. */
export function buildContainer(ports: Ports): Container {
  const queue = new BackgroundQueue();
  // Their own queues: a long lecture in the AI queue must not keep new material out of the search (FR-CP-05).
  const libraryQueue = new BackgroundQueue();
  const conceptQueue = new BackgroundQueue();
  const metrics = new Metrics(ports.clock, { ai: queue, library: libraryQueue, concepts: conceptQueue });
  const p: Ports = { ...ports, llm: new MeasuredProvider(ports.llm, metrics), embeddings: new MeasuredEmbeddings(ports.embeddings, metrics) };
  const tokens = new QrTokenService(p.clock, p.qrWindowSec);
  // Duplicate first: a student already present who reopens a stale link should see their record, not "expired".
  const rules = [
    new DuplicateStudentRule(p.attendanceRepo),
    new TokenRule(tokens),
    new SessionActiveRule(),
    new DeviceBindingRule(p.attendanceRepo),
  ];
  const attendance = new AttendanceService(rules, p.attendanceRepo, p.clock);
  const linker = new StudentLinker(p.enrollmentRepo, p.userRepo);
  const courses = new CourseService(p.courseRepo, p.enrollmentRepo, p.slotRepo, p.attendanceRepo, p.sessionRepo, new RosterParser(), linker, p.userRepo, p.clock);
  const staff = new CourseStaff(p.courseRepo, p.userRepo, p.enrollmentRepo, p.assignmentRepo, p.submissionRepo);
  // The forum, polls and "I'm lost" are open to the whole course; attendance and challenges stay with those in the room.
  const lesson = new LessonAccess(attendance, p.sessionRepo, courses);
  const confusion = new ConfusionMeter(p.lostRepo, { requireParticipant: (s, n) => lesson.requireParticipant(s, n), presentCount: (s) => attendance.presentCount(s) }, p.clock);
  const extractor = new TextExtractor();
  const clusterer = new FeedClusterer(p.llm);
  const library = new CourseLibrary(
    p.passageRepo,
    new CourseMaterial(p.sessionRepo, p.recordingRepo, p.materialRepo, p.practiceRepo, p.pollRepo, extractor),
    p.embeddings,
    p.sessionRepo,
    libraryQueue,
  );
  const concepts = new ConceptMap(
    p.conceptRepo,
    p.conceptTagRepo,
    new CourseQuestions(p.sessionRepo, p.pollRepo, p.practiceRepo, p.assignmentRepo),
    p.recordingRepo,
    p.sessionRepo,
    new ConceptTagger(p.llm),
    conceptQueue,
    p.clock,
  );
  const material: MaterialWatcher = {
    lessonChanged: (sessionId) => {
      library.lessonChanged(sessionId);
      concepts.lessonChanged(sessionId);
    },
  };
  const insights = new CourseInsights(
    p.eventReader,
    concepts,
    p.courseRepo,
    p.sessionRepo,
    p.enrollmentRepo,
    p.attendanceRepo,
    p.userRepo,
    p.assignmentRepo,
    p.submissionRepo,
    p.quizRepo,
    p.pollRepo,
    new MasteryEstimator(),
    new RiskAssessor(),
    p.clock,
  );
  const quiz = new QuizBank(p.quizRepo, concepts, p.sessionRepo, p.pollRepo, library, new QuizDrafter(p.llm), p.clock);
  const daily = new DailyPractice(quiz, p.practiceAnswerRepo, p.eventReader, p.sessionRepo, insights, new PracticeScheduler(), p.clock);
  const feedback = new FeedbackService(p.feedbackRepo, courses, p.clock);
  const signals = new LessonSignals(p.sessionRepo, p.postRepo, p.pollRepo, feedback);
  const admins = new UserAdminService(p.userRepo, p.adminEmails);
  return {
    clock: p.clock,
    limits: {
      requests: new RateLimiter(p.clock, REQUESTS_PER_MINUTE, 60_000),
      ai: [new RateLimiter(p.clock, AI_LIMITS.per10Minutes, 600_000), new RateLimiter(p.clock, AI_LIMITS.perDay, 86_400_000)],
    },
    metrics,
    tokens,
    sessions: new SessionService(p.sessionRepo, p.courseRepo, tokens, p.clock, p.headcountRepo, p.challengeRepo),
    courses,
    linker,
    staff,
    departments: new Departments(p.departmentHeadRepo, p.courseRepo, p.userRepo, insights),
    grades: new GradeExport(p.assignmentRepo, p.submissionRepo, p.enrollmentRepo, p.userRepo, new CsvExporter(), p.clock),
    calendar: new CourseCalendar(p.courseRepo, p.slotRepo, p.assignmentRepo, p.clock),
    attendance,
    exports: new AttendanceExportService(p.attendanceRepo, p.courseRepo, p.userRepo, p.exporters),
    commentsExport: new CommentsExportService(p.postRepo, p.feedbackRepo, p.courseRepo, p.exporters),
    challenges: new ChallengeManager(
      p.faceCounter ? new FallbackPeopleCounter(new PeopleDetector(p.llm), p.faceCounter) : new PeopleDetector(p.llm),
      p.images,
      p.headcountRepo,
      p.challengeRepo,
      p.responseRepo,
      attendance,
      p.clock,
      p.challengeOptions,
    ),
    confusion,
    feed: new FeedService(p.postRepo, p.postVoteRepo, lesson, courses, clusterer, p.clock),
    feedback,
    polls: new PollService(p.pollRepo, p.pollVoteRepo, lesson, new McqGenerator(p.llm), p.clock, material),
    recordings: new RecordingPipeline(p.recordingRepo, p.uploads, new LectureSummarizer(p.llm), new LectureCoach(p.llm), signals, confusion, attendance, queue, p.clock, material),
    homework: new HomeworkAnalysisService(
      p.assignmentRepo,
      p.submissionRepo,
      p.insightsRepo,
      extractor,
      new HomeworkGuideGenerator(p.llm),
      new HomeworkReviewer(p.llm),
      courses,
      queue,
      p.clock,
      concepts,
    ),
    practice: new PracticeService(p.practiceRepo, new PracticeQuestionGenerator(p.llm), p.clock, material),
    materials: new MaterialService(p.materialRepo, p.clock, library),
    copilot: new CourseCopilot(library, new HomeworkGuard(p.llm), new CourseTutor(p.llm), p.copilotRepo, new OpenHomework(p.assignmentRepo, p.submissionRepo, extractor, p.clock), courses, p.sessionRepo, p.materialRepo, clusterer, p.clock),
    library,
    concepts,
    insights,
    quiz,
    daily,
    reminder: new PracticeReminder(p.pushRepo, p.slotRepo, p.courseRepo, courses, daily, p.pushSender, p.clock),
    admins,
    personalData: new PersonalData(p.personalData, p.userRepo, admins, p.clock),
    queue,
    resolveUser: p.resolveUser,
  };
}

export async function buildProductionContainer(cfg: Config): Promise<Container> {
  const pb = await createSuperuserClient(cfg.pbUrl, cfg.pbSuperuserEmail, cfg.pbSuperuserPassword);
  const exporters = new Map<ExportFormat, SpreadsheetExporter>([
    ['xlsx', new XlsxExporter()],
    ['csv', new CsvExporter()],
  ]);
  if (cfg.googleServiceAccountFile && cfg.googleSheetsId) {
    exporters.set('sheets', new GoogleSheetsExporter(cfg.googleServiceAccountFile, cfg.googleSheetsId));
  }
  return buildContainer({
    clock: new SystemClock(),
    attendanceRepo: new PbAttendanceRepository(pb),
    sessionRepo: new PbSessionRepository(pb),
    courseRepo: new PbCourseRepository(pb),
    enrollmentRepo: new PbEnrollmentRepository(pb),
    slotRepo: new PbCourseSlotRepository(pb),
    userRepo: new PbUserRepository(pb),
    departmentHeadRepo: new PbDepartmentHeadRepository(pb),
    adminEmails: cfg.adminEmails,
    headcountRepo: new PbHeadcountRepository(pb),
    challengeRepo: new PbChallengeRepository(pb),
    responseRepo: new PbChallengeResponseRepository(pb),
    lostRepo: new PbLostSignalRepository(pb),
    postRepo: new PbFeedPostRepository(pb),
    postVoteRepo: new PbPostVoteRepository(pb),
    feedbackRepo: new PbLessonFeedbackRepository(pb),
    pollRepo: new PbPollRepository(pb),
    pollVoteRepo: new PbPollVoteRepository(pb),
    recordingRepo: new PbRecordingRepository(pb),
    assignmentRepo: new PbAssignmentRepository(pb),
    submissionRepo: new PbSubmissionRepository(pb),
    insightsRepo: new PbInsightsRepository(pb),
    practiceRepo: new PbPracticeQuestionRepository(pb),
    materialRepo: new PbMaterialRepository(pb),
    passageRepo: new PbPassageRepository(pb),
    copilotRepo: new PbCopilotQuestionRepository(pb),
    conceptRepo: new PbConceptRepository(pb),
    conceptTagRepo: new PbConceptTagRepository(pb),
    eventReader: new PbLearningEventReader(pb),
    quizRepo: new PbQuizQuestionRepository(pb),
    practiceAnswerRepo: new PbPracticeAnswerRepository(pb),
    pushRepo: new PbPushSubscriptionRepository(pb),
    pushSender: cfg.vapid && new WebPushSender(cfg.vapid),
    personalData: new PbPersonalData(pb),
    uploads: new UploadStore(),
    exporters,
    llm: LLMProviderFactory.create(cfg.ai),
    embeddings: LLMProviderFactory.createEmbeddings(cfg.ai),
    faceCounter: new FaceCounter(),
    images: new SharpImageProcessor(),
    resolveUser: (token) => resolveUser(cfg.pbUrl, token),
    qrWindowSec: cfg.qrWindowSec,
  });
}
