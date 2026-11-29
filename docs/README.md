# AERONEX documentation index

AERONEX is an environmental-intelligence product by OmniIntell Labs. This folder is the single source of truth for how the product is designed, how its numbers are derived, how it was built and what has actually been verified.

## The three deliverables

| Folder | Contents |
| --- | --- |
| `01_DOCUMENTATION/` | This documentation set |
| `02_ANDROID_APP/` | Native Kotlin/XML Android application, source, tests and APKs |
| `03_WEB_VERSION/` | Static, build-free web application for direct upload to InfinityFree |

The root `FINAL_BUILD_REPORT.md` records the actual build status, APK paths, test results, known limitations and remaining work. Start there if you want the honest current state.

## Documents

### Product and competition

- `PROJECT_OVERVIEW.md` — what AERONEX is, who it is for, scope and non-goals.
- `COMPETITION_SUBMISSION/TECHNICAL_ARTICLE.md` — long-form technical narrative.
- `COMPETITION_SUBMISSION/PROJECT_OVERVIEW.md` — competition-facing summary.
- `COMPETITION_SUBMISSION/BUILD_PROCESS.md` — chronological build and verification record.

### Design and engineering

- `ARCHITECTURE.md` — system context, Android layers, web architecture, data flow (Mermaid diagrams).
- `ENGINE_SPECIFICATION.md` — the six deterministic domain engines and their rules.
- `AQI_METHODOLOGY.md` — US EPA, European and CPCB scales; provenance and averaging rules.
- `API_DOCUMENTATION.md` — Open-Meteo endpoints, payload mapping and validation; OpenAQ provider seam.
- `AI_PROVIDER_SPEC.md` — the local deterministic assistant contract and intents.
- `DATA_MODEL.md` — domain entities, Room schema, DataStore keys, localStorage keys and retention.
- `UI_UX_SPECIFICATION.md` — design tokens, liquid-glass and claymorphism treatment, navigation and screens.

### Operations and assurance

- `SECURITY_AND_THREAT_MODEL.md` — privacy, permissions, STRIDE-style threats and mitigations.
- `TEST_CASES.md` — 41 Android unit tests, the web harness, and the manual checklist.
- `BUILD_GUIDE.md` — toolchain, commands, signing and the Termux AAPT2 workaround.
- `DEPLOYMENT_GUIDE.md` — release APK distribution and InfinityFree upload.
- `USER_GUIDE.md` — feature-by-feature walkthrough for both platforms.
- `LIMITATIONS_AND_RISKS.md` — what the product does not do and what remains unverified.

## Conventions used throughout

- **Modelled** means output of the Open-Meteo atmospheric model. It is not a monitoring-station measurement.
- **Station observation** means a measurement from an identified monitoring station. AERONEX currently has no active station provider, so no screen shows this label.
- **Missing** is `null`. It is never coerced to zero, never interpolated, and never described as "0 AQI".
- **Provider-supplied** means Open-Meteo returned the index value directly; AERONEX only validates and labels it.
- **AERONEX estimate** means AERONEX applied published breakpoint tables itself. These estimates drive dominant-pollutant detection, planning and tests; they are not presented as official station AQI.

Every Mermaid diagram in this set uses standard flowchart/sequence syntax so it renders on GitHub and in most Markdown viewers.
