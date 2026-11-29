/* AERONEX service worker.
 *
 * Goal: the shell loads even without a connection. It never caches provider
 * responses — a cached air-quality payload must never be presented as live.
 * The app itself handles cached snapshots and labels them "Offline · cached".
 *
 * Strategy:
 *   navigations          -> network first, cached shell as fallback
 *   same-origin static   -> stale while revalidate
 *   cross-origin (API)   -> untouched
 */
var CACHE = "aeronex-shell-v2";
var SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/css/style.css",
  "./assets/css/components.css",
  "./assets/css/responsive.css",
  "./assets/js/storage.js",
  "./assets/js/api.js",
  "./assets/js/engine.js",
  "./assets/js/charts.js",
  "./assets/js/dashboard.js",
  "./assets/js/assistant.js",
  "./assets/js/planner.js",
  "./assets/js/insights.js",
  "./assets/js/app.js",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/favicon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(SHELL.map(function (path) {
        return cache.add(new Request(path, { cache: "reload" })).catch(function () {
          // One missing file must not prevent installation.
          return null;
        });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key.indexOf("aeronex-shell-") === 0 && key !== CACHE;
      }).map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never touch Open-Meteo

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put("./index.html", copy); });
        }
        return response;
      }).catch(function () {
        return caches.match("./index.html").then(function (cached) {
          return cached || caches.match("./");
        });
      })
    );
    return;
  }

  var isStatic = url.pathname.indexOf("/assets/") !== -1 ||
    /\/manifest\.json$/.test(url.pathname) ||
    /\/favicon[^/]*$/.test(url.pathname) ||
    /\/robots\.txt$/.test(url.pathname);
  if (!isStatic) return;

  event.respondWith(
    caches.match(request).then(function (cached) {
      var network = fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
