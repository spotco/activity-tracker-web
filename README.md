# Activity Tracker Calendar

Static visual calendar for game time, development sessions, social media, journal highlights, weekly reviews, and live-service deadlines — published via GitHub Pages.

## Architecture

- **Frontend (`public/`):** Zero-dependency static HTML/CSS/ES modules (`index.html`, `calendar.js`, `calendar.css`, `calendar-model.js`, `calendar-art.js`, `art-catalog.js`, `core.js`, and local WebP artwork under `public/art/`).
- **Canonical data (`data/`):**
  - `data/meta.json` — preferences, categories, custom field definitions, games, dailies, planned sessions, and deadlines.
  - `data/entries/YYYY-MM.json` — monthly session and journal records (`schemaVersion: 1`).
- **Published payload (`public/data/state.json`):** Validated and generated from `data/` via `npm run build`.
- **Deployment:** `.github/workflows/deploy-pages.yml` validates state, artwork, and tests on every push to `master`, then deploys `public/` to GitHub Pages.

## Common Commands (Node 20+, no `npm install` required)

```bash
# Rebuild public/data/state.json from data/
npm run build

# Run all validation and unit tests
npm test

# Preview locally at http://127.0.0.1:4173/ (and /activity-tracker-web/)
npm run serve

# Merge a schemaVersion 1 backup JSON idempotently
npm run import -- path/to/backup.json

# Dry-run / apply a spotco/activity_tracker schema_version 2 foreground export
npm run intake -- path/to/foreground.json
npm run intake -- path/to/foreground.json --apply
```

## Artwork

See [CALENDAR_ART.md](CALENDAR_ART.md) for adding banners, icons, and game screenshots (`npm run art`, `npm run art:add`).

## Agent Intake

See [AGENTS.md](AGENTS.md) for the data intake workflow from [`spotco/activity_tracker`](https://github.com/spotco/activity_tracker).
