# AERONEX web verification

These scripts test the static web client in this repository. No build step is needed for the app itself; these are developer checks only.

```sh
cd tests
npm install          # installs linkedom only (no app dependency)
npm run check        # syntax-check every JS file
npm test             # 66 headless DOM assertions with a mocked Open-Meteo provider
npm run test:live    # calls the real Open-Meteo API through assets/js/api.js
```

`harness.js` builds a DOM with linkedom, stubs canvas/dialog/storage/timers/speech, mocks Open-Meteo payloads, and exercises rendering, routing, modals, forms, offline fallback, partial and empty payloads, CSV export, theme toggle, hidden-banner behaviour and the six deterministic engines.

`live-check.js` loads the real `assets/js/api.js` and fetches live data from Open-Meteo, confirming the exact request shape used in production (no unsupported `daily` parameter) and the locally derived five-day outlook.

Both scripts are intentionally dependency-light so the repository stays well under the 10 MB submission limit.
