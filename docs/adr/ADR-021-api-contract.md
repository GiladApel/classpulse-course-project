# ADR-021: The API contract is generated from the routes, and the web client is typed from it

| | |
|---|---|
| **Status** | Accepted and built (P2) |
| **Deciders** | Gilad Apel |
| **Scope** | How the API is described, checked and called |
| **Related** | [ADR-002](ADR-002-api-framework.md) · [API reference](../api/README.md) · [EDD, API](../07-edd/README.md#api) · FR-API-01, FR-API-02 · D-12 |

## Context
In v1 the API was described three times by hand: the checks inside each handler, a table of 74 routes in the EDD, and the types the web client wrote next to each call (`api.get<{…}>('/…')`). Nothing connected them. A renamed field compiled on both sides and failed in the browser.

Version 2 adds many routes (Copilot, mastery, practice), so the three descriptions would drift further.

## Decision
- **One description, next to the handler.** Each route is declared with `createRoute` (`@hono/zod-openapi`): its path, who may call it, its request and its response as zod schemas.
  - The request schema is the check that runs. A handler receives only data that passed it.
  - The response schema is a compile-time check: a handler that returns something else does not build.
  - The role sits in the route's `security`, which OpenAPI 3.1 allows for any scheme. It is the same object that carries the guard.
- **Everything else is generated** by `npm run contract`:
  - `docs/api/openapi.json`, the OpenAPI 3.1 document, and `docs/api/README.md`, the readable list of routes;
  - `apps/web/src/lib/api.gen.ts`, the types from which `api.get`, `api.post`, `api.put` and `api.del` know what each route takes and returns.
- **CI refuses a stale contract** (`npm run contract -- --check`), so a changed route that breaks the web client fails the build.
- **Served by the API:** `/api/openapi.json` and a page at `/api/docs`. The page's viewer is loaded from a CDN, pinned by version and hash.
- **Files stay checked by hand.** Multipart forms are documented as plain OpenAPI, so the router does not read them. The handler reads the files after it has checked access, then checks their type, size and count.

## Options considered
| Option | Cannot drift | Request checks | Client types | Work |
|---|---|---|---|---|
| **Schemas on the routes, types generated** | Yes, CI | The schema itself | From the document | Every route declared once more, mechanically |
| Write openapi.yaml by hand | No | Separate | From the document | Least at first, most later |
| Hono's RPC client (types imported from the server) | Yes | Separate | From the server's code | Little, but no document for anyone else, and the web build depends on the API's source |
| Keep the table | No | By hand | By hand | None |

## Consequences
- The helpers that checked numbers and enumerations by hand are gone.
- A request that is not valid JSON, or has another content type, is a `400 VALIDATION` like any other invalid request.
- `openapi-typescript` needs TypeScript 5 while the project uses 7. It gets its own copy through an `overrides` entry; only the generator uses it.
- The web bundle does not grow: the generated file holds types only.

## Evidence
- `app.contract.test.ts`: every route the server answers is in the document and nothing else is; signed out, each protected route answers 401; a student is refused with 403 exactly on the routes that list a role.
- `api.test.ts` in the web app holds four calls that must not compile (an unknown route, a missing path parameter, a wrong field, a wrong value); the build fails if one of them ever does.
- An independent review of P2 compared every handler with its version before the conversion. It found five small defects, all fixed before the merge (wrong content type answered 500; uploads were read before the access check; two event duplicates in rare races; a blank course name answered 500).
- Converting the 74 calls of the web app to the typed client found no field that had already drifted.
