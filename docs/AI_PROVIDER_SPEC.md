# AI provider specification

## 1. Contract

```kotlin
interface AIProvider {
    val id: String
    val displayName: String
    val isRemoteModel: Boolean
    suspend fun generateResponse(prompt: String, context: AirWiseContext): AIResponse
}

data class AIResponse(
    val text: String,
    val providerId: String,
    val providerLabel: String,
    val isModelGenerated: Boolean,
    val generatedAtEpochMillis: Long,
    val citations: List<String> = emptyList()
)
```

One implementation is enabled: `LocalDeterministicProvider` (`id = "local-deterministic"`, `isRemoteModel = false`, `isModelGenerated = false`).

**No cloud language model is called. No API key for an AI service exists in the Android app or the web site.** Every answer is assembled from the snapshot already loaded on the device, using fixed rules and templates.

## 2. Context boundary

`AirWiseContextBuilder` builds a read-only context from:

- current validated snapshot (pollutant values, provider AQI, hour, time zone, freshness),
- dominant pollutant and sub-indices from `AqiEngine`,
- the next hours of the hourly forecast,
- the best outdoor window from `RecommendationEngine`,
- the first indoor guidance items,
- the optional local family profile (self-reported flags only).

It never includes device identifiers, contacts, photos, location history beyond the current place, or free-form user text beyond the question being answered. The web version keeps the same boundary in `app.js` when it constructs the assistant context.

## 3. Intent routing

`IntentMatcher` uses deterministic keyword routing — lowercased `contains` checks against ordered rules, first match wins, `UNKNOWN` otherwise. No embeddings, no probabilistic classification.

| Intent | Example triggers |
| --- | --- |
| `HELP` | help, what can you, how do i use |
| `TODAY_MEANING` | today, mean, aqi, air quality, safe, now, current |
| `ELEVATED_POLLUTANT` | which pollutant, dominant, worst pollutant, highest |
| `PM25` | pm2.5, pm25, particulate |
| `PROVENANCE` | sensor, station, monitor, model, accurate, source, is this real, openaq |
| `FORECAST_CHANGE` | why, forecast, change, later, tomorrow, rise, fall, improve |
| `EXERCISE` | exercise, run, jog, walk, cycle, outdoor, should i go |
| `INDOOR` | indoor, ventilat, window, purifier, filter, cooking, humidity inside |
| `WEATHER_EFFECT` | weather, wind, rain, humidity, temperature, heat |
| `PROFILE` | my profile, family, children, sensitive, older, household |
| `COMMUTE` | commute, travel, transport, emission, carbon, car, bus, metro |
| `UNKNOWN` | fallback to a general current-conditions answer |

The web port uses equivalent regex groups in `assistant.js`.

## 4. Answer rules

- **Grounded:** every factual number in an answer comes from the loaded snapshot or an engine result.
- **Missing-aware:** if no snapshot is loaded, the assistant explicitly refuses to guess: "I do not have a verified environmental snapshot to reason from yet." If a pollutant is null, it names it as missing and says missing is not zero.
- **Provenance-aware:** answers that mention a value also say "modelled" and, where relevant, that it is not a station reading. Questions about sensors/OpenAQ get an answer explaining that no station provider is active and that OpenAQ is disabled because it needs a key.
- **No medical advice:** exercise and exposure answers end with a general-information / not-medical-advice note and suggest seeking medical advice when symptoms occur.
- **CPCB honesty:** pollutant answers mention that NH₃ is not provided by Open-Meteo, so CPCB AQI cannot be calculated.
- **No hallucinated citations:** `citations` is empty for the local provider. Source names appear in the answer text only where they are real (Open-Meteo, WHO 2021 guideline, US EPA/CPCB breakpoint tables).

## 5. Speech output

Android uses `android.speech.tts.TextToSpeech`; the web uses `speechSynthesis`. Both are user-controlled (Settings toggle and speaking rate), both are enhancement-only, and both read exactly the answer text that is on screen. No audio is uploaded.

```mermaid
sequenceDiagram
    participant U as User
    participant F as AssistantFragment / assistant.js
    participant M as IntentMatcher
    participant P as LocalDeterministicProvider
    participant C as AirWiseContext
    participant T as TTS (optional)
    U->>F: question
    F->>M: match
    M-->>F: intent
    F->>C: read current snapshot + engine results
    C-->>P: context
    P-->>F: grounded answer, citations = []
    F-->>U: text bubble
    F->>T: speak(same text) if enabled
```

## 6. Adding a future remote provider (not enabled)

A remote provider would implement the same `AIProvider` interface, set `isRemoteModel = true` and `isModelGenerated = true`, and require explicit user consent plus a server-side key proxy. It must not receive data outside `AirWiseContext`. Nothing in this release performs such a call; adding one is an explicit future decision, not hidden behaviour.
