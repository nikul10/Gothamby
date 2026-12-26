# Hand over a shift

Open **Shift brief** in Police, CID or Defence. Use fictional training records only. Members see their own workspace. Analysts and publishers can add follow-ups. Readers and stewards can inspect the brief.

[Police](screens/shift-brief.png) · [CID](screens/shift-brief-cid.png) · [Defence](screens/shift-brief-defence.png) · [Phone view](screens/shift-brief-mobile.png)

Choose [Handovers](HANDOVERS.md) to prepare a shared brief with a named recipient and version history.

## Try a handover

1. In Police, open **Shift brief** and find **Community centre access request** in a fresh demo. Open the record to check the notes, or choose **Add follow-up** directly in the queue.
2. Enter “Confirm receiving desk”, choose yourself, review the local deadline and write a note. Save the record. The initial deadline is about four hours away. Valid deadlines must be in the future and within 90 days.
3. Return to **My work**. Accept the follow-up and add a note. Open the incident and assign a receiving desk if it still needs one. A desk assignment and personal responsibility are tracked separately.
4. Complete the follow-up with a note. Resolve the incident once work is done. In **Recent changes**, choose **Follow-ups** to review the steps and their authors.
5. Repeat with another analyst or publisher in the same workspace. Only the named owner can accept and then complete a task. The creator or a publisher can cancel or reassign it. A new assignment requires fresh acceptance, including a deadline change for the same owner.

A record can have one active follow-up. Earlier tasks remain in the revision history. Every change uses the existing workspace version, command key and audit trail. Reopen a stale edit after checking newer changes. Police resolution and CID closure require that the active follow-up be completed or cancelled. CID custody still requires separate receipt by the named recipient. Equipment service and follow-ups can be completed independently.

## Why records appear

| Workspace | What to review |
| --- | --- |
| Police | New reports, urgent intake and urgent incidents already assigned to a desk |
| CID | Custody offers awaiting your receipt, other pending transfers and open files with no registered exhibits |
| Defence | Relief equipment in service, with shorter jobs first at equal priority |

The queue also includes all active follow-ups in the loaded records. Unavailable owners and overdue tasks come first. Next come tasks due within an hour, urgent intake and personal receipts, followed by other urgent reports and transfers, then remaining follow-ups and routine reviews. Ties use the earliest deadline, shortest service estimate and oldest update. These rules suggest what to inspect. Every task and agency action requires a person to make the decision.

The register refreshes every 15 seconds while the page is active and shows up to 500 records, active follow-ups first and newest revisions first within each group. The four counts and search operate on those records. Record history shows up to 50 revisions.

## Read the activity chart

Choose 8 or 24 UTC hours or 7 UTC calendar days including the current partial interval. The agency color represents new records. The second color shows later revisions. Select a column to filter the timeline. Select it again to clear the filter. Expand an event for the note, author and resulting state. **Open current record** links to the latest revision when available in the register.

The chart counts all workspace revisions for the period. The timeline filters the newest 100 within it. An older interval may have counts but no visible detail. Activity refreshes every minute and after a change to the register version. Local deadlines are stored in UTC. The chart stays in UTC across devices.

## Private calendar file

In the training agencies, export access is off by default. An administrator can grant **Export reports** under **Workspace access** for the relevant membership. This is a general export permission. After a refresh, the current task owner can choose **Download .ics** on the current record. Each successful download generates an audit event.

The file contains a private, transparent calendar event at the deadline with a short ATLAS reference, event identifier and revision metadata. It omits names, titles, subjects, notes, locations and links. Import it into a suitable calendar. The private flag is a display hint. Protect the downloaded file and check calendar sharing. The event is a snapshot. Later reassignment, cancellation or completion does not update a previous import. There is no automatic alarm or external calendar connection.

## Research and verification

- The [W3C ActivityStreams vocabulary](https://github.com/w3c/activitystreams/blob/87818da907533b559fc641cbdd9eecc9184bbb22/activitystreams2.owl) informed the use of actors, activity types, source records, timestamps and explicit acceptance. ATLAS keeps these in its existing revision format within each workspace.
- The [iCalendar specification](https://www.rfc-editor.org/rfc/rfc5545) describes the event fields. We checked the [Mozilla ical.js implementation](https://github.com/mozilla-comm/ical.js/tree/e6b2e61930d819ff72a7e5b399d52c8b92131106/lib/ical) and parsed a generated event with it. The check verified UTC time, sequence, privacy class and omission of test text. No parser dependency or third-party service is required at runtime.
- Run `bin/check` for service, API and queue tests, `bin/e2e` for the Police handover, and `node test/agencies.mjs` against a running development demo for responsive layouts, chart selection and automated accessibility checks. Run `node test/shift-performance.mjs` with Node 24 to measure the queue calculation on synthetic files.
