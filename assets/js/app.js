/* AERONEX — application shell: routing, location search, settings, profiles,
 * indoor guidance and the load pipeline that connects provider data to the engines.
 */
(function () {
  "use strict";

  var DEFAULT_LOCATION = {
    name: "New Delhi",
    admin1: "Delhi",
    country: "India",
    countryCode: "IN",
    latitude: 28.6139,
    longitude: 77.2090,
    timezone: "Asia/Kolkata",
    isGpsDerived: false
  };

  var state = {
    location: null,
    snapshot: null,
    assessment: null,
    freshness: null,
    recommendation: null,
    indoor: null,
    settings: null,
    loading: false,
    error: null,
    warning: null,
    compareMode: false,
    compareSelection: [],
    searchTimer: null,
    modalSearchTimer: null,
    activeView: "home"
  };

  function el(id) { return document.getElementById(id); }

  function toast(message, isError) {
    var node = el("toast");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("is-error", !!isError);
    node.hidden = false;
    window.clearTimeout(node._timer);
    node._timer = window.setTimeout(function () {
      node.hidden = true;
    }, 4200);
  }

  /* ---------- modals ---------- */

  function openModal(id) {
    var dialog = el(id);
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function closeModal(id) {
    var dialog = el(id);
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  function wireModals() {
    document.querySelectorAll("[data-close]").forEach(function (button) {
      button.addEventListener("click", function () {
        closeModal(button.dataset.close);
      });
    });
    document.querySelectorAll("dialog.modal").forEach(function (dialog) {
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) dialog.close();
      });
    });
  }

  /* ---------- routing ---------- */

  function showView(name) {
    var views = ["home", "explore", "assistant", "planner", "insights"];
    if (views.indexOf(name) < 0) name = "home";
    state.activeView = name;

    document.querySelectorAll(".view").forEach(function (view) {
      view.classList.toggle("is-active", view.id === "view-" + name);
    });
    document.querySelectorAll(".nav-item").forEach(function (item) {
      var active = item.dataset.view === name;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });

    if (window.location.hash !== "#" + name) {
      try {
        window.history.replaceState(null, "", "#" + name);
      } catch (error) {
        window.location.hash = name;
      }
    }

    // Canvases have no measurable width while hidden, so redraw after display.
    window.requestAnimationFrame(function () {
      if (name === "home") window.Aeronex.dashboard.refreshCharts();
      if (name === "insights") window.Aeronex.insights.render();
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------- load pipeline ---------- */

  function applySnapshot(snapshot, warning) {
    var engine = window.Aeronex.engine;
    var settings = state.settings || window.Aeronex.storage.getSettings();
    var profile = window.Aeronex.storage.primaryProfile();

    state.snapshot = snapshot;
    state.location = snapshot.location;
    state.assessment = engine.primaryAssessment(snapshot, settings.aqiScale);
    state.freshness = engine.freshness(snapshot);
    state.recommendation = engine.plan(snapshot, profile, Date.now(), 24);
    state.indoor = engine.indoorGuidance(snapshot, profile, settings.roomAreaM2, Date.now());
    state.loading = false;
    state.error = null;
    state.warning = warning || null;
    renderAll();
  }

  function load(location, options) {
    var opts = options || {};
    if (!location) return Promise.resolve();
    state.location = location;
    state.loading = !state.snapshot || opts.showSpinner !== false;
    state.error = null;
    state.warning = null;
    renderAll();

    window.Aeronex.storage.pushRecent(location);

    return window.Aeronex.api.fetchSnapshot(location).then(function (snapshot) {
      window.Aeronex.storage.cacheSnapshot(snapshot);
      window.Aeronex.storage.appendHistory(snapshot);
      applySnapshot(snapshot, null);
      return snapshot;
    }).catch(function (error) {
      var cached = window.Aeronex.storage.getCachedSnapshot(location);
      if (cached) {
        var copy = JSON.parse(JSON.stringify(cached));
        copy.fromCache = true;
        copy.staleReason = error.message || "The provider could not be reached.";
        applySnapshot(copy, "You are offline or the provider is unreachable. Showing the last saved snapshot. " + copy.staleReason);
        return copy;
      }
      state.loading = false;
      state.error = error.message || "Could not load air quality for this location.";
      state.snapshot = null;
      state.assessment = null;
      state.freshness = null;
      state.recommendation = null;
      state.indoor = null;
      renderAll();
      return null;
    });
  }

  function refresh() {
    if (!state.location) return;
    load(state.location, { showSpinner: false }).then(function () {
      if (state.snapshot && !state.error) toast("Snapshot refreshed.");
    });
  }

  function renderAll() {
    var settings = state.settings || window.Aeronex.storage.getSettings();
    var profile = window.Aeronex.storage.primaryProfile();

    var label = el("topLocationLabel");
    if (label) label.textContent = state.location ? state.location.name : "Choose location";

    window.Aeronex.dashboard.render({
      snapshot: state.snapshot,
      assessment: state.assessment,
      freshness: state.freshness,
      recommendation: state.recommendation,
      indoor: state.indoor,
      settings: settings,
      location: state.location,
      warning: state.warning,
      error: state.error,
      loading: state.loading
    });

    window.Aeronex.planner.render({
      snapshot: state.snapshot,
      profile: profile,
      settings: settings
    });

    window.Aeronex.assistant.setContext(state.snapshot ? {
      snapshot: state.snapshot,
      assessment: state.assessment,
      freshness: state.freshness,
      recommendation: state.recommendation,
      indoor: state.indoor,
      profile: profile,
      settings: settings
    } : null);

    window.Aeronex.insights.setState({
      snapshot: state.snapshot,
      location: state.location
    });

    renderExplore();
  }

  /* ---------- location list rendering ---------- */

  function locationSubtitle(location) {
    var bits = [location.admin1, location.country].filter(function (part, index, list) {
      return part && list.indexOf(part) === index && part !== location.name;
    });
    return bits.length ? bits.join(", ") : Number(location.latitude).toFixed(2) + ", " + Number(location.longitude).toFixed(2);
  }

  function locationItem(location, options) {
    var opts = options || {};
    var item = document.createElement("div");
    item.className = "location-item";
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.setAttribute("aria-label", (opts.actionLabel ? opts.actionLabel + ": " : "Open ") + location.name + ", " + locationSubtitle(location));
    if (opts.selected) item.classList.add("is-selected");

    var pin = document.createElement("span");
    pin.className = "icon-pin";
    pin.innerHTML = '<svg class="icon"><use href="#i-pin"></use></svg>';

    var text = document.createElement("span");
    text.className = "location-text";
    var strong = document.createElement("strong");
    strong.textContent = location.name;
    var small = document.createElement("span");
    small.textContent = locationSubtitle(location);
    text.appendChild(strong);
    text.appendChild(small);

    item.appendChild(pin);
    item.appendChild(text);

    var action = document.createElement("button");
    action.type = "button";
    action.className = "location-action";
    action.setAttribute("aria-label", opts.actionLabel || "Save location");
    action.innerHTML = '<svg class="icon"><use href="#i-' + (opts.actionIcon || "bookmark") + '"></use></svg>';
    action.addEventListener("click", function (event) {
      event.stopPropagation();
      if (typeof opts.onAction === "function") opts.onAction(location);
    });
    item.appendChild(action);

    function open() {
      if (typeof opts.onSelect === "function") opts.onSelect(location);
    }
    item.addEventListener("click", open);
    item.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });
    return item;
  }

  function renderLocationList(container, locations, options) {
    if (!container) return;
    container.replaceChildren();
    if (!locations.length) {
      var empty = document.createElement("p");
      empty.className = "muted small";
      empty.textContent = options && options.emptyText ? options.emptyText : "No locations.";
      container.appendChild(empty);
      return;
    }
    locations.forEach(function (location) {
      container.appendChild(locationItem(location, options));
    });
  }

  function chooseLocation(location) {
    closeModal("locationModal");
    showView("home");
    load(location, { showSpinner: true });
  }

  function toggleSaved(location) {
    var nowSaved = window.Aeronex.storage.toggleSaved(location);
    toast(nowSaved ? location.name + " saved." : location.name + " removed from saved locations.");
    renderExplore();
  }

  /* ---------- explore ---------- */

  function renderExplore() {
    var saved = window.Aeronex.storage.getSavedLocations();
    var recents = window.Aeronex.storage.getRecents();

    var savedList = el("savedList");
    var noSaved = el("noSaved");
    if (noSaved) noSaved.hidden = saved.length > 0;
    renderLocationList(savedList, saved, {
      actionIcon: "trash",
      actionLabel: "Remove from saved locations",
      onSelect: function (location) {
        if (state.compareMode) toggleCompareSelection(location);
        else chooseLocation(location);
      },
      onAction: function (location) {
        if (state.compareMode) toggleCompareSelection(location);
        else toggleSaved(location);
      },
      emptyText: "No saved locations yet. Search above and tap the bookmark."
    });

    var recentList = el("recentList");
    renderLocationList(recentList, recents, {
      actionIcon: "bookmark",
      actionLabel: "Save location",
      onSelect: chooseLocation,
      onAction: function (location) { toggleSaved(location); },
      emptyText: "Recently viewed places appear here."
    });

    var toggle = el("compareToggle");
    if (toggle) {
      toggle.textContent = state.compareMode ? "Done" : "Compare";
      toggle.classList.toggle("is-active", state.compareMode);
    }

    var panel = el("comparisonPanel");
    if (panel) panel.hidden = !state.compareMode;
    var hint = el("comparisonHint");
    if (hint) {
      hint.textContent = state.compareSelection.length
        ? "Selected " + state.compareSelection.length + ": " +
          state.compareSelection.map(function (item) { return item.name; }).join(", ") +
          ". Choose two to four saved locations."
        : "Select two or four saved locations to compare.";
    }
    var run = el("runComparison");
    if (run) {
      run.disabled = state.compareSelection.length < 2;
      run.textContent = "Compare selected";
    }
  }

  function toggleCompareSelection(location) {
    var exists = state.compareSelection.some(function (item) {
      return window.Aeronex.storage.samePlace(item, location);
    });
    if (exists) {
      state.compareSelection = state.compareSelection.filter(function (item) {
        return !window.Aeronex.storage.samePlace(item, location);
      });
    } else {
      state.compareSelection = state.compareSelection.concat([location]).slice(0, 4);
    }
    renderExplore();
  }

  function runComparison() {
    if (state.compareSelection.length < 2) {
      toast("Select at least two saved locations.", true);
      return;
    }
    var results = el("comparisonResults");
    if (!results) return;
    results.replaceChildren();
    var loading = document.createElement("p");
    loading.className = "muted small";
    loading.textContent = "Comparing modelled snapshots…";
    results.appendChild(loading);

    Promise.allSettled(state.compareSelection.map(function (location) {
      return window.Aeronex.api.fetchSnapshot(location).then(function (snapshot) {
        return { location: location, snapshot: snapshot };
      });
    })).then(function (outcomes) {
      results.replaceChildren();
      outcomes.forEach(function (outcome) {
        var row = document.createElement("div");
        row.className = "comparison-row";
        var name = document.createElement("strong");
        var detail = document.createElement("span");
        if (outcome.status === "fulfilled") {
          var snapshot = outcome.value.snapshot;
          var assessment = window.Aeronex.engine.primaryAssessment(snapshot, state.settings.aqiScale);
          name.textContent = snapshot.location.name;
          detail.textContent = assessment.scaleLabel + " " +
            (assessment.value === null ? "—" : assessment.value) +
            " · " + assessment.categoryLabel +
            (assessment.dominantPollutant ? " · " + window.Aeronex.engine.POLLUTANT_BY_KEY[assessment.dominantPollutant].label : "");
        } else {
          name.textContent = outcome.reason && outcome.reason.location ? outcome.reason.location.name : "Location";
          detail.textContent = "Unavailable — " + (outcome.reason && outcome.reason.message ? outcome.reason.message : "provider error");
        }
        row.appendChild(name);
        row.appendChild(detail);
        results.appendChild(row);
      });
      toast("Comparison uses modelled values for each location.");
    });
  }

  function searchExplore(query) {
    var section = el("resultsSection");
    var noResults = el("noResults");
    var list = el("resultsList");
    var trimmed = String(query || "").trim();
    var clear = el("clearSearch");
    if (clear) clear.hidden = trimmed.length === 0;

    if (trimmed.length < 2) {
      if (section) section.hidden = true;
      if (list) list.replaceChildren();
      return;
    }
    if (section) section.hidden = false;
    if (noResults) {
      noResults.hidden = true;
      noResults.textContent = "No matching places. Try a different spelling or add the country.";
    }
    if (list) {
      list.replaceChildren();
      var loading = document.createElement("p");
      loading.className = "muted small";
      loading.textContent = "Searching…";
      list.appendChild(loading);
    }

    window.Aeronex.api.searchLocations(trimmed).then(function (locations) {
      if (state.searchQuery !== trimmed) return;
      if (list) list.replaceChildren();
      if (!locations.length) {
        if (noResults) noResults.hidden = false;
        return;
      }
      renderLocationList(list, locations, {
        actionIcon: window.Aeronex.storage.isSaved(locations[0]) ? "bookmark" : "bookmark",
        actionLabel: "Save location",
        onSelect: chooseLocation,
        onAction: function (location) { toggleSaved(location); }
      });
    }).catch(function (error) {
      if (list) list.replaceChildren();
      if (noResults) {
        noResults.hidden = false;
        noResults.textContent = error.message || "Search failed. Check your connection.";
      }
    });
  }

  /* ---------- geolocation ---------- */

  function useMyLocation() {
    if (!navigator.geolocation) {
      toast("This browser does not provide geolocation. Search for a city instead.", true);
      return;
    }
    toast("Requesting your location…");
    navigator.geolocation.getCurrentPosition(function (position) {
      var timezone = "UTC";
      try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      } catch (error) {
        timezone = "UTC";
      }
      var location = {
        name: "My location",
        admin1: null,
        country: null,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        timezone: timezone,
        isGpsDerived: true
      };
      chooseLocation(location);
      toast("Using device coordinates. AERONEX does not reverse-geocode them to a street address.");
    }, function (error) {
      var message = error.code === 1
        ? "Location permission was denied. Search for a city instead."
        : error.code === 3
          ? "Location request timed out. Search for a city instead."
          : "Could not determine your location. Search for a city instead.";
      toast(message, true);
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
  }

  /* ---------- theme ---------- */

  function applyTheme(theme) {
    var value = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", value);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", value === "light" ? "#f7fbff" : "#050A12");
    var use = el("themeToggleIcon");
    if (use) use.setAttribute("href", value === "light" ? "#i-moon" : "#i-sun");
    var toggle = el("themeToggle");
    if (toggle) {
      toggle.setAttribute("aria-label", value === "light" ? "Switch to dark theme" : "Switch to light theme");
    }
    document.querySelectorAll('input[name="theme"]').forEach(function (input) {
      input.checked = input.value === value;
    });
    if (window.Aeronex.charts && typeof window.Aeronex.charts.refreshTheme === "function") {
      window.Aeronex.charts.refreshTheme();
    }
  }

  function setTheme(value, announce) {
    var next = value === "light" ? "light" : "dark";
    state.settings = window.Aeronex.storage.saveSettings({ theme: next });
    applyTheme(next);
    if (announce) toast(next === "light" ? "Light theme enabled." : "Dark theme enabled.");
  }

  /* ---------- settings ---------- */

  function applySettingsToUi() {
    var settings = state.settings;
    applyTheme(settings.theme);
    document.querySelectorAll('input[name="aqiScale"]').forEach(function (input) {
      input.checked = input.value === settings.aqiScale;
    });
    var tts = el("ttsToggle");
    if (tts) tts.checked = !!settings.ttsEnabled;
    var rate = el("speechRate");
    if (rate) rate.value = String(settings.speechRate);
    var output = el("rateOutput");
    if (output) output.textContent = Number(settings.speechRate).toFixed(2);
    var interval = el("refreshInterval");
    if (interval) interval.value = String(settings.refreshIntervalHours);
    var region = el("gridRegion");
    if (region) region.value = settings.gridRegion;
  }

  function wireSettings() {
    document.querySelectorAll('input[name="theme"]').forEach(function (input) {
      input.addEventListener("change", function () {
        if (input.checked) setTheme(input.value, true);
      });
    });

    document.querySelectorAll('input[name="aqiScale"]').forEach(function (input) {
      input.addEventListener("change", function () {
        if (!input.checked) return;
        state.settings = window.Aeronex.storage.saveSettings({ aqiScale: input.value });
        if (state.snapshot) {
          state.assessment = window.Aeronex.engine.primaryAssessment(state.snapshot, state.settings.aqiScale);
          renderAll();
        }
        toast(input.value === "eu" ? "Showing the European AQI scale." : "Showing the US EPA AQI scale.");
      });
    });

    var tts = el("ttsToggle");
    if (tts) {
      tts.addEventListener("change", function () {
        state.settings = window.Aeronex.storage.saveSettings({ ttsEnabled: tts.checked });
        toast(tts.checked ? "Assistant answers will be read aloud." : "Voice output disabled.");
      });
    }

    var rate = el("speechRate");
    if (rate) {
      rate.addEventListener("input", function () {
        var output = el("rateOutput");
        if (output) output.textContent = Number(rate.value).toFixed(2);
        state.settings = window.Aeronex.storage.saveSettings({ speechRate: Number(rate.value) });
      });
    }

    var interval = el("refreshInterval");
    if (interval) {
      interval.addEventListener("change", function () {
        state.settings = window.Aeronex.storage.saveSettings({ refreshIntervalHours: Number(interval.value) });
        toast("Refresh preference saved. Browsers do not run reliable background jobs.");
      });
    }

    var region = el("gridRegion");
    if (region) {
      region.addEventListener("change", function () {
        state.settings = window.Aeronex.storage.saveSettings({ gridRegion: region.value });
        toast("Electricity grid for EV estimates updated.");
      });
    }

    var test = el("testVoice");
    if (test) {
      test.addEventListener("click", function () {
        window.Aeronex.assistant.speak("AERONEX voice test. Air quality guidance is informational, not medical advice.");
      });
    }

    var del = el("deleteAllData");
    if (del) {
      del.addEventListener("click", function () {
        var ok = window.confirm("Delete all AERONEX data stored in this browser: settings, profiles, saved locations, history and chat? This cannot be undone.");
        if (!ok) return;
        window.Aeronex.storage.clearAll();
        window.location.reload();
      });
    }
  }

  /* ---------- family profiles ---------- */

  function profileTraits(profile) {
    var bits = [];
    if (profile.hasChildren) bits.push("children");
    if (profile.hasOlderAdults) bits.push("older adults");
    if (profile.sensitivities && profile.sensitivities.length) bits.push(profile.sensitivities.length + " sensitivity flag(s)");
    if (profile.outdoorWork) bits.push("outdoor work");
    if (profile.exerciseRoutine) bits.push(profile.exerciseRoutine.toLowerCase().replace(/_/g, " "));
    return bits.length ? bits.join(" · ") : "No self-reported sensitivities";
  }

  function renderProfiles() {
    var list = el("profileList");
    var empty = el("noProfiles");
    if (!list) return;
    var profiles = window.Aeronex.storage.getProfiles();
    if (empty) empty.hidden = profiles.length > 0;
    list.replaceChildren();
    profiles.forEach(function (profile) {
      var card = document.createElement("article");
      card.className = "profile-card";

      var top = document.createElement("div");
      top.className = "profile-top";
      var name = document.createElement("strong");
      name.textContent = profile.name;
      top.appendChild(name);
      if (profile.isPrimary) {
        var badge = document.createElement("span");
        badge.className = "profile-badge";
        badge.textContent = "PRIMARY";
        top.appendChild(badge);
      }

      var summary = document.createElement("p");
      summary.textContent = "Household of " + profile.householdSize + " · " + profileTraits(profile);

      var actions = document.createElement("div");
      actions.className = "profile-actions";
      var edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.addEventListener("click", function () { openProfileEditor(profile); });
      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "danger";
      remove.textContent = "Delete";
      remove.addEventListener("click", function () {
        if (!window.confirm("Delete the profile \"" + profile.name + "\"? This only affects this browser.")) return;
        window.Aeronex.storage.deleteProfile(profile.id);
        renderProfiles();
        recomputeDerived();
        toast("Profile deleted.");
      });
      actions.appendChild(edit);
      actions.appendChild(remove);

      card.appendChild(top);
      card.appendChild(summary);
      card.appendChild(actions);
      list.appendChild(card);
    });
  }

  function openProfileEditor(existing) {
    var form = el("profileForm");
    if (!form) return;
    form.reset();
    el("profileId").value = existing ? existing.id : "0";
    el("profileName").value = existing ? existing.name : "";
    el("profileHousehold").value = existing ? existing.householdSize : 1;
    el("profileChildren").checked = existing ? !!existing.hasChildren : false;
    el("profileOlder").checked = existing ? !!existing.hasOlderAdults : false;
    el("profileOutdoorWork").checked = existing ? !!existing.outdoorWork : false;
    el("profilePrimary").checked = existing ? !!existing.isPrimary : window.Aeronex.storage.getProfiles().length === 0;
    el("profileExercise").value = existing ? existing.exerciseRoutine : "OCCASIONAL";
    el("profileCommute").value = existing ? existing.commutePattern : "MIXED";

    var selected = existing && existing.sensitivities ? existing.sensitivities : [];
    form.querySelectorAll('.check-group input[type="checkbox"]').forEach(function (input) {
      input.checked = selected.indexOf(input.value) >= 0;
    });

    el("profileModalTitle").textContent = existing ? "Edit profile" : "Add profile";
    openModal("profileModal");
  }

  function wireProfiles() {
    var add = el("addProfile");
    if (add) add.addEventListener("click", function () { openProfileEditor(null); });

    var form = el("profileForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var name = el("profileName").value.trim();
        if (!name) {
          el("profileName").focus();
          toast("Give the profile a name.", true);
          return;
        }
        var sensitivities = [];
        form.querySelectorAll('.check-group input[type="checkbox"]:checked').forEach(function (input) {
          sensitivities.push(input.value);
        });
        var id = Number(el("profileId").value) || 0;
        var profile = {
          id: id,
          name: name,
          householdSize: Math.min(30, Math.max(1, Number(el("profileHousehold").value) || 1)),
          hasChildren: el("profileChildren").checked,
          hasOlderAdults: el("profileOlder").checked,
          sensitivities: sensitivities,
          outdoorWork: el("profileOutdoorWork").checked,
          exerciseRoutine: el("profileExercise").value,
          commutePattern: el("profileCommute").value,
          isPrimary: el("profilePrimary").checked || window.Aeronex.storage.getProfiles().length === 0
        };
        window.Aeronex.storage.upsertProfile(profile);
        closeModal("profileModal");
        renderProfiles();
        recomputeDerived();
        toast("Profile saved on this device.");
      });
    }
  }

  function recomputeDerived() {
    if (!state.snapshot) return;
    var profile = window.Aeronex.storage.primaryProfile();
    state.recommendation = window.Aeronex.engine.plan(state.snapshot, profile, Date.now(), 24);
    state.indoor = window.Aeronex.engine.indoorGuidance(
      state.snapshot, profile, state.settings.roomAreaM2, Date.now()
    );
    renderAll();
  }

  /* ---------- indoor ---------- */

  function renderIndoor() {
    if (!state.snapshot) {
      var ref = el("indoorReference");
      if (ref) ref.textContent = "Load a location on Home first. These are general recommendations only.";
      var list = el("indoorList");
      if (list) list.replaceChildren();
      return;
    }
    var profile = window.Aeronex.storage.primaryProfile();
    var guidance = window.Aeronex.engine.indoorGuidance(
      state.snapshot, profile, state.settings.roomAreaM2, Date.now()
    );
    var ref = el("indoorReference");
    if (ref) ref.textContent = guidance.outdoorReference;

    var list = el("indoorList");
    if (list) {
      list.replaceChildren();
      guidance.items.forEach(function (item) {
        var card = document.createElement("article");
        card.className = "guidance-item";
        var category = document.createElement("p");
        category.className = "eyebrow";
        category.textContent = item.category;
        var title = document.createElement("strong");
        title.textContent = item.title;
        var body = document.createElement("p");
        body.textContent = item.body;
        var meta = document.createElement("small");
        meta.textContent = item.confidence + " · " + item.rationale;
        card.appendChild(category);
        card.appendChild(title);
        card.appendChild(body);
        card.appendChild(meta);
        list.appendChild(card);
      });
    }

    if (guidance.purifierSizing) {
      var card = el("cadrCard");
      if (card) card.hidden = false;
      var value = el("cadrValue");
      if (value) value.textContent = guidance.purifierSizing.recommendedCadrM3h + " m³/h";
      var note = el("cadrNote");
      if (note) note.textContent = guidance.purifierSizing.note;
    }

    var area = el("cadrArea");
    if (area && !area.value && state.settings.roomAreaM2 > 0) {
      area.value = String(state.settings.roomAreaM2);
    }
  }

  function wireIndoor() {
    var open = el("openIndoor");
    if (open) {
      open.addEventListener("click", function () {
        renderIndoor();
        openModal("indoorModal");
      });
    }
    var form = el("cadrForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var area = Number(el("cadrArea").value);
        if (!isFinite(area) || area < 1 || area > 1000) {
          toast("Enter a room area between 1 and 1,000 m².", true);
          return;
        }
        state.settings = window.Aeronex.storage.saveSettings({ roomAreaM2: area });
        renderIndoor();
        recomputeDerived();
        toast("CADR calculated for " + Math.round(area) + " m².");
      });
    }
    var save = el("saveIndoor");
    if (save) {
      save.addEventListener("click", function () {
        if (!state.snapshot) {
          toast("Load a location first.", true);
          return;
        }
        var profile = window.Aeronex.storage.primaryProfile();
        var guidance = window.Aeronex.engine.indoorGuidance(
          state.snapshot, profile, state.settings.roomAreaM2, Date.now()
        );
        window.Aeronex.storage.addSavedItem(
          "INDOOR",
          "Indoor guidance · " + state.snapshot.location.name,
          guidance.items.slice(0, 4).map(function (item) {
            return item.title + ". " + item.body;
          }).join("\n\n") + "\n\n" + guidance.disclaimer,
          state.snapshot.location.name
        );
        toast("Guidance saved to Insights.");
        window.Aeronex.insights.render();
      });
    }
  }

  /* ---------- location modal ---------- */

  function wireLocationModal() {
    var top = el("topLocation");
    if (top) top.addEventListener("click", function () {
      el("modalSearchInput").value = "";
      el("modalResults").replaceChildren();
      openModal("locationModal");
    });

    var form = el("modalSearchForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        runModalSearch();
      });
    }

    var input = el("modalSearchInput");
    if (input) {
      input.addEventListener("input", function () {
        window.clearTimeout(state.modalSearchTimer);
        var query = input.value;
        state.modalSearchTimer = window.setTimeout(function () {
          runModalSearch(query);
        }, 350);
      });
    }

    var use = el("modalUseLocation");
    if (use) use.addEventListener("click", function () {
      closeModal("locationModal");
      useMyLocation();
    });
  }

  function runModalSearch(queryArg) {
    var input = el("modalSearchInput");
    var query = String(queryArg !== undefined ? queryArg : (input ? input.value : "")).trim();
    var results = el("modalResults");
    if (!results) return;
    if (query.length < 2) {
      results.replaceChildren();
      return;
    }
    results.replaceChildren();
    var loading = document.createElement("p");
    loading.className = "muted small";
    loading.textContent = "Searching…";
    results.appendChild(loading);

    window.Aeronex.api.searchLocations(query).then(function (locations) {
      if (input && input.value.trim() !== query) return;
      results.replaceChildren();
      if (!locations.length) {
        var empty = document.createElement("p");
        empty.className = "muted small";
        empty.textContent = "No matching places. Try a different spelling or add the country.";
        results.appendChild(empty);
        return;
      }
      locations.forEach(function (location) {
        results.appendChild(locationItem(location, {
          actionIcon: "bookmark",
          actionLabel: "Save location",
          onSelect: chooseLocation,
          onAction: function (item) { toggleSaved(item); }
        }));
      });
    }).catch(function (error) {
      results.replaceChildren();
      var failed = document.createElement("p");
      failed.className = "banner banner-error";
      failed.textContent = error.message || "Search failed. Check your connection.";
      results.appendChild(failed);
    });
  }

  /* ---------- wiring ---------- */

  function wireShell() {
    document.querySelectorAll(".nav-item").forEach(function (item) {
      item.addEventListener("click", function () {
        showView(item.dataset.view);
      });
    });

    document.querySelectorAll("[data-goto]").forEach(function (button) {
      button.addEventListener("click", function () {
        showView(button.dataset.goto);
      });
    });

    var refreshButton = el("refreshButton");
    if (refreshButton) refreshButton.addEventListener("click", refresh);

    var retryButton = el("retryButton");
    if (retryButton) {
      retryButton.addEventListener("click", function () {
        if (state.location) load(state.location, { showSpinner: true });
        else refresh();
      });
    }

    var themeToggle = el("themeToggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", function () {
        setTheme(state.settings.theme === "light" ? "dark" : "light", true);
      });
    }

    var settings = el("topSettings");
    if (settings) settings.addEventListener("click", function () {
      applySettingsToUi();
      openModal("settingsModal");
    });

    var family = el("topFamily");
    if (family) family.addEventListener("click", function () {
      renderProfiles();
      openModal("familyModal");
    });

    var searchForm = el("searchForm");
    if (searchForm) {
      searchForm.addEventListener("submit", function (event) {
        event.preventDefault();
        state.searchQuery = el("searchInput").value.trim();
        searchExplore(state.searchQuery);
      });
    }

    var searchInput = el("searchInput");
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.searchQuery = searchInput.value.trim();
        window.clearTimeout(state.searchTimer);
        var query = state.searchQuery;
        state.searchTimer = window.setTimeout(function () {
          searchExplore(query);
        }, 350);
      });
    }

    var clearSearch = el("clearSearch");
    if (clearSearch) {
      clearSearch.addEventListener("click", function () {
        el("searchInput").value = "";
        state.searchQuery = "";
        searchExplore("");
      });
    }

    var use = el("useMyLocation");
    if (use) use.addEventListener("click", useMyLocation);

    var compareToggle = el("compareToggle");
    if (compareToggle) {
      compareToggle.addEventListener("click", function () {
        state.compareMode = !state.compareMode;
        if (!state.compareMode) {
          state.compareSelection = [];
          var results = el("comparisonResults");
          if (results) results.replaceChildren();
        }
        renderExplore();
      });
    }

    var closeComparison = el("closeComparison");
    if (closeComparison) {
      closeComparison.addEventListener("click", function () {
        state.compareMode = false;
        state.compareSelection = [];
        var results = el("comparisonResults");
        if (results) results.replaceChildren();
        renderExplore();
      });
    }

    var run = el("runComparison");
    if (run) run.addEventListener("click", runComparison);

    window.addEventListener("hashchange", function () {
      showView(window.location.hash.replace("#", "") || "home");
    });

    window.addEventListener("offline", function () {
      if (state.snapshot) {
        state.warning = "You are offline. Showing the last saved snapshot.";
        renderAll();
      }
    });

    window.addEventListener("online", function () {
      if (state.location) refresh();
    });
  }

  function init() {
    state.settings = window.Aeronex.storage.getSettings();
    applySettingsToUi();

    wireShell();
    wireModals();
    wireSettings();
    wireProfiles();
    wireIndoor();
    wireLocationModal();
    window.Aeronex.assistant.init();
    window.Aeronex.planner.init();
    window.Aeronex.insights.init();

    var initial = window.Aeronex.storage.getLastLocation();
    if (!initial) {
      var cached = window.Aeronex.storage.getCachedSnapshot(null);
      if (cached) initial = cached.location;
    }
    if (!initial) initial = DEFAULT_LOCATION;

    showView(window.location.hash.replace("#", "") || "home");
    load(initial, { showSpinner: true });

    if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () {
          /* A service worker is an enhancement; the app works without it. */
        });
      });
    }
  }

  window.Aeronex = window.Aeronex || {};
  window.Aeronex.app = {
    state: state,
    init: init,
    toast: toast,
    showView: showView,
    load: load,
    refresh: refresh,
    refreshInsights: function () {
      window.Aeronex.insights.render();
    },
    openModal: openModal,
    closeModal: closeModal
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
