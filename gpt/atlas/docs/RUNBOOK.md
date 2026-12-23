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

Run `bin/check` for lint, strict TypeScript, Vitest, Vite, Rails, Brakeman and dependency checks. Run `bin/e2e` for isolated Chromium tests. Use local Chromium at /usr/bin/chromium or install it with `node_modules/.bin/playwright install chromium`. Test port defaults to 3199. Set E2E_PORT to override. Run serially with other browser tests. Never use a real data workspace.

Keep .env, tmp/demo-*.json and the database volume together and private. Re-running bin/setup migrates both local databases. Re-running bin/demo preserves existing credentials. Do not delete the volume to fix a login problem. For a stopped worker, restart it with `docker compose up -d worker`. For failed migrations, preserve the volume and inspect the failure before retrying. Migrations are authoritative. db/structure.sql documents the schema and omits role grants. No restore procedure has been certified for operational data.
