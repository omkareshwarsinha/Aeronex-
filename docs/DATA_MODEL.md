# Data model and storage

## 1. Core domain models

`com.omniintellaeronex.r.domain.model` (Android) and `engine.js` constants (web) share these concepts:

| Model | Key fields | Notes |
| --- | --- | --- |
| `GeoLocation` | name, admin1, country, countryCode, latitude, longitude, timezone, isGpsDerived | WGS84 decimal degrees; GPS-derived places are labelled "My location" and are not reverse-geocoded |
| `Pollutant` | PM2_5, PM10, O3, NO2, SO2, CO | apiKey, label, unit, description |
| `DataType` | MODELLED_CURRENT, MODELLED_FORECAST, STATION_OBSERVATION | Only modelled types are currently produced |
| `HourlyPoint` | epoch, timeIso, values, usAqi, europeanAqi, temperatureC, precipitationProbability, windSpeedKmh | Missing fields are null |
| `DailyPoint` | epoch, dateIso, pm25Max, pm10Max, usAqiMax, europeanAqiMax | Five-day outlook |
| `AirQualitySnapshot` | location, observedAt, retrievedAt, values, usAqi, europeanAqi, hourly, daily, weather, fromCache, staleReason | Central read model |
| `Profile` | name, householdSize, hasChildren, hasOlderAdults, sensitivities, outdoorWork, exerciseRoutine, commutePattern, isPrimary | Self-reported, local only |
| `Freshness` | state, ageMinutes, headline, detail, isCached, isStaleOrWorse | Produced by DataFreshnessEngine |
| `AqiAssessment` | scale, value, categoryLabel, severity, dominantPollutant, subIndices, missingInputs, averagingWindowHours, isProviderSupplied | Distinguishes provider value from estimate |
| `ActivityWindow` | startEpoch, endEpoch, score, band, headline, detail, cautions, avgUsAqi, peakPm25 | Planner output |

## 2. Room schema (Android)

Database `AeronexDatabase`, exported schema not bundled; KSP generates the compiler implementation.

```mermaid
erDiagram
    locations ||--o{ readings : "per place"
    locations ||--o| snapshot_cache : "latest"
    profiles ||--o| saved_items : optional
    locations {
        long id PK
        string name
        string admin1
        string country
        double latitude
        double longitude
        string timezone
        long updatedAt
    }
    readings {
        long id PK
        double latitude
        double longitude
        long epochMillis
        string pollutant
        double value
        string unit
    }
    snapshot_cache {
        string locationKey PK
        string json
        long savedAt
    }
    profiles {
        long id PK
        string name
        int householdSize
        boolean hasChildren
        boolean hasOlderAdults
        string sensitivities
        boolean outdoorWork
        string exerciseRoutine
        string commutePattern
        boolean isPrimary
    }
    assistant_messages {
        long id PK
        string role
        string text
        string providerId
        long createdAt
    }
    saved_items {
        string id PK
        string kind
        string title
        string body
        string locationName
        long createdAt
    }
```

`snapshot_cache` stores a Gson-serialised `AirQualitySnapshot` keyed by rounded coordinates, so a cold start can show the last known values with a cached/stale label. `readings` stores one row per pollutant per hour and is pruned after 90 days. `allowBackup=false` and `dataExtractionRules` disable cloud/device-to-device backup of this data.

## 3. DataStore keys (Android)

`SettingsRepository` uses `DataStore<Preferences>`:

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| `aqi_scale` | string | us | us / eu / cpcb (cpcb selectable only when valid inputs exist; disabled in UI) |
| `tts_enabled` | boolean | false | Read assistant answers aloud |
| `speech_rate` | float | 0.95 | TTS rate |
| `refresh_interval_hours` | int | 3 | WorkManager periodic interval |
| `grid_region` | string | INDIA | EV grid intensity |
| `room_area_m2` | float | 0 | Indoor purifier sizing input |
| `onboarding_complete` | boolean | false | First-run flag |
| `last_location_*` | mixed | — | Last selected place, stored as individual fields |

## 4. localStorage keys (web)

Namespace `aeronex.v1.`:

| Suffix | Content |
| --- | --- |
| `settings` | Same preferences as DataStore |
| `profiles` | Array of local profiles |
| `savedLocations` | Bookmarked places |
| `recentLocations` | Last eight viewed places |
| `savedItems` | Saved windows, indoor guidance, comparisons (max 100) |
| `cache.<lat,lon>` | Last snapshot per place |
| `history.<lat,lon>` | Readings for 90 days / max 6000 rows |
| `lastLocation`, `lastSnapshot` | Cold-start fallback |
| session-only `aeronex.v1.chat` | Conversation in `sessionStorage`, not persisted across browser sessions |

`storage.js` probes availability once and degrades to an in-memory map if storage is blocked (private mode, quota). Reads are defensive: corrupt JSON falls back to defaults. There is no account and no server copy.

## 5. Retention and deletion

- Android readings: prune older than 90 days on insert.
- Web history: cutoff 90 days and a hard cap of 6000 records per place.
- "Delete all local data" (web Settings) removes all `aeronex.v1.*` keys. "Delete stored history" (Insights) clears history and saved items.
- Android clears app data through the OS app-info screen; no in-app cloud sync exists.

## 6. Units

Concentrations are µg/m³ except CO from Open-Meteo, which is also returned in µg/m³ (the CPCB engine converts to mg/m³ by ÷1000 when needed). Emissions are grams CO₂e internally and formatted as kilograms above 1000 g. Distances are kilometres. Epoch values are milliseconds.
