# AERONEX — Web Version

A dependency-free static web app by OmniIntell Labs. It is the browser counterpart of the native Android app: the same provider, the same deterministic engines, the same labelling rules. It uses classic `<script>` files and a global `Aeronex` namespace so it runs from any static host with no build step, bundler, framework, CDN or API key.

## Run locally

```sh
cd 03_WEB_VERSION
python3 -m http.server 8080
# open http://localhost:8080
```

Opening `index.html` directly with `file://` also works, except for the service worker and geolocation, which browsers restrict to secure contexts (`https://` or `localhost`). Search and air-quality requests still work from `file://` in most browsers.

## What is in this folder

| Path | Purpose |
| --- | --- |
| `index.html` | Single-page shell: five views, modals, SVG icon sprite |
| `assets/css/style.css` | Design tokens, aurora background, top bar, bottom navigation |
| `assets/css/components.css` | Cards, chips, gauges, lists, chat, forms, modals |
| `assets/css/responsive.css` | Phone, tablet, desktop, landscape, reduced-motion and print rules |
| `assets/css/theme.css` | Light theme overrides; dark is the default. Toggle in the top bar or Settings → Appearance |
| `assets/js/storage.js` | Defensive `localStorage` wrapper (settings, profiles, saved places, history) |
| `assets/js/api.js` | Open-Meteo air quality, weather and geocoding; validation and time-zone conversion |
| `assets/js/engine.js` | Direct ports of the six Kotlin domain engines |
| `assets/js/charts.js` | DPR-aware canvas gauge and line chart; breaks lines on missing values |
| `assets/js/dashboard.js` | Home view renderer |
| `assets/js/assistant.js` | Local deterministic assistant and speech output |
| `assets/js/planner.js` | Outdoor-window planner and travel-emission comparison |
| `assets/js/insights.js` | Stored history, trends, saved items and CSV export |
| `assets/js/app.js` | Shell, routing, load pipeline, settings, profiles, indoor modal, retry button |
| — | Home shows an explicit loading banner, an error banner with **Retry**, and a `<noscript>` fallback, so it never appears frozen |
| `manifest.json` | PWA manifest |
| `sw.js` | Offline shell cache (never caches provider responses) |
| `assets/icons/` | 192/512/maskable/apple-touch/favicon PNGs |
| `.htaccess` | Optional Apache MIME/cache rules for InfinityFree (site works without it) |
| `robots.txt`, `sitemap.xml` | Basic crawl hints; `sitemap.xml` uses a placeholder domain and is optional |

## Data and labelling

- **Active provider:** Open-Meteo Air Quality (no key) and Open-Meteo Weather + Geocoding.
- All air-quality values are **model output**, never monitoring-station measurements. The UI shows a `MODELLED` badge and says so in the source line and CSV header.
- The headline index is the provider-supplied US AQI (or European AQI if chosen), labelled as modelled. AERONEX breakpoint sub-indices are estimates used for dominant-pollutant detection and planning; they are not called an official station AQI.
- **CPCB AQI is unavailable** because it requires NH₃, which Open-Meteo does not return. The option is present but disabled in Settings.
- Missing values stay `null`. They are never rendered as zero, never interpolated, and charts break the line instead of bridging gaps.
- **OpenAQ is designed behind a provider seam but disabled.** It needs an API key, and a key embedded in a public static site can be extracted by anyone. See the threat model in `../01_DOCUMENTATION/SECURITY_AND_THREAT_MODEL.md`.

## Privacy

No account, no analytics, no advertising SDK and no server-side storage. Profiles, saved places, history, chat and settings live in this browser only. Requests go directly from the browser to Open-Meteo. "Delete all local data" in Settings clears the app's own `localStorage` keys.

## Browser support

Evergreen Chrome, Edge, Firefox and Safari. Requires `fetch`, `Intl.DateTimeFormat`, `canvas`, `Promise.allSettled` and (optionally) `dialog`. Speech output uses `speechSynthesis` when present. The service worker registers only on HTTPS or localhost.

## Ready-made ZIPs

Two upload-ready archives sit next to this folder, in the project root:

| ZIP | Size | Use |
| --- | ---: | --- |
| `AERONEX_WEB_INFINITYFREE.zip` | 0.19 MB | Extract into `htdocs/`; the site is at the ZIP root and runs immediately |
| `AERONEX_GIT_READY.zip` | 0.25 MB | Site at the repository root, all documentation in `docs/`, `.nojekyll` and a repository README — push straight to GitHub/GitLab |

Both are far below a 9 MB upload limit and contain no APKs, build folders or secrets.

## Deploy

See `DEPLOYMENT_GUIDE.md` for InfinityFree and other static hosts. In short: upload the **contents** of this folder (not the folder itself) to the web root, keep `index.html` at the root, enable HTTPS, and visit your domain.
