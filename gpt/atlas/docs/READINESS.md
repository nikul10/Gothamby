# Phase 5 · Readiness planner

From **Alerts**, **Shift brief** or **Handovers**, choose **Readiness planner**. Compare two ways to cover the current administrative queue in a fictional training workspace. The planner never assigns a reviewer, transfers custody, schedules a repair or acknowledges a brief.

[Police desktop](screens/readiness-police.png) · [CID tablet](screens/readiness-cid.png) · [Defence phone](screens/readiness-mobile.png)

## Try a comparison

1. Leave Plan A at one reviewer, one hour and 30 minutes per review. Plan B uses two reviewers and considers the earliest deadline first.
2. On a queue of three reviews without handovers, A completes two in the hour and carries one forward. B completes all three. Both take 90 minutes of reviewer time. Two reviewers can finish the queue in 60 minutes.
3. Change the shift length to see hourly completions. Filter the projected queue to **Carryover or at risk** or **Earlier in B**. Open the underlying revision with **View source** or inspect a pending handover with **Open brief**.
4. Select **Simulate roster outage**. The warning identifies partial results. Local records remain available. The roster is a fixed training example of three Police, two CID or four Defence reviewers. Its only effect is a warning if staffing assumptions exceed availability. No staff directory or external service is connected.
5. As an analyst or publisher, choose a preferred plan, explain why and confirm the assumptions. **Save decision** records a shared snapshot. A reader can run comparisons and inspect history.
6. Change the inputs or queue. **Recalculate with current queue** runs both saved assumptions again and shows the saved rationale and the change in completions, carryover and deadlines at risk. Further edits flag which plan has different inputs. The original entry remains in history. Use **Refresh plans** to pick up deadlines as time passes.

[View an example of a saved decision after changing Plan B](screens/readiness-replay.png)

## Staffing and delays

Each plan shows the smallest team of up to 24 people that clears all work in the chosen shift at normal speed. The server tests the actual task order, including gaps too short to fit another item. **Use minimum** updates the estimate. A team that clears the queue can still miss individual deadlines. The training roster does not cap a what-if calculation.

**25% longer per item** reruns the same queue with each duration increased by a quarter and rounded up to whole minutes. Compare the new number finishing in shift, projected late deadlines and clearance time. The saved decision retains both the original and stress estimates. Decisions saved before this feature can be recalculated to see them.

Choose **Create briefing** in Decision history to open the [Briefing studio](BRIEFINGS.md) with an overview and the available charts. Each chart keeps the original decision and timestamp.

## Counting rules

Each open alert contributes one review for the current record revision, even if several reasons apply. Police includes new or urgent unresolved incidents, CID includes cases with pending exhibit receipts and Defence includes equipment in service. All three include overdue follow-ups and those due within 24 hours. The query covers the full visible workload beyond the register's 500-row limit.

Each pending handover adds one separate acknowledgement task. Returning, acknowledging or withdrawing the brief removes that task. A corrected pending version counts once. Time per brief is separate from review time. The scenario treats reviewers as interchangeable for estimating effort. The named recipient still controls acknowledgement.

Each plan accepts 1–24 reviewers, 1–12 shift hours and 1–120 minutes per type of work. Priority order starts with escalations, then accounts for overdue items and rule rank. Deadline order puts undated work last. Oldest uses creation time of the current revision. Reviewers start together and take the next item as soon as they finish. There are no breaks, interruptions, changes of eligibility or new arrivals in this estimate.

- **In shift** includes work finishing exactly at shift end. Carryover is everything else.
- **At risk** counts deadlines falling within that plan's shift when projected completion is later than the deadline. Longer shifts may include more deadlines. Already overdue items appear separately.
- **Clear in** assumes the same team keeps working past the shift boundary until the queue is empty.
- **Projected queue** shows elapsed finish times in Plan A order. Filters and pages only affect the list. All displayed timestamps use UTC.

## Controls and verification

The server binds each comparison to the workspace, membership and access epoch. Saving requires a signed comparison less than five minutes old, an unchanged workspace revision, a decision note and explicit review. A retried command uses the existing idempotency and audit checks. History displays the latest 20 decisions with aggregate estimates, assumptions, actor and note. It omits individual tasks. Only enter fictional information.

Run `bin/check` and `bin/e2e` for automated checks. With development fixtures running, `node test/readiness.mjs` checks three workspaces at four widths and the reader interface. See the [browser results](verification/readiness.json).

For the [load sample](verification/readiness-load.json), run `RAILS_ENV=test bin/rails runner test/readiness_load.rb` in the Rails container on a seeded test database. The script adds synthetic incidents in a rolled-back transaction. It times five sequential service calls, including database work, both schedules and pagination. These timings exclude HTTP and browser rendering. Run `bin/restore-drill` separately with test writes paused for an isolated recovery exercise.
