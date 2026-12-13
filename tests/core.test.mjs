import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { addDays, localDate, mergeById, summarize, validateBackup } from "../public/core.js";

test("America/New_York logical dates follow midnight across UTC", () => {
  assert.equal(localDate("America/New_York", new Date("2026-10-25T03:59:00.000Z")), "2026-10-24");
  assert.equal(localDate("America/New_York", new Date("2026-10-25T04:00:00.000Z")), "2026-10-25");
  assert.equal(addDays("2026-10-31", 1), "2026-11-01");
});

test("rolling totals count only recorded minutes and keep unknown entries separate", () => {
  const entries = [
    { date: "2026-10-24", minutes: 60, domain: "gaming", subject: "Pokémon Pokopia", intention: "planned" },
    { date: "2026-10-24", minutes: 45, domain: "maintenance", subject: "Cursor debugging", intention: "necessary" },
    { date: "2026-10-24", minutes: 20, domain: "other", subject: "Side quest", intention: "distraction" },
    { date: "2026-10-24", minutes: null, domain: "gaming", subject: "Unknown session", intention: "planned" },
    { date: "2026-10-16", minutes: 400, domain: "gaming", subject: "Outside range", intention: "planned" },
    { date: "2026-10-25", minutes: 90, domain: "gaming", subject: "Future date", intention: "planned" },
  ];
  const result = summarize(entries, 7, "2026-10-24");
  assert.equal(result.total, 125);
  assert.equal(result.unknownCount, 1);
  assert.equal(result.byBucket.gaming, 60);
  assert.equal(result.byBucket.necessary, 45);
  assert.equal(result.byBucket.distraction, 20);
  assert.equal(result.entries.length, 4);
});

test("7-day and 30-day windows use inclusive local-date ranges", () => {
  const entries = [
    { date: "2026-10-24", minutes: 60, domain: "gaming", subject: "Today", intention: "planned" },
    { date: "2026-10-18", minutes: 45, domain: "development", subject: "Seven days ago", intention: "planned" },
    { date: "2026-09-25", minutes: 20, domain: "other", subject: "Thirty days ago", intention: "distraction" },
    { date: "2026-09-24", minutes: 90, domain: "gaming", subject: "Outside 30 days", intention: "planned" },
  ];
  const lastWeek = summarize(entries, 7, "2026-10-24");
  const lastMonth = summarize(entries, 30, "2026-10-24");
  assert.equal(lastWeek.total, 105);
  assert.equal(lastWeek.entries.length, 2);
  assert.equal(lastMonth.total, 125);
  assert.equal(lastMonth.entries.length, 3);
});

test("merge imports are idempotent by stable ID", () => {
  const existing = [{ id: "entry-1" }];
  const incoming = [{ id: "entry-1" }, { id: "entry-2" }];
  const first = mergeById(existing, incoming);
  assert.deepEqual(first, [{ id: "entry-2" }]);
  assert.deepEqual(mergeById([...existing, ...first], incoming), []);
});

test("backup validation accepts v1 and rejects unsupported or malformed files", () => {
  assert.deepEqual(validateBackup({ schemaVersion: 1, entries: [], games: [] }).entries, []);
  assert.throws(() => validateBackup({ schemaVersion: 2, entries: [] }), /schema version 1/);
  assert.throws(() => validateBackup({ schemaVersion: 1, entries: {} }), /entries must be an array/);
});

test("starter history has unknown durations and preserves all five main games", () => {
  const seedPath = fileURLToPath(new URL("../data/life_games_seed.json", import.meta.url));
  const seed = JSON.parse(readFileSync(seedPath, "utf8"));
  assert.equal(seed.entries.length, 6);
  assert.ok(seed.entries.every((entry) => entry.minutes === null));
  assert.equal(seed.games.filter((game) => game.tier === "main").length, 5);
  const festival = seed.deadlines.find((deadline) => deadline.id === "soc_festival_2026");
  assert.equal(festival.dateQuality, "confirmed");
  assert.equal(festival.date, "2026-10-27");
  assert.ok(festival.sourceUrl.startsWith("https://"));
  assert.equal(seed.deadlines.find((deadline) => deadline.id === "genshin_patch").dateQuality, "estimated");
});
