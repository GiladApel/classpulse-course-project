# ADR-024: A release is a folder, and it rolls back by itself

| | |
|---|---|
| **Status** | Accepted (P7) |
| **Deciders** | Gilad Apel |
| **Scope** | Deployment, backup, restore |
| **Related** | [ADR-007](ADR-007-hosting.md), [Runbook](../13-runbook.md), [SDD §5](../06-sdd.md#5-deployment), NFR-13 |

## Context
The first version's deploy overwrote the files of the running site. When the new version did not start, nothing was left
to return to, and a migration had already changed the database. The server has 1 GB of memory: there is no room for two
copies of the system side by side.

## Decision
Each deploy creates `releases/<id>` with everything that version needs, and images with the same tag. `release.sh` stops
the live release, copies the database, starts the new one and tests it from outside. When that fails it starts the
release before it, with the database from before when the migrations differ. The link `current` moves only after the test passed.

## Options considered
| Option | Time without an answer | Way back | Fits in 1 GB |
|---|---|---|---|
| **Release folders, one stack** | about 5 s | By itself, with the data | Yes |
| Blue-green (two stacks, switch nginx) | 0 | By itself; two servers write one SQLite file meanwhile | No |
| Overwrite in place (before) | about 15 s | None | Yes |
| A managed platform | 0 | By itself | Costs money, and the data moves to another company |

## Consequences
- The site stops for a few seconds in a deploy, so a deploy waits until no lesson is live. Live screens connect again by themselves.
- A rollback that puts the database back loses what was written in the seconds of the smoke test.
- `deploy.sh` has no default server or folder: a deploy to the wrong site needs two wrong settings, not one forgotten one.
- A release is started from the developer's computer, not from CI: CI would need a key to the server, and there is one developer.

## Evidence
`deploy/drill.sh`, run by CI: a release that deletes data and crashes is replaced in about 9 seconds and the data is back ([results](../13-runbook.md#6-the-drill)).
