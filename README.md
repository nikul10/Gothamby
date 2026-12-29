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

## ATLAS AI Copilot

Open **AI Copilot** in Police, CID or Defence. Ask a supported question, search authorized revisions or review text from a PDF or scanned page. A local classifier selects read-only reports. Each answer links to its sources. The [Phase 1 guide](gpt/atlas/docs/COPILOT.md) covers supported questions, English OCR and the review required before saving a transcript.

![ATLAS AI Copilot](gpt/atlas/docs/screens/copilot.png)

## Competing hypotheses

In **Record review → Hypotheses**, compare up to four possible explanations against pinned record revisions and linked documents. Test the result without one source group, then record what evidence is still missing. The [Phase 9 guide](gpt/atlas/docs/HYPOTHESES.md) explains the calculation and the limits of the comparison.

![Saved assessment with source citations](gpt/atlas/docs/screens/hypotheses.png)

## Record review

Open **Record review** in Police, CID or Defence to explore record connections, filter a timeline and prepare a handover, custody review or equipment service brief. Follow a saved report's citations back to the original revisions. See the [Phase 2 guide](gpt/atlas/docs/RECORD_REVIEW.md) for training exercises and export permissions.

![Defence equipment connections](gpt/atlas/docs/screens/review-graph.png)

## Shared alerts

Open **Alerts** to review outstanding desk assignments and urgent incidents in Police, pending receipts in CID, equipment in service in Defence, and follow-ups due within 24 hours or overdue in any agency. Claim a review, share a note and inspect the original revision. The [Phase 3 guide](gpt/atlas/docs/ALERTS.md) explains what triggers a new review and when alerts clear.

![Police alert inbox](gpt/atlas/docs/screens/alerts-police.png)

## Shift handovers

Choose **Handovers** from **Alerts** or **Shift brief**. Send a colleague up to 12 open alerts with source revisions and notes. Set an optional deadline and search briefs by title, notes or response. Filter by overdue acknowledgements or those due within the hour. A recipient can acknowledge the brief or return it for correction. The [Phase 4 guide](gpt/atlas/docs/HANDOVERS.md) walks through the two-person exercise.

![Police shift handover](gpt/atlas/docs/screens/handover-police.png)

## Readiness planner

In Police, CID or Defence, choose **Alerts → Readiness planner**. Compare two staffing assumptions, estimate the minimum team size and check what happens if each item takes 25% longer. Inspect projected deadlines and save a decision for later review. The [Phase 5 guide](gpt/atlas/docs/READINESS.md) covers simulation limits, roster outages and replay.

![Police shift comparison](gpt/atlas/docs/screens/readiness-police.png)

## Briefing studio

Choose **Alerts → Briefing studio** in Police, CID or Defence. Create a slide deck from a saved decision, search past publications and compare revisions before sharing slides with workspace readers. The [Phase 6 guide](gpt/atlas/docs/BRIEFINGS.md) covers roles, presentation controls and HTML export.

![Police briefing editor](gpt/atlas/docs/screens/studio-police.png)

## Action tracker

Choose **Alerts → Briefing studio → Latest publications** and select **Create action** on a slide. Track deadlines and corrections in **Alerts → Action tracker**. The [Phase 7 guide](gpt/atlas/docs/ACTIONS.md) explains assignment, submission and independent verification.

![Published slide and action verification](gpt/atlas/docs/screens/action-review.png)

## After-action review

In **Alerts → Action tracker**, owners can record blockers and resolutions without resetting deadlines. Open **After-action review** to compare two periods, inspect the actions behind each count and save a publisher's assessment. See the [Phase 8 guide](gpt/atlas/docs/AFTER_ACTION.md).

![After-action review](gpt/atlas/docs/screens/after-action.png)

## Shelter water stress lab

In **Defence → Relief exercise → Stress lab**, compare backup power and extra stored water across up to 25 combinations of outage duration and delivery delay. Select a cell to compare shortage intervals. See the [Phase 11 guide](gpt/atlas/docs/STRESS_LAB.md) and [phone layout](gpt/atlas/docs/screens/stress-mobile.png).

![Shelter water stress lab](gpt/atlas/docs/screens/stress.png)

## Shelter water continuity

In **Defence → Relief exercise**, compare a power outage and delayed water delivery against normal supply. Inspect shortages hour by hour, check equipment records and save a reviewed exercise. See the [Phase 10 guide](gpt/atlas/docs/RELIEF.md) and [phone layout](gpt/atlas/docs/screens/relief-mobile.png).

![Shelter water exercise](gpt/atlas/docs/screens/relief.png)

## Agency analysis

Open [Desk timing](gpt/atlas/docs/screens/desk-timing.png) in Police to check how long reports waited for assignment. Use the [Custody ledger](gpt/atlas/docs/screens/custody-ledger.png) in CID to trace a single seal. In Defence, compare three relief equipment repair schedules in the [Bay planner](gpt/atlas/docs/screens/bay-planner.png). The [analysis guide](gpt/atlas/docs/AGENCY_ANALYSIS.md) covers the calculations, assumptions and training exercises.

## Shift brief

Open **Shift brief** in Police, CID or Defence to review priorities and recent changes. Assign a follow-up, accept responsibility and track it through completion. See the [handover exercise](gpt/atlas/docs/SHIFT_BRIEF.md) for queue rules, deadlines and calendar permissions.

![Police shift brief](gpt/atlas/docs/screens/shift-brief.png)

## Field review

In Police, CID or Defence, choose **Field review**. Replay a synthetic survey in 3D, inspect a synchronized video, scan for exposure and scene changes and attach an observation to an open record. The [field guide](gpt/atlas/docs/FIELD_REVIEW.md) covers local files, read-only USB telemetry, browser video inputs and pilot limitations.

![ATLAS field review](gpt/atlas/docs/screens/field-review.png)

## Run locally on a Mac

For the prebuilt Mac ZIP, follow [Mac Quick Start](Mac%20Quick%20Start.txt). The launcher uses Docker Desktop, creates private training accounts on first use and binds only to 127.0.0.1. Keep the original folder and the Docker volumes. Cloud database records and passwords stay separate.

For a Git working copy with history, install Git, Docker Desktop and Node 24 first. FFmpeg with libx264 enables the optional Logistics clips. In a new folder run

```sh
git clone https://github.com/nikul10/Gothamby.git
cd Gothamby
bash "Start ATLAS.command"
```

The Git checkout builds its interface on first start. For later frontend edits, run `npm ci` once in `gpt/atlas` and use `npm run build` after changes. Refresh your local browser. Stop with `bash "Stop ATLAS.command"` from the repository root. Keep development secrets private and use a fresh checkout if the folder already has a separate .env. The launcher runs the development database migrations on first setup. To apply later migrations, stop the launcher services, run `COMPOSE_FILE=compose.yaml:compose.local.yaml bin/db` in `gpt/atlas` and restart the launcher.

Maintainers can run `gpt/atlas/bin/package-mac` on a machine with Git, Zip, Unzip, Node 24 and FFmpeg. It builds the committed revision from a clean snapshot and outputs a ZIP under `gpt/atlas/tmp`.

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
