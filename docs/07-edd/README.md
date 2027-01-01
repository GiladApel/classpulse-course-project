# Engineering Design (EDD): ClassPulse

> Assignment step 7. How each component is built: low-level classes, algorithms, data, sequences, errors,
> configuration, alternatives and tests. The whole-system view is the [SDD](../06-sdd.md). Class and method names here
> are the contract for `apps/api/src`: one folder per package, one file per class.

## Component EDDs

| EDD | Package | SDD | Requirements |
|-----|---------|-----|--------------|
| [EDD-Attendance](attendance.md) | `attendance/` (sessions, check-in, export) | §2.3 | FR-ATT |
| [EDD-Courses](courses.md) | `attendance/` (courses, roster, email identity), `admin/` | §2.4 | FR-AD, FR-EN, FR-TT |
| [EDD-AntiFraud](anti-fraud.md) | `challenge/` | §2.5 | FR-AF |
| [EDD-LiveClass](live-class.md) | `engagement/` | §2.6 | FR-BC, FR-PL, FR-FB |
| [EDD-LectureContent](lecture-content.md) | `content/` (recordings, materials, practice) | §2.7 | FR-VS, FR-LP |
| [EDD-Homework](homework.md) | `content/` (homework) | §2.7 | FR-HW |
| [EDD-AI](ai.md) | `ai/` | §2.8 | the AI parts of the above |
| [EDD-Events](events.md) | `events/` | §2.11 | FR-EV |
| [EDD-Learning](learning.md) | `learning/` | §2.12 | FR-MS |
| [EDD-Practice](practice.md) | `practice/` | §2.12 | FR-AP |
| [EDD-Institution](institution.md) | `department/`, `CourseStaff`, `CourseCalendar`, `GradeExport` | §2.14 | FR-IN |
| [EDD-Copilot](copilot.md) | `copilot/` | §2.13 | FR-CP, NFR-15 |
| [EDD-Infrastructure](infra.md) | `infra/` | §2.9 | exports, storage, time |
| [EDD-Web](web.md) | `apps/web/src` (screens, primitives, hooks) | §2.1 | NFR-09, NFR-10 |

Every component EDD has the same eight parts: 1 classes, 2 algorithms and rules, 3 data, 4 sequences, 5 errors and edge cases, 6 configuration and performance, 7 alternatives, 8 testing. In the sequence diagrams `PB` is PocketBase, reached through the `Pb*Repository` classes.

## Design patterns

| Pattern | Where |
|---------|-------|
| Strategy | `LLMProvider`, `PeopleCounter`, `SpreadsheetExporter`, `ImageProcessor`, `PushSender` |
| Factory | `LLMProviderFactory`, `ChallengeFactory` |
| Adapter | `GeminiProvider` (the Google GenAI SDK behind `LLMProvider`) |
| Chain of Responsibility | `CheckInRule[]` evaluated by `AttendanceService` |
| Template Method | `Challenge.start / accept / close` with `validatePayload` and `evaluate` in subclasses |
| State | `Challenge`, `Poll`, `Session`, `Submission`, `Recording` (diagrams below) |
| Repository | `Repository<T>`, `PbRepository<T>`, `InMemoryRepository<T>` |
| Observer | PocketBase realtime (subject) → web clients (observers) |
| Dependency injection | `container.ts` composition root |

## Domain model

```mermaid
classDiagram
  direction LR
  class User {
    +id: string
    +name: string
    +email: string
    +studentId: string
    +role: Role
  }
  class Course {
    +id: string
    +code: string
    +name: string
    +termStart: Date
    +termEnd: Date
  }
  class Enrollment {
    +email: string
    +studentNumber: string
    +name: string
    +addedAt: Date
  }
  class CourseSlot {
    +weekday: number
    +starts: string
    +ends: string
    +room: string
  }
  class Session {
    +id: string
    +title: string
    +status: SessionStatus
    +startedAt: Date
    +endedAt: Date
    +questionsPaused: boolean
  }
  class AttendanceRecord {
    +id: string
    +studentNumber: string
    +deviceId: string
    +checkedInAt: Date
    +method: CheckInMethod
    +status: AttendanceStatus
    +note: string
  }
  class Headcount {
    +id: string
    +peopleCount: number
    +confidence: number
    +boxes: Box[]
    +checkinsAtSnap: number
  }
  class ChallengeData {
    +id: string
    +type: ChallengeType
    +status: ChallengeStatus
    +expiresAt: Date
  }
  class ChallengeResponse {
    +studentNumber: string
    +tap: Point
    +verdict: Verdict
  }
  class LostSignal {
    -studentNumber: string
    +at: Date
  }
  class FeedPost {
    +id: string
    +text: string
    +anonymous: boolean
    +displayName: string | null
    +votes: number
    +answered: boolean
    +answer: string
  }
  class PostVote {
    +voterNumber: string
  }
  class Poll {
    +id: string
    +question: string
    +options: string[]
    -correctIndex: number | null
    +status: PollStatus
    +source: PollSource
    +results: PollResults
    +closesAt: Date
  }
  class PollVote {
    +studentNumber: string
    +optionIndex: number
  }
  class Recording {
    +id: string
    +kind: media | transcript
    +offsetSec: number
    +status: RecordingStatus
    +summary: LectureSummary
    +published: boolean
    -coaching: LectureCoaching
  }
  class Assignment {
    +id: string
    +title: string
    +dueAt: Date
    +guideStatus: GuideStatus
    -outline: GuideOutline
    -guide: ReviewGuide
    -rubricNotes: string
  }
  class Submission {
    +id: string
    +status: SubmissionStatus
    +checkCount: number
    +report: HomeworkReport
    +total: number
    +late: boolean
    +handedInAt: Date
    -finalReport: HomeworkReport
    -finalTotal: number
  }
  class AssignmentInsights {
    +commonMistakes: CommonMistake[]
    -similarPairs: SimilarPair[]
  }
  class PracticeQuestion {
    +id: string
    +question: string
    +source: manual | ai
  }
  class LessonFeedback {
    +rating: FeedbackRating
    +comment: string
    +submittedAt: Date
  }
  class Material {
    +id: string
    +title: string
    +kind: file | link
    +url: string
    +filename: string
  }

  User "1" --> "*" Course : teaches
  Course "1" *-- "*" Enrollment : roster
  Course "1" *-- "*" CourseSlot : timetable
  Course "1" *-- "*" Session
  Course "1" *-- "*" FeedPost : course forum
  Session "1" *-- "*" AttendanceRecord
  User "1" --> "*" AttendanceRecord : attends
  Session "1" *-- "*" Headcount
  Headcount "1" --> "*" ChallengeData : triggers
  ChallengeData "1" *-- "*" ChallengeResponse
  Session "1" *-- "*" LostSignal
  Session "1" *-- "*" FeedPost : lesson forum
  FeedPost "1" *-- "*" PostVote
  Session "1" *-- "*" Poll
  Poll "1" *-- "*" PollVote
  Session "1" *-- "0..1" Recording
  Course "1" *-- "*" Assignment
  Assignment "1" *-- "*" Submission
  User "1" --> "*" Submission : submits
  Assignment "1" *-- "0..1" AssignmentInsights
  Session "1" *-- "*" PracticeQuestion
  Session "1" *-- "*" Material
  Session "1" *-- "*" LessonFeedback
```

Fields marked `-` are hidden in PocketBase: only the API reads them ([data dictionary](../04-srs.md#b-data-dictionary)).

## State machines

Each machine is tested transition by transition (TC references in the [STD](../08-stp-std.md)).

### Session
```mermaid
stateDiagram-v2
  [*] --> active : start() / new qr_secret
  active --> ended : end() / open comments for 7 days (class photos kept 24 h)
  ended --> [*]
  note right of active : check-ins, polls, I'm lost, lesson questions
  note right of ended : comments, after-class check, materials, read-only forum
```

### Challenge
```mermaid
stateDiagram-v2
  [*] --> pending : ChallengeFactory.create()
  pending --> active : start(now, durationSec)
  active --> active : accept() [eligible, first answer, before expiresAt]
  active --> closed : close() [now >= expiresAt or lecturer closes] / label responses, flag records
  closed --> [*]
```

### Poll
```mermaid
stateDiagram-v2
  [*] --> draft : create(draft, source)
  draft --> open : open(durationSec) [lesson active] / close any other open poll, set closesAt
  open --> open : vote() [member, first vote]
  open --> closed : close() [lecturer] or closeExpired() [now >= closesAt] / tally results, reveal answer
  closed --> [*]
```

### Submission (homework)
```mermaid
stateDiagram-v2
  [*] --> processing : check() [rubric ready, checks left]
  processing --> done : review ok / checkCount + 1
  processing --> failed : review error / previous report kept
  done --> processing : check() [checkCount < 2]
  failed --> processing : check()
  done --> handedIn : handIn() [confirmed]
  failed --> handedIn : handIn()
  handedIn --> graded : gradeFinal() ok
  handedIn --> gradingFailed : gradeFinal() error
  gradingFailed --> handedIn : retryFinal()
  graded --> [*]
```

### Recording
```mermaid
stateDiagram-v2
  [*] --> uploading : start(meta)
  uploading --> uploading : appendChunk(offset) [no gap]
  uploading --> queued : complete() [all bytes received]
  queued --> processing : BackgroundQueue runs process()
  processing --> done : summary ok / then lecturer report, file deleted
  processing --> failed : error / file deleted
  uploading --> failed : restart (recoverInterrupted)
  queued --> failed : restart (recoverInterrupted)
  done --> [*]
  failed --> [*]
```

## API

The contract for anyone calling the ClassPulse API.

### Overview and authentication
- **Base URL:** `https://classpulse.giladautomation.com/api` (locally `http://localhost:8787`, or `/api` through the Vite proxy). No version prefix: the API and the web app are deployed together.
- **Authentication:** sign in through PocketBase (Google OAuth for students, password for lecturers in tests), then send `Authorization: Bearer <PocketBase token>`. Every route except `/health`, `/openapi.json` and `/docs` needs it (`401 UNAUTHENTICATED`).
- **Roles:** a route for a `lecturer` also checks that the course or lesson is theirs (`403` or `404` otherwise); `admin` means an email in `ADMIN_EMAILS`; the others are for any signed-in user, and the service checks course membership.
- **Bodies:** JSON, except file uploads (`multipart/form-data`) and recording chunks (raw bytes).

### Endpoint reference
The list of routes is generated from the code: [API reference](../api/README.md), with every request and response in [openapi.json](../api/openapi.json). The running API serves the same document at `/api/openapi.json` and a page for reading it at `/api/docs`. A route is declared once, next to its handler, and CI fails when the generated files are stale ([ADR-021](../adr/ADR-021-api-contract.md)).

### Responses and errors
Success returns JSON (`201` when something is created, `202` when work is queued). Every error has the same body:

```json
{ "code": "SESSION_ENDED", "message": "השיעור כבר הסתיים" }
```

| Status | When | Examples of `code` |
|--------|------|--------------------|
| 400 | Invalid body or token format | `VALIDATION`, `TOKEN_INVALID` |
| 401 | No or bad sign-in | `UNAUTHENTICATED` |
| 403 | Wrong role | `FORBIDDEN` |
| 404 | Not found, or not yours | `NOT_FOUND` |
| 409 | A business rule refused it | `SESSION_ENDED`, `NOT_IN_COURSE`, `ALREADY_VOTED`, `RUBRIC_LOCKED`, `EMAIL_IN_ROSTER` … (each component EDD lists its codes) |
| 422 | A check-in rule refused it | `TOKEN_EXPIRED`, `DEVICE_IN_USE`, `REMOVED` |
| 429 | Too many requests from one user | `TOO_MANY_REQUESTS`, with `Retry-After` in seconds |
| 500 | Unexpected | `INTERNAL` (details only in the server log) |

`message` is Hebrew, ready to show to the user, except for `VALIDATION`: it means the client sent something its own form should have stopped, and names the field in English.

### Examples
Check in:
```http
POST /api/checkins
Authorization: Bearer eyJhbGciOi…
Content-Type: application/json

{ "token": "s7k2…", "deviceId": "d-81f3" }
```
```json
201 Created
{ "record": { "id": "r1", "sessionId": "s1", "studentNumber": "000412907731", "studentName": "דנה כהן", "checkedInAt": "2026-11-26T08:02:11.000Z",
              "method": "qr", "status": "present", "note": "" },
  "alreadyCheckedIn": false, "sessionTitle": "הרצאה 5" }
```

Open a hand-written poll that closes after 2 minutes:
```http
POST /api/sessions/s1/polls
{ "question": "מה הכי קשה עד עכשיו?", "options": ["Strategy", "Observer", "State"], "open": true, "durationSec": 120 }
```
```json
201 Created
{ "id": "p1", "sessionId": "s1", "question": "מה הכי קשה עד עכשיו?", "options": ["Strategy", "Observer", "State"],
  "correctIndex": null, "status": "open", "source": "manual", "results": null, "closesAt": "2026-11-26T08:12:00.000Z" }
```

Fix a roster email:
```http
PUT /api/courses/c1/enrollments/e7
{ "email": "dana.cohen@gmail.com" }
```
```json
200 OK
{ "id": "e7", "email": "dana.cohen@gmail.com", "studentNumber": "000412907731", "name": "דנה כהן" }
```
An email already on the roster returns `409 {"code": "EMAIL_IN_ROSTER", …}`.

### Limits and changes
- Uploads: class photo ≤ 15 MB; slide ≤ 10 MB; roster ≤ 5 MB; lecture files ≤ 50 MB; homework PDF ≤ 20 MB; a solution is one PDF or ≤ 10 photos, ≤ 20 MB; transcripts ≤ 2 MB; recordings ≤ 2 GB in 50 MB chunks (Cloudflare caps a request at 100 MB).
- Rate rules in the domain: "I'm lost" once per 60 s; 2 homework feedback checks; one vote per poll and per post; poll timers 30 s–30 min.
- One user: 300 requests a minute; routes that call the AI (their description in the contract says so) 20 times in 10 minutes and 100 a day.
- No pagination: lists are per lesson or per course and stay small.
- Changes are listed in the Git history; a breaking change does not build until the web app, which is typed from the contract, is changed with it.

## SOLID

| Principle | Evidence |
|-----------|----------|
| SRP | Each check-in rule and AI task is its own class; `SeatHitTester` is pure geometry; `StudentLinker` only links identities |
| OCP | A new rule, challenge type, exporter or LLM vendor is a new class; existing code is unchanged |
| LSP | Any `LLMProvider`, `Challenge` subclass or `SpreadsheetExporter` can replace its base in tests and production |
| ISP | Small interfaces: `LLMProvider` (one method), `CheckInRule`, `ImageProcessor`, `LessonParticipation`; services take `Pick<Service, …>` of only the methods they call |
| DIP | Services depend on `Repository`, `LLMProvider`, `Clock` and `ImageProcessor`; concrete classes are bound only in `container.ts` |
