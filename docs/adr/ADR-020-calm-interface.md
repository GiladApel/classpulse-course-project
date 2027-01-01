# ADR-020: A calm interface: every screen has a measured budget

| | |
|---|---|
| **Status** | Accepted (P1) |
| **Deciders** | Gilad Apel |
| **Scope** | How new features enter the interface without making it busy |
| **Related** | [ADR-013](ADR-013-ui-design-system.md) · NFR-16 · [SDD §2.1](../06-sdd.md#21-web-client-appsweb) · risk R-12 |

## Context
Version 2 adds three user-facing features (Copilot, mastery map and early warning, adaptive practice) to screens that already carry attendance, questions, polls, materials and homework.

The v1 screens were simplified twice (M17, M18) after a design review found them busy. The developer's requirement for v2 is explicit: the site must stay calm, simple and beautiful.

Good intentions do not hold over nine milestones. A budget that is measured on every run does.

## Decision
- **Budget per screen (NFR-16):**
  - at most one primary action;
  - at most 4 tabs;
  - no tab row that scrolls sideways on a 360 px phone.
- **A new feature takes an existing place, not a new tab:**
  - **Copilot:** one floating button on the course and lesson pages, opening a side panel. On a phone, the panel fills the screen.
  - **Mastery and early warning:**
    - for the lecturer, one line on the home screen ("3 סטודנטים צריכים תשומת לב");
    - one card on the course page;
    - the detail opens from them.
  - **Adaptive practice:** one card on the student's home ("5 דקות תרגול"), only when practice is due.
- **Progressive disclosure:** a screen first shows one sentence or one number, and the detail only after a tap (SDD §2.1).
- **Measured:**
  - The screenshot run (`npm run screens`) already writes `ui.json` with visible controls, tabs and tab overflow per screen. It now also counts primary actions.
  - An E2E scenario (TC-084) checks the budget on every screen and dialog in CI, so a screen that breaks it fails the build.
- **Reviewed:** before a milestone closes, phone and desktop screenshots of every changed screen are approved by the developer.

## Options considered
| Option | Keeps screens calm over time | Cost |
|---|---|---|
| **Measured budget + screenshot approval** | Yes: a regression fails CI | A counter in the capture script and a CI check |
| Design review only | Drifts between reviews | None |
| A new tab per feature | No: five features make a scrolling tab row on a phone (already fixed once in v1) | None |

## Consequences
- Some features get less screen than they could: the Copilot is one button, not a home-page chat box.
- The first P1 step is a UX review of the existing screens with before/after screenshots (`docs/assets/screens/m1-before/`), which removes clutter before anything is added.
