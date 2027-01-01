# ADR-019: Learning events: an xAPI-style log written in the same transaction as the action

| | |
|---|---|
| **Status** | Accepted (P1), simplified and built in P2 |
| **Deciders** | Gilad Apel |
| **Scope** | How learning actions are recorded for the learner model, the Copilot report and the student's data export |
| **Related** | [ADR-001](ADR-001-database.md) · [ADR-018](ADR-018-learner-model.md) · [EDD-Events](../07-edd/events.md) · FR-EV-01 … FR-EV-03 |

## Context
Mastery (ADR-018), the Copilot's "what students asked" (FR-CP-06) and a student's data export (FR-EV-03) all need the same thing: a history of learning actions. Today those actions are spread across several collections, each in its own shape (attendance records, lost signals, poll votes, submissions). Reading them all for every estimate would couple analytics to every feature's schema.

Three properties matter:
- **No event is lost** when the action succeeds, and none exists for an action that failed.
- **Analytics never slows or breaks the lesson.** A bug in the learner model must not stop a check-in.
- **A standard shape**, so events can be exported and understood outside the system.

## Decision
- **Shape: xAPI-style statements**, after the learning-analytics standard of the ADL initiative: an `actor` (student key), a `verb` (`checked-in`, `removed`, `lost`, `answered`, `checked`, `graded`; later `asked` and `practiced`), an `object` (lesson, poll or homework; later course and practice question), a context (lesson or course), a `result` (correct, or a score of 0–1, in total and per homework section) and a time. It is not a full Learning Record Store, but the fields map one to one.
- **Written with the action, in one transaction.** `createWithEvent` and `updateWithEvent` on the repositories send the record and its event in one PocketBase batch. Both are stored, or neither is.
- **A log that consumers read.** Nothing runs on an event during the action. The learner model is a pure function of the log and is computed when it is needed.
- **Hidden from everyone.** The collection has no access rules, so only the API reads it: an event names the student behind an anonymous "I'm lost" tap.

**Changed in P2.** The P1 version of this decision also had a dispatcher that pushed each event to projections and marked it processed. The learner model is recomputed from the events anyway (ADR-018), so the dispatcher, its retries and its "processed" flag protected nothing. They were dropped before being built.

## Options considered
| Option | Event lost on a crash | Work during the action | Work to build |
|---|---|---|---|
| **A log in the same transaction** | No | One more row | A collection and two repository methods |
| The same log with a dispatcher and projections (the P1 plan) | No | One more row | Adds a timer, retries and idempotence for a result that can be recomputed |
| Emit in memory after the action succeeds | Yes, between the write and the emit | None | Least |
| Compute from the feature collections on every read | No | None | Couples analytics to every schema |
| A message broker (Kafka, NATS) | No | A network call | A new service on a 1 GB shared server |

## Consequences
- A fix in the learner model needs no replay: the next read uses it.
- PocketBase's batch API is turned on. It follows the same access rules as single requests, and nginx does not expose it, since only the API uses it.
- The event is part of the action's transaction, so an event the schema refuses would refuse the action too. The event types are checked by the compiler and by integration tests for that reason.
- Deleting a lesson, a course or a homework deletes its events. A student's export and deletion (FR-EV-03, P7) work on the `actor` field.
- Lessons held before P2 have no events. `npm run backfill:events -w apps/api` rebuilds them from the actions' own records (built in P4, when the first consumer needed them): check-ins, poll answers, and the latest check and hand-in of each homework. A rebuilt poll answer has its poll's time and a rebuilt grade the hand-in's time, because those records keep no time of their own. "I'm lost" taps are not rebuilt, since nothing reads them by student.
- The "I'm lost" event must never reach the lecturer with a name: the student's screen promises that the tap is anonymous. ADR-018 was corrected accordingly.

## Evidence
- `learningEvents.int.test.ts`, on a real PocketBase: a refused event takes its action back; a refused action leaves no event; three votes at the same moment give one vote and one event; the lecturer and students are refused; deleting the course or the homework deletes the events.
- **Cost** (2027-01-01, PocketBase 0.40.6 in a container with 1 CPU and 160 MB, Linux disk, time of one write from the API):

  | Load | Record only, p50 / p95 | Record and event, p50 / p95 |
  |---|---|---|
  | 300 check-ins within 10 s | 18 / 21 ms | 16 / 23 ms |
  | 300 at the same moment | 139 / 224 ms | 130 / 233 ms |
  | 80 at the same moment | 25–41 / 30–45 ms | 68–76 / 100–110 ms |
