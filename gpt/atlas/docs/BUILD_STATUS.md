# ATLAS build record · Handoff Edition 3

## Current milestone

The first warehouse demonstration runs in Cloud on fictional data. This is an initial implementation of T01–T09. The full local release and production readiness remain open. No shared pilot or live integration is authorized by these checks.

- Repository nikul10/Gothamby, local work branch pushed to main. Source at /workspace/Gothamby/gpt/atlas.
- Cloud environment on 2026-12-23 uses x86-64 Linux, Docker Compose 2.40.3, Ruby 3.4.13, Rails 8.1.4.1, Node 24.22.3, PostgreSQL 17.5 and PostGIS 3.5.
- From gpt/atlas use bin/setup, bin/demo and bin/dev. The default URL is http://127.0.0.1:3000 on the host. Find role passwords in the private local file tmp/demo-development.json. Stop with Ctrl+C then docker compose stop. See [operations](RUNBOOK.md), [walkthrough](WALKTHROUGH.md), [decisions](DECISIONS.md) and [test coverage](TRACEABILITY.md).

## Verification

- Installed gems and npm dependencies, applied Rails migrations to development and test, and ran setup and demo against existing data. PostgreSQL roles were checked. A Solid Queue worker processed a ProbeJob connected to PostGIS. The /ready endpoint returned 200.
- bin/check exited 0. Latest targeted Rails run as atlas_app passed 11 tests with 72 assertions, zero failures, errors or skips. Additional frontend checks passed strict TypeScript, ESLint, 2 Vitest tests and the Vite build. MapLibre loads separately and produces a large chunk warning. RuboCop and Zeitwerk passed. Brakeman reported no warnings. npm audit and bundler-audit reported zero known vulnerabilities at the time of the scan.
- bin/e2e exited 0 with 3 Chromium tests. The journey covered analyst, reader and steward sessions, a remapped CSV, a malformed date warning, a saved live filter, invoice access, graph, 18 map markers, PDF download, adding W21 and a correction. The report retained 20 warehouses and 2,100 cartons. A keyboard and axe check covered inventory with width checks at 360, 768, 1280 and 1440. A separate test verified the 20-row coordinate table without WebGL. See [screenshots](screens/).
- Unrun checks include WebKit, Firefox, a physical Mac, manual accessibility review, load testing and disaster recovery. Prawn's current built-in fonts limit multilingual support. No production security assurance is implied.

## Ticket ledger

| ID | Status | Evidence and next gap |
| --- | --- | --- |
| T01 | Active | Working Compose stack, build, setup and checks. Add fresh-install CI, process supervision tests and deployment-grade isolation. |
| T02 | Active | Sessions, memberships, Pundit, database policies and security tests. Add invitations, recovery, fine-grained grants and immediate revocation tests. |
| T03 | Active | Fixed catalog for three record types. Add editable schema revisions, preview and validation before publishing. |
| T04 | Active | Atomic CSV imports with evidence, warnings and replay. Add staged, resumable jobs and reject reconciliation. |
| T05 | Active | Profiles, source evidence and effective versus recorded stock history. Generalize to multiple conflicting assertions and relationships. |
| T06 | Active | Saved live filters and selected snapshots. Add typed server predicates, stable cursors, shareable collections and aggregation beyond the 1,000-record pilot window. |
| T07 | Active | Expand from a warehouse to a shipment and its visible invoices. Add multiselection, timeline, histogram and persistent layouts. |
| T08 | Active | PostGIS points, local schematic map and fallback table. Add indexed viewport queries, layer controls and annotations. |
| T09 | Active | Frozen HTML inventory, totals by region and PDF. Add a dossier editor, audience review, independent approval and multilingual export. |
| T10 | Pending | Reversible duplicate resolution and concurrent review |
| T11 | Pending | Additional formats and versioned mapping |
| T12 | Pending | Advanced exploration, temporal filters and patterns |
| T13 | Pending | Reliable outbox, watches and Inbox |
| T14 | Pending | Shared documents, comments and chat |
| T15 | Pending | Presentations and presenter controls |
| T16 | Pending | Cases, option comparisons and reviews |
| T17 | Pending | Simulated federation and connector controls |
| T18 | Pending | Media review and export |
| T19 | Pending | Administrative tools, audit viewer, retention and governance |
| T20 | Pending | Projection recovery, encrypted backup and restore drill |
| T21 | Pending | Synthetic benchmark and latency evidence |
| T22 | Pending | Cited answers and optional AI boundaries |
| T23 | Pending | Synthetic offline package verification |
| T24 | Pending | Full local release rehearsal |

## Resume

Run bin/check and bin/e2e from the application root. Prioritize the trust foundation and catalog editor before expanding to T10. Keep the demonstrated workflow green. Use [the scenario matrix](TRACEABILITY.md) to distinguish covered portions from pending checks.
