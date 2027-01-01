# EDD-Institution

> What a course shares with the people and the systems around it: teaching assistants, the department, Moodle, calendars.
> Packages `department/` (`Departments`), `attendance/` (`CourseStaff`, `CourseCalendar`) and `content/` (`GradeExport`).
> SDD §2.14. Serves FR-IN-01 … FR-IN-04. Design decision: [ADR-023](../adr/ADR-023-institution.md). Privacy: [impact assessment](../12-privacy-assessment.md).

## 1. Classes

```mermaid
classDiagram
  direction LR
  class CourseStaff {
    +assistants(course) StaffMember[]
    +add(course, email) StaffMember
    +remove(course, userId) void
    +assistsAnyCourse(userId) boolean
  }
  class SessionService {
    +staffCourse(courseId, userId) Course
    +ownCourse(courseId, lecturerId) Course
    +staffSession(sessionId, userId) Session
  }
  class Departments {
    +names() string[]
    +byHead() Map
    +setHead(userId, department) void
    +assign(course, department) void
    +report(department) DepartmentCourse[]
  }
  class DepartmentHeadRepository {
    <<interface>>
    +list() heads
    +set(userId, department) void
  }
  class GradeExport {
    +moodle(course) ExportOutput
  }
  class CourseCalendar {
    +key(courseId) string
    +feed(key) string
  }
  class InstitutionController {
    +publicRoutes() Hono
    +routes() Hono
  }
  CourseStaff --> CourseRepository
  CourseStaff --> UserRepository
  CourseStaff --> EnrollmentRepository
  CourseStaff --> SubmissionRepository : homework in the course
  Departments --> DepartmentHeadRepository
  Departments --> CourseRepository
  Departments --> CourseInsights : numbers
  GradeExport --> SubmissionRepository : listHandIns
  GradeExport --> CsvExporter
  CourseCalendar --> CourseRepository : calendar key
  CourseCalendar --> CourseSlotRepository
  CourseCalendar --> AssignmentRepository
  InstitutionController --> Departments
  InstitutionController --> GradeExport
  InstitutionController --> CourseCalendar
  InstitutionController --> SessionService
```

The assistants' routes are in `CourseController`, and the admin's in `AdminController`.

## 2. Algorithms and rules

**Who is staff.** `isStaff(course, userId)`: the course's lecturer, or a user in `assistantIds`. There are three places that decide, and they say the same thing:
1. `requireStaff` lets a lecturer, or a user who assists at least one course, reach a staff route. It answers only "may this person run anything". Owning a course without the lecturer role does not count, so a lecturer whose role an admin took away runs nothing.
2. The handler calls `staffCourse` or `staffSession` for the course in the address. The two things an assistant may not do call `ownCourse`.
3. The PocketBase rules: each `lecturer = @request.auth.id` is `(lecturer = @request.auth.id || assistants.id ?= @request.auth.id)`, for reads and for live updates. The whole rule also asks for a signed-in user, because a visitor's empty id would match a course without assistants (TC-114).

A lesson that an assistant starts belongs to the course's lecturer. An assistant who tried the check-in is not counted in the class.

**Adding an assistant.** By the email they sign in with. Refused: an email without an account, the lecturer, a student of the course (on the roster by email or ID, or with homework in it), a 21st assistant. Adding the same person again changes nothing. Removing takes effect with the next request. Changes to the list run one at a time on its current state, so two at the same moment are both kept.

**Nobody is both.** The roster refuses in the other direction: an assistant cannot be added, imported (the line is skipped, with the reason) or reached by correcting a row's email. To become a student they are first removed from the assistants.

**The department's numbers.** `CourseInsights.numbers`, computed together with the class insights and kept for the same 2 minutes. Each is a share of pairs, so a student who joined late is not missing from the lessons before:

| Number | Out of | Counted |
|---|---|---|
| Attendance | Each student and each lesson held since they joined | They were present |
| Answered polls | Each student present in a lesson that had a poll, also one that nobody answered | They answered one |
| Handed in | Each student and each homework past its due date | They handed in |

"The class" is the one the early warning uses ([EDD-Learning](learning.md)). Under 5 students `numbers` is null.

**Grades for Moodle.** One row per student with a number on the roster or with a hand-in, one column per homework that has a grade, in the order of publication. `Email address` is the roster's email, otherwise the account's. `ID number` is filled only for a real 9-digit ID: the generated key of a student who signed in by email means nothing to Moodle. An ungraded hand-in and a missing one are both empty cells. A roster row known only by an email that never signed in is left out, and so is the course's own staff.

**The feed.** iCalendar (RFC 5545):
- A weekly meeting is one event with `RRULE:FREQ=WEEKLY`, from its first day in the term until the term's last day. Without term dates it starts this week and goes on for 180 days.
- Times are local (`TZID=Asia/Jerusalem`) with the rules of Israel's clock in the file, so a 10:15 meeting stays at 10:15 after the clock changes.
- Homework with a due date is an event at that moment, and does not mark the person busy.
- Lines are folded at 75 bytes without cutting a Hebrew letter.

## 3. Data
`courses.assistants`, `courses.department`, the hidden `courses.calendar_key`, and the collection `department_heads`, which no client can read ([data dictionary](../04-srs.md#b-data-dictionary)).

## 4. Sequences

**SD-I1 · An assistant starts a lesson**

```mermaid
sequenceDiagram
  actor L as Lecturer
  actor T as Assistant
  participant C as CourseController
  participant CS as CourseStaff
  participant S as SessionService
  participant PB as PocketBase
  L->>C: POST /courses/:id/assistants (email)
  C->>S: ownCourse(courseId, lecturer)
  C->>CS: add(course, email)
  CS->>PB: account with this email? then courses.assistants
  T->>PB: my courses, as staff
  T->>S: POST /sessions (courseId)
  S->>S: staffCourse(courseId, assistant)
  S->>PB: lesson of the course's lecturer
  PB--)T: live check-ins, by the same rules as the lecturer
```

**SD-I2 · A calendar app reads the feed**

```mermaid
sequenceDiagram
  actor S as Student
  participant I as InstitutionController
  participant K as CourseCalendar
  participant A as Calendar app
  S->>I: POST /courses/:id/calendar
  I->>I: member of the course?
  I->>K: key(courseId)
  K-->>S: /calendar/KEY.ics, the same one for everybody
  S->>A: add this address
  loop every few hours
    A->>I: GET /calendar/KEY.ics, without signing in
    I->>K: feed(key)
    K-->>A: meetings and due dates as they are now
  end
```

## 5. Errors and edge cases

| Code | When |
|------|------|
| `USER_NOT_FOUND` | No account with this email: the person should sign in once |
| `IS_LECTURER`, `IS_STUDENT`, `STAFF_FULL` | The email is the lecturer's; a student of this course, by roster or by homework; 20 assistants already |
| `IS_ASSISTANT` | The roster gets a row, or an email, of one of the course's assistants |
| `NO_DEPARTMENT` | A department that has no head |
| `NO_GRADES` | No homework in the course has a grade yet |
| `NOT_FOUND` | A wrong calendar key. An empty one never matches a course that has no key yet |

- **The head of a department changes:** its courses stay, because a course keeps the department's name.
- **The last head is removed:** nobody sees the courses; the lecturer can still take the course out.
- **Two members ask for the calendar at once:** one key, under a lock per course.
- **An admin deletes the account of an assistant or a head:** refused with `USER_HAS_DATA`, which names the courses or the department. They are removed from those first.

## 6. Configuration and performance

| Item | Value |
|------|-------|
| Smallest class with numbers | `MIN_CLASS` = 5 in `Departments.ts` |
| Assistants per course | 20 |
| The department's report | One course after another, each kept 2 minutes |
| A calendar app may reuse a feed it has read | 15 minutes; how often it asks again is the app's choice (Google: several hours) |

## 7. Alternatives considered
A global assistant role, permissions per assistant, invitations, a department decided by an admin, a calendar file and Google Calendar's API are compared in [ADR-023](../adr/ADR-023-institution.md). One smaller choice:

| Alternative | Why not |
|-------------|---------|
| Moodle's XML import, with IDs of its grade items | The IDs exist only inside that Moodle course; with the CSV the lecturer maps the columns once |

## 8. Testing
- **HTTP:** `app.staff.test.ts` (an assistant runs a course; one test walks every staff route of the contract with a valid request about a real course, lesson, homework or hand-in that is not theirs, and expects 403) and `app.institution.test.ts` (numbers, small class, who may appoint and share, the CSV, the feed).
- **Integration:** `integration/staff.int.test.ts` (the PocketBase rules before, during and after, live updates, hidden fields) and `integration/institution.int.test.ts`.
- **E2E:** `e2e/staff.spec.ts` (TC-110) and `e2e/institution.spec.ts` (TC-111 … TC-113), with axe.
- **By hand:** the feed was read with the Python `icalendar` library: 17 meetings from 2 March to 22 June 2027, at 10:15 before and after the clock changed. An import into a real Moodle site was not tried: it needs a teacher's account there.
