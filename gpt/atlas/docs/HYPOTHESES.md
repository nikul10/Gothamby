# Phase 9 · Competing hypotheses

Open **Record review → Hypotheses** in Police, CID or Defence. This training exercise adapts Analysis of Competing Hypotheses (ACH), a public structured analysis method. The analyst decides how to interpret each source and records the conclusion. ATLAS calculates conflicts and the effect of leaving out one source group at a time.

[Saved assessment](screens/hypotheses.png) · [Phone view](screens/hypotheses-mobile.png)

## Walk through a comparison

1. Select a **Focus record**. The initial question and two alternatives are editable examples. Check that they fit the selected record. Add up to two more distinct explanations.
2. Open **E1** to inspect the pinned revision. Choose **Choose sources** to search the full record timeline and add earlier revisions, observations or linked documents. Each assessment can cite up to 12 distinct entries. Generated ATLAS reports and previous assessments are excluded.
3. Rate each entry against every explanation and write a reason that someone else can check. Switching between tabs inside Record review preserves the draft for that record. Save before changing records, leaving the review or reloading the page.
4. Check the grouped conflict counts. Select **Without E1** or another group to see how the comparison changes. Select **All sources** to restore the baseline. This temporary selection never removes citations from a saved assessment.
5. Record your judgment, the information gap that could change it and your confidence. A low conflict count alone is insufficient grounds for high confidence. Confirm that you inspected the citations and alternatives, then select **Save assessment**.
6. Open **Assessment history** to inspect a saved copy. A banner identifies a newer focus revision. Check the new revision before updating a draft. Acknowledging it preserves earlier citations. Add the new revision separately if relevant.

## How to interpret the matrix

| Rating | Meaning |
| --- | --- |
| Supports | This observation fits the explanation. |
| Conflicts | The observation is difficult to reconcile with the explanation. |
| Neutral | The observation has no bearing on this explanation. |
| Unclear | The information is insufficient to judge. |

An unrated or unclear cell withholds the entire row from the comparison so every explanation is checked against the same evidence. Each bar counts groups with at least one conflicting observation divided by the number of groups with comparable rows. Revisions of a record count as one group. Each linked document is a separate group. Multiple documents can share an underlying origin, so check for dependence manually.

**No separation** means all alternatives have equal conflict counts. **Awaiting evidence** means there are no comparable groups. **Changes** flags exclusions that change the least-conflicted set or leave no evidence. These results are descriptive. They do not measure probability, establish facts or assess people.

## Example exercise

In CID, select **Archive reconciliation**. Compare an outstanding transfer with a receipt recorded separately. Inspect the offer and the earlier exhibit registration. An offer alone cannot establish that a receipt exists elsewhere. Mark uncertain cells **Unclear** and identify the missing receipt in the information gap. Both revisions belong to the same file. Removing that group leaves no evidence unless an additional linked source is present.

Police starts with a desk-routing question. Defence starts with a relief equipment maintenance question. Use fictional data only.

## Access and checks

Analysts and publishers save permanent copies. Workspace readers and stewards can inspect saved copies. The server validates membership, focus revision, workspace version, source ownership and each rating. It reads source titles and revisions from the original artifacts. Each save has a command key and an audit event. Changes clear confirmation.

See the [API contract](openapi.yaml), [browser checks](verification/record-review.json), [restore rehearsal](verification/restore.json) and [assessment tests](../test/agency_assessments_test.rb). The browser scenario in [hypotheses.spec.ts](../e2e/hypotheses.spec.ts) uses an isolated test database.
