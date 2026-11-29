/* AERONEX — local persistence.
 *
 * Everything lives in localStorage on this device. There is no account, no
 * server-side profile and no analytics. Every read is defensive: a corrupted or
 * unavailable store (private mode, quota, disabled storage) degrades to defaults
 * instead of breaking the app.
 */
(function () {
  "use strict";

  var NS = "aeronex.v1.";
  var KEYS = {
    settings: NS + "settings",
    profiles: NS + "profiles",
    saved: NS + "savedLocations",
    recents: NS + "recentLocations",
    savedItems: NS + "savedItems",
    cachePrefix: NS + "cache.",
    historyPrefix: NS + "history.",
    lastLocation: NS + "lastLocation",
    lastSnapshot: NS + "lastSnapshot"
  };

  var memory = {};
  var available = (function () {
    try {
      var probe = NS + "probe";
      window.localStorage.setItem(probe, "1");
      window.localStorage.removeItem(probe);
      return true;
    } catch (error) {
      return false;
    }
  })();

  function readRaw(key) {
    if (!available) return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function writeRaw(key, value) {
    if (!available) {
      memory[key] = value;
      return true;
    }
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (error) {
      // Quota exceeded: drop the largest cache entry and retry once.
      try {
        window.localStorage.removeItem(KEYS.lastSnapshot);
        window.localStorage.setItem(key, value);
        return true;
      } catch (second) {
        return false;
      }
    }
  }

  function readJson(key, fallback) {
    var raw = readRaw(key);
    if (!raw) return fallback;
    try {
      var parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    return writeRaw(key, JSON.stringify(value));
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function locationKey(location) {
    if (!location) return "unknown";
    var lat = Number(location.latitude);
    var lon = Number(location.longitude);
    if (!isFinite(lat) || !isFinite(lon)) return "unknown";
    return lat.toFixed(2) + "," + lon.toFixed(2);
  }

  var DEFAULT_SETTINGS = {
    theme: "dark",
    aqiScale: "us",
    ttsEnabled: false,
    speechRate: 0.95,
    refreshIntervalHours: 3,
    gridRegion: "INDIA",
    roomAreaM2: 0,
    updatedAt: 0
  };

  function getSettings() {
    var stored = readJson(KEYS.settings, {});
    var merged = clone(DEFAULT_SETTINGS);
    if (stored && typeof stored === "object") {
      Object.keys(DEFAULT_SETTINGS).forEach(function (key) {
        if (stored[key] !== undefined && stored[key] !== null) merged[key] = stored[key];
      });
    }
    return merged;
  }

  function saveSettings(patch) {
    var next = Object.assign(getSettings(), patch || {});
    next.updatedAt = Date.now();
    writeJson(KEYS.settings, next);
    return next;
  }

  function getProfiles() {
    var list = readJson(KEYS.profiles, []);
    return Array.isArray(list) ? list : [];
  }

  function saveProfiles(list) {
    writeJson(KEYS.profiles, Array.isArray(list) ? list : []);
  }

  function upsertProfile(profile) {
    var list = getProfiles();
    var id = profile.id && Number(profile.id) > 0 ? Number(profile.id) : Date.now();
    var record = Object.assign({}, profile, {
      id: id,
      updatedAt: Date.now()
    });
    if (record.isPrimary) {
      list = list.map(function (item) {
        return Object.assign({}, item, { isPrimary: false });
      });
    }
    var index = list.findIndex(function (item) {
      return Number(item.id) === id;
    });
    if (index >= 0) list[index] = record;
    else list.push(record);
    if (!list.some(function (item) { return item.isPrimary; }) && list.length) {
      list[0].isPrimary = true;
    }
    saveProfiles(list);
    return record;
  }

  function deleteProfile(id) {
    var list = getProfiles().filter(function (item) {
      return Number(item.id) !== Number(id);
    });
    if (list.length && !list.some(function (item) { return item.isPrimary; })) {
      list[0].isPrimary = true;
    }
    saveProfiles(list);
  }

  function primaryProfile() {
    var list = getProfiles();
    return list.find(function (item) { return item.isPrimary; }) || list[0] || null;
  }

  function normalizeLocation(location) {
    if (!location) return null;
    return {
      name: String(location.name || "Unnamed place"),
      admin1: location.admin1 || null,
      country: location.country || null,
      countryCode: location.countryCode || null,
      latitude: Number(location.latitude),
      longitude: Number(location.longitude),
      timezone: location.timezone || null,
      isGpsDerived: !!location.isGpsDerived
    };
  }

  function samePlace(a, b) {
    if (!a || !b) return false;
    return Math.abs(Number(a.latitude) - Number(b.latitude)) < 0.01 &&
      Math.abs(Number(a.longitude) - Number(b.longitude)) < 0.01;
  }

  function getSavedLocations() {
    var list = readJson(KEYS.saved, []);
    return Array.isArray(list) ? list : [];
  }

  function isSaved(location) {
    return getSavedLocations().some(function (item) {
      return samePlace(item, location);
    });
  }

  function toggleSaved(location) {
    var list = getSavedLocations();
    var exists = list.some(function (item) { return samePlace(item, location); });
    if (exists) {
      list = list.filter(function (item) { return !samePlace(item, location); });
    } else {
      list.push(Object.assign(normalizeLocation(location), { savedAt: Date.now() }));
    }
    writeJson(KEYS.saved, list);
    return !exists;
  }

  function getRecents() {
    var list = readJson(KEYS.recents, []);
    return Array.isArray(list) ? list : [];
  }

  function pushRecent(location) {
    var normalized = normalizeLocation(location);
    if (!normalized) return;
    var list = getRecents().filter(function (item) { return !samePlace(item, normalized); });
    list.unshift(Object.assign(normalized, { viewedAt: Date.now() }));
    writeJson(KEYS.recents, list.slice(0, 8));
    writeJson(KEYS.lastLocation, normalized);
  }

  function getLastLocation() {
    return readJson(KEYS.lastLocation, null);
  }

  function getSavedItems() {
    var list = readJson(KEYS.savedItems, []);
    return Array.isArray(list) ? list : [];
  }

  function addSavedItem(kind, title, body, locationName) {
    var list = getSavedItems();
    var item = {
      id: Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      kind: kind,
      title: title,
      body: body,
      locationName: locationName || null,
      createdAt: Date.now()
    };
    list.unshift(item);
    writeJson(KEYS.savedItems, list.slice(0, 100));
    return item;
  }

  function deleteSavedItem(id) {
    writeJson(KEYS.savedItems, getSavedItems().filter(function (item) {
      return String(item.id) !== String(id);
    }));
  }

  function clearSavedItems() {
    writeJson(KEYS.savedItems, []);
  }

  function cacheSnapshot(snapshot) {
    if (!snapshot || !snapshot.location) return;
    var key = locationKey(snapshot.location);
    var payload = { key: key, snapshot: snapshot, savedAt: Date.now() };
    writeJson(KEYS.cachePrefix + key, payload);
    // Keep only the most recent snapshot separately for cold-start fallback.
    writeJson(KEYS.lastSnapshot, payload);
  }

  function getCachedSnapshot(location) {
    if (!location) {
      var last = readJson(KEYS.lastSnapshot, null);
      return last && last.snapshot ? last.snapshot : null;
    }
    var payload = readJson(KEYS.cachePrefix + locationKey(location), null);
    if (payload && payload.snapshot) return payload.snapshot;
    var fallback = readJson(KEYS.lastSnapshot, null);
    if (fallback && fallback.snapshot && samePlace(fallback.snapshot.location, location)) {
      return fallback.snapshot;
    }
    return null;
  }

  function appendHistory(snapshot) {
    if (!snapshot || !snapshot.location) return;
    var key = locationKey(snapshot.location);
    var storeKey = KEYS.historyPrefix + key;
    var records = readJson(storeKey, []);
    if (!Array.isArray(records)) records = [];
    var hour = Math.floor((snapshot.observedAt || snapshot.retrievedAt || Date.now()) / 3600000);
    var existing = {};
    records.forEach(function (record) {
      existing[record.h + "|" + record.p] = true;
    });
    var added = 0;
    var values = snapshot.values || {};
    Object.keys(values).forEach(function (pollutant) {
      var value = values[pollutant];
      if (value === null || value === undefined || !isFinite(value)) return;
      var signature = hour + "|" + pollutant;
      if (existing[signature]) return;
      records.push({
        h: hour,
        t: snapshot.observedAt || snapshot.retrievedAt || Date.now(),
        p: pollutant,
        v: Number(value),
        u: pollutant === "CO" ? "µg/m³" : "µg/m³"
      });
      added += 1;
    });
    if (!added) return;
    var cutoff = Date.now() - 90 * 86400000;
    records = records.filter(function (record) { return record.t >= cutoff; });
    if (records.length > 6000) records = records.slice(records.length - 6000);
    writeJson(storeKey, records);
  }

  function getHistory(location) {
    var key = locationKey(location);
    var records = readJson(KEYS.historyPrefix + key, []);
    return Array.isArray(records) ? records : [];
  }

  function clearHistory(location) {
    if (location) {
      writeRaw(KEYS.historyPrefix + locationKey(location), "[]");
    } else {
      Object.keys(KEYS).forEach(function () {});
      try {
        var keys = Object.keys(window.localStorage || {});
        keys.forEach(function (key) {
          if (key.indexOf(KEYS.historyPrefix) === 0) window.localStorage.removeItem(key);
        });
      } catch (error) {
        /* storage unavailable; nothing to clear */
      }
    }
  }

  function clearAll() {
    if (!available) {
      memory = {};
      return;
    }
    try {
      var keys = Object.keys(window.localStorage || {});
      keys.forEach(function (key) {
        if (key.indexOf(NS) === 0) window.localStorage.removeItem(key);
      });
    } catch (error) {
      memory = {};
    }
  }

  function usageBytes() {
    if (!available) return 0;
    var total = 0;
    try {
      Object.keys(window.localStorage || {}).forEach(function (key) {
        if (key.indexOf(NS) !== 0) return;
        total += (key.length + (window.localStorage.getItem(key) || "").length) * 2;
      });
    } catch (error) {
      return 0;
    }
    return total;
  }

  window.Aeronex = window.Aeronex || {};
  window.Aeronex.storage = {
    available: available,
    KEYS: KEYS,
    locationKey: locationKey,
    samePlace: samePlace,
    normalizeLocation: normalizeLocation,
    getSettings: getSettings,
    saveSettings: saveSettings,
    getProfiles: getProfiles,
    saveProfiles: saveProfiles,
    upsertProfile: upsertProfile,
    deleteProfile: deleteProfile,
    primaryProfile: primaryProfile,
    getSavedLocations: getSavedLocations,
    isSaved: isSaved,
    toggleSaved: toggleSaved,
    getRecents: getRecents,
    pushRecent: pushRecent,
    getLastLocation: getLastLocation,
    getSavedItems: getSavedItems,
    addSavedItem: addSavedItem,
    deleteSavedItem: deleteSavedItem,
    clearSavedItems: clearSavedItems,
    cacheSnapshot: cacheSnapshot,
    getCachedSnapshot: getCachedSnapshot,
    appendHistory: appendHistory,
    getHistory: getHistory,
    clearHistory: clearHistory,
    clearAll: clearAll,
    usageBytes: usageBytes
  };
})();
