# Operations runbook

How to deploy, watch, back up and restore ClassPulse Campus (NFR-13, deliverable D-15). Every procedure here is a script
in `deploy/`, and CI runs them on an empty stack whenever one of them changes ([the drill](#6-the-drill)).

## 1. What runs, and where

One server, one folder (`ROOT`), three containers ([SDD §5](06-sdd.md#5-deployment), [ADR-024](adr/ADR-024-releases.md)):

```
ROOT/
  .env, secrets/        settings and keys; written once by the first deploy, never printed
  pb_data/              the database and the files: the only thing that cannot be built again
  releases/<id>/        one folder per release: pages, server, migrations, settings of nginx, these scripts
  current  → releases/<id>     the live release
  previous → releases/<id>     the one before it
  backups/              daily-<time>.tar.gz (7 days), before-<release>.db (the newest releases)
  replaced/<time>/      what a rollback or a restore took out of pb_data; nothing is deleted
```

All commands below run on the server as root, except `deploy.sh`.

## 2. Deploy

```bash
HOST=<ssh host> ROOT=<folder> deploy/deploy.sh      # from Git Bash, on the developer's computer
```

It builds here, copies one release folder and runs its `release.sh up`, which:

1. builds the images while the live release goes on serving;
2. stops the API and the pages, and copies the database;
3. starts the database (which applies the migrations), then the API, then the pages;
4. runs the smoke test (`smoke.sh`): the right release, the page with its security policy and code, the database, the API,
   its sign-in and the access rules;
5. if anything fails: prints the logs, puts the database back when the release had new migrations, starts the release
   before it, and ends with an error.

Before a deploy: CI is green, no lesson is live (the site stops for about 5 seconds), and the disk has 2 GB free (`df -h /`).

**Back by hand**, when a fault is found later: `ROOT/current/release.sh back`. It keeps the data, so it refuses when the
release changed the database. Then there are two ways: a new release with the fix (preferred), or a restore, which loses
what was written since.

## 3. Watch

`ROOT/current/watch.sh` runs every minute and reports once when something is wrong for two minutes, and once when it is
well again, to the log and to `ALERT_WEBHOOK` of `.env`.

| Objective | Measured as | Where |
|---|---|---|
| 99.5 % of API requests succeed | 5xx answers of the last hour | `/api/objectives`, `/api/metrics` |
| A check-in takes under 500 ms (p95) | the last hour | the same |
| The site answers | the database and the API answer | `watch.sh` |
| There is a backup of the last day | a daily file younger than 26 hours | `watch.sh` |

The crontab of the server:

```
* * * * *   ROOT/current/watch.sh
30 3 * * *  ROOT/current/release.sh backup
```

| Alert | First look |
|---|---|
| the database does not answer | `docker ps`; `docker logs <stack>-pocketbase-1 --tail 50`; `df -h /` (a full disk stops writes) |
| the API does not answer | `docker logs <stack>-api-1 --tail 50`; restart: `docker restart <stack>-api-1` (jobs that ran are marked as failed and can be started again) |
| availability, or check-in time | `/api/metrics` on the server: which route, and whether the AI service is the slow part |
| no backup for a day | run `release.sh backup` and read its error |

The API's log is JSON, one line per request with its route, never an address, a name or a number of a person. Docker keeps 50 MB per
container.

## 4. Back up

`release.sh backup` copies the open database safely (SQLite's online backup, then an integrity check) and packs it with the files.

- **Seven days stay.** So what a person asked to delete is gone from the backups after a week too.
- **Class photos are not in it.** They live until a day after the lesson ([ADR-016](adr/ADR-016-clear-class-photo.md)); a copy would live longer.
- **A copy outside the server**, against the loss of its disk, once a week: `scp <host>:ROOT/backups/<newest> <encrypted folder>`. It holds personal data, so the same seven days apply to it.

## 5. Restore

```bash
ROOT/current/release.sh restore ROOT/backups/daily-<time>.tar.gz
```

It checks the archive, stops the site, moves the present data to `replaced/`, unpacks, starts and runs the smoke test.
What was written after the backup is only in `replaced/`. Then:

1. **Delete again whoever was deleted since the backup** ([privacy assessment](12-privacy-assessment.md)): `docker logs <stack>-api-1 | grep 'DELETE' | grep '/admin/users'` gives the times; the admin knows the names.
2. Remove `replaced/<time>` when nothing of it is needed: it holds personal data.

**A new server:** install Docker, run the deploy (it creates an empty site), then `restore` with the copy from outside.
Then set the tunnel, `.env` and Google sign-in as in the first installation.

## 6. The drill

`deploy/drill.sh` runs the real scripts on an empty stack and stops at the first thing that is wrong. The workflow "Deploy
drill" runs it on every change of `deploy/`, of a migration or of a package, and once a month.

| Step | Result on 2027-01-02 |
|---|---|
| First release, empty folder | live |
| A good release | live; the site did not answer for about 5 s |
| A release that deletes all courses and then crashes | rolled back by itself in about 9 s, with the courses |
| A release without the code of its pages | the smoke test found it; rolled back by itself |
| `release.sh back` | the release before, same data |
| A course and its files deleted, then `restore` | both back, in 6 s; no class photo in the archive |
| An eighth daily backup | seven stay |

What the drill taught: Node as the first process of a container ignores the request to stop, so every release waited 10
seconds for nothing (15 s without an answer, 5 s after `init: true`).

**Not drilled yet:** the same on the production server. It is done at the first deploy of this project, which waits for
the grading of the assignment whose site runs there.

## 7. Replacing the site of assignment 2

The two sites do not fit in the server's memory together, so the new one takes the place of the old:

1. `release.sh` is not used on the old folder. The new stack gets its own `ROOT` and `STACK=classpulse-campus` in `.env`.
2. Stop the old stack (`docker compose stop`) and copy its `pb_data` and `.env` to the new `ROOT`.
3. Deploy, then run the one-time `npm run backfill:events -w apps/api` from the developer's computer through an SSH tunnel (learning events of the lessons that were).
4. Way back: stop the new stack, start the old one. Its folder was not touched.
