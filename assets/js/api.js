/* AERONEX — provider access.
 *
 * Active provider: Open-Meteo Air Quality and Weather APIs (no API key).
 * OpenAQ is intentionally not called: it requires a key, and a key embedded in a
 * public static site can be extracted by anyone. The provider seam lives here so a
 * key-backed deployment can add it later.
 *
 * Every value returned by Open-Meteo is model output. Nothing here produces a
 * monitoring-station measurement, and nothing here invents a value for a missing
 * field: missing stays null.
 */
(function () {
  "use strict";

  var AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
  var WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
  var GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";

  var CURRENT_VARIABLES = [
    "pm10", "pm2_5", "carbon_monoxide", "nitrogen_dioxide",
    "sulphur_dioxide", "ozone", "us_aqi", "european_aqi"
  ];
  var WEATHER_VARIABLES = [
    "temperature_2m", "relative_humidity_2m", "apparent_temperature",
    "precipitation", "weather_code", "wind_speed_10m", "wind_direction_10m", "is_day"
  ];

  var POLLUTANT_KEYS = {
    PM2_5: "pm2_5",
    PM10: "pm10",
    O3: "ozone",
    NO2: "nitrogen_dioxide",
    SO2: "sulphur_dioxide",
    CO: "carbon_monoxide"
  };

  function ProviderError(message, kind) {
    this.name = "ProviderError";
    this.message = message;
    this.kind = kind || "unavailable";
  }
  ProviderError.prototype = Object.create(Error.prototype);

  function fetchJson(url, timeoutMs) {
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = null;
    var options = { headers: { Accept: "application/json" }, cache: "no-store" };
    if (controller) options.signal = controller.signal;

    var timeout = new Promise(function (_, reject) {
      timer = window.setTimeout(function () {
        if (controller) controller.abort();
        reject(new ProviderError("The request timed out. Check your connection and try again.", "timeout"));
      }, timeoutMs || 15000);
    });

    var request = window.fetch(url, options).then(function (response) {
      if (response.status === 429) {
        throw new ProviderError("Open-Meteo rate limit reached. Wait a minute before refreshing.", "rate-limit");
      }
      if (!response.ok) {
        throw new ProviderError("Open-Meteo returned HTTP " + response.status + ".", "http");
      }
      return response.json();
    }).catch(function (error) {
      if (error instanceof ProviderError) throw error;
      if (error && error.name === "AbortError") {
        throw new ProviderError("The request was cancelled.", "timeout");
      }
      throw new ProviderError("Could not reach Open-Meteo. Check your connection.", "network");
    });

    return Promise.race([request, timeout]).finally(function () {
      if (timer) window.clearTimeout(timer);
    });
  }

  function buildQuery(params) {
    return Object.keys(params).map(function (key) {
      return encodeURIComponent(key) + "=" + encodeURIComponent(params[key]);
    }).join("&");
  }

  function toFiniteNumber(value) {
    // null, undefined and "" must stay missing — Number(null) is 0, which would
    // silently turn "no data" into a real reading of zero.
    if (value === null || value === undefined || value === "") return null;
    var number = typeof value === "number" ? value : Number(value);
    return isFinite(number) ? number : null;
  }

  function sanitizeConcentration(value) {
    var number = toFiniteNumber(value);
    if (number === null) return null;
    if (number < 0 || number > 100000) return null;
    return number;
  }

  function sanitizeAqi(value) {
    var number = toFiniteNumber(value);
    if (number === null) return null;
    var rounded = Math.round(number);
    return rounded >= 0 && rounded <= 500 ? rounded : null;
  }

  function sanitizeNumber(value, min, max) {
    var number = toFiniteNumber(value);
    if (number === null) return null;
    if (number < min || number > max) return null;
    return number;
  }

  /* Open-Meteo returns local wall-clock ISO strings plus a timezone name. Convert
     that wall-clock time to a real epoch using the zone, including DST. */
  function zoneOffsetMs(date, timeZone) {
    try {
      var parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timeZone,
        hour12: false,
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
      }).formatToParts(date).reduce(function (acc, part) {
        if (part.type !== "literal") acc[part.type] = part.value;
        return acc;
      }, {});
      var asUtc = Date.UTC(
        Number(parts.year), Number(parts.month) - 1, Number(parts.day),
        Number(parts.hour === "24" ? "0" : parts.hour), Number(parts.minute), Number(parts.second)
      );
      return asUtc - date.getTime();
    } catch (error) {
      return 0;
    }
  }

  function zonedTimeToEpoch(value, timeZone) {
    if (!value || typeof value !== "string") return null;
    var datePart = value.slice(0, 10);
    var timePart = value.length > 10 ? value.slice(11, 16) : "00:00";
    var dateBits = datePart.split("-").map(Number);
    var timeBits = timePart.split(":").map(Number);
    if (dateBits.length !== 3 || timeBits.length !== 2) return null;
    if (dateBits.some(function (bit) { return !isFinite(bit); })) return null;
    if (timeBits.some(function (bit) { return !isFinite(bit); })) return null;
    var guess = Date.UTC(dateBits[0], dateBits[1] - 1, dateBits[2], timeBits[0], timeBits[1], 0);
    var zone = timeZone || "UTC";
    var offset = zoneOffsetMs(new Date(guess), zone);
    offset = zoneOffsetMs(new Date(guess - offset), zone);
    return guess - offset;
  }

  function normalizeLocation(item, index) {
    if (!item) return null;
    if (item.latitude === null || item.latitude === undefined) return null;
    if (item.longitude === null || item.longitude === undefined) return null;
    var latitude = Number(item.latitude);
    var longitude = Number(item.longitude);
    if (!isFinite(latitude) || !isFinite(longitude)) return null;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
    return {
      id: item.id || "geo-" + index,
      name: item.name || "Unnamed place",
      admin1: item.admin1 || null,
      admin2: item.admin2 || null,
      country: item.country || null,
      countryCode: item.country_code || null,
      latitude: latitude,
      longitude: longitude,
      timezone: item.timezone || null,
      population: item.population || null
    };
  }

  function searchLocations(query) {
    var trimmed = String(query || "").trim();
    if (trimmed.length < 2) return Promise.resolve([]);
    var url = GEOCODING_URL + "?" + buildQuery({
      name: trimmed,
      count: 8,
      language: "en",
      format: "json"
    });
    return fetchJson(url, 12000).then(function (payload) {
      var results = Array.isArray(payload.results) ? payload.results : [];
      return results.map(normalizeLocation).filter(Boolean);
    });
  }

  /** Daily maxima derived from validated hourly points (no `daily` API parameter). */
  function deriveDaily(hourlyPoints, timeZone) {
    var byDate = {};
    hourlyPoints.forEach(function (hour) {
      var date = hour.timeIso ? hour.timeIso.slice(0, 10) : null;
      if (!date) return;
      var bucket = byDate[date];
      if (!bucket) bucket = byDate[date] = { pm25: [], pm10: [], us: [], eu: [] };
      var pm25 = hour.values.PM2_5;
      var pm10 = hour.values.PM10;
      if (typeof pm25 === "number" && isFinite(pm25)) bucket.pm25.push(pm25);
      if (typeof pm10 === "number" && isFinite(pm10)) bucket.pm10.push(pm10);
      if (typeof hour.usAqi === "number" && isFinite(hour.usAqi)) bucket.us.push(hour.usAqi);
      if (typeof hour.europeanAqi === "number" && isFinite(hour.europeanAqi)) bucket.eu.push(hour.europeanAqi);
    });
    function maxOf(list) { return list.length ? Math.max.apply(null, list) : null; }
    return Object.keys(byDate).sort().slice(0, 5).map(function (date) {
      var bucket = byDate[date];
      return {
        dateIso: date,
        epoch: zonedTimeToEpoch(date + "T00:00", timeZone),
        pm25Max: maxOf(bucket.pm25),
        pm10Max: maxOf(bucket.pm10),
        usAqiMax: maxOf(bucket.us),
        europeanAqiMax: maxOf(bucket.eu),
        derivedFromHourly: true
      };
    }).filter(function (point) { return point.epoch !== null; });
  }

  function mapAirQuality(location, payload, retrievedAt) {
    var timezone = (payload.timezone && String(payload.timezone)) || location.timezone || "UTC";
    var current = payload.current || null;
    var hourly = payload.hourly || null;

    var values = {};
    Object.keys(POLLUTANT_KEYS).forEach(function (pollutant) {
      values[pollutant] = current ? sanitizeConcentration(current[POLLUTANT_KEYS[pollutant]]) : null;
    });

    var observedAt = current ? zonedTimeToEpoch(current.time, timezone) : null;
    var usAqi = current ? sanitizeAqi(current.us_aqi) : null;
    var europeanAqi = current ? sanitizeAqi(current.european_aqi) : null;

    var hourlyPoints = [];
    if (hourly && Array.isArray(hourly.time)) {
      hourly.time.forEach(function (time, index) {
        var epoch = zonedTimeToEpoch(time, timezone);
        if (epoch === null) return;
        var pointValues = {};
        Object.keys(POLLUTANT_KEYS).forEach(function (pollutant) {
          var series = hourly[POLLUTANT_KEYS[pollutant]];
          pointValues[pollutant] = Array.isArray(series) ? sanitizeConcentration(series[index]) : null;
        });
        hourlyPoints.push({
          timeIso: time,
          epoch: epoch,
          values: pointValues,
          usAqi: Array.isArray(hourly.us_aqi) ? sanitizeAqi(hourly.us_aqi[index]) : null,
          europeanAqi: Array.isArray(hourly.european_aqi) ? sanitizeAqi(hourly.european_aqi[index]) : null
        });
      });
    }

    if (Object.keys(values).every(function (key) { return values[key] === null; }) &&
        usAqi === null && europeanAqi === null) {
      var reference = null;
      for (var i = hourlyPoints.length - 1; i >= 0; i -= 1) {
        if (hourlyPoints[i].epoch <= retrievedAt) { reference = hourlyPoints[i]; break; }
      }
      if (!reference) reference = hourlyPoints[0] || null;
      if (reference) {
        values = reference.values;
        observedAt = reference.epoch;
        usAqi = reference.usAqi;
        europeanAqi = reference.europeanAqi;
      }
    }

    if (Object.keys(values).every(function (key) { return values[key] === null; }) &&
        usAqi === null && europeanAqi === null) {
      throw new ProviderError(
        "The air-quality model returned no values for " + location.name +
        ". This can happen over open ocean or where the model has no coverage.", "empty");
    }

    // The Air Quality API has no `daily` parameter (requesting one returns HTTP
    // 400). Build the five-day outlook from the hourly series instead, so every
    // value shown is still modelled provider output, just aggregated locally.
    var dailyPoints = deriveDaily(hourlyPoints, timezone);

    return {
      location: {
        name: location.name,
        admin1: location.admin1 || null,
        country: location.country || null,
        countryCode: location.countryCode || null,
        latitude: location.latitude,
        longitude: location.longitude,
        timezone: timezone,
        isGpsDerived: !!location.isGpsDerived
      },
      providerId: "open-meteo",
      providerLabel: "Open-Meteo Air Quality",
      dataType: "MODELLED_CURRENT",
      observedAt: observedAt,
      retrievedAt: retrievedAt,
      timezone: timezone,
      values: values,
      usAqi: usAqi,
      europeanAqi: europeanAqi,
      hourly: hourlyPoints,
      daily: dailyPoints,
      weather: null,
      fromCache: false,
      staleReason: null
    };
  }

  function mapWeather(payload) {
    var current = payload && payload.current ? payload.current : null;
    if (!current) return null;
    var weather = {
      temperatureC: sanitizeNumber(current.temperature_2m, -90, 60),
      apparentTemperatureC: sanitizeNumber(current.apparent_temperature, -100, 70),
      humidityPercent: sanitizeNumber(current.relative_humidity_2m, 0, 100),
      windSpeedKmh: sanitizeNumber(current.wind_speed_10m, 0, 500),
      windDirectionDeg: sanitizeNumber(current.wind_direction_10m, 0, 360),
      precipitationMm: sanitizeNumber(current.precipitation, 0, 1000),
      weatherCode: toFiniteNumber(current.weather_code),
      isDay: current.is_day === 1 || current.is_day === true
    };
    var hasAny = ["temperatureC", "humidityPercent", "windSpeedKmh", "weatherCode"].some(function (key) {
      return weather[key] !== null && weather[key] !== undefined;
    });
    return hasAny ? weather : null;
  }

  function weatherLabel(code) {
    switch (Number(code)) {
      case 0: return "Clear sky";
      case 1: return "Mainly clear";
      case 2: return "Partly cloudy";
      case 3: return "Overcast";
      case 45:
      case 48: return "Fog";
      case 51:
      case 53:
      case 55: return "Drizzle";
      case 56:
      case 57: return "Freezing drizzle";
      case 61:
      case 63:
      case 65: return "Rain";
      case 66:
      case 67: return "Freezing rain";
      case 71:
      case 73:
      case 75: return "Snow";
      case 77: return "Snow grains";
      case 80:
      case 81:
      case 82: return "Rain showers";
      case 85:
      case 86: return "Snow showers";
      case 95: return "Thunderstorm";
      case 96:
      case 99: return "Thunderstorm with hail";
      default: return code === null || code === undefined ? "Weather unavailable" : "Mixed conditions";
    }
  }

  function fetchSnapshot(location) {
    var retrievedAt = Date.now();
    var airUrl = AIR_QUALITY_URL + "?" + buildQuery({
      latitude: location.latitude,
      longitude: location.longitude,
      current: CURRENT_VARIABLES.join(","),
      hourly: CURRENT_VARIABLES.join(","),
      timezone: "auto",
      forecast_days: 5
    });
    var weatherUrl = WEATHER_URL + "?" + buildQuery({
      latitude: location.latitude,
      longitude: location.longitude,
      current: WEATHER_VARIABLES.join(","),
      timezone: "auto",
      forecast_days: 1
    });

    return Promise.allSettled([
      fetchJson(airUrl, 16000),
      fetchJson(weatherUrl, 12000)
    ]).then(function (results) {
      var airResult = results[0];
      var weatherResult = results[1];
      if (airResult.status !== "fulfilled") throw airResult.reason;

      var snapshot = mapAirQuality(location, airResult.value, retrievedAt);
      if (weatherResult.status === "fulfilled") {
        try {
          snapshot.weather = mapWeather(weatherResult.value);
        } catch (error) {
          snapshot.weather = null;
        }
      }
      return snapshot;
    });
  }

  window.Aeronex = window.Aeronex || {};
  window.Aeronex.api = {
    ProviderError: ProviderError,
    fetchJson: fetchJson,
    searchLocations: searchLocations,
    fetchSnapshot: fetchSnapshot,
    weatherLabel: weatherLabel,
    zonedTimeToEpoch: zonedTimeToEpoch,
    sanitizeConcentration: sanitizeConcentration,
    sanitizeAqi: sanitizeAqi
  };
})();
