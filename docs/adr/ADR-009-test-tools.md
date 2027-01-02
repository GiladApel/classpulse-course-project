# ADR-009: Vitest, Playwright and k6; CI on GitHub Actions

| | |
|---|---|
| **Status** | Accepted (M2), CI added in M15, mutation, property and visual tests in P7 |
| **Deciders** | Gilad Apel |
| **Scope** | How the system is tested |
| **Related** | [STP/STD](../08-stp-std.md) |

## Context
The code is TypeScript with native ESM; flows span a phone, a lecturer screen and live updates; the load requirement is 80 check-ins in 30 s.

## Decision
**Vitest** for unit, HTTP and integration tests; **Playwright** for E2E with emulated phones, on Chromium and WebKit in CI; **k6** plus 80 server-sent-event listeners for load; **GitHub Actions** on every push. Since P7: **Stryker** changes the domain code and expects the unit tests to fail, **fast-check** tries random input, and Playwright compares the main screens with approved pictures.

## Options considered
| Option | ESM / TS | Several browser contexts | Safari engine | Load |
|---|---|---|---|---|
| **Vitest + Playwright + k6** | Native | Yes | WebKit | k6 |
| Jest + Cypress | Config needed | One tab per test | No | — |
| Puppeteer only | — | Yes | No | — |

## Consequences
- Every push runs every level; a Must requirement without a test fails CI (`npm run trace`).
- E2E runs against a real PocketBase in Docker, so CI is slower; each browser has its own job.
- Coverage says which lines ran, not whether a test would notice a mistake in them: at 98 % coverage two packages were still under 70 % in the first mutation run (content 66.9 %, privacy 68.8 %) and got the missing tests.
- Text is drawn differently on every system, so the approved pictures come from CI only. A wanted change of a screen fails once; the job offers the new pictures (`new-baselines`), somebody looks at them and commits them to `e2e/baselines/`.

## Evidence
CI runs on every push; measured results in the STD and the load test (T1).
