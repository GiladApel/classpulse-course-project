# ADR-018: Learner model: Bayesian Knowledge Tracing and a rule-based, explained risk line

| | |
|---|---|
| **Status** | Accepted (P1); parameters and thresholds checked on the pilot in P8 |
| **Deciders** | Gilad Apel |
| **Scope** | How mastery per student and concept is estimated, and when a student is flagged (F12, F13) |
| **Related** | [ADR-019](ADR-019-learning-events.md) · FR-MS-01 … FR-MS-06 · FR-AP-03 · risk R-10 |

## Context
The lecturer should learn who is falling behind weeks before the exam (goal G-5). Two separate questions are involved:
1. **What does a student know?** This is mastery per concept, estimated from answers to polls, practice questions and homework sections.
2. **Who needs attention, and why?** A risk alert that a person acts on.

The constraints are strict:
- **Little data.** One course has tens of students and a few hundred answers, with no history to train a model on.
- **Explanation is part of the requirement.** The alert must say why (FR-MS-04). An unexplained score about a person is neither fair nor useful.
- **The student is a person, not a label.** Students never see a risk label (FR-MS-06). The alert only informs; the lecturer decides (SRS §2.4).

## Decision
- **Mastery: Bayesian Knowledge Tracing (BKT)**, one hidden "knows / does not know" state per student and concept.
  - Each answer updates the estimate with four parameters: initial knowledge, learning, slip and guess.
  - The model is from the literature (Corbett & Anderson, 1994); the starting values are our own choice: initial knowledge 0.3, learning 0.1, slip 0.1. Guess is 1 / number of options, so 0.25 for a four-option poll. For open practice and homework sections, a section score of 60 or more counts as correct.
  - Parameters are per course and can be changed. They are not fitted, because there is too little data.
  - `MasteryEstimator` is a pure function of the learning events (ADR-019), so it can always be recomputed and tested with property-based tests (NFR-11).
- **Risk: explained rules, not a trained model.** `RiskAssessor` checks a small, named set of signals. Each signal has a threshold and a sentence:

  | Signal | Flags when | Sentence |
  |---|---|---|
  | Attendance trend | 3 or more of the last 4 lessons missed | "החסיר/ה 3 מ-4 השיעורים האחרונים" |
  | Weak concept | Mastery < 0.4, from at least 2 answers, on a concept taught 2 or more weeks ago | "שליטה נמוכה ב'בחירה חמדנית': 35%" |
  | Homework | A due homework not handed in, or a graded total < 55 | "לא הגיש/ה את תרגיל 2" |

  - **"I'm lost" is not a signal.** The P1 version listed it. The student's screen says the tap is completely anonymous, so a line that names them for it would break that promise (corrected in P2). It counts only for the whole class.
  - **An estimate needs two answers** (added in P4). Before any answer the model says 0.3, below the threshold, so without this every quiet student would be "weak". The same limit holds for the student's own map and the class average.
  - **Only lessons where attendance was taken count** (added in P4), and only from the day the student joined the course.
  - **Only homework that somebody handed in here counts** (added in P4 after the review), and a section left out of a practice check is not a wrong answer.
  - **The student's own map leaves out the hand-in** (added in P4 after the review): its grade is a draft that only the lecturer sees, and the map would give it away.
  - A student is flagged when two signals fire, or when attendance fires alone.
  - The alert lists every sentence that fired.
  - Thresholds live in one place and are documented in the EDD.

## Options considered
| Option | Works with little data | Explains itself | Testable | Notes |
|---|---|---|---|---|
| **BKT + explained rules** | Yes | Yes, in words | Pure functions | Standard in intelligent tutoring systems |
| Elo / IRT ability per student | Yes | A number, not a reason | Yes | Good for ranking questions; hides which concept is weak |
| Trained classifier (logistic regression, gradient boosting) | No: needs past outcomes | Only with extra tooling | Needs data | Revisit after several semesters of events |
| Ask the LLM who is at risk | Yes | Sounds convincing, is not reproducible | No | Unacceptable for a judgement about a person |

## Consequences
- Every alert can be reproduced from the events and read in Hebrew.
- The rules are simple enough to be wrong in visible ways. The pilot (P8) compares alerts with the lecturer's own view of the class, and the thresholds are revised there.
- A privacy impact assessment (D-14) covers this feature before it is released. It sets who sees what, retention, and that students see their own map only.

## Evidence
- **P4, 2027-01-01.** Property-based tests on the estimator and the rules, an HTTP suite, and an integration test on a real PocketBase that goes from check-ins and votes to the flag and its sentences (TC-097 … TC-103). In the E2E scenario a student who answers wrong and misses three lessons appears with the right reasons, and the two others do not.
- The tests show that the rules do what this page says. Whether the thresholds are *right* is not known yet: that needs a real class, P8 (the pilot report, D-16).
