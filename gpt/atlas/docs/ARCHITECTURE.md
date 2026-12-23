# ATLAS pilot

The Rails shell serves Vite assets. React Router navigates between inventory, graph, map and reports. TanStack Query keeps one authorized dataset per active workspace in memory. Account changes reload the page. The server checks session, membership and workspace on each request. Membership#within binds transaction-local PostgreSQL settings and runs the operation without query caching.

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

The current API under /api/v1 uses an encrypted session cookie, CSRF for writes and X-Workspace for scoped requests. Data commands also require Idempotency-Key and a quoted If-Match workspace revision. Writes lock the workspace, check the revision, persist business data and append a scoped event in one transaction. This ledger does not yet dispatch an outbox. The schema is a fixed logistics subset.

| Method and path | Use |
| --- | --- |
| POST or DELETE /session, GET /me | Start, end or inspect an authenticated session |
| POST /workspace-switches | Pick an active membership |
| GET /catalog, /objects, /objects/{id} | Types, scoped inventory and profile with source evidence |
| POST /objects/{id}/facts | Steward count correction with cartons, effective_on and reason |
| GET /fixture, POST /imports/preview, POST /imports | Generated CSV, column review and atomic publish |
| POST /collections | Save a personal live filter |
| POST /artifacts | Freeze selected warehouse IDs and inventory revisions |
| GET /artifacts/{id}, /artifacts/{id}.pdf | Read a frozen inventory report or export an authorized PDF |
| GET /audit-events | Auditor event metadata |
