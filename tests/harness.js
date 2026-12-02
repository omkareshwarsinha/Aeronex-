/* Headless smoke test for AERONEX web app using linkedom + a mocked provider. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { parseHTML } = require("linkedom");

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const { window, document } = parseHTML(html);

const errors = [];
function note(msg) { console.log("• " + msg); }

/* ---------- storage ---------- */
function makeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    key: (i) => Array.from(map.keys())[i] ?? null,
    get length() { return map.size; },
    _map: map
  };
}
const localStorage = makeStorage();
const sessionStorage = makeStorage();

/* ---------- canvas ---------- */
function ctxStub() {
  const noop = () => {};
  const gradient = { addColorStop: noop };
  return {
    setTransform: noop, clearRect: noop, save: noop, restore: noop,
    createRadialGradient: () => gradient, createLinearGradient: () => gradient,
    beginPath: noop, arc: noop, fill: noop, stroke: noop, moveTo: noop, lineTo: noop,
    closePath: noop, fillText: noop, setLineDash: noop, measureText: () => ({ width: 10 }),
    lineWidth: 1, strokeStyle: "", fillStyle: "", font: "", textAlign: "", textBaseline: "",
    shadowColor: "", shadowBlur: 0, lineCap: "", lineJoin: ""
  };
}
document.querySelectorAll("canvas").forEach((canvas) => {
  canvas.getContext = () => ctxStub();
  canvas.getBoundingClientRect = () => ({ width: 320, height: 220, left: 0, top: 0, right: 320, bottom: 220 });
});

/* linkedom exposes a read-only value on <select>; browsers allow assignment. */
document.querySelectorAll("select").forEach((select) => {
  let current = select.value;
  Object.defineProperty(select, "value", {
    configurable: true,
    get() { return current; },
    set(next) { current = String(next); }
  });
});

/* ---------- dialogs ---------- */
document.querySelectorAll("dialog").forEach((d) => {
  d.showModal = function () { this.open = true; };
  d.close = function () { this.open = false; };
});

/* linkedom does not implement form.reset; browsers do. */
document.querySelectorAll("form").forEach((form) => {
  if (typeof form.reset !== "function") form.reset = function () {};
});

/* ---------- fetch mock ---------- */
let offline = false;
const seenUrls = [];
const MOCK_NOW = Date.now();
const isoHour = (h) => new Date(MOCK_NOW + h * 3600000).toISOString().slice(0, 13) + ":00";
const isoDay = (d) => new Date(MOCK_NOW + d * 86400000).toISOString().slice(0, 10);
const AIR = {
  latitude: 28.6, longitude: 77.2, timezone: "Asia/Kolkata",
  current: {
    time: isoHour(0),
    pm10: 188.4, pm2_5: 96.2, carbon_monoxide: 1440.0, nitrogen_dioxide: 61.5,
    sulphur_dioxide: 18.2, ozone: 74.0, us_aqi: 168, european_aqi: 92
  },
  hourly: (() => {
    const time = [], pm10 = [], pm2_5 = [], co = [], no2 = [], so2 = [], o3 = [], us = [], eu = [];
    for (let i = 0; i < 120; i += 1) {
      const d = new Date(MOCK_NOW - 48 * 3600000 + i * 3600000);
      const iso = d.toISOString().slice(0, 13) + ":00";
      time.push(iso);
      const wave = Math.sin(i / 6) * 30 + 70;
      pm10.push(Math.round(150 + wave));
      pm2_5.push(Math.round(60 + wave / 2));
      co.push(900 + i);
      no2.push(40 + (i % 20));
      so2.push(12 + (i % 7));
      o3.push(60 + (i % 30));
      us.push(Math.round(120 + wave));
      eu.push(Math.round(60 + wave / 3));
    }
    return { time, pm10, pm2_5, carbon_monoxide: co, nitrogen_dioxide: no2, sulphur_dioxide: so2, ozone: o3, us_aqi: us, european_aqi: eu };
  })(),
  daily: {
    time: [0, 1, 2, 3, 4].map(isoDay),
    pm10_max: [210, 190, null, 175, 160],
    pm2_5_max: [110, 95, null, 88, 80],
    us_aqi_max: [180, 165, null, 150, 140],
    european_aqi_max: [95, 88, null, 80, 74]
  }
};
const WEATHER = {
  timezone: "Asia/Kolkata",
  current: {
    time: isoHour(0), temperature_2m: 27.4, relative_humidity_2m: 46,
    apparent_temperature: 28.1, precipitation: 0, weather_code: 2,
    wind_speed_10m: 11.2, wind_direction_10m: 240, is_day: 1
  }
};
const GEO = {
  results: [
    { id: 1, name: "Mumbai", admin1: "Maharashtra", country: "India", country_code: "IN", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata", population: 12691836 },
    { id: 2, name: "London", admin1: "England", country: "United Kingdom", country_code: "GB", latitude: 51.5085, longitude: -0.1257, timezone: "Europe/London", population: 8961989 }
  ]
};

function response(payload, status) {
  return {
    status: status || 200,
    ok: (status || 200) < 400,
    json: () => Promise.resolve(payload)
  };
}

function fetchMock(url) {
  seenUrls.push(url);
  if (offline) return Promise.reject(new TypeError("network down"));
  if (url.includes("geocoding-api")) return Promise.resolve(response(GEO));
  if (url.includes("air-quality-api")) return Promise.resolve(response(AIR));
  if (url.includes("api.open-meteo.com")) return Promise.resolve(response(WEATHER));
  return Promise.resolve(response({}, 404));
}

/* ---------- window shims ---------- */
const sandboxWindow = window;
Object.defineProperty(document, "readyState", { value: "complete", configurable: true });
sandboxWindow.localStorage = localStorage;
sandboxWindow.sessionStorage = sessionStorage;
sandboxWindow.fetch = fetchMock;
sandboxWindow.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
sandboxWindow.devicePixelRatio = 2;
sandboxWindow.scrollTo = () => {};
sandboxWindow.confirm = () => false;
sandboxWindow.alert = () => {};
sandboxWindow.speechSynthesis = { cancel() {}, speak() {} };
sandboxWindow.SpeechSynthesisUtterance = function (t) { this.text = t; };
sandboxWindow.location = { hash: "", href: "http://localhost/", protocol: "http:", hostname: "localhost" };
sandboxWindow.history = {
  replaceState(_state, _title, url) {
    if (typeof url === "string" && url.charAt(0) === "#") sandboxWindow.location.hash = url;
  },
  pushState(_state, _title, url) {
    if (typeof url === "string" && url.charAt(0) === "#") sandboxWindow.location.hash = url;
  }
};
sandboxWindow.requestAnimationFrame = (fn) => setTimeout(() => fn(Date.now()), 0);
sandboxWindow.cancelAnimationFrame = (id) => clearTimeout(id);

const sandbox = {
  window: sandboxWindow,
  document,
  localStorage,
  sessionStorage,
  navigator: { language: "en-IN", geolocation: undefined },
  fetch: fetchMock,
  AbortController: global.AbortController,
  Blob: global.Blob,
  URL: { createObjectURL: () => "blob:mock", revokeObjectURL: () => {} },
  setTimeout, clearTimeout, setInterval, clearInterval,
  console, Promise, Map, Set, Date, Math, JSON, Intl, Number, String, Object, Array,
  isFinite, parseFloat, parseInt, RegExp, Error, TypeError,
  ResizeObserver: class { observe() {} disconnect() {} },
  confirm: sandboxWindow.confirm,
  speechSynthesis: sandboxWindow.speechSynthesis,
  SpeechSynthesisUtterance: sandboxWindow.SpeechSynthesisUtterance,
  requestAnimationFrame: sandboxWindow.requestAnimationFrame,
  cancelAnimationFrame: sandboxWindow.cancelAnimationFrame
};
sandbox.globalThis = sandbox;
sandbox.self = sandboxWindow;

const context = vm.createContext(sandbox);

const scripts = ["storage.js", "api.js", "engine.js", "charts.js", "dashboard.js", "assistant.js", "planner.js", "insights.js", "app.js"];
for (const file of scripts) {
  const code = fs.readFileSync(path.join(ROOT, "assets/js", file), "utf8");
  try {
    vm.runInContext(code, context, { filename: file });
    note("loaded " + file);
  } catch (error) {
    errors.push(file + ": " + error.stack);
    console.error("LOAD FAIL " + file + "\n" + error.stack);
  }
}

const Aeronex = sandboxWindow.Aeronex;

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function flush(rounds) {
  let p = Promise.resolve();
  for (let i = 0; i < (rounds || 8); i += 1) {
    p = p.then(() => new Promise((r) => setTimeout(r, 5)));
  }
  return p;
}

function text(id) {
  const node = document.getElementById(id);
  return node ? node.textContent : "(missing #" + id + ")";
}

function assert(condition, label) {
  if (condition) console.log("  PASS " + label);
  else { console.log("  FAIL " + label); errors.push("assert: " + label); }
}

(async () => {
  await flush(10);

  console.log("\n=== initial render ===");
  assert(!!Aeronex, "namespace exists");
  assert(Aeronex.engine && typeof Aeronex.engine.primaryAssessment === "function", "engine exported");
  assert(text("aqiValue") !== "—" && /^\d+$/.test(text("aqiValue")), "AQI value rendered: " + text("aqiValue"));
  assert(text("aqiCategory").length > 2, "category rendered: " + text("aqiCategory"));
  assert(document.getElementById("pollutantGrid").children.length === 6, "6 pollutant cards");
  assert(document.getElementById("forecastRow").children.length === 5, "5 forecast cards derived from hourly");
  assert(Aeronex.app.state.snapshot.daily[0].derivedFromHourly === true, "daily outlook marked as derived from hourly");
  assert(document.getElementById("windowList").children.length >= 1, "planner windows rendered: " + document.getElementById("windowList").children.length);
  assert(text("topLocationLabel") === "New Delhi", "top location label");
  assert(document.getElementById("offlineBanner").hidden !== false, "offline banner hidden");

  console.log("\n=== theme toggle ===");
  assert(document.documentElement.getAttribute("data-theme") === "dark", "default theme dark");
  document.getElementById("themeToggle").dispatchEvent(new sandboxWindow.Event("click"));
  await flush(2);
  assert(document.documentElement.getAttribute("data-theme") === "light", "top-bar toggle switches to light");
  assert(Aeronex.storage.getSettings().theme === "light", "theme persisted");
  assert(document.getElementById("themeToggleIcon").getAttribute("href") === "#i-moon", "icon becomes moon in light mode");
  document.getElementById("themeToggle").dispatchEvent(new sandboxWindow.Event("click"));
  await flush(2);
  assert(document.documentElement.getAttribute("data-theme") === "dark", "toggle switches back to dark");

  console.log("\n=== assistant ===");
  Aeronex.assistant.send("What is the air quality like right now?");
  await flush(2);
  const chat = document.getElementById("chatList");
  assert(chat.children.length >= 2, "chat has user + assistant messages: " + chat.children.length);
  Aeronex.assistant.send("Which pollutant is the main concern?");
  Aeronex.assistant.send("When is the better time to go outside?");
  Aeronex.assistant.send("What should I do indoors?");
  await flush(2);
  assert(chat.children.length >= 8, "chat grew to " + chat.children.length);

  console.log("\n=== planner emissions ===");
  Aeronex.planner.compare("12");
  await flush(2);
  const emissions = document.getElementById("emissionResults");
  assert(emissions.children.length >= 5, "emission rows: " + emissions.children.length);

  console.log("\n=== insights ===");
  Aeronex.insights.setState({ snapshot: Aeronex.app.state.snapshot });
  await flush(2);
  assert(text("dataPoints").includes("stored values"), "insights data points: " + text("dataPoints"));
  assert(document.getElementById("pollutantChips").children.length === 6, "6 pollutant chips");
  const trends = document.getElementById("trendList");
  assert(trends.children.length >= 1, "trend list populated: " + trends.children.length);

  console.log("\n=== export csv ===");
  let exportThrew = false;
  try { Aeronex.insights.exportCsv(); } catch (e) { exportThrew = true; errors.push("exportCsv: " + e.message); }
  assert(!exportThrew, "CSV export did not throw");

  console.log("\n=== search ===");
  await Aeronex.api.searchLocations("Mum").then((list) => {
    assert(list.length === 2 && list[0].name === "Mumbai", "geocoding returns Mumbai");
  }).catch((e) => { errors.push("search: " + e.message); assert(false, "search"); });

  console.log("\n=== location switch ===");
  const mumbai = { name: "Mumbai", admin1: "Maharashtra", country: "India", latitude: 19.076, longitude: 72.8777, timezone: "Asia/Kolkata" };
  await Aeronex.app.load(mumbai, { showSpinner: true });
  await flush(4);
  assert(text("homeLocationName") === "Mumbai", "switched to Mumbai: " + text("homeLocationName"));

  console.log("\n=== offline fallback ===");
  offline = true;
  await Aeronex.app.load(mumbai, { showSpinner: true });
  await flush(4);
  assert(Aeronex.app.state.snapshot && Aeronex.app.state.snapshot.fromCache === true, "cached snapshot used offline");
  assert(document.getElementById("offlineBanner").hidden === false, "offline banner shown");
  assert(text("aqiValue") !== "—", "AQI still displayed from cache: " + text("aqiValue"));
  offline = false;

  console.log("\n=== settings scale switch ===");
  const euInput = document.querySelector('input[name="aqiScale"][value="eu"]');
  euInput.checked = true;
  euInput.dispatchEvent(new sandboxWindow.Event("change"));
  await flush(2);
  assert(text("aqiCaption").toUpperCase().includes("EU"), "EU scale active: " + text("aqiCaption"));

  console.log("\n=== profiles ===");
  Aeronex.storage.upsertProfile({ id: 0, name: "Test home", householdSize: 4, hasChildren: true, sensitivities: ["RESPIRATORY"], isPrimary: true });
  assert(Aeronex.storage.primaryProfile().name === "Test home", "profile persisted");

  console.log("\n=== engine unit checks ===");
  const a = Aeronex.engine.usEpaEstimate({ PM2_5: 96.2, PM10: 188.4, O3: 74, NO2: 61.5, SO2: 18.2, CO: 1440 }, 24);
  assert(a.value !== null && a.value >= 150, "AERONEX US estimate for Delhi: " + a.value);
  assert(Aeronex.engine.primaryAssessment(Aeronex.app.state.snapshot, "us").isProviderSupplied === true, "primary AQI is provider supplied");
  const emptyPlan = Aeronex.engine.plan({ hourly: [] }, null, Date.now(), 24);
  assert(emptyPlan.windows.length === 0 && /No hourly/.test(emptyPlan.summary), "empty plan handled without inventing data");
  const indoor = Aeronex.engine.indoorGuidance(Aeronex.app.state.snapshot, null, 0, Date.now());
  assert(indoor.items.length > 0 && indoor.purifierSizing === null, "indoor guidance without room area");
  const zero = Aeronex.engine.usEpaEstimate({ PM2_5: null }, 24);
  assert(zero.value === null && zero.severity === "UNKNOWN", "missing pollutant is not treated as zero");
  const csv = Aeronex.engine.analyseReadings([], Date.now(), 24);
  assert(csv.dataPoints === 0, "empty history reports zero data points");

  console.log("\n=== modal wiring ===");
  document.getElementById("topSettings").dispatchEvent(new sandboxWindow.Event("click"));
  assert(document.getElementById("settingsModal").open === true, "settings modal opens");
  document.querySelector('#settingsModal [data-close="settingsModal"]').dispatchEvent(new sandboxWindow.Event("click"));
  assert(!document.getElementById("settingsModal").open, "settings modal closes");

  document.getElementById("topFamily").dispatchEvent(new sandboxWindow.Event("click"));
  assert(document.getElementById("familyModal").open === true, "family modal opens");
  assert(document.getElementById("profileList").children.length >= 1, "profile card rendered");
  document.getElementById("addProfile").dispatchEvent(new sandboxWindow.Event("click"));
  assert(document.getElementById("profileModal").open === true, "profile editor opens");

  const pForm = document.getElementById("profileForm");
  document.getElementById("profileName").value = "Second home";
  document.getElementById("profileHousehold").value = "2";
  document.getElementById("profileOlder").checked = true;
  pForm.dispatchEvent(new sandboxWindow.Event("submit"));
  await flush(2);
  assert(Aeronex.storage.getProfiles().length === 2, "second profile saved: " + Aeronex.storage.getProfiles().length);

  document.getElementById("topLocation").dispatchEvent(new sandboxWindow.Event("click"));
  assert(document.getElementById("locationModal").open === true, "location modal opens");
  const modalInput = document.getElementById("modalSearchInput");
  modalInput.value = "Lon";
  modalInput.dispatchEvent(new sandboxWindow.Event("input"));
  await wait(600);
  await flush(6);
  assert(document.getElementById("modalResults").children.length >= 1, "modal search results rendered");

  console.log("\n=== indoor modal ===");
  document.getElementById("openIndoor").dispatchEvent(new sandboxWindow.Event("click"));
  assert(document.getElementById("indoorModal").open === true, "indoor modal opens");
  assert(document.getElementById("indoorList").children.length >= 3, "indoor guidance items: " + document.getElementById("indoorList").children.length);
  document.getElementById("cadrArea").value = "24";
  document.getElementById("cadrForm").dispatchEvent(new sandboxWindow.Event("submit"));
  await flush(2);
  assert(document.getElementById("cadrCard").hidden === false, "CADR card revealed");
  assert(/m³\/h/.test(text("cadrValue")), "CADR value computed: " + text("cadrValue"));

  console.log("\n=== insights range chips ===");
  const chip7 = document.querySelector('#rangeRow .chip[data-hours="168"]');
  chip7.dispatchEvent(new sandboxWindow.Event("click", { bubbles: true }));
  await flush(2);
  assert(text("dataPoints").includes("7 days") || text("dataPoints").includes("Last 7 days"), "7-day range selected: " + text("dataPoints"));

  console.log("\n=== navigation ===");
  Aeronex.app.showView("insights");
  assert(document.getElementById("view-insights").classList.contains("is-active"), "insights view active");
  assert(!document.getElementById("view-home").classList.contains("is-active"), "home view inactive");
  assert(sandboxWindow.location.hash === "#insights", "hash updated: " + sandboxWindow.location.hash);
  Aeronex.app.showView("home");

  console.log("\n=== compare mode ===");
  Aeronex.storage.toggleSaved({ name: "Delhi", country: "India", latitude: 28.61, longitude: 77.21, timezone: "Asia/Kolkata" });
  Aeronex.storage.toggleSaved({ name: "Mumbai", country: "India", latitude: 19.07, longitude: 72.87, timezone: "Asia/Kolkata" });
  document.getElementById("compareToggle").dispatchEvent(new sandboxWindow.Event("click"));
  await flush(2);
  assert(document.getElementById("comparisonPanel").hidden === false, "comparison panel shown");
  const savedItems = document.querySelectorAll("#savedList .location-item");
  assert(savedItems.length >= 2, "saved locations listed: " + savedItems.length);
  savedItems[0].dispatchEvent(new sandboxWindow.Event("click"));
  savedItems[1].dispatchEvent(new sandboxWindow.Event("click"));
  await flush(2);
  assert(document.getElementById("runComparison").disabled === false, "compare button enabled");
  document.getElementById("runComparison").dispatchEvent(new sandboxWindow.Event("click"));
  await flush(10);
  assert(document.getElementById("comparisonResults").children.length >= 2, "comparison rows: " + document.getElementById("comparisonResults").children.length);
  document.getElementById("compareToggle").dispatchEvent(new sandboxWindow.Event("click"));

  console.log("\n=== partial / null provider data ===");
  const partial = JSON.parse(JSON.stringify(AIR));
  partial.current = { time: isoHour(0), pm2_5: null, pm10: 120, us_aqi: null, european_aqi: 55 };
  partial.hourly.pm2_5 = partial.hourly.pm2_5.map(() => null);
  partial.hourly.us_aqi = partial.hourly.us_aqi.map(() => null);
  const savedAir = AIR.current;
  AIR.current = partial.current;
  AIR.hourly.pm2_5 = partial.hourly.pm2_5;
  AIR.hourly.us_aqi = partial.hourly.us_aqi;
  await Aeronex.app.load({ name: "Partial", country: "Test", latitude: 10, longitude: 10, timezone: "UTC" });
  await flush(4);
  const ps = Aeronex.app.state.snapshot;
  assert(ps && ps.values.PM2_5 === null, "PM2.5 stays null, not zero");
  assert(ps && ps.values.PM10 === 120, "PM10 preserved");
  assert(Aeronex.app.state.assessment.value !== null, "EU fallback index used: " + (Aeronex.app.state.assessment.value));
  assert(text("aqiValue") !== "—", "gauge still renders from EU index");
  AIR.current = savedAir;
  AIR.hourly.pm2_5 = partial.hourly.pm2_5.map((v, i) => Math.round(60 + Math.sin(i / 6) * 15));
  AIR.hourly.us_aqi = partial.hourly.us_aqi.map((v, i) => Math.round(120 + Math.sin(i / 6) * 30));

  console.log("\n=== empty provider + no cache ===");
  const savedJson = AIR.current;
  AIR.current = {};
  AIR.hourly = { time: [] };
  AIR.daily = { time: [] };
  await Aeronex.app.load({ name: "Nowhere", country: "Ocean", latitude: 0, longitude: -140, timezone: "UTC" });
  await flush(4);
  assert(Aeronex.app.state.error !== null, "error surfaced for empty payload");
  assert(text("aqiValue") === "—", "no invented AQI on empty payload");
  assert(document.getElementById("errorBanner").hidden === false, "error banner shown on empty payload");
  assert(document.getElementById("loadingBanner").hidden === true, "loading banner hidden on error");
  assert(/no values|unavailable|could not/i.test(text("errorText")), "error text visible: " + text("errorText"));
  assert(/no values|no snapshot|air quality/i.test(text("aqiGuidance") + text("homeLocationMeta")), "error text shown: " + text("homeLocationMeta"));
  AIR.current = savedJson;

  console.log("\n=== summary ===");
  if (errors.length) {
    console.log("ERRORS: " + errors.length);
    errors.forEach((e) => console.log(" - " + e));
    process.exitCode = 1;
  } else {
    console.log("ALL CHECKS PASSED");
  }
})();
