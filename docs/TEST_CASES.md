# Test cases and verification record

## 1. Android unit tests — 41 passing

Command: `./gradlew :app:testDebugUnitTest --no-daemon`

Result (last run, 2026-11-28): `tests=41 failures=0 errors=0 skipped=0`, BUILD SUCCESSFUL. Results XML: `app/build/test-results/testDebugUnitTest/*.xml`.

### AqiEngineTest (10)

| # | Case | Expected |
| --- | --- | --- |
| 1 | PM2.5 2024 breakpoints | 9.0 → 50, 35.4 → 100, 35.5 → just above 100, interpolation inside band |
| 2 | PM10 and CO tables | Correct band and linear interpolation, different units handled |
| 3 | Ozone conversion | µg/m³ ÷ 1960 → ppm before lookup; 8 h and 1 h sub-indices; max used |
| 4 | Dominant pollutant | Highest sub-index wins, not highest raw concentration |
| 5 | Missing pollutants | Reported in `missingInputs`; never sub-index 0 |
| 6 | CPCB incomplete | NH₃ missing → `value = null`, reason names NH₃ |
| 7 | CPCB complete | All seven present → valid CPCB value with correct dominant pollutant |
| 8 | CPCB two-pollutant rule | Cannot report better than Poor when PM2.5 and PM10 both exceed 100 |
| 9 | Provider AQI preferred | `isProviderSupplied = true`, method note says modelled |
| 10 | Severity monotonic | Index increases never decrease severity |

### DataFreshnessEngineTest (6)

| # | Case | Expected |
| --- | --- | --- |
| 11 | Current model ≤90 min | LIVE |
| 12 | Boundaries | 91 min–6 h RECENT, up to 24 h STALE, beyond EXPIRED |
| 13 | Station observations | Stricter thresholds (15 min / 1 h / 3 h) |
| 14 | Cached data | Headline prefixed "Offline · cached" |
| 15 | No observation timestamp | UNKNOWN, never LIVE |
| 16 | Age formatting | Human-readable minutes/hours/days |

### EmissionCalculatorTest (7)

| # | Case | Expected |
| --- | --- | --- |
| 17 | Walk / cycle | 0 g propulsion |
| 18 | Petrol car | 170 g/km × distance |
| 19 | EV | grid kg/kWh × 1000 × 0.15 kWh/km |
| 20 | Carpool | car factor ÷ occupants |
| 21 | Sorting/difference | Ascending order; difference vs petrol car is arithmetic |
| 22 | Invalid distance | Negative/absurd clamped, no negative emissions |
| 23 | Formatting | >1000 g shown as kg |

### EnvironmentalInsightEngineTest (6)

| # | Case | Expected |
| --- | --- | --- |
| 24 | Rising trend | Recent half >10% above earlier → RISING with statement |
| 25 | Falling trend | Recent half >10% below → FALLING |
| 26 | Stable trend | Within ±10% → STABLE |
| 27 | Few samples | <4 samples → no trend, no invented value |
| 28 | Empty window | Zero trends with explanatory coverage note |
| 29 | Guideline observation | WHO 15 µg/m³ named, model provenance stated |

### IndoorAirEngineTest (6)

| # | Case | Expected |
| --- | --- | --- |
| 30 | High PM2.5 | Close windows item, confidence "Estimate from outdoor model data" |
| 31 | Low PM2.5 | Short cross-ventilation item |
| 32 | Combustion safety | Always present, priority 1 |
| 33 | Sensitive profile | Symptom-led monitoring item added |
| 34 | Purifier sizing | area × height × ACH |
| 35 | No room area | No purifier sizing item returned |

### RecommendationEngineTest (6)

| # | Case | Expected |
| --- | --- | --- |
| 36 | Clean hours | Favourable multi-hour window |
| 37 | High pollution | No window, cautious wording |
| 38 | Sensitive profile | Lower score, no safety claim |
| 39 | Weather | Temperature/rain/wind penalties applied |
| 40 | Caps | Max 4 h per window, max 3 windows |
| 41 | No hourly data | Honest empty result |

## 2. Build verification

| Check | Command | Result |
| --- | --- | --- |
| Debug compile | `:app:compileDebugKotlin` | BUILD SUCCESSFUL |
| Debug APK | `:app:assembleDebug` | BUILD SUCCESSFUL |
| Release APK | `:app:assembleRelease` (env signing vars) | BUILD SUCCESSFUL, signed |
| Signature | `apksigner verify --print-certs` | Verified, single signer |
| Unit tests | `:app:testDebugUnitTest` | 41/41 |

Hashes and sizes are in `FINAL_BUILD_REPORT.md`.

## 3. Web harness (66 assertions, all passing)

The two verification scripts are included in the public GitHub repository under `tests/` (`harness.js`, `live-check.js`, `README.md`, `package.json`). They use relative paths and mock timestamps derived from the current clock, so they remain runnable on any date; `npm test` and `npm run test:live` are available after `npm install` in that folder.

Because no desktop browser or Android device was attached, the web client was exercised headlessly with **linkedom** as the DOM, a mocked `fetch` returning realistic Open-Meteo payloads, and stubs for canvas, dialogs, storage, timers and speech. The harness lives at `$TMP/opencode/aeronex-test/harness.js` and is not shipped in the deliverable.

| Group | Cases verified |
| --- | --- |
| Initial render | AQI value/category, 6 pollutant cards, 5 forecast cards, planner windows, top-bar location, offline banner hidden |
| Assistant | Suggestion click, multi-turn send, messages rendered, no cloud call |
| Planner | Emission comparison produces 11 sorted mode rows |
| Insights | History recorded from snapshot, 6 pollutant chips, trend list, CSV export does not throw |
| Search | Geocoding mock returns two places |
| Location switch | Home header updates to selected city |
| Offline fallback | Failed fetch uses cached snapshot, marks `fromCache`, shows offline banner, keeps last AQI |
| Settings | EU AQI scale switch updates gauge caption |
| Profiles | Profile persisted and retrievable |
| Engines | AERONEX estimate, provider-supplied flag, empty plan, indoor without room area, missing value not zero, empty history |
| Modals | Settings/family/profile/location/indoor open and close; profile form saves; modal debounced search renders |
| Indoor | Guidance items rendered; CADR form computes 324 m³/h for 24 m² |
| Navigation | View activation and hash update |
| Explore | Compare mode panel, saved list, selection, comparison rows |
| Partial data | PM2.5 stays null (not 0), PM10 preserved, EU fallback index used, gauge renders |
| Empty payload | Error surfaced, gauge shows "—", no invented AQI, error banner visible with explanation |
| Loading states | Loading banner hidden after a successful load and on error; it never overlaps the error banner; retry button wired |
| No-script fallback | `<noscript>` message present for browsers with JavaScript disabled |
| Air Quality API request | No `daily` parameter is sent (that endpoint has no daily variables and returns HTTP 400); `us_aqi` is requested |
| Derived outlook | Five-day cards are built from validated hourly values and marked `derivedFromHourly` |
| Theme toggle | Default dark; top-bar button switches to light and back, persists choice, swaps sun/moon icon; canvas palettes redraw |
| Hidden elements | Global `[hidden] { display:none !important }` prevents CSS `display:flex` from keeping banners visible |

The harness caught and led to fixes for three real defects: `engine.js` missing from the script list, `window` shadowed by a planner loop variable, and `Number(null)` converting missing provider values to zero. A canvas hover bug that cleared the trend chart was also found and fixed.

## 4. Manual test checklist (not executed — no device/browser attached)

| # | Step | Pass criteria |
| --- | --- | --- |
| M1 | Install debug APK on device, grant coarse location | Home loads modelled AQI without error |
| M2 | Deny location | Search still works; no permission crash |
| M3 | Airplane mode after one load | Cached snapshot with "Offline · cached" banner |
| M4 | Switch AQI scale in Settings | Gauge scale changes; CPCB option disabled |
| M5 | Add family profile | Planner/assistant wording changes; value stays local |
| M6 | Open indoor, enter 24 m² | CADR ≈ 324 m³/h |
| M7 | Export CSV from Insights | File opens with provenance header, no zero-filled gaps |
| M8 | Rotate screen | No state loss or crash |
| M9 | Web on phone over HTTPS | Bottom nav fits; PWA install prompt appears |
| M10 | Web offline after one load | Shell loads; cached snapshot labelled |
| M11 | Share saved CSV via FileProvider | Opens in a spreadsheet app |
| M12 | Release APK install over debug | Different application id; signature accepted |

These remain **unverified** and must be run before a public competition submission on a real device. See `LIMITATIONS_AND_RISKS.md`.

## 5. Regression guards to keep

- Any change to a breakpoint table must update `AqiEngineTest` and `engine.js` together.
- Any change to sanitizers must keep the "null stays null" assertions.
- Adding a script to the web build requires updating `index.html`, `sw.js` precache list and `DEPLOYMENT_GUIDE.md`.
- Running the web harness after any JS change is strongly recommended; it takes under a second.
