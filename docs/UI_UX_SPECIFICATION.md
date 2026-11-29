# UI/UX specification

## 1. Navigation contract

Exactly five primary destinations appear in the bottom bar on both platforms:

| # | Destination | Purpose |
| --- | --- | --- |
| 1 | Home | Current modelled AQI, pollutants, hourly chart, five-day outlook, weather, best window, indoor preview |
| 2 | Explore | Search, saved places, recent places, two-to-four place comparison |
| 3 | Assistant | Local deterministic explanations grounded in the loaded snapshot |
| 4 | Planner | Today/tomorrow outdoor windows and travel emission comparison |
| 5 | Insights | Stored history, trend chips, observations, saved items, CSV export |

Family profiles and Settings are accessed from the top bar (Android: menu icons in the app bar; web: icon buttons). Indoor environment is reached from the Home indoor card. Nothing is added to the bottom bar, so no destination is crowded out.

On web, the hash (`#home`, `#explore`, `#assistant`, `#planner`, `#insights`) is the route, so links and back/forward work without a router library. On Android, Jetpack Navigation uses `nav_graph.xml` with a single `MainActivity` hosting fragments.

```mermaid
flowchart TD
    Start[App launch] --> Home
    Home -->|top bar| Location[Location picker]
    Home -->|indoor card| Indoor[Indoor environment]
    Home -->|refresh icon| Refresh[Reload snapshot]
    Home -->|bottom nav| Explore
    Home -->|bottom nav| Assistant
    Home -->|bottom nav| Planner
    Home -->|bottom nav| Insights
    Explore -->|search / GPS / saved| Location
    Settings --> AQI[AQI scale, TTS, refresh, grid, privacy]
    Profiles --> P[Add / edit local profile]
```

## 2. Design system

Dark, low-glare palette: background `#050a12`, panel `#0c1626`, text `#eaf4ff`, muted `#a8bcd1`, cyan `#22d3ee`, mint `#34d399`, amber `#fbbf24`, red `#f87171`. Layout is mobile-first with tablet/desktop breakpoints at 860 px and 1180 px.

**Liquid glass** is implemented as layered translucent gradients, hairline strokes and a specular highlight — not as a backdrop blur filter on Android. `GlassPanelView` draws these layers on a custom `View`; the web uses `backdrop-filter` where the browser supports it and a solid fallback under `prefers-reduced-transparency: reduce`.

**Claymorphism** appears in soft elevated cards: large corner radii (18–28 dp/px), offset soft shadows, light top-edge highlights, and low-contrast fills that make surfaces look pressed rather than flat.

**Aurora background**: `AuroraBackgroundView` on Android and layered CSS radial gradients on web. It is decorative, low-opacity, and never used to encode data.

**Typeface**: Space Grotesk variable font on Android (`res/font/space_grotesk_variable.ttf` + `space_grotesk.xml`); the web uses a system font stack so there is no external font dependency and the site works offline.

**Icons**: 30 vector drawables on Android; an inline SVG symbol sprite on web. No icon font or remote icon CDN.

## 3. Home view

- Location header shows place name and admin/country or coordinates. GPS-derived places are called "My location"; no reverse geocoding.
- Gauge shows the provider index with the scale label above and the category below. A `MODELLED` badge is always visible; it becomes `STATION` only if a station provider is ever active.
- Freshness line shows relative age and stale/cached state. If the payload is stale, an amber banner explains the risk.
- Pollutant cards show each modelled concentration, its unit, and an AERONEX breakpoint sub-index explicitly described as an estimate. Missing pollutants say "Not returned by the provider for this hour".
- The hourly chart uses modelled AQI where available, otherwise modelled PM2.5. It breaks the line at missing values and shows a pointer readout on web.
- Five-day outlook cards show `us_aqi_max`/`european_aqi_max` and PM2.5 max, with "Unavailable" for null values.
- Weather is optional: if the weather call fails, the card is hidden.
- Footer repeats the source and the "not a monitoring-station measurement" warning.

## 4. Explore view

Search is debounced (350 ms web). Results and saved/recent places use the same list item component. GPS is optional; if permission is denied, the UI says "Search for a city instead" and search remains fully functional. Compare mode selects two to four saved places and fetches a fresh modelled snapshot for each; failed locations show their error rather than a fake zero.

## 5. Assistant view

Chat bubbles with role avatars, suggestion chips, a "read aloud" action per answer, and a context banner showing which snapshot the answers are grounded in. When no snapshot exists, a warning banner replaces the context chip and the assistant refuses to guess. A note states that the engine is local and not medical advice.

## 6. Planner view

Today/Tomorrow segmented control; each window card shows a time headline, band label, modelled AQI/PM2.5 range, relative score, cautions and a "Save window" action. Method note explains that windows are relative rankings. The emission form takes one-way distance and shows a sorted list from lowest to highest estimate, assumptions, a "Save comparison" action, and a disclaimer that results are averages, not measurements.

## 7. Insights view

Range chips (24 h / 3 d / 7 d / 30 d), pollutant chips, a stored-value trend chart, plain-language trend statements, observations, coverage note, saved items, CSV export and delete-history. Empty states say "Open Home while online to start building history" rather than showing a fake flat line.

## 7b. Dark / light theme

The web client supports a user-selectable **dark (default)** and **light** theme. A sun/moon button in the top bar toggles it; Settings → Appearance offers the same two radios. The choice is stored in `localStorage` (`aeronex.v1.settings.theme`). `theme.css` overrides the dark glass tokens with daylight surfaces, text colours and aurora washes, and `charts.js` reads the active theme to redraw gauge tracks, ticks, grid lines and labels with readable contrast.

Elements with the HTML `hidden` attribute are forced to `display:none !important`. Without this rule, author styles such as `.banner { display:flex }` outrank the browser's built-in `[hidden]` rule and hidden banners remain visible (they looked like permanent errors before this fix).

## 8. Accessibility and resilience

- Semantic labels on icon-only buttons, `aria-live` on chat and toast, focusable list items, visible focus rings.
- Reduced-motion preference disables gauge animation and blur; reduced-transparency preference swaps glass for solid panels.
- Landscape phones shrink the bottom nav; very narrow phones switch pollutant cards to one column.
- Print stylesheet hides navigation and produces a readable report view.
- No colour is the sole carrier of meaning: categories additionally have text labels, and bands have names.
- Every network failure has a text explanation and a non-destructive retry path.

## 9. What is deliberately absent

No login, no onboarding wall that blocks data, no rating prompt, no ad SDK, no push-notification permission request, no "AI" claim beyond the local rule engine, and no fake sensors. Missing data always looks missing.
