# ADR-022: Daily practice: multiple choice, FSRS, and a schedule replayed from the events

| | |
|---|---|
| **Status** | Accepted (P5) |
| **Deciders** | Gilad Apel |
| **Scope** | What a student practises each day, how an answer is marked, when a question returns, and how the reminder is sent (F13) |
| **Related** | [ADR-018](ADR-018-learner-model.md) · [ADR-019](ADR-019-learning-events.md) · FR-AP-01 … FR-AP-04 · goal G-7 |

## Context
Each student should practise what they are weak at, a few minutes at a time (goal G-7). Four questions needed an answer:
1. **What is a practice question?** The lecture page already has open review questions, but they have no answer to mark.
2. **Who marks the answer?** The result updates mastery (FR-AP-03), and mastery can reach the lecturer.
3. **When does a question come back?**
4. **How does a reminder reach a phone** without a mobile app?

The constraints: the model's free quota is 500 calls a day for the whole project, the server has 1 GB, and the screen must stay calm (ADR-020).

## Decision
- **Practice is multiple choice, marked by code.** The set mixes two sources:
  - closed polls of the course that have a right answer, including polls from lessons the student missed;
  - the course's **question bank**: questions per concept, drafted by the AI from the published material and published by the lecturer one by one.
- **Open review questions stay as they are**, on the lecture page, and are not part of the daily set.
- **FSRS-6 decides when a question returns**, with the published default weights, through the `ts-fsrs` library. A right answer is "Good" and a wrong one is "Again". Intervals are whole days, at most 30, because a course lasts one semester.
- **No schedule is stored.** `PracticeScheduler` replays the student's earlier answers from the learning events (lesson polls and practice) and gets the same schedule every time. A change of parameters needs no migration.
- **At most 5 questions a day per course.** First the ones that are due, then new ones, one concept after another from the weakest.
- **The reminder is Web Push**, at most one a day, in the hour before a weekly meeting, and only when something is waiting. It is off until the student turns it on.

## Options considered

**Marking**

| Option | Objective | Model calls | Notes |
|---|---|---|---|
| **Multiple choice, marked by code** | Yes | None per answer | Can be guessed: the mastery model already accounts for it (guess = 1 / options) |
| The student rates themselves, as in Anki | No | None | The rating reaches the lecturer through mastery, so a student has a reason to rate high |
| The AI marks an open answer | Mostly | 1 per answer | 100 students × 5 answers is the whole daily quota |

**Scheduling**

| Option | Notes |
|---|---|
| **FSRS-6 through `ts-fsrs`** (MIT) | The open scheduler that Anki offers today; an explicit memory model, with default weights its authors fitted on real reviews |
| SM-2 | Simple to write; no model of forgetting, and every mistake shortens all the later intervals |
| FSRS-7 | Newer; schedules in fractions of a day after a mistake, which does not fit one short set a day |
| Our own implementation of FSRS | The formulas are public, but a copy would only add a place for mistakes |

**Reminder**

| Option | Notes |
|---|---|
| **Web Push with VAPID keys** | Free, no account with a provider, the content is encrypted end to end. On an iPhone it works only after the site is added to the home screen |
| Email | Needs a mail provider and a sending domain |
| WhatsApp or SMS | Costs money, needs phone numbers the system does not have |

## Consequences
- A student who saw the right answer yesterday may remember the option and not the idea. Spacing reduces this and does not remove it, so mastery from practice alone is an optimistic estimate.
- Practice is never a signal by itself: a student who does not practise is not flagged and the lecturer is not told. Wrong answers do lower mastery, as they do in a poll.
- The right answer of a bank question is known only to the API until the student answers.
- The server sends requests to addresses that browsers give it, so only the push services of Google, Mozilla, Apple and Microsoft are accepted.
- Without VAPID keys in the environment the reminder is not offered, and everything else works.
