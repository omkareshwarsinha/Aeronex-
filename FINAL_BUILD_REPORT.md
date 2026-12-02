# AERONEX — Final build report

**Product:** AERONEX environmental intelligence · OmniIntell Labs
**Report date:** 28 November 2026
**Scope:** native Android application, static web application, documentation

---

## 1. Executive summary

All three deliverables exist. Both Android variants assemble successfully, the release APK is signed and its certificate verified, all 41 Android unit tests pass, every web script is syntax-clean, and the web application passes 66 headless assertions against a mocked Open-Meteo provider.

**Important qualification:** no Android device or emulator was attached and no desktop browser was available. Nothing in this report claims a runtime UI smoke test, a permission-flow test or a deployment test on InfinityFree. Those gaps are listed in section 8 and in `01_DOCUMENTATION/LIMITATIONS_AND_RISKS.md`.

| Deliverable | Status |
| --- | --- |
| `01_DOCUMENTATION/` | 17 documents written, including all three competition-submission files and Mermaid diagrams |
| `02_ANDROID_APP/` | Native Kotlin/XML/MVVM app, 73 Kotlin sources, 19 XML layouts, 41 passing unit tests, two APKs |
| `03_WEB_VERSION/` | 26 files, static, build-free, PWA-ready, 66/66 headless checks passing |
| `AERONEX_WEB_INFINITYFREE.zip` | 0.19 MB — web site at ZIP root, extract into `htdocs/` |
| `AERONEX_GIT_READY.zip` | 0.26 MB — web site at repo root, `docs/`, `.nojekyll`, reports |
| This report | Actual commands, results, hashes, limitations, deployment steps, remaining work |

Both archives are far below the 9 MB limit and contain no APKs, build folders or secrets. Regenerate them with the packaging script after any web/doc edit. The git-ready archive also contains `SUBMISSION.md` (ready-to-paste Challenge 6 answers and the demo-video checklist) and `tests/` (the two verification scripts).

---

## 2. Android build status

### Commands actually run

```sh
cd 02_ANDROID_APP
export ANDROID_HOME=$HOME/android-sdk
./gradlew :app:assembleDebug --no-daemon                          # BUILD SUCCESSFUL
./gradlew :app:assembleRelease --no-daemon                        # BUILD SUCCESSFUL (signed)
./gradlew :app:testDebugUnitTest --no-daemon                       # BUILD SUCCESSFUL
./gradlew :app:testDebugUnitTest :app:assembleDebug --no-daemon    # final re-run: BUILD SUCCESSFUL in 37s
```

The final re-run reported `47 actionable tasks: 47 up-to-date`, confirming the artefacts in the tree match the sources. All three commands have returned BUILD SUCCESSFUL at least once.

### Artefacts

| Artefact | Path | Bytes | Size | Package |
| --- | --- | ---: | ---: | --- |
| Debug APK | `02_ANDROID_APP/APK/AERONEX-debug.apk` | 19,466,668 | 19 MB | `com.omniintellaeronex.r.debug` |
| Release APK | `02_ANDROID_APP/APK/AERONEX-release.apk` | 16,110,134 | 16 MB | `com.omniintellaeronex.r` |

The copies in `APK/` were hash-compared with the Gradle outputs and are identical.

### SHA-256 (APK files)

```
68e68971a86d4be05bc783d13a781512dd585b6db9cd664d087f464487f2ca91  AERONEX-debug.apk
4f6c1188da63c3afe9969acf286bacec77040ddb8c1d90f6a07a4ffce93ca909  AERONEX-release.apk
```

### Release signature

Verified with `bash $HOME/android-sdk/build-tools/36.0.0/apksigner verify --print-certs`:

```
Signer #1 certificate DN: CN=OmniIntell Labs, OU=AERONEX, O=OmniIntell Labs,
                          L=Unknown, ST=Unknown, C=IN
Signer #1 certificate SHA-256 digest: 320d9f3a739fc0441a38d568b1c27d02e9dd23ef8baf8c4cbf5297b66c5c97d3
Signer #1 certificate SHA-1 digest:   78f96a5d38cf7955d04b437fda4851fac98c06ec
Signer #1 certificate MD5 digest:     d3fb3440ff3f51fc58fa2a9bd40274a3
```

The keystore lives **outside** the project at `$HOME/aeronex-release.keystore`. No keystore, password or API key is included anywhere in the deliverable. Passwords were supplied only through `AERONEX_*` environment variables.

### Configuration

- applicationId `com.omniintellaeronex.r`, versionName `1.0.0`, versionCode 1
- minSdk 28, targetSdk 36, compileSdk 36 with `android.suppressUnsupportedCompileSdk=36`
- AGP 8.9.2, Gradle 8.11.1, Kotlin 2.0.21, KSP 2.0.21-1.0.28, JDK 21 (jvmTarget 17)
- ViewBinding on; R8/minify off for release (see limitations)
- Termux-only `android.aapt2FromMavenOverride` documented and flagged for removal on desktop CI

---

## 3. Test results

### Android unit tests — 41 / 41 pass

Parsed from `app/build/test-results/testDebugUnitTest/*.xml`:

```
tests=41 failures=0 errors=0 skipped=0
```

| Suite | Tests | Coverage |
| --- | ---: | --- |
| `AqiEngineTest` | 10 | US EPA breakpoints, unit conversions, dominant pollutant, missing inputs, CPCB completeness/two-pollutant rule, provider AQI labelling, severity monotonicity |
| `DataFreshnessEngineTest` | 6 | Live/recent/stale/expired boundaries, stricter station thresholds, cached labelling, unknown timestamps, age formatting |
| `EmissionCalculatorTest` | 7 | Zero modes, petrol/diesel factors, EV grid arithmetic, carpool, sorting, invalid distances, formatting |
| `EnvironmentalInsightEngineTest` | 6 | Rising/falling/stable trends, insufficient samples, empty window, guideline observation |
| `IndoorAirEngineTest` | 6 | PM2.5 rules, combustion safety, sensitive profile, CADR, no-room-area case |
| `RecommendationEngineTest` | 6 | Favourable/high-pollution cases, sensitive profile, weather penalties, caps, no hourly data |

Suites are deterministic (no network, no Android runtime in tests).

### Web harness — 66 / 66 assertions pass

The web app was executed in a linkedom DOM with a mocked Open-Meteo provider and stubs for canvas, dialogs, storage, timers, geolocation and speech. The harness is a development tool outside the deliverable. It covered:

- initial render (AQI, category, 6 pollutant cards, 5 forecast cards, planner windows, location label)
- assistant multi-turn conversation
- emission comparison (11 rows)
- insights history, chips, trends, CSV export
- geocoding search and location switching
- offline fallback with cached snapshot and banner
- AQI scale switching
- profiles, all five modals, profile form, debounced modal search
- indoor guidance and CADR (324 m³/h for 24 m²)
- navigation/hash, explore compare mode
- partial null payloads, empty payload with no cache
- direct engine assertions for missing-value and empty-data behaviour

The harness found and led to fixes for three real bugs (`engine.js` not loaded, `window` shadowing in `planner.js`, `null → 0` coercion in `api.js`), plus a canvas hover bug found by inspection.

### Web static checks

```
node --check  assets/js/*.js          # all 9 files OK
python3 -m json.tool manifest.json     # OK
node --check sw.js                     # OK
```

### Verification that was NOT performed

- No `adb devices` target — no install, launch, permission, rotation, offline-toggle or accessibility test.
- No desktop browser — no screenshot/visual review, no real DevTools console pass, no PWA install prompt test.
- No InfinityFree account — no target-host upload or HTTPS validation.
- No instrumentation/UI tests executed (dependencies present, not run).

---

## 4. Web status

`03_WEB_VERSION/` is a static site: `index.html`, 3 CSS files, 9 JS files, `manifest.json`, `sw.js`, `robots.txt`, `sitemap.xml`, 7 PNG icons, `README.md`, `DEPLOYMENT_GUIDE.md`. No build step, no package manager, no CDN, no external font, no framework and no API key.

The service worker caches only the application shell, never provider responses. Open-Meteo requests go directly from the browser; OpenAQ remains disabled because a key in a public site can be extracted. A local preview is available at `http://localhost:8080` via `python3 -m http.server 8080` from `03_WEB_VERSION/`; all root paths returned HTTP 200 with correct content types when checked.

Final web polish: an explicit loading banner, an error banner with a **Retry** button, a `<noscript>` fallback, a 16 px favicon, and an optional `.htaccess` that sets correct MIME types and cache headers on Apache hosts such as InfinityFree. `robots.txt` no longer points crawlers at a placeholder domain.

Live-deployment bug fixed after testing on GitHub Pages: Open-Meteo's Air Quality API does **not** accept a `daily` parameter and returned HTTP 400. The web client now requests only `current` and `hourly`, and derives the five-day outlook locally from validated hourly maxima (labelled as derived in the UI). The loading and error banners are now mutually exclusive so a failed request cannot leave a spinner above the Retry control.

A second live bug was traced to CSS: `.banner { display:flex }` overrode the browser's `[hidden]` rule, so "hidden" loading/error/offline/stale banners stayed visible and looked like permanent errors. A global `[hidden] { display:none !important }` fixes every hidden element. A **dark/light theme toggle** was also added (top-bar sun/moon button plus Settings → Appearance), with a full light palette in `assets/css/theme.css`, persisted preference, and theme-aware canvas chart colours.

---

## 5. Honesty controls present in the product

- Headline AQI is provider-supplied and labelled **modelled**, never a station reading.
- AERONEX breakpoint sub-indices are labelled estimates.
- CPCB AQI is shown as **unavailable** because NH₃ is not returned by Open-Meteo; the option is disabled in Settings.
- Missing values stay `null`; UI shows "—"/"Unavailable"; charts break instead of bridging.
- Cached data is prefixed "Offline · cached" with a reason; stale data has a banner and explanation.
- The assistant refuses to answer without a loaded snapshot and never claims a cloud model.
- Every screen carries source/attribution text; emission factors and guidelines are attributed.

---

## 6. InfinityFree upload instructions

1. Create an InfinityFree account and a website (free subdomain or your own domain).
2. Control Panel → **File Manager** → `htdocs/`; delete the placeholder index file.
3. Upload the **contents** of `03_WEB_VERSION/` so `index.html` is at `htdocs/index.html`. FTP also works.
4. Replace `example.com` in `robots.txt` and `sitemap.xml` with your domain.
5. Control Panel → **SSL** → enable Free SSL and force HTTPS.
6. Visit `https://your-domain/` and check: Home loads, search works, AQI scale toggles, assistant answers, planner comparison renders, Insights exports CSV, service worker registers.
7. If a script is missing (blank page), re-upload all nine JS files in this order: storage, api, engine, charts, dashboard, assistant, planner, insights, app.

Full instructions and troubleshooting are in `03_WEB_VERSION/DEPLOYMENT_GUIDE.md` and `01_DOCUMENTATION/DEPLOYMENT_GUIDE.md`.

---

## 7. Known limitations

1. **No device runtime test.** The APKs are compile- and unit-tested only; no hardware smoke test exists.
2. **No real-browser visual pass.** Web verification was headless; visual layout and DevTools console remain unchecked.
3. **No target-host deployment test.** InfinityFree MIME types/HTTPS/injected scripts are untested.
4. **R8 disabled.** Release is unminified because shrinking could not be device-tested.
5. **compileSdk 36 is beyond AGP 8.9.2's official support** (suppressed with a flag; both variants assemble).
6. **Open-Meteo is a model**, not a station; no station provider is active.
7. **CPCB index unavailable** (NH₃ missing).
8. **Indoor guidance is not indoor measurement**; purifier sizing needs user-provided room area.
9. **Local assistant is rule-based**, not a language model; no cross-device memory.
10. **Web background refresh** is limited to open/reconnect/manual refresh.
11. **Termux-specific AAPT2 override** must be removed on a desktop build machine.

Full detail: `01_DOCUMENTATION/LIMITATIONS_AND_RISKS.md`.

---

## 8. Remaining work (priority order)

1. Install the release APK on a real device and complete manual checks M1–M12 in `01_DOCUMENTATION/TEST_CASES.md`.
2. Do a visual/DevTools pass in a real desktop browser and on a phone, including PWA install and offline reload.
3. Deploy to InfinityFree and run the post-deployment checks; verify MIME types and HTTPS.
4. After device validation, re-enable R8 and re-run the full test/build/signature cycle.
5. Replace the Termux AAPT2 override with a desktop CI build; consider an AGP version with official compileSdk 36 support.
6. Optional future work: key-backed station provider behind a server-side proxy, and explicit-consent cloud AI behind the existing `AIProvider` interface.

---

## 9. Reproducibility

From a desktop checkout of `02_ANDROID_APP/`: remove the `android.aapt2FromMavenOverride` line from `gradle.properties`, ensure a compatible JDK/SDK, then:

```sh
export ANDROID_HOME=<your-sdk>
./gradlew :app:testDebugUnitTest :app:assembleDebug :app:assembleRelease --no-daemon
```

Release signing requires the four `AERONEX_*` environment variables; without them the release variant is unsigned. Web needs no build at all — serve `03_WEB_VERSION/` with any static HTTP server.

See `01_DOCUMENTATION/BUILD_GUIDE.md` for the full toolchain and `01_DOCUMENTATION/TEST_CASES.md` for the exact test matrix.
