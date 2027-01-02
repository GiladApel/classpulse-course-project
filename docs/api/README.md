# API reference

> Generated from the routes by `npm run contract`; do not edit. Requests and responses in full: [openapi.json](openapi.json), or the page the API serves at `/api/docs`.
> Signing in, errors and limits: [EDD, API](../07-edd/README.md#api). Why it is generated: [ADR-021](../adr/ADR-021-api-contract.md).

## System

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| GET | `/health` | anyone | Liveness |
| GET | `/config` | signed in | What this server offers: export formats and reminders |

## Institution

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| GET | `/calendar/{key}` | anyone | A course's weekly meetings and homework due dates as iCalendar; the key comes from the course page |
| POST | `/courses/{id}/calendar` | signed in | The address of the course's calendar feed, for its members |
| GET | `/courses/{id}/grades` | lecturer or assistant | The homework grades as a CSV file for Moodle's grade import |
| GET | `/departments` | lecturer or assistant | The departments a course can be put in |
| PUT | `/courses/{id}/department` | lecturer | Share the course's numbers with a department; an empty name stops it |
| GET | `/department` | head | The courses of the caller's department, in numbers |

## Admin

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| GET | `/me` | signed in | Is the caller an admin, and the department they head |
| GET | `/me/data` | signed in | Everything stored about the caller, as a JSON file |
| GET | `/admin/users` | admin | Find users |
| POST | `/admin/users/{id}/role` | admin | Make a lecturer or student |
| PUT | `/admin/users/{id}/department` | admin | Make the head of a department; an empty name takes it away |
| DELETE | `/admin/users/{id}` | admin | Delete an account with no activity |
| DELETE | `/admin/users/{id}/data` | admin | Delete a student's account with everything stored about them |

## Courses

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/me/link` | signed in | Link the caller to roster rows by sign-in email; give them a student key |
| POST | `/courses` | lecturer | Create a course |
| PUT | `/courses/{id}` | lecturer or assistant | Change the course's code and name |
| DELETE | `/courses/{id}` | lecturer | Delete the course and everything in it (not while a lesson is live) |
| POST | `/courses/{id}/roster` | lecturer or assistant | Import a roster |
| POST | `/courses/{id}/enrollments` | lecturer or assistant | Add one student |
| PUT | `/courses/{id}/enrollments/{eid}` | lecturer or assistant | Fix a roster email |
| DELETE | `/courses/{id}/enrollments/{eid}` | lecturer or assistant | Remove a student |
| PUT | `/courses/{id}/timetable` | lecturer or assistant | Replace the weekly timetable |
| GET | `/courses/{id}/signed-in` | lecturer or assistant | The roster students who have an account, with the name they signed in with |
| GET | `/courses/{id}/assistants` | lecturer or assistant | The course's teaching assistants |
| POST | `/courses/{id}/assistants` | lecturer | Add a teaching assistant by the email they sign in with |
| DELETE | `/courses/{id}/assistants/{uid}` | lecturer | Remove a teaching assistant |

## Lessons

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/sessions` | lecturer or assistant | Start a lesson |
| POST | `/sessions/{id}/end` | lecturer or assistant | End a lesson |
| PUT | `/sessions/{id}/questions` | lecturer or assistant | Questions only after class |
| GET | `/sessions/{id}/qr` | lecturer or assistant | Current QR token |
| POST | `/sessions/{id}/attendance` | lecturer or assistant | Manual approval |
| GET | `/sessions/{id}/export` | lecturer or assistant | Attendance export |
| GET | `/sessions/{id}/comments/export` | lecturer or assistant | Questions and comments export |

## Attendance

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/checkins` | signed in | Check in |
| DELETE | `/attendance/{id}` | lecturer or assistant | Remove a record |

## Attendance checks

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/sessions/{id}/headcounts` | lecturer or assistant | Class photo → count and boxes |
| POST | `/headcounts/{id}/detect` | lecturer or assistant | Run the detection again on the same photo (before a check used it, while the lesson runs) |
| PUT | `/headcounts/{id}/boxes` | lecturer or assistant | Replace the person boxes (before a check used the photo) |
| POST | `/sessions/{id}/challenges` | lecturer or assistant | Launch a Visual Ping |
| POST | `/challenges/{id}/close` | lecturer or assistant | Close a challenge early |
| POST | `/challenges/{id}/responses` | signed in | Tap your seat |
| POST | `/attendance/{id}/confirm` | lecturer or assistant | Keep a flagged record |

## Live class

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/sessions/{id}/lost` | signed in | "I'm lost" (the optional note is a separate anonymous post) |
| GET | `/sessions/{id}/confusion` | lecturer or assistant | Confusion level |
| POST | `/sessions/{id}/posts` | signed in | Ask in a live lesson |
| POST | `/courses/{id}/posts` | signed in | Ask in the course forum |
| POST | `/posts/{id}/votes` | signed in | Upvote |
| POST | `/posts/{id}/answered` | lecturer or assistant | Mark answered |
| POST | `/posts/{id}/answer` | lecturer or assistant | Write an answer |
| GET | `/sessions/{id}/feedback/status` | signed in | Can I comment |
| POST | `/sessions/{id}/feedback` | signed in | Anonymous comment |
| GET | `/sessions/{id}/feedback` | lecturer or assistant | Aggregate (from 3 answers) |
| POST | `/sessions/{id}/themes` | lecturer or assistant | AI grouping of open questions |

## Polls

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/polls/drafts` | lecturer or assistant | 3 AI drafts from a slide |
| POST | `/sessions/{id}/polls` | lecturer or assistant | Create (and open) a poll |
| POST | `/polls/{id}/open` | lecturer or assistant | Open a draft |
| POST | `/polls/{id}/close` | lecturer or assistant | Close and reveal |
| POST | `/polls/{id}/votes` | signed in | Vote |

## Recordings

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/sessions/{id}/recordings` | lecturer or assistant | Start a recording or transcript upload |
| PUT | `/recordings/{id}/data` | lecturer or assistant | Upload a 50 MB chunk |
| POST | `/recordings/{id}/complete` | lecturer or assistant | Queue processing |
| GET | `/recordings/{id}/timeline` | lecturer or assistant | Summary timeline with "I'm lost" spikes |
| GET | `/recordings/{id}/coaching` | lecturer or assistant | The lecturer report |
| POST | `/recordings/{id}/coaching/retry` | lecturer or assistant | Rebuild a failed report |
| GET | `/courses/{id}/coaching` | lecturer or assistant | Report scores across lessons |
| POST | `/recordings/{id}/publish` | lecturer or assistant | Publish the summary |

## Homework

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/courses/{id}/assignments` | lecturer or assistant | Publish homework |
| GET | `/assignments/{id}/rubric` | lecturer or assistant | The hidden rubric and notes |
| PUT | `/assignments/{id}/rubric` | lecturer or assistant | Rebuild with new notes |
| POST | `/assignments/{id}/guide/retry` | lecturer or assistant | Retry a failed rubric |
| DELETE | `/assignments/{id}` | lecturer or assistant | Delete homework |
| POST | `/assignments/{id}/checks` | signed in | Feedback check |
| POST | `/assignments/{id}/handin` | signed in | Final hand-in |
| POST | `/submissions/{id}/final/retry` | lecturer or assistant | Retry grading |
| GET | `/assignments/{id}/submissions` | lecturer or assistant | All students' checks and hand-ins |
| GET | `/submissions/{id}` | signed in | A check or hand-in |
| GET | `/assignments/{id}/chart` | lecturer or assistant | Chart of graded hand-ins |
| POST | `/assignments/{id}/insights` | lecturer or assistant | Build common mistakes and similar pairs |
| GET | `/assignments/{id}/insights` | lecturer or assistant | Read them |

## Lecture page

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/sessions/{id}/practice` | lecturer or assistant | Publish a review question |
| POST | `/sessions/{id}/practice/drafts` | lecturer or assistant | AI drafts from the slide deck |
| DELETE | `/practice/{id}` | lecturer or assistant | Delete a review question |
| POST | `/sessions/{id}/materials` | lecturer or assistant | Add a file or link |
| PUT | `/materials/{id}` | lecturer or assistant | Rename a material |
| DELETE | `/materials/{id}` | lecturer or assistant | Delete material |

## Course Copilot

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| POST | `/courses/{id}/copilot` | signed in | Ask a question about the course's published material |
| GET | `/courses/{id}/copilot/topics` | lecturer or assistant | What students asked in the last seven days, in topics, without names |

## Learning model

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| GET | `/attention` | lecturer or assistant | How many students may need attention in each of your courses |
| GET | `/courses/{id}/insights` | lecturer or assistant | Who may need attention and why, and how the class knows each concept |
| GET | `/courses/{id}/mastery/me` | signed in | Your own concept map |
| GET | `/courses/{id}/concepts` | lecturer or assistant | The course's concepts, and the questions that exercise them |
| POST | `/courses/{id}/concepts/accept` | lecturer or assistant | Accept proposed concepts: the ones listed, or all of them |
| PUT | `/concepts/{id}` | lecturer or assistant | Rename a concept |
| DELETE | `/concepts/{id}` | lecturer or assistant | Remove a concept; it is not proposed again |
| PUT | `/courses/{id}/concept-tags` | lecturer or assistant | Set the concepts of one question; the AI does not change them again |

## Practice

| Method | Path | Who | Purpose |
|--------|------|-----|---------|
| GET | `/courses/{id}/daily` | signed in | Your practice questions for today, without the answers |
| POST | `/courses/{id}/daily` | signed in | Answer one practice question; the reply marks it |
| GET | `/concepts/{id}/quiz` | lecturer or assistant | A concept's practice questions, with the answers |
| POST | `/concepts/{id}/quiz` | lecturer or assistant | Publish a practice question |
| POST | `/concepts/{id}/quiz/drafts` | lecturer or assistant | AI drafts of practice questions, from the course's published material; nothing is saved |
| DELETE | `/quiz/{id}` | lecturer or assistant | Delete a practice question |
| PUT | `/reminders` | signed in | Turn on practice reminders in this browser |
| POST | `/reminders/status` | signed in | Whether this browser gets your practice reminders |
| POST | `/reminders/off` | signed in | Turn off practice reminders in this browser |
