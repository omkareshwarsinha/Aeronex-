/* AERONEX — Home view renderer. */
(function () {
  "use strict";

  var lastChart = null;

  function el(id) {
    return document.getElementById(id);
  }

  function setText(id, value) {
    var node = el(id);
    if (node) node.textContent = value;
  }

  function show(id, visible) {
    var node = el(id);
    if (node) node.hidden = !visible;
  }

  function pollutantCard(pollutant, value, subIndex, isDominant) {
    var card = document.createElement("article");
    card.className = "pollutant" + (isDominant ? " is-dominant" : "");

    var top = document.createElement("div");
    top.className = "pollutant-top";

    var name = document.createElement("span");
    name.className = "pollutant-name";
    name.textContent = pollutant.label;

    var valueNode = document.createElement("span");
    valueNode.className = "pollutant-value";
    valueNode.textContent = window.Aeronex.engine.formatValue(value);

    var unit = document.createElement("span");
    unit.className = "pollutant-unit";
    unit.textContent = pollutant.unit;

    top.appendChild(name);
    top.appendChild(valueNode);
    top.appendChild(unit);

    var bar = document.createElement("div");
    bar.className = "bar";
    var fill = document.createElement("i");
    var fraction = 0;
    if (value !== null && value !== undefined) {
      var scales = { PM2_5: 125, PM10: 250, O3: 200, NO2: 200, SO2: 200, CO: 4000 };
      fraction = Math.min(1, value / (scales[pollutant.key] || 100));
    }
    fill.style.width = Math.round(fraction * 100) + "%";
    fill.style.background = pollutant.color;
    bar.appendChild(fill);

    var meta = document.createElement("p");
    meta.className = "pollutant-meta";
    if (value === null || value === undefined) {
      meta.textContent = "Not returned by the provider for this hour.";
    } else if (subIndex !== null && subIndex !== undefined && isDominant) {
      meta.textContent = "Sub-index " + subIndex + " · dominant pollutant for this hour.";
    } else if (subIndex !== null && subIndex !== undefined) {
      meta.textContent = "Sub-index " + subIndex + " · AERONEX breakpoint estimate.";
    } else {
      meta.textContent = "Concentration only; no sub-index available for this value.";
    }

    card.appendChild(top);
    card.appendChild(bar);
    card.appendChild(meta);
    card.setAttribute("aria-label",
      pollutant.label + ", " + (value === null || value === undefined ? "unavailable" : window.Aeronex.engine.formatValue(value) + " " + pollutant.unit) +
      (subIndex !== null && subIndex !== undefined ? ", sub-index " + subIndex : ""));
    return card;
  }

  function forecastCard(day, index, timezone) {
    var engine = window.Aeronex.engine;
    var card = document.createElement("article");
    card.className = "forecast-day";

    var dayLabel = document.createElement("p");
    dayLabel.className = "day";
    dayLabel.textContent = index === 0 ? "Today" : engine.dayName(day.epoch, timezone).toUpperCase();

    var date = document.createElement("p");
    date.className = "date";
    date.textContent = engine.dateInZone(day.epoch, timezone);

    var aqi = document.createElement("p");
    aqi.className = "aqi";
    aqi.textContent = day.usAqiMax === null || day.usAqiMax === undefined ? "—" : String(day.usAqiMax);
    aqi.style.color = day.usAqiMax === null || day.usAqiMax === undefined
      ? "#64748b"
      : engine.SEVERITY_COLORS[engine.usSeverity(day.usAqiMax)];

    var category = document.createElement("p");
    category.className = "cat";
    category.textContent = day.usAqiMax === null || day.usAqiMax === undefined
      ? "Unavailable" : engine.usCategoryLabel(day.usAqiMax);

    var pm = document.createElement("p");
    pm.className = "pm";
    pm.textContent = "PM2.5 max " + engine.formatValue(day.pm25Max) + " µg/m³";

    card.appendChild(dayLabel);
    card.appendChild(date);
    card.appendChild(aqi);
    card.appendChild(category);
    card.appendChild(pm);
    card.setAttribute("aria-label",
      (index === 0 ? "Today" : engine.dayName(day.epoch, timezone)) + ", " +
      (day.usAqiMax === null || day.usAqiMax === undefined ? "AQI unavailable" : "modelled US AQI maximum " + day.usAqiMax) +
      ", PM2.5 maximum " + engine.formatValue(day.pm25Max) + " micrograms per cubic metre");
    return card;
  }

  function render(state) {
    var engine = window.Aeronex.engine;
    var snapshot = state.snapshot;
    var assessment = state.assessment;
    var freshness = state.freshness;
    var recommendation = state.recommendation;
    var indoor = state.indoor;

    if (!snapshot) {
      setText("homeLocationName", state.location ? state.location.name : "Choose a location");
      setText("homeLocationMeta", state.error || "Search for a city or use your location.");
      setText("aqiScaleLabel", "US AQI");
      setText("aqiValue", "—");
      setText("aqiCaption", "AQI");
      setText("aqiCategory", "Unavailable");
      setText("aqiGuidance", state.error || "Load a location to see modelled air quality.");
      setText("freshnessLabel", "No snapshot");
      setText("dominantPollutant", "Dominant: unavailable");
      setText("pollutantCaption", "No pollutant values loaded.");
      setText("bestWindowHeadline", "—");
      setText("bestWindowBody", "No favourable window until a snapshot is loaded.");
      setText("indoorPreview", "AERONEX does not measure indoor air quality.");
      setText("sourceLine", "Air quality and weather: Open-Meteo. AQI breakpoints: US EPA reference tables.");
      var gridEmpty = el("pollutantGrid");
      if (gridEmpty) gridEmpty.replaceChildren();
      var forecastEmpty = el("forecastRow");
      if (forecastEmpty) forecastEmpty.replaceChildren();
      show("weatherCard", false);
      show("offlineBanner", false);
      show("staleBanner", false);
      // Loading and error are mutually exclusive: a failed request must not leave
      // a spinner spinning underneath the error and retry controls.
      var showLoading = !!state.loading && !state.error;
      show("loadingBanner", showLoading);
      setText("loadingText", "Loading modelled air quality…");
      show("errorBanner", !!state.error);
      if (state.error) setText("errorText", state.error);
      window.Aeronex.charts.gauge(el("aqiGauge"), { value: null, max: 500, color: "#64748b" });
      return;
    }

    var location = snapshot.location;
    setText("homeLocationName", location.name);
    var metaBits = [location.admin1, location.country].filter(function (part, index, list) {
      return part && list.indexOf(part) === index && part !== location.name;
    });
    var metaText = metaBits.length ? metaBits.join(", ") : "";
    var coordinates = Number(location.latitude).toFixed(3) + ", " + Number(location.longitude).toFixed(3);
    setText("homeLocationMeta", (metaText ? metaText + " · " : "") + coordinates);

    var warning = state.warning;
    show("loadingBanner", false);
    show("errorBanner", false);
    show("offlineBanner", !!warning);
    if (warning) setText("offlineText", warning);
    show("staleBanner", !!(freshness && freshness.isStaleOrWorse));
    if (freshness && freshness.isStaleOrWorse) setText("staleText", freshness.detail);

    var value = assessment ? assessment.value : null;
    var color = assessment ? engine.SEVERITY_COLORS[assessment.severity] : "#64748b";
    var max = assessment && assessment.scale === "EUROPEAN" ? 150 : 500;
    setText("aqiScaleLabel", (assessment ? assessment.scaleLabel : "US AQI").toUpperCase());
    setText("aqiValue", value === null || value === undefined ? "—" : String(value));
    setText("aqiCaption", assessment ? assessment.scaleLabel : "AQI");
    setText("aqiCategory", assessment ? assessment.categoryLabel : "Unavailable");
    el("aqiCategory").style.color = color;
    setText("aqiGuidance", assessment ? engine.generalGuidance(assessment.severity)
      : "Air-quality information is incomplete.");
    window.Aeronex.charts.gauge(el("aqiGauge"), { value: value, max: max, color: color });

    var badge = el("dataTypeBadge");
    if (badge) {
      badge.textContent = snapshot.dataType === "STATION_OBSERVATION" ? "STATION" : "MODELLED";
      badge.className = "badge " + (snapshot.dataType === "STATION_OBSERVATION" ? "badge-station" : "badge-modelled");
    }

    setText("freshnessLabel", freshness ? freshness.headline : "—");
    el("freshnessLabel").style.color = freshness && freshness.isStaleOrWorse ? "#fbbf24" : "var(--text-3)";
    setText("dominantPollutant", assessment && assessment.dominantPollutant
      ? "Dominant: " + engine.POLLUTANT_BY_KEY[assessment.dominantPollutant].label
      : "Dominant: unavailable");

    setText("pollutantCaption", "Modelled concentrations for the current hour at " + location.name +
      ". Sub-indices are AERONEX breakpoint estimates.");

    var grid = el("pollutantGrid");
    grid.replaceChildren();
    engine.POLLUTANTS.forEach(function (pollutant) {
      var pollutantValue = snapshot.values[pollutant.key];
      var subIndex = assessment && assessment.subIndices ? assessment.subIndices[pollutant.key] : null;
      var dominant = assessment && assessment.dominantPollutant === pollutant.key;
      grid.appendChild(pollutantCard(pollutant, pollutantValue, subIndex, dominant));
    });

    // Hourly chart: use provider US AQI where present, otherwise PM2.5.
    var startOfHour = Date.now() - (Date.now() % 3600000);
    var hourly = (snapshot.hourly || []).filter(function (hour) {
      return hour.epoch >= startOfHour;
    }).slice(0, 24);
    var hasAqi = hourly.some(function (hour) { return hour.usAqi !== null && hour.usAqi !== undefined; });
    var points = hourly.map(function (hour) {
      return {
        label: engine.timeInZone(hour.epoch, snapshot.timezone),
        value: hasAqi ? hour.usAqi : hour.values.PM2_5
      };
    });
    lastChart = {
      points: points,
      unit: hasAqi ? "US AQI" : "µg/m³",
      color: hasAqi ? "#22d3ee" : "#34d399",
      height: 220,
      onSelect: function (point) {
        var readout = el("chartReadout");
        if (!readout) return;
        readout.hidden = false;
        readout.textContent = point.label + " · " +
          (point.value === null || point.value === undefined ? "no value" : engine.formatValue(point.value)) +
          (hasAqi ? " US AQI" : " µg/m³") + " (modelled)";
      },
      onLeave: function () {
        var readout = el("chartReadout");
        if (readout) readout.hidden = true;
      }
    };
    window.Aeronex.charts.trend(el("hourlyChart"), {
      points: points,
      unit: lastChart.unit,
      color: lastChart.color,
      height: 220,
      onSelect: lastChart.onSelect,
      onLeave: lastChart.onLeave
    });
    setText("chartRange", hasAqi ? "Modelled US AQI" : "Modelled PM2.5");

    var forecast = el("forecastRow");
    forecast.replaceChildren();
    (snapshot.daily || []).slice(0, 5).forEach(function (day, index) {
      forecast.appendChild(forecastCard(day, index, snapshot.timezone));
    });

    var weather = snapshot.weather;
    show("weatherCard", !!weather);
    if (weather) {
      setText("weatherTemp", weather.temperatureC === null || weather.temperatureC === undefined
        ? "—" : engine.formatValue(weather.temperatureC) + "°C");
      setText("weatherLabel", window.Aeronex.api.weatherLabel(weather.weatherCode));
      setText("weatherWind", weather.windSpeedKmh === null || weather.windSpeedKmh === undefined
        ? "—" : engine.formatValue(weather.windSpeedKmh) + " km/h");
      setText("weatherHumidity", weather.humidityPercent === null || weather.humidityPercent === undefined
        ? "—" : weather.humidityPercent + "%");
    }

    var best = recommendation ? recommendation.bestWindow : null;
    setText("bestWindowHeadline", best ? best.headline : "No favourable window");
    setText("bestWindowBody", recommendation ? recommendation.summary : "No plan is available yet.");

    setText("indoorPreview", indoor && indoor.items.length
      ? indoor.items[0].title + ". " + indoor.items[0].body
      : "AERONEX does not measure indoor air quality.");

    var retrieved = engine.dateTimeInZone(snapshot.retrievedAt, snapshot.timezone);
    setText("sourceLine", "Source: " + snapshot.providerLabel + " (modelled current) · retrieved " + retrieved +
      ". Not a monitoring-station measurement.");
  }

  function refreshCharts() {
    if (!lastChart) return;
    window.Aeronex.charts.trend(el("hourlyChart"), {
      points: lastChart.points,
      unit: lastChart.unit,
      color: lastChart.color,
      height: lastChart.height,
      onSelect: lastChart.onSelect,
      onLeave: lastChart.onLeave
    });
  }

  window.Aeronex = window.Aeronex || {};
  window.Aeronex.dashboard = {
    render: render,
    refreshCharts: refreshCharts
  };
})();
