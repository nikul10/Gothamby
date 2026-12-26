# Phase 7 · Action tracker

Open **Alerts → Action tracker** in Police, CID or Defence. The same button is available from Shift brief, Handovers, Readiness planner and Briefing studio. This workflow tracks administrative commitments in the fictional training workspace. It leaves incident assignments, evidence custody, equipment schedules and the published slides unchanged.

[Publisher review](screens/action-review.png) · [Phone layout](screens/action-review-mobile.png)

## Start with a slide

1. Open **Briefing studio → Latest publications**. If your workspace has no publications, create a [briefing](BRIEFINGS.md) and have a publisher release it.
2. Choose the slide that explains the work, then **Create action**. Check the preview and replace the suggested title if needed. Explain the expected result and how someone else can verify it.
3. Set an owner and choose a deadline of 1, 4, 8, 24, 48, 72 or 168 hours. The clock starts when the server saves the assignment. **Assign action** records the briefing revision, slide position, heading, instructions, owner and deadline.
4. In **My actions**, the owner selects **Accept** and confirms responsibility with a note. Once the work is complete, **Submit** records a completion report for independent review.
5. A different publisher opens **Submitted** and chooses **View original slide**. Use **Return** with a reason to request corrections. The owner can resubmit without another acceptance. Use **Verify** after checking the result, entering a verification note and confirming the check.

The demo analyst and publisher can exercise this workflow in separate sessions. For example, the publisher can ask the analyst to compare the normal and slower estimates in a readiness briefing. Keep all names, notes and work fictional.

## Access and history

| Role | Available actions |
| --- | --- |
| Analyst | Read the workspace tracker, assign work to themselves, accept and submit their own work |
| Publisher | Read the tracker, assign eligible owners, change owners or deadlines, cancel work, return or verify another owner's submission |
| Reader or steward | Read published briefings without tracker details |

An owner needs a separate active publisher in the workspace who can verify the work. With only one publisher, that publisher cannot be assigned. Editors share the instructions, reports and review history. These details stay out of audience slides and briefing downloads.

**Reassign** starts a new deadline and requires acceptance, even when the same owner receives more time. **Cancel** requires a reason. Verified and cancelled actions are closed. A late closure keeps its late label. The action timeline preserves previous assignments, deadlines, reports and decisions.

Only the latest published revision accepts new work. A later publication triggers a warning on earlier actions. **View original slide** still opens the exact revision used at assignment time. A newer draft has no effect on that published source.

## Record and resolve a blocker

An owner can choose **Block** after accepting work or receiving a correction request. Give the reason for the pause. Submission stays unavailable until the owner uses **Resume** and records the resolution. The action returns to Accepted or Returned as appropriate. The deadline continues to run. A publisher may still cancel or reassign the action. Reassigning requires fresh acceptance.

## Find outstanding work

Search titles, original instructions, the latest note, briefing titles and slide headings. Narrow the queue to a current owner or sort by the oldest or newest update. The totals cover all matches, including subsequent pages. The queue shows 12 results per page.

- **Open** includes assigned, accepted, blocked, submitted and returned work.
- **Blocked** and **Returned** separate paused work from items awaiting correction.
- **My actions** shows open work owned by the signed-in member.
- **Submitted** shows work awaiting a publisher's decision.
- **Overdue** and **Due in 24h** show open items based on server time.
- **Closed** lists verified or cancelled actions by most recent change.

The counts overlap. Submission keeps the deadline running until the action is closed. Open items are sorted by deadline. Use **Refresh** to fetch the queue immediately. The queue checks for updates every 30 seconds and action details every 15 seconds.

## Reviewing outcomes

Choose [After-action review](AFTER_ACTION.md) to check the change in overdue work, inspect past blockers and compare verification times. The **Blocked** queue shows actions currently blocked. The report includes actions blocked during the period even if they later resumed.

## Verification

Run `bin/check` for permissions, transitions, revision pins, stale requests, idempotency and API contracts. Run `bin/e2e` for multi-account delivery. With development fixtures available, `node test/briefings.mjs` checks the editor and action tracker at four widths across all three workspaces without saving changes. See the [automated checks](verification/briefings.json).

The [load sample](verification/action-load.json) times five sequential server reads of a filtered page, totals and one detail timeline with serialization. It excludes HTTP transport and browser rendering. Reproduce it with `RAILS_ENV=test bin/rails runner test/action_load.rb` inside the seeded Rails test container. Synthetic records roll back on completion. The isolated `bin/restore-drill` checks action authors and audit events, published revisions, slide positions and headings.
