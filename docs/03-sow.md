# Statement of Work: ClassPulse Campus

> What is delivered, when, at what cost, and how each delivery is accepted.
> Requirements in the [SRS](04-srs.md) trace back to the deliverable IDs below (D-n).
>
> **Version 2 (course project, 2027-01-01).** Version 1 was Assignment 2 (tag `ex2-v1.0`): one lecture at a time, F1–F10. Version 2 is the final course project: it keeps every v1 commitment and adds the course as a whole (F11–F15), product-level engineering (NFR-11 … NFR-16) and the evidence D-12 … D-16. Project milestones are numbered P0–P8 so they do not clash with the v1 milestones M1–M21.

## 1. Objectives

**Problem.** An in-person lecture runs on scattered tools: a paper sheet or a Moodle form for attendance (easy to fake), a separate app for polls, questions that never get asked, and feedback that arrives after the course is over. Recordings and homework pile up without anyone analysing them.

**Goals.**

| ID | Goal | Measured by |
|----|------|-------------|
| G-1 | Attendance that takes a student one tap and is hard to fake | NFR-01 (≤ 2 taps, ≤ 5 s); the anti-fraud checks of F2 |
| G-2 | The lecturer knows, during the lecture, who is lost and what they ask | F3, F4 live on the projector and the dashboard |
| G-3 | After the lecture, everyone gets the material, and the lecturer gets a report that helps improve the next one | F5, F7, F8 |
| G-4 | Homework feedback before the hand-in, and a draft grade for the lecturer | F6 |
| G-5 | The lecturer sees who is falling behind, and why, weeks before the exam | F12; the pilot (D-16) |
| G-6 | A student's question is answered from the course's own material, with the source, at any hour | F11; the Copilot evaluation (D-13) |
| G-7 | Each student practises what they are weak at, a few minutes at a time | F13 |
| G-8 | Product-level engineering, proven by measurement rather than claimed | NFR-11 … NFR-15, NFR-17; D-12 … D-15 |
| G-9 | More capability without a busier screen | NFR-16 |

**Background.** Assignment 2 of *Introduction to Software Engineering* (Ariel University) asked for a KISS, LLM-ready teaching tool, built and proven in a 10-minute live demo in class (v1). The final course project extends it (v2). One developer, with an AI coding assistant as a tool.

## 2. Deliverables

| ID | Deliverable | Acceptance criterion | Accepted by |
|----|-------------|----------------------|-------------|
| D-1 | Public Git repository with a README (problem, scope, quick start) | A clean clone runs with the README commands; CI is green | CI run, reviewer |
| D-2 | [Tools report](02-tools-report.md) | Every chosen tool was tried for real (a spike or a field test) with a recorded result; every major choice has an ADR | Review |
| D-3 | Statement of Work (this document) | All six parts present; Zoom stated out of scope | Review |
| D-4 | [SRS](04-srs.md) | Every requirement is testable, has an ID, a priority and a source D-n; the traceability matrix has no Must requirement in Gap | `tools/trace.ts` in CI |
| D-5 | [Use cases](05-use-cases.md) | Every use case has actor, pre/postconditions, main and alternative flows and the requirements it covers | Review |
| D-6 | [SDD](06-sdd.md) | Every requirement is allocated to a component | Allocation table |
| D-7 | [EDD](07-edd/README.md): class, sequence and state diagrams, API docs | Class and method names match the code; all Mermaid renders | mermaid-cli, review |
| D-8 | [STP / STD](08-stp-std.md) | A test plan per class; numbered test cases traced to requirements | CI, trace matrix |
| D-9 | The web app (features F1–F15 below), deployed | Reachable over HTTPS from students' phones; all automated tests pass | CI, live URL |
| D-10 | [Demo plan](10-demo-plan.md) and the 10-minute live demo | Every demo step maps to a requirement; a backup video exists | The lecturer, in class |
| D-11 | [Conclusion](11-conclusion.md) | Results, plan vs. actual, retrospective | Review |
| D-12 | [API documentation](api/README.md) generated from the code (OpenAPI 3.1) | Every route is in the spec; the web client is typed from it, so the build fails if they differ | CI |
| D-13 | AI evaluation report | Each AI feature has a versioned evaluation set and a recorded score against the thresholds in its ADR | Eval run in CI (mock) and on the real model |
| D-14 | Security and privacy pack: threat model (STRIDE), OWASP ASVS L2 checklist, privacy impact assessment | Every threat has a mitigation or an accepted risk; every ASVS item is met, not applicable or planned | Review, CodeQL in CI |
| D-15 | Operations runbook: SLOs, metrics, backups with a restore drill, deploy with rollback | The restore drill and a rollback were run and recorded | Review |
| D-16 | Pilot report | Real use in a class, with a SUS questionnaire and usage numbers | Review |

**D-9 features.**

| Feature | What it gives | Priority |
|---------|---------------|----------|
| F1 Attendance | Rotating QR, one-tap check-in, live list, Excel/CSV/Google Sheets export | Must |
| F2 Anti-fraud | AI headcount from a class photo that the lecturer can correct; a Visual Ping check, live or after class | Must |
| F3 Live backchannel | "I'm lost" meter, questions with upvotes, course forum | Must |
| F4 Polls | From a slide (AI drafts) or written by hand, with an automatic close | Must |
| F5 Lecture summary and report | Summary for students; a short improvement report for the lecturer with a trend | Should |
| F6 Homework review | Hidden AI rubric, 2 feedback checks, one hand-in graded as a draft for the lecturer | Should |
| F7 Lecture page | Everything about one lecture in one place, also for those who missed it | Should |
| F8 Lecture comments | Anonymous comments for 7 days, exported to Excel | Should |
| F9 Administration | Admins appoint lecturers; lecturers create courses | Must |
| F10 Enrollment and timetable | Roster by email, weekly timetable, live lessons on the home screen | Must |
| F11 Course Copilot | A student asks in Hebrew; the answer comes only from the course's published material, with the lesson and minute or the slide; it guides instead of solving open homework | Must |
| F12 Mastery and early warning | Concepts per course, mastery per student and concept, an explained risk line for the lecturer, the student's own map | Must |
| F13 Adaptive practice | Spaced repetition of practice questions, new questions for weak concepts, a reminder before the lesson | Should |
| F14 Learning events and public API | Every learning action recorded as a statement; an OpenAPI contract and a generated client | Must |
| F15 Institution | A teaching-assistant role, a department view across courses, grade export in Moodle's CSV format and a calendar feed | Could |

## 3. Scope

**In scope:** F1–F15 as specified in the SRS, in Hebrew (RTL), in the phone's browser and on a computer; one deployment that serves the class during the demo.

**Out of scope** (stated so that a new idea is not "included" by default):

| Item | Why |
|------|-----|
| **Zoom / Meet attendance** | The tool is for the people in the room: attendance is taken only by the QR on the projector. A student at home can follow a live lesson (forum, polls, "I'm lost") but is not marked present. |
| A live connection to Moodle (LTI) or the university's personal-information system | No access; the roster is a file the lecturer uploads, and grades leave as a file in Moodle's import format (F15). |
| Face recognition | Privacy: the class photo is used only to count people and for students to tap their seat; it is deleted a day after the lesson. |
| A store app (iOS / Android) | KISS: the browser is enough; nothing to install. |
| Submitting grades to the university | The AI grade is a draft for the lecturer only. |
| Payments, multiple institutions | Not needed for one department. |
| Automated decisions about a student | The risk line (F12) only alerts the lecturer, always with its reasons; a person decides. |
| A separate vector-database service | A course's material fits in memory; one more server is cost without benefit (ADR-017). |

## 4. Milestones

Actual dates are taken from the Git history. M1–M7 were developed locally and landed as milestone commits on 5 Nov; from M10 on, every part is a separate commit.

| M | Content | Deliverables | Done |
|---|---------|--------------|------|
| M1 | Scaffold, README, tools report, SoW, SRS, use cases | D-1 … D-5 | 2026-11-05 |
| M2 | Components, class and sequence diagrams, testing strategy | D-6 … D-8 | 2026-11-05 |
| M3 | Attendance end to end, export | F1 | 2026-11-05 |
| M4 | AI headcount, Roll-call and Visual Ping | F2 | 2026-11-05 |
| M5 | Live backchannel and polls | F3, F4 | 2026-11-05 |
| M6 | Lecture summary, homework review | F5, F6 | 2026-11-05 |
| M7 | Production deploy, E2E, load test, coverage gate | D-9 | 2026-11-05 |
| M8–M9 | Lecture page, anonymous feedback, practice questions | F7, F8 | 2026-11-08 |
| M10 | Admin page, lecturer-created courses, roster, weekly timetable | F9, F10 | 2026-11-12 |
| M11 | Attendance in the room only; homework from a PDF | F1, F6 | 2026-11-12 |
| M12 | Lecturer notes for the rubric, 2 checks, one graded hand-in | F6 | 2026-11-13 |
| M13 | Live lessons open to the course, course forum, homework badge | F3, F7 | 2026-11-13 |
| M14 | Lecturer report and trend, comments export, after-class check, poll timer | F2, F4, F5, F8 | 2026-11-17 |
| M15 | CI, email identity, hand-written polls, documents in the lecturer's templates, field tests, backup video | D-1 … D-11 | 2026-11-30 (planned) |
| Demo | 10-minute live demo in class | D-10 | in class |

**Phase 2: the course project.** Every milestone ends with a working product and the developer's approval of screenshots of every changed screen.

| P | Content | Deliverables | Status |
|---|---------|--------------|--------|
| P0 | A new repository that continues the v1 history; CI green | D-1 | Done 2027-01-01 |
| P1 | This document v2, the new requirements, ADRs for retrieval, the learner model and learning events, SDD update; a UX review that removes clutter from the v1 screens | D-3, D-4, D-6 | Done 2027-01-01 |
| P2 | Learning events in the action's transaction; OpenAPI contract and generated client | F14, D-12 | Done 2027-01-01 |
| P3 | Course Copilot with sources, the homework guard, the evaluation set, "what students asked" | F11, D-13 | Done 2027-01-02 |
| P4 | Concepts, mastery (BKT), the explained risk line, the lecturer's and the student's views, privacy impact assessment | F12, D-14 | Done 2027-01-02 |
| P5 | Spaced repetition, questions for weak concepts, web push | F13 | Done 2027-01-02 |
| P6 | Teaching-assistant role, department view, Moodle CSV, calendar feed | F15 | Done 2027-01-02 |
| P7 | Hardening: threat model and ASVS, rate limits, metrics and SLOs, deploy with rollback, mutation, property-based, visual and load tests | NFR-11 … NFR-15, D-14, D-15 | Planned |
| P8 | Pilot, SUS, AI evaluation report, demo video 2, conclusion | D-11, D-13, D-16 | Planned |

If time runs short, P0–P4 and a reduced P7 are the cut line: both flagship features and the proof of quality survive.

**Estimates for phase 2**, three-point, in working days (E = (O + 4M + P) / 6):

| Milestone | O | M | P | E |
|-----------|---|---|---|---|
| P1 documents and UX review | 1 | 2 | 3 | 2.0 |
| P2 events and API contract | 1.5 | 2 | 4 | 2.3 |
| P3 Course Copilot | 2 | 3 | 6 | 3.3 |
| P4 Mastery and early warning | 2 | 3 | 6 | 3.3 |
| P5 Adaptive practice | 1 | 2 | 4 | 2.2 |
| P6 Institution | 1 | 1.5 | 3 | 1.7 |
| P7 Hardening | 2 | 3 | 5 | 3.2 |
| P8 Pilot and evidence | 1.5 | 2 | 4 | 2.3 |

```mermaid
gantt
    title ClassPulse milestones (actual)
    dateFormat YYYY-MM-DD
    axisFormat %d/%m
    section Design
    M1-M2 documents             :done, 2026-11-05, 1d
    M15 documents to templates  :active, 2026-11-24, 5d
    section Build
    M3-M7 core features, deploy :done, 2026-11-05, 1d
    M8-M9 lecture page          :done, 2026-11-05, 4d
    M10-M11 courses, homework   :done, 2026-11-12, 1d
    M12-M13 hand-in, forum      :done, 2026-11-13, 1d
    M14 report, timers          :done, 2026-11-17, 1d
    M15 CI, email identity      :done, 2026-11-23, 2d
    section Prove
    Field tests at home         :2026-11-26, 3d
    Demo rehearsal and video    :2026-11-28, 2d
```

**Estimates for the remaining work (M15)**, three-point, in working days (E = (O + 4M + P) / 6):

| Task | O | M | P | E |
|------|---|---|---|---|
| CI and email identity | 1 | 1.5 | 3 | 1.7 |
| Documents to the templates (SoW … conclusion) | 3 | 4 | 7 | 4.3 |
| Spikes folder and field tests at home | 1 | 2 | 4 | 2.2 |
| Backup video and demo rehearsal | 0.5 | 1 | 2 | 1.1 |

## 5. Acceptance

- **Automated:** every push runs CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)): typecheck, unit tests with the coverage gate, build, integration tests against a real PocketBase, and browser tests on Chromium and WebKit. A red run blocks a deliverable.
- **Traceability:** the matrix in the SRS appendix is generated from the tests; a Must requirement without a passing test is a Gap and blocks D-4. A requirement of a later milestone is marked "planned Pn" and shows as Planned; at the end of the project none is left Planned.
- **Measured quality (v2):** the AI evaluation sets, the mutation score and the load test run against the thresholds in the SRS (NFR-11 … NFR-15) and their ADRs.
- **Review:** the documents (D-2 … D-8, D-11) are reviewed against the template of each assignment step.
- **Demo:** the lecturer accepts D-9 and D-10 in class.

## 6. Assumptions, roles and risks

**Assumptions and dependencies**
- Students have a smartphone with a camera and a current browser (iOS Safari or Android Chrome), and a Google account.
- The classroom has a projector and Wi-Fi or cellular coverage.
- The lecturer records lectures independently and uploads the file.
- The Gemini free tier is enough for one class; a mock provider keeps every feature demonstrable without it (NFR-08).
- Hosting on an existing VPS behind Cloudflare; Google OAuth for sign-in.

**Cost.** No licence cost. Hosting uses an existing shared server and the free tiers of Cloudflare and Gemini. The only cost is development time (section 4).

**Roles (RACI)** — R responsible, A accountable, C consulted, I informed.

| Activity | Developer (Gilad) | Lecturer (client) | AI coding assistant (tool) |
|----------|-------------------|-------------------|----------------------------|
| Requirements (README, SRS, use cases) | R, A | C | — |
| Architecture and design (SDD, EDD) | R, A | I | C |
| Implementation | R, A | — | C |
| Testing (STP/STD, CI) | R, A | I | C |
| Design reviews | R | C, A | — |
| Demo and acceptance | R | A | — |

**Rhythm and tools.** Small commits pushed after every part, with CI on each push; a check against the lecturer's class notes every week; GitHub for code and CI, PocketBase admin for data, Claude Code as the AI assistant.

**Risk matrix** (probability × impact):

| | Low impact | Medium impact | High impact |
|---|---|---|---|
| **High probability** | | R-3 | |
| **Medium probability** | R-6 | R-1, R-4, R-7, R-11, R-12, R-13 | R-2, R-9 |
| **Low probability** | | R-8 | R-5, R-10 |

**Risk register**

| ID | Risk | Mitigation | Status |
|----|------|-----------|--------|
| R-1 | Indoor GPS is inaccurate | The location check was removed ([ADR-015](adr/ADR-015-remove-location-check.md)); the rotating QR and the class checks cover a check-in from outside | Closed |
| R-2 | The AI service is down or out of quota during the demo | Mock provider; pre-processed summary; the SDK retries 429/5xx | Mitigated |
| R-3 | The LLM miscounts people in the photo | The count is advisory; the checks and the lecturer decide | Mitigated |
| R-4 | Slow classroom network | Small app; the QR window accepts up to 20 s of delay; manual approval as a fallback | Mitigated |
| R-5 | Loss of code or data | Remote repository, CI, server backups | Mitigated |
| R-6 | A long lecture video exceeds limits | 50 MB upload chunks, the Gemini Files API; a transcript as a fallback | Mitigated |
| R-7 | Scope creep from new requests | Every new request is planned first and goes through this document's scope list | Open |
| R-8 | One developer: illness or exam weeks | Small independent commits; documentation kept current; CI catches regressions | Open |
| R-9 | The Copilot states something the material does not say | Answers only from retrieved passages, each with its source; no passage, no answer; measured by the evaluation set | Open |
| R-10 | The risk line labels a student unfairly | Advisory only, always with its reasons; the student sees their own data; a [privacy impact assessment](12-privacy-assessment.md) lists what must be closed before a real class | Open |
| R-11 | The shared server runs out of memory | Lean in-process indexes; metrics with an alert; a bigger server before the project replaces the live site | Open |
| R-12 | New features make the screens busy | NFR-16 is measured on every screen; screenshots of every changed screen are approved before a milestone closes | Open |
| R-13 | More AI features exhaust the model quota | 40 Copilot questions a day per student; the index waits and goes on when the quota runs out; CI uses the mock and no quota. The free key allows 7–15 Copilot questions a minute for the whole installation; a paid key lifts it | Open |
