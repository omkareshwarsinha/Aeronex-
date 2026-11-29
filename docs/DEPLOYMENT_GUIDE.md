# Deployment guide

## 1. Android

### Distribution artefacts

| File | Package | Size | Signing |
| --- | --- | --- | --- |
| `02_ANDROID_APP/APK/AERONEX-debug.apk` | `com.omniintellaeronex.r.debug` | 19,466,618 B (19 MB) | Android debug key |
| `02_ANDROID_APP/APK/AERONEX-release.apk` | `com.omniintellaeronex.r` | 16,110,134 B (16 MB) | Self-signed release key, verified |

Submit the **release APK**. The debug variant is provided for development and side-by-side installation. Certificate fingerprint: see `FINAL_BUILD_REPORT.md`.

### Steps

1. Copy `AERONEX-release.apk` to the target device or upload it to the competition portal.
2. Allow installation from unknown sources if not using a store.
3. Verify the installer shows the app name "AERONEX" and package `com.omniintellaeronex.r`.
4. First launch: choose a location (search, or "Use my location" with permission). Home loads modelled data over the internet.
5. Confirm the `MODELLED` badge and the source line are visible.

No server setup, API key, environment variable or database migration is required. The app needs internet access; location permission is optional.

### Rebuilding the signed APK

Follow `BUILD_GUIDE.md` section 4. Never place the keystore or passwords in the project folder.

## 2. Web — InfinityFree

Full step-by-step instructions are in `03_WEB_VERSION/DEPLOYMENT_GUIDE.md`. Summary:

1. Create an InfinityFree site (free subdomain or your own domain).
2. Open **File Manager → htdocs** and delete the placeholder index file.
3. Upload the **contents** of `03_WEB_VERSION/` so `index.html` sits directly in `htdocs/`.
4. Enable **Free SSL** and force HTTPS.
5. Replace `example.com` in `robots.txt` and `sitemap.xml` with your domain.
6. Visit `https://your-domain/` and run the smoke checks: location search, location switch, AQI scale toggle, assistant question, planner comparison, Insights export, reload and offline mode.

### Deployment invariants

- All nine JS files must be present, including `engine.js`. Its absence produces a blank page.
- `index.html` must be the root document; the app uses relative paths throughout.
- HTTPS is required for the service worker and the browser geolocation API. Manual search works without it.
- Never add an API key to the web root. OpenAQ stays disabled.

### Ready-made upload archives

| Archive | Size | Contents |
| --- | ---: | --- |
| `AERONEX_WEB_INFINITYFREE.zip` | 0.18 MB | The web site at the archive root — extract into `htdocs/` and it runs |
| `AERONEX_GIT_READY.zip` | 0.25 MB | Web site at repository root, `docs/` with all documentation, `.nojekyll`, repository README and final report |

Neither archive contains APKs, Gradle build folders or credentials, and both are well under the 9 MB upload limit.

### Other hosts

Netlify Drop, Cloudflare Pages and GitHub Pages work by publishing `03_WEB_VERSION` as the site root. For a subpath deployment, update `manifest.json`'s `scope`/`start_url`; scripts and CSS already use relative URLs.

## 3. Verification after deployment

| Check | How | Expected |
| --- | --- | --- |
| HTTPS certificate | browser padlock | Valid |
| Manifest reachable | `<domain>/manifest.json` | JSON with name and icons |
| Icons reachable | `<domain>/assets/icons/icon-192.png` | Image loads |
| Service worker | DevTools → Application → Service Workers | Activated |
| No console errors | DevTools → Console | No uncaught exceptions |
| Provider call | DevTools → Network | 200 from `air-quality-api.open-meteo.com` |
| Offline shell | toggle offline + reload | App shell loads, cached snapshot labelled |
| CSV | Insights → Export CSV | File downloads with provenance header |

## 4. Rollback

Because the site is static, rollback is copying the previous file set back into `htdocs/` (or re-uploading from a known-good copy). The service worker cache is versioned as `aeronex-shell-vN`; increment `CACHE` in `sw.js` when redeploying so clients pick up new assets.

## 5. Not performed

No InfinityFree account was available during development, so the site was validated locally with a static HTTP server and a headless DOM harness — not on the target host. See `FINAL_BUILD_REPORT.md`.
