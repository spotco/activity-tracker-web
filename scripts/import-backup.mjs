import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { readCanonicalData, writeCanonicalData } from "./tracker-schema.mjs";
import { buildState } from "./build-state.mjs";

function mergeCollection(existing, incoming, keyFn, replace = false) {
  const map = new Map(existing.map((item) => [keyFn(item), item]));
  let added = 0;
  let updated = 0;
  for (const item of incoming ?? []) {
    const key = keyFn(item);
    if (!map.has(key)) {
      map.set(key, item);
      added++;
    } else if (replace) {
      map.set(key, item);
      updated++;
    }
  }
  return { items: [...map.values()], added, updated };
}

export function importBackupFile(inputPath, { root = process.cwd(), replace = false } = {}) {
  const raw = readFileSync(inputPath, "utf8").replace(/^\uFEFF/, "");
  const backup = JSON.parse(raw);
  if (!backup || typeof backup !== "object" || Number(backup.schemaVersion) !== 1) {
    throw new Error("Expected a schemaVersion 1 Activity Tracker backup JSON.");
  }

  const hasExisting = existsSync(path.join(root, "data/meta.json"));
  const current = hasExisting
    ? readCanonicalData(root)
    : {
        schemaVersion: 1,
        preferences: {},
        categories: [],
        fieldDefinitions: [],
        customFieldValues: [],
        games: [],
        dailies: [],
        dailyCompletions: [],
        plannedSessions: [],
        deadlines: [],
        entries: [],
      };

  const categories = mergeCollection(current.categories, backup.categories, (x) => x.id, replace);
  const fieldDefinitions = mergeCollection(current.fieldDefinitions, backup.fieldDefinitions, (x) => x.key, replace);
  const games = mergeCollection(current.games, backup.games, (x) => x.id, replace);
  const dailies = mergeCollection(current.dailies, backup.dailies, (x) => x.id, replace);
  const dailyCompletions = mergeCollection(
    current.dailyCompletions,
    backup.dailyCompletions,
    (x) => `${x.date}:${x.dailyId}`,
    replace,
  );
  const plannedSessions = mergeCollection(current.plannedSessions, backup.plannedSessions, (x) => x.id, replace);
  const deadlines = mergeCollection(current.deadlines, backup.deadlines, (x) => x.id, replace);
  const entries = mergeCollection(current.entries, backup.entries, (x) => x.id, replace);
  const customFieldValues = mergeCollection(
    current.customFieldValues,
    backup.customFieldValues,
    (x) => `${x.recordType}:${x.recordId}:${x.key}`,
    replace,
  );

  // Ensure session customFieldValues from backup are also reflected on entries
  const sessionCf = new Map();
  for (const cf of backup.customFieldValues ?? []) {
    if (cf.recordType !== "session") continue;
    const obj = sessionCf.get(cf.recordId) ?? {};
    obj[cf.key] = cf.value;
    sessionCf.set(cf.recordId, obj);
  }
  const hydratedEntries = entries.items.map((entry) => ({
    ...entry,
    customFields: { ...(sessionCf.get(entry.id) ?? {}), ...(entry.customFields ?? {}) },
  }));

  const merged = {
    schemaVersion: 1,
    preferences: replace
      ? { ...current.preferences, ...(backup.preferences ?? {}) }
      : { ...(backup.preferences ?? {}), ...current.preferences },
    categories: categories.items,
    fieldDefinitions: fieldDefinitions.items,
    customFieldValues: customFieldValues.items,
    games: games.items,
    dailies: dailies.items,
    dailyCompletions: dailyCompletions.items,
    plannedSessions: plannedSessions.items,
    deadlines: deadlines.items,
    entries: hydratedEntries,
  };

  writeCanonicalData(merged, root);
  const built = buildState(root);
  return {
    added: {
      entries: entries.added,
      deadlines: deadlines.added,
      games: games.added,
      dailies: dailies.added,
      plannedSessions: plannedSessions.added,
    },
    totals: {
      entries: built.state.entries.length,
      deadlines: built.state.deadlines.length,
      games: built.state.games.length,
    },
  };
}

if (process.argv[1]?.endsWith("import-backup.mjs")) {
  const args = process.argv.slice(2);
  const replace = args.includes("--replace");
  const fileArg = args.find((a) => !a.startsWith("--"));
  if (!fileArg) {
    console.error("Usage: node scripts/import-backup.mjs <backup.json> [--replace]");
    process.exit(64);
  }
  const summary = importBackupFile(path.resolve(fileArg), { replace });
  console.log(JSON.stringify(summary, null, 2));
}
