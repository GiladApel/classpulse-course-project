# ADR-019: Learning events: xAPI-style statements written through an outbox in the same batch as the action

| | |
|---|---|
| **Status** | Accepted (P1); built in P2 |
| **Deciders** | Gilad Apel |
| **Scope** | How learning actions are recorded for the learner model, the Copilot report and the student's data export |
| **Related** | [ADR-001](ADR-001-database.md) · [ADR-018](ADR-018-learner-model.md) · FR-EV-01 … FR-EV-03 |

## Context
Mastery (ADR-018), the Copilot's "what students asked" (FR-CP-06) and a student's data export (FR-EV-03) all need the same thing: a history of learning actions.

Today those actions are spread across a dozen collections, each in its own shape: attendance records, lost signals, poll votes, practice checks, submissions. Reading them all for every estimate couples analytics to every feature's schema.

Three properties matter:
- **An event is never lost** when the action succeeds.
- **The action never fails** because analytics failed.
- **Events use a standard shape**, so they can be exported and understood outside the system.

## Decision
- **Shape: xAPI-style statements**, the learning-analytics standard of the ADL initiative.
  - Each statement has an `actor` (student key), a `verb` (`checked-in`, `lost`, `answered`, `practised`, `checked`, `graded`, `asked`), an `object` (type and id: poll, practice question, homework section, concept), a `context` (course, lesson), a `result` (correct, score 0–1, duration) and a `timestamp` from `Clock`.
  - It is stored in a `learning_events` collection that only the API writes. It is not a full xAPI LRS, but the fields map one to one, so an export can be valid xAPI.
- **Outbox in the same transaction.**
  - The API writes an action's record and its event in one PocketBase batch request (`/api/batch`, transactional). The batch API is turned on in the PocketBase settings by a migration.
  - The event goes into `learning_events` with `processed = false`.
- **Dispatcher.** A `LearningEventDispatcher` on the existing timer reads unprocessed events in order and calls the projections (`MasteryProjector`, the Copilot's question log), then marks each event processed.
  - A failed projection leaves its event unprocessed, to be retried.
  - Projections are idempotent, because an event id is processed once per projection.
- **Backfill.** A one-time migration job turns existing records (check-ins, votes, checks, grades) into events, so the learner model starts with the course's history.

## Options considered
| Option | Event lost on crash | Action fails if analytics fails | Work |
|---|---|---|---|
| **Outbox in the same PocketBase batch** | No | No | A collection, a dispatcher, batch writes in the services that emit |
| Emit in memory after the action succeeds | Yes, between the write and the emit | No | Least |
| Compute from the feature collections on every read | No | No | Couples analytics to every schema; slow as data grows |
| A message broker (Kafka, NATS) | No | No | A new service on a 1 GB shared server; far beyond the need |

## Consequences
- Every emitting service writes through a small `EventSink` port (batch-aware in production, a list in tests), so the domain stays free of PocketBase.
- The learner model is a projection, so it can be rebuilt from scratch at any time: a bug fix in BKT is followed by a replay.
- Events contain the student key, so retention and deletion (FR-EV-03) apply to them. An admin deletion removes the actor's events and keeps only anonymous counts.

## Evidence
To be recorded in P2: an integration test that kills the dispatcher mid-run and shows no event lost or projected twice, and an integration test that the batch writes both records or neither.
