# Phase 11 · Shelter water stress lab

Open **Defence → Relief exercise** and select **Stress lab**. The lab tests one fictional shelter against multiple combinations of power outage duration and delivery delay. Each cell compares the same people, equipment, repair schedule and expected delivery with and without the selected safeguards.

[Desktop example](screens/stress.png) · [Phone example](screens/stress-mobile.png) · [Hourly forecast and reserve check](RELIEF.md)

## Reproduce the example

1. Start a 48-hour exercise with 480 people at 15 litres each per day. Use a 6,000-litre tank, 2,400 litres of starting stock, 75 litres per unit per hour and two repair bays.
2. Set a delivery of 1,500 litres due after 12 hours. Set the power outage to 16 hours and the delivery delay to 14 hours.
3. Enter 6 hours of backup power, 300 litres of extra stock and a timing step of 6 hours. Select **Run comparison**, then **Stress lab**.
4. Toggle **Original** and **With safeguards**. Select the 16-hour outage and 14-hour delay, or choose **Exercise timing** to return to that combination. The two strips show each shortage interval, total unmet demand and unused overflow.
5. Choose **Largest remaining shortfall** to inspect the combination with the greatest unmet volume after safeguards. If several cases tie, this opens the first in row order. The button is disabled when all cases are covered.

The illustration uses three ready filters and two more returning at +2 and +5 hours. The selected example changes from 8 hours short and 2,400 litres unmet to 2 hours short and 375 litres unmet. The safeguards fully cover 11 of the 25 cases, up from 5. Results change with the equipment register. The example values are fictional training inputs.

## Read the comparison

- **Rows** vary the duration of the initial power outage. **Columns** vary delay beyond the original delivery time. The number in each cell counts hours with any unmet demand. A zero means demand was met throughout.
- The lab tests two steps on each side of the chosen timing. Steps can be 2, 4, 6 or 12 hours. Times are bounded by zero and the end of the forecast. Delivery delay is bounded by the time left after the scheduled arrival. A delivery exactly at the end contributes nothing.
- If the original timing exceeds the forecast, the sweep starts from the effective boundary. Repeated timings collapse into one entry. When there is no delivery or it is already due outside the window, only the zero-delay column remains.
- Each case has equal weight in the displayed counts. The grid samples selected timings and provides no probability estimate. The worst displayed case only covers these combinations.
- Extra stock starts in the same tank. Starting stock plus extra stock must fit. Backup power runs from the beginning of the outage for the chosen duration or until power returns. The model assumes full output from ready units on backup. It does not model battery or fuel constraints. Workshop repairs proceed independently.
- The **Hourly forecast** and its reserve check keep the original assumptions. Use zero backup and zero extra stock to check that both grids match. To isolate one safeguard, set the other to zero.

## Review and storage

Only authorized Defence workspace members can open this tool. Analysts and publishers can review the full comparison, add a note and save it alongside the hourly exercise. The server regenerates results from the signed preview and pinned workspace version. Switching the selected cell or display time zone only changes the view. Editing inputs requires a new run and fresh confirmation.

Saved results include every tested timing, shortage hours, unmet volume, overflow and the affected hour indices for each case. Readers can inspect both versions. An older exercise without a grid retains its original forecast. **Recalculate with current equipment** creates a new working comparison.

Use fictional data only. This simulation cannot certify water safety, actual emergency capacity or compliance with local standards.
