# User guide

## Getting started

Install the release APK or open the web site over HTTPS. You do not need an account. On first launch, AERONEX shows New Delhi as a seed location and immediately requests a modelled snapshot.

The five buttons at the bottom are **Home, Explore, Assistant, Planner, Insights**. Family profiles and Settings are at the top.

## Home

- **Gauge** — the air-quality index for the current model hour. The label above says which scale is used. The `MODELLED` badge means this is model output, not a station measurement.
- **Freshness line** — how old the value is. "Offline · cached" means your device could not reach the provider and is showing the last saved snapshot.
- **Pollutant breakdown** — six modelled concentrations with their units. "Sub-index" numbers are AERONEX breakpoint estimates; "Not returned by the provider" means the value is missing, not zero.
- **Next 24 hours** — a line chart of modelled AQI (or PM2.5 where AQI is absent). Hover/tap for a value. Gaps are real gaps.
- **Five-day outlook** — daily maxima; unavailable days are shown as "—".
- **Weather context** — temperature, condition, wind and humidity when the weather service responds.
- **Better outdoor window** — a relative ranking of the next few hours; tap **Open planner** for details.
- **Indoor guidance** — tap **Indoor environment** for actionable, clearly caveated guidance and purifier sizing.

Use the refresh icon to reload. Use the location chip at the top to search for another city or use your device location. GPS is optional; manual search always works. Your coordinates are not converted into a street address.

## Explore

Search by city, region or country. Tap a result to open it. Tap the bookmark to save it. Saved and recently viewed places are listed below. **Compare** lets you select two to four saved locations and fetch a fresh modelled snapshot for each; locations that fail show the reason instead of a fabricated number.

## Assistant

Ask in plain language. Example questions:

- "What is the air quality like right now?"
- "Which pollutant is the main concern?"
- "When is the better time to go outside?"
- "What should I do indoors?"
- "Is it safe to exercise outdoors?"
- "Is this a sensor reading?" — the answer explains that it is modelled output and that OpenAQ is disabled.

Answers come from a local rule engine using the data already loaded on your device. Nothing is sent to a cloud AI. If no snapshot is loaded, the assistant says so rather than guessing. Suggestion chips start a conversation; the small speaker icon reads an answer aloud if voice output is enabled in Settings.

## Planner

**Today/Tomorrow** switches the day. Each window card shows a time span, a band ("More favourable", "Reasonable", "Use caution"), modelled AQI/PM2.5 range, a relative score out of 100 and any cautions. A window is *relatively better*, not guaranteed safe. **Save window** keeps it in Insights.

**Travel emissions**: enter a one-way distance and tap Compare modes. The list is sorted from lowest to highest estimated CO₂e. Walking and cycling are zero propulsion emissions; the electric-car estimate depends on the grid region chosen in Settings. Results are published-average estimates, not measurements of your trip. **Save comparison** keeps it in Insights.

## Insights

Choose a range (24 h, 3 d, 7 d, 30 d) and a pollutant. The chart shows values stored on your device; missing values are gaps, not zeros. Trend statements appear only when there are at least four samples. Observations mention the WHO 2021 PM2.5 guideline and state that stored values are model output. **Export CSV** downloads the stored readings with a provenance header. Saved windows, indoor guidance and comparisons appear under Saved items. **Delete stored history** removes readings and saved items after confirmation.

## Family profiles

Add a profile with a name, household size and optional self-reported flags (children, older adults, sensitivities, outdoor work, exercise routine, commute). One can be marked primary. Profiles never leave the device; they only adjust the wording and relative scoring of guidance. They are not diagnoses.

## Settings

- **AQI scale** — US EPA (default) or European. CPCB is disabled because Open-Meteo does not provide NH₃, which CPCB requires.
- **Voice output** — off by default; toggle and adjust speech rate, with a test button.
- **Background refresh** — a stored preference. Android schedules periodic refresh with WorkManager; browsers cannot run reliable background jobs, so the web app refreshes on open, on reconnect and when you press refresh.
- **Electricity grid** — chooses the grid intensity used for EV emission estimates.
- **Data and privacy** — delete all locally stored app data after confirmation.
- **Data providers** — shows Open-Meteo Active, OpenAQ Disabled and full attribution.

## Indoor environment

Open from the Home card. The top banner states the key limitation: AERONEX does not measure indoor air. Guidance is derived from general evidence plus, where available, the modelled outdoor PM2.5/ozone/NO₂ and outdoor humidity. Entering a room area produces a suggested purifier CADR (area × height × air changes per hour). **Save guidance** stores the top items in Insights.

## Offline behaviour

After one successful load, the last snapshot and readings stay on the device. If the provider cannot be reached, the app shows those values with an "Offline · cached" label and the reason. Stale and expired data are labelled and explained. Missing values are never turned into zero.

## What this app is not

Not a medical device, not a source of station measurements, not a real-time sensor dashboard, and not a cloud AI chatbot. See `LIMITATIONS_AND_RISKS.md`.
