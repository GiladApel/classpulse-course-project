# Privacy impact assessment: mastery, early warning, daily practice and the department view

> Deliverable D-14 (first part). Covers F12 as built in P4 F13 as built in P5 and F15 as built in P6. The threat model and the ASVS checklist follow in P7.
> This is the project's own engineering assessment. It is not legal advice: before use with a real class, the institution's privacy officer should review it.

## 1. What it does and why
The system estimates how well each student knows each concept of a course, and tells the lecturer which students may be falling behind, with the reasons. The purpose is to offer help weeks before the exam (goal G-5). It is used for nothing else: not for grades, not for discipline, not for comparing lecturers. The department view (§3) does not read it.

## 2. Which data

| Data | Source | Used for |
|---|---|---|
| Check-ins and removals | Attendance | The attendance signal |
| Right or wrong answers in polls | Lessons | Mastery |
| Scores of homework sections, in practice checks and hand-ins | Homework | Mastery, the homework signal. The student's own map leaves the hand-in out |
| Right or wrong answers in the daily practice, with the option chosen | Practice | Mastery, and when a question returns |
| The browser's push address and keys, only if the student turns reminders on | The student's browser | Sending the reminder |
| Due dates and whether homework was handed in | Homework | The homework signal |

**Not used:** "I'm lost" taps, lesson feedback, anonymous questions, questions to the Course Copilot, photos, and anything from outside the course. Students are promised that the first three are anonymous, so the code that reads events for this feature does not load them.

The AI model receives course questions, course material and concept names only. It never receives a student's name, answers or estimates.

A reminder passes through the push service of the student's browser (Google, Apple, Mozilla or Microsoft). Its content is encrypted for that browser: the course's name and how many questions wait. The service still sees that this server sent something to that browser, and when.

## 3. Who sees what

| | Their own map | Class per concept | Flagged students and reasons |
|---|---|---|---|
| The student | Yes, in words | No | No; nothing tells them they were flagged (FR-MS-06) |
| The course's lecturer and the teaching assistants they chose | — | Yes | Yes |
| Other lecturers, other students, admins, the head of the department | No | No | No |

The AI's grade of a hand-in is a draft that only the lecturer sees, so it does not move the student's own map, where a student could work it out.

**A teaching assistant** sees what the lecturer sees in that course: names, attendance, hand-ins with the AI's grade, and who was flagged. The lecturer adds them one by one, the dialog says what it opens, and nobody is both an assistant and a student of the same course.

**The head of a department** sees per course the number of students and of lessons, and three averages: attendance, answers to polls, hand-ins. No names, grades, mastery or flags, and nothing for a class of fewer than 5 students. A course is there only if its own lecturer put it there.

**The calendar feed** can be read by whoever has its address. It holds the course's name, times, rooms and homework titles, and nothing about a person.

The collections behind it have no read rules, so only the API can read them, and it checks that the caller is on the course's staff.

## 4. Is it necessary and proportionate?
- **Little is collected for it.** Mastery and the warning use what the lessons and the homework already record. Daily practice adds its answers (the question, the chosen option, right or wrong, the day) and, for reminders, the browser's push address.
- **No estimate about a person is stored.** Mastery and flags are computed when someone looks and are gone when the events are.
- **Rules, not a trained model.** Each flag can be reproduced by hand from its sentences.
- **Practice is voluntary.** Not practising is never a signal, and the lecturer is not told who practised. Wrong answers do lower mastery, as in a poll, so they can add to a reason.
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
| 8 | Someone else sees the reminder on the phone's lock screen | Off until the student turns it on; it names the course and a number, no result | Low |
| 9 | The reminder goes to the next person who uses the browser | Signing out turns it off. If the earlier student did not sign out, it stops when the next student opens a course | Low: until then the course's name may appear on a shared browser |
| 10 | An assistant is a fellow student and sees more than they should | Only the lecturer adds them, never from the course's own students; removing closes everything at once | Medium: inside the course an assistant sees all of it |
| 11 | The department's averages are used to judge a lecturer, or reveal a student | The lecturer decides course by course and can stop; at least 5 students; no estimate is included | Low for students. For lecturers it is a question of trust that code cannot answer |
| 12 | Grades leave the system in a file | Only the course's staff can download it; the screen says that the grades are the AI's suggestion | Medium: the file is then in the lecturer's hands |

## 6. Retention and rights
- Events are deleted with their lesson, homework or course. Practice answers are deleted with the course.
- A push address is deleted when the student turns reminders off or signs out, and when the browser drops it.
- Downloading and deleting one student's data is planned for P7 (FR-EV-03).
- A student who thinks an estimate is wrong can ask the lecturer, who sees the reasons and can correct tags and attendance.

## 7. Decision
Acceptable for development and for demonstration with made-up students. **Before a real class uses it:**
1. Close risk 6: a page every student can open at any time that says what is collected and who sees it (P7).
2. Finish download and deletion (FR-EV-03, P7).
3. Review by the institution.
