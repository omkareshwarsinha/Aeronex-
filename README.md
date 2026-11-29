<div align="center">

<style>
.grad {
  background: linear-gradient(90deg,#22d3ee,#34d399,#60a5fa,#22d3ee);
  background-size: 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: gradflow 6s linear infinite;
}
@keyframes gradflow { 0%{background-position:0% 50%} 100%{background-position:300% 50%} }

.type { overflow: hidden; white-space: nowrap; display: inline-block; vertical-align: bottom;
  border-right: 2px solid #22d3ee; animation: typing 4s steps(52,end) infinite, blink .8s step-end infinite; }
@keyframes typing { 0%{width:0} 55%,90%{width:52ch} 100%{width:0} }
@keyframes blink { 50%{border-color:transparent} }

.cursor { animation: blink 1s step-end infinite; }
@keyframes blink { 50% { opacity: 0; } }

.ticker-wrap { overflow: hidden; width: 100%; max-width: 760px; margin: 14px auto 6px;
  border: 1px solid #1e3a4a; border-radius: 999px; background: #0c1626; padding: 6px 0; }
.ticker { display: inline-block; white-space: nowrap; padding-left: 100%;
  color: #a8bcd1; font-size: 12px; letter-spacing: .08em;
  animation: scroll 22s linear infinite; }
@keyframes scroll { 0%{transform:translateX(0)} 100%{transform:translateX(-100%)} }

.pulse { display:inline-block; width:8px; height:8px; border-radius:50%; background:#34d399;
  box-shadow:0 0 0 0 rgba(52,211,153,.7); animation: pulse 1.8s infinite; }
@keyframes pulse { 70%{box-shadow:0 0 0 10px rgba(52,211,153,0)} 100%{box-shadow:0 0 0 0 rgba(52,211,153,0)} }

.bar { height:7px; border-radius:99px; background:#13243a; overflow:hidden; margin:4px 0 10px; }
.bar > i { display:block; height:100%; background:linear-gradient(90deg,#22d3ee,#34d399);
  animation: grow 2.4s ease-out both; }
@keyframes grow { from{width:0} }

.float { display:inline-block; animation: float 3s ease-in-out infinite; }
@keyframes float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-5px)} }

.card { border:1px solid #1e3a4a; border-radius:18px; padding:14px 16px; margin:10px 0;
  background:linear-gradient(155deg,#0e1c2d,#08111e); }
</style>

# <span class="grad">AERONEX</span>

### 🌍 Environmental intelligence, without invented certainty

<p class="type">Modelled air quality · lower-exposure planning · local deterministic assistant</p>

<br>

<div class="ticker-wrap"><div class="ticker">
  <span class="pulse"></span> OPEN-METEO API ACTIVE&nbsp;&nbsp;◆&nbsp;&nbsp;ANDROID APK BUILT &amp; SIGNED&nbsp;&nbsp;◆&nbsp;&nbsp;STATIC WEB SITE READY&nbsp;&nbsp;◆&nbsp;&nbsp;41 UNIT TESTS PASS&nbsp;&nbsp;◆&nbsp;&nbsp;59 WEB CHECKS PASS&nbsp;&nbsp;◆&nbsp;&nbsp;NO API KEYS&nbsp;&nbsp;◆&nbsp;&nbsp;NO CLOUD AI&nbsp;&nbsp;◆&nbsp;&nbsp;
</div></div>

**By OmniIntell Labs** · Native Android app + build-free static web app

### 🚀 Live web demo → [omkareshwarsinha.github.io/Aeronex-](https://omkareshwarsinha.github.io/Aeronex-/)

</div>

---

## 📖 What is AERONEX?

AERONEX turns public atmospheric **model** data into understandable, actionable and honestly labelled guidance. It was built around three rules:

1. **Provenance first** — model output is called model output, never a monitoring-station reading.
2. **Missing stays missing** — no pollutant value is turned into zero, interpolated, or described as "safe".
3. **Deterministic by design** — the same snapshot always produces the same explanation. No cloud model invents answers.

The result is a product that tells you what is known, what is estimated, and what is unavailable.

---

## 🧩 Two platforms, one brain

| | 📱 Android app | 🌐 Web site |
|---|---|---|
| Build | Native Kotlin + XML, MVVM, ViewBinding | Classic HTML/CSS/JS, no build step |
| Deploy | Signed release APK | Upload to GitHub Pages or InfinityFree |
| Data | Open-Meteo Air Quality + Weather + Geocoding | Same three APIs, directly from the browser |
| Engines | Six pure Kotlin engines | Direct JavaScript ports of all six |
| Storage | Room + DataStore + WorkManager | localStorage + service worker shell cache |
| Assistant | Local rule engine + optional TTS | Local rule engine + `speechSynthesis` |

Both clients expose exactly five destinations — **Home, Explore, Assistant, Planner, Insights** — with Family and Settings kept in the top bar.

---

## ✨ Features

<details open>
<summary><b>🏠 Home — current conditions</b></summary>

- Gauge showing provider-supplied **US AQI** (or European AQI), clearly labelled **modelled**
- Six pollutant concentrations with AERONEX breakpoint sub-indices labelled as *estimates*
- 24-hour trend chart that breaks on missing values instead of drawing through zero
- Five-day outlook with "Unavailable" where the provider has no value
- Optional weather context, freshness labels, stale/offline banners and a Retry button

</details>

<details>
<summary><b>🧭 Explore — location intelligence</b></summary>

City search, saved places, recent places, optional GPS ("My location", no reverse geocoding), and side-by-side comparison of two to four places using fresh modelled snapshots. Failed locations show their error, never a fabricated number.

</details>

<details>
<summary><b>🤖 Assistant — local deterministic explanations</b></summary>

Twelve keyword intents answered only from the snapshot already loaded on the device. It explains the current index, dominant pollutant, better outdoor window, indoor steps, exposure reduction and data provenance. It refuses to guess when no snapshot is loaded, says that OpenAQ is disabled, and states that CPCB AQI is unavailable because NH₃ is missing. No cloud call, no API key, no hallucinated citations.

</details>

<details>
<summary><b>📅 Planner — lower-exposure windows</b></summary>

Fixed scoring over modelled hourly air quality, temperature, rain, wind and optional family profile flags. Windows are ranked as **relatively better**, never "safe". Includes travel CO₂e comparison across ten modes and five electricity-grid regions using DEFRA/BEIS 2023 factors.

</details>

<details>
<summary><b>📊 Insights — local history</b></summary>

Trend statements only when there are at least four samples, WHO 2021 PM2.5 guideline context with model provenance, saved items, and CSV export with a provenance header. Empty history says so instead of drawing a fake flat line.

</details>

<details>
<summary><b>🏡 Indoor guidance</b></summary>

General evidence-informed advice upgraded with the modelled outdoor reference. Purifier CADR sizing is returned only when the user enters a room area. Explicit disclaimer: AERONEX does **not** measure indoor air and gives no medical advice.

</details>

---

## 🔐 Honesty controls

<div class="card">

- <span class="pulse"></span> Headline index = provider value, labelled **modelled**
- AERONEX sub-indices = **estimates** for dominant pollutant and planning
- **CPCB unavailable** — requires NH₃, which Open-Meteo does not return
- **OpenAQ disabled** — needs an API key that cannot be embedded in a public client
- Missing values are `null`, never zero; charts show gaps
- Cached data = "Offline · cached" with age and reason
- No account, no analytics, no ad SDK, no fake readings, no fake AI

</div>

---

## 🛠 Tech stack

**Android:** Kotlin 2.0.21 · AGP 8.9.2 · Material Components · Retrofit/OkHttp · Room · DataStore · WorkManager · Navigation Component · Coroutines/StateFlow · custom canvas views · Space Grotesk font · 41 JUnit tests

**Web:** HTML5 · CSS (3 files) · 9 classic JS modules · canvas gauge/trend · PWA manifest · versioned service worker · `.htaccess` MIME rules

**External data:** Open-Meteo Air Quality, Weather and Geocoding APIs (all key-free). Emission factors: DEFRA/BEIS 2023. Guidelines: WHO 2021.

---

## 🚀 Run / deploy

### Web locally
```sh
# from this repository root (the site files are at the root)
python3 -m http.server 8080
# open http://localhost:8080
```

### GitHub Pages
Already enabled → **https://omkareshwarsinha.github.io/Aeronex-/**. The site is at the repository root and `.nojekyll` is included, so GitHub serves every file verbatim.

### InfinityFree subdomain
1. Create the site and enable **Free SSL** (HTTPS is needed for the service worker and GPS).
2. File Manager → `htdocs/` → delete the placeholder index.
3. Upload `index.html`, `manifest.json`, `sw.js`, `robots.txt`, `sitemap.xml`, `.htaccess` and the whole `assets/` folder.
4. Open `https://your-subdomain.infinityfreeapp.com/`.

**No build step, no API key, no server code.**

---

## 📁 Repository layout

```
.                     web site (index.html + assets/)
docs/                 full documentation set
FINAL_BUILD_REPORT.md build status, APK hashes, test results
WEB_README.md         web-specific notes
WEB_DEPLOYMENT_GUIDE.md  hosting instructions
.nojekyll             GitHub Pages verbatim serving
```

---

## ✅ Verification status

| Check | Result |
|---|---|
| Android debug + signed release APK | Built |
| Android unit tests | **41 / 41 pass** |
| Web scripts | All syntax-clean |
| Web headless DOM assertions | **59 / 59 pass** |
| Local HTTP serving | All paths 200, correct MIME types |
| Real device / browser / InfinityFree | Not tested here — documented honestly in `docs/LIMITATIONS_AND_RISKS.md` |

---

## 📄 Documentation

Start with [`docs/README.md`](docs/README.md). Key documents: `ARCHITECTURE.md` (Mermaid diagrams), `AQI_METHODOLOGY.md`, `API_DOCUMENTATION.md`, `ENGINE_SPECIFICATION.md`, `SECURITY_AND_THREAT_MODEL.md`, `TEST_CASES.md`, `USER_GUIDE.md`, and the three files under `docs/COMPETITION_SUBMISSION/`.

---

<div align="center">

<span class="float">🌫️</span> **AERONEX** — know the air, trust the label. <span class="float">🌱</span>

<sub>OmniIntell Labs · Independent product · Not endorsed by Open-Meteo · Not medical advice</sub>

</div>
