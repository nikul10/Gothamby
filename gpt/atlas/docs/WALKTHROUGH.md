# Five-minute local walkthrough

Use generated data in this pilot. You need two separate browser profiles for the access comparison. The local password map is in `tmp/demo-development.json`. Role names become email addresses by appending `@example.invalid`. Do not share that file.

1. Sign in as analyst and explore Showcase. Look for 20 depots, 2,100 cartons and 18 mapped locations. Select W01 in the network and follow S01 in the inspector. Use Ctrl+K or Cmd+K to find a record. Open Inventory. Set the region to West for 550 cartons, then clear it. Try a minimum of 150 to see W15–W20 and four plotted locations. Use the bookmark button to save a live filter.
2. Switch to Sandbox. Choose **Import CSV** and the 20 warehouse example. Set **stock_cartons** to **inventory**. Choose **Validate all rows**. Save a private mapping version to reuse it on matching files. Publish, then inspect W08 to find the original malformed inspection date. Replaying the same batch leaves the warehouse count unchanged.
3. Search for W01. Open Depot 01 to check the source row, then follow S01 to the three invoices. Open the same workspace as a reader in another profile. Only I01 and I02 are visible there.
4. Clear filters and selection. In Graph, expand the shipment. In Map, reconcile the two unplotted depots against the coordinate table. The map is a local schematic. Filter inspection month to Unknown and find W08. Restore all dates.
5. Select **Prepare report** with all 20 depots and **Submit snapshot for review**. In a separate publisher session, select Sandbox, open Reports, choose the revision marked **In review** and check the totals. Select **Approve snapshot**. Return to Reports as the analyst and open the published report to download the PDF. Import **Add W21** and compare the updated inventory of 2,310 with the frozen report of 2,100. Readers can inspect the HTML report in Reports. They cannot download its PDF.
6. As steward, open a warehouse and record a new count with a date and reason. Open **Compare historical counts**. Pick the stock date and the last day of evidence to include. Compare with the current reconstruction. Review the count history. A newly recorded count for an earlier date does not replace a later effective count.

Sandbox persists across restarts. The browser tests use an independent test database. They reset only the test Sandbox.

7. In the Sandbox, open Resolve as steward to review the W07 and W17 candidates. Choose approve and give a reason. The main inventory now has one fewer record. Add a combined note. Split the group and assign the note to W07. Both source records return.
8. As analyst, choose Source lookup, search W01 and simulate a timeout. The local count and its citation stay available. Build the in-memory manifest and check reconnection. Discard it when done.
9. Create a dossier or a slide deck as analyst, cite a warehouse and request review. Use a separate publisher session to approve it. Download the reviewed HTML from the publisher session. A reader can follow the presenter or pan the captured map locally. Choose Follow presenter again to recenter. Start with Sandbox to keep the Showcase baseline intact.

## Extended workflows

- In Explore, open **Relationship patterns**. Start at W01, select the outgoing dispatched link, then add the outgoing billed link. Run it. An analyst sees one shipment and three invoices. A reader sees two invoices. Save the analyst search under a private name. Opening it later checks the current permissions and data again.
- In Slides, add a scene and choose a map, a stock figure or both. Keep speaker notes private and check the briefing with **Preview as reader**. Use the arrow keys to step through scenes. Review changed sources before approving a publication.
- In Discussion, select the Dispatch channel and a source record. Attach a published report, dossier or deck. In the message, expand the attachment to see its revision and summary. Returning a publication to draft withdraws its associated preview.

- As steward in Sandbox, choose **Catalog**. Keep the warehouse type, use an unused key such as `capacity`, select integer and enter cartons as the unit. Preview the impact and publish. In Inventory, open W01, choose **Set capacity** and record a value with its source. A second entry retains the earlier value under **Value history**. To stop future changes, preview and publish the retire operation for the same key.
- As analyst, open **Documents** and create a dossier. Under **Add document block**, insert a heading and a paragraph. Edit the heading and wait for **Block saved**. An independent edit to the paragraph is preserved. Conflicting changes to one block show the saved version alongside the unsent draft.
- In **Inbox**, create a high priority stock watch. A later stock change can trigger entry, update or exit. Assign an unread alert to a permitted workspace colleague. The receiving job checks both memberships and their grant versions. It excludes the original private watch title.
