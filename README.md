# ATLAS

A local logistics workspace built with Ruby on Rails 8.1, React, TypeScript, PostgreSQL 17 and PostGIS. Explore inventory, source evidence, graph and map views, duplicate review, alerts, discussions, presentations and supply decisions. See the [24-ticket ledger](gpt/atlas/docs/BUILD_STATUS.md) for verified behavior and remaining work. Use fictional data only.

![ATLAS inventory screen with synthetic warehouse records](gpt/atlas/docs/screens/inventory.png)

## Run the pilot

Install Docker with Compose v2, Node 24 LTS and OpenSSL. Install FFmpeg for the generated video exercise. From the repository root run

```sh
cd gpt/atlas
bin/setup
bin/demo
bin/dev
```

Open the printed loopback URL. Sign in as `analyst@example.invalid`. The local file `tmp/demo-development.json` maps each demo role to its password. Keep this file private. Use Ctrl+C to stop the web server and worker. Run `docker compose stop` to stop the database as well.

Start with [the walkthrough](gpt/atlas/docs/WALKTHROUGH.md). For support see [setup and testing](gpt/atlas/docs/RUNBOOK.md), [verification status](gpt/atlas/docs/BUILD_STATUS.md) and [data architecture](gpt/atlas/docs/ARCHITECTURE.md).

[Inventory map](gpt/atlas/docs/screens/map.png) · [Reader view](gpt/atlas/docs/screens/reader.png) · [Narrow screen](gpt/atlas/docs/screens/narrow.png) · [Empty sandbox](gpt/atlas/docs/screens/empty.png)
