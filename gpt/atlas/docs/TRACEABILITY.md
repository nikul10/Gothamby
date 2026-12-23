# Evidence and verification

This matrix tracks the original requirements by research section and numbered scenario. A test listed here exercises only the behavior stated in its row. See BUILD_STATUS.md for the remaining work.

| Research sections | Tickets | Evidence in this increment |
| --- | --- | --- |
| 1, 2, 17 | T05–T09, T12–T18 | Browser navigation and screenshots in docs/screens. Independent UI. No interface parity claim. |
| 3, 4 | T01–T05 | Rails migrations, role boundary, date-aware stock counts and source locators in test/warehouse_test.rb |
| 5 | T04, T11, T17 | CSV preview, mapping, warnings and replay in test/api_test.rb and e2e/inventory.spec.ts |
| 6 | T10 | Grouping and reversal pending |
| 7–9 | T05–T09, T12 | API and permission tests, filter totals in app/frontend/api.test.ts, linked records and two views in e2e/inventory.spec.ts |
| 10 | T09, T13–T15, T18, T22 | HTML and PDF inventory publication only |
| 11 | T02, T19 | test/api_test.rb and test/warehouse_test.rb check restricted records, tenant boundaries, denied operations, logout and CSRF |
| 12 | T01, T20, T21, T23 | Local Compose, Solid Queue probe and repeat setup. No scale or recovery certification. |
| 13, 19 | T01–T24 | Acceptance status below |
| 14–16, 18 | T01–T24 | Delivery order and research limitations tracked in BUILD_STATUS.md and DECISIONS.md |

| Scenario | Evidence | Remaining checks |
| --- | --- | --- |
| 01 | API replay with different command keys, same batch, unchanged counts and watermark. Invalid date in CSV evidence. | Future notification delivery |
| 02 | Browser checked 20 warehouses and 18 mapped. Rails counted two without coordinates. | Explorer, explicit round-trip ID assertions |
| 03 | Analyst versus reader edge counts, invoice access and graph expansion | Aggregate traversal distinctness |
| 04 | Pending T10 | Review, combined edits and split |
| 05 | Controlled January 5, 6 and 9 stock correction in test/warehouse_test.rb | Generalized fact histories |
| 06 | Reader access to frozen inventory, hidden invoice ID checks and no PDF action | Restricted embedded documents, link and cache revocation |
| 07 | e2e/inventory.spec.ts proves 21 live versus 20 frozen, then reviews the original after a correction | Generalized snapshot dependencies |
| 08, 09 | Pending T13 and T19 | Revocation during delivery and out-of-order worker replay |
| 10 | Pending T20 | Restore drill |
| 11, 13–15 | Pending T16 | Cases and assessments |
| 12 | Pending T17 | Connector outage |
| 16 | Pending T12 | Out-of-order selection synchronization |
| 17–20 | Pending T14–T15 | Private draft conflicts, presenter state, anchored comments and pinned map revisions |
