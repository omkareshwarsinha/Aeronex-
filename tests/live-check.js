/* Real-network check of api.js (no mocks) against Open-Meteo. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const source = fs.readFileSync(path.join(__dirname, "..", "assets/js/api.js"), "utf8");
const sandbox = {
  window: {
    fetch: (...a) => fetch(...a),
    setTimeout, clearTimeout
  },
  console, Promise, Map, Set, Date, Math, JSON, Intl, Number, String, Object, Array,
  isFinite, parseFloat, parseInt, RegExp, Error, TypeError, AbortController
};
sandbox.window.Aeronex = {};
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: "api.js" });

const api = sandbox.window.Aeronex.api;
api.fetchSnapshot({
  name: "New Delhi", admin1: "Delhi", country: "India",
  latitude: 28.6139, longitude: 77.209, timezone: "Asia/Kolkata"
}).then((s) => {
  console.log("provider:", s.providerLabel);
  console.log("US AQI:", s.usAqi, "| European AQI:", s.europeanAqi);
  console.log("PM2.5:", s.values.PM2_5, "| PM10:", s.values.PM10);
  console.log("hourly points:", s.hourly.length);
  console.log("derived daily days:", s.daily.length, "first:", JSON.stringify(s.daily[0]));
  console.log("weather:", s.weather ? s.weather.temperatureC + " C" : "unavailable");
  console.log("fromCache:", s.fromCache);
  if (!s.usAqi && !s.europeanAqi) throw new Error("no AQI returned");
  if (s.daily.length === 0) throw new Error("no derived outlook");
  console.log("LIVE CHECK PASSED");
}).catch((e) => {
  console.error("LIVE CHECK FAILED:", e.message || e);
  process.exitCode = 1;
});
