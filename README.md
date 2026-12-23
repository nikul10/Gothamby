# ATLAS
Local logistics analysis with Rails 8.1, PostgreSQL 17 and PostGIS, React and TypeScript.
Work from `gpt/atlas` with Docker Compose v2 and Node 24 LTS.

1. Run `bin/setup` to generate private local keys, install dependencies, build assets and migrate the two local databases.
2. Run `bin/demo` to create fictional examples. The private file `tmp/demo-development.json` maps roles to passwords. Sign in as `analyst@example.invalid` or `reader@example.invalid`.
3. Run `bin/dev`, open the printed loopback URL and use Ctrl+C to stop. `docker compose stop` also stops the database while preserving its volume.
4. Check `docs/BUILD_STATUS.md` for scope and verification. Use generated data only. This is a local development project.
