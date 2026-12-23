# Five-minute local walkthrough

Use generated data in this pilot. You need two separate browser profiles for the access comparison. The local password map is in `tmp/demo-development.json`. Role names become email addresses by appending `@example.invalid`. Do not share that file.

1. Sign in as analyst and explore Showcase. Look for 20 depots, 2,100 cartons and 18 mapped locations. Set the region to West for 550 cartons, then clear it. Try a minimum of 150 to see W15–W20 and four plotted locations. Use the bookmark button to save a live filter.
2. Switch to Sandbox. Choose **Import CSV** and the 20 warehouse example. Set **stock_cartons** to **inventory**. Publish, then inspect W08 to find the original malformed inspection date. Replaying the same batch leaves the warehouse count unchanged.
3. Search for W01. Open Depot 01 to check the source row, then follow S01 to the three invoices. Open the same workspace as a reader in another profile. Only I01 and I02 are visible there.
4. Clear filters and selection. In Graph, expand the shipment. In Map, reconcile the two unplotted depots against the coordinate table. The map is a local schematic.
5. Publish a report with all 20 depots. Download the PDF as the analyst. Import **Add W21** and compare the updated inventory of 2,310 with the frozen report of 2,100. Readers can inspect the HTML report in Reports. They cannot download its PDF.
6. As steward, open a warehouse and record a new count with a date and reason. Review the count history. A newly recorded count for an earlier date does not replace a later effective count.

Sandbox persists across restarts. The browser tests use an independent test database. They reset only the test Sandbox.

7. In the Sandbox, use Analysis as steward to review the W07 and W17 candidates. Choose approve and give a reason. The main inventory now has one fewer record. Add a combined note. Split the group and assign the note to W07. Both source records return.
8. In Analysis as analyst, choose Sources, search W01 and simulate a timeout. The local count and its citation stay available. Build the in-memory manifest and check reconnection. Discard it when done.
9. Create a dossier or a slide deck as analyst, cite a warehouse and request review. Use a separate publisher session to approve it. A reader can follow the presenter or pan the captured map locally. Start with Sandbox to keep the Showcase baseline intact.
