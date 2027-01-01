# Privacy impact assessment: mastery and early warning

> Deliverable D-14 (first part). Covers F12 as built in P4. The threat model and the ASVS checklist follow in P7.
> This is the project's own engineering assessment. It is not legal advice: before use with a real class, the institution's privacy officer should review it.

## 1. What it does and why
The system estimates how well each student knows each concept of a course, and tells the lecturer which students may be falling behind, with the reasons. The purpose is to offer help weeks before the exam (goal G-5). It is used for nothing else: not for grades, not for discipline, not for comparing lecturers.

## 2. Which data

| Data | Source | Used for |
|---|---|---|
| Check-ins and removals | Attendance | The attendance signal |
| Right or wrong answers in polls | Lessons | Mastery |
| Scores of homework sections, in practice checks and hand-ins | Homework | Mastery, the homework signal. The student's own map leaves the hand-in out |
| Due dates and whether homework was handed in | Homework | The homework signal |

**Not used:** "I'm lost" taps, lesson feedback, anonymous questions, questions to the Course Copilot, photos, and anything from outside the course. Students are promised that the first three are anonymous, so the code that reads events for this feature does not load them.

The AI model receives course questions and concept names only. It never receives a student's name, answers or estimates.

## 3. Who sees what

| | Their own map | Class per concept | Flagged students and reasons |
|---|---|---|---|
| The student | Yes, in words | No | No; nothing tells them they were flagged (FR-MS-06) |
| The course's lecturer | — | Yes | Yes |
| Other lecturers, other students, admins | No | No | No |

The AI's grade of a hand-in is a draft that only the lecturer sees, so it does not move the student's own map, where a student could work it out.

The collections behind it have no read rules, so only the API can read them, and it checks that the course is the caller's.

## 4. Is it necessary and proportionate?
- **Little is collected for it.** Apart from the concept list, it uses what the lessons and the homework already record.
- **Nothing about a person is stored by it.** Estimates and flags are computed when the lecturer looks and are gone when the events are.
- **Rules, not a trained model.** Each flag can be reproduced by hand from its sentences.
- **A person decides.** A flag starts no action in the system.

## 5. Risks

| # | Risk to the student | What reduces it | What is left |
|---|---|---|---|
| 1 | Labelled unfairly, or treated as weak because of an error | Two signals, or a clear attendance trend; at least two answers; two weeks after the lesson; the reasons are shown; the screen says "a sign to check, not a conclusion" | Medium until the pilot compares flags with the lecturer's own view (P8) |
| 2 | A good reason for absence (reserve duty, illness) looks like falling behind | The reason is stated as a fact ("missed 3 of the last 4"), and the lecturer can mark attendance by hand | Medium: the system does not know why a student is absent |
| 3 | The tagging is wrong, so an answer counts for the wrong concept | The lecturer can correct every question; a question without a concept does not count | Low |
| 4 | Another student sees it | Each student's route returns their own map only; tested over HTTP and on the real database | Low |
| 5 | An anonymous signal is traced back | Those events are not read at all; tested | Low |
| 6 | A student does not know that the system does this | The card with the student's own map says what it is based on and that the lecturer sees a name when help may be needed | **Open:** the card appears only once there is an estimate, so a student flagged for attendance alone may never have read it |
| 7 | A lecturer uses it for grading | The screen and the guide say what it is for; no export, no history of flags | Low to medium: a rule for people, not for code |

## 6. Retention and rights
- Events are deleted with their lesson, homework or course.
- Downloading and deleting one student's data is planned for P7 (FR-EV-03).
- A student who thinks an estimate is wrong can ask the lecturer, who sees the reasons and can correct tags and attendance.

## 7. Decision
Acceptable for development and for demonstration with made-up students. **Before a real class uses it:**
1. Close risk 6: a page every student can open at any time that says what is collected and who sees it (P7).
2. Finish download and deletion (FR-EV-03, P7).
3. Review by the institution.
