# Phase 6 · Briefing studio

Open **Alerts → Briefing studio** in Police, CID or Defence. The same button is available in Shift brief, Handovers and Readiness planner. Use fictional records only. These slides support training and administrative review.

[Police editor](screens/studio-police.png) · [CID tablet](screens/studio-cid.png) · [Defence phone](screens/studio-mobile.png)

## Prepare a briefing

1. As an analyst or publisher, choose **Create briefing** on a decision in Readiness planner to start with its charts. To build a deck from scratch, choose **New briefing** in the studio. Set a title, a slide heading and the audience text. Speaker notes are shared with workspace editors. Keep information intended only for editors out of the visible text.
2. For charts, save a comparison in [Readiness planner](READINESS.md). Select it under **Saved decision**. This pins the decision ID, date and estimates for the briefing. A later change in the queue leaves that decision unchanged. Recalculate and save a new decision to update a chart.
3. Choose **Statement**, **Plan comparison** or **Delay test** to add slides. The delay test shows the effects of a 25% increase in each task duration. Older decisions without stress figures require recalculation first. Use the arrows beside the slide type to reorder the slides. Each deck supports up to 12.
4. Inspect **Audience preview**. Choose **Save draft** before leaving the editor. Unsaved edits live only on this screen. A failed concurrent save leaves a separate-copy option so another editor's work survives.
5. Ask a second editor to open the draft and use **Add comment** on a slide. Feedback attaches to the slide number on that exact revision. A new revision starts with no comments. Open the earlier version to see its feedback or copy it into a separate briefing.

[View a briefing created from a saved decision](screens/briefing-template.png)

## Publish and present

Only a publisher can release the latest saved draft. Review the full audience content and confirm the checkbox. **Publish briefing** creates a new immutable revision. A later draft leaves the previous publication accessible to readers.

Choose **Present** on a published version. A publisher selects **Share this slide** to set a common position. Audience members on the same publication can opt into **Follow presenter**. Local navigation leaves follow mode without changing another person's view. Positions refresh every three seconds. Choose **End sharing** to clear the position, or let it expire after 15 minutes. Closing the preview alone leaves the last shared position available until expiry.

[Audience view on desktop](screens/briefing-audience.png) · [Audience view on a phone](screens/briefing-phone.png)

| Permission | Reader or steward | Analyst | Publisher |
| --- | --- | --- | --- |
| Read published slides and follow a shared position | Yes | Yes | Yes |
| Read and edit drafts, notes and revision feedback | No | Yes | Yes |
| Publish or share a position | No | No | Yes |
| Download a published version | Export grant required | Export grant required | Export grant required |

**Download HTML** creates a standalone, printable document with headings and tables. The server checks the workspace and export grant, records the released revision and omits speaker notes, comments and decision rationale. The exported file is a local copy. Revoking workspace access prevents new downloads and cannot recall existing copies.

The library shows 12 results per page. **Current versions** shows the newest version you may read per briefing. **Latest publications** keeps released slides visible even if a newer draft exists. **All revisions** includes earlier versions. Editors can also filter to current drafts. Search matches literal text in the briefing title, slide headings and audience text. Speaker notes and feedback are excluded.

**Compare revisions** shows changes to the title, publication status, pinned decision and each slide position. A reorder appears as changes at the affected positions. Editors can also review changed speaker notes. The revision selector lists the latest 30 accessible versions and the selected revision. Use the library history to open older versions. The latest 50 comments are available per revision. Alerts, source files and live operational feeds are outside the slide data. The chart source is always a frozen training decision.

## Turn a slide into an action

On a current publication, choose **Create action**. The [Action tracker](ACTIONS.md) pins the slide, owner and deadline. Work reports and review comments stay in the tracker.

## Verification

- Run `bin/check` for service, permission, contract and frontend checks. Run `bin/e2e` for the analyst, publisher and reader workflow.
- With development fixtures running, `node test/briefings.mjs` checks the editor and audience preview in three workspaces without saving. See the [browser audit](verification/briefings.json).
- Run `RAILS_ENV=test bin/rails runner test/briefing_load.rb` in the Rails container with seeded test data. The [load sample](verification/briefing-load.json) covers five reads of a full library page, a 12-slide revision with 30 versions and 50 comments, and its shared position. It measures database access and serialization. HTTP transport and browser rendering are excluded.
