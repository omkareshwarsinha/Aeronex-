# Security and threat model

## 1. Trust boundaries

```mermaid
flowchart LR
    U[User] -->|input| C[Client app]
    C -->|HTTPS GET, no credentials| OM[Open-Meteo]
    C <-->|local read/write| S[(Device storage)]
    C -->|render| V[UI]
    X[Attacker] -.->| tamper with network | OM
    X -.->| inspect APK / web root | C
    X -.->| physical access | S
```

AERONEX has no server, no account system and no secrets. That removes whole classes of risk (password reuse, session hijack, server-side injection) but does not remove client-side ones.

## 2. Data classified

| Data | Sensitivity | Where it lives | Shared? |
| --- | --- | --- | --- |
| Location searches / coordinates | Moderate (location privacy) | Room / localStorage; last place in DataStore | Sent to Open-Meteo as query parameters |
| GPS fix | Moderate | In memory, then stored as "My location" | Coordinates only, never address |
| Family profile (children, sensitivities, pregnancy) | Potentially sensitive self-reported health context | Room / localStorage only | Never sent anywhere |
| Chat questions and answers | Low–moderate | Room / sessionStorage | Never sent anywhere |
| Settings | Low | DataStore / localStorage | Never sent |
| Saved items, history | Low | Device only | Never sent |

The assistant context never leaves the device. There is no analytics SDK, no crash reporter that uploads text, and no advertising identifier.

## 3. STRIDE-style assessment

| Threat | Type | Mitigation | Residual risk |
| --- | --- | --- | --- |
| Tampered HTTP response changes displayed AQI | Tampering | HTTPS only; strict validation (range/NaN/empty) in mapper; no value is trusted blindly | A compromised Open-Meteo or TLS interception could still alter model output; the app would display it as modelled |
| Malicious query string in search | Injection | Query URL-encoded via Retrofit/`encodeURIComponent`; payload parsed with Gson/`JSON.parse`, never evaluated as HTML; text set via `textContent` | Low |
| API key stolen from client | Information disclosure | No API keys exist. OpenAQ disabled; no AI key; no Mapbox/ads key | None for shipped build |
| Device user reads health profile | Information disclosure | Data is on-device by design; `allowBackup=false`, data extraction rules block backup; OS-level device lock is the user's responsibility | Physical access to an unlocked device can read app data via root/debug tooling |
| Cross-app data leak via FileProvider | Elevation | FileProvider `exported=false`, scoped `file_paths`, grantUriPermissions only for explicit CSV share | Low |
| Stale data mistaken for live | Spoofing / repudiation of meaning | Freshness engine, "Offline · cached" prefix, stale banners, source line, badging | User may still skim past labels |
| Missing value rendered as 0 AQI | Tampering of meaning | Sanitizers keep `null`; UI renders "—"/"Unavailable"; charts break lines; unit tests pin behaviour | None known |
| Service worker serves stale shell after update | Tampering | Versioned cache, network-first navigations, documented cache-bump procedure | Brief staleness until SW update activates |
| Third-party script injection on static host | Tampering | No CDN scripts, no inline user HTML, CSP-friendly architecture; host must still be trusted | Host-level injection (e.g. ad injection by free host) is outside app control |
| Geolocation over HTTP | Information disclosure | Browser requires secure context; app documents HTTPS requirement; manual search always works | None on HTTPS |
| TTS speaks sensitive answer aloud | Information disclosure | Off by default, explicit toggle, rate control, reads only on-screen text | Accidental activation in public space |
| SQL injection into Room | Tampering | Room parameterized queries, no raw SQL from user input | Low |

## 4. Permissions (Android)

Only four permissions are requested: `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`. `android.hardware.location` and `android.hardware.location.gps` are declared `required=false`, so the app installs on devices without GPS. Location is runtime-requested and optional; denial never blocks manual search. No camera, storage, contacts, phone, microphone or background-location permission is requested.

`android:allowBackup="false"`, `fullBackupContent="false"` and `@xml/data_extraction_rules` prevent the on-device store from being copied into cloud backups.

## 5. Web-specific controls

- No cookies. No third-party scripts, fonts, analytics or CDN resources.
- All requests go to `open-meteo.com` hosts; the service worker ignores cross-origin requests.
- `localStorage` is probed and falls back to memory; corrupt JSON falls back to defaults.
- "Delete all local data" removes the app namespace only. The confirmation dialog requires explicit consent.
- Dialogs use native `<dialog>` where available; untrusted strings are inserted as `textContent`, never `innerHTML` (the only `innerHTML` assignments are static SVG markup strings).
- `robots.txt`/`sitemap.xml` contain no tracking.

## 6. Signing and distribution

The release APK is signed with a keystore stored **outside** the project (`$HOME/aeronex-release.keystore`). Passwords are supplied through environment variables at build time and are not in source, Gradle files, README files or the repository. The verified certificate fingerprint is recorded in `FINAL_BUILD_REPORT.md`. The debug APK uses the standard debug key and carries the `.debug` application-id suffix.

Release minification (R8) is intentionally disabled for this build because no device smoke test was possible; the ProGuard rules are present and ready. This is an explicit risk trade-off documented in `LIMITATIONS_AND_RISKS.md`.

## 7. Known limitations of this model

- A free static host controls the HTML it serves; AERONEX cannot defend against host-level ad injection. Use paid/ad-free hosting if that matters.
- Open-Meteo model output is not a measurement. Displaying it accurately is a labelling control, not a security control.
- No independent security audit or penetration test was performed. No device-based runtime permission flow test was performed.
