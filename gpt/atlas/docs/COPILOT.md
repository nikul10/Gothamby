# ATLAS AI Copilot · Phase 1

Choose Police, CID or Defence and sign in with an active training membership. Open **AI Copilot** beside **Shift brief**. The same tabs are available to analysts, publishers, readers and stewards. Each request uses the signed-in workspace. The system has no access to live agency sources.

[Copilot](screens/copilot.png) · [Phone view](screens/copilot-mobile.png) · [Defence answer](screens/copilot-defence.png) · [CID citation](screens/copilot-citation.png) · [Search](screens/universal-search.png) · [Document review](screens/document-review.png)

## Ask Copilot

Try a suggested question or enter your own wording. Each report shows its scope, calculation time in UTC, total and source list. Select a source to inspect the exact revision used. **Open current record** takes you to the current register entry when it is loaded. Choose **Explore current connections** on a record or linked document to open the [knowledge graph, timeline and reports](RECORD_REVIEW.md) for the current record. Review current details before taking action.

| Workspace | Example question | What the report counts |
| --- | --- | --- |
| Police | Which complaints have been waiting for more than 48 hours? | New reports registered before the cutoff, even if later notes were added |
| Police | Show open urgent incidents | Urgent reports that have yet to be resolved |
| CID | Which case files have incomplete evidence documentation? | Open files with zero registered exhibits. Check whether any exhibits are expected. |
| CID | Pending custody transfers | Files with at least one pending offer. Several offers on one file count once. |
| Defence | Which equipment needs maintenance? | Units currently in service and total estimated workshop hours |
| Defence | Which relief units are available? | Units marked ready |
| All three | Today’s shift summary | New agency records and updates since midnight UTC. Document additions are separate. |
| All three | My follow-ups | Active tasks assigned to the current membership |
| All three | Follow-ups due in the next 24 hours | Active tasks with a deadline from now through 24 hours ahead |
| All three | Overdue follow-ups | Active tasks that have passed their deadline |
| All three | Video observations | Individual video notes across record history |

Police supports positive whole-hour or whole-day thresholds for first assignment waits. “At least” includes the cutoff. “Over”, “more than” and “longer than” exclude it. The measurement uses registration time. The report does not measure emergency response times.

### What the AI does

A small local nearest-neighbor classifier compares English question terms against labeled examples for the current agency. It uses inverse document frequency weights, cosine similarity, a minimum match score and separation from competing intents. It can select only predefined read-only reports. Counts and evidence come from PostgreSQL. No provider key, remote language model or generative answer service is involved.

Unknown or ambiguous questions fall back to keyword matches or an unsupported message. For questions such as “When is the replacement valve due?”, Copilot can quote a complete matching sentence from a reviewed document and link to the page. It looks for at least two meaningful terms in the same sentence, within the first ten matching sources. A quote is source material, including any mistakes or instructions in the original. Review it in context. The model cannot authorize actions, execute document instructions, infer missing evidence or predict future events.

## Universal search

Choose **Universal search** and try `ARC-014` in CID, `Community` in Police or `generator` in Defence. Try a record ID, desk, reference, exhibit description, follow-up title or text from a video note. Use up to 12 space-separated terms within 200 characters. Use double quotes to keep a phrase together. Choose **All terms** to require every term within one source or **Any term** to match alternatives. **From UTC** and **Through UTC** include both selected dates and refer to the revision timestamp. Matching ignores case and accepts partial words.

- **All sources** includes authorized agency revisions and reviewed documents. A record can appear more than once.
- **Current records** limits matches to the newest revision in each record stream.
- **Past revisions** looks through older states, including revisions outside the 50 shown in the record drawer.
- **Video notes** narrows results to recorded observations.
- **Documents** searches reviewed titles and text. An empty search here browses the library.

Results are ordered newest first, ten per page. Counts and results can change as the register updates. Search goes beyond the 500-record register view. A historic citation remains readable when the current record is outside that view. Recent questions are kept in the open Copilot view and can be cleared. No query history is saved by this feature.

## Document intelligence

1. Select **Document intelligence**. Use **Try sample**, paste plain text or choose a fictional file. Replacing the file, leaving the tab or reloading discards the unsaved draft.
2. Review the title and each page. Edit extraction errors. Verify suggested references, date strings, frequent terms and verbatim passages against the original. They are hints. Date detection does not validate calendar dates.
3. Optionally select a record to pin its current revision. Recheck the selection after any change.
4. If sharing is appropriate, confirm review and choose **Save reviewed document**. This is a persistent workspace entry visible to authorized members. Analysts and publishers can save. Readers and stewards can use the local preview.
5. Open the document under **Browse documents**, inspect its page text and follow any linked source. In Defence, save the sample and try “When is the replacement valve due?” under **Ask Copilot**.

PDF.js extracts embedded PDF text. Tesseract.js runs English OCR on PNGs, JPEGs and PDF pages with no embedded text. Mixed pages with some embedded text can omit text inside images. Handwriting, tables, unusual fonts and blurry scans may give incorrect results. Use a recent browser with WebAssembly. Unlocked PDFs, PNG, JPEG and UTF-8 TXT are supported. Limits are 10 MiB per file, 12 pages, 60,000 characters and 12 megapixels for standalone images. Standalone images are also limited to 10,000 pixels per side.

The file stays on the device. OCR workers and English language data load from the ATLAS host. Only the reviewed title, text pages, extraction format and optional revision link are sent for document storage. Saving uses the existing workspace version, command key and audit trail. Text changes require a fresh acknowledgment. ATLAS stores a transcript and offers no original-file preservation or evidence certification. Use fictional data only.

## Technical references and verification

- [PDF.js](https://github.com/mozilla/pdf.js) and [Tesseract.js](https://github.com/naptha/tesseract.js) are pinned in the npm lockfile. The Vite build bundles local worker assets and the language data.
- [API contract](openapi.yaml) covers discovery, revision lookup and document submission. Search uses a POST body so questions stay out of URLs. Questions and document text are filtered from Rails parameter logs.
- Run `bin/check` and `bin/e2e` for automated checks. Run `node test/copilot.mjs` against the development training server for local extraction fixtures, browser network checks, workspace switches, citations and automated accessibility checks. The development check saves no training records.
