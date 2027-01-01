# EDD-Practice

> Package `practice/`: a few questions a day for each student, when each one returns, and the reminder.
> SDD §2.12. Serves FR-AP-01 … FR-AP-04. Design decision: [ADR-022](../adr/ADR-022-daily-practice.md). Privacy: [impact assessment](../12-privacy-assessment.md).

## 1. Classes

```mermaid
classDiagram
  direction LR
  class DailyPractice {
    +today(courseId, studentNumber) Today
    +answer(courseId, student, key, optionIndex) PracticeResult
  }
  class PracticeScheduler {
    +dueDay(reviews) day
    +select(items, reviews, mastery, now, limit) DailySet
  }
  class QuizBank {
    +ofConcept(concept) QuizQuestion[]
    +draft(concept) QuizDraft[]
    +publish(concept, draft) QuizQuestion
    +get(id) QuizQuestion
    +remove(question) void
    +practicable(courseId) PracticeItem[]
  }
  class PracticeReminder {
    +publicKey string
    +subscribe(student, subscription) void
    +isOn(userId, endpoint) boolean
    +unsubscribe(userId, endpoint) void
    +sendDue() number
  }
  class PushSender {
    <<interface>>
    +publicKey string
    +send(to, message) sent or gone or failed
  }
  class QuizDrafter {
    +draft(concept, passages, existing) QuizDraft[]
  }
  class RetrievalService {
    <<interface>>
    +search(courseId, query, limit) Passage[]
  }
  class CourseCache~T~ {
    +get(courseId) T
  }
  DailyPractice --> QuizBank
  DailyPractice --> PracticeScheduler
  DailyPractice --> CourseInsights : masteryOf
  DailyPractice --> LearningEventReader
  DailyPractice --> KeyedLock
  QuizBank --> ConceptMap
  QuizBank --> RetrievalService
  QuizBank --> QuizDrafter
  QuizBank --> CourseCache
  PracticeReminder --> DailyPractice
  PracticeReminder --> PushSender
  WebPushSender ..|> PushSender
```

`PracticeScheduler` is pure. `QuizDrafter` lives in `ai/` and `WebPushSender` in `infra/`. The passages come from the Course Copilot's index, so a draft is written from the same published material the Copilot answers from.

## 2. Algorithms and rules

**What can be practised.** `QuizBank.practicable` joins two sources, both multiple choice with a known right answer:
- the lecturer's bank: questions written for one accepted concept;
- the course's closed polls. A student who missed the lesson gets them too. An open poll and an opinion poll are left out.

**Drafting.** The AI proposes up to 4 questions for a concept from the 6 passages that fit it best. Nothing is saved until the lecturer publishes a draft. The order of the options is shuffled by code, because models tend to put the right one first.

**When a question returns.** FSRS-6 with its default weights. Every earlier answer of the student to the question, in a lesson or in practice, is replayed in order: right is "Good", wrong is "Again". The result is a whole number of days, from 1 to 30. Nothing about the schedule is stored.

**Today's set.** At most 5 questions a day per course:
1. what is due, the longest overdue first;
2. then new questions, one from each concept in turn, starting from the concept the student knows least.

Days are calendar days in Israel (`dayOf`), and FSRS gets days and not times. So a question due tonight is due this morning, and the night the clock changes does not bring one back early. When nothing is left, the student sees the day the next question returns.

**Marking.** Code compares the chosen option. A question that is not due is refused: otherwise a student who knows an answer could send it every day and raise their own mastery. The answer and its `practiced` event are written together ([ADR-019](../adr/ADR-019-learning-events.md)), and the event moves mastery like a poll answer does.

**The reminder.** A timer runs every minute. It sends when all of these hold: a weekly meeting of the course starts within the next 60 minutes, the term is on, the student is a member and turned reminders on, questions are waiting, and no reminder went out today to that browser.
- The day is recorded before the message is sent. If one of the two fails, a missing reminder is better than one every minute.
- A busy push service is tried three times, a minute apart. One student's failure stops nobody else.
- A student with nothing waiting is looked at again after 15 minutes. Ten messages are sent at a time, and none after the lesson started.

## 3. Data
`quiz_questions`, `practice_answers` and `push_subscriptions` ([data dictionary](../04-srs.md#b-data-dictionary)). No client can read any of them. A unique index on course, student, day and question makes a second answer impossible even if two requests pass the check together.

## 4. Sequences

**SD-P1 · A student practises**

```mermaid
sequenceDiagram
  actor S as Student
  participant D as DailyPractice
  participant B as QuizBank
  participant E as LearningEventReader
  participant P as PracticeScheduler
  participant PB as PocketBase
  S->>D: GET /courses/:id/daily
  D->>B: practicable(courseId)
  D->>E: the student's own events
  D->>P: select(items, earlier answers, mastery)
  P-->>S: up to 5 questions, without the answers
  loop each question
    S->>D: POST /courses/:id/daily (key, option)
    alt already answered today
      D-->>S: the first result
    else
      D->>PB: answer + practiced event, one batch
      D-->>S: right or wrong, the right option, why
    end
  end
```

**SD-P2 · A reminder before the lesson**

```mermaid
sequenceDiagram
  participant T as Timer, every minute
  participant R as PracticeReminder
  participant D as DailyPractice
  participant W as WebPushSender
  participant V as Browser's push service
  actor S as Student
  T->>R: sendDue()
  R->>R: meetings that start within the hour
  loop each subscriber who is a member
    R->>D: today(courseId, student)
    alt questions are waiting
      R->>W: send(course name, how many, link)
      W->>V: encrypted message
      V-->>S: notification, a tap opens the questions
    end
  end
```

## 5. Errors and edge cases

| Code | When |
|------|------|
| `PRACTICE_DONE` | A sixth question on the same day |
| `QUESTION_GONE`, `NOT_DUE` | The question was deleted, or answered elsewhere, while the page was open; the page goes on to the next one |
| `DRAFT_LIMIT` | More than 30 requests for drafts in a course in one day |
| `INVALID_OPTION`, `INVALID_QUESTION` | An option that does not exist; a draft with an empty or repeated option |
| `CONCEPT_NOT_ACCEPTED` | Publishing a question for a concept the lecturer did not accept |
| `NO_MATERIAL` | Asking for drafts before anything was published |
| `PUSH_OFF`, `INVALID_ENDPOINT` | The server has no push keys; the address is not a browser push service |

- **Two taps at once, or the same question from two tabs:** one answer, under a lock per student and course. The first choice counts, and the page shows that one.
- **A question is deleted:** it leaves the set, and earlier answers to it stop counting towards mastery.
- **The browser dropped the subscription** (the push service answers 404 or 410): the row is deleted.
- **A phone that changes hands:** signing out turns its reminders off. If the earlier student only closed the page, the browser's subscription is dropped when the next student opens a course, because the server says it is not theirs.
- **The switch and the server disagree:** the browser asks the server whether its subscription is known (`POST /reminders/status`), and a subscription that could not be saved is undone.
- **The server was down in the hour before a lesson:** no reminder, and none is sent late.

## 6. Configuration and performance

| Item | Value |
|------|-------|
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | env, optional. Without them the reminder is not offered. Create a pair with `npx web-push generate-vapid-keys` |
| Questions a day, longest interval | `DAILY_QUESTIONS` = 5, `MAX_INTERVAL_DAYS` = 30 in `PracticeScheduler.ts` |
| Model calls | One per request for drafts, at most 30 a day per course. Marking and choosing questions need none; opening the practice can start the matching of questions that still have no concept ([EDD-Learning](learning.md)) |
| Browsers per student | The newest 5 |
| The course's questions | Kept in memory for 10 minutes, or until a question or concept changes |
| A reminder that is not delivered within an hour | Dropped by the push service |

## 7. Alternatives considered
Self-rating, answers marked by the AI, SM-2, FSRS-7, email and WhatsApp are compared in [ADR-022](../adr/ADR-022-daily-practice.md). One smaller choice:

| Alternative | Why not |
|-------------|---------|
| Store each question's next date | A second copy of what the events already say, and a migration whenever the scheduler changes |

## 8. Testing
- **Unit:** `practice/practice.test.ts`. Property-based tests check that a question returns after 1 to 30 whole days in any reading order, and that a wrong last answer never delays it more than a right one.
- **HTTP:** `app.practice.test.ts` (drafts, the daily limit, marking, mastery, access, reminders with a fixed clock and a fake `PushSender`: one failing student, a failing database, a busy service, the term). `infra/WebPushSender.test.ts` checks how the push service's answers are read.
- **Integration:** `integration/practice.int.test.ts` against the real PocketBase (atomic write, two answers at once, access, deletion).
- **Web:** `components/practice.test.tsx`; `lib/reminders.test.ts` runs the switch, signing out and the real `push-sw.js` against a fake browser. **E2E:** `e2e/practice.spec.ts` (TC-107).
- **By hand:** a real message through Microsoft's push service to Edge (field test T13). Delivery to a phone was not tried yet: it needs the site over HTTPS.
