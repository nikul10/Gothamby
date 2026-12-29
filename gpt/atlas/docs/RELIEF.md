# Shelter water continuity

In the Defence training workspace, open **Relief exercise**. Use fictional records only. This exercise estimates water volumes at one shelter. It cannot determine whether water is safe to drink or whether a shelter meets local requirements.

[Desktop example](screens/relief.png) · [Phone example](screens/relief-mobile.png)

Open the [Phase 11 stress lab](STRESS_LAB.md) to test backup power and extra starting stock across up to 25 different timing combinations.

## Try a disruption

1. Start with 480 people, 15 litres per person per day, 2,400 litres in a 6,000-litre tank and a 48-hour duration. These figures are examples for arithmetic practice. They carry no public health recommendation.
2. Set **Power outage (h)** to 16. Set a delivery of 1,500 litres due after 12 hours with a 14-hour delay. Select **Run comparison**.
3. Look for **First shortfall** at **+8 h**. Demand is 300 litres per hour. Starting stock covers eight complete hours. Hour 9 is the first hour with unmet demand. Production can resume at +16 h, and the delayed delivery arrives at +26 h.
4. Select a timeline event or use the slider and arrow keys. Compare the two end-of-hour tank levels. Red shading marks unmet demand in the disruption. An empty tank alone does not imply a shortage.
5. Open a water unit to see the exact register revision used. Try zero repair bays, run again and check which units remain unavailable.

## How the comparison works

The server starts both scenarios at the current UTC hour. **Display time zone** changes the labels and UTC offsets using browser time-zone data. A 24, 48 or 72-hour run counts elapsed hours even across daylight-saving changes. The interface uses English and litres.

Both scenarios use the latest revision of each Water unit in this Defence workspace. The exercise stops if more than 500 such units exist. Ready units start available. Dedicated bays take the shortest remaining jobs first. A repair finishing at +5 h makes its unit available for hour 6. With zero bays, units in service stay unavailable. Workshops have independent power. A production outage affects all available units equally.

The baseline has continuous power and one on-time delivery. The disruption starts with a power outage and shifts the delivery by the chosen delay. A delivery at or beyond the end of the exercise contributes nothing. At the start of each hour, the delivery enters storage and any excess spills. Production and stored water meet a constant demand, then the tank retains the balance up to its capacity. A later surplus cannot erase earlier unmet demand. The server calculates in 24ths of a litre and rounds displayed results to two decimal places.

## Review and history

Defence readers, stewards, analysts and publishers can run comparisons and inspect saved results. Analysts and publishers can add an exercise note, confirm review and select **Save exercise**. Changing the note or running a new comparison requires fresh confirmation. Recalculating a working comparison keeps the draft note in memory. A preview expires after ten minutes. If records change or the preview expires, rerun the comparison before saving.

**Exercise history** lists the latest 20 saved exercises. Saved records include the author, note, assumptions, equipment revisions and both hourly series. **Recalculate with current equipment** creates a working comparison using the saved inputs and today's register. It leaves the original exercise intact. Running or saving an exercise never changes the equipment register.

## Limits

The exercise assumes identical output per ready unit, steady demand and a single tank. It omits treatment quality, distribution constraints, weather, transport reliability and live telemetry. Use it for fictional humanitarian training only. National standards, security accreditation and operational readiness require independent validation.

## Reserve check

The hourly forecast groups consecutive hours of unmet demand. Select any gap to move the chart to its first hour. The reserve check works backwards through the disruption to find the smallest whole number of starting litres that meets every hour. At each step the required water after delivery has to fit in the tank. A large delivery cannot compensate for insufficient storage at that point. If the check fails, even a full starting tank leaves a shortage with that schedule.
