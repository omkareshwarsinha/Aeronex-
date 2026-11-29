# AERONEX — Project Overview

**AERONEX** is an environmental-intelligence product built by OmniIntell Labs. It turns publicly available atmospheric model data into understandable, actionable and honestly labelled guidance — on a native Android app and on a static website that can be uploaded directly to free hosting.

## The problem

Air-quality apps commonly fail in one of three ways: they show a number without saying where it came from, they treat a model estimate as a sensor measurement, or they bolt on a cloud "AI" that invents answers. AERONEX was built around the opposite set of rules:

- Every value carries its provenance. Model output is called model output.
- Missing data stays missing. It is never zero, never interpolated, never described as a safe value.
- Guidance is deterministic and reproducible. The same snapshot always produces the same explanation.
- When the app cannot know something, it says so.

## What it does

| Capability | Android | Web |
| --- | --- | --- |
| Current modelled AQI (US EPA / European) and category | Yes | Yes |
| Six modelled pollutant concentrations with AERONEX breakpoint sub-indices | Yes | Yes |
| 24-hour trend chart and five-day outlook | Yes | Yes |
| Optional weather context | Yes | Yes |
| City search, saved places, GPS option, place comparison | Yes | Yes |
| Local deterministic assistant with optional TTS | Yes | Yes |
| Lower-exposure outdoor-window planner | Yes | Yes |
| Indoor guidance and purifier CADR sizing | Yes | Yes |
| Travel CO₂e comparison (10 modes, 5 grid regions) | Yes | Yes |
| Stored history, trend insights, CSV export | Yes | Yes |
| Family profiles, settings, offline/stale labelling | Yes | Yes |
| Periodic background refresh | WorkManager | On open / reconnect only |

Exactly five bottom-navigation destinations — Home, Explore, Assistant, Planner, Insights — are used on both platforms. Family and Settings sit in the top bar so navigation stays uncluttered.

## Technical shape

- **Android:** native Kotlin with XML layouts, ViewBinding, Material Components, MVVM, Repository, Coroutines, StateFlow/LiveData, Retrofit/OkHttp, Room, DataStore, WorkManager and Jetpack Navigation. Custom canvas views draw the gauge, trend chart, bars and aurora/glass surfaces. Six deterministic engines live in a pure domain layer with 41 JUnit tests.
- **Web:** a build-free static site using classic scripts and a global `Aeronex` namespace, three CSS files, a canvas chart module, a PWA manifest and a service worker that caches only the shell. The same six engines are ported to JavaScript so both platforms produces the same results.
- **Data:** Open-Meteo Air Quality, Weather and Geocoding (all key-free). OpenAQ sits behind the same provider interface but is disabled because it requires a key that cannot be safely embedded in a public client. No cloud AI call, no API key and no backend exist.

## Design language

The visual system combines "liquid glass" (layered translucent gradients, hairline strokes and specular highlights) with claymorphism (soft raised cards, large radii, gentle shadows) over a dark aurora field. Space Grotesk is used on Android; the web uses a system stack to avoid a network font dependency. Reduced-motion and reduced-transparency preferences are respected.

## Honesty as a feature

- The headline index is provider-supplied and labelled **modelled**, never a monitoring-station reading.
- AERONEX breakpoint sub-indices are explicitly labelled estimates.
- **CPCB AQI is reported unavailable** because NH₃ is required and Open-Meteo does not return it. The engine and tests still exist so a station provider can enable it later.
- Stale and cached data are labelled with age and cause.
- Charts break on missing values instead of drawing a line through zero.

## Deliverables

```
01_DOCUMENTATION/    architecture, methodology, API, engines, security, tests, guides
02_ANDROID_APP/      native source, 41 unit tests, debug and signed release APKs
03_WEB_VERSION/      static site ready for direct upload to InfinityFree
FINAL_BUILD_REPORT.md  actual build status, hashes, test results, limitations
```

## Verification at a glance

- Debug and signed release APKs build successfully; signature verified with `apksigner`.
- 41/41 Android domain unit tests pass.
- Web client passes 59 headless assertions covering rendering, routing, engines, forms, offline fallback and missing-data handling.
- No device or desktop browser was attached, so runtime UI and target-host deployment remain unverified and are documented as such.

AERONEX is a complete, working product with an explicit account of what is proven and what still needs a device.
