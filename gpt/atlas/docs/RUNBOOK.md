# Local operations

Use the application root, `gpt/atlas`. Install Docker Compose v2, Node 24 and OpenSSL. The PostGIS container may require amd64 emulation on Apple silicon. Cloud testing uses x86-64 Linux. The setup scripts are for Bash.

```sh
bin/setup
bin/demo
bin/doctor
bin/dev
```

In a managed cloud with restricted registry access, set these before setup and checks if needed.

```sh
export ATLAS_DIRECT_INDEX=1
export ATLAS_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt
export npm_config_cache=/workspace/.npm
```

The default URL is http://127.0.0.1:3000 on the host running Docker. Use the port printed by bin/dev if occupied. Only loopback is published. Vite compiles static assets and watches in development. Reload after a frontend edit. Use `docker compose ps`, `docker compose logs --tail=40 web worker`, and `curl -f http://127.0.0.1:3000/ready` to diagnose startup. The app also exposes /up. Stop with Ctrl+C and `docker compose stop`.

Run `bin/demo` after upgrading to create the [agency training workspaces](WORKSPACES.md). It reuses the local demo identities and their existing passwords. Sign out to see the picker. Choose Logistics for the inventory walkthrough. On a freshly seeded demo, `node test/agencies.mjs` checks desk, case and equipment screens on desktop and phone layouts without submitting register changes. Set PORT to the development port if needed.

For the [field review exercise](FIELD_REVIEW.md), leave the development app running on port 3000 and use `node test/field.mjs`. The browser uses synthetic video and serial test data. Run `node test/field-performance.mjs` with Node 24 to measure CSV and GeoJSON import and search without a server. The demo clip is tracked in public assets. Never put agency material in this public directory.

Run `bin/check` for lint, strict TypeScript, Vitest, Vite, Rails, Brakeman and dependency checks. Run `bin/e2e` for isolated Chromium tests. Both commands build test assets in `public/vite-test` so the running development server keeps its own files in `public/vite`. Use `RAILS_ENV=test npm run build` to refresh only the test bundle. Use local Chromium at /usr/bin/chromium or install it with `node_modules/.bin/playwright install chromium`. Test port defaults to 3199. Set E2E_PORT to override. Run serially with other browser tests. Never use a real data workspace.

Keep .env, tmp/demo-*.json and the database volume together and private. Re-running bin/setup migrates both local databases. Re-running bin/demo preserves existing credentials. Do not delete the volume to fix a login problem. For a stopped worker, restart it with `docker compose up -d worker`. For failed migrations, preserve the volume and inspect the failure before retrying. Migrations are authoritative. bin/dump-schema writes the schema, grants and migration versions to db/structure.sql. It excludes application data. No restore procedure has been certified for operational data.

## Rehearse in an isolated checkout

Use a private checkout and a dedicated machine with Docker Compose, Node 24, OpenSSL, Chromium and FFmpeg with libx264. Run `bin/ci` to prepare a separate Compose project, repeat setup and seeding, reconstruct the SQL schema, run checks and browser journeys, then rehearse a restore. The script stops its containers on exit and preserves volumes. Use a fresh directory since project files including tmp, storage, compiled assets and .env remain shared within the checkout. A hosted CI workflow has not been enabled.

- `bin/schema-drill` replays db/structure.sql into a tagged disposable database. It checks atlas_app grants, row isolation and the /ready response with the last migration version missing (503) and present (200). Run it after setup.
- `bin/media` generates a ten-second silent pattern and 55 whole-second derivatives. Without FFmpeg, setup still starts the inventory app. Media verification requires these files.
- `bin/e2e` seeds atlas_test and resets only the synthetic Northstar test Sandbox. The agency journey adds a uniquely named fictional report to the Police test register on each run. The test worker is launched inside its temporary server container to exercise delayed delivery. Do not run two copies in the same checkout.
- Each browser needs a separate run so each journey starts with an empty Sandbox. Chromium is the default. Once Playwright has the appropriate engines installed, use `ATLAS_BROWSER=firefox bin/e2e` and `ATLAS_BROWSER=webkit bin/e2e` in sequence. Selecting a missing engine must fail visibly.
- `bin/benchmark` creates and populates a uniquely tagged database. It writes tmp/benchmark.json and drops the generated database after verifying the tag. Leave CPU capacity available. Fixture insertion and validation may take several minutes.
- `bin/restore-drill` backs up atlas_test and storage/demo to a private disposable directory. Sessions, single-use codes and queue rows are excluded. Only the generated recovery database and generated temporary files are removed on success. The one-use encryption key is discarded. This drill cannot supply an operational backup. Run after the browser suite with writes paused.
- If a check fails, preserve logs privately. Never commit tmp, log, storage, .env, demo credentials, preview codes or a database archive. A failed ownership check leaves the generated database for manual inspection. Do not drop a database on the basis of its name alone.

## Administration and recovery

Use the administrator account for invitation, membership and retention controls. For a new fictional account, enter an unused example.invalid address. The private code is stored for local review under tmp/mail-development. Select **Use a code** on the login screen within 15 minutes. Recovery invalidates existing sessions. Resetting a seeded password changes it independently of the seed file. No email is sent.

Open workspace access to see the worker heartbeat and failed reconciliation count. A stale heartbeat calls for inspecting the current worker and database, then restarting the worker. Use the retry control only after checking the failure. In the import dialog the submitter can retry or cancel queued and rejected imports. A retry revalidates the complete batch and checks the actor's current epoch. Replace only reviewed stock values as steward. Supply a reason and use existing warehouse codes with unchanged metadata.

For a shared deployment, first provision a durable backup location and separately controlled recovery keys, document rotation and test restoring to a private destination. Keep reads disabled during policy repair. Reconcile source bytes, row counts, stock revisions, report dependencies, audit references and revocations before releasing access. Record any gap against the proposed 15-minute recovery point and four-hour recovery time. The local scripts have no production recovery keys.

Schema migrations are forward changes. Preserve the previous volume and an independently verified backup before upgrading. If a migration fails, stop writers, inspect schema_migrations and repair with a reviewed forward migration. The structure file assumes atlas_app already exists. It cannot recover records or operator credentials.

### Local verification and retention

With the development app running on its loopback URL, run `node test/routes.mjs` from this project. Set PORT for a different local port. The script uses the local steward, loads every navigation link directly, checks the initial desktop view using axe and checks for page overflow at 360 pixels. It prints only route metadata, status, width and violation selectors. It does not cover every dialog, an assistive device or a different browser engine.

Run `node test/dialogs.mjs` against the same development app for seven additional analyst views. Both scripts print JSON and exit with a failure if an audited page violates a checked rule or overflows. See the [rehearsal notes](REHEARSAL.md) for keyboard checks.

When changing an API route, update the contract definitions in test/contracts.mjs and regenerate [OpenAPI](openapi.yaml) with `node test/contracts.mjs --write`. Run `bin/check` to compare the result with the contract definitions and Rails routes. Run `bin/e2e` for authenticated request and response examples.

A steward can open a warehouse and choose **Review retention and dependencies**. Examine linked evidence, shared batch references, archived revisions, releases and downstream attachments. The counters include only accessible records. A release counts an authorized response, including each partial clip response. It cannot establish whether a recipient saved a file.

Administrators can inspect workspace totals and place a legal hold in Workspace access. The counts exclude evidence content and private labels. A review date or zero visible references never authorizes deletion. Reconcile protected dependencies and holds with their owners, account for copies and confirm backup expiry. Apply post-backup access changes and holds before reopening a restore. No automated purge is enabled.
