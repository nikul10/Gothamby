# ATLAS · Edition 3 build record

## Current milestone

The [command center](screens/command-center.png) and first warehouse journey run in Cloud with synthetic records. See the [phone layout](screens/mobile-command.png), [graph](screens/graph.png) and [reader view](screens/reader.png). All 24 tickets have evidence for their named local pilot checks, including the [T24 Chromium rehearsal](REHEARSAL.md). Full acceptance remains open for the gaps below. No public release, live services or production approval.

The working directory is `/workspace/Gothamby/gpt/atlas` on local branch `work`, pushed to `nikul10/Gothamby` on `main`. Cloud testing used x86-64 Linux, Docker Compose 2.40.3, Ruby 3.4.13, Rails 8.1.4.1, Node 24.22.3, PostgreSQL 17.5 and PostGIS 3.5. The original handoff stays outside version control.

From `gpt/atlas`, run `bin/setup`, `bin/demo`, then `bin/dev`. Use the printed URL, normally http://127.0.0.1:3000 on the Docker host. Sign in as `analyst@example.invalid` using the analyst entry in the private file `tmp/demo-development.json`. The web and Solid Queue worker share the local database. Stop bin/dev with Ctrl+C and stop remaining services with `docker compose stop`. See the [runbook](RUNBOOK.md), [walkthrough](WALKTHROUGH.md), [decisions](DECISIONS.md) and [scenario matrix](TRACEABILITY.md).

## Phase 11 shelter water stress lab · 2026-12-29

The [hourly forecast](RELIEF.md) now groups shortage intervals and calculates the minimum feasible starting reserve. In **Defence → Relief exercise → [Stress lab](STRESS_LAB.md)**, compare original supply with backup power and extra stock for up to 25 outage and delivery combinations. Each saved comparison preserves the affected hours for both outcomes. See the [desktop](screens/stress.png) and [phone](screens/stress-mobile.png) examples.

Cloud verification covered 112 API operations, 130 Rails tests with 2,577 assertions, 55 frontend tests, type checking, frontend lint, Ruby lint on the changed files and Brakeman. The focused Chromium test covered timing selection, keyboard navigation, saving, reopening as a reader and switching to Police. Both forecast and stress views passed automated accessibility and width checks at 360, 768, 1,024 and 1,440 pixels. The [restore drill](verification/restore.json) recovered 89 agency records including five shelter exercises, two with stress grids, with zero lost fixture rows.

## Phase 10 shelter water continuity · 2026-12-29

In [Defence → Relief exercise](RELIEF.md), compare normal supply with a power outage and delayed delivery. Inspect shortages, trace water equipment revisions and save a reviewed comparison. The [desktop](screens/relief.png) and [phone](screens/relief-mobile.png) examples show the same fictional shelter in Kolkata time.

Cloud verification covered 112 API operations, 128 Rails tests with 2,455 assertions, 51 frontend tests, type checking, frontend lint and Brakeman. The focused Chromium test checked draft retention, keyboard navigation, time-zone display, analyst saves, reader access and switching to Police. Automated accessibility and horizontal overflow checks passed at widths of 360, 768, 1,024 and 1,440 pixels. The [restore drill](verification/restore.json) checked 86 agency records including two saved exercises with zero lost fixture rows.

## Phase 9 competing hypotheses · 2026-12-28

[Record review → Hypotheses](HYPOTHESES.md) adds an evidence matrix with citations, grouped conflict counts, sensitivity checks and permanent assessments in Police, CID and Defence. The [desktop](screens/hypotheses.png) and [phone](screens/hypotheses-mobile.png) examples use a fictional CID file.

Cloud verification covered 108 API contracts, 123 Rails tests with 2,404 assertions, 48 frontend tests, type checking, frontend lint and Brakeman. The focused Chromium scenario checked draft retention, saving, source inspection and reader access. The [layout audit](verification/record-review.json) found no automated accessibility violations or horizontal overflow in 36 views. The [restore drill](verification/restore.json) verified 84 agency artifacts including a saved assessment. The Phase 8 ordering check now uses a current save so later browser fixtures can coexist with the historical cutoff test.

## Phase 7 blockers and Phase 8 after-action review · 2026-12-26

Owners can pause and resume work with reasons in the [action tracker](ACTIONS.md). The deadline survives both transitions. Analysts and publishers can compare rolling periods, trace previous queue states and open the latest action from [After-action review](AFTER_ACTION.md). Publishers can save a signed-off summary and note.

The Cloud checks covered 106 API operations, 120 Rails tests with 2,375 assertions and 44 frontend tests. Type checking, lint, Brakeman and both dependency scans passed. The [Chromium layout audit](verification/briefings.json) recorded no automated accessibility violations or horizontal overflow across 36 layouts in Police, CID and Defence at 360, 768, 1,024 and 1,440 pixels. Manual assistive technology review remains open.

Twelve of 13 Chromium scenarios passed on the full run. The remaining scenario exposed a keyboard access issue when the action history overflowed. After adding focus support, the focused rerun passed through blocker resolution, correction, independent verification, saving and reopening the action in the [report](screens/after-action.png). The [isolated restore](verification/restore.json) checked 83 agency records including 21 action revisions and one saved review with no lost fixture rows.

A [30-day review](verification/review-load.json) over 5,001 synthetic assignments took a median 399.1 ms for server processing and serialization across five reads. The sample excludes transport, rendering and concurrent writers.

## Briefing history and Phase 7 action tracker · 2026-12-26

[Briefing studio](BRIEFINGS.md) now searches visible revisions and compares the fields at each slide position. Search leaves notes and comments out of both matches and totals. The [action tracker](ACTIONS.md) links each assignment to a published slide, keeps the initial instructions and requires a publisher other than the owner to verify a submission.

The Cloud build checked 103 API operations, 114 Rails tests with 2,319 assertions and 41 Vitest tests. Type checking, lint, Brakeman and both dependency scans passed. The [browser audit](verification/briefings.json) found no automated accessibility violations or horizontal overflow across 24 editor and tracker layouts, spanning three workspaces and four widths. Manual assistive technology review remains open.

All 13 Chromium journeys passed together in 1.9 minutes. The three-account journey included revision comparison, library search, assigning from a published slide, acceptance, submission, return for correction, resubmission and independent verification. The populated review screen passed automated accessibility and overflow checks at 360 and 1440 pixels.

The [load sample](verification/action-load.json) measured a 79.6 ms median across five sequential server calls with 5,001 synthetic actions, including filtered counts, one page, a detail history and JSON serialization. This excludes network transport and browser rendering. The [isolated recovery drill](verification/restore.json) checked 50 agency records including 6 action revisions and reported zero lost fixture rows.

## Phase 5 sensitivity checks and Phase 6 briefing studio · 2026-12-26

The [readiness planner](READINESS.md) calculates the smallest team that clears the current shift and tests a 25% increase in per-item times. The [load sample](verification/readiness-stress.json) measured a 945.6 ms median across five sequential server comparisons of 5,010 synthetic tasks.

The [briefing studio](BRIEFINGS.md) creates editable [slides from saved decisions](screens/briefing-template.png). Feedback belongs to one slide on one revision. Publishing, presenter controls and exports have separate server checks. [Studio reads](verification/briefing-load.json) took a median 27.1 ms for a library page, a full 12-slide revision, its history, 50 comments and the shared position. These samples exclude network and rendering time.

The Cloud build checked 98 API operations. The final Rails run passed 107 tests with 2,259 assertions. All 39 Vitest tests, lint and type checks passed. Brakeman and the Ruby and npm dependency checks reported no findings. Chromium passed all 13 journeys across two runs. Twelve passed together. The three-account workflow passed separately after configuring the accessibility scanner with an explicit browser context. It covered both starting from a saved decision and authoring slides manually, publishing, note visibility, following and independent navigation.

Automated audits of [planner](verification/readiness.json) and [studio](verification/briefings.json) covered all three workspaces at 360, 768, 1024 and 1440 pixels with no horizontal overflow or automated accessibility findings. The audience dialog passed at 360 and 1440 pixels. Manual assistive technology testing remains open. The [isolated restore](verification/restore.json) verified 33 agency records, including briefing audit events, linked decisions, feedback and shared positions. Zero fixture rows were lost.

## Phase 4 deadlines and Phase 5 readiness · 2026-12-26

[Handovers](HANDOVERS.md) now support literal search, optional acknowledgement windows and filters for overdue briefs or those due within an hour. The [readiness planner](READINESS.md) estimates administrative review capacity for Police, CID and Defence. Saved decisions preserve the rationale and original estimates when the user [recalculates](screens/readiness-replay.png). The roster and outages are simulated.

Cloud checks passed for 90 API operations, 101 Rails tests with 2,194 assertions, 37 Vitest tests, lint and type checking. Brakeman, bundle-audit and npm audit reported no findings. All 12 Chromium journeys passed together in 1.7 minutes. The two-account journey passed again after adding explicit checks for saved versus edited inputs. The [planner audit](verification/readiness.json) covered three workspaces at four widths from 360 to 1440 px with no overflow or automated accessibility findings. Manual assistive technology testing remains open.

The [load exercise](verification/readiness-load.json) measured a median of 835.5 ms over five sequential comparisons of 5,008 synthetic tasks. This is a server measurement on one Cloud instance. The [isolated recovery drill](verification/restore.json) reconciled 17 plan and handover revisions with their authors and audit events, checked exact handover source revisions and reported zero lost fixture rows.

## Shift handovers and alert routing · 2026-12-26

[Team alerts](ALERTS.md) now support assignment and escalation. Only a publisher can clear an escalation. [Shift handovers](HANDOVERS.md) bundle up to 12 current alert snapshots with shared notes for a named colleague in the same workspace. Submissions, responses and corrections preserve prior versions. The server checks source revisions, deadline rules and review changes before acknowledging receipt.

The Cloud build passed 87 API operation checks, 96 Rails tests with 2,139 assertions, 35 Vitest tests, lint and type checking. Brakeman and both dependency audits reported no findings. The handover page loads on demand and its own JavaScript and CSS total about 5.3 kB gzip. The existing MapLibre bundle continues to trigger a Vite size warning.

Automated Chromium checks covered 76 screen and width combinations across [handovers](verification/handovers.json), [alerts](verification/alerts.json), [record review](verification/record-review.json) and [Copilot](verification/copilot.json). They detected no page overflow or violations of the selected accessibility rules. The handover exercise also checked that editing a brief clears confirmation and a CID reader cannot begin a new brief. Manual accessibility and production load testing remain open.

All 12 Chromium journeys passed across two runs. Eleven passed together. The two-account exercise passed separately after configuring the accessibility checker to use an independent browser context. It verified assignment, escalation clearance, [side-by-side change detection](screens/handover-changes.png), return, correction, acknowledgement and reopening the original source. The composer now uses the latest observed workspace version from the register, returned brief and alert feed. This fixes a conflict when correcting a brief before the next register poll.

## Team alerts and revision comparison · 2026-12-25

The [Phase 3 inbox](ALERTS.md) evaluates agency conditions and follow-up deadlines on current training records. Shared decisions are bound to a source revision and rule set. The [Phase 2 additions](RECORD_REVIEW.md) cover two-revision comparisons, latest report baselines, graph filters and full timeline search.

Cloud verification passed 83 API contract checks, 91 Rails tests, 32 Vitest tests, type checking, lint and the Vite build. Brakeman, Ruby advisory checks and npm audit reported no findings. The inbox loads on demand. Its JavaScript and CSS total about 3.6 kB gzip excluding shared code. The existing MapLibre bundle triggers a Vite size warning.

The [alerts](verification/alerts.json), [record review](verification/record-review.json) and [Copilot](verification/copilot.json) audits covered 64 screen and width combinations in Chromium. No horizontal page overflow or violations of the selected automated accessibility rules were detected. Copilot also read all five local file fixtures. A CID reader could inspect the underlying source with all decision controls hidden. A service test verified the first and last pages for 550 matching incidents, including an urgent incident outside the register display. Manual accessibility and production load testing remain open.

All 11 Chromium journeys passed in 1.5 minutes. The agency journey claimed a new alert, checked the mandatory review note, marked it reviewed and opened the original intake through alert history. It then completed the handover, Copilot, report and workspace isolation checks.

## Record review and Copilot improvements · 2026-12-25

[Record review](RECORD_REVIEW.md) connects agency records to their source revisions, linked documents, timelines and reviewed report snapshots. [Copilot](COPILOT.md) gained a 24-hour deadline report, quoted phrases, all or any term matching, UTC date filters and highlighted search matches.

Cloud verification covered 79 API operations, 85 Rails tests with 2,036 assertions and 30 Vitest tests. Brakeman and the Ruby and npm dependency checks reported no findings. The review page loads on demand. Its own JavaScript and CSS total about 5.8 kB gzip, excluding shared code. The existing MapLibre bundle still exceeds the Vite chunk warning threshold.

The [record review audit](verification/record-review.json) exercised all three graphs, a CID timeline and a Defence report at 360, 768, 1024 and 1440 pixels. The [Copilot audit](verification/copilot.json) covered 28 more screen and width combinations and five document fixtures. No horizontal page overflow or violations of the selected automated accessibility rules were detected. These checks leave manual accessibility testing open.

All 11 Chromium journeys passed in 1.6 minutes. The agency test followed a Police Copilot citation into the graph, filtered the timeline to three follow-up actions, saved a reviewed report and opened its original document from the report citations. The same search in CID returned no results.

## AI Copilot, search and document intelligence · 2026-12-25

The [Phase 1 guide](COPILOT.md) explains the local question model, read-only report types, quoted document passages, search scopes and review before sharing. There is no external language model connection. Browser workers and English OCR data load from the ATLAS host on demand. The original file is never part of a save request.

The Cloud build passed `bin/check` with 75 API operations, 80 Rails tests, 1,982 assertions and 28 Vitest tests. Brakeman and both dependency audits reported no findings. The Copilot page added about 7.4 kB gzip of JavaScript and 1.5 kB gzip of CSS, excluding shared code and the separately loaded extraction workers. OCR may require over 6 MB of data on first use. Vite still warns about the MapLibre bundle.

The [Chromium audit](verification/copilot.json) checked seven views at 360, 768, 1024 and 1440 pixels. No document overflow or violations of the selected automated accessibility rules were detected. The test extracted a known reference from plain text, an embedded-text PDF, a scanned PDF, a PNG and a JPEG. It observed no off-origin requests and no non-GET requests during local file reading. This exercise uses clean English fixtures. It does not measure OCR accuracy on field documents or substitute for manual accessibility testing.

All 11 Chromium journeys passed in 1.2 minutes. The agency journey saved a reviewed Police transcript, followed its pinned record, retrieved an exact sentence with a citation and confirmed that a CID search could not find that transcript. A separate CID reader session verified that local preview, reports and citations remained available while editing and sharing controls were absent.

## Agency analysis · 2026-12-25

The [analysis guide](AGENCY_ANALYSIS.md) covers Police first desk waits, the CID seal ledger and the Defence multi-bay planner. The [browser audit](verification/agency-analysis.json) checked 26 screen and width combinations, including the three new pages at 360, 768, 1024 and 1440 pixels. No page overflow or violations of the selected automated accessibility rules were detected. Manual accessibility testing remains important.

The [benchmark](verification/agency-performance.json) used 500 synthetic reports, 25,000 exhibits and 500 repair jobs. Across 31 warm runs, median calculation times were 0.66 ms for desk statistics, 24.46 ms to index exhibits, 2.30 ms to search that index and 0.35 ms to plan all three repair scenarios. These are Node 24 measurements excluding SQL, network and screen rendering. The three lazy-loaded pages each added less than 3 kB gzip for the page-specific JavaScript. Shared modules and styles are extra. The existing MapLibre chunk still triggers Vite’s size warning.

The Cloud build passed `bin/check` with 72 API operations, 74 Rails tests, 1,898 assertions and 25 Vitest tests. Brakeman and both dependency scans reported no findings. After caching the custody search terms, we reran frontend lint, TypeScript, tests, build and browser checks. All 11 Chromium journeys passed in 1.3 minutes, including the new analysis views in each agency.

## Shift brief · 2026-12-25

The [handover guide](SHIFT_BRIEF.md) covers the three priority queues, activity windows, follow-up lifecycle and calendar export. Agency training exports start disabled. The [screen audit](verification/shift-brief.json) checked the picker, three registers and three briefs at 360 and 1440 pixels in Chromium. All 14 views fit the viewport and the selected automated accessibility rules found no violations. This covers a subset of accessibility requirements.

The [queue benchmark](verification/shift-performance.json) used 500 synthetic CID files, 50 exhibits per file and 100 eligible owners. Across 101 warm runs in Cloud, median calculation time was 0.98 ms and the 95th percentile was 3.29 ms. Those timings exclude the network, server, database and rendering. The Shift brief JavaScript loaded separately at about 3.4 kB gzip. Vite still warns about the large MapLibre bundle.

The build passed `bin/check` with 71 Rails tests, 1,874 assertions, 19 Vitest tests and 70 API operations. Brakeman and both dependency scans reported no findings. The development screen checks also tested interval selection and clearing. The calendar interoperability check used Mozilla ical.js on a synthetic event. All 11 Chromium journeys passed in 1.4 minutes with `bin/e2e`, including assignment, acceptance, completion and incident resolution from the brief.

## Field review · 2026-12-25

The [field guide](FIELD_REVIEW.md) documents a new lazy-loaded review page for all three agencies, data formats, device boundaries and the research sources. [Desktop](screens/field-review.png) and [phone](screens/field-review-mobile.png) show the synthetic flight after scanning. No external provider or credential is required. Real hardware and real-world detector accuracy remain unverified.

The [browser check](verification/field-review.json) saw no automated accessibility findings at widths 360, 768, 1024 and 1440 with the selected axe rules. The 60-sample demo scan took 1,886 ms in this run and flagged both cuts, the dark interval and recovery. The map and review module are loaded on demand. The [Node 24 benchmark](verification/field-performance.json) used 20,000 flight samples and 600 polygons. Median parse and summary time was 62.88 ms across nine rounds. A batch of 100,000 interpolated lookups took a median 25.85 ms. Those timings exclude browser drawing, storage and network I/O.

The full `bin/check` passed with 67 Rails tests, 1,831 assertions, 15 Vitest tests and 68 API operations. The scanner and dependency checks reported no findings. The existing MapLibre bundle size warning remains. The new field bundle is loaded separately and measured 15.11 kB compressed in the Cloud build.

An intermediate Chromium run exposed a race between the Logistics briefing poll and a workspace switch. Both returned session cookies, allowing a late poll to restore the previous selection. Data requests and session polling now skip cookie writes. A regression test checks the response headers and subsequent workspace access. A repeated switch exercise verified the foreground selection survives late responses.

The final `bin/e2e` for `b899358` passed all 11 Chromium journeys in 1.3 minutes. It saved a demo observation and a local file reference, reopened each one, warned on a different file, resumed the matching video at its saved time and completed the incident handover. The separate desktop and phone agency audit also passed. No live devices were connected.

## Agency interfaces · 2026-12-25

The [start screen](screens/interfaces.png) and [phone layout](screens/interfaces-mobile.png) take signed-out users to Police, CID, Defence or Logistics. Each of the three agency workspaces has its own tenant and register. The [agency exercises](WORKSPACES.md) cover incident handover, two-person custody transfer and relief equipment maintenance. Existing sessions stay in their authorized workspace. The original inventory pilot opens via Logistics.

The [Chromium screen audit](verification/agencies.json) checked the picker and three interfaces at 360 and 1440 pixels. No horizontal overflow or automated WCAG A/AA findings were reported for the selected axe rules. The existing 17-route and seven-state checks passed. Six agency tests cover state transitions, receipt authorization, tenant boundaries, stale writes, retries and access revocation.

The final `bin/check` passed with 65 Rails tests, 1,807 assertions, eight Vitest tests and 68 API operations. Brakeman and dependency scans reported no findings. The existing MapLibre bundle size warning remains. All 11 Chromium journeys passed in 1.2 minutes, including a new Police report, assignment, handover, resolution, record history and switches through CID, Defence and Logistics. Browser coverage is limited to Chromium.

## Inventory intelligence · 2026-12-25

Use **Analyze stock** on the command center or **Intelligence** in the workspace. The [scenario walkthrough](WALKTHROUGH.md#compare-inventory-scenarios) covers ranking, regional totals, missing fields and transfer planning. [Desktop](screens/intelligence.png) and [mobile](screens/intelligence-mobile.png) show the same synthetic scope. The planning target starts at 80 cartons per warehouse. No demand model, dispatch, routing or procurement automation is enabled.

The post-rehearsal `bin/check` run exited 0 with 59 Rails tests, 1,761 assertions, no failures, errors or skips, six Vitest tests and 64 API operations. Brakeman and dependency scans reported no findings. The build still flags the size of the MapLibre chunk. The [17-route scan](verification/intelligence-routes.json) and [seven additional states](verification/dialogs.json) passed. The new warehouse test verifies that more than 5,000 sites trigger a request to narrow the analysis and a 120-site regional selection keeps full totals past the 50-row detail limit.

All ten Chromium journeys in `bin/e2e` passed in 1.2 minutes (exit 0) for commit `628aeea`. The first run hit the sign-in limit during the administrator test. The new journey now reuses the Showcase reader session in memory in a fresh browser context. The application sign-in limit is unchanged. The Chromium checks include source navigation, keyboard use, the light theme and narrow screens. Firefox and WebKit remain untested.

## Earlier release rehearsal · 2026-12-25

The isolated `bin/ci` run exited 0 after two setup and demo passes, schema reconstruction, the combined check, Chromium journeys and an encrypted restore. The `bin/check` step passed 54 Rails tests with 1,617 assertions, three Vitest tests, 63 API contract checks, ESLint, TypeScript, Vite, Zeitwerk and RuboCop. Rails reported no failures, errors or skips. Brakeman reported zero warnings. Neither dependency audit reported known vulnerabilities at scan time. The build warns about the size of the MapLibre chunk.

All nine Chromium journeys in `bin/e2e` passed in 1.0 minute (exit 0) using the separate test Sandbox. These include report submission and independent publication, role-filtered [relationship searches](screens/relationships.png), a steward saving a typed property, an analyst editing a dossier block, discussion previews, private speaker notes and reader follow mode. The Cloud walkthrough checked W01 in Showcase in two sessions and inspected the analyst view at 1440 and 360 pixels. Browser journey 9 withdraws Sandbox access with the inventory open, checks the sign-in screen and restores the grant. A restricted reader saw no I03 result.

- A fresh installation used an isolated project, empty databases, the cached Ruby gems and two passes through `bin/setup` and `bin/demo`. The app returned HTTP 200 from /ready with three workspaces, 18 memberships and 21 warehouses across both tenants. A rehearsal exposed a race with the temporary PostgreSQL initialization socket. The successful repeat used the final TCP listener for readiness. During a subsequent cloud restart, an old PID file blocked Puma. Compose now places the PID in temporary storage. Restarting both web and worker succeeded.
- The [route check](verification/routes.json) uses Chromium with reduced motion. It checks the initial view of all 16 steward routes using axe on desktop and checks document width after resizing to 360 pixels. The [additional state check](verification/dialogs.json) covers seven mobile, dialog and light-theme screens. Both commands exited 0. The browser suite also checks keyboard navigation in inventory and the command center. Width checks include 360, 768, 1280 and 1440 pixels. Playwright discovered the nine tests with each browser configuration. Browser downloads for Firefox and WebKit returned HTTP 403. Neither engine, a physical Mac nor a full manual accessibility review has been verified.
- `bin/restore-drill` exited 0 in four seconds with zero lost fixture rows. It compared database and private media contents, reconstructed stock from immutable counts and grouping from resolution histories in the disposable restore and verified access after revocation. [Result](verification/restore.json). No operational recovery objective has been certified.

## Performance baseline · 2026-12-24

`bin/benchmark` exited 0 with 100,000 warehouses, 500,000 route links and ten concurrent clients. The [latest run](verification/benchmark.json) includes CPU model, client and Rails peak memory, SQL plans, 200 SQL observations and 110 Rails requests per operation including the first per session. The watch run measures 20 commits with synchronous reconciliation after the request workload. Browser rendering, network transport, queue latency, polling and database peak memory are outside this measurement.

| Operation | p50 | p95 | Handoff p95 target | Outcome |
| --- | ---: | ---: | ---: | --- |
| Profile | 148 ms | 224 ms | 400 ms | Met in this run |
| Filter, aggregates and page | 226 ms | 349 ms | 1,000 ms | Met in this run |
| Bounded graph expansion | 157 ms | 315 ms | 1,500 ms | Met in this run |
| Commit and watch reconciliation | 49 ms | 60 ms | 10,000 ms end to end | Processing only |

The [initial](verification/initial-rails.json), [second](verification/second-rails.json), [baseline](verification/baseline-rails.json) and [before preparation](verification/before-preparation.json) runs retained the slower results. Profile p95 was 413 ms before connection preparation and 274 ms after excluding the first request per session. The current web process prepares bounded connections and schema metadata before serving, costing about 290 ms at startup in this test. Workload contention varied. The five-link fixture does not cover mixed invoice and shipment fan-out.

## Ticket ledger

Verified means the named local behavior has direct evidence. The ledger tracks the pilot checks for each ticket. It does not certify every requirement for shared or production use. All scenarios and their limitations are listed in [traceability](TRACEABILITY.md).

| ID | Status | Evidence and scope |
| --- | --- | --- |
| T01 | Verified | Two installs on the separate project, web and worker, migration upgrade, readiness, Vite, client error boundary and schema reconstruction in bin/schema-drill. The combined CI wrapper has not run on a hosted runner. |
| T02 | Verified | Local sign-in, workspace switching, six roles, expiry, grant version checks, cross-tenant RLS and revocation in test/role_matrix_test.rb, test/api_test.rb, test/warehouse_test.rb and test/governance_test.rb. The local mail preview and ten-second access poll are pilot limits. |
| T03 | Verified | Catalog revisions, migration refusal and safe previews. test/governance_test.rb checks decimal precision, evidence, access and retirement. Browser journey 4 saves an integer property on W01. File import mappings still target the base schema. |
| T04 | Verified | Atomic batch publication, row preflight, duplicates, rollback, stopped-worker retry and reject CSV. See test/import_run_test.rb and browser journeys 1 and 8. Retry restarts the full batch. |
| T05 | Verified | test/warehouse_test.rb, test/analysis_test.rb and test/api_test.rb cover field evidence, Finance restrictions, corrections and historical counts. Comparison is date-granular in UTC. |
| T06 | Verified | Live filters, sharing, frozen reports, column controls and signed warehouse pages beyond the initial sample. Sort-bound cursor test in test/analysis_test.rb. Large cross-page bulk selection remains limited to the current page. |
| T07 | Verified | Scoped expansion, hide and undo, selected links, saved viewport and positions, month filtering, histogram and accessible table. Browser journeys 1, 4 and 5 and test/analysis_test.rb check hidden intermediate records. Time controls operate by month. |
| T08 | Verified | Local schematic, PostGIS viewport, grid, opacity, date filters, annotations and no-WebGL coordinates. See test/analysis_test.rb and browser journeys 1, 3 and 5. No external basemap. |
| T09 | Verified | An analyst freezes rows and a different publisher approves the revision for readers. Browser journey 1 compares live and pinned inventory. test/api_test.rb checks export revocation. test/report_pdf_test.rb checks three pages and long titles. Unsupported glyphs use Unicode codes in the PDF. HTML retains the original text. |
| T10 | Verified | Synthetic numeric alias rule, approve, reject, assign, split, retained edits and competing review commands. |
| T11 | Verified | XLSX, JSON, GeoJSON, retained originals, private mapping revisions, rejection CSV and controlled stock replacement. See test/input_file_test.rb, test/import_run_test.rb and browser journey 1. One values-only worksheet is supported. |
| T12 | Verified | Multi-step queries, signed cursors, date and chart drill-down, medians, distinct shipments, private layouts and saved patterns. Browser journey 4 reruns W01 → S01 → invoices with different access. test/analysis_test.rb covers reverse paths. Each hop has a visible 500-record cap. |
| T13 | Verified | Ordered threshold replay, recipient access checks, duplicate suppression and epoch revocation in test/studio_test.rb. Assignment stays inside the local workspace. |
| T14 | Verified | Workspace channels, attachments with access checks, comments, reattachment, private drafts, three-way comparison, restore and independent block autosave. test/studio_test.rb and test/api_test.rb check edits and stale previews. Browser journey 4 opens the attached dossier. Attachments are reviewed ATLAS publications. Concurrent edits to the same block require a manual merge. |
| T15 | Verified | Three layouts, frozen schematic, private notes, reader preview, follow and rejoin, print and accessible HTML. Browser journey 4 and test/api_test.rb check note privacy. test/studio_test.rb checks changed and restricted sources. The review anchor identifies the section or scene by name. |
| T16 | Verified | test/studio_test.rb covers revisions, assessments, matching baselines, currencies and time horizons, stale choices, preserved decisions, archive, reopen and follow-up. Browser journey 4 exercises a quote. |
| T17 | Verified | Local read-only training source, field registry, provenance and timeout warning. No live connector. |
| T18 | Verified | Generated ten-second source, bounded whole-second clips, role and expiry checks, download and range denial. No external recordings. |
| T19 | Verified | Scoped access and audit tools, release events, aggregate retention counts and holds. test/governance_test.rb checks source dependencies, downstream attachments, release counts and access denial. test/role_matrix_test.rb verifies six roles and hides queue titles, discussion and history when a source becomes restricted. Browser journeys 1 and 9 exercise the steward review and open-session revocation. Background tabs can throttle the ten-second poll. Review is read-only and private dependencies can be missing. |
| T20 | Verified | bin/restore-drill checks encrypted restore, file and record integrity, role permissions, revoked access, stock and group reconstruction. test/import_run_test.rb injects a write interruption and simulates a lost reply. Browser journey 8 stops and resumes processing. Actual host failure at commit and high availability remain untested. |
| T21 | Verified | Local volume, latency, peak process memory and query plan results above. Queue-to-browser latency still needs measurement. |
| T22 | Verified | [Inventory questions](WALKTHROUGH.md#compare-inventory-scenarios), deterministic citations and injected local selector with stale and invented reference rejection. No live model. |
| T23 | Verified | Encrypted synthetic manifest with owner, device, expiry and conflict tests. Reconnect is review-only. |
| T24 | Verified | [Local rehearsal](REHEARSAL.md) on Chromium, isolated install and repeat setup, SQL reconstruction, six-role access checks, keyboard walkthrough, traceability, operator runbook and private restore. Firefox, WebKit and full accessibility review remain open. |

## Next work

Extend revocation checks to disconnected tabs and in-progress downloads. Complete a manual keyboard and screen-reader pass across the workflows. Re-run the browser suite in Firefox and WebKit when their binaries are available. The current scope uses polling and reviewed publication attachments. It does not provide a live subscription service, destructive retention jobs, backup lifecycle automation or a production deployment. The full stress profile and restore drill should be repeated before any shared use.
