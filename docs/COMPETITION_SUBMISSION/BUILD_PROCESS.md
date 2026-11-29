# AERONEX — Build process

This is a chronological record of how the submission was produced, what was validated at each stage and which decisions were deliberate.

## Phase 0 — Environment validation

- Confirmed a native Android toolchain inside Termux on aarch64: JDK 21, Gradle 8.11.1 wrapper, AGP 8.9.2, Kotlin 2.0.21, KSP 2.0.21-1.0.28, SDK 36 installed at `$HOME/android-sdk`.
- Found that AGP's downloaded AAPT2 is x86-64 and cannot run on this host. Set `android.aapt2FromMavenOverride` to the Termux aarch64 AAPT2 binary and documented that the line must be removed on desktop CI.
- Added `android.suppressUnsupportedCompileSdk=36` because AGP 8.9.2 officially supports 35 while the installed SDK is 36. Memory settings were tuned for the host (1536 MB heap, 2 workers, in-process Kotlin).
- Verified Maven Central and Google Maven were reachable and that the Gradle cache already held most dependencies.

## Phase 1 — Domain layer first

Implemented six pure Kotlin engines before any UI:

1. `AqiEngine` — US EPA 2024 breakpoints, European category mapping, full CPCB tables with the seven-input requirement and two-pollutant rule.
2. `DataFreshnessEngine` — LIVE/RECENT/STALE/EXPIRED/UNKNOWN with separate station thresholds.
3. `RecommendationEngine` — hourly scoring, window formation, caps and cautions.
4. `IndoorAirEngine` — prioritised guidance with confidence labels and CADR sizing.
5. `EmissionCalculator` — ten modes, five grid regions, arithmetic comparisons.
6. `EnvironmentalInsightEngine` — half-window trend detection with a four-sample floor.

Wrote 41 JUnit tests alongside them. `./gradlew :app:testDebugUnitTest --no-daemon` finished with `tests=41 failures=0 errors=0 skipped=0`. This gave a stable numerical foundation before UI work began.

## Phase 2 — Data layer

- Defined DTOs and Retrofit services for air quality, weather and geocoding, plus a Gson converter and OkHttp client.
- Implemented `AirQualityPayloadMapper` as a strict validation boundary: invalid concentrations become null, AQI outside 0–500 is rejected, hourly arrays are truncated, empty payloads are errors.
- Implemented `OpenMeteoAirQualityProvider` behind `AirQualityProvider`, plus a disabled `OpenAqStationProvider` skeleton and `OPENAQA_ENABLED=false`. No API key was added anywhere.
- Built Room entities/DAOs/database (`locations`, `readings`, `snapshot_cache`, `profiles`, `assistant_messages`, `saved_items`), DataStore-backed `SettingsRepository`, the other repositories and `ServiceLocator`.
- Added `DeviceLocationSource`, `RefreshWorker` and `RefreshScheduler` with connectivity-aware periodic refresh, and `AeronexApp` for initialization.

## Phase 3 — AI layer

Defined the `AIProvider` contract and the `AIResponse`/`AirWiseContext` models; implemented `IntentMatcher` (twelve deterministic intents), `LocalDeterministicProvider`, `AirWiseContextBuilder` and `SpeechController`. Every answer is grounded in the loaded snapshot; no network call and no key exist.

## Phase 4 — UI foundation

- Design tokens, 30 vector icons, glass/clay/aurora drawables.
- Custom views: `AuroraBackgroundView`, `GlassPanelView`, `AqiGaugeView`, `TrendChartView`, `BarView`, `BottomNavView`, `UiFormat`.
- `MainActivity` with a programmatically built five-item bottom nav and `nav_graph.xml` for Jetpack Navigation.
- Space Grotesk variable font installed under `res/font`.

## Phase 5 — Screens and ViewModels

Built eight fragments with eight ViewModels and nine adapters: dashboard, explore, assistant, planner, insights, family, indoor, settings. Every fragment and item/dialog layout compiled. `compileDebugKotlin` and `assembleDebug` both succeeded.

## Phase 6 — APKs and signing

- `assembleDebug` produced `app-debug.apk` (19,466,618 bytes).
- Created a release keystore **outside** the project and passed credentials only through `AERONEX_*` environment variables. `assembleRelease` produced a signed `app-release.apk` (16,110,134 bytes).
- Verified with `apksigner verify --print-certs`: DN `CN=OmniIntell Labs, OU=AERONEX, …`, SHA-256 certificate digest `320d9f3a739fc0441a38d568b1c27d02e9dd23ef8baf8c4cbf5297b66c5c97d3`.
- Copied both APKs to `02_ANDROID_APP/APK/` and confirmed their SHA-256 hashes match the Gradle outputs.
- Left R8 disabled because no device was available to smoke-test shrinking; ProGuard rules are present.

## Phase 7 — Web version

- Wrote `index.html` with five views, modals, an SVG sprite and a fixed script order.
- Wrote three CSS files (tokens/base, components, responsive/accessibility/print).
- Wrote `storage.js`, `api.js`, `engine.js` (direct port of all six engines), `charts.js`, `dashboard.js`, `assistant.js`, `planner.js`, `insights.js`, `app.js`.
- Added `manifest.json`, `sw.js`, `robots.txt`, `sitemap.xml`, PWA icons generated with Pillow, `README.md` and `DEPLOYMENT_GUIDE.md`.
- Every JS file passes `node --check`; manifest and service worker validate.

## Phase 8 — Web verification and bug fixes

A linkedom-based headless harness with mocked Open-Meteo responses was built outside the deliverable. It grew to 61 assertions and found three genuine defects:

1. `engine.js` was absent from `index.html` — the app would have been blank.
2. `planner.js` shadowed the global `window` with a loop variable named `window`, breaking the window cards.
3. `Number(null)` converted missing provider values to zero in all three sanitizers and in geocoding/weather mapping — a direct violation of the product's central rule.

A fourth issue — the canvas selection overlay clearing the chart on hover — was found by inspection and fixed with a non-clearing overlay context. After the fixes, all 61 assertions pass, including offline fallback, partial null data, empty payload handling, modals, forms, comparison and CSV export.

## Phase 9 — Documentation and report

Wrote the full documentation set (architecture with Mermaid diagrams, AQI methodology, API documentation, engine specification, AI provider spec, data model, UI/UX spec, threat model, test cases, build/deployment/user guides, limitations) and the competition submission files. The root `FINAL_BUILD_REPORT.md` records actual commands, results, hashes, sizes, fingerprint, limitations and remaining work.

## Final state

| Artefact | Status |
| --- | --- |
| Debug APK | Built, hash recorded |
| Release APK | Built and signed, signature verified |
| Unit tests | 41/41 pass |
| Web scripts | Syntax-clean, 61/61 headless assertions pass |
| Web deployment | Locally validated; InfinityFree not available |
| Device runtime | Not tested — no device attached |

The build process is reproducible from `BUILD_GUIDE.md` on a normal desktop once the Termux-specific AAPT2 override is removed.
