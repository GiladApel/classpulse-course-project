# EDD-Events

> Package `events/`: the record of every learning action.
> SDD §2.11. Serves FR-EV-01 … FR-EV-02. Design decision: [ADR-019](../adr/ADR-019-learning-events.md).

## 1. Classes

```mermaid
classDiagram
  direction LR
  class LearningEvent {
    <<interface>>
    +at Date
    +actor string
    +verb LearningVerb
    +object LearningObject
    +context sessionId or courseId
    +result LearningResult
  }
  class learningEvents {
    <<module>>
    +checkedIn(record, at) LearningEvent
    +removed(record, at) LearningEvent
    +lost(signal) LearningEvent
    +answered(poll, studentNumber, optionIndex, at) LearningEvent
    +practiced(courseId, studentNumber, item, correct, at) LearningEvent
    +reviewed(verb, assignment, studentNumber, review, at) LearningEvent
  }
  class EventfulRepository~T~ {
    <<interface>>
    +createWithEvent(data, event) T
    +updateWithEvent(id, data, event) T
  }
  class PbRepository~T~ {
    -withEvent(event, write) T
  }
  class InMemoryRepository~T~ {
    +events LearningEvent[]
  }
  learningEvents ..> LearningEvent : builds
  EventfulRepository ..> LearningEvent
  PbRepository ..|> EventfulRepository
  InMemoryRepository ..|> EventfulRepository
  AttendanceService --> learningEvents
  ConfusionMeter --> learningEvents
  PollService --> learningEvents
  HomeworkAnalysisService --> learningEvents
  DailyPractice --> learningEvents
```

## 2. Algorithms and rules

| Action | Verb | Object | Result |
|--------|------|--------|--------|
| Check-in by QR, manual approval, approval after a removal | `checked-in` | lesson | — |
| The lecturer removes a check-in | `removed` | lesson | — |
| "I'm lost", when it is counted | `lost` | lesson | — |
| A question to the Course Copilot | `asked` | course | — |
| A vote in a poll | `answered` | poll | `correct`: true, false, or null in an opinion poll |
| An answer in the daily practice | `practiced` | question of the bank, or poll | `correct`: true or false |
| A finished practice check | `checked` | homework | `score` and `sections`, each 0–1 |
| A graded hand-in | `graded` | homework | `score` and `sections`, each 0–1 |

- **One event per change.** A repeated check-in, a tap inside the cooldown, a second vote, a second removal and a failed AI review change nothing, so they leave no event.
- **Separate methods, not an optional argument.** A repository that overrides `create` cannot drop an event by mistake, because `createWithEvent` is another method.
- **A removal is an event, not a deletion.** The log keeps what happened; a reader applies `removed` to the earlier `checked-in`.

## 3. Data
`learning_events` in the [data dictionary](../04-srs.md#b-data-dictionary). A lesson event stores the lesson only, because the lesson knows its course; a homework event and a practice event store the course. The `session`, `course` and `assignment` relations delete an event with its source.

## 4. Sequences

**SD-E1 · A check-in and its event**

```mermaid
sequenceDiagram
  actor S as Student
  participant A as AttendanceService
  participant E as learningEvents
  participant R as PbAttendanceRepository
  participant PB as PocketBase
  S->>A: checkIn(ctx), every rule passed
  A->>E: checkedIn(record, now)
  E-->>A: event
  A->>R: createWithEvent(record, event)
  R->>PB: POST /api/batch (attendance_records, learning_events)
  alt both accepted
    PB-->>R: both stored, realtime event for the record
    R-->>A: record
  else one refused (for example, already checked in)
    PB-->>R: 400, nothing stored
    R-->>A: error
    A->>R: findBySessionAndStudentNumber
    R-->>A: the first record
  end
```

## 5. Errors and edge cases
- Two removals or two approvals at the same moment: `AttendanceService` runs the changes of one student's record one at a time (`KeyedLock`), so only the first leaves an event.
- Two scans at the same moment: the unique index refuses the second batch, so its event is not stored either.
- An event the schema refuses fails the action. Integration tests write every verb to a real PocketBase.

## 6. Configuration and performance
- The migration turns on PocketBase's batch API: at most 10 requests in a batch, 5 s timeout. The API uses 2.
- nginx answers 404 on `/pb/api/batch`; the API reaches PocketBase directly.
- Cost: see the table in [ADR-019](../adr/ADR-019-learning-events.md#evidence).

## 7. Alternatives considered
See [ADR-019](../adr/ADR-019-learning-events.md#options-considered).

## 8. Testing
- **Unit:** `AttendanceService.test.ts`, `engagement.test.ts` and `content.test.ts` check which actions leave an event, and its content.
- **Integration:** `learningEvents.int.test.ts` (atomicity, concurrency, access, deletion).
