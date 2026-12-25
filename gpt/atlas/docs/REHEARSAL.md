# Local release rehearsal · 25 December 2026

The rehearsal uses fictional records on Linux in Cloud. Run [the operator steps](RUNBOOK.md) from `gpt/atlas` and follow the [warehouse walkthrough](WALKTHROUGH.md). The [scenario matrix](TRACEABILITY.md) maps the twenty research scenarios to tests and outstanding work.

## Reproduction

1. Start from a separate checkout, with no .env, application storage or database volume. Use Docker Compose v2, Node 24, OpenSSL, FFmpeg with libx264 and Chromium. This run reused cached Ruby and npm packages. It used port 3299 to leave the development app available on port 3000.
2. Run `E2E_PORT=3299 bin/ci`. It creates an isolated Compose project and runs setup and demo seeding twice. It checks schema reconstruction, runs the combined tests and browser journeys, then restores a private backup to another disposable database. The script stops its services on exit.
3. For interactive checks run `bin/setup`, `bin/demo` and `bin/dev` in the development checkout. In another shell run `node test/routes.mjs` and `node test/dialogs.mjs`. Keep the development credentials in tmp/demo-development.json private.

## Results

The isolated `bin/ci` process exited 0. The application and tests in that checkout match commit `e5dde2b` except for the standalone dialog scan, which ran separately against development. The final [restore](verification/restore.json) completed in four seconds with zero lost fixture rows and successful stock and group reconstruction.

| Check | Result |
| --- | --- |
| Rails | 54 tests, 1,617 assertions, 0 failures, 0 errors, 0 skips |
| Vitest | 3 passed |
| Chromium 156 | 9 journeys passed in 1.0 minute |
| Brakeman and dependency scans | 0 warnings and no known vulnerabilities reported at scan time |
| ESLint, TypeScript, RuboCop, Zeitwerk and Vite | Passed, with a Vite size warning for the MapLibre chunk |

## Keyboard walkthrough

I inspected the following interactions in Chromium using Playwright keyboard input and screenshots at 1440 and 360 pixels wide.

| Action | Observed result |
| --- | --- |
| Tab to the skip link and press Enter | Focus moves to the workspace. |
| Navigate to Graph as a reader and expand S01 | Two permitted invoices appear. Opening the shipment and pressing Escape returns focus to the invoking control. |
| Press Ctrl+K, search for W01 and open the record | The search field receives focus. Escape dismisses the record drawer and returns focus to the workspace. |
| Open the narrow menu, use Shift+Tab and press Escape | Focus wraps between the close and sign-out controls. Escape restores focus to Menu. |
| Reopen the menu and choose Inventory by keyboard | The inventory opens, and the record finder remains available. |

Automated [route checks](verification/routes.json) covered 16 initial desktop views and narrow page width. [Additional checks](verification/dialogs.json) covered the mobile menu, record finder, record drawer, CSV preview, publication review and two light-theme views. Both final scans returned zero violations for the selected axe rules. An earlier scan found an unreachable scroll area in the CSV preview. The CSV preview and graph table now accept keyboard focus.

## Access and API checks

- Six role sessions tested 23 read paths per role, including exports, record details and administration. The tests also checked denied writes. A source that became restricted could previously leave its title or discussion visible. The regression test now changes access while a session is open and checks the queue, comments, history, links, citations, exports and query results.
- The [OpenAPI document](openapi.yaml) covers 63 operations. The Rails test checks routes and methods. The first browser journey checks 21 authenticated JSON exchanges against the contract. Coverage allows additional fields and does not exhaust every possible response.
- The schema drill verified application grants, isolation and HTTP 503 with a missing migration version, followed by HTTP 200 after restoring the version. The generated SQL matched the checked-in file.

## Remaining release work

Playwright downloads for Firefox and WebKit returned HTTP 403 on this Cloud host. Run each engine in a separate test Sandbox once the binaries are available. A physical Mac, assistive technology and a complete manual accessibility audit remain untested. Exercise stale downloads and disconnected tabs during revocation, and measure watch delivery through the queue and browser before shared use. The pilot uses local data, simulated integrations and polling. No operational recovery guarantee or production approval is implied.
