# AERONEX: Environmental intelligence without invented certainty

*OmniIntell Labs — technical article*

## Abstract

AERONEX is a two-platform environmental intelligence product: a native Kotlin/Android application and a dependency-free static web site. It combines key-free Open-Meteo model data with six deterministic domain engines to produce current-condition explanations, lower-exposure planning windows, indoor guidance, travel-emission comparisons and local historical insights. Its defining design constraint is provenance: model output is never presented as station data, missing values are never converted to zero, and the assistant refuses to answer when it has no verified snapshot. This article describes the architecture, the numerical methods, the offline model and the verification actually performed.

## 1. Why build another air-quality app

Most air-quality interfaces show a single index and leave the user to guess what it means. Three failure modes are common:

1. **Provenance collapse** — a modelled value is displayed as if it came from a monitoring station.
2. **Zero-imputation** — a missing pollutant is rendered as 0, which is both a valid-looking and dangerously reassuring number.
3. **Synthetic intelligence** — a "chat assistant" produces plausible text unrelated to any loaded data.

AERONEX was designed to make those failures structurally difficult. The architecture separates validated data, computed estimates and presentation labels; the engines treat `null` as first-class; the assistant is a rule engine with an explicit context boundary.

## 2. System architecture

```mermaid
flowchart LR
    User --> Client["Native Android client\nor static web client"]
    Client --> OM["Open-Meteo Air Quality\nWeather, Geocoding"]
    Client -.-> OAQ["OpenAQ station provider\nDISABLED — needs key"]
    Client --> Store[("On-device storage\nRoom/DataStore or localStorage")]
    Client --> Engines["6 deterministic engines"]
    Engines --> UI["5 destinations + modals"]
```

There is no backend. The Android client uses MVVM with ViewBinding, XML layouts, Coroutines, StateFlow/LiveData, Retrofit/OkHttp, Room, DataStore, WorkManager and Jetpack Navigation. The web client uses classic scripts loaded in a fixed order, three CSS files and a global `Aeronex` namespace — deliberately no bundler, so a judge can upload the folder to any static host and see the same product.

```mermaid
flowchart TD
    UI[UI: 8 fragments / 5 web views] --> VM[ViewModels]
    VM --> D[Domain: 6 pure engines + AIProvider]
    D --> R[Repositories]
    R --> Remote[Retrofit provider / fetch API]
    R --> Local[Room + DataStore / localStorage]
    Work[WorkManager] --> R
```

## 3. Data ingestion and validation

Open-Meteo returns local wall-clock ISO timestamps plus an IANA time zone. Android converts these with `LocalDateTime` + `ZoneId`; the web client implements `zonedTimeToEpoch` using `Intl.DateTimeFormat` offset resolution twice so daylight-saving transitions behave correctly.

The mapper is the trust boundary. It rejects negative, NaN, infinite and absurd concentrations, rejects AQI outside 0–500, truncates hourly arrays to the time axis instead of padding them, and treats an empty payload as an error. A subtle JavaScript trap — `Number(null) === 0` — was found during testing and fixed with an explicit null guard; this matters because the app's central promise is that missing is not zero.

```mermaid
sequenceDiagram
    participant UI
    participant Repo
    participant API
    participant Cache
    UI->>Repo: load(place)
    Repo->>API: fetch snapshot
    alt success
        API-->>Repo: validated payload
        Repo->>Cache: snapshot + per-pollutant readings
        Repo-->>UI: fresh snapshot
    else failure
        Repo->>Cache: last snapshot
        Repo-->>UI: cached copy, fromCache=true, reason included
    end
```

## 4. Numerical methods

### 4.1 Two kinds of AQI

The app distinguishes the **provider-supplied index** from **AERONEX breakpoint estimates**:

- The gauge shows Open-Meteo's modelled US AQI (or European AQI if selected), validated and labelled "modelled".
- `AqiEngine.usEpaSubIndices` applies the 2024 US EPA breakpoint tables to modelled concentrations: PM2.5 (0–9 → 0–50, 9.1–35.4 → 51–100, …), PM10, O₃ with µg/m³→ppm conversion (÷1960) and the max of 8 h/1 h sub-indices, NO₂ (÷1.88 to ppb), SO₂ (÷2.62 to ppb) and CO (÷1145 to ppm). The largest sub-index determines the dominant pollutant. These estimates drive planning and explanations and are explicitly not called an official station AQI.

CPCB AQI requires all seven pollutants including NH₃. Open-Meteo does not supply NH₃, so `cpcbEstimate` returns `value = null` with a message naming the missing input. The full CPCB tables and a two-pollutant rule are implemented and tested so a future station provider can enable it safely — the UI never displays a fabricated CPCB value.

### 4.2 Freshness

`DataFreshnessEngine` classifies data as LIVE, RECENT, STALE, EXPIRED or UNKNOWN, with stricter thresholds for station observations than for modelled output. Missing observation time yields UNKNOWN, never LIVE. Cached values are prefixed "Offline · cached" and carry the failure reason.

### 4.3 Planner

Each hourly point is scored from 100 downward using fixed penalties from modelled AQI or PM2.5, temperature, precipitation probability, wind and self-reported profile flags. Consecutive acceptable hours form windows (max four hours, max three suggestions) with explicit cautions. The output language is relative — "more favourable" — never "safe".

### 4.4 Indoor, emissions and insights

Indoor guidance is evidence-informed general advice, upgraded with an outdoor model reference where available; purifier sizing uses `CADR = area × height × ACH` and is only returned when the user supplies a room area. Travel emissions use DEFRA/BEIS 2023 average factors with EV intensity from the selected grid (India 0.710, EU 0.253, UK 0.207, US 0.386, global 0.480 kg/kWh). Insights split a selected window in half, require at least four samples per pollutant before describing a trend, and reference the WHO 2021 PM2.5 guideline descriptively.

## 5. Assistant design

`AIProvider` is an interface; the only enabled implementation is `LocalDeterministicProvider`. `IntentMatcher` routes a lowercased prompt through ordered keyword rules to one of twelve intents. Answers are templates filled strictly from `AirWiseContext`, a read-only bundle containing the current snapshot, freshness, dominant pollutant, best window and optional profile. The context contains no device identifiers, contacts or history beyond the current place.

There is no cloud model, no prompt sent anywhere, no API key, and no hallucinated citation. If no snapshot is loaded the assistant states that it has no verified data. Questions about sensors receive an explanation that the active data is modelled and OpenAQ is disabled.

## 6. Interface engineering

"Liquid glass" is implemented on Android with `GlassPanelView`, which layers translucent gradients, hairline strokes and a specular highlight. This is deliberately described as layered translucency rather than true backdrop blur. Claymorphism appears in soft elevated cards with large radii and gentle shadows, over an aurora background from `AuroraBackgroundView` (CSS radial gradients on web). Custom canvas views replace a charting dependency: the gauge, line chart, bars and bar/radial decorations are a few hundred lines instead of a large library.

Five bottom-nav destinations are fixed; family profiles and settings live in the top bar. Web routing uses URL hashes, so it needs no server rewrite rules. Accessibility features include labelled icon buttons, `aria-live` regions, focusable list items, reduced-motion and reduced-transparency handling, and a print stylesheet.

## 7. Offline and local storage

Android stores a Gson-serialised snapshot cache per location plus per-pollutant readings pruned after 90 days, and refreshes with a connectivity-aware WorkManager job. Web uses a defensive `localStorage` wrapper with an in-memory fallback, the same 90-day retention, and a service worker that caches **only the application shell** — never provider responses. That separation is deliberate: an offline air-quality value is always presented as an offline cached value, not as a live result.

## 8. Verification

- Both Android variants assembled successfully; release signature verified with `apksigner` (SHA-256 certificate digest `320d9f3a…c97d3`).
- 41/41 Android domain unit tests pass, covering breakpoints, CPCB completeness, freshness boundaries, emission arithmetic, indoor rules, trend detection and planner behaviour.
- The web client passed 61 headless assertions using linkedom with a mocked Open-Meteo provider, covering render, navigation, modals, forms, offline fallback, missing-data handling and engine equivalence. The harness found and fixed three real defects, including the null-to-zero coercion bug.
- **No device, emulator or desktop browser was attached.** Runtime UI, permission flows and target-host deployment are explicitly unverified and listed in `LIMITATIONS_AND_RISKS.md`.

## 9. Conclusion

AERONEX demonstrates that useful environmental software does not require inventing data. By separating model output from estimates, keeping `null` meaningful, making the assistant local and deterministic, and labelling every cache and scale honestly, the product delivers practical guidance without overstating what it knows. The remaining work is verification on real hardware and hosting — not new features.
