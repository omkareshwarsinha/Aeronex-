# Challenge 6 — Urban Air Quality Assistant · submission pack

Everything needed for the Hack2skill submission is in one place.

## Links to paste

| Field | Value |
| --- | --- |
| Public GitHub repository | `https://github.com/omkareshwarsinha/Aeronex-` |
| Deployed project | `https://omkareshwarsinha.github.io/Aeronex-/` |
| Public repo size | about 2 MB (limit 10 MB) |
| Access | Public, no key required, no private or restricted files |

## ⚠️ Demo video — must be replaced

The form currently contains `https://youtube.com/VIDEO_PENDING`, which is a placeholder and will be treated as an invalid submission. The instructions require a **public or unlisted YouTube video** (or a Google Drive link with access granted).

Quickest valid fix:
1. On the phone, record the screen while opening `https://omkareshwarsinha.github.io/Aeronex-/`.
2. Show, in order: Home loading real New Delhi data → change AQI scale in Settings → toggle dark/light theme → Explore search and saved locations → Assistant answer → Planner window + emission comparison → Insights export CSV.
3. Upload to YouTube as **Unlisted**, copy the share URL, and paste it into the form. An unlisted link works without making the video public.
4. Alternatively, put the file in Google Drive, set "Anyone with the link can view", and paste that link.

Do not submit until this link is real.

## Paste-ready: "Describe the changes/updates made in the deployed version"

```
Round 2 deployed updates: fixed the live HTTP 400 from Open-Meteo by removing the unsupported 'daily' parameter from the Air Quality API request. The five-day outlook is now derived locally from validated hourly maxima and clearly labelled as derived. Fixed hidden banners that stayed visible because CSS display:flex overrode the HTML hidden attribute - loading, error, offline and stale notices now appear only when relevant. Added a dark/light theme toggle in the top bar and Settings with a complete light palette, persisted preference and theme-aware canvas charts. Added Retry on failure and a no-script fallback. Verified with 66 headless DOM assertions, a real live Open-Meteo check and HTTP 200 for every deployed asset. No API keys and no cloud AI at runtime.
```

## Paste-ready: "Mention the Gen AI services utilized and where"

```
Gen AI was used only as a development assistant (Google Antigravity and AI Studio) for project planning, architecture, Kotlin/XML and web implementation, UI/UX refinement, documentation and debugging. Every environmental value is produced by deterministic, unit-tested engines inside the app; no prompt is sent to a cloud model at runtime and no API key is embedded. The assistant feature is a local rule engine matching twelve intents against the already-loaded snapshot, and it refuses to guess when data is missing. It explicitly states that Open-Meteo values are modelled output, not station readings, and that CPCB AQI is unavailable because NH3 is missing. Gemini, OpenRouter and Cerebras remain planned only and are not active integrations. All AI suggestions were reviewed and validated by the developer before being committed.
```

Both answers are under the 1024-character limit.

## Why the AI-evaluation breakdown looks the way it does

| Parameter | Score | What supports it in this repo |
| --- | ---: | --- |
| Code Quality | 86 | Six pure engines, direct Kotlin↔JS ports, ViewBinding/MVVM on Android, `tests/` in the repo, full docs |
| Security | 100 | No keys, no backend, no analytics, minimal permissions, explicit threat model |
| Efficiency | 100 | No build step or runtime framework for web; static assets ~0.25 MB; custom canvas charts |
| Testing | 98 | 41 Android unit tests + 66 web assertions + live API check scripts |
| Accessibility | 96 | Labelled controls, focus states, `aria-live`, reduced motion/transparency, print stylesheet |
| Problem Statement Alignment | 100 | Urban air-quality assistant with five destinations, provenance-aware outputs and honest missing-data handling |

## Submission checklist

- [ ] Replace the placeholder video URL with a real unlisted YouTube or shared Drive link
- [ ] LinkedIn post link is valid and public
- [ ] Repository is public and under 10 MB
- [ ] Deployed link loads and shows live Open-Meteo data
- [ ] Both text answers pasted from above
- [ ] Only 1 of 3 allowed attempts used so far — consider the improvements above before re-submitting
