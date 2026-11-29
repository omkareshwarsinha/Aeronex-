/* AERONEX — Planner view. */
(function () {
  "use strict";

  var state = {
    snapshot: null,
    profile: null,
    settings: null,
    dayOffset: 0,
    comparison: null
  };

  function el(id) { return document.getElementById(id); }

  function startOfTomorrow(now, timeZone) {
    try {
      var parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timeZone, year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(new Date(now)).reduce(function (acc, part) {
        if (part.type !== "literal") acc[part.type] = part.value;
        return acc;
      }, {});
      var next = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + 1));
      var iso = next.toISOString().slice(0, 10) + "T00:00";
      var epoch = window.Aeronex.api.zonedTimeToEpoch(iso, timeZone);
      return epoch === null ? now + 86400000 : epoch;
    } catch (error) {
      return now + 86400000;
    }
  }

  function currentPlan() {
    if (!state.snapshot) return null;
    var now = Date.now();
    var start = state.dayOffset === 0 ? now : startOfTomorrow(now, state.snapshot.timezone);
    return window.Aeronex.engine.plan(state.snapshot, state.profile, start, 24);
  }

  function render(stateArg) {
    if (stateArg) {
      state.snapshot = stateArg.snapshot || state.snapshot;
      state.profile = stateArg.profile || null;
      state.settings = stateArg.settings || state.settings;
    }

    var today = el("dayToday");
    var tomorrow = el("dayTomorrow");
    if (today) {
      today.classList.toggle("is-active", state.dayOffset === 0);
      today.setAttribute("aria-selected", state.dayOffset === 0 ? "true" : "false");
    }
    if (tomorrow) {
      tomorrow.classList.toggle("is-active", state.dayOffset === 1);
      tomorrow.setAttribute("aria-selected", state.dayOffset === 1 ? "true" : "false");
    }

    var summary = el("plannerSummary");
    var list = el("windowList");
    var method = el("plannerMethod");
    if (!list) return;

    if (!state.snapshot) {
      if (summary) summary.textContent = "Choose a location on Home to build a plan.";
      list.replaceChildren();
      if (method) method.textContent = window.Aeronex.engine.METHOD_NOTE;
      return;
    }

    var plan = currentPlan();
    if (summary) summary.textContent = plan.summary;
    list.replaceChildren();

    plan.windows.forEach(function (activityWindow) {
      var engine = window.Aeronex.engine;
      var band = engine.BANDS[activityWindow.band];
      var card = document.createElement("article");
      card.className = "window-card";

      var top = document.createElement("div");
      top.className = "window-top";
      var headline = document.createElement("strong");
      headline.textContent = activityWindow.headline;
      var bandLabel = document.createElement("span");
      bandLabel.className = "window-band";
      bandLabel.textContent = band.label;
      bandLabel.style.color = band.color;
      top.appendChild(headline);
      top.appendChild(bandLabel);

      var detail = document.createElement("p");
      detail.className = "window-detail";
      detail.textContent = activityWindow.detail;

      card.appendChild(top);
      card.appendChild(detail);

      if (activityWindow.cautions.length) {
        var cautions = document.createElement("p");
        cautions.className = "window-cautions";
        cautions.textContent = activityWindow.cautions.join(" ");
        card.appendChild(cautions);
      }

      var save = document.createElement("button");
      save.type = "button";
      save.className = "btn btn-outline";
      save.textContent = "Save window";
      save.addEventListener("click", function () {
        window.Aeronex.storage.addSavedItem(
          "WINDOW",
          "Outdoor window " + activityWindow.headline,
          activityWindow.detail + (activityWindow.cautions.length ? " Cautions: " + activityWindow.cautions.join(" ") : "") + " " + engine.METHOD_NOTE,
          state.snapshot.location.name
        );
        window.Aeronex.app.toast("Window saved to Insights.");
        window.Aeronex.app.refreshInsights();
      });
      card.appendChild(save);

      list.appendChild(card);
    });

    if (!plan.windows.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "No two-hour window scored above the higher-exposure threshold for this day. " +
        "That is itself useful information: reduce outdoor time or intensity.";
      list.appendChild(empty);
    }

    if (method) method.textContent = plan.methodNote;
  }

  function renderComparison(comparison) {
    var container = el("emissionResults");
    var save = el("saveComparison");
    var assumptions = el("emissionAssumptions");
    if (!container) return;
    if (!comparison) {
      container.hidden = true;
      if (save) save.hidden = true;
      return;
    }
    container.hidden = false;
    container.replaceChildren();

    comparison.estimates.forEach(function (estimate) {
      var row = document.createElement("div");
      row.className = "emission-row" + (estimate.mode === comparison.lowestMode ? " is-lowest" : "");
      var label = document.createElement("span");
      label.textContent = estimate.label + (estimate.mode === comparison.lowestMode ? " · lowest estimate" : "");
      var value = document.createElement("strong");
      value.textContent = window.Aeronex.engine.formatGrams(estimate.gramsCo2e);
      row.appendChild(label);
      row.appendChild(value);
      container.appendChild(row);
    });

    var note = document.createElement("p");
    note.className = "muted small";
    note.style.marginTop = "10px";
    note.textContent = "Walking and cycling are zero propulsion emissions by definition; food-cycle and manufacturing emissions are excluded.";
    container.appendChild(note);

    if (assumptions) {
      assumptions.textContent = comparison.disclaimer + " Grid: " + comparison.assumptions.gridRegion.label + ". " +
        comparison.assumptions.notes[0];
    }
    if (save) save.hidden = false;
  }

  function compare(distanceText) {
    var distance = Number(String(distanceText).replace(",", "."));
    if (!isFinite(distance) || distance < 0.1 || distance > 5000) {
      window.Aeronex.app.toast("Enter a distance between 0.1 and 5,000 km.", true);
      return;
    }
    var settings = state.settings || window.Aeronex.storage.getSettings();
    state.comparison = window.Aeronex.engine.compareEmissions(distance, settings.gridRegion);
    renderComparison(state.comparison);
  }

  function init() {
    var today = el("dayToday");
    var tomorrow = el("dayTomorrow");
    if (today) {
      today.addEventListener("click", function () {
        state.dayOffset = 0;
        render();
      });
    }
    if (tomorrow) {
      tomorrow.addEventListener("click", function () {
        state.dayOffset = 1;
        render();
      });
    }

    var form = el("emissionForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        compare(el("distanceInput").value);
      });
    }

    var save = el("saveComparison");
    if (save) {
      save.addEventListener("click", function () {
        if (!state.comparison) return;
        var lines = state.comparison.estimates.map(function (estimate) {
          return estimate.label + ": " + window.Aeronex.engine.formatGrams(estimate.gramsCo2e);
        }).join("\n");
        window.Aeronex.storage.addSavedItem(
          "EMISSION",
          "Travel comparison · " + state.comparison.distanceKm.toFixed(1) + " km",
          lines + "\n\n" + state.comparison.disclaimer,
          state.snapshot ? state.snapshot.location.name : null
        );
        window.Aeronex.app.toast("Comparison saved to Insights.");
        window.Aeronex.app.refreshInsights();
      });
    }
  }

  window.Aeronex = window.Aeronex || {};
  window.Aeronex.planner = {
    init: init,
    render: render,
    compare: compare,
    setDay: function (offset) {
      state.dayOffset = offset === 1 ? 1 : 0;
      render();
    }
  };
})();
