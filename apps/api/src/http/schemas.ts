import { z } from '@hono/zod-openapi';
import { FEEDBACK_RATINGS } from '../engagement/types.js';

/** What the API returns. The handlers' return types are checked against these, so a changed DTO is a compile error. */
const dateTime = z.string().openapi({ format: 'date-time' });

export const Done = z.object({ ok: z.boolean() }).openapi('Done');
export const Me = z.object({ admin: z.boolean(), department: z.string().openapi({ description: 'The department the caller heads, or empty' }) }).openapi('Me');
export const ExportLink = z.object({ url: z.string() }).openapi('ExportLink');
export const FeatureConfig = z
  .object({ exportFormats: z.array(z.enum(['xlsx', 'csv', 'sheets'])), pushKey: z.string().nullable().openapi({ description: 'The public key for practice reminders; null when the server sends none' }) })
  .openapi('FeatureConfig');

export const User = z.object({ id: z.string(), name: z.string(), email: z.string(), studentNumber: z.string(), role: z.enum(['student', 'lecturer']), department: z.string().openapi({ description: 'The department this user heads, or empty' }) }).openapi('User');
export const RosterLink = z.object({ studentNumber: z.string(), courses: z.number().int() }).openapi('RosterLink');

export const Course = z.object({ id: z.string(), code: z.string(), name: z.string() }).openapi('Course');
const percent = z.number().int().min(0).max(100).nullable();
export const DepartmentReport = z
  .object({
    department: z.string(),
    courses: z.array(
      z.object({
        id: z.string(),
        code: z.string(),
        name: z.string(),
        lecturer: z.string(),
        numbers: z
          .object({
            students: z.number().int(),
            lessons: z.number().int(),
            attendance: percent.openapi({ description: 'Average share of the class present in a lesson' }),
            participation: percent.openapi({ description: 'Share of those present who answered a poll, in the lessons that had one' }),
            homework: percent.openapi({ description: 'Share of the due homework that was handed in' }),
          })
          .nullable()
          .openapi({ description: 'Null for a class of fewer than 5 students' }),
      }),
    ),
  })
  .openapi('DepartmentReport');
export const StaffMember = z.object({ id: z.string(), name: z.string(), email: z.string() }).openapi('StaffMember');
export const Enrollment = z.object({ id: z.string(), email: z.string(), studentNumber: z.string(), name: z.string() }).openapi('Enrollment');
export const RosterImport = z
  .object({
    added: z.number().int(),
    updated: z.number().int(),
    skipped: z.array(z.object({ line: z.number().int(), text: z.string(), reason: z.enum(['NO_EMAIL_OR_ID', 'BAD_EMAIL', 'DUPLICATE', 'ASSISTANT']) })),
  })
  .openapi('RosterImport');
export const Slot = z.object({ id: z.string(), weekday: z.number().int(), starts: z.string(), ends: z.string(), room: z.string() }).openapi('Slot');

export const Session = z
  .object({
    id: z.string(),
    courseId: z.string(),
    title: z.string(),
    status: z.enum(['active', 'ended']),
    startedAt: dateTime,
    endedAt: dateTime.nullable(),
    questionsPaused: z.boolean(),
  })
  .openapi('Session');
export const QrTicket = z.object({ token: z.string(), refreshInMs: z.number() }).openapi('QrTicket');
export const AttendanceRecord = z
  .object({
    id: z.string(),
    sessionId: z.string(),
    studentNumber: z.string(),
    studentName: z.string(),
    checkedInAt: dateTime,
    method: z.enum(['qr', 'manual']),
    status: z.enum(['present', 'flagged', 'removed']),
    note: z.string(),
  })
  .openapi('AttendanceRecord');
export const CheckIn = z.object({ record: AttendanceRecord, alreadyCheckedIn: z.boolean(), sessionTitle: z.string() }).openapi('CheckIn');

const fraction = z.number().min(0).max(1);
export const Box = z.object({ x: fraction, y: fraction, w: fraction, h: fraction }).openapi('Box', { description: 'Fractions of the photo, from its top left corner' });
export const Headcount = z
  .object({
    headcount: z.object({ id: z.string(), peopleCount: z.number().int().nullable(), confidence: z.number(), boxes: z.array(Box), checkinsAtSnap: z.number().int() }),
    presentCount: z.number().int(),
    mismatch: z.boolean(),
    detectionFailed: z.boolean(),
    aiBusy: z.boolean(),
    countedBy: z.enum(['ai', 'faces']).nullable(),
  })
  .openapi('Headcount');
export const Challenge = z
  .object({
    id: z.string(),
    sessionId: z.string(),
    headcountId: z.string().nullable(),
    type: z.enum(['visual_ping']),
    status: z.enum(['pending', 'active', 'closed']),
    startedAt: dateTime,
    expiresAt: dateTime,
  })
  .openapi('Challenge');
export const Verdicts = z.object({ verdicts: z.record(z.string(), z.enum(['pending', 'ok', 'empty_seat', 'collision', 'no_response'])) }).openapi('Verdicts');

export const LostOutcome = z.object({ accepted: z.boolean(), retryInSec: z.number() }).openapi('LostOutcome');
export const Confusion = z.object({ lost: z.number().int(), present: z.number().int(), ratio: z.number(), windowSec: z.number() }).openapi('Confusion');
export const Post = z
  .object({
    id: z.string(),
    courseId: z.string(),
    sessionId: z.string().nullable(),
    displayName: z.string().nullable(),
    anonymous: z.boolean(),
    text: z.string(),
    votes: z.number().int(),
    answered: z.boolean(),
    answer: z.string(),
    postedAt: dateTime,
  })
  .openapi('Post');
export const Themes = z.object({ themes: z.array(z.object({ title: z.string(), summary: z.string(), postIds: z.array(z.string()) })) }).openapi('Themes');
const rating = z.enum(FEEDBACK_RATINGS);
export const FeedbackStatus = z.object({ open: z.boolean(), submitted: z.boolean(), closesAt: dateTime.nullable() }).openapi('FeedbackStatus');
export const FeedbackSummary = z
  .object({
    responses: z.number().int(),
    visible: z.boolean(),
    counts: z.object({ clear: z.number(), too_fast: z.number(), too_slow: z.number(), unclear: z.number() }).nullable(),
    comments: z.array(z.object({ rating, text: z.string() })),
  })
  .openapi('FeedbackSummary');

export const PollResults = z.object({ counts: z.array(z.number().int()), total: z.number().int(), correctIndex: z.number().int().nullable() }).openapi('PollResults');
export const Poll = z
  .object({
    id: z.string(),
    sessionId: z.string(),
    question: z.string(),
    options: z.array(z.string()),
    correctIndex: z.number().int().nullable(),
    status: z.enum(['draft', 'open', 'closed']),
    source: z.enum(['manual', 'ai']),
    results: PollResults.nullable(),
    closesAt: dateTime.nullable(),
  })
  .openapi('Poll');
export const PollDrafts = z
  .object({ drafts: z.array(z.object({ question: z.string(), options: z.array(z.string()), correctIndex: z.number().int().nullable() })) })
  .openapi('PollDrafts');

const LectureSummary = z
  .object({
    tldr: z.string(),
    chapters: z.array(z.object({ startSec: z.number(), title: z.string(), summary: z.string() })),
    concepts: z.array(z.object({ term: z.string(), explanation: z.string() })),
    questions: z.array(z.object({ question: z.string(), answer: z.string() })),
  })
  .openapi('LectureSummary');
const recordingStatus = z.enum(['uploading', 'queued', 'processing', 'done', 'failed']);
export const Recording = z
  .object({
    id: z.string(),
    sessionId: z.string(),
    kind: z.enum(['media', 'transcript']),
    filename: z.string(),
    sizeBytes: z.number(),
    offsetSec: z.number(),
    status: recordingStatus,
    error: z.string(),
    summary: LectureSummary.nullable(),
    published: z.boolean(),
  })
  .openapi('Recording');
export const StartedRecording = Recording.extend({ chunkBytes: z.number().int() }).openapi('StartedRecording');
export const Received = z.object({ received: z.number().int() }).openapi('Received');
const bucket = z.object({ t: z.number(), count: z.number().int() });
export const Timeline = z
  .object({ bucketSec: z.number(), buckets: z.array(bucket), spikes: z.array(bucket.extend({ chapter: z.string().nullable() })) })
  .openapi('Timeline');
const scores = z.object({ clarity: z.number(), pace: z.number(), engagement: z.number() });
export const Coaching = z
  .object({
    coaching: z
      .object({
        scores,
        verdict: z.string(),
        tips: z.array(z.object({ title: z.string(), evidence: z.string(), atSec: z.number().nullable(), suggestion: z.string() })),
        promises: z.array(z.string()),
        language: z.array(z.string()),
        audio: z.string(),
      })
      .nullable(),
    error: z.string(),
    status: recordingStatus,
  })
  .openapi('Coaching');
export const CoachingTrend = z.array(z.object({ sessionId: z.string(), title: z.string(), startedAt: dateTime, scores })).openapi('CoachingTrend');

export const PracticeQuestion = z.object({ id: z.string(), sessionId: z.string(), question: z.string(), source: z.enum(['manual', 'ai']) }).openapi('PracticeQuestion');
export const PracticeDrafts = z.object({ drafts: z.array(z.string()) }).openapi('PracticeDrafts');
export const Material = z
  .object({ id: z.string(), sessionId: z.string(), title: z.string(), kind: z.enum(['file', 'link']), url: z.string(), filename: z.string(), addedAt: dateTime })
  .openapi('Material');

const Outline = z
  .object({
    questions: z.array(z.object({ id: z.string(), title: z.string(), sections: z.array(z.object({ id: z.string(), asked: z.string(), requirements: z.array(z.string()) })) })),
  })
  .openapi('RubricOutline');
export const Assignment = z
  .object({
    id: z.string(),
    courseId: z.string(),
    sessionId: z.string().nullable(),
    title: z.string(),
    dueAt: dateTime.nullable(),
    guideStatus: z.enum(['generating', 'ready', 'failed']),
    guideError: z.string(),
    outline: Outline.nullable(),
  })
  .openapi('Assignment');
export const Rubric = z
  .object({
    guide: z
      .object({
        questions: z.array(
          z.object({
            id: z.string(),
            title: z.string(),
            sections: z.array(z.object({ id: z.string(), asked: z.string(), requirements: z.array(z.string()), expected: z.string(), givingAway: z.string() })),
          }),
        ),
        instructions: z.string(),
      })
      .nullable(),
    notes: z.string(),
    locked: z.boolean(),
  })
  .openapi('Rubric');
const Report = z
  .object({
    marks: z.array(z.object({ id: z.string(), answered: z.boolean(), score: z.number(), meets: z.string(), missing: z.string(), direction: z.string() })),
    questions: z.array(z.object({ id: z.string(), score: z.number() })),
    mistakes: z.array(z.string()),
  })
  .openapi('HomeworkReport');
const submissionStatus = z.enum(['processing', 'done', 'failed']);
export const Submission = z
  .object({
    id: z.string(),
    assignmentId: z.string(),
    studentNumber: z.string(),
    studentName: z.string(),
    status: submissionStatus,
    error: z.string(),
    checkCount: z.number().int(),
    report: Report.nullable(),
    total: z.number().nullable(),
    late: z.boolean(),
    submittedAt: dateTime,
    reviewedAt: dateTime.nullable(),
    handedInAt: dateTime.nullable(),
    files: z.array(z.string()),
    finalStatus: submissionStatus.nullable().optional().openapi({ description: 'The AI grade of the hand-in (the four final fields) is sent to the lecturer only' }),
    finalError: z.string().optional(),
    finalReport: Report.nullable().optional(),
    finalTotal: z.number().nullable().optional(),
  })
  .openapi('Submission');
const CommonMistake = z.object({ title: z.string(), description: z.string(), count: z.number().int() }).openapi('CommonMistake');
export const SubmissionView = z
  .object({ submission: Submission, outline: Outline.nullable(), checksLeft: z.number().int(), commonMistakes: z.array(CommonMistake) })
  .openapi('SubmissionView');
export const Chart = z
  .object({
    graded: z.number().int(),
    rows: z.array(
      z.object({
        studentName: z.string(),
        studentNumber: z.string(),
        submissionId: z.string(),
        total: z.number(),
        questions: z.record(z.string(), z.number()),
        sections: z.record(z.string(), z.number()),
      }),
    ),
  })
  .openapi('Chart');
const who = z.object({ submissionId: z.string(), studentName: z.string(), studentNumber: z.string() });
export const Insights = z
  .object({
    submissionCount: z.number().int(),
    commonMistakes: z.array(CommonMistake),
    similarPairs: z.array(z.object({ a: who, b: who, similarity: z.number() })),
    builtAt: dateTime,
  })
  .nullable()
  .openapi('Insights');

export const CopilotAnswer = z
  .object({
    outcome: z.enum(['answered', 'uncovered', 'guided']).openapi({ description: '`uncovered`: the material does not answer it, and `text` is empty. `guided`: it asks for the solution of open homework' }),
    text: z.string(),
    sources: z.array(
      z.object({
        sessionId: z.string(),
        kind: z.enum(['transcript', 'summary', 'file', 'practice', 'poll']),
        lessonTitle: z.string(),
        startSec: z.number().optional(),
        materialId: z.string().optional(),
        fileTitle: z.string().optional(),
        page: z.number().int().optional(),
      }),
    ),
  })
  .openapi('CopilotAnswer');
export const WeeklyTopics = z
  .object({ questions: z.number().int(), topics: z.array(z.object({ title: z.string(), summary: z.string(), questions: z.number().int() })) })
  .openapi('WeeklyTopics');

export const ClassInsights = z
  .object({
    students: z.number().int().openapi({ description: 'The class the numbers are about: students on the roster who have signed in, or everyone who attended when there is no roster' }),
    flagged: z.array(
      z.object({
        studentNumber: z.string(),
        name: z.string(),
        reasons: z.array(z.object({ kind: z.enum(['attendance', 'concept', 'homework']), text: z.string() })),
      }),
    ),
    concepts: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        explanation: z.string(),
        level: z.number().nullable().openapi({ description: 'Mean mastery, 0–1, of the students with enough answers; null when there are none' }),
        students: z.number().int(),
        weak: z.number().int().openapi({ description: 'Students below the weak-concept threshold' }),
      }),
    ),
    proposed: z.number().int().openapi({ description: 'Concepts that wait for the lecturer' }),
  })
  .openapi('ClassInsights');
export const Attention = z.array(z.object({ courseId: z.string(), flagged: z.number().int() })).openapi('Attention');
export const OwnConcepts = z
  .array(z.object({ id: z.string(), name: z.string(), explanation: z.string(), level: z.number().nullable().openapi({ description: '0–1; null until there are enough answers' }) }))
  .openapi('OwnConcepts');
export const ConceptList = z
  .object({
    concepts: z.array(z.object({ id: z.string(), name: z.string(), explanation: z.string(), status: z.enum(['proposed', 'accepted']) })),
    items: z.array(
      z.object({
        key: z.string(),
        kind: z.enum(['poll', 'practice', 'homework']),
        where: z.string().openapi({ description: "The lesson's or the homework's title" }),
        text: z.string(),
        conceptIds: z.array(z.string()),
        source: z.enum(['ai', 'lecturer']).nullable().openapi({ description: 'Who chose the concepts; null until it is tagged' }),
      }),
    ),
  })
  .openapi('ConceptList');

export const DailyPractice = z
  .object({
    questions: z.array(z.object({ key: z.string(), question: z.string(), options: z.array(z.string()) })),
    done: z.number().int().openapi({ description: 'Questions answered today' }),
    nextDay: z.string().nullable().openapi({ description: 'When there is nothing left today: the day (YYYY-MM-DD) the next question comes back; null when nothing is scheduled' }),
  })
  .openapi('DailyPractice');
export const PracticeResult = z.object({ chosenIndex: z.number().int().openapi({ description: 'The option that counts: the first one sent for this question today' }), correct: z.boolean(), correctIndex: z.number().int(), explanation: z.string().openapi({ description: 'Empty for a poll of a past lesson' }) }).openapi('PracticeResult');
const quizFields = { question: z.string(), options: z.array(z.string()), correctIndex: z.number().int(), explanation: z.string() };
export const QuizQuestion = z.object({ id: z.string(), ...quizFields }).openapi('QuizQuestion');
export const QuizQuestions = z.array(QuizQuestion).openapi('QuizQuestions');
export const QuizDrafts = z.object({ drafts: z.array(z.object(quizFields)) }).openapi('QuizDrafts');
