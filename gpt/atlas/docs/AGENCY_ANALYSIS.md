# Agency analysis

Enter a training workspace from the [interface picker](WORKSPACES.md). Select the agency tool beside **Shift brief**. Use **Back to register** to return. The tools work with fictional records. They make no external requests for operational data.

| Workspace | Open | Try this |
| --- | --- | --- |
| Police | [Desk timing](screens/desk-timing.png) | Find a report waiting longer than your practice target. |
| CID | [Custody ledger](screens/custody-ledger.png) | Trace the history of one seal without reading unrelated notes. |
| Defence | [Bay planner](screens/bay-planner.png) | Compare three repair schedules and test a parts delay. |

Analysts, publishers, readers and stewards can inspect these views. Opening a record keeps the existing permissions on changes. The views use up to 500 current records from the active register, with active follow-ups first. A warning indicates partial coverage. The planner requires the complete fleet.

Defence also offers a separate [Relief exercise](RELIEF.md). Compare hourly shelter water supply with and without an outage and delivery delay. Its dedicated repair bays operate independently of Bay planner scenarios. Select [Stress lab](STRESS_LAB.md) inside the exercise to compare safeguards over multiple disruption timings.

## Police · Desk timing

1. Change **Practice target** from 30 to 15 minutes. Use **Urgent only** to narrow the entire view. This is a training target for first desk assignment. It measures neither travel time nor emergency response.
2. Review **Waiting for a desk** separately from **Within target**. A team can have a perfect rate among assigned reports and still have overdue intake. Seeded reports can have very short waits because the demo assigns several desks immediately.
3. Select a desk bar to see open reports there. Select it again to clear. Use **Reassigned** to check handovers or **Over target** to review missed targets including current waits. Search the list by report title, ID, category or desk. Open a row to see the underlying record.

The server reads the full revision history for each included report, even beyond the 50 revisions visible in the drawer. The clock starts at registration and stops at first assignment. Later handovers and notes leave the original duration intact. Pending durations use the server time shown on the page, refreshed every 30 seconds during active use. The median, nearest-rank 90th percentile and percentage within target use assigned reports, including resolved ones. A wait exactly at the target qualifies. If there are no assignments, the view shows a dash.

The bars count open reports by current desk. Each handover total counts all previous handovers of the open reports in that group. The bars and list filters leave the headline figures unchanged. When the register and timing revisions disagree, refresh records to align them.

## CID · Custody ledger

1. Search for `ARC-014` in a fresh demo. Check the file reference, description, current holder and pending recipient.
2. Select a seal to see only its registration, offers, cancellations and receipts. Every event shows the revision, actor, UTC timestamp, note and recorded holder. Use **Older** and **Newer** to page through 25 events at a time.
3. Choose **Open file** to review the source or process a permitted transfer. Only the intended recipient can accept. Verify the holder changes after acceptance.
4. Use **Repeated labels** to see seals with the same label in different files. Their histories stay separate. **Unavailable member** flags an inactive or missing holder or recipient for access review. Results depend on which files are loaded.

The cards summarize all loaded exhibits. Search and filters narrow the index. The custody request uses an immutable record revision and an exhibit position. The server checks that revision is current, resolves its label inside the workspace and reads just the matching file events. A stale revision must be refreshed. The ledger documents activity entered into ATLAS. It cannot establish the physical condition or location of an item and has no legal certification.

## Defence · Bay planner

1. Start with three repair bays and eight hours per bay. Select **Quick returns** for the shortest jobs first. Compare **Long jobs first** and **Family first** with a focus such as Water or Medical.
2. Change the shift to 12 hours or remove a bay. The chart shows each scheduled job as one uninterrupted block. The focus family uses the workspace color. Stripes mark unused capacity. Select a block or repair title to open the equipment record.
3. Select **Hold** to model a missing part. The planner excludes that job from all three scenarios. Check **Deferred** to see which repairs are held, exceed the shift length or cannot fit in any remaining interval. Select **Release** or **Reset scenario** to compare effects.

The planner supports one to six identical bays, each with 1–72 whole hours. Jobs run in order on the earliest available bay. The family rule orders the chosen family first and uses shortest duration within each group. Equal durations use the stable record ID. Each completed job restores one unit. Utilization is scheduled hours divided by available bay-hours. A comparison uses the same capacity, focus and holds for all three rules.

These are estimates from list scheduling. They do not guarantee the optimal schedule or account for staff qualifications, setup time or supplies. A scenario is local to the open planner. Leaving the planner or refreshing the page discards it. Use the existing service workflow to record actual repairs.

## Research and checks

- [Prometheus guidance on histograms and quantiles](https://github.com/prometheus/docs/blob/2397028e2a89442aa38efd02d61b3c7cdff32b96/docs/practices/histograms.md) explains the limitations of aggregating summary percentiles. ATLAS calculates each percentile directly from individual first waits.
- [GS1 EPCIS event schema](https://github.com/gs1/EPCIS/blob/6f71468231838e424bb5dfa836e006e8dc69615c/EPCIS-JSON-Schema.json) informed the separation of time, event action and transfer participants. ATLAS uses its own record format.
- [Google OR-Tools flexible job shop example](https://github.com/google/or-tools/blob/017b6e219a35be26bc8ae6ce5b23218e8f606549/examples/python/flexible_job_shop_sat.py) illustrates one resource per task and non-overlapping intervals. The browser implements those constraints directly with a small deterministic scheduler.
- Run `bin/check` and `bin/e2e` in the Cloud project. Run `node test/agencies.mjs` against the development demo for [layout and accessibility checks](verification/agency-analysis.json). Run `node test/insights-performance.mjs` on Node 24 for the [calculation benchmark](verification/agency-performance.json). Host load and hardware affect results.
