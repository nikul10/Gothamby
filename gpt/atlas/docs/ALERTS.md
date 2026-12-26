# Team alerts · Phase 3

Open **Alerts** in a Police, CID or Defence training workspace. Each team shares a queue. The active membership determines which records and decisions you can see.

[Police](screens/alerts-police.png) · [CID](screens/alerts-cid.png) · [Defence](screens/alerts-defence.png) · [Phone layout](screens/alerts-mobile.png)

## What enters the queue

| Workspace | Matching conditions | Example |
| --- | --- | --- |
| Police | New incident waiting for a desk, or urgent incident still open | Community centre access request |
| CID | One or more outstanding exhibit transfer offers | Archive reconciliation |
| Defence | Relief equipment marked in service | Backup generator · 01 |
| All three | An assigned or accepted follow-up is overdue or due in the next 24 hours | Add a follow-up due in one hour |

Each current record appears once with all matching labels. The open list puts escalated entries first. Within each priority tier the order is overdue follow-ups, urgent incidents, pending receipts, upcoming deadlines, waiting incidents and equipment in service. Multiple conditions share the highest applicable priority. The order is fixed for these exercises. It does not predict risk.

The inbox checks the full register when opened, every 30 seconds while visible and when the register refreshes to a new version. It uses the server clock. Press **Refresh alerts** for an immediate check. Only current matches appear, including in **Reviewed** and **All current**. Once a condition clears, use **Record review → Alert history** for the decisions. Conditions that occur and clear entirely between checks can be missed. There is no background delivery or external notification service.

## Try a team review

1. Choose a rule or search part of a title. Counts reflect both filters. Select a row, or use **Select alert** on a phone. Lists show 12 records per page.
2. Choose **Inspect source** for the exact revision or **Explore record** for the current graph, timeline, comparison and report.
3. As an analyst or publisher, select **Claim alert**. It now appears under **My reviews**. Colleagues can see the claim. Use **Release claim** to make it available to the team again. Publishers can release a colleague's claim. A claim by someone who no longer has an eligible membership appears unclaimed.
4. Add a shared note of up to 500 characters and choose **Mark reviewed**. Only the claimant can complete that review. Open **Reviewed**, add a reason and choose **Reopen alert** to return the entry to the team. Readers and stewards can inspect alerts and sources.
5. Change the underlying record and return to **Alerts**. If the record still matches, the new revision requires a fresh review. When a deadline enters the 24-hour window or becomes overdue, the changed rule set also requires fresh review.

Decisions affect only the shared inbox. Claiming or reviewing an alert leaves incident assignments, custody, equipment service and follow-up ownership untouched. The latest 30 actions for the record appear in **Alert history**, including decisions on earlier revisions. Select an action to inspect its original source.

## Assign or escalate

- Use **Assign reviewer** to route an open review to a different active analyst or publisher in the same workspace. Add a reason and choose **Assign review**. An unclaimed alert can be assigned by either role. A claimed alert can be reassigned by its owner or a publisher. The recipient sees it in **My reviews**. The history records the sender and recipient.
- Select **Escalate** with a note to move a current open entry to the top of the queue and into **Escalated**. Assigning or releasing a review preserves the reason. A publisher must use **Clear escalation** with a note before the claimant can mark it reviewed.
- Escalations apply to the current alert snapshot. If the record or matching rules change, the new entry starts unclaimed and earlier actions remain in history. An escalation is visible in this shared workspace. It sends no external notification.

Select [Handovers](HANDOVERS.md) to send open alerts across records to the next shift and track receipt.

## Implementation and verification

The Rails service evaluates current records under workspace access controls and stores decisions as separate immutable revisions. It validates the current source, current rules and member authority on each write. The workspace version rejects stale updates. A replay of the same command returns the original receipt. The matching set is ranked in server memory before pagination. The pagination test uses 550 matching records. It checks that an urgent entry outside the 500-row register display appears first and verifies the final page. Production-scale performance remains unmeasured.

Run `bin/check` for service, permissions, frontend and API checks. Run `bin/e2e` to rehearse claiming and reviewing an incident in the isolated test database. On a seeded development server, `node test/alerts.mjs` checks the three agencies at four viewport widths without writing review decisions. See the [browser audit](verification/alerts.json).

Use fictional training data only.
