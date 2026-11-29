# Deterministic engine specification

All six engines are pure: the same inputs always produce the same output, they perform no I/O, and none invents a value for missing data. Kotlin implementations live in `domain/engine`; `03_WEB_VERSION/assets/js/engine.js` is a direct port. The 41 unit tests in `app/src/test/.../domain/engine/` pin their behaviour.

```mermaid
flowchart LR
    S[Validated snapshot] --> A[AqiEngine]
    S --> F[DataFreshnessEngine]
    S --> R[RecommendationEngine]
    S --> I[IndoorAirEngine]
    P[Profile] --> R
    P --> I
    S --> H[EnvironmentalInsightEngine]
    H -->|stored readings| T[Trends + observations]
    D[Distance + grid] --> E[EmissionCalculator]
    A --> UI
    F --> UI
    R --> UI
    I --> UI
    E --> UI
    T --> UI
```

## 1. AqiEngine

See `AQI_METHODOLOGY.md`. Produces `AqiAssessment(scale, value, categoryLabel, severity, dominantPollutant, subIndices, methodNote, missingInputs, averagingWindowHours, isProviderSupplied)`. The primary value is provider-supplied; breakpoint sub-indices are AERONEX estimates. CPCB refuses to return a value unless all seven inputs exist.

## 2. DataFreshnessEngine

```
reference = observedAt ?: retrievedAt
ageMinutes = max(0, (now - reference) / 60000)
```

Thresholds are in `AQI_METHODOLOGY.md`. Output `Freshness(state, ageMinutes, headline, detail, isCached, isStaleOrWorse)`. Unknown observation time → `UNKNOWN`, never `LIVE`. Cached data is prefixed "Offline · cached". The reason the refresh failed is appended to `detail`.

## 3. RecommendationEngine

Input: hourly points, optional profile, `now`, time zone, horizon (default 24 h).

For each future hour, compute a 0–100 score starting at 100 and applying fixed penalties:

| Signal | Penalty |
| --- | --- |
| Reported US AQI ≤50 / ≤100 / ≤150 / ≤200 / ≤300 / >300 | 0 / 12 / 28 / 45 / 65 / 85 |
| No AQI but modelled PM2.5 ≤12 / ≤35 / ≤55 / ≤125 / ≤225 / >225 | 0 / 12 / 28 / 45 / 65 / 85 |
| Temperature ≥38 °C / ≥34 °C / ≤2 °C / ≤8 °C | +12 / +6 / +10 / +4 |
| Precipitation probability ≥60% / ≥35% | +10 / +4 |
| Wind ≥45 / ≥30 km/h | +8 / +3 |
| Sensitive profile and AQI >50 | +8 |
| Outdoor work and AQI >100 | +4 |
| Frequent outdoor exercise (≥8 h/week) and AQI >100 | +5 |

Bands: ≥80 favourable, ≥62 reasonable, ≥45 caution, <45 higher exposure. Consecutive non-high-exposure hours form windows; gaps or high-exposure hours break a run; runs are capped at four hours and the list at three windows, sorted by score then start time. Each window carries cautions (AQI >100, PM2.5 >35, rain ≥50%, temperature ≥35 °C, sensitive profile).

The summary is relative: "more favourable", not "safe". With no hourly data or no qualifying window, the engine says so plainly.

## 4. IndoorAirEngine

Produces prioritised `IndoorGuidanceItem(category, title, body, rationale, confidence, priority)`. Confidence is either `General guidance` or `Estimate from outdoor model data`.

Key rules:

- Modelled outdoor PM2.5 >35 µg/m³ → close windows, with the lowest modelled outdoor hour offered as a ventilation opportunity (labelled estimate).
- PM2.5 ≤35 → a short 10–15 minute cross-ventilation exchange is reasonable.
- Ozone >100 µg/m³ → ventilate earlier in the day.
- NO₂ >40 µg/m³ → use extraction while cooking; otherwise general cooking ventilation guidance.
- Always include damp-wiping instead of dry sweeping, combustion-source safety (CO alarm, never run a generator indoors), HEPA/CADR guidance, and a note that a low-cost indoor sensor is the honest upgrade.
- Humidity outside 30–60% adds a specific item; missing humidity is not assumed dry or humid.
- Sensitive profile adds a symptom-led monitoring item.
- The result always includes a disclaimer: AERONEX does not measure indoor air and gives no medical advice.

Purifier sizing: `CADR ≈ area (m²) × ceiling height (m) × air changes per hour`, default height 2.7 m and 5 ACH. It is returned **only** when the user supplied a room area.

## 5. EmissionCalculator

Input: one-way distance, grid region, EV consumption (default 0.15 kWh/km), carpool occupants (min 2).

| Mode | Factor (g CO₂e / passenger-km unless noted) |
| --- | --- |
| Walk / cycle | 0 (propulsion only) |
| Local bus | 103 |
| Metro / light rail | 29 |
| National rail | 35 |
| Motorbike | 114 (vehicle-km, single rider) |
| Petrol car | 170 |
| Diesel car | 168 |
| EV | grid kg/kWh × 1000 × kWh/km |
| Carpool | 170 ÷ occupants |

Grid intensities: India 0.710, EU-27 0.253, UK 0.207, US 0.386, global average 0.480 kg CO₂e/kWh. Factors are DEFRA/BEIS 2023 unless noted.

Distance is clamped to 0–5000 km; negative and absurd values cannot silently produce a negative emission. Results are sorted ascending and the difference versus a petrol car is arithmetic. The disclaimer states that manufacturing, maintenance and infrastructure are excluded and that these are estimates, not measurements of a real trip.

## 6. EnvironmentalInsightEngine

Input: stored readings `(time, pollutant, value)`, `now`, window (24/72/168/720 hours). Readings outside the window are ignored; missing values are absent, not zero.

- A trend is emitted only with ≥4 samples for that pollutant. The window is split in half; change >10% → RISING, <−10% → FALLING, otherwise STABLE. Each trend has a human-readable statement and sample count.
- A guideline observation mentions the WHO 2021 PM2.5 24-hour guideline of 15 µg/m³ and explicitly says the value is a stored model value, not a station measurement.
- The highest relative concentration uses per-pollutant reference scales; it is descriptive.
- Coverage reports distinct hours and pollutants and repeats that gaps are gaps, never zeros.
- An empty window returns zero trends/observations with an explanatory `coverageNote`, never fabricated history.

## 7. Equivalence between platforms

| Kotlin | Web (`Aeronex.engine`) |
| --- | --- |
| `AqiEngine.primaryAssessment` | `primaryAssessment` |
| `DataFreshnessEngine.evaluate` | `freshness` |
| `RecommendationEngine.plan` | `plan` |
| `IndoorAirEngine.build` | `indoorGuidance` |
| `EmissionCalculator.compare` | `compareEmissions` |
| `EnvironmentalInsightEngine.analyse` | `analyseReadings` |

The web harness includes direct unit assertions for missing-value handling, empty plans and empty history so the two ports cannot silently drift in those critical behaviours.
