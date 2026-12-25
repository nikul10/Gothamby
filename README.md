# ATLAS

ATLAS is a training application built with Rails 8.1, React, TypeScript, PostgreSQL 17 and PostGIS. Choose your agency on the [start screen](gpt/atlas/docs/screens/interfaces-mobile.png), then sign in with a membership for that workspace. Use fictional records only.

![ATLAS interface selection](gpt/atlas/docs/screens/interfaces.png)

| Interface | What you can try |
| --- | --- |
| [Police](gpt/atlas/docs/screens/police.png) | Log a report, assign a desk, hand it over and review the resolution. |
| [CID](gpt/atlas/docs/screens/cid.png) | Register a sealed exhibit and transfer custody with a second user. |
| [Defence](gpt/atlas/docs/screens/defence.png) | Compare workshop capacity and repair priorities for relief equipment. |
| [Logistics](gpt/atlas/docs/screens/command-center.png) | Explore inventory, evidence, links, maps and stock planning. |

See the [agency exercises](gpt/atlas/docs/WORKSPACES.md) and [24-ticket ledger](gpt/atlas/docs/BUILD_STATUS.md) for pilot scope and limitations.

## Field review

In Police, CID or Defence, choose **Field review**. Replay a synthetic survey in 3D, inspect a synchronized video, scan for exposure and scene changes and attach an observation to an open record. The [field guide](gpt/atlas/docs/FIELD_REVIEW.md) covers local files, read-only USB telemetry, browser video inputs and pilot limitations.

![ATLAS field review](gpt/atlas/docs/screens/field-review.png)

## Run the pilot

Install Docker with Compose v2, Node 24 LTS and OpenSSL. Install FFmpeg for the generated video exercise. From the repository root run

```sh
cd gpt/atlas
bin/setup
bin/demo
bin/dev
```

Open the printed loopback URL. Choose an interface and sign in as `analyst@example.invalid`. The local file `tmp/demo-development.json` maps each demo role to its password. Keep this file private. Use Ctrl+C to stop the web server and worker. Run `docker compose stop` to stop the database as well.

In **Logistics**, open **Command center** for the network, stock chart and review queue. Select W01, follow S01 in the inspector and open the record to inspect its evidence. The sun and moon control switches themes. Press Ctrl+K or Cmd+K to find a record.

Choose **Analyze stock** to ask “Which warehouses are below 80 cartons?” or “Top 3 sites by stock in West”. Compare local and cross-region transfers, then open the source records. See the [desktop view](gpt/atlas/docs/screens/intelligence.png), [phone view](gpt/atlas/docs/screens/intelligence-mobile.png) and [scenario walkthrough](gpt/atlas/docs/WALKTHROUGH.md#compare-inventory-scenarios).

Start with [the walkthrough](gpt/atlas/docs/WALKTHROUGH.md). For support see [setup and testing](gpt/atlas/docs/RUNBOOK.md), [verification status](gpt/atlas/docs/BUILD_STATUS.md) and [data architecture](gpt/atlas/docs/ARCHITECTURE.md). The [local rehearsal](gpt/atlas/docs/REHEARSAL.md) describes the clean install and keyboard checks. See [OpenAPI](gpt/atlas/docs/openapi.yaml) for the API contract.

[Mobile dashboard](gpt/atlas/docs/screens/mobile-command.png) · [Inventory](gpt/atlas/docs/screens/inventory.png) · [Graph](gpt/atlas/docs/screens/graph.png) · [Inventory map](gpt/atlas/docs/screens/map.png) · [Reader view](gpt/atlas/docs/screens/reader.png) · [Narrow screen](gpt/atlas/docs/screens/narrow.png) · [Empty sandbox](gpt/atlas/docs/screens/empty.png)
