# Choosing an ATLAS workspace

Open the [start screen](screens/interfaces.png) or [phone layout](screens/interfaces-mobile.png). Select Police, CID, Defence or Logistics. Use **Change interface** to go back before signing in. An active session resumes its current workspace. Use **Workspace** to switch between permitted memberships, or **Sign out** to return to the picker.

For these exercises, use `analyst@example.invalid` and the analyst password from the private local file `tmp/demo-development.json`. Use fictional details only. Each demo role has training memberships in all three agency tenants so one person can compare interfaces. A selection grants no permissions. The server checks the signed-in user's active membership, workspace and role.

Open [AI Copilot](COPILOT.md) for source-linked reports, universal search and on-device document extraction.

Open [Record review](RECORD_REVIEW.md) to inspect links, trace events and save a reviewed report with citations.

Choose [Hypotheses](HYPOTHESES.md) inside Record review to weigh alternative explanations and test the effect of removing one source group.

Use [Alerts](ALERTS.md) to filter current conditions, claim a review and record a decision for your team.

Open [Handovers](HANDOVERS.md) from Alerts or Shift brief to send a colleague a set of open alerts for acknowledgement.

Open the [Readiness planner](READINESS.md) from Alerts, Shift brief or Handovers. Compare two shift estimates, inspect individual deadlines and revisit saved decisions.

Choose [Briefing studio](BRIEFINGS.md) to prepare slides from saved decisions, review a draft or follow a shared presentation.

Open the [Action tracker](ACTIONS.md) from Alerts to review deadlines, submit completed work or verify a follow-up from a published briefing.

Select [After-action review](AFTER_ACTION.md) inside the tracker to compare work completed across two periods and review historical blockers.

The [agency analysis guide](AGENCY_ANALYSIS.md) covers **Desk timing** in Police, **Custody ledger** in CID and **Bay planner** in Defence.

Choose [Shift brief](SHIFT_BRIEF.md) for priorities, personal tasks, deadlines and activity history. Complete or cancel open follow-ups before resolving incidents or closing files.

Choose [Field review](FIELD_REVIEW.md) within any agency register to explore a 3D survey, scan a local video or connect a bench telemetry receiver.

## Police

1. Open the [incident desk](screens/police.png) and select **New incident**. Enter a fictional title, category, priority and note.
2. Save, then select **Assign** and choose a receiving desk. Add a note.
3. Use **Hand over** to send the report to another desk or **Resolve** to finish. Review the original intake and later notes in the record history. Try **Urgent only** on the board.

## CID

1. Open [Case files](screens/cid.png) and search for seal `ARC-014`. In a fresh demo, the analyst has offered the exhibit to the publisher.
2. In another browser profile, select CID and sign in as `publisher@example.invalid` with its own local password. Open the pending receipt and confirm the simulated transfer. The analyst remains the holder until acceptance.
3. In a new file, register an exhibit with a unique seal within that file. Only the current holder can offer or cancel a transfer. Only the named recipient can accept it. A publisher can close a file once all pending transfers are cleared. Closed files are read-only.

## Defence

1. Open [Equipment readiness](screens/defence.png). Review ready units, units in service and the total hours of outstanding work for the relief fleet.
2. In **Workshop simulator**, vary the hours and switch from **Most units** to a preferred family. Each job restores one unit. Shorter jobs go first within each priority group. Compare the projected changes by family and expand the simulated jobs.
3. Changing the simulation leaves the register untouched. To record work, open a ready unit, schedule 1–72 hours of service and add a note. To return the unit to ready status, open it again and record completion.
4. Open [Relief exercise](RELIEF.md) to compare shelter water supply during a power outage and late delivery. Inspect the first shortage and review the source equipment.
5. In [Stress lab](STRESS_LAB.md), compare backup power and extra water, inspect the largest remaining shortage and save a reviewed comparison.

## Pilot boundaries

Analysts and publishers can change records. Readers and stewards can inspect them. Administrators and auditors retain their access and audit screens. The agency registers store revisions with notes and role plus abbreviated membership identifiers. A stale edit requires reopening the action. Each register covers up to 500 records, active follow-ups first, and displays the last 50 revisions per record. The simulator is disabled if the equipment list is incomplete.

These are synthetic exercises. The training interfaces are mapped to the fixed workspace and tenant names in the demo seed. They have no live dispatch, evidence-system or fleet integrations. The CID exercise has no legal chain-of-custody certification. Do not use real case information, personal data or operational records.
