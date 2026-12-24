# ATLAS · Edition 3 build record

## Current milestone

The [command center](screens/command-center.png) and first warehouse journey run in Cloud with synthetic records. See the [phone layout](screens/mobile-command.png), [graph](screens/graph.png) and [reader view](screens/reader.png). Code and verification work span all 24 tickets. Full local acceptance is still open. No public release, live services or production approval.

The working directory is `/workspace/Gothamby/gpt/atlas` on local branch `work`, pushed to `nikul10/Gothamby` on `main`. Cloud testing used x86-64 Linux, Docker Compose 2.40.3, Ruby 3.4.13, Rails 8.1.4.1, Node 24.22.3, PostgreSQL 17.5 and PostGIS 3.5. The original handoff stays outside version control.

From `gpt/atlas`, run `bin/setup`, `bin/demo`, then `bin/dev`. Use the printed URL, normally http://127.0.0.1:3000 on the Docker host. Sign in as `analyst@example.invalid` using the analyst entry in the private file `tmp/demo-development.json`. The web and Solid Queue worker share the local database. Stop bin/dev with Ctrl+C and stop remaining services with `docker compose stop`. See the [runbook](RUNBOOK.md), [walkthrough](WALKTHROUGH.md), [decisions](DECISIONS.md) and [scenario matrix](TRACEABILITY.md).

## Cloud checks · 2026-12-24

The December 23 combined check passed 39 Rails tests with 291 assertions, three Vitest tests, ESLint, TypeScript, Vite, Zeitwerk and RuboCop. Brakeman reported zero warnings. Neither dependency audit reported known vulnerabilities at scan time. The build warns about the size of the MapLibre chunk.

The December 24 update passed 40 Rails tests with 298 assertions, zero errors, failures or skips. TypeScript, ESLint, RuboCop and the Vite build passed. All nine Chromium journeys in `bin/e2e` passed in 37.2 seconds, including the new historical count comparison. The browser checks exercise a separate test Sandbox.

- A fresh installation used an isolated project, empty databases, the cached Ruby gems and two runs of `bin/demo`. The app returned HTTP 200 from /ready with three workspaces, 18 memberships and 21 warehouses across both tenants. An earlier install also ran setup twice. During a subsequent cloud restart, an old PID file blocked Puma. Compose now places the PID in temporary storage. Restarting both web and worker succeeded.
- Automated accessibility scans cover inventory and the command center. Width checks include 360, 768, 1280 and 1440 pixels. Browser downloads for Firefox and WebKit returned HTTP 403. Neither engine, a physical Mac nor a full manual accessibility review has been verified.
- `bin/restore-drill` exited 0 in six seconds. It compared database and private media contents, reconstructed stock in the disposable restore from immutable counts and verified access after revocation. [Result](verification/restore.json). No operational recovery objective has been certified.
- `bin/benchmark` exited 0 with 100,000 warehouses, 500,000 route links and ten concurrent clients. The [latest run](verification/benchmark.json) includes CPU model, client and Rails peak memory, SQL plans, 200 SQL observations and 110 Rails requests per operation including the first per session. The watch run measures 20 commits with synchronous reconciliation after the request workload. Browser rendering, network transport, queue latency, polling and database peak memory are outside this measurement.

| Operation | p50 | p95 | Handoff p95 target | Outcome |
| --- | ---: | ---: | ---: | --- |
| Profile | 148 ms | 224 ms | 400 ms | Met in this run |
| Filter, aggregates and page | 226 ms | 349 ms | 1,000 ms | Met in this run |
| Bounded graph expansion | 157 ms | 315 ms | 1,500 ms | Met in this run |
| Commit and watch reconciliation | 49 ms | 60 ms | 10,000 ms end to end | Processing only |

The [initial](verification/initial-rails.json), [second](verification/second-rails.json), [baseline](verification/baseline-rails.json) and [before preparation](verification/before-preparation.json) runs retained the slower results. Profile p95 was 413 ms before connection preparation and 274 ms after excluding the first request per session. The current web process prepares bounded connections and schema metadata before serving, costing about 290 ms at startup in this test. Workload contention varied. The five-link fixture does not cover mixed invoice and shipment fan-out.

## Ticket ledger

Verified means the named local behavior has direct evidence. Active identifies material remaining scope. All scenarios and their limitations are listed in [traceability](TRACEABILITY.md).

| ID | Status | Evidence and scope |
| --- | --- | --- |
| T01 | Verified | Two installs on the separate project, web and worker, migration upgrade, readiness, Vite, client error boundary and bin/ci script. The combined CI wrapper has not run on a hosted runner. |
| T02 | Verified | Local sign-in, workspace switching, six roles, expiry, grant version checks, cross-tenant RLS and revocation in test/api_test.rb, test/warehouse_test.rb and test/governance_test.rb. The local mail preview and ten-second access poll are pilot limits. |
| T03 | Active | Catalog revisions, impact count and safe additions. Dynamic storage, dependent mappings and retirement workflows remain open. |
| T04 | Verified | Atomic batch publication, row preflight, duplicates, rollback, stopped-worker retry and reject CSV. See test/import_run_test.rb and browser journeys 1 and 8. Retry restarts the full batch. |
| T05 | Verified | test/warehouse_test.rb, test/analysis_test.rb and test/api_test.rb cover field evidence, Finance restrictions, corrections and historical counts. Comparison is date-granular in UTC. |
| T06 | Verified | Live filters, sharing, frozen reports, column controls and signed warehouse pages beyond the initial sample. Sort-bound cursor test in test/analysis_test.rb. Large cross-page bulk selection remains limited to the current page. |
| T07 | Active | Scoped two-hop expansion, hide and undo, selected links, saved viewport and positions, month histogram and accessible table. General graph patterns and continuous timeline brushing remain open. |
| T08 | Verified | Local schematic, PostGIS viewport, grid, opacity, date filters, annotations and no-WebGL coordinates. See test/analysis_test.rb and browser journeys 1, 3 and 5. No external basemap. |
| T09 | Active | Frozen snapshots, chart, PDF, standalone HTML and reviewed dossiers. test/api_test.rb revokes access during rendering. Direct inventory snapshots allow analyst publication. PDF font coverage remains limited. |
| T10 | Verified | Synthetic numeric alias rule, approve, reject, assign, split, retained edits and competing review commands. |
| T11 | Verified | XLSX, JSON, GeoJSON, retained originals, private mapping revisions, rejection CSV and controlled stock replacement. See test/input_file_test.rb, test/import_run_test.rb and browser journey 1. One values-only worksheet is supported. |
| T12 | Active | Multi-step queries, signed cursors, chart and date drill-down including unknown dates, medians, distinct shipments and private layouts. Reusable graph query patterns remain open. |
| T13 | Verified | Ordered threshold replay, recipient access checks, duplicate suppression and epoch revocation in test/studio_test.rb. Assignment stays inside the local workspace. |
| T14 | Active | Channels, attached snapshots, anchored comments with reattachment, restore, private copies and three-way draft comparison. Editing still uses whole revisions. Per-block synchronization and general attachments remain open. |
| T15 | Active | Versioned scenes, frozen schematic, follow, detach and rejoin, print and accessible HTML. See browser journey 4. Richer layouts, presenter notes and arbitrary slide regions remain open. |
| T16 | Verified | test/studio_test.rb covers revisions, assessments, matching baselines, currencies and time horizons, stale choices, preserved decisions, archive, reopen and follow-up. Browser journey 4 exercises a quote. |
| T17 | Verified | Local read-only training source, field registry, provenance and timeout warning. No live connector. |
| T18 | Verified | Generated ten-second source, bounded whole-second clips, role and expiry checks, download and range denial. No external recordings. |
| T19 | Active | Access policy tools, audit read logging, actor and date filters, worker status, retention preview and holds. Dependency inventory, retention execution and immediate eviction on an idle client remain open. |
| T20 | Active | Stopped worker, duplicate replay, reconstructed stock and encrypted disposable restore. Full projection rebuild beyond stock and crash injection at the acknowledgement boundary remain open. |
| T21 | Verified | Local volume, latency, peak process memory and query plan results above. Queue-to-browser latency still needs measurement. |
| T22 | Verified | Deterministic citations and injected local selector with stale and invented reference rejection. No live model. |
| T23 | Verified | Encrypted synthetic manifest with owner, device, expiry and conflict tests. Reconnect is review-only. |
| T24 | Active | Fresh installation, restart, Chromium walkthrough, traceability and runbook. Pending local scope, manual review and browser coverage prevent release sign-off. |

## Next work

Start with the catalog. New field definitions currently describe the schema but cannot hold a value on the record. Add typed values, evidence and retirement with access checks. Then exercise per-block document conflicts and publication dependencies. Keep external services disabled and preserve the fictional Showcase totals.
