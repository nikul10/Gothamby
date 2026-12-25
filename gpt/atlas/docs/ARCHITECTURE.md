# ATLAS pilot

The Rails shell serves Vite assets. React Router opens the command center, inventory, graph, map and report views. TanStack Query keeps one authorized dataset per active workspace in memory. Account changes reload the page. The server checks session, membership and workspace on each request. Membership#within binds transaction-local PostgreSQL settings and runs the operation without query caching.

The [OpenAPI 3.1 document](openapi.yaml) lists the Rails API operations. The schemas cover core fields and allow additional properties. Rails remains responsible for record visibility, workflow state and role checks. See the [runbook](RUNBOOK.md) for regeneration and verification.

```mermaid
erDiagram
  User ||--o{ Session : opens
  User ||--o{ Membership : holds
  Tenant ||--o{ Workspace : owns
  Workspace ||--o{ Membership : authorizes
  Workspace ||--o{ Batch : stages
  Batch o|--o{ Entity : sources
  Entity ||--o{ StockCount : records
  Entity ||--o{ Link : origin
  Entity ||--o{ Link : target
  Workspace ||--o{ Artifact : stores
  Workspace ||--o{ Event : logs
```

The current API under /api/v1 uses an encrypted session cookie, CSRF for writes and X-Workspace for scoped requests. Data commands also require Idempotency-Key and a quoted If-Match workspace revision, except independent dossier block edits which compare the quoted block version. Writes lock the workspace, check the revision, persist business data and append a scoped event in one transaction. Solid Queue uses the primary database. Data changes enqueue reconciliation within the same transaction. Watch baselines track the current revision and can coalesce intermediate changes. The fixed logistics model and versioned catalog coexist.

| Method and path | Use |
| --- | --- |
| POST or DELETE /session, GET /me | Start, end or inspect an authenticated session |
| POST /workspace-switches | Pick an active membership |
| GET /briefing | Workspace metrics, exceptional records and authorized review actions |
| GET or POST /objects/{id}/fields | Read the latest ten values per visible custom property or append a steward-sourced revision |
| POST /studio/{stream}/blocks/{block_id} | Update a draft block with its quoted version token as If-Match. Repeating the same command returns its previous result |
| GET /objects/{id}/count | Compare the count at a UTC cutoff with the current reconstruction for the same effective date |
| GET or POST /mappings, POST /imports/validate | Private versioned column assignments and full preflight without mutation |
| GET /exports/{id} | Download a current, permitted frozen report or reviewed publication in standalone HTML |
| GET /assignees | Eligible workspace colleagues with pseudonymous labels |
| GET /catalog, /objects, /objects/{id} | Types, scoped inventory and profile with source evidence |
| POST /objects/{id}/facts | Steward count correction with cartons, effective_on and reason |
| GET /fixture, POST /imports/preview, POST /imports | Generated CSV, column review and atomic publish |
| POST /collections | Save a personal live filter |
| POST /artifacts | Submit a frozen inventory snapshot for review |
| POST /artifacts/{id}/approve | A distinct publisher checks and releases the reviewed rows |
| GET /studio/{id}/audience | Check reader access to every source and flag stale revisions |
| GET /patterns, POST /patterns, POST /patterns/run | List private graph searches, save authorized criteria or follow up to three typed links |
| GET /artifacts/{id}, /artifacts/{id}.pdf | Read a frozen inventory report or export an authorized PDF |
| GET /audit-events | Actor, action and UTC date filters, stable pagination and a logged read |
| GET /objects/{id}/retention | Log a steward review and count visible source references, attachments and releases |
| GET /objects/{id}/links, POST /queries | Bounded authorized expansion and server-side grouping, spatial filtering and signed paging |
| POST /objects/{id}/assertions | Append independent evidence with a source label |
| GET or POST /runs, POST /runs/{id} | Submit staged imports, view recent receipts, retry or cancel |
| GET /collections/{id} | Retrieve saved criteria after workspace and visibility checks |
| GET or POST /schema-revisions, POST /schema-revisions/preview | Additive catalog changes |
| GET or POST /resolutions, POST /resolutions/{id} | Candidates, review, group notes and split |
| GET or POST /studio, POST /studio/{id}, GET /studio/{stream_id}/history | Workspace artifacts, current revisions and protected history |
| GET /visuals/{kind} | Saved graph layouts and map annotations |
| GET or POST /media, GET /media/{id} | Generated sample ranges, annotation and expiring segment export |
| POST /intelligence | Read-only stock ranking, regional shortfalls and simulated transfers |
| POST /lookup, POST /offline | Local deterministic research and encrypted manifest exercise |
| POST /invitations, /activate, /recovery | Fictional accounts and single-use local codes |
| GET /access, POST /access/{id}, GET /operations, POST /operations/retry, POST /retention | Administrator grants, health, recovery and policy preview |

Artifact revisions are append-only. A stream ID groups revisions. Selecting the latest version, comparing expected workspace versions and locking mutations prevents two concurrent commands from silently replacing each other. Private drafts and watches also carry private_to. An alert is visible only under its membership epoch. Source dependencies are checked again before returning studio entries.

The measurements initializer emits operation, request ID, status, SQL count and duration for slow or unsuccessful controller calls. The application omits raw searches, response text, authorization headers and file contents from those measurements. This local warning log does not provide a complete audit or external monitoring service.

## Inventory intelligence

The browser recognizes a limited English vocabulary for targets, totals, rankings and missing data. It passes structured values to the read-only `POST /api/v1/intelligence` endpoint. Free text stays in memory. Unknown regions, unsupported units and unmatched questions yield no new answer. No external model receives data.

The endpoint uses the workspace read policy and database row policies. It reads canonical warehouses in a single query, then rechecks the member epoch and workspace revision before returning the result. A region restricts the full analysis. The view filters only the evidence. The query includes one lookahead row beyond 5,000 warehouses and rejects oversized scopes. Missing counts also stop planning. Matching totals and plan totals use the whole scope, with at most 50 evidence rows and 50 suggested moves returned. The client displays up to six regional summaries by initial shortfall.

For each warehouse the planner subtracts the target from the current count. Within each region it orders donors by decreasing surplus and recipients by decreasing shortfall, with code and ID breaking ties. Each step uses the lesser of the remaining surplus and shortfall. A second pass across residual balances allows interregional transfers. The local step count and quantity let the UI compare both policies against one snapshot. The planner maximizes cartons covered under these assumptions. It does not minimize delivery distance, trips or cost. No transfer is persisted.
