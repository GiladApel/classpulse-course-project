# EDD-Web

> Package `apps/web/src`: the React client for phones, the lecturer's laptop and the projector.
> SDD §2.1. Serves NFR-09 (accessibility), NFR-10 (first-load budget) and NFR-16 (calm interface), and shows every FR. Design decision: [ADR-013](../adr/ADR-013-ui-design-system.md).

## 1. Components and hooks: Composite + Observer

Screens are composed from a small set of primitives (`components/ui/`); data reaches them through three hooks. Live data is an Observer over PocketBase realtime; actions go to the API.

```mermaid
classDiagram
  direction TB
  class useLiveList~T~ {
    <<hook>>
    +items T[]
    +loading boolean
    +error string
    +retry() void
  }
  class useSession {
    <<hook>>
    +session SessionRecord
    +course CourseRecord
    +live boolean
    +questionsPaused boolean
    +error string
  }
  class useAction {
    <<hook>>
    +run(fn) Promise
    +busy boolean
    +error string
  }
  class DialogProvider {
    +confirm(options) Promise~boolean~
    +prompt(options) Promise~string~
  }
  class ToastProvider {
    +ok(text) void
    +error(text) void
  }
  class LessonPage {
    +studentTabs lesson, materials, homework
    +lecturerTabs attendance, forum, materials, homework
  }
  class ForumTab
  class AttendanceStatus
  class LecturerAttendance
  class StudentLivePanel
  class EngagementPanel
  class Feed
  class FeedBoard
  class ProjectorPage
  class DataTable~T~ {
    +columns Column[]
    +rows T[]
    +loading boolean
    +empty ReactNode
  }
  class Primitives {
    Button, IconButton, Card, Section, PageHeader, Stat
    Badge, Tabs, Menu, Dialog, FilePicker, Bidi
    EmptyState, Skeleton, ErrorText
  }
  LessonPage --> useSession
  LessonPage --> LecturerAttendance : lazy, lecturer only
  LessonPage --> ForumTab
  ForumTab --> AttendanceStatus : student
  ForumTab --> StudentLivePanel : student, live
  ForumTab --> EngagementPanel : lazy, lecturer only
  StudentLivePanel --> Feed
  EngagementPanel --> FeedBoard
  LecturerAttendance --> DataTable
  Feed --> useLiveList
  FeedBoard --> useLiveList
  LecturerAttendance --> useLiveList
  LecturerAttendance --> useAction
  Feed --> useAction
  ProjectorPage --> useLiveList
  LessonPage --> DialogProvider : confirm
  LessonPage ..> Primitives
  StudentLivePanel ..> Primitives
  LecturerAttendance ..> Primitives
```

| Part | Role |
|------|------|
| `components/ui/` | The 15 primitives. Tokens from `index.css` (`@theme`): zinc neutrals, black accent, `ok`/`warn`/`bad` for status only |
| `lib/useLiveRecords.ts` | `useLiveList`: a list and its realtime subscription, with `loading` (so no false "empty"), `error` and `retry` |
| `lib/keepFresh.ts` | When the live hooks load: once the subscription is active (or after 1.5 s, so a slow connection does not hold the screen), and again after the connection came back, after the phone slept and when the network returns, because PocketBase sends only what happens while it is connected |
| `lib/useSession.ts` | One lesson record, loaded once with its course and kept live, for the whole lesson page |
| `lib/useAction.ts` | `useAction` and `errorMessage`: one busy flag and one Hebrew message per action |
| `lib/api.ts` | Calls to the API, typed from `api.gen.ts` (generated from the contract): the route decides which path values, query and body a call takes and what it returns |
| `lib/icons.ts` | Every lucide icon, one file each |
| `lib/useMe.ts` | Whether the user is an admin or heads a department; one `/me` call per signed-in user. It only decides which links to show |
| `components/guards.tsx` | `RequireStaff`: a lecturer, or an assistant of some course; the page's own requests are refused when the course is not theirs |
| `components/ExportMenu.tsx` | Excel/CSV/Sheets in one menu; asks `/config` once per page load |
| `components/lesson/ForumTab.tsx` | The lecturer's "שאלות וסקרים" tab, and the student's "שיעור" tab: `AttendanceStatus` on top, then the live panel (or, after the lesson, feedback, closed polls and the read-only questions) |
| `components/lesson/AttendanceStatus.tsx` | The student's attendance in one line: marked at a time (with a note when flagged), or how to mark it |
| `components/StartLessonDialog.tsx` | Every "start a lesson" button (the timetable's now card, a course row, the course's lessons) opens it: the next name "הרצאה N" is filled in, the lecturer keeps or changes it and confirms ("אישור") |

## 2. Algorithms and rules
- **Live list merge.** Events that arrive while the first list loads are kept (the list adds only records not yet seen); `update` replaces, `delete` removes.
- **What a screen shows first.** The main content and one main action; rare actions sit in a "עוד" menu or a dialog, and a section with nothing to show is not drawn. The attendance check offers only the class photo until there is a count; the visual check then appears, and a warning above it says when more students are marked than counted.
- **One primary action.** `Button`, `IconButton` and `FilePicker` put their `variant` on the element as `data-variant`, and the two hand-made black controls ("הלכתי לאיבוד", the live-lesson card) do the same. TC-084 and the screenshot run count the visible `primary` ones. A dialog counts on its own, since the page behind it is inert.
- **Forms in dialogs.** `PollManager`, `PracticeManager`, `MaterialsManager`, `RosterPanel` and `CourseDetails` show their content and one button; the form opens in a `Dialog`, which closes when the action succeeds and keeps the error when it fails.
- **The class and the student's map.** `ClassInsights` is one line on the course page; `?attention=1` opens its dialog, so the line on the home page leads straight to the names. `MyConcepts` shows words and no numbers. Both use `ConceptBar` and draw nothing while there is nothing to say; if the request fails, the page stays complete without them. `ConceptSettings` (under "ניהול") edits the concepts and the questions matched to them.
- **Daily practice.** `DailyPractice` is one line on the student's course page; its dialog shows one question at a time and marks it at once, with an icon and words. `?practice=1` (the reminder's link) opens it. The reminder switch appears after the questions, and only where the server has push keys and the browser supports push; on an iPhone that means a site added to the home screen. `public/push-sw.js` shows notifications and nothing else: it caches nothing, so it cannot serve an old version. Signing out turns the reminders of that browser off, and waits at most 2 s for the network. `ConceptQuestions` is the lecturer's dialog for one concept, opened from its row in `ConceptSettings` or its details in `ClassInsights`.
- **Lecturer or assistant.** `isStaff(course, userId)` in `lib/timetable.ts` decides which face a course page or a lesson shows; the `lecturer` prop of the components below means "staff". `course.lecturer === user.id` is asked only for deleting the course, its assistants and its department. An assistant's home is the student's, with the course marked; its homework is not listed for handing in.
- **The institution.** `CourseAssistants` (in "ניהול"), `CalendarDialog` and the Moodle export load on demand and add no visible button. `DepartmentPage` is one table. `ButtonLink` is a link out of the app that looks like a button.
- **The Course Copilot.** `Copilot` is a button that loads `CopilotPanel` on its first tap: a dialog that fills a phone and is a 26 rem side panel on a computer. Closing it keeps the conversation until the page is left. A file source opens the PDF at its page (`#page=N`); any other source opens the lesson's materials tab. The live lesson has no button, so nothing competes with "הלכתי לאיבוד" and the poll.
- **Tabs on a phone.** Tabs share the row's width below 640 px; the student's lesson page has three, so every row fits 390 px (TC-080).
- **Late results.** The class count is a live list, so a count that arrives late (a slow AI service, a retry the browser gave up on) shows up by itself.
- **Poll first on the phone.** An open poll sits on top of the student's lesson, above "I'm lost" and the questions; nothing is hidden while it is open, so a student who does not vote can still say they are lost. "I'm lost" pressed again within its minute (after a reload) says the earlier tap was already counted.
- **Closed polls.** The lecturer's questions tab lists the lesson's closed polls with their results under the open one, as the student's page does after the lesson.
- **Manual attendance.** The lecturer picks the student from the roster (rows of students who signed in); typing a student number is only for someone not on it, since most keys are generated at sign-in.
- **Homework links.** `/a/:id` is the student's page; a lecturer who opens it (`AssignmentForStudent`) is sent to `/dash/assignment/:id`.
- **Your own question.** Post authors are hidden fields, so the page cannot ask who wrote a question; `lib/myPosts.ts` keeps the ids of the questions this device posted (localStorage) and the vote button on them is greyed out as "השאלה שלך". On another device the server's `OWN_POST` still refuses the vote.
- **Course page header.** The course name is the heading and its code follows it, as on the home page.
- **Timeline errors.** If the "I'm lost" timeline cannot be loaded, the summary says so instead of dropping the timeline in silence.
- **Questions order.** Open before answered; among open ones by votes (or newest first), ties by time.
- **Seat picker.** A tap gives `(x, y)` as fractions of the photo; with the keyboard, arrows move a marker by 5 % and Enter sends it.
- **RTL.** Only logical properties (`ms`, `ps`, `start`); numbers and codes in `<bdi dir="ltr">`; arrows that mean "back" or "forward" are drawn for RTL.
- **Formulas inside Hebrew.** `Bidi` wraps each left-to-right run of a text (from a Latin or Greek letter, digit or math sign to the last such character or closing bracket) in `<bdi dir="ltr">`, so "למה O(n^2)?" is not shown as "(2^n)O?". Questions, answers, polls, summaries, practice questions, the rubric and the homework report use it.
- **Narrow phones.** Below 380 px tabs use smaller text and padding, so every tab row also fits a 360 px Android phone; the row never shows a scrollbar (TC-080).

## 3. Data
The client reads the collections of the [data dictionary](../04-srs.md#b-data-dictionary) directly from PocketBase, which applies each collection's rules to every read and realtime event. It writes only through the API.

## 4. Sequences

**SD-W1 · A screen loads a live list and runs an action**

```mermaid
sequenceDiagram
  actor L as Lecturer
  participant T as LecturerAttendance
  participant H as useLiveList
  participant PB as PocketBase
  participant A as useAction
  participant API as API
  T->>H: attendance_records of the session
  H->>PB: subscribe (filter)
  H->>PB: getFullList (filter, sort)
  H-->>T: loading = true, the table shows a skeleton
  PB-->>H: list
  H-->>T: items, loading = false
  L->>T: Remove (row menu)
  T->>T: usePrompt asks for the reason
  T->>A: run(DELETE /attendance/id)
  A->>API: request
  alt rule broken
    API-->>A: 4xx with a Hebrew message
    A-->>T: error shown above the table
  else done
    API-->>A: 200
    PB-->>H: realtime update
    H-->>T: the row shows "removed"
  end
```

## 5. Errors and edge cases
- Every failed read shows `ErrorText` with "try again" (`retry`); every failed action shows the API's message, or a generic one for 5xx and network errors. Nothing is swallowed silently.
- A request cancelled by a newer one is not an error.
- Unsubscribing after the connection dropped is ignored: there is nothing left to clean up.
- Without clipboard access (some in-app browsers), the login page shows the link in a dialog to copy by hand.

## 6. Configuration and performance

| Item | Value |
|------|-------|
| `VITE_PB_URL` | PocketBase URL (`/pb` in production) |
| Student first load | 142 KB gzipped JS (budget 150 KB, NFR-10, checked in CI) |
| Lazy chunks | Lecturer home, projector, homework admin, admin, the Copilot's panel, and the lecturer panels inside the lesson and course pages |
| Fonts | Heebo variable, Hebrew subset 12 KB, loaded only for the characters on the page |
| Touch targets | Buttons 44 px (`md`), 52 px (`lg`); icon buttons 44 px |

## 7. Alternatives considered

| Alternative | Why not |
|-------------|---------|
| A component library (MUI, Chakra) | Larger than the student app itself |
| shadcn/ui (Radix) | RTL pop-ups need `dir` passed by hand; parts we do not use |
| `window.confirm` / `prompt` | Unstyled, untranslatable buttons, and blocked in some in-app browsers |
| A global store (Redux, Zustand) | Each screen's data is a live PocketBase list; hooks are enough |
| Dark projector | Washed out on real projectors |

## 8. Testing
- **Unit (Vitest + Testing Library, jsdom):** `useAction.test.ts` (busy, errors kept as messages), `useLiveRecords.test.ts` (loading, merge of early events, catching up after a lost connection or a sleep, update/delete, retry, cancelled requests, unsubscribe), `components/ui/ui.test.tsx` (confirm and prompt, table loading/empty/rows, tabs with arrow keys in RTL, file picker).
- **E2E:** every scenario in `e2e/` drives these screens on Chromium and WebKit; `e2e/a11y.spec.ts` runs axe-core on the main screens (TC-078) and checks the one-primary-action rule on every tab and dialog (TC-084).
- **Budget:** `npm run budget` after the build (TC-079).
- **Screenshots:** `npm run screens` captures the main screens with their axe report, before and after a UI change.
