# ADR-023: The institution around a course: rights per course, numbers without people, files and feeds

| | |
|---|---|
| **Status** | Accepted (P6) |
| **Deciders** | Gilad Apel |
| **Scope** | Teaching assistants, the department head's view, grades for Moodle and the calendar feed (F15) |
| **Related** | [ADR-012](ADR-012-email-identity.md) · [ADR-018](ADR-018-learner-model.md) · [ADR-020](ADR-020-calm-interface.md) · FR-IN-01 … FR-IN-04 |

## Context
Until now a course had one lecturer and its students. A real course also has teaching assistants, a department, a Moodle site and people's calendars. Each of the four needs some of the course's data, and none of them needs all of it. There is no integration with the university's systems (SRS §2.4), and the early warning promised that its estimates are not used to compare lecturers.

## Decision
- **A teaching assistant is a right in one course, not a role.** `courses.assistants` lists users. Every check that asked "is this the course's lecturer" now asks "is this the course's staff", in the API (`SessionService.staffCourse`) and in the PocketBase rules. Two things stay with the lecturer: deleting the course, and choosing its assistants and its department.
- **An assistant is added by the email of an account that exists.** Nobody is both an assistant and a student of the same course, whichever came first, because an assistant sees grades and rubrics.
- **A department head sees averages that the lecturer chose to share.** An admin appoints a head. A course appears in a department only when its own lecturer picks it, and leaves when the lecturer says so. The head gets the number of students and lessons, and attendance, answers to polls and hand-ins as percentages, never a name, a grade, a mastery estimate or a flag. A class of fewer than 5 students shows no numbers.
- **Grades leave as a file.** A CSV with Moodle's own column names, one column per homework, downloaded by the course's staff after a sentence that says the grades are the AI's suggestion.
- **The calendar is a feed behind a random address.** A calendar app cannot sign in, so the address is the key: 192 random bits, given to the course's members only. The feed holds the meetings and the due dates, and nothing about a person.

## Options considered

**Teaching assistant**

| Option | Notes |
|---|---|
| **A list of users on the course** | The same person is a student in one course and an assistant in another, which is how it is in practice. One rule changes, everywhere |
| A global role `assistant` | Gives a right in every course or still needs a list per course; a user has one role, so an assistant could not be a student |
| A table of permissions per assistant | More control than anyone asked for, and a settings screen to go with it |
| An invitation by email, before the person has an account | Whoever later signs in with that address gets the grades; a typing mistake is silent |

**Department view**

| Option | Notes |
|---|---|
| **Averages, shared by the lecturer, at least 5 students** | Enough to see where a department needs help |
| Every course of the department, decided by an admin | The lecturer would be watched without knowing |
| Mastery and flags per course too | Breaks the purpose they were collected for (privacy assessment §1) |

**Calendar**

| Option | Notes |
|---|---|
| **An iCalendar feed** | Google, Apple and Outlook read it again by themselves, so a change in the timetable arrives |
| A file to download once | Wrong as soon as the timetable changes |
| Writing to Google Calendar | Needs access to each person's calendar, and serves one vendor |

## Consequences
- An assistant has the lecturer's view of every student in the course. The lecturer decides whom to trust with it, and the dialog says what it opens.
- The head of a department sees the lecturer's name next to the averages. They can compare, so the lecturer has to agree, course by course, and the screen says exactly what is shared.
- Whoever has a feed's address can read it. What they learn is when and where the course meets.
- Moodle matches students by email or ID. A student who signed in with a private email and has no ID on the roster is exported with that email, and Moodle will report the row it cannot match.
