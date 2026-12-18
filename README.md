# Activity Tracker

Private, mobile-friendly tracker for game time, planned sessions, dailies, progress notes, and live-service deadlines.

## How to use it

- Open the private Site and sign in with ChatGPT.
- Use the quick buttons or the main form to log an activity. Leave minutes blank when the duration is unknown.
- Record activity domain and intention separately. A necessary technical task remains useful work even when it was unplanned.
- Add a planned session when you want to compare the plan with what happened. Link an actual entry to that plan; the plan is then marked completed or displaced.
- Use the checklist date field for the logical day you mean. The default date follows America/New_York.
- Open Calendar for the unified activity and deadline view. In a day’s journal entry, use “Feature on calendar” and an optional short caption to choose which moments stand out. Unchecking it and clearing the caption removes that custom field value.
- Export a JSON backup from Settings. Merge imports add missing IDs only. Restore downloads a current backup, asks for confirmation, validates the input, then replaces only the signed-in user's tracker records.

## Storage and access

ChatGPT Sites supplies sign-in and the D1 database. API routes require the authenticated user ID on every request and scope every query to that ID. The Site is owner-private. Browser storage is not used for tracker records.

The db/schema.ts file defines seven tables: time entries, games, daily definitions, dated daily completions, planned sessions, deadlines, and configuration. The drizzle/ directory contains generated, append-only migrations. Do not edit an already-applied migration; add a new migration for later schema changes.

The initial seed is data/life_games_seed.json. Its historical activity entries all have unknown duration. Seed rows import once per account, by stable IDs. The seed keeps all five main games and labels estimated patch targets as estimates. The confirmed Convallaria Festival cutoff includes its source link and check date.

## Development

This project uses the supported Vinext Sites starter.

1. Install dependencies with node /root/.codex/plugins/cache/openai-curated-remote/sites/1.1.2/scripts/install-dependencies.mjs.
2. Generate a schema migration after schema edits with npm run db:generate.
3. Build with node /root/.codex/plugins/cache/openai-curated-remote/sites/1.1.2/scripts/build-site.mjs.
4. For local D1, apply each pending SQL migration in order:

   node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/<migration>.sql

5. In managed Work, use sites-preview start /workspace/sites/activity-tracker for the local authenticated preview. The local preview identity is test-only and its database is separate from the hosted database.
6. Run calculation and seed checks with `npm test`. Run local database persistence, edit/delete, isolation, merge, and restore smoke checks with `npm run test:db`. The database script uses Wrangler's local D1 only and cleans its synthetic test account on exit; do not put test records in the hosted account.

public/dashboard.html keeps the original dashboard layout and styling. public/app.js is the UI; app/api/ owns authenticated reads and writes; public/core.js contains date and reporting calculations.

The optional recommender remains deferred. The Site also exposes an authenticated MCP endpoint at `/mcp` for natural-language reads and writes against this same D1 database. Its tools require the caller identity Sites supplies and scope every operation to that user.

## Calendar

**Adding artwork?** Follow [the three-step banner guide and inventory](CALENDAR_ART.md). Drop the WebP into the title folder, record its source and run `npm run art`.

Open /calendar.html or select Calendar from the dashboard. See [the Luna6 handoff](CALENDAR_LUNA6.md) for behavior, next steps and verification.
