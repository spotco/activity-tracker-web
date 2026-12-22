# AGENTS.md — Activity Tracker Calendar & Data Intake

This repository hosts the static visual Activity Tracker Calendar on GitHub Pages (`public/`) and stores its canonical `schemaVersion: 1` tracker data in Git (`data/`).

All legacy web forms/dashboard UIs and server backends have been removed. **All data updates happen via files in `data/`, rebuilt into `public/data/state.json`, validated, and pushed to `master`.**

## Repository Layout

- `data/meta.json` — canonical `schemaVersion: 1` metadata: `preferences`, `categories`, `fieldDefinitions`, `customFieldValues` (non-session), `games`, `dailies`, `dailyCompletions`, `plannedSessions`, and `deadlines`.
- `data/entries/YYYY-MM.json` — monthly arrays of session/journal entries (`date` must match the filename's `YYYY-MM`).
- `public/data/state.json` — generated single-file payload fetched by the browser calendar. Never hand-edit; regenerate with `npm run build`.
- `public/` — static calendar site (`index.html`, `calendar.js`, `calendar.css`, `calendar-model.js`, `calendar-art.js`, `art-catalog.js`, `core.js`, `art/`). All paths are relative (`./...`) so GitHub Pages subpath hosting works.
- `data/art/*.json` — provenance manifests for `public/art/` (see `CALENDAR_ART.md`).
- `scripts/build-state.mjs` — validates `data/` and writes `public/data/state.json` (`--check` verifies in CI).
- `scripts/import-backup.mjs` — idempotently merges a `schemaVersion: 1` backup JSON into `data/` and rebuilds `public/data/state.json`.
- `scripts/intake-foreground.mjs` — dry-run / `--apply` importer for `spotco/activity_tracker` `schema_version: 2` Windows foreground exports.
- `tests/` — zero-dependency Node test suite (`npm test`).

## Data Intake from `spotco/activity_tracker`

Source collector repo: `https://github.com/spotco/activity_tracker`

The Windows collector (`activity_tracker.pyw` + `activity_tracker_cli.py`) exports `schema_version: 2` JSON with `days[].programs[]`, optional `browser_domains[]`, and optional `hours[]`.

### Standard Intake Procedure (Windows or Linux agent with `gh`)

**Reconstruct dated screenshots on every ingest.** Before writing calendar data, reverse what was worked on each date from SpotcoMemory (`../SpotcoMemory` timeline, project records, and archives), Windows/Roblox screenshots, AGY brain captures, Xeets, taste media, and local project captures. Add the matching shots with `npm run art:add -- <key> <file> YYYY-MM-DD`. Do this on every data ingest, including SpotcoMemory `update everything`. Ask the user only when those sources have no usable capture or media link. After entries exist, import Steam screenshots and tracked-date local Genshin Impact screenshots (`E:\Genshin Impact\Genshin Impact game\ScreenShot\`), then add the reconstructed captures. Align each capture to its date. Day covers, hover previews, and calendar icons use those dated screenshots. If development is the majority of a day, show development art: a dated feature screenshot when one exists, otherwise the matching development pool. Use the pool only when a date has no reconstructable screenshot or media link. Roblox Studio development uses RoBeats art unless the record names another project.

1. **Obtain the raw `schema_version: 2` export**:
   - **On Windows (live collector running):**
     ```powershell
     py -3.11 <path-to-activity_tracker>\activity_tracker_cli.py export temp\foreground.json --overwrite
     ```
   - **From a GitHub upload / artifact / gist / file** (if `activity_tracker` uploads snapshots in the future): fetch via `gh` into `temp/foreground.json` (`temp/` is gitignored).
2. **Preview deterministic intake (dry-run):**
   ```bash
   node scripts/intake-foreground.mjs temp/foreground.json
   ```
   Review the warnings carefully:
   - Dates that already have foreground entries are **skipped by default** to prevent double counting. Do not pass `--allow-overlap` unless you have verified the two exports cover disjoint windows.
   - Balanced whole-minute rounding ensures per-app integers sum to the rounded daily total.
3. **Apply or curate entries:**
   - **Automated baseline:** run `node scripts/intake-foreground.mjs temp/foreground.json --apply` to write deterministic `windows-fg-*` entries into `data/entries/YYYY-MM.json` and rebuild `public/data/state.json`.
   - **Agent-curated grouping (preferred when browser hostnames / app names map cleanly to known projects/games):** edit `data/entries/YYYY-MM.json` directly using stable IDs (e.g., `foreground-YYYYMMDD-<date>-<slug>`), preserving exact `minutes` totals (balanced whole-minute rounding), setting `intention: "unclassified"` unless the user explicitly specified intent, and noting measured duration, browser hostnames, and hour bins in `note`.
   - **Category policy (2026-12-21):** file Gemini chats and the Gemini desktop app, ChatGPT, GitHub (`github.com`, `raw.githubusercontent.com`), GitHub Pages (`*.github.io`), Colab, Flow, and Muse as `development`. File X (`x.com`, `twitter.com`) and Discord as `social_media`. Split mixed browser buckets by measured host minutes with the same balanced whole-minute rounding, and leave `domain_unknown` and unlisted hosts in `other`. The calendar shows Social media as its own category.
4. **Updating journal entries, highlights, games, or deadlines:**
   - Journal entries (untimed): add to `data/entries/YYYY-MM.json` with `"minutes": null`.
   - Calendar highlights: set `customFields.calendar_highlight: true` and optional `customFields.calendar_caption` (<= 60 chars) on untimed journal entries in `data/entries/YYYY-MM.json`.
   - Deadlines / games / dailies / preferences: edit `data/meta.json` directly. Never infer `dateQuality: "confirmed"` unless verified from an official source (record `sourceUrl` and `checkedOn`).
5. **Rebuild & Verify (required before every commit):**
   ```bash
   npm run build
   npm test
   ```
   `npm test` checks canonical data validity, `public/data/state.json` sync, artwork catalog sync, calendar model logic, and intake logic.
6. **Commit & Publish:**
   - Stage only intended `data/`, `public/data/state.json`, and any artwork changes (never commit `temp/`).
   - Push to `master`. GitHub Actions (`.github/workflows/deploy-pages.yml`) validates and deploys `public/` to GitHub Pages automatically.

## Invariants

- Never invent durations for untimed journal entries (`minutes: null`).
- Never mark foreground-observed sessions as `planned` or `distraction` unless explicitly confirmed by the user; default is `unclassified`.
- Classify Gemini, ChatGPT, GitHub, GitHub Pages, Colab, Flow, and Muse as `development`. Classify X and Discord as `social_media`. Do not leave those named hosts inside an Other browser bucket.
- Reconstruct dated screenshots on every data ingest, including SpotcoMemory `update everything`, using memory, local captures, and media links. Ask the user only when no usable capture can be found. Align owner captures to their dates and show them on day covers and calendar icons. Use pool art only when a date has no reconstructable link.
- Treat Roblox Studio development as RoBeats art unless the record names another project.
- Never infer exact cutoff times for date-only deadlines or auto-close past open deadlines.
- Keep `public/` 100% static with relative (`./`) paths and zero build-time npm dependencies.
