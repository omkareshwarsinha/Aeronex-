# AERONEX architecture

## 1. System context

```mermaid
flowchart LR
    User[User] -->|search, GPS, settings| App[Android app / web app]
    App -->|HTTPS JSON| OM[Open-Meteo\nAir Quality API]
    App -->|HTTPS JSON| OW[Open-Meteo\nWeather API]
    App -->|HTTPS JSON| OG[Open-Meteo\nGeocoding API]
    App -.->|disabled, needs key| OAQ[OpenAQ station API]
    App -->|reads/writes| Store[(On-device storage\nRoom + DataStore / localStorage)]
    App -->|renders| UI[Native XML views / DOM + canvas]
```

AERONEX has no backend of its own. The Android and web clients talk directly to Open-Meteo. There is no account, no cloud AI call and no shared secret. The only persistent state is on the user's device.

## 2. Android layering

```mermaid
flowchart TD
    UI["UI layer\n8 Fragments · 8 ViewModels · 9 adapters\nViewBinding · Navigation Component"]
    Domain["Domain layer\n6 deterministic engines · models\nAIProvider contract"]
    Data["Data layer\nRepositories · provider interface\nDTOs + mapper · DeviceLocationSource"]
    Remote["Remote\nRetrofit/OkHttp\nOpenMeteo*Api · OpenAqStationProvider (disabled)"]
    Local["Local\nRoom (snapshot_cache, readings, locations, profiles)\nDataStore Preferences"]
    Work["WorkManager\nRefreshWorker / RefreshScheduler"]

    UI -->|StateFlow / LiveData| Domain
    Domain -->|repository interfaces| Data
    Data --> Remote
    Data --> Local
    Work --> Data
    Data -->|validated domain models| Domain
    Domain -->|immutable results| UI
```

Dependencies point inward. Engines are pure functions of immutable domain models and JUnit-testable without Android. `ServiceLocator` is a small manual container (no Hilt) that wires repositories, the provider and the scheduler.

### Key Android packages

| Package | Responsibility |
| --- | --- |
| `domain.model` | `AirQualitySnapshot`, `Pollutant`, `HourlyPoint`, `DailyPoint`, `GeoLocation`, `Profile`, `Weather` |
| `domain.engine` | `AqiEngine`, `RecommendationEngine`, `IndoorAirEngine`, `EmissionCalculator`, `EnvironmentalInsightEngine`, `DataFreshnessEngine` |
| `domain.ai` | `AIProvider`, `AirWiseContext`, `AirWiseContextBuilder`, `IntentMatcher`, `LocalDeterministicProvider` |
| `data.remote` | DTOs, `AirQualityPayloadMapper`, validation exceptions |
| `data.remote.openmeteo` | Retrofit services and `OpenMeteoAirQualityProvider` |
| `data.local` | Room entities, DAOs, database, DataStore |
| `data.repository` | `AirQualityRepository`, `LocationRepository`, `ProfileRepository`, `SettingsRepository` |
| `ui.*` | Activities, fragments, ViewModels, adapters, custom views |
| `work` | `RefreshWorker`, `RefreshScheduler` |

## 3. Web layering

```mermaid
flowchart TD
    HTML[index.html\n5 views + modals] --> CSS[3 CSS files\ntokens / components / responsive]
    HTML --> JSAPP[app.js\nshell, routing, load pipeline]
    JSAPP --> API[api.js\nOpen-Meteo + validation]
    JSAPP --> ENG[engine.js\nports of the 6 Kotlin engines]
    JSAPP --> STORE[storage.js\nlocalStorage wrapper]
    JSAPP --> RENDER[dashboard / assistant / planner / insights]
    RENDER --> CHART[charts.js\ncanvas gauge + line chart]
    JSAPP --> SW[sw.js\noffline shell only]
```

The web build deliberately uses classic scripts and a global `Aeronex` namespace. That makes it deployable by uploading files to any static host — no bundler, no `node_modules`, no module CORS issues on `file://`, and no build step for a judge to reproduce.

Script order matters: `storage → api → engine → charts → dashboard → assistant → planner → insights → app`.

## 4. Load and render sequence

```mermaid
sequenceDiagram
    participant U as User
    participant A as App shell
    participant P as Open-Meteo
    participant S as Local store
    participant E as Domain engines
    participant V as Views

    U->>A: choose / restore location
    A->>P: air quality + weather (parallel)
    P-->>A: validated JSON
    A->>A: map payload, reject missing/invalid as null
    A->>S: cache snapshot + append readings
    A->>E: primaryAssessment, freshness, plan, indoor
    E-->>A: immutable results
    A->>V: render Home, Planner, Assistant, Insights

    Note over A,P: On failure → read last cached snapshot,<br/>mark fromCache=true and show "Offline · cached"
```

## 5. Navigation model

Both clients expose exactly five primary destinations: **Home, Explore, Assistant, Planner, Insights**. Family profiles and Settings are reachable from the top bar / icon row so the bottom bar is never crowded.

```mermaid
flowchart LR
    N[Bottom navigation] --> H[Home]
    N --> X[Explore]
    N --> A[Assistant]
    N --> P[Planner]
    N --> I[Insights]
    T[Top bar] --> F[Family profiles]
    T --> S[Settings]
    H -->|indoor card| M[Indoor environment]
    X -->|search / GPS| L[Location picker]
```

## 6. Data provenance pipeline

```mermaid
flowchart LR
    Raw[Open-Meteo JSON] --> V{Validation}
    V -->|negative / NaN / absurd| Null[null — shown as unavailable]
    V -->|valid| Model[Modelled value]
    Model --> Headline[Provider AQI\nlabelled modelled]
    Model --> Sub[AERONEX breakpoint\nsub-indices = estimates]
    Headline --> UI[Gauge + category]
    Sub --> Dom[Dominant pollutant]
    Sub --> Plan[Planner scoring]
    Null --> UI
```

The important architectural decision is that **the displayed index and the breakpoint estimates are separate values with separate labels**. This keeps a modelled provider value from being presented as an official station AQI, while still letting the deterministic engines do useful work.

## 7. Offline and freshness

- Android: Room stores the last snapshot per location and up to 90 days of per-pollutant readings; WorkManager refreshes on a connectivity-aware schedule.
- Web: `localStorage` stores the last snapshot per location and up to 90 days / 6000 readings. The service worker caches only the app shell, never provider responses.
- `DataFreshnessEngine` / `engine.freshness` classify data as LIVE, RECENT, STALE, EXPIRED or UNKNOWN and produce the exact label shown in the UI.
- A cached snapshot is always marked `fromCache = true` and carries the reason it could not be refreshed.

## 8. Why no cloud AI / no station provider

`AIProvider` is an interface with one implementation: `LocalDeterministicProvider`. Adding a cloud provider later does not change UI code, but none is enabled now. `OpenMeteoAirQualityProvider` and a disabled `OpenAqStationProvider` sit behind a common provider contract; OpenAQ needs an API key that cannot be safely embedded in a public APK or static site.
