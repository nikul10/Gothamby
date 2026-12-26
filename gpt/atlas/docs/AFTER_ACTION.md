# Phase 8 · After-action review

Open **Alerts → Action tracker → After-action review** as an analyst or publisher in Police, CID or Defence. Reviews cover the current training workspace's [briefing actions](ACTIONS.md). They exclude register records, personal tasks and other agencies. A new workspace shows zero activity until someone assigns a slide action.

[Desktop review](screens/after-action.png) · [Phone layout](screens/after-action-mobile.png)

## Run a review

1. Choose 7, 14, 30 or 90 days. The report compares that rolling window with the immediately preceding window of equal length. The heading shows the server cutoff in UTC. **Refresh** requests new figures for a live report.
2. Read each count with its signed change from the prior window. A change of +2 means two more actions. An action can appear under several measures. Do not add cards together.
3. Use the slider below Daily activity to inspect each 24-hour interval with a pointer, touch or arrow keys. The two bars compare new assignments with verifications. An older assignment can be verified this week.
4. Select a card. Switch **Results period** to inspect the earlier interval. Results show the matching action revision, slide reference and deadline, newest first, 12 per page. **Open current action** displays the latest state, timeline and available actions. Changes there affect the current queue. **Back to results** returns to the report.
5. A publisher can record a review note, confirm both periods and choose **Save report**. Use fictional administrative details. The report and note are permanent and shared with analysts and publishers in this workspace. Use **Report source** to reopen one of the 20 most recent saves. **Return to live report** resumes the current view.

## Reading the figures

| Measure | Counted actions |
| --- | --- |
| Assigned | First assigned in the window. Reassignment starts a new deadline without increasing this count. |
| Verified | Verified by an independent publisher in the window. |
| First pass | Verified in the window with no earlier return for correction, including returns before the window. |
| Blocked, Returned, Cancelled | Actions with that event in the window. Repeated occurrences count once per action and measure. The list shows the last occurrence in that window. A resolved blocker still counts here. |
| Verified late | Verified after the deadline in effect at verification. |
| Open | Still open at the cutoff, including actions carried over from earlier periods. |
| Overdue | Open with a deadline strictly before the cutoff. Blocking and submission keep the clock running. |

The interval excludes its start and includes its end. An event exactly on the shared boundary belongs to the earlier period. Daily bars use the same rule. The on-time and first-pass percentages divide by verified actions. Median time measures elapsed time from first assignment to verification, including blocks and corrections. A dash means there were no verifications.

For a training exercise, assign a slide to the analyst. Have the analyst accept, block, resume and submit the action. Return it once for clarification, then verify the next submission. Open **Blocked** to see the earlier blocker and **Open current action** to confirm verification. The action counts toward **Returned** and **Verified** and is excluded from **First pass**.

## Safeguards and verification

The server signs the displayed figures for five minutes and binds them to the workspace, publisher and permission version. Saving checks the workspace revision under the command lock. Refresh and recheck the figures after changes or expiry. Retries with the same command key replay the first successful save. The saved summary retains its original UTC cutoff and workspace revision. Historical results use only revisions through that cutoff. Reader and steward roles cannot access reports.

See the [API contract](openapi.yaml), [browser checks](verification/briefings.json), [restore rehearsal](verification/restore.json) and [synthetic timing sample](verification/review-load.json). The benchmark ran five 30-day queries in a rolled-back test transaction with 5,001 assignments. It measured server computation and JSON serialization, excluding browser and network time. The query reads workspace action histories, so cost grows with revision count. Test representative multi-revision workloads before sizing a deployment.
