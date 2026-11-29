# API and data-source documentation

## 1. Provider inventory

| Provider | Status | Used for | Key required |
| --- | --- | --- | --- |
| Open-Meteo Air Quality | **Active** | Current/hourly pollutant concentrations, US AQI, European AQI; five-day outlook derived locally from hourly | No |
| Open-Meteo Weather | **Active** | Temperature, humidity, wind, precipitation, weather code | No |
| Open-Meteo Geocoding | **Active** | City search → coordinates and time zone | No |
| OpenAQ station observations | **Disabled** | Real station measurements (future) | Yes — not embedded |

The active provider is a world-wide atmospheric model. All values obtained from it are labelled **modelled** in both clients. There is no active source of station observations, so no screen claims to show a sensor reading.

```mermaid
flowchart LR
    subgraph Client
      PM[Provider interface]
      OM[OpenMeteoAirQualityProvider]
      OA[OpenAqStationProvider\nDISABLED]
    end
    PM --> OM
    PM -.-> OA
    OA -.->|would need| Key[Server-side key proxy\nnot implemented]
```

`OPENAQA_ENABLED = false` is a build-config flag in Android. The OpenAQ DTOs and provider skeleton exist so a key-backed deployment can be added without changing UI or engine code. No key, token or credential is present anywhere in the project.

## 2. Endpoints and request parameters

### Air quality

```
GET https://air-quality-api.open-meteo.com/v1/air-quality
  latitude, longitude          WGS84 decimal degrees
  current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi,european_aqi
  hourly=<same list>
  timezone=auto
  forecast_days=5
```

**Important:** this endpoint has **no `daily` parameter**. Sending `daily=...` returns HTTP 400 with a "Cannot initialize ForecastVariableDaily" reason. The five-day outlook is therefore **derived locally** from the validated hourly series (daily maxima of modelled concentrations and AQI) and labelled accordingly in the UI. These remain modelled values, not station observations.

### Weather (best-effort; failure does not fail the snapshot)

```
GET https://api.open-meteo.com/v1/forecast
  latitude, longitude
  current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,
          weather_code,wind_speed_10m,wind_direction_10m,is_day
  timezone=auto
  forecast_days=1
```

### Geocoding

```
GET https://geocoding-api.open-meteo.com/v1/search
  name=<query>, count=8, language=en, format=json
```

Android uses Retrofit + Gson + OkHttp with a bounded timeout. The web version uses `fetch` with an `AbortController` timeout (16 s air quality, 12 s weather/geocoding) and `Promise.allSettled` so weather failure never blocks air quality.

## 3. Time handling

Open-Meteo returns **local wall-clock ISO strings** plus a IANA time zone, not epochs. Android parses `LocalDateTime` with the returned `ZoneId`. The web client implements `zonedTimeToEpoch` using `Intl.DateTimeFormat('en-US', {timeZone})` twice to resolve the offset, including daylight-saving transitions. All internal comparisons use epoch milliseconds; display uses the location's time zone.

## 4. Validation rules

`AirQualityPayloadMapper` (Android) and `api.js` (web) enforce the same rules:

- Coordinates and time zone must be usable; otherwise the payload is rejected.
- Negative, NaN, infinite or absurd concentration values become `null` — never zero.
- AQI values outside 0–500 become `null`.
- Hourly arrays are truncated to the time axis; they are never padded with zeros.
- An empty payload is an **error**, not an empty success. The message says the model returned no values for that location, which can happen over open ocean.
- `null`, `undefined` and `""` stay missing. (`Number(null) === 0` in JavaScript is a known trap; the web sanitizers explicitly guard against it.)
- Weather values outside physical ranges (humidity 0–100, wind 0–500 km/h) become `null`.

The resulting `ProviderAirQuality` / snapshot carries `observedAt`, `retrievedAt`, the provider label, the data type (`MODELLED_CURRENT`) and the full hourly/daily series.

## 5. Caching and failure behaviour

```mermaid
sequenceDiagram
    participant UI
    participant Repo as Repository / app.js
    participant API as Provider
    participant Cache as Room / localStorage
    UI->>Repo: load(location)
    Repo->>API: fetch
    alt success
        API-->>Repo: payload
        Repo->>Cache: store snapshot + readings
        Repo-->>UI: fresh snapshot
    else network / HTTP / timeout / empty
        API-->>Repo: error
        Repo->>Cache: last snapshot for location
        alt cached copy exists
            Cache-->>Repo: snapshot
            Repo-->>UI: snapshot, fromCache=true, staleReason set
        else no cached copy
            Repo-->>UI: error state, no values shown
        end
    end
```

- The service worker caches **only the app shell**, never API responses. A cached air-quality value is always user-visible as cached and stale.
- Android WorkManager refreshes on a connectivity-aware periodic schedule (default 3 h, configurable). Web has no reliable background execution; it refreshes on open, on `online` events and on the refresh button.
- Stored readings are pruned after 90 days (Android Room and web history).

## 6. Attribution

Open-Meteo data is used under its open API terms. The UI footer/settings and this documentation attribute air quality, weather and geocoding to Open-Meteo, and AERONEX is described as an independent product by OmniIntell Labs, not endorsed by Open-Meteo. Emission factors are attributed to DEFRA/BEIS 2023 and regional grid averages; AQI breakpoint tables to US EPA and CPCB reference tables.

## 7. Provider seam contract

A provider implementation must return the same domain shape:

```
ProviderAirQuality(
  observedAtEpochMillis: Long?,
  timezone: String,
  values: Map<Pollutant, Double?>,
  usAqi: Int?, europeanAqi: Int?,
  hourly: List<HourlyPoint>,
  daily: List<DailyPoint>,
  attribution: String
)
```

Values may be null; missing is always represented as null. A station provider would additionally set `dataType = STATION_OBSERVATION` and preserve station identity and observation time. No such provider is active.
