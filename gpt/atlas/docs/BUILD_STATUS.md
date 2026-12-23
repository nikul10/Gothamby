# ATLAS · Edition 3 build record

## Current milestone

The first warehouse journey runs in Cloud with synthetic records. Code and verification work span all 24 tickets. Full local acceptance is still open. No public release, live services or production approval.

The working directory is `/workspace/Gothamby/gpt/atlas` on local branch `work`, pushed to `nikul10/Gothamby` on `main`. Cloud testing used x86-64 Linux, Docker Compose 2.40.3, Ruby 3.4.13, Rails 8.1.4.1, Node 24.22.3, PostgreSQL 17.5 and PostGIS 3.5. The original handoff stays outside version control.

From `gpt/atlas`, run `bin/setup`, `bin/demo`, then `bin/dev`. Use the printed URL, normally http://127.0.0.1:3000 on the Docker host. Sign in as `analyst@example.invalid` using the analyst entry in the private file `tmp/demo-development.json`. The web and Solid Queue worker share the local database. Stop bin/dev with Ctrl+C and stop remaining services with `docker compose stop`. See the [runbook](RUNBOOK.md), [walkthrough](WALKTHROUGH.md), [decisions](DECISIONS.md) and [scenario matrix](TRACEABILITY.md).

## Cloud checks · 2026-12-23

The final combined check and browser suite each exited 0. All 30 Rails tests passed with 192 assertions, zero errors, failures or skips. All three Vitest checks and nine Chromium journeys passed. RuboCop inspected 72 files without offenses. Brakeman reported zero warnings. Neither dependency audit found known vulnerabilities in the checked versions at scan time.

- A separate checkout and project installed from empty development and test databases. Setup initially failed because Rails tried to invoke psql inside the Ruby image. After switching bootstrap to the Rails migration context, setup and demo both ran twice. The second seed kept three workspaces and 18 memberships. The worker registered and /ready returned 200. The later access policy optimization was applied as an upgrade to both primary databases.
- `bin/check` runs TypeScript, ESLint, Vitest, Vite, RuboCop, Zeitwerk, Rails, Brakeman, bundler-audit and npm audit. Rails uses atlas_app without schema ownership. The large MapLibre chunk produces a build warning.
- `bin/e2e` exercises Chromium. [Screenshots](screens/) show the development app with fictional data. Firefox, WebKit, a physical Mac and a full manual accessibility audit remain unverified. Tests use a separate test Sandbox.
- `bin/restore-drill` exited 0 in four seconds on the small test fixture. It compared database and private media contents, verified evidence references and checked access after revocation. [Result](verification/restore.json). No shared-pilot recovery objective has been certified.
- `bin/benchmark` exited 0 for 100,000 warehouses, 500,000 route links and 10 concurrent clients. The [latest run](verification/benchmark.json) includes the CPU model, client and Rails peak memory, SQL plans, 200 samples per SQL operation and 50 Rails requests per operation. It used the Rails application stack in process. Browser rendering, network transport, database peak memory and derived-update latency are outside this measurement.

| Rails request | p50 | p95 | Handoff p95 target | Outcome |
| --- | ---: | ---: | ---: | --- |
| Profile | 169 ms | 494 ms | 400 ms | Missed |
| Filter, aggregates and page | 252 ms | 390 ms | 1,000 ms | Met in this run |
| Bounded graph expansion | 175 ms | 330 ms | 1,500 ms | Met in this run |

The [initial](verification/initial-rails.json) and [second](verification/second-rails.json) runs exceeded profile and filter targets. The second run under concurrent build activity took longer even with a narrower shipment query. The final migration lets PostgreSQL check membership once per statement while applying tenant, workspace and Finance conditions per row. Workload contention varied. Repeat under controlled load before attributing the full improvement to this change. The graph fixture has five links per object. A warehouse-only fixture does not measure mixed shipment or invoice fan-out.

## Ticket ledger

Verified means the named local behavior has direct evidence. Active identifies material remaining scope. All scenarios and their limitations are listed in [traceability](TRACEABILITY.md).

| ID | Status | Evidence and scope |
| --- | --- | --- |
| T01 | Verified | Two installs on the separate project, web and worker, migration upgrade, readiness, Vite, client error boundary and bin/ci script. The combined CI wrapper has not run on a hosted runner. |
| T02 | Active | Sessions, six roles, RLS, expiry, deny, scoped grants, invitations, recovery and cross-tenant tests. Local mail preview only. Clients poll for permission changes. |
| T03 | Active | Catalog revisions, impact count and safe additions. Dynamic storage, dependent mappings and retirement workflows remain open. |
| T04 | Active | CSV preview, source retention, atomic publication, duplicate detection and queued retry. Retry restarts the entire staged batch. Row checkpoints and a complete reject ledger remain open. |
| T05 | Active | Profile, locator, conflicts, independent Finance evidence and effective versus recorded stock history. General assertion selection and relationships remain open. |
| T06 | Active | Live filters, workspace links, frozen membership, SQL paging and sorting. The main browser still limits the authorized dataset to 1,000. |
| T07 | Active | Scoped warehouse and shipment expansion, saved positions, month histogram and edge table. General graph patterns, undo and full timeline brushing remain open. |
| T08 | Active | MapLibre, PostGIS viewport, grid, opacity, location notes, no-WebGL list. No general feature editing or tile service. |
| T09 | Active | Two-session publication, report rows, chart, source revisions and PDF. Dossiers use separate reviewer approval. Direct inventory snapshots still allow analyst publication. PDF fonts have limited character coverage. |
| T10 | Verified | Synthetic numeric alias rule, approve, reject, assign, split, retained edits and competing review commands. |
| T11 | Active | XLSX, JSON, GeoJSON, source bytes, per-batch mapping and steward stock replacement. Only the first hard rejection is downloadable. No mapping library. |
| T12 | Active | Signed cursors, spatial and temporal buckets, distinct shipments, medians and graph layouts. General query plans and chart drill-down remain open. |
| T13 | Active | Watch deltas, personal inbox, status and checkpoint reconciliation. Intermediate transitions can coalesce. Cross-user assignment and ordered event replay remain open. |
| T14 | Active | Channels, attached snapshots, anchored comments, restore and private copies. Text editing uses whole revisions. Rich blocks, arbitrary file attachments and automatic collaborative merging remain open. |
| T15 | Active | Versioned scenes, frozen schematic, user-controlled following, local pan and print view. Full accessible deck export and richer authoring remain open. |
| T16 | Active | Options, validation, decision history, stale checks, archive, reopen and separate follow-up. Assessment is limited to seven-day USD examples. |
| T17 | Verified | Local read-only training source, field registry, provenance and timeout warning. No live connector. |
| T18 | Verified | Generated ten-second source, bounded whole-second clips, role and expiry checks, download and range denial. No external recordings. |
| T19 | Active | Access, audit, worker status, retention preview and holds. No destructive purge, complete dependency inventory or instantaneous client eviction. |
| T20 | Active | Stopped-worker retry, reconciliation and encrypted disposable restore. A full event rebuild, crash injection between commit and acknowledgement and operational backup rotation remain open. |
| T21 | Active | Measured Rails and SQL profile above. Profile p95 missed its target. Update latency remains unmeasured. |
| T22 | Verified | Deterministic citations and injected local selector with stale and invented reference rejection. No live model. |
| T23 | Verified | Encrypted synthetic manifest with owner, device, expiry and conflict tests. Reconnect is review-only. |
| T24 | Active | Local install, browser exercise, runbook and traceability. Open tickets, manual review and wider browser coverage prevent local release sign-off. |

## Next work

Reproduce profile timings with an isolated CPU budget and mixed entities. Instrument history, evidence parsing and serialization separately. Then close the remaining local ingestion and catalog gaps, starting with per-row validation results and reusable mapping revisions. Keep the small demo answers stable. No external credentials are required for this work.
