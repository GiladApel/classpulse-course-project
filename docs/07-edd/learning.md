# EDD-Learning

> Package `learning/`: which concepts a course teaches, how well each student knows them, and who may need attention.
> SDD §2.12. Serves FR-MS-01 … FR-MS-06 and FR-AP-03. Design decision: [ADR-018](../adr/ADR-018-learner-model.md). Privacy: [impact assessment](../12-privacy-assessment.md).

## 1. Classes

```mermaid
classDiagram
  direction LR
  class CourseInsights {
    +ofClass(courseId) ClassInsights
    +numbers(courseId) CourseNumbers
    +ofStudent(courseId, studentNumber) OwnConcept[]
    +attention(lecturerId) flagged per course
    +masteryOf(courseId, studentNumber) Map~conceptId, Mastery~
  }
  class CourseCache~T~ {
    +get(courseId) T
  }
  class ConceptMap {
    +ensure(courseId) void
    +revision(courseId) number
    +sync(courseId) void
    +list(courseId) Concept[]
    +items(courseId) TaggedItem[]
    +accept(courseId, ids) void
    +rename(concept, name) Concept
    +remove(concept) void
    +setTags(courseId, item, conceptIds) void
    +touch(courseId) void
  }
  class CourseQuestions {
    +of(courseId) TaggableItem[]
  }
  class ConceptTagger {
    +tag(items, concepts) Map~item, conceptIds~
  }
  class MasteryEstimator {
    +next(known, correct, guess) number
    +estimate(answers) Map~conceptId, Mastery~
  }
  class RiskAssessor {
    +assess(student, now) RiskReason[]
  }
  class LearningEventReader {
    <<interface>>
    +listByCourse(courseId, sessionIds) LearningEvent[]
    +listByStudent(studentNumber, courseId, sessionIds) LearningEvent[]
  }
  class MaterialWatcher {
    <<interface>>
    +lessonChanged(sessionId) void
  }
  class CourseWatcher {
    <<interface>>
    +courseChanged(courseId) void
  }
  CourseInsights --> ConceptMap
  CourseInsights --> LearningEventReader
  CourseInsights --> PollRepository : lessons with a poll
  CourseInsights --> MasteryEstimator
  CourseInsights --> RiskAssessor
  CourseInsights --> CourseCache
  ConceptMap --> CourseQuestions
  ConceptMap --> ConceptTagger
  ConceptMap ..|> MaterialWatcher
  ConceptMap ..|> CourseWatcher
  RecordingPipeline --> MaterialWatcher
  PollService --> MaterialWatcher
  PracticeService --> MaterialWatcher
  HomeworkAnalysisService --> CourseWatcher
```

`MasteryEstimator` and `RiskAssessor` are pure: no database, no clock, no model. `ConceptTagger` lives in `ai/`. The services that publish know only the two watcher interfaces; `container.ts` tells both the Copilot's library and `ConceptMap` when a lesson changed.

## 2. Algorithms and rules

**Concepts.** A published summary already lists its key concepts. Each becomes a proposal, in the order the lessons were taught. Only what the lecturer accepted is measured and shown.
- `key` is the term as first proposed, without case, spaces and punctuation. It stays when the concept is renamed or removed, so neither comes back with the next summary. A renamed concept is known by its new name too.
- A proposal nobody decided on goes when its summary is unpublished. An accepted concept stays.

**Questions.** `CourseQuestions` lists what can be answered right or wrong: closed polls that have a right answer, practice questions, and the sections of each homework's rubric. The AI gives each one up to three accepted concepts.
- A question is tagged once. It goes to the model again only when its text changed, or a concept it was not offered was accepted.
- A tag the lecturer set is not replaced, unless the question's text changed.
- Accepting all the proposals matches the questions at once. While some still wait for a decision, it happens on a visit a minute after the last accept, so deciding one by one costs one matching and not one per concept.
- A question that matches no concept stays without one and does not count.

**From events to answers.** A poll answer and a [daily practice](practice.md) answer are right or wrong; a question of the practice bank belongs to the concept it was written for, without a tag. A homework section counts as right from a score of 60. Both practice checks and the hand-in count, in the order they happened, so an improvement after feedback raises the estimate. A section that was not attempted (score 0) is skipped in a practice check, which may be of half the homework, and is a wrong answer in the hand-in.

**Mastery** (Bayesian Knowledge Tracing). For one student and one concept, with `known` the estimate so far:

```
right answer:  p = known·(1 − slip) / (known·(1 − slip) + (1 − known)·guess)
wrong answer:  p = known·slip       / (known·slip       + (1 − known)·(1 − guess))
then:          known = p + (1 − p)·learn
```

| Parameter | Value | |
|---|---|---|
| Initial knowledge | 0.3 | Before any answer |
| Learning | 0.1 | Each answer comes with feedback |
| Slip | 0.1 | Wrong in spite of knowing |
| Guess | 1 / options for a poll or a practice question, 0.1 for open work | |

An estimate from a single answer is not shown to anyone and flags nobody (`minAnswers` = 2).

**Who may need attention.** A student is flagged when two kinds of signal fire, or attendance alone.

| Signal | Fires when |
|---|---|
| Attendance | 3 or more of the last 4 lessons missed |
| Weak concept | Mastery below 0.4 on a concept taught at least 2 weeks ago |
| Homework | Homework past its due date was not handed in, or a hand-in was graded below 55 |

- Every signal becomes a sentence; at most two sentences per signal, the weakest concepts and the latest homework first.
- **"I'm lost" is not a signal**, and the reader does not even load those events.
- A lesson counts only when it ended and at least one student was marked present, so a lesson held without attendance is nobody's absence.
- Homework counts only when its rubric is ready and at least one student handed it in here, so a rubric that failed, or homework handed in elsewhere, is nobody's missing work.
- The class is the roster; without one, everyone who attended. A student counts from the day they were added to the roster or the first lesson they attended, whichever came first. A roster row that no account has and that never attended is left out and not judged, even when the lecturer typed an ID for it. The course's lecturer is never counted, even after trying the check-in.

**When it is computed.** When someone looks. The class is kept for two minutes and is dropped as soon as its concepts, tags or questions change. Nothing about a student is stored.

**The student's own map** reads only that student's events and is never kept. It leaves out the hand-in: its grade is a draft that only the lecturer sees, and a level that moved would give it away. The lecturer's view counts it, so the two can differ.

## 3. Data
`concepts` and `concept_tags` ([data dictionary](../04-srs.md#b-data-dictionary)). No client can read either: the API serves the class to its lecturer and each student their own map. Mastery and flags are not stored anywhere.

## 4. Sequences

**SD-M1 · A summary is published**

```mermaid
sequenceDiagram
  actor L as Lecturer
  participant R as RecordingPipeline
  participant M as ConceptMap
  participant Q as BackgroundQueue
  participant T as ConceptTagger
  participant PB as PocketBase
  L->>R: publish the summary
  R->>M: lessonChanged(sessionId)
  M->>Q: sync(courseId)
  Q->>PB: new terms become proposed concepts
  L->>M: POST /courses/:id/concepts/accept
  M->>PB: accepted
  M->>Q: sync(courseId)
  Q->>PB: questions and their tags
  loop 30 questions at a time
    Q->>T: tag(questions, accepted concepts)
    T-->>Q: concepts per question
    Q->>PB: save, except where the lecturer chose
  end
```

**SD-M2 · The lecturer looks at the class**

```mermaid
sequenceDiagram
  actor L as Lecturer
  participant I as CourseInsights
  participant PB as PocketBase
  participant E as MasteryEstimator
  participant A as RiskAssessor
  L->>I: GET /courses/:id/insights
  alt computed in the last two minutes and nothing changed
    I-->>L: the same result
  else
    I->>PB: events, concepts, tags, lessons, roster, homework
    I->>E: each student's answers
    E-->>I: mastery per concept
    I->>A: each student's attendance, mastery, homework
    A-->>I: reasons, or none
    I-->>L: flagged students with reasons, the class per concept
  end
```

## 5. Errors and edge cases
- **The model is busy or returns nonsense:** the course keeps its earlier tags. Reads try again after ten minutes, a change to the course at once, so many visitors cannot use up the quota.
- **The lecturer tags a question while the model works on it:** the tags are read again before saving, and reading and saving are one step under a lock per course, so the lecturer's stays.
- **A question or homework is deleted:** its tag goes with the next sync, and its answers stop counting.
- **The rubric is rebuilt with new sections:** they are tagged again. Practice checks made against the old rubric count by section number, which may point to another question; hand-ins lock the rubric, so they are never affected.
- **A hand-in that waits for its grade** is handed in: no reason.

## 6. Configuration and performance

| Item | Value |
|------|-------|
| BKT parameters, thresholds | `BKT` in `MasteryEstimator.ts`, `RISK` in `RiskAssessor.ts` |
| Model calls | One per 30 questions, when there is something new to tag |
| Reading a class | Lesson by lesson, each through its own index; hand-ins without their reports; `/attention` takes one course at a time |
| A student's own map | One query for the student's events; concepts and tags are kept in memory until they change |
| Lessons from before P2 | `npm run backfill:events -w apps/api` counts the missing events, `-- --write` adds them |

## 7. Alternatives considered
Elo and IRT, a trained classifier and asking the model who is at risk are compared in [ADR-018](../adr/ADR-018-learner-model.md). Two smaller choices:

| Alternative | Why not |
|-------------|---------|
| Store mastery and update it with each event | A change to a tag or a parameter would need a migration of every row; recomputing a course is fast enough |
| Count a missing estimate as weak | Before any answer the model says 0.3, so every quiet student would be flagged |

## 8. Testing
- **Unit:** `learning/learning.test.ts`. Property-based tests (fast-check) check that the estimate is always a probability, never rates a wrong answer above a right one and does not depend on the order events were read in, and that doing better never adds a reason.
- **HTTP:** `app.learning.test.ts` (concepts, tags, retries, flags with reasons, roster, privacy between students).
- **Integration:** `integration/learning.int.test.ts` against the real PocketBase (events to insights, access, the backfill).
- **Web:** `components/insights.test.tsx`. **E2E:** `e2e/learning.spec.ts` (TC-101).
