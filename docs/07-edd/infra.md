# EDD-Infrastructure

> Package `apps/api/src/infra`: persistence, exports, images, uploads, background jobs, locks and time.
> SDD §2.9. Serves FR-ATT-09, FR-FB-04 (exporters), FR-AF-04 (photo normalising), FR-VS-01 (chunked upload), NFR-06, NFR-07.

## 1. Classes: Repository + Strategy

```mermaid
classDiagram
  direction TB
  class Repository~T~ {
    <<interface>>
    +get(id: string) Promise~T | null~
    +create(data: Omit~T, id~) Promise~T~
    +update(id: string, data: Partial~T~) Promise~T~
  }
  class PbRepository~T~ {
    <<abstract>>
    #pb: PocketBase
    #col: RecordService
    #toEntity(rec)* T
    #toRecord(e: Partial~T~)* Record
    #first(filter, params) Promise~T | null~
  }
  class InMemoryRepository~T~ {
    #items: Map~string, T~
    #all() T[]
  }
  class PbAttendanceRepository
  class PbSessionRepository
  class PbEnrollmentRepository
  class PbFeedPostRepository {
    +incrementVotes(id) Promise~void~
  }
  class PbUserRepository {
    +findByEmail(email) Promise~ManagedUser~
    +findByStudentNumber(n) Promise~ManagedUser~
    +setStudentNumber(id, n) Promise~ManagedUser~
    +setName(id, name) Promise~ManagedUser~
  }
  class InMemoryEnrollmentRepository {
    -checkUnique(e, self) void
  }
  class KeyedLock {
    +run~T~(key, task) Promise~T~
  }
  class RateLimiter {
    +take(key) void
  }
  class Metrics {
    +request(method, route, status, seconds) void
    +aiCall(task, outcome, seconds) void
    +objectives() ObjectivesReport
    +text() string
  }
  class MeasuredProvider
  class LLMProvider {
    <<interface>>
  }
  class ImageProcessor {
    <<interface>>
    +normalize(img: Buffer) Promise~Buffer~
  }
  class SharpImageProcessor
  class SpreadsheetExporter {
    <<interface>>
    +export(table: Table, meta: SessionMeta) Promise~ExportOutput~
  }
  class Table {
    +name: string
    +suffix: string
    +headers: string[]
    +rows: cell[][]
    +widths: number[]
  }
  class XlsxExporter
  class CsvExporter
  class GoogleSheetsExporter {
    -client: sheets_v4.Sheets
    -spreadsheetId: string
  }
  class UploadStore {
    +append(id, offset, data) Promise~number | null~
    +size(id) Promise~number~
    +path(id) string
    +remove(id) Promise~void~
  }
  class BackgroundQueue {
    +add(name, job) void
    +idle() Promise~void~
  }
  class Clock {
    <<interface>>
    +now() Date
  }
  class SystemClock
  class FixedClock {
    +advance(ms: number) void
  }

  Repository~T~ <|.. PbRepository~T~
  Repository~T~ <|.. InMemoryRepository~T~
  PbRepository~T~ <|-- PbAttendanceRepository
  PbRepository~T~ <|-- PbSessionRepository
  PbRepository~T~ <|-- PbEnrollmentRepository
  PbRepository~T~ <|-- PbFeedPostRepository
  InMemoryRepository~T~ <|-- InMemoryEnrollmentRepository
  PbRepository~T~ ..> KeyedLock : one update of a record at a time
  LLMProvider <|.. MeasuredProvider
  MeasuredProvider ..> Metrics
  Metrics ..> BackgroundQueue : size
  ImageProcessor <|.. SharpImageProcessor
  SpreadsheetExporter <|.. XlsxExporter
  SpreadsheetExporter <|.. CsvExporter
  SpreadsheetExporter <|.. GoogleSheetsExporter
  SpreadsheetExporter ..> Table
  Clock <|.. SystemClock
  Clock <|.. FixedClock
```

Records that are also learning actions are written with `createWithEvent` or `updateWithEvent` (`EventfulRepository`), which store the record and its learning event in one transaction ([EDD-Events](events.md)). Every package defines its own repository interfaces (for example `AttendanceRepository extends Repository<AttendanceRecord>`, `EnrollmentRepository`); each has a `Pb*` implementation for production and an `InMemory*` one for unit tests. `PbUserRepository` implements `UserRepository` directly (users are not a generic entity).

## 2. Algorithms and rules

- **No query language in the domain.** Queries are named repository methods (`findByCourseAndEmail`, `listOpenExpired`), never PocketBase filter strings, so the domain does not depend on PocketBase ([ADR-001](../adr/ADR-001-database.md)).
- **In-memory fakes behave like the database.** Unique checks in `InMemory*` repositories are synchronous, so they fail under concurrency exactly like the database's unique index (for example `(course, email)` and `(course, student_number)` when not empty).
- **`KeyedLock`.** PocketBase's `votes+` is a read-modify-write in Go, not an atomic update. An integration test fired 12 concurrent upvotes from 6 students: all 6 were accepted but only 2 counted. The same holds for every update: PocketBase reads the record, changes it and saves all of its fields. In a test, two updates of different fields at the same moment lost one of them in 40 rounds out of 40 (a lecturer's new title for a file, undone by the mark that the file entered the search). So the API's PocketBase client (`createSuperuserClient`) runs the updates of one record one after another, those in a batch too. Valid because the API runs as one instance; scaling out would need a version check in the database.
- **`RateLimiter`.** A token bucket per user: a burst at once, then the same number again spread over the window. `requireUser` takes one for every request (300 a minute); `limitAi` takes one from each of two buckets (20 in 10 minutes, 100 a day) on every route that calls the AI, because its quota is shared by everybody and the demo lecturer's password is public. Refused requests get `429 TOO_MANY_REQUESTS` and `Retry-After`. In memory, so a restart fills the buckets.
- **In front of the API** nginx limits each address: 100 requests a second with a burst of 600, because a whole class shares one address, and one password sign-in a second with a burst of 40. It also sends the security headers of `deploy/security-headers.conf`. The browser tests run under the same content policy.
- **Metrics.** `measured` (`http/operations.ts`) counts and times every request by its route, and `MeasuredProvider` every call to the AI by its task. `GET /metrics` gives them in Prometheus' text format, with the queues, the memory and the event loop's delay. `GET /objectives` says whether the last hour met NFR-13: 503 when at least three requests failed and they are over 0.5 %, or when over 5 % of at least 20 check-ins took more than 0.5 s. Only a 5xx is a failure: a refusal is the API working. Both are for the server itself and answer 404 to a request that came through Cloudflare. They are kept in memory and start again with the process.
- **Logs.** On the server every line is one JSON object (`jsonLogs.ts`). A request is logged with its route, status, time and the `X-Request-Id` that the client also got, without its address or user. Of an error only the name, message, status and stack are kept, because a PocketBase error also carries what was sent. nginx hides the key of a calendar address in its access log. Docker keeps five files of 10 MB for each service.
- **Alerts.** `deploy/watch.sh` runs every minute outside the containers, so it also notices that the API is gone. It reports the second miss in a row, and the recovery, once each, to `ALERT_WEBHOOK`.
- **Exporters.** One `Table` (headers, rows, column widths) goes to any `SpreadsheetExporter`: `.xlsx` with a right-to-left sheet, `.csv` with a UTF-8 BOM so Excel shows Hebrew, or a new tab in a Google Sheet. The file name is `date course title [suffix]`.
- **Photos.** `SharpImageProcessor.normalize` rotates by EXIF and limits the size before the AI sees the photo; students see the same image ([ADR-016](../adr/ADR-016-clear-class-photo.md)).
- **Chunked uploads.** `UploadStore.append` writes at the given offset: a repeated chunk returns the current size (ignored), a gap returns `null` (rejected).
- **Background jobs.** `BackgroundQueue` runs jobs one at a time in memory; `idle()` lets tests wait for them. On restart, services mark unfinished jobs failed (`recoverInterrupted`).
- **Push.** `WebPushSender` sends an encrypted message signed with the server's VAPID keys, and reports `gone` when the browser dropped the subscription.
- **Time.** All "now" comes from `Clock`; days and weekdays are those of the class and not of the server (`israelTime.ts`); tests use `FixedClock.advance` to cross windows, cooldowns and deadlines.

## 3. Data
The repositories map entities to the collections in the [data dictionary](../04-srs.md#b-data-dictionary). Newer collections have explicit `*_at` date fields set from `Clock` (they have no automatic `created`); number fields default to 0 in PocketBase, so "none" is stored as −1 and mapped back to `undefined` or `null`.

## 4. Sequences
Infrastructure appears inside the other sequences: repositories in all of them, `UploadStore` and `BackgroundQueue` in SD5, `KeyedLock` in SD7, `ImageProcessor` in SD2.

## 5. Errors and edge cases
- A PocketBase 404 becomes `null` from `get`/`first` and a `NotFoundError` in the service; other PocketBase errors propagate as 500.
- A write refused by a missing create/update rule returns 403 from PocketBase: only the superuser API writes those collections.
- Google Sheets export without a configured service account is not offered (`EXPORT_UNAVAILABLE`).

## 6. Configuration and performance

| Setting | Where |
|---------|-------|
| `PB_URL`, `PB_SUPERUSER_EMAIL`, `PB_SUPERUSER_PASSWORD` | env |
| `GOOGLE_SERVICE_ACCOUNT_FILE`, `GOOGLE_SHEETS_ID` | env (optional) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | env (optional; practice reminders) |
| `ALERT_WEBHOOK` | env (optional; alerts of `watch.sh`) |
| Upload chunk | 50 MB |
| Container memory | PocketBase 160 MB, API 320 MB, nginx 48 MB |

## 7. Alternatives considered

| Alternative | Why not |
|-------------|---------|
| Calling the PocketBase SDK from services | Ties the domain to PocketBase and makes unit tests need a database |
| An ORM over SQLite | PocketBase already owns the database and its access rules |
| A Prometheus and Grafana stack | Needs more memory than the server has left; the format is theirs, so they can be added without a change in the API |
| A Redis job queue | One more service on a 1 GB server; one API instance is enough |

## 8. Testing
- **Unit:** `exporters.test.ts` (CSV escaping and BOM, RTL workbook, email column), `Clock.test.ts`; every domain test uses the `InMemory*` repositories. `RateLimiter.test.ts` checks the bucket with generated bursts, windows and pauses, and `app.limits.test.ts` every route that the contract marks as calling the AI. `Metrics.test.ts` checks the objectives with generated counts, and `app.operations.test.ts` what is logged and who may read it.
- **Integration:** the `Pb*` repositories against a real PocketBase (all `*.int.test.ts`), including concurrent upvotes and two updates of one record at the same moment (`update.int.test.ts`).
