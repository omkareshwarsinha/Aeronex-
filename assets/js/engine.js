/* AERONEX — deterministic domain engines.
 *
 * These functions are a direct port of the Kotlin engines used by the Android app.
 * They are pure: the same inputs always produce the same outputs, no network call is
 * made, and no value is invented when an input is missing.
 *
 * AQI provenance is deliberate:
 *  - The headline index is the value supplied by Open-Meteo, labelled "modelled".
 *  - Breakpoint sub-indices are AERONEX estimates used for dominant-pollutant
 *    detection, planning and tests. They are never called an official station AQI.
 *  - CPCB requires NH3, which Open-Meteo does not provide, so CPCB is unavailable.
 */
(function () {
  "use strict";

  var POLLUTANTS = [
    { key: "PM2_5", label: "PM2.5", unit: "µg/m³", color: "#34d399",
      description: "Fine particulate matter under 2.5 micrometres. Small enough to reach deep into the lungs." },
    { key: "PM10", label: "PM10", unit: "µg/m³", color: "#22d3ee",
      description: "Inhalable particles under 10 micrometres, including dust, pollen and smoke fragments." },
    { key: "O3", label: "O₃", unit: "µg/m³", color: "#fbbf24",
      description: "Ground-level ozone, formed when sunlight reacts with traffic and industrial emissions." },
    { key: "NO2", label: "NO₂", unit: "µg/m³", color: "#fb923c",
      description: "Nitrogen dioxide, largely from traffic and combustion." },
    { key: "SO2", label: "SO₂", unit: "µg/m³", color: "#c084fc",
      description: "Sulphur dioxide, mainly from burning sulphur-containing fuels and some industrial processes." },
    { key: "CO", label: "CO", unit: "µg/m³", color: "#818cf8",
      description: "Carbon monoxide, an odourless gas from incomplete combustion." }
  ];

  var POLLUTANT_BY_KEY = POLLUTANTS.reduce(function (acc, item) {
    acc[item.key] = item;
    return acc;
  }, {});

  var SEVERITY_COLORS = {
    GOOD: "#34d399",
    MODERATE: "#fbbf24",
    SENSITIVE: "#fb923c",
    UNHEALTHY: "#f87171",
    VERY_UNHEALTHY: "#c084fc",
    HAZARDOUS: "#f43f5e",
    UNKNOWN: "#64748b"
  };

  var SEVERITY_LABELS = {
    GOOD: "Good",
    MODERATE: "Moderate",
    SENSITIVE: "Unhealthy for sensitive groups",
    UNHEALTHY: "Unhealthy",
    VERY_UNHEALTHY: "Very unhealthy",
    HAZARDOUS: "Hazardous",
    UNKNOWN: "Unavailable"
  };

  /* ---------- small helpers ---------- */

  function round(value) {
    return Math.round(value);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function truncate(value, decimals) {
    var factor = Math.pow(10, decimals);
    return Math.floor(value * factor) / factor;
  }

  function formatValue(value, digits) {
    if (value === null || value === undefined || !isFinite(value)) return "—";
    var places = digits === undefined ? (Math.abs(value) >= 100 ? 0 : 1) : digits;
    return Number(value).toFixed(places).replace(/\.0$/, "");
  }

  function formatGrams(grams) {
    if (grams === null || grams === undefined || !isFinite(grams)) return "—";
    return grams < 1000 ? Math.round(grams) + " g CO₂e" : (grams / 1000).toFixed(1) + " kg CO₂e";
  }

  function timeInZone(epoch, timeZone) {
    if (!epoch) return "—";
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: timeZone || undefined, hour: "2-digit", minute: "2-digit", hour12: false
      }).format(new Date(epoch));
    } catch (error) {
      return new Date(epoch).toTimeString().slice(0, 5);
    }
  }

  function dateInZone(epoch, timeZone) {
    if (!epoch) return "—";
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: timeZone || undefined, day: "numeric", month: "short"
      }).format(new Date(epoch));
    } catch (error) {
      return new Date(epoch).toDateString();
    }
  }

  function dayName(epoch, timeZone) {
    if (!epoch) return "—";
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: timeZone || undefined, weekday: "short"
      }).format(new Date(epoch));
    } catch (error) {
      return new Date(epoch).toDateString().slice(0, 3);
    }
  }

  function dateTimeInZone(epoch, timeZone) {
    if (!epoch) return "—";
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: timeZone || undefined, day: "numeric", month: "short",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).format(new Date(epoch));
    } catch (error) {
      return new Date(epoch).toLocaleString();
    }
  }

  function formatAge(minutes) {
    if (minutes < 1) return "just now";
    if (minutes < 60) return minutes + " min ago";
    if (minutes < 1440) return Math.floor(minutes / 60) + " h " + (minutes % 60) + " min ago";
    return Math.floor(minutes / 1440) + " d ago";
  }

  /* ---------- AQI ---------- */

  function band(cLow, cHigh, iLow, iHigh) {
    return { cLow: cLow, cHigh: cHigh, iLow: iLow, iHigh: iHigh };
  }

  var PM25_24H = [
    band(0, 9.0, 0, 50), band(9.1, 35.4, 51, 100), band(35.5, 55.4, 101, 150),
    band(55.5, 125.4, 151, 200), band(125.5, 225.4, 201, 300), band(225.5, 325.4, 301, 500)
  ];
  var PM10_24H = [
    band(0, 54, 0, 50), band(55, 154, 51, 100), band(155, 254, 101, 150),
    band(255, 354, 151, 200), band(355, 424, 201, 300), band(425, 604, 301, 500)
  ];
  var O3_8H_PPM = [
    band(0, 0.054, 0, 50), band(0.055, 0.070, 51, 100), band(0.071, 0.085, 101, 150),
    band(0.086, 0.105, 151, 200), band(0.106, 0.200, 201, 300)
  ];
  var O3_1H_PPM = [
    band(0.125, 0.164, 101, 150), band(0.165, 0.204, 151, 200),
    band(0.205, 0.404, 201, 300), band(0.405, 0.604, 301, 500)
  ];
  var NO2_1H_PPB = [
    band(0, 53, 0, 50), band(54, 100, 51, 100), band(101, 360, 101, 150),
    band(361, 649, 151, 200), band(650, 1249, 201, 300), band(1250, 2049, 301, 500)
  ];
  var SO2_1H_PPB = [
    band(0, 35, 0, 50), band(36, 75, 51, 100), band(76, 185, 101, 150),
    band(186, 304, 151, 200), band(305, 604, 201, 300), band(605, 1004, 301, 500)
  ];
  var CO_8H_PPM = [
    band(0, 4.4, 0, 50), band(4.5, 9.4, 51, 100), band(9.5, 12.4, 101, 150),
    band(12.5, 15.4, 151, 200), band(15.5, 30.4, 201, 300), band(30.5, 50.4, 301, 500)
  ];

  function subIndex(concentration, bands) {
    if (concentration === null || concentration === undefined) return null;
    if (!isFinite(concentration) || concentration < 0) return null;
    var match = null;
    for (var i = 0; i < bands.length; i += 1) {
      if (concentration >= bands[i].cLow && concentration <= bands[i].cHigh) {
        match = bands[i];
        break;
      }
    }
    if (!match) {
      var last = bands[bands.length - 1];
      if (concentration > last.cHigh) match = last;
      else return null;
    }
    var span = match.cHigh - match.cLow;
    if (span <= 0) return match.iHigh;
    var ratio = clamp((concentration - match.cLow) / span, 0, 1);
    return round(match.iLow + ratio * (match.iHigh - match.iLow));
  }

  function usEpaSubIndices(values) {
    var out = {};
    if (values.PM2_5 !== null && values.PM2_5 !== undefined) {
      var pm25 = subIndex(truncate(values.PM2_5, 1), PM25_24H);
      if (pm25 !== null) out.PM2_5 = pm25;
    }
    if (values.PM10 !== null && values.PM10 !== undefined) {
      var pm10 = subIndex(truncate(values.PM10, 0), PM10_24H);
      if (pm10 !== null) out.PM10 = pm10;
    }
    if (values.O3 !== null && values.O3 !== undefined) {
      var ppm = truncate(values.O3 / 1960, 3);
      var eightHour = subIndex(ppm, O3_8H_PPM);
      var oneHour = subIndex(ppm, O3_1H_PPM);
      var best = [eightHour, oneHour].filter(function (v) { return v !== null; });
      if (best.length) out.O3 = Math.max.apply(null, best);
    }
    if (values.NO2 !== null && values.NO2 !== undefined) {
      var no2 = subIndex(truncate(values.NO2 / 1.88, 0), NO2_1H_PPB);
      if (no2 !== null) out.NO2 = no2;
    }
    if (values.SO2 !== null && values.SO2 !== undefined) {
      var so2 = subIndex(truncate(values.SO2 / 2.62, 0), SO2_1H_PPB);
      if (so2 !== null) out.SO2 = so2;
    }
    if (values.CO !== null && values.CO !== undefined) {
      var co = subIndex(truncate(values.CO / 1145, 1), CO_8H_PPM);
      if (co !== null) out.CO = co;
    }
    return out;
  }

  function usCategoryLabel(aqi) {
    if (aqi <= 50) return "Good";
    if (aqi <= 100) return "Moderate";
    if (aqi <= 150) return "Unhealthy for sensitive groups";
    if (aqi <= 200) return "Unhealthy";
    if (aqi <= 300) return "Very unhealthy";
    return "Hazardous";
  }

  function usSeverity(aqi) {
    if (aqi <= 50) return "GOOD";
    if (aqi <= 100) return "MODERATE";
    if (aqi <= 150) return "SENSITIVE";
    if (aqi <= 200) return "UNHEALTHY";
    if (aqi <= 300) return "VERY_UNHEALTHY";
    return "HAZARDOUS";
  }

  function europeanCategory(value) {
    if (value <= 20) return { label: "Good", severity: "GOOD" };
    if (value <= 40) return { label: "Fair", severity: "MODERATE" };
    if (value <= 60) return { label: "Moderate", severity: "SENSITIVE" };
    if (value <= 80) return { label: "Poor", severity: "UNHEALTHY" };
    if (value <= 100) return { label: "Very poor", severity: "VERY_UNHEALTHY" };
    return { label: "Extremely poor", severity: "HAZARDOUS" };
  }

  function generalGuidance(severity) {
    switch (severity) {
      case "GOOD":
        return "Conditions are generally favourable. Normal outdoor activity is reasonable for most people.";
      case "MODERATE":
        return "Most people can continue normal outdoor activity. If you are unusually sensitive, consider shorter or less intense time outdoors.";
      case "SENSITIVE":
        return "Consider reducing prolonged or intense outdoor exertion, especially if you or someone in your household is sensitive to air pollution.";
      case "UNHEALTHY":
        return "Reduce prolonged outdoor exertion. Move intense activity indoors or to a lower-exposure time window.";
      case "VERY_UNHEALTHY":
        return "Avoid prolonged outdoor exertion where practical. Keep windows closed during elevated periods and prioritise indoor air measures.";
      case "HAZARDOUS":
        return "Minimise time outdoors and strenuous activity. Treat this as a high-exposure period and follow local health authority advice.";
      default:
        return "Air-quality information is incomplete, so no activity guidance is generated.";
    }
  }

  function usEpaEstimate(values, averagingWindowHours) {
    var subIndices = usEpaSubIndices(values);
    var keys = Object.keys(subIndices);
    var missing = POLLUTANTS.filter(function (p) {
      return values[p.key] === null || values[p.key] === undefined;
    }).map(function (p) { return p.key; });
    if (!keys.length) {
      return {
        scale: "US_EPA", scaleLabel: "US AQI", value: null, categoryLabel: "Unavailable",
        severity: "UNKNOWN", dominantPollutant: null, subIndices: {}, missingInputs: missing,
        averagingWindowHours: averagingWindowHours || 24, isProviderSupplied: false,
        methodNote: "No pollutant concentrations were available for a breakpoint calculation."
      };
    }
    var dominant = keys.reduce(function (best, key) {
      return subIndices[key] > subIndices[best] ? key : best;
    }, keys[0]);
    var value = subIndices[dominant];
    return {
      scale: "US_EPA", scaleLabel: "US AQI", value: value,
      categoryLabel: usCategoryLabel(value), severity: usSeverity(value),
      dominantPollutant: dominant, subIndices: subIndices, missingInputs: missing,
      averagingWindowHours: averagingWindowHours || 24, isProviderSupplied: false,
      methodNote: "AERONEX estimate: US EPA breakpoints applied to modelled concentrations. " +
        "Official AQI uses fixed averaging windows at monitoring stations, so this is not an official AQI."
    };
  }

  function primaryAssessment(snapshot, preferredScale) {
    if (!snapshot) {
      return {
        scale: "US_EPA", scaleLabel: "US AQI", value: null, categoryLabel: "Unavailable",
        severity: "UNKNOWN", dominantPollutant: null, subIndices: {}, missingInputs: [],
        averagingWindowHours: null, isProviderSupplied: false,
        methodNote: "No snapshot is loaded."
      };
    }
    var computed = usEpaEstimate(snapshot.values || {}, 24);
    var preferEu = preferredScale === "eu";

    if (preferEu && snapshot.europeanAqi !== null && snapshot.europeanAqi !== undefined) {
      var eu = europeanCategory(snapshot.europeanAqi);
      return {
        scale: "EUROPEAN", scaleLabel: "EU AQI", value: snapshot.europeanAqi,
        categoryLabel: eu.label, severity: eu.severity,
        dominantPollutant: computed.dominantPollutant, subIndices: computed.subIndices,
        missingInputs: computed.missingInputs, averagingWindowHours: 24,
        isProviderSupplied: true,
        methodNote: "European AQI supplied by Open-Meteo's air-quality model for this hour. " +
          "It is a modelled value and is not the US EPA or CPCB scale."
      };
    }

    if (snapshot.usAqi !== null && snapshot.usAqi !== undefined) {
      return {
        scale: "US_EPA", scaleLabel: "US AQI", value: snapshot.usAqi,
        categoryLabel: usCategoryLabel(snapshot.usAqi), severity: usSeverity(snapshot.usAqi),
        dominantPollutant: computed.dominantPollutant, subIndices: computed.subIndices,
        missingInputs: computed.missingInputs, averagingWindowHours: 24,
        isProviderSupplied: true,
        methodNote: "US AQI supplied by Open-Meteo's air-quality model for this hour. " +
          "It is a modelled value, not a monitoring-station reading."
      };
    }

    if (snapshot.europeanAqi !== null && snapshot.europeanAqi !== undefined) {
      var fallbackEu = europeanCategory(snapshot.europeanAqi);
      return {
        scale: "EUROPEAN", scaleLabel: "EU AQI", value: snapshot.europeanAqi,
        categoryLabel: fallbackEu.label, severity: fallbackEu.severity,
        dominantPollutant: null, subIndices: {}, missingInputs: computed.missingInputs,
        averagingWindowHours: 24, isProviderSupplied: true,
        methodNote: "European AQI supplied by Open-Meteo's air-quality model. " +
          "No US AQI was returned, so the European scale is shown instead."
      };
    }

    return Object.assign({}, computed, {
      methodNote: "No provider index was returned. " + computed.methodNote
    });
  }

  /* ---------- freshness ---------- */

  function freshness(snapshot, now) {
    var reference = snapshot.observedAt || snapshot.retrievedAt;
    var ageMinutes = Math.max(0, Math.floor(((now || Date.now()) - reference) / 60000));
    var state;
    if (snapshot.observedAt === null || snapshot.observedAt === undefined) {
      state = "UNKNOWN";
    } else if (ageMinutes <= 90) {
      state = "LIVE";
    } else if (ageMinutes <= 360) {
      state = "RECENT";
    } else if (ageMinutes <= 1440) {
      state = "STALE";
    } else {
      state = "EXPIRED";
    }
    var prefix = snapshot.fromCache ? "Offline · cached " : "";
    var headline;
    if (state === "UNKNOWN") headline = snapshot.fromCache ? "Cached snapshot" : "Observation time unknown";
    else if (state === "STALE") headline = prefix + "Stale · " + formatAge(ageMinutes) + " old";
    else if (state === "EXPIRED") headline = prefix + "Expired · " + formatAge(ageMinutes) + " old";
    else headline = prefix + "Updated " + formatAge(ageMinutes);

    var detail;
    switch (state) {
      case "LIVE": detail = "This is a recent modelled value."; break;
      case "RECENT": detail = "Still usable, but it is no longer the newest available information."; break;
      case "STALE": detail = "Refresh before making decisions. Stale values are shown only so you can see the last known state."; break;
      case "EXPIRED": detail = "Too old to treat as current. Shown as a historical reference only."; break;
      default: detail = "The provider did not return an observation timestamp. Treat the values as indicative.";
    }
    if (snapshot.staleReason) detail += " " + snapshot.staleReason;
    return {
      state: state,
      ageMinutes: ageMinutes,
      headline: headline,
      detail: detail,
      isStaleOrWorse: state === "STALE" || state === "EXPIRED" || state === "UNKNOWN",
      isCached: !!snapshot.fromCache
    };
  }

  /* ---------- recommendation / planner ---------- */

  var BANDS = {
    FAVOURABLE: { label: "More favourable", color: "#34d399" },
    REASONABLE: { label: "Reasonable", color: "#22d3ee" },
    CAUTION: { label: "Use caution", color: "#fbbf24" },
    HIGH_EXPOSURE: { label: "Higher exposure", color: "#f87171" }
  };

  function bandFor(score) {
    if (score >= 80) return "FAVOURABLE";
    if (score >= 62) return "REASONABLE";
    if (score >= 45) return "CAUTION";
    return "HIGH_EXPOSURE";
  }

  function pm25Penalty(pm25) {
    if (pm25 === null || pm25 === undefined) return 45;
    if (pm25 <= 12) return 0;
    if (pm25 <= 35) return 12;
    if (pm25 <= 55) return 28;
    if (pm25 <= 125) return 45;
    if (pm25 <= 225) return 65;
    return 85;
  }

  function scoreHour(hour, profile) {
    var penalty;
    if (hour.usAqi === null || hour.usAqi === undefined) {
      penalty = pm25Penalty(hour.values.PM2_5);
    } else {
      var aqi = hour.usAqi;
      if (aqi <= 50) penalty = 0;
      else if (aqi <= 100) penalty = 12;
      else if (aqi <= 150) penalty = 28;
      else if (aqi <= 200) penalty = 45;
      else if (aqi <= 300) penalty = 65;
      else penalty = 85;
    }
    var temp = hour.temperatureC;
    if (temp !== null && temp !== undefined) {
      if (temp >= 38) penalty += 12;
      else if (temp >= 34) penalty += 6;
      else if (temp <= 2) penalty += 10;
      else if (temp <= 8) penalty += 4;
    }
    var rain = hour.precipitationProbability;
    if (rain !== null && rain !== undefined) {
      if (rain >= 60) penalty += 10;
      else if (rain >= 35) penalty += 4;
    }
    var wind = hour.windSpeedKmh;
    if (wind !== null && wind !== undefined) {
      if (wind >= 45) penalty += 8;
      else if (wind >= 30) penalty += 3;
    }
    if (profile) {
      var sensitivity = !!(profile.hasChildren || profile.hasOlderAdults ||
        (profile.sensitivities && profile.sensitivities.length));
      var aqiValue = hour.usAqi || 0;
      if (sensitivity && aqiValue > 50) penalty += 8;
      if (profile.outdoorWork && aqiValue > 100) penalty += 4;
      var outdoorHours = profile.exerciseRoutine === "FREQUENT" ? 9 :
        profile.exerciseRoutine === "REGULAR" ? 5 :
        profile.exerciseRoutine === "OCCASIONAL" ? 2 : 0;
      if (outdoorHours >= 8 && aqiValue > 100) penalty += 5;
    }
    return clamp(100 - penalty, 0, 100);
  }

  function plan(snapshot, profile, now, horizonHours) {
    var horizon = horizonHours || 24;
    if (!snapshot || !snapshot.hourly || !snapshot.hourly.length) {
      return {
        windows: [], bestWindow: null, hoursConsidered: 0,
        summary: "No hourly forecast is available for this location yet, so no activity window can be suggested.",
        methodNote: METHOD_NOTE
      };
    }
    var startOfHour = now - (now % 3600000);
    var candidates = snapshot.hourly.filter(function (hour) {
      return hour.epoch >= startOfHour;
    }).sort(function (a, b) { return a.epoch - b.epoch; }).slice(0, horizon);

    if (!candidates.length) {
      return {
        windows: [], bestWindow: null, hoursConsidered: 0,
        summary: "No hourly forecast is available for the selected day yet.",
        methodNote: METHOD_NOTE
      };
    }

    var scored = candidates.map(function (hour) {
      return { hour: hour, score: scoreHour(hour, profile) };
    });
    var windows = [];
    var run = [];

    function flush() {
      if (run.length >= 2) windows.push(buildWindow(run, snapshot.timezone, profile));
      run = [];
    }

    scored.forEach(function (item) {
      var bandKey = bandFor(item.score);
      if (bandKey === "HIGH_EXPOSURE") {
        flush();
        return;
      }
      if (run.length && item.hour.epoch - run[run.length - 1].hour.epoch > 3600000) flush();
      run.push(item);
      if (run.length >= 4) flush();
    });
    flush();

    windows.sort(function (a, b) {
      return b.score - a.score || a.startEpoch - b.startEpoch;
    });
    var best = windows[0] || null;
    var summary;
    if (!best) {
      summary = "Every hour in the next " + candidates.length +
        " hours carries a higher-exposure signal. Consider shortening outdoor time, reducing intensity, or moving activity indoors.";
    } else if (best.band === "FAVOURABLE") {
      summary = "The most favourable stretch starts around " + timeInZone(best.startEpoch, snapshot.timezone) +
        ". Conditions are relatively better, not guaranteed safe.";
    } else if (best.band === "REASONABLE") {
      summary = "A reasonable window appears around " + timeInZone(best.startEpoch, snapshot.timezone) +
        ". Check the live value before heading out.";
    } else {
      summary = "No strongly favourable window stands out. If you go out, a shorter and less intense session is the lower-exposure choice.";
    }

    return {
      windows: windows.slice(0, 3),
      bestWindow: best,
      summary: summary,
      methodNote: METHOD_NOTE,
      hoursConsidered: candidates.length
    };
  }

  function buildWindow(run, timeZone, profile) {
    var start = run[0].hour.epoch;
    var end = run[run.length - 1].hour.epoch + 3600000;
    var avgScore = round(run.reduce(function (sum, item) { return sum + item.score; }, 0) / run.length);
    var aqiValues = run.map(function (item) { return item.hour.usAqi; }).filter(function (v) { return v !== null && v !== undefined; });
    var pmValues = run.map(function (item) { return item.hour.values.PM2_5; }).filter(function (v) { return v !== null && v !== undefined; });
    var rainValues = run.map(function (item) { return item.hour.precipitationProbability; }).filter(function (v) { return v !== null && v !== undefined; });
    var rain = rainValues.length ? Math.max.apply(null, rainValues) : null;
    var cautions = [];
    if (aqiValues.some(function (v) { return v > 100; })) cautions.push("Modelled AQI crosses 100 during part of this window.");
    if (pmValues.some(function (v) { return v > 35; })) cautions.push("Modelled PM2.5 is above 35 µg/m³ for part of the window.");
    if ((rain || 0) >= 50) cautions.push("Rain probability reaches " + rain + "%.");
    if (run.some(function (item) { return (item.hour.temperatureC || 0) >= 35; })) cautions.push("High temperature is part of the window.");
    if (profile && (profile.hasChildren || profile.hasOlderAdults || (profile.sensitivities && profile.sensitivities.length))) {
      cautions.push("Your household profile includes self-reported sensitivities; keep sessions shorter if you notice symptoms.");
    }
    var detail;
    if (aqiValues.length) {
      detail = "Modelled conditions: US AQI " + Math.min.apply(null, aqiValues) + "–" + Math.max.apply(null, aqiValues) + ". ";
    } else if (pmValues.length) {
      detail = "Modelled conditions: PM2.5 " + round(Math.min.apply(null, pmValues)) + "–" + round(Math.max.apply(null, pmValues)) + " µg/m³. ";
    } else {
      detail = "Modelled conditions: pollutant values partly missing. ";
    }
    detail += "Relative score " + avgScore + "/100 based on air quality, weather and your profile.";

    return {
      startEpoch: start,
      endEpoch: end,
      score: avgScore,
      band: bandFor(avgScore),
      headline: timeInZone(start, timeZone) + "–" + timeInZone(end, timeZone),
      detail: detail,
      cautions: cautions,
      avgUsAqi: aqiValues.length ? round(aqiValues.reduce(function (a, b) { return a + b; }, 0) / aqiValues.length) : null,
      peakPm25: pmValues.length ? Math.max.apply(null, pmValues) : null,
      maxPrecipitationProbability: rain
    };
  }

  var METHOD_NOTE = "Windows are ranked from modelled hourly air quality and weather using a fixed scoring rule. " +
    "They describe relatively lower-exposure periods, not guarantees of safety.";

  /* ---------- indoor guidance ---------- */

  function recommendedSizing(areaM2, ceilingHeightM, airChangesPerHour) {
    var height = ceilingHeightM || 2.7;
    var changes = airChangesPerHour || 5;
    var cadr = round(areaM2 * height * changes);
    return {
      areaM2: areaM2,
      ceilingHeightM: height,
      airChangesPerHour: changes,
      recommendedCadrM3h: cadr,
      note: "CADR ≈ floor area × ceiling height × air changes per hour. Five air changes per hour is a common rule of thumb for a living room; use a higher target for smoke events and a lower one for a bedroom."
    };
  }

  function indoorGuidance(snapshot, profile, roomAreaM2, now) {
    var items = [];
    var values = snapshot && snapshot.values ? snapshot.values : {};
    var pm25 = values.PM2_5;
    var o3 = values.O3;
    var no2 = values.NO2;
    var weather = snapshot && snapshot.weather ? snapshot.weather : null;
    var humidity = weather ? weather.humidityPercent : null;

    if (pm25 !== null && pm25 !== undefined) {
      if (pm25 > 35) {
        var better = null;
        if (snapshot.hourly) {
          snapshot.hourly.forEach(function (hour) {
            if (hour.epoch <= now) return;
            var value = hour.values.PM2_5;
            if (value === null || value === undefined) return;
            if (!better || value < better.value) better = { epoch: hour.epoch, value: value };
          });
        }
        var betterText = better
          ? " Outdoor PM2.5 is modelled lowest around " + timeInZone(better.epoch, snapshot.timezone) + " (" + round(better.value) + " µg/m³)."
          : "";
        items.push({
          category: "Ventilation",
          title: "Keep windows closed during the elevated period",
          body: "Outdoor PM2.5 is modelled at " + round(pm25) + " µg/m³. Closing windows reduces particle infiltration. Ventilate briefly when outdoor levels fall." + betterText,
          rationale: "Higher outdoor particle concentrations generally increase indoor particle levels when windows are open.",
          confidence: "Estimate from outdoor model data",
          priority: 1
        });
      } else {
        items.push({
          category: "Ventilation",
          title: "A short cross-ventilation exchange is reasonable",
          body: "Outdoor PM2.5 is modelled at " + round(pm25) + " µg/m³. Ten to fifteen minutes of cross-ventilation (two openings on opposite sides) can help refresh indoor air without a long exposure to outdoor pollution.",
          rationale: "Outdoor particle levels are relatively low in the current model hour.",
          confidence: "Estimate from outdoor model data",
          priority: 3
        });
      }
    }

    if ((o3 || 0) > 100) {
      items.push({
        category: "Ventilation",
        title: "Ventilate earlier if ozone is elevated",
        body: "Ground-level ozone is modelled at " + round(o3) + " µg/m³. Ozone usually peaks in the afternoon on sunny days. Early-morning ventilation is often the lower-ozone choice.",
        rationale: "Ozone forms photochemically and tends to rise through the afternoon.",
        confidence: "Estimate from outdoor model data",
        priority: 2
      });
    }

    if ((no2 || 0) > 40) {
      items.push({
        category: "Cooking",
        title: "Use extraction while cooking",
        body: "Outdoor NO₂ is modelled at " + round(no2) + " µg/m³, so the outdoor contribution is already noticeable. Run a range hood or open a window while cooking, and keep the extractor on for a few minutes afterwards.",
        rationale: "Gas combustion and frying add NO₂ and fine particles indoors.",
        confidence: "General guidance",
        priority: 2
      });
    } else {
      items.push({
        category: "Cooking",
        title: "Ventilate the kitchen during and after cooking",
        body: "Cooking — especially frying and gas cooking — is one of the largest routine indoor particle sources. Use an extractor hood vented outdoors where available, or open a window slightly.",
        rationale: "Cooking emissions are a well-documented indoor PM and NO₂ source.",
        confidence: "General guidance",
        priority: 4
      });
    }

    items.push({
      category: "Dust",
      title: "Damp-wipe instead of dry sweeping",
      body: "Dry sweeping and dusting resuspend settled particles. A damp cloth or a damp mop captures them. Vacuum with a sealed HEPA system where possible.",
      rationale: "Resuspension temporarily increases inhalable particles indoors.",
      confidence: "General guidance",
      priority: 5
    });

    if ((humidity === null || humidity === undefined ? 50 : humidity) > 60) {
      items.push({
        category: "Humidity",
        title: "Bring indoor humidity back toward 30–50%",
        body: "Outdoor humidity is " + humidity + "%. Persistent indoor humidity above roughly 60% supports dust mites and mould. Ventilate after showers, use an extractor, and avoid drying laundry indoors in closed rooms.",
        rationale: "High humidity is associated with biological indoor pollutants.",
        confidence: "General guidance",
        priority: 4
      });
    } else if ((humidity === null || humidity === undefined ? 50 : humidity) < 30) {
      items.push({
        category: "Humidity",
        title: "Very dry air may irritate airways",
        body: "Outdoor humidity is " + humidity + "%. If indoor air feels dry, a modest humidifier can help comfort. Clean it regularly — poorly maintained humidifiers can disperse microbes.",
        rationale: "Low humidity can dry mucous membranes; over-humidification creates its own risks.",
        confidence: "General guidance",
        priority: 5
      });
    }

    items.push({
      category: "Indoor sources",
      title: "Check combustion sources and exhaust paths",
      body: "Never run a generator, charcoal grill or unvented heater indoors or in an attached garage. Check that chimneys, flues and bathroom extractors are unobstructed. A carbon-monoxide alarm is worth having if you use any combustion appliance.",
      rationale: "CO and NO₂ from combustion are the highest-consequence indoor air hazards.",
      confidence: "General guidance",
      priority: 1
    });

    items.push({
      category: "Filtration",
      title: "Match filtration to the room, not the marketing",
      body: "For a portable purifier, choose a HEPA filter and a clean-air delivery rate (CADR) roughly equal to five room air changes per hour. Replace filters on the manufacturer's schedule, or earlier if the unit is running continuously in smoky conditions.",
      rationale: "CADR and room volume determine how quickly particles are removed.",
      confidence: "General guidance",
      priority: 6
    });

    if (profile && (profile.hasChildren || profile.hasOlderAdults || (profile.sensitivities && profile.sensitivities.length))) {
      items.push({
        category: "Monitoring",
        title: "Use your own observations as the trigger",
        body: "Your household profile includes self-reported sensitivity. AERONEX cannot measure your indoor air. If anyone notices irritation, coughing or worsening symptoms, reduce exertion, ventilate or filter, and seek medical advice when needed.",
        rationale: "Self-reported symptoms are more specific than an outdoor model for indoor exposure.",
        confidence: "General guidance",
        priority: 2
      });
    }

    items.push({
      category: "Monitoring",
      title: "A low-cost indoor sensor is the honest upgrade",
      body: "If indoor air matters to your household, a calibrated PM2.5 sensor (and a CO alarm) gives measurements this app cannot provide. Treat consumer sensor absolute values as indicative and watch trends rather than single readings.",
      rationale: "Outdoor model data cannot establish indoor concentrations.",
      confidence: "General guidance",
      priority: 7
    });

    var outdoorReference;
    if (!snapshot) {
      outdoorReference = "No outdoor snapshot is loaded, so these are general recommendations only.";
    } else if (pm25 !== null && pm25 !== undefined) {
      outdoorReference = "Outdoor reference: modelled PM2.5 " + round(pm25) + " µg/m³ at " + snapshot.location.name + ".";
    } else {
      outdoorReference = "Outdoor reference: pollutant values are partly missing for " + snapshot.location.name + ".";
    }

    items.sort(function (a, b) { return a.priority - b.priority; });
    return {
      items: items,
      outdoorReference: outdoorReference,
      disclaimer: "These are general, evidence-informed household suggestions. AERONEX does not measure indoor air quality and does not provide medical advice.",
      purifierSizing: roomAreaM2 && roomAreaM2 > 0 ? recommendedSizing(roomAreaM2) : null
    };
  }

  /* ---------- travel emissions ---------- */

  var GRID_REGIONS = {
    INDIA: { label: "India", kgCo2PerKwh: 0.710, source: "CEA CO₂ baseline database (2023) — approximate national average." },
    EUROPE: { label: "Europe (EU-27)", kgCo2PerKwh: 0.253, source: "EEA grid carbon intensity, recent annual average." },
    UK: { label: "United Kingdom", kgCo2PerKwh: 0.207, source: "UK BEIS/DEFRA grid average." },
    US: { label: "United States", kgCo2PerKwh: 0.386, source: "US EPA eGRID national average." },
    GLOBAL: { label: "Global average", kgCo2PerKwh: 0.480, source: "IEA global average, rounded." }
  };

  var TRAVEL_MODES = [
    { key: "WALK", label: "Walking", factor: 0, source: "No fuel or electricity use for propulsion." },
    { key: "CYCLE", label: "Cycling", factor: 0, source: "No fuel or electricity use for propulsion; food-cycle emissions excluded." },
    { key: "BUS", label: "Local bus", factor: 103, source: "DEFRA/BEIS GHG conversion factors (2023), local bus, per passenger-km." },
    { key: "METRO", label: "Metro / light rail", factor: 29, source: "DEFRA/BEIS GHG conversion factors (2023), light rail and tram, per passenger-km." },
    { key: "RAIL", label: "National rail", factor: 35, source: "DEFRA/BEIS GHG conversion factors (2023), national rail, per passenger-km." },
    { key: "MOTORBIKE", label: "Motorbike", factor: 114, source: "DEFRA/BEIS GHG conversion factors (2023), motorcycle, per vehicle-km (single rider)." },
    { key: "CAR_PETROL", label: "Petrol car (average)", factor: 170, source: "DEFRA/BEIS GHG conversion factors (2023), average petrol car, per vehicle-km." },
    { key: "CAR_DIESEL", label: "Diesel car (average)", factor: 168, source: "DEFRA/BEIS GHG conversion factors (2023), average diesel car, per vehicle-km." },
    { key: "CAR_EV", label: "Battery-electric car", factor: 0, source: "Computed from grid carbon intensity and consumption; see assumptions." },
    { key: "CARPOOL", label: "Carpool (2 occupants)", factor: 85, source: "Average petrol car factor divided by two occupants." }
  ];

  function compareEmissions(distanceKm, gridRegionKey, evKwhPerKm, carpoolOccupants) {
    var region = GRID_REGIONS[gridRegionKey] || GRID_REGIONS.INDIA;
    var distance = clamp(Number(distanceKm) || 0, 0, 5000);
    var evConsumption = evKwhPerKm || 0.15;
    var occupants = Math.max(2, carpoolOccupants || 2);

    var estimates = TRAVEL_MODES.map(function (mode) {
      var factor;
      if (mode.key === "CAR_EV") factor = region.kgCo2PerKwh * 1000 * evConsumption;
      else if (mode.key === "CARPOOL") factor = 170 / occupants;
      else factor = mode.factor;
      return {
        mode: mode.key,
        label: mode.label,
        distanceKm: distance,
        gramsCo2e: round(factor * distance),
        factorUsedGramsPerKm: factor,
        factorSource: mode.key === "CAR_EV"
          ? "Grid: " + region.label + " " + region.kgCo2PerKwh + " kg CO₂e/kWh; consumption " + evConsumption + " kWh/km. " + region.source
          : mode.key === "CARPOOL"
            ? "Average petrol car factor ÷ " + occupants + " occupants."
            : mode.source
      };
    }).sort(function (a, b) { return a.gramsCo2e - b.gramsCo2e; });

    var carBaseline = estimates.filter(function (item) { return item.mode === "CAR_PETROL"; })[0];
    var lowest = estimates[0] || null;
    var difference = carBaseline && lowest && lowest.mode !== "CAR_PETROL"
      ? carBaseline.gramsCo2e - lowest.gramsCo2e
      : null;

    return {
      distanceKm: distance,
      estimates: estimates,
      lowestMode: lowest ? lowest.mode : null,
      differenceVsCarGrams: difference,
      assumptions: {
        gridRegion: region,
        evConsumptionKwhPerKm: evConsumption,
        occupantsForCarpool: occupants,
        notes: [
          "Distance is the one-way distance you entered; a return trip doubles it.",
          "Public-transport factors are averages per passenger-km and assume typical occupancy.",
          "Electric-vehicle emissions depend on when and where the car is charged; the grid average is a rough proxy.",
          "Manufacturing, maintenance and infrastructure emissions are excluded.",
          "These are estimates for comparison, not a measurement of your trip."
        ]
      },
      disclaimer: "Estimated CO₂e using published average factors. Differences between modes are arithmetic, not a promise of real-world savings."
    };
  }

  /* ---------- historical insights ---------- */

  function analyseReadings(records, now, windowHours) {
    var hours = windowHours || 168;
    var windowStart = now - hours * 3600000;
    var inWindow = records.filter(function (record) {
      return record.t >= windowStart && record.t <= now;
    });
    var windowLabel = hours === 24 ? "Last 24 hours" :
      hours === 72 ? "Last 3 days" :
      hours === 168 ? "Last 7 days" :
      hours === 720 ? "Last 30 days" : "Last " + hours + " hours";

    if (!inWindow.length) {
      return {
        trends: [], observations: [], dataPoints: 0, windowLabel: windowLabel,
        coverageNote: "No stored readings in this window. Open Home while online to build a history.",
        generatedAt: now
      };
    }

    var midpoint = windowStart + (now - windowStart) / 2;
    var trends = POLLUTANTS.map(function (pollutant) {
      var series = inWindow.filter(function (record) { return record.p === pollutant.key; })
        .sort(function (a, b) { return a.t - b.t; });
      if (series.length < 4) return null;
      var earlier = series.filter(function (record) { return record.t < midpoint; });
      var recent = series.filter(function (record) { return record.t >= midpoint; });
      var earlierAvg = earlier.length ? earlier.reduce(function (sum, r) { return sum + r.v; }, 0) / earlier.length : null;
      var recentAvg = recent.length ? recent.reduce(function (sum, r) { return sum + r.v; }, 0) / recent.length : null;
      var latest = series[series.length - 1].v;
      var change = earlierAvg !== null && recentAvg !== null && earlierAvg > 0
        ? (recentAvg - earlierAvg) / earlierAvg * 100
        : null;
      var direction = change === null ? "INSUFFICIENT_DATA" :
        change > 10 ? "RISING" : change < -10 ? "FALLING" : "STABLE";
      var statement;
      if (direction === "RISING") {
        statement = pollutant.label + " averaged " + round(recentAvg) + " " + pollutant.unit +
          " in the recent half of " + windowLabel + ", about " + round(Math.abs(change)) + "% higher than the earlier half.";
      } else if (direction === "FALLING") {
        statement = pollutant.label + " averaged " + round(recentAvg) + " " + pollutant.unit +
          " recently, about " + round(Math.abs(change)) + "% lower than the earlier half.";
      } else if (direction === "STABLE") {
        statement = pollutant.label + " stayed within about 10% of its earlier average (" + round(recentAvg) + " " + pollutant.unit + ").";
      } else {
        statement = pollutant.label + " does not have enough paired samples to describe a trend.";
      }
      return {
        pollutant: pollutant.key,
        label: pollutant.label,
        unit: pollutant.unit,
        latestValue: latest,
        earlierAverage: earlierAvg,
        recentAverage: recentAvg,
        changePercent: change,
        direction: direction,
        samples: series.length,
        statement: statement
      };
    }).filter(Boolean).sort(function (a, b) { return b.samples - a.samples; });

    var latestByPollutant = {};
    inWindow.forEach(function (record) {
      var current = latestByPollutant[record.p];
      if (!current || record.t > current.t) latestByPollutant[record.p] = record;
    });

    var observations = [];
    var latestPm = latestByPollutant.PM2_5;
    if (latestPm && latestPm.v > 15) {
      observations.push("The latest stored PM2.5 value is " + round(latestPm.v) + " µg/m³, above the WHO 2021 24-hour guideline of 15 µg/m³. This is a stored model value, not a station measurement.");
    }
    var scales = { PM2_5: 35, PM10: 100, O3: 100, NO2: 80, SO2: 80, CO: 4000 };
    var peak = null;
    inWindow.forEach(function (record) {
      var ratio = record.v / (scales[record.p] || 100);
      if (!peak || ratio > peak.ratio) peak = { record: record, ratio: ratio };
    });
    if (peak) {
      var peakPollutant = POLLUTANT_BY_KEY[peak.record.p];
      observations.push("The highest relative concentration in this window was " + peakPollutant.label +
        " at " + round(peak.record.v) + " " + peakPollutant.unit +
        ", recorded " + dateTimeInZone(peak.record.t, null) + ".");
    }
    var distinctHours = {};
    inWindow.forEach(function (record) { distinctHours[Math.floor(record.t / 3600000)] = true; });
    observations.push("Coverage: " + Object.keys(distinctHours).length + " distinct hours with stored values across " +
      trends.length + " pollutants. Gaps are shown as gaps; missing values are never treated as zero.");

    return {
      trends: trends,
      observations: observations,
      dataPoints: inWindow.length,
      windowLabel: windowLabel,
      coverageNote: "Trends compare the earlier and recent halves of the selected window. They describe stored modelled values for this location.",
      generatedAt: now
    };
  }

  window.Aeronex = window.Aeronex || {};
  window.Aeronex.engine = {
    POLLUTANTS: POLLUTANTS,
    POLLUTANT_BY_KEY: POLLUTANT_BY_KEY,
    SEVERITY_COLORS: SEVERITY_COLORS,
    SEVERITY_LABELS: SEVERITY_LABELS,
    BANDS: BANDS,
    GRID_REGIONS: GRID_REGIONS,
    TRAVEL_MODES: TRAVEL_MODES,
    METHOD_NOTE: METHOD_NOTE,
    formatValue: formatValue,
    formatGrams: formatGrams,
    formatAge: formatAge,
    timeInZone: timeInZone,
    dateInZone: dateInZone,
    dayName: dayName,
    dateTimeInZone: dateTimeInZone,
    usEpaSubIndices: usEpaSubIndices,
    usEpaEstimate: usEpaEstimate,
    primaryAssessment: primaryAssessment,
    usCategoryLabel: usCategoryLabel,
    usSeverity: usSeverity,
    europeanCategory: europeanCategory,
    generalGuidance: generalGuidance,
    freshness: freshness,
    bandFor: bandFor,
    scoreHour: scoreHour,
    plan: plan,
    indoorGuidance: indoorGuidance,
    recommendedSizing: recommendedSizing,
    compareEmissions: compareEmissions,
    analyseReadings: analyseReadings
  };
})();
