# Limitations and risks

This document is intentionally blunt. It separates what was verified from what was assumed.

## 1. Verification limits

| Limitation | Impact | Mitigation / next step |
| --- | --- | --- |
| **No Android device or emulator was attached** (`adb devices` empty) | No runtime smoke test, no permission-flow test, no gesture/rotation test, no accessibility service check, no real-device performance measurement | Compile, 41 unit tests, APK signature and manifest inspection all passed. Run the M1–M12 manual checklist in `TEST_CASES.md` before public submission |
| **No desktop browser** | No visual screenshot review of the real web layout | Headless DOM harness with 66 assertions covers logic and DOM wiring; a real browser pass is still required |
| **No InfinityFree account** | Target-host behaviour (MIME types, HTTPS, injected ads, file-manager quirks) unverified | Deploy locally with `python3 -m http.server` and follow `03_WEB_VERSION/DEPLOYMENT_GUIDE.md` on the real host |
| **Release minification disabled** | APK is larger than it could be; R8 has never run | Correct trade-off without a device test; `proguard-rules.pro` is ready for a device-tested release |
| **compileSdk 36 with AGP 8.9.2** | Uses `android.suppressUnsupportedCompileSdk=36`; officially AGP 8.9.2 targets 35 | Both variants assemble successfully; prefer AGP with official 36 support in a future toolchain update |
| **Self-signed release key** | Some stores/portals may require a different key or upload signing | Keystore is outside the project; a new signed build takes one command with the env vars |

## 2. Data limitations

- **Open-Meteo is a model.** Every value is modelled output. It can differ from what a local station reports, especially in complex terrain or during localised events. The app labels this everywhere but a user skimming the gauge may still treat it as a measurement.
- **No active station provider.** OpenAQ is disabled because it needs a key that cannot be safely embedded in a public client. Consequently there is no `STATION_OBSERVATION` data, no station identity and no sensor reading in this release.
- **CPCB AQI unavailable.** NH₃ is required by CPCB and is not returned by Open-Meteo. The engine and tests exist; the UI does not show a CPCB number.
- **Averaging windows.** Official AQI requires fixed station averaging windows. AERONEX breakpoint sub-indices apply published tables to modelled concentrations for comparison and planning; they are labelled estimates and are not official AQI.
- **Hourly forecast uncertainty.** Planner windows rank modelled hours against each other; they cannot guarantee safety at a particular time.
- **Weather is best-effort.** If the weather request fails, the air-quality snapshot still loads and the weather card is hidden.
- **Coverage gaps.** Some coordinates (open ocean, remote areas) have no model values. The app reports this as an error; it does not display zero.

## 3. Product limitations

- **Indoor air is not measured.** Indoor guidance is general evidence plus an outdoor reference. It cannot tell you the actual PM2.5 in your kitchen. A user who wants indoor measurements needs a sensor.
- **Assistant is not a language model.** It matches keywords and uses fixed templates. It cannot answer arbitrary questions, remember context across a device restart, or reason about data it was not given. It deliberately refuses to guess.
- **No medical advice.** All health-adjacent text is general information. Symptoms require medical attention, not an app answer.
- **Web background refresh.** Browsers do not run reliable periodic background jobs. The web app refreshes on open/online/reconnect only. The stored "refresh interval" preference is informational on web.
- **Geocoding is third-party.** Place search comes from Open-Meteo's geocoding API; users cannot add arbitrary coordinates by name offline. GPS coordinates are labelled "My location" and are not reverse-geocoded.
- **No sync.** Data is per-device. Switching phones loses history unless the user exports CSV.
- **English only** in this release (`resourceConfigurations += "en"`), though RTL is declared as supported.

## 4. Security and privacy risks

- Free static hosts may inject advertising scripts; AERONEX cannot control host-level injection. Use ad-free hosting where that matters.
- A user with root/debug access to an unlocked device can read local app data. `allowBackup=false` prevents cloud backup but is not encryption.
- The hostname and request parameters of Open-Meteo calls reveal approximate searched locations to the network operator. HTTPS protects content, not the destination.
- TTS is off by default but can speak an answer aloud in a public place if enabled.

## 5. Maintenance risks

- Upstream Open-Meteo variable names or breakpoint tables can change. Both platforms duplicate the tables, so any change must update Kotlin, JS and tests together (see `TEST_CASES.md` regression guards).
- The Termux AAPT2 override and the compileSdk suppression flag are host-specific and must be removed/adjusted on a normal desktop CI runner.
- The service worker cache name must be bumped on each web redeploy or clients may briefly keep the old shell.

## 6. Deliberate non-goals

No account, no cloud storage, no push notifications, no ad SDK, no embedded API keys, no WebView-based UI, no React Native/Flutter/Compose, no fake buttons, no hardcoded live readings, no fake AI responses, and no presentation of model output as sensor data.

## 7. Recommendation before public submission

1. Run the manual device checklist M1–M12.
2. Do one real-browser visual pass on desktop and phone.
3. Deploy to InfinityFree and repeat the post-deployment checks in `DEPLOYMENT_GUIDE.md`.
4. Decide whether to enable R8 after a device-tested release.
