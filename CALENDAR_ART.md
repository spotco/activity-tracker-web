# Calendar artwork

## Add a banner in three steps

1. Put a new landscape WebP in `public/art/<key>/`. For example, use `public/art/genshin/13.webp`. Use a lowercase filename with letters, digits or hyphens. Keep the subject near the center and away from the far left, where the month sits. Aim for about 960 × 540 and under 150 KB. Check the crop as a wide strip and as a square.
2. For externally sourced images, add a property in `data/art/<key>.json` mapping the filename to its original stable URL, and keep any required credit with the asset. For your own game screenshots, use the one-command workflow below; it records the local deployed asset path. The browser only requests local images.
3. Run `npm run art` and `npm test` at the repository root. Commit the image, source manifest, generated thumbnails and `public/art-catalog.js`. Scene conversion uses Pillow via `scripts/convert-webp.py`: crop near-black Steam letterbox bars, then resize to fit 1400×1400. Thumbnails still use ImageMagick when it is installed, otherwise Pillow. Conversion never calls Windows `System32\convert.exe`. The shipping app and tests need no image conversion tools.

### Add an owner-provided game screenshot in one command

Run `npm run art:add -- <game-key> <screenshot-file> [YYYY-MM-DD]`, for example `npm run art:add -- soc ~/Downloads/guard-trials.webp 2026-12-14`. Use a collection key from `data/art/` (`soc` is Sword of Convallaria). The command converts the image to a WebP scene, gives it the next numbered filename, adds its local asset URL to that game's source manifest, regenerates the thumbnail and catalog, and rolls back the new scene if generation fails. The screenshot joins the existing banner shuffle, gallery and daily game-art rotation automatically. When a calendar date is supplied, the capture is recorded in `data/calendar-screenshots.json` and the matching day uses it.

Steam userdata screenshots and local Genshin Impact screenshots (`E:\Genshin Impact\Genshin Impact game\ScreenShot\`, filtered to dates present in `data/entries/*.json`) are imported with `python E:\dev\SpotcoMemory\tools\steam_screenshots_calendar.py` (see SpotcoMemory `Workflow/steam-screenshots-calendar.md`). That importer maps app IDs and local `genshin-local` captures onto these collection keys and then calls `art:add`. Already-imported hashes live in `data/steam-screenshot-ledger.json`.

For a new title, make the two paths above, supply a square `icon.webp` around 128 px, an optional `icon2.webp` for the banner badge, and two or more distinct scenes. Add a `games` or `apps` entry in [calendar-art.js](public/calendar-art.js) with the same key, display name first and alternate spellings after it. Put only frequently played games with at least six good scenes in `launchOrder`. Check the new title in the gallery, a narrow day cell, and a day with several subjects.

The generated catalog uses sorted filenames and content hashes for thumbnail names. On replacement or removal, remove any old thumbnail no longer listed. External URLs in [data/art](data/art) are provenance only; those third-party images belong to their respective creators. Owner-provided screenshots stay with this private tracker.

## Behavior

- Each page load advances a local numeric counter. No account data, dates, notes or tracker identifiers are stored with it. If browser storage is blocked the page uses a random seed. Refreshing tracker data and scrolling keep scenes stable.
- The month banner cycles through the frequent games. Click its name for a per-title gallery, or the shuffle icon to advance. Manual selection lasts until you change the banner or reopen the calendar.
- A day uses a recognized featured journal subject first. If development is the majority of that day's tracked time, the cover is a development image: a named project or feature first (RoBeats, including Roblox Studio development), then a dated screenshot for that day's session or feature when one exists, otherwise a scene from the matching development pool. Other days use an open deadline, a timed gaming subject, another named game, or a recognized app. An illustration never changes the order of the time log, assigns minutes, or marks a deadline complete. Hover and day detail share the date's image. The icons inside a mixed day switch the illustration without changing records.
- Owner screenshots dated for a calendar day take over that day's art. Calendar day covers, hover previews, day-strip icons, and the small calendar icons use those screenshots. On a development-majority day, the unfocused cell and the opened day use that day's development screenshot when one exists. On other days they use a screenshot from the most-played game when that game has a capture for the date, or a leftover capture that has not yet been used on a calendar day. Switching the focused day strip to another subject shows that subject's screenshot when one is available. Dated captures stay out of the generic pool so they do not appear on unrelated days.
- Before every data ingest, including a SpotcoMemory `update everything` run, reconstruct what was worked on each date from SpotcoMemory, local Windows/Roblox/AGY captures, Xeets, taste media, and project files. Import Steam captures as usual, then add the matching shots with `npm run art:add -- <key> <file> YYYY-MM-DD` and keep each capture on its date. Ask the user only when no usable capture or media link exists. Use pool art only when a date has absolutely no reconstructable link.
- Empty dates stay empty. Non-game activities keep their existing category and status marks. Only explicitly labeled foreground summaries can use observed app names in the note. Other notes, captions and displaced plans never supply art. The code never inserts record text into a file path.

## Inventory and provenance

The December 21, 2026 reconstruction adds dated RoBeats captures for the December tutorial, portrait HUD, Christmas stage, Tutorial V2 ship days, and the December 16 and 21 ads sessions. The December 14, 2026 update adds two owner-provided Sword of Convallaria Guard Trials screenshots. They appear in the normal rotating banner and title gallery; the wide capture is pinned as the December 14 day cover. Their source-manifest URLs point to the app’s local deployed assets, not to third-party sources. Later Steam captures join the matching game collections through the same `art:add` path and stay associated with calendar days by game identity. The December 12, 2026 review covered 205 entries, eight planned sessions, five daily definitions, 32 deadlines and all 16 registered games. The inventory below lists subjects, not time spent. No live records are bundled with the site.

| Collection | Titles |
| --- | --- |
| Daily | Sword of Convallaria, Genshin Impact, Aniimo, Umamusume, Heartopia |
| Rotation and recent play | Crimson Desert, Pokémon Pokopia, Hello Kitty Island Adventure, Honkai: Star Rail, Final Fantasy XIV |
| Backlog and future | Fire Emblem: Fortune’s Weave, Infinity GBC, Vagrant Story, Panzer Dragoon Saga, Suikoden I & II, Xenoblade Genesis |
| Rhythm projects | RoBeats, Sound Space |
| Development and agents | Cursor, Windows Terminal, Google Antigravity, Gemini, Google Colab, OpenCode, Codex, ChatGPT, GitHub, Grok, Google Cloud, Playwright, Roblox Studio |
| Creative tools | OSPhoto, Adobe Photoshop, Google Flow, Audacity, Blender, FFmpeg |
| Other named apps and services | Google services, Windows Explorer, Brave, Microsoft Edge, Chrome, Telegram, Discord, X, Dropbox, Google Drive, YouTube, Steam, GlazeWM, Tailscale, File Pilot, Snipping Tool, Notepad |

The images are illustrative. RoBeats includes city scenes, stage views and actual note lanes. OSPhoto and SAE use Photopea reference imagery because that is the editor's upstream interface. SpotcoCloudBrowser uses Dropbox and Drive imagery. SpotcoAgentComms uses GitHub. The Agent Shooter development record names OpenCode and Gemini. Use those tools' artwork until project screenshots are available. The Activity Tracker site, foreground tracker, local servers and mixed sessions do not have public screenshot packs. Generic tasks stay neutral. Windows imagery covers Explorer and standalone Windows host activity. The tracker records models, tools and sites in passing, including Composer, Neon, Opus, Muse, Python, Git and Roblox creator services. A mention does not establish a separate session.

Start with the per-title source manifests when checking provenance. Screen captures and product marks are decoration, never evidence that a specific scene was played or completed.
