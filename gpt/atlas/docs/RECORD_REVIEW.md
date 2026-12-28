# Record review · Phase 2

Open **Record review** in Police, CID or Defence. You can also start from a record drawer with **Explore connections**, or choose **Explore current connections** on a [Copilot citation](COPILOT.md) for a record or a linked document. A citation opens the exact revision used. The graph starts from the latest state of that record in the active workspace.

[Knowledge graph](screens/review-graph.png) · [Phone layout](screens/review-mobile.png) · [Timeline](screens/review-timeline.png) · [Generated report](screens/review-report.png)

Use [Hypotheses](HYPOTHESES.md) to compare alternative explanations, check sensitivity to a source and save a judgment with supporting citations.

## Try a review

| Agency | Focus record in the training demo | What to check | Report |
| --- | --- | --- | --- |
| Police | Community centre access request | Which desk owns the incident? Which other entries share a category or desk? | Incident handover |
| CID | Archive reconciliation | Check exhibit labels, pending transfers and the order of custody entries. | Custody review |
| Defence | Backup generator · 01 | Compare relief equipment in the same family and check its service state. | Service brief |

1. Under **Knowledge graph**, select a node and choose **Inspect source**. Select the central card to open the focus record itself.
2. In the Defence example, filter **Relationship type** to **Record**, choose a matching unit and select **Follow record**. Use **Back one record** to retrace your steps.
3. Open **Timeline**, select **Oldest first** and open an event to inspect its source. Filter by record revisions, documents and reports, follow-ups or video notes. Times are UTC. Pages contain up to 12 events and extend beyond the register drawer's 50 most recent revisions.
4. Open **Report** and verify the draft against its citations. Add an optional reviewer note, confirm the review and select **Save report**. Only analysts and publishers can save. Editing the note or receiving a new workspace version clears confirmation. Recheck the draft if the workspace changed.
5. Open **Report citations** in the saved copy. Select a revision or document to verify the text. The eight most recent reports appear beside the draft. Use the timeline or universal search to find older copies.

## Find a change

Use **Find connections** to narrow the loaded graph by node, field value or relationship. On **Timeline**, use **Find events** to search the full history, including linked document text, alongside an event filter. Searches match a literal, case-insensitive phrase.

Open [Compare](screens/compare-custody.png) to see the latest change or enter any two revision numbers. Try **Since registration** on the CID archive file, then open the source cards to verify the exhibit and recipient. **Since last report** appears when the most recent saved report used an older revision. Comparisons show changes between two snapshots. A field that changed and was restored in between is visible in the timeline.

Choose **Alert history** to review up to 30 recent [team alert decisions](ALERTS.md) and inspect the revision behind each action.

## How to read the results

The graph uses current fields, the latest follow-up, up to 12 linked documents, six video observations and 12 current records with an exact field match. Six nodes appear per page. A repeated seal label alone cannot establish identity or custody. Verify the source entries separately. Field matches across records are excluded from reports.

Reports use local templates. Each draft combines the current record, agency figures, notes from the latest ten revisions and titles of the six most recent linked documents. Handovers and completed services are counted over the full history. Linked documents can refer to an earlier revision. Previous reports are excluded from draft inputs. The draft does not summarize document bodies. Use the document citations to read those pages.

Saving adds an immutable, searchable copy to the shared training workspace. Citations keep their original revision IDs after later updates. The server checks membership, publishing permission, workspace version and focus revision before saving. PDF downloads require separate **Export reports** permission, off by default for agency demo users. Downloads are logged. Unsupported PDF glyphs appear as Unicode code points.

Use fictional records only. No live agency source or external AI provider is connected.

## Verification

Run `bin/check` for service, permission, contract and frontend checks. Run `bin/e2e` against the isolated test database to exercise the path from a Police document through Copilot and a saved report back to the original source. With a seeded development server, `node test/review.mjs` checks the three interfaces and four viewport widths without saving records. See the [browser results](verification/record-review.json).
