# Deploying the AERONEX web version

The web version is a plain static site. There is no build step, no Node server, no database and no environment variable to configure. Upload the files and it runs.

## 1. Prepare the upload

Folder to upload: `03_WEB_VERSION/` — upload its **contents**, so that `index.html` lands directly in the web root.

```
index.html
manifest.json
sw.js
.htaccess          (optional, but recommended on InfinityFree)
robots.txt
sitemap.xml
README.md
DEPLOYMENT_GUIDE.md
assets/
  css/    style.css, components.css, responsive.css
  js/     storage.js, api.js, engine.js, charts.js, dashboard.js,
          assistant.js, planner.js, insights.js, app.js
  icons/  icon-192.png, icon-512.png, icon-maskable-512.png,
          apple-touch-icon.png, favicon.png, favicon-16.png,
          icon-source-512.png
```

Before uploading, replace `example.com` in `sitemap.xml` with your real domain — this file is optional and does not affect the app. `robots.txt` deliberately contains no placeholder sitemap URL. The ready-made `AERONEX_WEB_INFINITYFREE.zip` in the project root already has this exact layout: unzip it into `htdocs/`.

Checklist:

- `index.html` is at the web root (not inside a nested `AERONEX/03_WEB_VERSION/` folder).
- All nine `assets/js/*.js` files are present — in particular `engine.js`; without it the page will render nothing.
- Script order in `index.html` is: storage, api, engine, charts, dashboard, assistant, planner, insights, app.
- The site is served over HTTPS. This is required for the service worker and for "Use my location".

## 2. InfinityFree (free hosting)

1. Create an account at InfinityFree and add a website. You can use a free subdomain (for example `yourname.infinityfreeapp.com`) or point a domain you own with the DNS records they give you.
2. In the **Control Panel**, open **File Manager** → `htdocs/`.
3. Delete the default `index.php`/`index.html` placeholder if present.
4. Upload every file and folder listed in section 1 into `htdocs/`. The Online File Manager has an **Upload** button; FTP also works (credentials are in **FTP/File Manager** in the panel).
5. Make sure `index.html` is at `htdocs/index.html`. InfinityFree serves that file first for `/`.
6. In the control panel, open **SSL** and enable **Free SSL**. Wait for issuance, then force HTTPS.
7. Visit `https://your-domain/`. You should see the aurora background, five bottom-nav items and a loading Home view.
8. Allow a few seconds for the first Open-Meteo request. If a banner says the provider is unreachable, check your browser console/network tab; the app will show the last cached snapshot if one exists.
9. Test: change location, switch AQI scale, open the assistant and ask a question, run a travel comparison, export a CSV from Insights, then reload.

Notes specific to InfinityFree:

- The account's advertising policy must be respected. This app contains no ad code; if the host injects an ad script, it does not affect app logic.
- InfinityFree has no Node.js runtime, which is why this build uses classic scripts. Do not add an ES-module build unless you change the hosting plan.
- PHP files are not used; do not rename any `.js` or `.json` file to `.php`.
- `.json` and `.js` are served with standard MIME types by the control panel. If your setup returns `text/plain`, fix the MIME mapping before expecting PWA install prompts.

## 3. Other static hosts

**Netlify / Cloudflare Pages / GitHub Pages:** create a site whose publish directory is `03_WEB_VERSION` (or drag that folder into Netlify Drop). Set `index.html` as the entry file. All three provide HTTPS automatically. For GitHub Pages under a subpath, set `"scope"` and `"start_url"` in `manifest.json` to the subpath and keep every link relative — the app already uses relative paths.

**Any Apache/Nginx host:** copy the folder to the document root and ensure the server returns `text/javascript` for `.js` and `application/manifest+json` (or `application/json`) for `.json`. No rewrite rules are needed; routing uses URL hashes.

## 4. Local testing

```sh
cd 03_WEB_VERSION
python3 -m http.server 8080
```

Open `http://localhost:8080`. `localhost` counts as a secure context, so the service worker can register. To test the offline path: load a location once, then toggle your browser's offline mode and reload — the shell should load and the app should show the last saved snapshot with an "Offline · cached" label.

To clear the service worker during development, use DevTools → Application → Storage → Clear site data, or unregister it in the Service Workers panel.

## 5. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Blank page, console says `Aeronex is undefined` | A script file is missing or blocked | Upload all nine JS files in the order listed above |
| Spinner never ends | Provider request blocked by network or ad blocker | Check the browser Network tab; try another network; wait and retry |
| "The air-quality model returned no values" | Open-Meteo has no coverage for the point (open ocean, some remote areas) | Choose a nearby inland location; this is not treated as zero |
| PWA install prompt does not appear | Site is not on HTTPS, or icons/manifest missing | Enable SSL and confirm `manifest.json` and icons are reachable |
| "Use my location" is denied | Browser permission or insecure context | Allow location permission and use HTTPS |
| Old content after an update | Service worker cached the shell | Increment `CACHE` in `sw.js`, republish, and hard-reload |

## 6. Security reminder

Never put an API key in this folder. Anything under the web root is public. OpenAQ remains disabled for that reason; a key-backed provider would need a server-side proxy, which is outside this static-host design.
