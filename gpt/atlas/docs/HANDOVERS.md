# Shift handovers · Phase 4

Choose **Alerts → Handovers** or **Shift brief → Handovers** in Police, CID or Defence. A handover brings open alerts from multiple records into one shared brief. Everyone with read access in that workspace can inspect the brief, its notes and its sources. Only the named recipient can acknowledge or return it.

[Police](screens/handover-police.png) · [CID](screens/handover-cid.png) · [Defence](screens/handover-defence.png) · [Phone](screens/handover-mobile.png)

## Try a two-person exchange

Use fictional details and two separate browser sessions with active analyst and publisher memberships in the same agency.

1. As an analyst, open **Alerts**. In Police, try *Community centre access request*. In CID, try *Archive reconciliation*. In Defence, try *Backup generator · 01*.
2. For a review that needs a supervisor, enter a reason and select **Escalate**. Add an assignment note, choose the publisher and select **Assign review**. Assignment preserves the escalation. Only a publisher can clear it.
3. Open **Handovers → New handover**. Search for a title and select an alert or use **Add page**. The selection carries across pages and holds up to 12 distinct records. Check the source revisions, alert conditions, ownership and notes in the preview.
4. Choose the publisher as the receiving colleague, enter shift notes, confirm the selection and choose **Send handover**. Drafts exist only in the open form. Leaving the form discards unsent edits.
5. As the publisher, open **Handovers → Awaiting me**. Choose **Inspect** on an entry to see its original revision. **Explore current record** opens the [record review](RECORD_REVIEW.md) workspace.
6. If the details still match, enter a response, confirm the review and choose **Acknowledge**. To try the correction workflow, first clear the escalation with a note in **Alerts**. Return to the brief to compare the saved and current details.

## Find briefs and track deadlines

Choose an optional **Acknowledgement window** of 1, 4, 8 or 24 hours. The clock starts when the server accepts a submission. A corrected submission gets a fresh window. Existing briefs without deadlines remain valid. A late response is allowed and recorded.

Search titles, notes, responses or included record titles using **Find briefs**. Counts reflect that search and only the latest version of each brief. **Due in 1h** and **Overdue** cover all pending briefs in the workspace. **Awaiting me** sorts by the nearest deadline first. Times are UTC. The list checks for changes every 30 seconds while open.

Choose [Readiness planner](READINESS.md) to compare when the team could review pending acknowledgements under two staffing assumptions. Open a brief directly from the projected queue to inspect it.

## What happens when something changes

![Recipient comparing a submitted escalation with the current alert](screens/handover-changes.png)

A new source revision, a changed deadline rule, a different review decision or a record leaving the queue can make a brief stale. The server checks these conditions again on acknowledgement. A changed brief must be returned for correction. The sender can also withdraw a pending brief.

The recipient enters a reason and selects **Return for correction**. The sender opens **Needs correction → Correct and resend**. Only alerts still open are preselected. Review the updated details and select at least one open alert before resending. Each submission or response creates a version. **Version history** shows the most recent 30 versions and lets the team reopen original source snapshots.

Acknowledging a brief records receipt. It leaves alert ownership, incident assignments, exhibit custody, maintenance status and follow-up completion unchanged. Use [Alerts](ALERTS.md) or the appropriate register to change those separately.

## Scope and verification

Briefs stay inside one training workspace. The list shows ten briefs per page. The detail panel checks for changes every 30 seconds while visible. Use **Refresh handovers** to check immediately. The app does not send external messages, connect live systems or deliver notifications while closed.

Run `bin/check` for API, permissions, service and frontend checks. The isolated `bin/e2e` exercise uses two accounts to check escalation, assignment, changed sources, correction, acknowledgement and access to the original intake. With a seeded development server, `node test/handovers.mjs` checks all three composers at four screen widths, including how editing clears confirmation. See the [browser results](verification/handovers.json).
