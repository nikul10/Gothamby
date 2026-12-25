# Field review

Open **Police**, **CID** or **Defence**, sign in as the demo analyst and choose **Field review**. See the [desktop](screens/field-review.png) and [phone](screens/field-review-mobile.png) layouts. Use synthetic training material only.

## Try the built-in flight

1. Press **Play replay**. The time slider controls the silent 30-second aerial simulation and the position marker. Change speed or step forward and back by one second. The sample is an original rendering of the same fictional relief campus as the map.
2. Drag to pan, use the rotate buttons, adjust tilt, or choose **Top view**. The arrow keys pan the focused map. Plus and minus adjust zoom. **Layers** controls labels, buildings and the flight path. Choose the ruler and click two positions for the estimated ground distance. Use **Reset map** to restore the view.
3. Select **Analyze video**. Review the cuts near 11 and 21 seconds, the underexposed interval near 15.5 seconds and the return to normal exposure near 17 seconds. Select a flagged thumbnail to seek. Switch to **All frames** to see all samples. Scanning runs independently of playback and can be cancelled.
4. Select **Add observation** on a paused frame. Choose an open incident, case or equipment record, select a category, write a note and save. **Back to workspace** returns to your agency. Open the record to find the new revision and choose **Replay observation**. This leaves the desk, custody holder, transfer request and service state intact.
5. Readers and stewards can inspect material. Analysts and publishers can save observations. Resolved incidents and closed files cannot receive new observations. The record selector and history use the [existing pilot limits](WORKSPACES.md#pilot-boundaries).

## Bring a fictional survey

Use **Load survey** and select either or both files. Loading replaces both layers and clears the synthetic video. Choose **Open video** to pair a browser-decodable MP4 or WebM. An existing local recording stays loaded when changing survey layers. **Reset demo** restores the built-in example.

- [Example flight CSV](../public/example-flight.csv) has the exact header `seconds,longitude,latitude,relative_m,battery_pct`. Use simple decimal fields, 2 to 20,000 rows, increasing seconds beginning at zero, at most 4 hours, relative heights from −500 to 3,000 metres, and battery percentages from 0 to 100. Positions interpolate between samples up to 5 seconds apart. Longer gaps have no position marker or connecting line and contribute no distance. The battery notice records the first reading at or below 20%.
- [Example map](../public/example-site.geojson) uses a WGS84 FeatureCollection. Supported geometry includes points, lines and closed single-ring polygons. Use decimal longitude then latitude. Polygon property `height_m` extrudes a footprint by 0 to 500 metres. Point and polygon labels use `name`. Extra coordinate altitude is ignored. Limit both files to 2 MiB each, 600 map features and 25,000 total coordinates.
- Enter the flight second corresponding to the first video frame. For example, if the video starts 7 seconds after the flight log, enter 7. Without a video the slider runs on flight time. No automatic clock alignment or camera geolocation is inferred.
- The renderer uses an orthographic 3D projection with local east and north distances on a flat ground plane. Longitude scale uses the cosine of the centre latitude. Data must fit within 30 km along each axis, between 80° south and 80° north and away from the antimeridian. Ground measurements are approximate. There is no terrain model, satellite feed, external tile request or navigation function.

## Video and saved notes

Local playback accepts seekable recordings up to 2 GiB and 4 hours, subject to browser codec support. Video analysis samples up to 120 frames at 128 × 72. The graph reports average weighted RGB brightness, the average absolute pixel brightness change and changes in a 12-bin edge orientation histogram. The edge comparison uses green-channel gradients. A light level at or below 10% or at or above 93% is flagged. A pixel change of at least 12% and 1.6 times the median, or an edge shift of at least 10% and three times the median with at least 5% pixel change, is flagged for review. Adjacent flags of the same type are grouped.

Brief events can occur between samples. Pans, focus changes and lighting can trigger false positives. The detector does not identify people or infer what happened. Review the source and write your own observation.

For a local file up to 128 MiB the browser computes a SHA-256 reference. When reopening the note, select the original file. A matching reference jumps to the saved timestamp. A mismatched reference displays a warning. Larger files support local review without saved notes. This comparison checks byte equality with a client-supplied reference. The server cannot establish the recording's origin or verify its contents.

`POST /api/v1/agency/{id}` with operation `Video observation` accepts the source reference, integer milliseconds, category and reviewer note. The current membership, role, record state, workspace revision and command key are checked. Saving appends a revision and an audit event. The reference, timestamp and note become visible to authorized members. Imported maps, tracks, frames, camera previews, video files and device packets stay in the tab. Reopen local layers separately when reviewing a note.

## Hardware and research

Use HTTPS or localhost and a supported desktop Chromium browser. Devices belong to the machine running that browser. A browser on the Cloud desktop cannot see a USB receiver plugged into your Mac. No API keys are needed for this exercise.

| Capability | Source reviewed | Pilot implementation |
| --- | --- | --- |
| Serial connection | [Web Serial explainer](https://github.com/WICG/serial/blob/410b3a96f1a0be274d971f56adbe01797762aad9/EXPLAINER.md) | Choose **Drone link**, select the receiver's baud rate, then **Connect USB**. Pick the dedicated bench receiver in the browser prompt. Disconnect or close the panel to release the reader. |
| Health telemetry | [MAVLink common definitions](https://github.com/mavlink/mavlink/blob/7f40b8ce41941cd35f0b58075f7d5121e637dfb0/message_definitions/v1.0/common.xml) and [generated reference headers](https://github.com/mavlink/c_library_v2/tree/a93e707bb494387c504e4071216717d59deb4bec) | The receiver must already stream unsigned MAVLink 1 or 2 HEARTBEAT and SYS_STATUS packets. ATLAS reads the first supported system and component, checks frame checksums and displays battery, voltage, CPU load and reported link loss. Values expire after 5 seconds. |
| Video capture | [Media Capture and Streams](https://github.com/w3c/mediacapture-main/blob/a4907e28c70fcfdd766a8de2c057c2b445c2e570/getusermedia.html) | **Start camera** requests permission for a video input, including compatible USB capture cards. After granting permission, stop the preview to select another input. No microphone access, recording, live inference or RTSP relay. |
| Map import | [GeoJSON coordinate and ring definitions](https://github.com/geojson/geojson-spec/blob/00f4103c2df162eed79e05880ad3089475b572c2/geojson-spec-draft.rst) | A restricted local subset allows offline viewing with no paid provider. |

The link sends no flight commands. A checksum cannot authenticate the source. The monitor skips signed frames and cannot validate signatures. Keep signing enabled on any secured device. Use an isolated test receiver or simulator for this pilot. The panel is separate from recorded replay. No vendor cloud connection or real aircraft was tested.

## Reproduce the checks

Run `npm test`, `bin/check` and `bin/e2e` from the app directory. With the development app running, `node test/field.mjs` exercises desktop and phone layouts, the flight import, the scan, a simulated serial device, stale readings and Chromium's test camera. Run `node test/field-performance.mjs` for a synthetic parsing and lookup benchmark on Node 24. The [run report](verification/field-review.json) captures one machine's timing. Serial packet fixtures were generated using the MAVLink C reference headers. `node bin/field-film.mjs` rebuilds the silent demonstration clip with Chromium and FFmpeg. Only the synthetic demo clip and examples belong in public assets.

Before any field deployment, test the exact receiver and video input on an isolated bench, assess permissions and data retention with the agency, and validate timing and detector quality against a separate labelled test set. Any future provider connection needs an identified model, supported API and authorized test account.
