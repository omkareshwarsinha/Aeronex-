# AQI methodology and data provenance

## 1. The problem being solved honestly

An Air Quality Index is not just a formula applied to a number. It is defined over **fixed averaging windows at monitoring stations**: 24-hour averages for particulate matter, 8-hour for ozone and carbon monoxide, 1-hour for NO₂ and SO₂. The active AERONEX provider, Open-Meteo, supplies **modelled hourly concentrations** and a **modelled AQI value**. It does not supply a station measurement.

Therefore AERONEX keeps two distinct concepts:

1. **Headline index** — the value returned by Open-Meteo (`us_aqi` or `european_aqi`), validated and labelled **modelled**. This is what the gauge shows.
2. **AERONEX breakpoint estimate** — published breakpoint tables applied to modelled concentrations by our own engine. Used for the dominant-pollutant label, planner scoring, comparisons and unit tests. Never shown as an official station AQI.

```mermaid
flowchart TD
    M[Modelled hourly concentrations] --> P[Provider-computed AQI\nus_aqi / european_aqi]
    M --> B[AERONEX breakpoint tables]
    P --> H[Headline gauge\n'Modelled · not a station reading']
    B --> S[Sub-indices]
    S --> D[Dominant pollutant]
    S --> R[Planner / insights]
    M -.->|NH3 missing| C[CPCB unavailable]
```

## 2. US EPA breakpoints

Implemented in `AqiEngine.usEpaSubIndices` (Kotlin) and `engine.usEpaSubIndices` (web). Linear interpolation inside each band; the index is the **maximum** sub-index across pollutants.

Concentration bands (µg/m³ unless noted):

| Pollutant | Averaging assumption | Conversion | Index bands (C low–high → I low–high) |
| --- | --- | --- | --- |
| PM2.5 | 24 h | truncate to 0.1 | 0–9→0–50; 9.1–35.4→51–100; 35.5–55.4→101–150; 55.5–125.4→151–200; 125.5–225.4→201–300; 225.5–325.4→301–500 |
| PM10 | 24 h | truncate to integer | 0–54→0–50; 55–154→51–100; 155–254→101–150; 255–354→151–200; 355–424→201–300; 425–604→301–500 |
| O₃ | 8 h / 1 h | µg/m³ ÷ 1960 → ppm, truncate to 0.001 | 8 h: 0–0.054→0–50; 0.055–0.070→51–100; 0.071–0.085→101–150; 0.086–0.105→151–200; 0.106–0.200→201–300. 1 h: 0.125–0.164→101–150; 0.165–0.204→151–200; 0.205–0.404→201–300; 0.405–0.604→301–500. The larger applicable sub-index is used. |
| NO₂ | 1 h | µg/m³ ÷ 1.88 → ppb, truncate to integer | 0–53→0–50; 54–100→51–100; 101–360→101–150; 361–649→151–200; 650–1249→201–300; 1250–2049→301–500 |
| SO₂ | 1 h | µg/m³ ÷ 2.62 → ppb, truncate to integer | 0–35→0–50; 36–75→51–100; 76–185→101–150; 186–304→151–200; 305–604→201–300; 605–1004→301–500 |
| CO | 8 h | µg/m³ ÷ 1145 → ppm, truncate to 0.1 | 0–4.4→0–50; 4.5–9.4→51–100; 9.5–12.4→101–150; 12.5–15.4→151–200; 15.5–30.4→201–300; 30.5–50.4→301–500 |

Category mapping: 0–50 Good, 51–100 Moderate, 101–150 Unhealthy for sensitive groups, 151–200 Unhealthy, 201–300 Very unhealthy, 301–500 Hazardous.

The 2024 PM2.5 revision is used (9.0/35.4 breakpoints). Unit conversions assume 25 °C and 1013 hPa.

**Missing inputs:** a pollutant with no value contributes no sub-index and is listed in `missingInputs`. A missing value is never zero and never produces a sub-index of 0. If no pollutant has a usable value, the assessment value is `null` and the category is "Unavailable".

## 3. European AQI

The European index from Open-Meteo is a provider-supplied modelled value. Categories used in the UI: ≤20 Good, ≤40 Fair, ≤60 Moderate, ≤80 Poor, ≤100 Very poor, >100 Extremely poor. The gauge maximum changes to 150 when this scale is active. The estimated US sub-indices are still shown in the breakdown, clearly described as estimates.

## 4. CPCB AQI (India) — deliberately unavailable

`AqiEngine.cpcbEstimate` is fully implemented and unit-tested with all seven required pollutants and their official breakpoints:

| Pollutant | Averaging | Breakpoints (index 0–50 / 51–100 / 101–200 / 201–300 / 301–400 / 401–500) |
| --- | --- | --- |
| PM2.5 | 24 h | 0–30 / 31–60 / 61–90 / 91–120 / 121–250 / 251–500 |
| PM10 | 24 h | 0–50 / 51–100 / 101–250 / 251–350 / 351–430 / 431–600 |
| NO₂ | 24 h | 0–40 / 41–80 / 81–180 / 181–280 / 281–400 / 401–600 |
| SO₂ | 24 h | 0–40 / 41–80 / 81–380 / 381–800 / 801–1600 / 1601–2000 |
| CO | 8 h, mg/m³ | 0–1 / 1.1–2 / 2.1–10 / 10.1–17 / 17.1–34 / 34.1–50 |
| O₃ | 8 h | 0–50 / 51–100 / 101–168 / 169–208 / 209–748 / 749–1000 |
| NH₃ | 24 h | 0–200 / 201–400 / 401–800 / 801–1200 / 1201–1800 / 1801–2400 |

CPCB requires the maximum sub-index over **all seven**, plus a two-pollutant rule that prevents a result better than "Poor" when both PM2.5 and PM10 exceed 100. Open-Meteo does **not** provide NH₃. The engine therefore returns:

```
scale = CPCB, value = null, category = "Unavailable",
methodNote = "CPCB AQI needs all seven pollutants. Missing: NH₃. A partial CPCB index is not shown."
```

The Settings screen shows the CPCB radio button disabled with the reason. No screen ever displays a computed CPCB number from the active provider. If a station provider is enabled later, the same engine can produce a valid CPCB value without a UI change.

## 5. Label rules enforced in code

| Situation | Required label | Where enforced |
| --- | --- | --- |
| Provider returns `us_aqi` | "Modelled · US AQI supplied by Open-Meteo" | `AqiEngine.primaryAssessment`, `engine.primaryAssessment` |
| Provider returns `european_aqi` | "Modelled · European AQI supplied by Open-Meteo" | same |
| Only concentrations available | "AERONEX estimate: breakpoints applied to modelled concentrations" | `usEpaEstimate` |
| NH₃ missing for CPCB | "Unavailable — missing NH₃" | `cpcbEstimate` |
| Request failed, local copy shown | "Offline · cached …" with the stale reason | `DataFreshnessEngine`, `engine.freshness` |
| Observation time absent | "Observation time unknown", never "Live" | freshness engines |
| Value missing or invalid | "Not returned by the provider for this hour" | mapper + UI cards |

## 6. Freshness thresholds

| Data type | Live | Recent | Stale | Expired |
| --- | --- | --- | --- | --- |
| Modelled current | ≤90 min | ≤6 h | ≤24 h | >24 h |
| Station observation | ≤15 min | ≤1 h | ≤3 h | >3 h |

Station thresholds are stricter because a "station reading" retrieved days ago is not a current observation. `UNKNOWN` is used when no observation timestamp exists. Cached data is always prefixed "Offline · cached" and is never presented as a successful live refresh.

## 7. Comparative guideline used in insights

The insight engine references the **WHO 2021 24-hour PM2.5 guideline of 15 µg/m³** and says explicitly that the stored value is a model value, not a station measurement. It describes rather than diagnoses: no health verdict, no medical advice.
