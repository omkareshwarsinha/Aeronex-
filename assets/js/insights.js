/* AERONEX — Insights view (local history, trends, export). */
(function () {
  "use strict";

  var state = {
    snapshot: null,
    location: null,
    windowHours: 24,
    selectedPollutant: "PM2_5"
  };

  function el(id) { return document.getElementById(id); }

  function readingsForWindow() {
    if (!state.location) return [];
    var now = Date.now();
    var cutoff = now - state.windowHours * 3600000;
    return window.Aeronex.storage.getHistory(state.location).filter(function (record) {
      return record.t >= cutoff && record.t <= now;
    });
  }

  function buildChips() {
    var row = el("pollutantChips");
    if (!row) return;
    row.replaceChildren();
    window.Aeronex.engine.POLLUTANTS.forEach(function (pollutant) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.dataset.pollutant = pollutant.key;
      chip.textContent = pollutant.label;
      chip.setAttribute("aria-pressed", "false");
      chip.addEventListener("click", function () {
        state.selectedPollutant = pollutant.key;
        render();
      });
      row.appendChild(chip);
    });
  }

  function render(savedItems) {
    var engine = window.Aeronex.engine;
    var readings = readingsForWindow();
    var report = engine.analyseReadings(readings, Date.now(), state.windowHours);

    document.querySelectorAll("#rangeRow .chip").forEach(function (chip) {
      var hours = Number(chip.dataset.hours);
      chip.classList.toggle("is-active", hours === state.windowHours);
      chip.setAttribute("aria-pressed", hours === state.windowHours ? "true" : "false");
    });

    document.querySelectorAll("#pollutantChips .chip").forEach(function (chip) {
      var selected = chip.dataset.pollutant === state.selectedPollutant;
      chip.classList.toggle("is-active", selected);
      chip.setAttribute("aria-pressed", selected ? "true" : "false");
    });

    var dataPoints = el("dataPoints");
    if (dataPoints) {
      dataPoints.textContent = report.dataPoints === 0
        ? "No stored readings in this window. Open Home while online to start building history."
        : report.windowLabel + " · " + report.dataPoints + " stored values for " + (state.location ? state.location.name : "this location") + ".";
    }

    var series = readings.filter(function (record) {
      return record.p === state.selectedPollutant;
    }).sort(function (a, b) { return a.t - b.t; }).slice(-120).map(function (record) {
      var label = state.windowHours <= 24
        ? engine.timeInZone(record.t, state.location ? state.location.timezone : null)
        : engine.dateInZone(record.t, state.location ? state.location.timezone : null);
      return { label: label, value: record.v };
    });

    var pollutant = engine.POLLUTANT_BY_KEY[state.selectedPollutant];
    window.Aeronex.charts.trend(el("trendChart"), {
      points: series,
      unit: pollutant.unit,
      color: pollutant.color,
      height: 240,
      onSelect: function (point) {
        window.Aeronex.app.toast(point.label + " · " + engine.formatValue(point.value) + " " + pollutant.unit + " (stored model value)");
      }
    });

    var trendList = el("trendList");
    if (trendList) {
      trendList.replaceChildren();
      if (!report.trends.length) {
        var empty = document.createElement("p");
        empty.className = "muted small";
        empty.textContent = report.dataPoints === 0
          ? "No stored readings for this location yet. Open Home while online to build history."
          : "Not enough paired samples in this window to describe a trend. At least four values per pollutant are required.";
        trendList.appendChild(empty);
      } else {
        report.trends.forEach(function (trend) {
          var row = document.createElement("p");
          row.className = "trend-item trend-" + trend.direction.toLowerCase();
          row.textContent = trend.statement;
          trendList.appendChild(row);
        });
      }
    }

    var observations = el("observations");
    if (observations) {
      observations.replaceChildren();
      report.observations.forEach(function (text) {
        var item = document.createElement("p");
        item.className = "observation";
        item.textContent = text;
        observations.appendChild(item);
      });
      if (!report.observations.length) {
        var none = document.createElement("p");
        none.className = "muted small";
        none.textContent = "No observations yet. Stored history appears here after Home loads a snapshot.";
        observations.appendChild(none);
      }
    }

    var coverage = el("coverageNote");
    if (coverage) coverage.textContent = report.coverageNote;

    renderSaved(savedItems || window.Aeronex.storage.getSavedItems());
  }

  function renderSaved(items) {
    var list = el("savedItems");
    var empty = el("noSavedItems");
    if (!list) return;
    list.replaceChildren();
    if (empty) empty.hidden = items.length > 0;
    items.forEach(function (item) {
      var card = document.createElement("article");
      card.className = "saved-item";

      var top = document.createElement("div");
      top.className = "saved-top";
      var title = document.createElement("strong");
      title.textContent = item.title;
      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "icon-btn";
      remove.setAttribute("aria-label", "Delete saved item");
      remove.innerHTML = '<svg class="icon"><use href="#i-trash"></use></svg>';
      remove.addEventListener("click", function () {
        window.Aeronex.storage.deleteSavedItem(item.id);
        render();
        window.Aeronex.app.toast("Saved item deleted.");
      });
      top.appendChild(title);
      top.appendChild(remove);

      var body = document.createElement("p");
      body.textContent = item.body;

      var meta = document.createElement("p");
      meta.className = "saved-meta";
      var kind = item.kind ? item.kind.charAt(0) + item.kind.slice(1).toLowerCase() : "Saved";
      meta.textContent = kind + (item.locationName ? " · " + item.locationName : "") + " · " +
        new Date(item.createdAt).toLocaleString();

      card.appendChild(top);
      card.appendChild(body);
      card.appendChild(meta);
      list.appendChild(card);
    });
  }

  function csvEscape(value) {
    var text = value === null || value === undefined ? "" : String(value);
    return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function exportCsv() {
    var location = state.location;
    if (!location) {
      window.Aeronex.app.toast("No location has been selected yet.", true);
      return;
    }
    var records = readingsForWindow().sort(function (a, b) { return a.t - b.t; });
    if (!records.length) {
      window.Aeronex.app.toast("No stored readings in this window to export.", true);
      return;
    }
    var header = [
      "location", "latitude", "longitude", "pollutant", "value", "unit",
      "observed_at_utc", "observed_at_local", "data_type", "provider", "exported_at_utc"
    ];
    var exportedAt = new Date().toISOString();
    var lines = [header.join(",")];
    records.forEach(function (record) {
      var pollutant = window.Aeronex.engine.POLLUTANT_BY_KEY[record.p] || { unit: "µg/m³" };
      lines.push([
        csvEscape(location.name),
        Number(location.latitude).toFixed(5),
        Number(location.longitude).toFixed(5),
        record.p,
        record.v,
        pollutant.unit,
        new Date(record.t).toISOString(),
        csvEscape(window.Aeronex.engine.dateTimeInZone(record.t, location.timezone)),
        "MODELLED_CURRENT",
        "Open-Meteo Air Quality",
        exportedAt
      ].join(","));
    });
    var blob = new Blob([
      "# AERONEX export — modelled values, not monitoring-station measurements.\n",
      "# Missing values are omitted, never written as zero.\n",
      lines.join("\n")
    ], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    var stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = "aeronex-" + location.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + stamp + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    window.Aeronex.app.toast("CSV exported with " + records.length + " stored values.");
  }

  function clearHistory() {
    if (!window.confirm("Delete all stored readings and saved items on this device? This cannot be undone.")) return;
    window.Aeronex.storage.clearHistory();
    window.Aeronex.storage.clearSavedItems();
    render();
    window.Aeronex.app.toast("Local history and saved items deleted.");
  }

  function init() {
    buildChips();
    var row = el("rangeRow");
    if (row) {
      row.addEventListener("click", function (event) {
        var chip = event.target.closest(".chip");
        if (!chip || !chip.dataset.hours) return;
        state.windowHours = Number(chip.dataset.hours);
        render();
      });
    }
    var exportButton = el("exportButton");
    if (exportButton) exportButton.addEventListener("click", exportCsv);
    var clear = el("clearHistory");
    if (clear) clear.addEventListener("click", clearHistory);
  }

  function setState(next) {
    if (!next) return;
    if (next.snapshot) {
      state.snapshot = next.snapshot;
      state.location = next.snapshot.location;
    } else if (next.location) {
      state.location = next.location;
    }
    render();
  }

  window.Aeronex = window.Aeronex || {};
  window.Aeronex.insights = {
    init: init,
    render: render,
    setState: setState,
    exportCsv: exportCsv
  };
})();
