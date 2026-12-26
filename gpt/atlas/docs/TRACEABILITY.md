# Verification by scenario

The following evidence exercises the synthetic inventory suite. Paths are relative to gpt/atlas. Browser tests share one ordered test Sandbox reset by bin/e2e. Rails service tests isolate fixture writes with rollback where possible. Check the [ticket ledger](BUILD_STATUS.md) for product scope beyond these examples.

| Scenario | Tickets | Evidence and limits |
| --- | --- | --- |
| 01 | T04, T11, T13 | test/api_test.rb and test/warehouse_test.rb verify replay and W08. test/import_run_test.rb checks duplicate jobs and rollback. No notification job is scheduled for unchanged input. |
| 02 | T05–08, T12 | e2e/inventory.spec.ts checks 20 depots and 18 pins. test/analysis_test.rb verifies 2,100 cartons and the unknown date bucket. Exhaustive cross-view ID comparison remains open. |
| 03 | T07, T12 | test/warehouse_test.rb, test/analysis_test.rb and the browser suite cover Finance edges, shipment expansion and one distinct shipment. A saved two-hop pattern returns three invoices for the analyst and two for the steward. A restricted intermediate removes its entire path. |
| 04 | T10 | test/analysis_test.rb verifies 20 → 19 → 20 with W17 corrected to 177 and the note assigned to W07. The browser race submits two different command keys from the same reviewer at the same revision and expects 201 and 409. Different concurrent reviewer identities remain untested. |
| 05 | T05 | test/warehouse_test.rb uses controlled January 2026 effective and recorded dates. test/analysis_test.rb checks the restricted count of 76, sheet value of 80 and baseline of 70. |
| 06 | T02, T09 | test/api_test.rb and e2e/inventory.spec.ts verify the denied I03 lookup, reader graph and snapshot without PDF rights. test/role_matrix_test.rb compares 23 read paths for each of six roles and checks forbidden commands. An inventory review requires a second publisher. A reader cannot fetch a pending snapshot. test/report_pdf_test.rb covers repeated pages and multilingual labels. |
| 07 | T06, T09 | The browser suite opens the same filter link as a reader and compares 21 live records with the 20-record snapshot. |
| 08 | T02, T08, T09, T13, T18 | test/api_test.rb reuses a session after revocation against inventory, studio, annotations and media ranges. PDF checks authorization again after rendering. An integration test changes the export grant in the HTML render callback and checks that the response is denied. The test also checks stale client epochs. The administrator revocation journey denies a test reader with an open inventory, verifies sign-in replaces the inventory and restores the grant. test/role_matrix_test.rb restricts a warehouse mid-session and checks that queries, lookups and export links respect the change. Release events cover authorized PDF, HTML and clip requests. A partial range is one release request. |
| 09 | T04, T13, T20 | test/studio_test.rb replays three committed threshold changes twice and checks the emitted order, distinct revisions and private assignment deduplication. Browser tests stage a job with a stopped worker, retry, start the worker and check the unchanged W21 receipt. test/import_run_test.rb injects an interruption and retries after a lost acknowledgement. No full out-of-order event stream test. |
| 10 | T20 | bin/restore-drill compares checksums and event references, rejects restored sessions, rebuilds each stock total from immutable counts and each group from the latest resolution revisions, verifies RLS and revokes a restored reader. It checks plan and handover authors, audit events and the exact revisions cited by handovers. See docs/verification/restore.json. |
| 11 | T16 | test/studio_test.rb verifies retained rationale after changing the input revision. The agency shift exchange also checks saved assumptions against recalculated estimates in Chromium. |
| 12 | T17 | test/resources_test.rb and Chromium simulate a timeout with a specific warning and retained citations. test/readiness.mjs also disconnects the simulated roster in three workspaces and opens a local source. |
| 13 | T16 | test/studio_test.rb verifies two validations, denies analyst approval, excludes incompatible proposals and requires validation after a revision. |
| 14 | T16 | The same test checks archived status with a review due, later completion and reopening. |
| 15 | T16 | The same test rejects an approval after the source revision changes and preserves the prior rationale. |
| 16 | T07, T08 | app/frontend/api.test.ts delivers the older selection second and a duplicate. The table, map and month controls share the selection gate. A browser network fault injection remains open. |
| 17 | T14 | test/studio_test.rb verifies independent block edits, conflicts on the same block, stale private merge rejection and restore into a new draft. test/api_test.rb covers duplicate commands and rejects a reused key with a different payload. |
| 18 | T15 | A reader follows a published warehouse scene. Pan detaches the viewer. Rejoining restores the presenter view in Chromium. Finance scenes are excluded at creation. Private notes stay out of the reader preview, publisher session and HTML. A newly restricted source prevents approval. test/role_matrix_test.rb checks that restricting a source also hides the pending title, related discussion and history. |
| 19 | T14, T15 | test/studio_test.rb preserves the original comment parent after adding a slide. The author can reattach a comment to a new section, preserving its previous revision and anchor in history. No freeform region geometry editor. |
| 20 | T15 | test/studio_test.rb verifies the pinned record and schematic style after a source change. Unknown styles show an unavailable state. External layer changes have not been exercised. |

## Related checks

- T12, T16 and T22 use test/stock_intelligence_test.rb to check transfer balances, region limits, scope size, evidence limits and preservation of the source counts. test/role_matrix_test.rb checks role and source restrictions. app/frontend/questions.test.ts checks supported and refused questions. The Chromium journey “Intelligence explains gaps” verifies both transfer policies, keyboard focus, region selection, source navigation, a refused question and small screens. See the [scenario walkthrough](WALKTHROUGH.md#compare-inventory-scenarios).

- [T24 rehearsal](REHEARSAL.md) covers the clean install, SQL reconstruction, keyboard walkthrough, checks and remaining limitations.
- test/openapi_test.rb compares methods and paths with the Rails router. test/contracts.mjs checks the [API document](openapi.yaml) and browser journey 1 exercises authenticated examples.

- test/accounts_test.rb tests single-use invitation and recovery, revoking sessions and invalidating the old password.
- test/governance_test.rb verifies catalog addition, incompatible type refusal, denial within one workspace, restricted retention counts and de-duplication of downstream references.
- test/input_file_test.rb covers spreadsheet values and formula refusal, nested JSON, GeoJSON points and preserved original bytes. test/import_run_test.rb checks stock-only replacement with a source row reference.
- test/resources_test.rb checks selector tampering, stale citations, instruction-like source text, manifest expiry, wrong device and reconnection conflicts.
- app/frontend/api.test.ts covers region totals, inclusive thresholds and selection order. Chromium covers keyboard focus, basic automated accessibility, narrow viewports and missing WebGL. See [screens](screens/).
- [Performance evidence](verification/) records measured timings and plans. PostgreSQL execution plans include disposable fixture IDs. Credentials and the uploaded handoff are excluded.
