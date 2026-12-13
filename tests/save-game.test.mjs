import assert from "node:assert/strict";
import test from "node:test";
import { buildSaveGameMutation, SAVE_GAME_SQL } from "../lib/save-game.mjs";

const base = { userId: "qa-user", id: "qa-minimal", name: "Test game", tier: "main" };

test("save_game minimal creation binds all eight placeholders in column order", () => {
  const mutation = buildSaveGameMutation(base, null, "2026-10-26T12:00:00.000Z");
  assert.equal((mutation.sql.match(/\?/g) || []).length, 8);
  assert.equal(mutation.values.length, 8);
  assert.deepEqual(mutation.values, ["qa-user", "qa-minimal", "Test game", "main", "", "", 0, "2026-10-26T12:00:00.000Z"]);
});

test("save_game accepts every optional field", () => {
  const mutation = buildSaveGameMutation({ ...base, progress: "Chapter 2", next: "Finish the quest", sortOrder: 17 }, null, "now");
  assert.deepEqual(mutation.values.slice(3, 7), ["main", "Chapter 2", "Finish the quest", 17]);
});

test("save_game update preserves omitted optional values and accepts supplied edits", () => {
  const existing = { progress: "Keep this", next_action: "Keep this too", sort_order: 5 };
  const preserved = buildSaveGameMutation({ ...base, name: "Renamed" }, existing, "now");
  assert.deepEqual(preserved.values.slice(4, 7), ["Keep this", "Keep this too", 5]);
  const updated = buildSaveGameMutation({ ...base, name: "Renamed", progress: "New progress", next: "New goal", sortOrder: 9 }, existing, "now");
  assert.deepEqual(updated.values.slice(4, 7), ["New progress", "New goal", 9]);
});

test("save_game rejects duplicate-invalid fields and malformed input", () => {
  assert.throws(() => buildSaveGameMutation({ ...base, id: "has spaces" }, null, "now"), /Game ID/);
  assert.throws(() => buildSaveGameMutation({ ...base, name: " " }, null, "now"), /Game name/);
  assert.throws(() => buildSaveGameMutation({ ...base, tier: "unknown" }, null, "now"), /tier must be one of/);
  assert.throws(() => buildSaveGameMutation({ ...base, sortOrder: 1.5 }, null, "now"), /sortOrder must be an integer/);
  assert.throws(() => buildSaveGameMutation({ ...base, progress: 12 }, null, "now"), /progress must be text/);
});

test("upsert uses stable user and game IDs, avoiding a second insert on retry", () => {
  assert.match(SAVE_GAME_SQL, /ON CONFLICT\(user_id,id\) DO UPDATE/);
});
