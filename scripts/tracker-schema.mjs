import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const VALID_INTENTIONS = new Set(["planned", "necessary", "distraction", "unclassified"]);
export const VALID_DOMAINS = new Set(["gaming", "development", "maintenance", "life_admin", "social_media", "other"]);
export const VALID_TIERS = new Set(["main", "secondary", "optional", "backlog", "future"]);
export const VALID_PLAN_STATUSES = new Set(["planned", "completed", "displaced", "skipped"]);
export const VALID_DATE_QUALITY = new Set(["confirmed", "estimated"]);
export const VALID_PRIORITY = new Set(["hard", "soft"]);
export const VALID_RECORD_TYPES = new Set(["session", "game", "deadline", "planned_session"]);

export function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isValidId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 120 && /^[A-Za-z0-9_-]+$/.test(value);
}

export function normalizeDomain(value) {
  if (typeof value === "string" && VALID_DOMAINS.has(value)) return value;
  return "other";
}

export function validateEntry(entry, expectedMonth = null) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    throw new Error("Entry must be an object.");
  }
  if (!isValidId(entry.id)) throw new Error(`Invalid entry id: ${JSON.stringify(entry.id)}`);
  if (!isValidDate(entry.date)) throw new Error(`Entry ${entry.id}: invalid date ${JSON.stringify(entry.date)}`);
  if (expectedMonth && !entry.date.startsWith(`${expectedMonth}-`)) {
    throw new Error(`Entry ${entry.id}: date ${entry.date} does not belong in ${expectedMonth}.json`);
  }
  if (entry.minutes !== null && entry.minutes !== undefined) {
    if (!Number.isInteger(entry.minutes) || entry.minutes < 1 || entry.minutes > 1440) {
      throw new Error(`Entry ${entry.id}: minutes must be null or integer 1..1440`);
    }
  }
  if (typeof entry.subject !== "string" || !entry.subject.trim()) {
    throw new Error(`Entry ${entry.id}: subject must be a non-empty string`);
  }
  if (!VALID_INTENTIONS.has(entry.intention)) {
    throw new Error(`Entry ${entry.id}: invalid intention ${JSON.stringify(entry.intention)}`);
  }
  if (entry.customFields !== undefined && (typeof entry.customFields !== "object" || entry.customFields === null || Array.isArray(entry.customFields))) {
    throw new Error(`Entry ${entry.id}: customFields must be an object`);
  }
  const caption = entry.customFields?.calendar_caption;
  if (caption !== undefined && caption !== null && (typeof caption !== "string" || caption.length > 60)) {
    throw new Error(`Entry ${entry.id}: calendar_caption must be a string <= 60 chars`);
  }
  return entry;
}

export function validateDeadline(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    throw new Error("Deadline must be an object.");
  }
  if (!isValidId(item.id)) throw new Error(`Invalid deadline id: ${JSON.stringify(item.id)}`);
  if (typeof item.game !== "string" || !item.game.trim()) throw new Error(`Deadline ${item.id}: missing game`);
  if (typeof item.title !== "string" || !item.title.trim()) throw new Error(`Deadline ${item.id}: missing title`);
  if (!isValidDate(item.date)) throw new Error(`Deadline ${item.id}: invalid date ${JSON.stringify(item.date)}`);
  if (!VALID_DATE_QUALITY.has(item.dateQuality)) {
    throw new Error(`Deadline ${item.id}: invalid dateQuality ${JSON.stringify(item.dateQuality)}`);
  }
  if (!VALID_PRIORITY.has(item.priority)) {
    throw new Error(`Deadline ${item.id}: invalid priority ${JSON.stringify(item.priority)}`);
  }
  if (typeof item.done !== "boolean") throw new Error(`Deadline ${item.id}: done must be boolean`);
  if (item.sourceUrl && !/^https?:\/\//i.test(item.sourceUrl)) {
    throw new Error(`Deadline ${item.id}: sourceUrl must be http(s)`);
  }
  if (item.checkedOn && !isValidDate(item.checkedOn)) {
    throw new Error(`Deadline ${item.id}: invalid checkedOn ${JSON.stringify(item.checkedOn)}`);
  }
  return item;
}

export function validateGame(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Game must be an object.");
  if (!isValidId(item.id)) throw new Error(`Invalid game id: ${JSON.stringify(item.id)}`);
  if (typeof item.name !== "string" || !item.name.trim()) throw new Error(`Game ${item.id}: missing name`);
  if (!VALID_TIERS.has(item.tier)) throw new Error(`Game ${item.id}: invalid tier ${JSON.stringify(item.tier)}`);
  return item;
}

export function validateDaily(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Daily must be an object.");
  if (!isValidId(item.id)) throw new Error(`Invalid daily id: ${JSON.stringify(item.id)}`);
  if (typeof item.name !== "string" || !item.name.trim()) throw new Error(`Daily ${item.id}: missing name`);
  if (!VALID_PRIORITY.has(item.importance)) throw new Error(`Daily ${item.id}: invalid importance`);
  return item;
}

export function validatePlan(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Planned session must be an object.");
  if (!isValidId(item.id)) throw new Error(`Invalid planned session id: ${JSON.stringify(item.id)}`);
  if (!isValidDate(item.date)) throw new Error(`Planned session ${item.id}: invalid date`);
  if (typeof item.subject !== "string" || !item.subject.trim()) throw new Error(`Planned session ${item.id}: missing subject`);
  if (!VALID_PLAN_STATUSES.has(item.status)) throw new Error(`Planned session ${item.id}: invalid status`);
  return item;
}

export function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    if (byDate !== 0) return byDate;
    const byCreated = String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""));
    if (byCreated !== 0) return byCreated;
    return a.id.localeCompare(b.id);
  });
}

export function sortDeadlines(deadlines) {
  return [...deadlines].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    const byTitle = a.title.localeCompare(b.title);
    if (byTitle !== 0) return byTitle;
    return a.id.localeCompare(b.id);
  });
}

export function readCanonicalData(root = process.cwd()) {
  const metaPath = path.join(root, "data/meta.json");
  const entriesDir = path.join(root, "data/entries");
  if (!existsSync(metaPath)) {
    throw new Error(`Missing canonical metadata file: ${metaPath}`);
  }
  const meta = JSON.parse(readFileSync(metaPath, "utf8"));
  if (Number(meta.schemaVersion) !== 1) {
    throw new Error("data/meta.json must have schemaVersion 1.");
  }

  const monthFiles = existsSync(entriesDir)
    ? readdirSync(entriesDir).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort()
    : [];

  const entries = [];
  const seenEntryIds = new Set();
  for (const file of monthFiles) {
    const month = file.slice(0, 7);
    const list = JSON.parse(readFileSync(path.join(entriesDir, file), "utf8"));
    if (!Array.isArray(list)) throw new Error(`data/entries/${file} must be a JSON array.`);
    for (const raw of list) {
      validateEntry(raw, month);
      if (seenEntryIds.has(raw.id)) {
        throw new Error(`Duplicate entry id across monthly files: ${raw.id}`);
      }
      seenEntryIds.add(raw.id);
      entries.push(raw);
    }
  }

  const categories = Array.isArray(meta.categories) ? meta.categories : [];
  const fieldDefinitions = Array.isArray(meta.fieldDefinitions) ? meta.fieldDefinitions : [];
  const customFieldValues = Array.isArray(meta.customFieldValues) ? meta.customFieldValues : [];
  const games = (Array.isArray(meta.games) ? meta.games : []).map(validateGame);
  const dailies = (Array.isArray(meta.dailies) ? meta.dailies : []).map(validateDaily);
  const dailyCompletions = Array.isArray(meta.dailyCompletions) ? meta.dailyCompletions : [];
  const plannedSessions = (Array.isArray(meta.plannedSessions) ? meta.plannedSessions : []).map(validatePlan);
  const deadlines = (Array.isArray(meta.deadlines) ? meta.deadlines : []).map(validateDeadline);

  assertUniqueIds("games", games);
  assertUniqueIds("dailies", dailies);
  assertUniqueIds("plannedSessions", plannedSessions);
  assertUniqueIds("deadlines", deadlines);
  assertUniqueIds("categories", categories);

  // Merge flat customFieldValues onto session entries if not already present inline,
  // and keep a unified flat customFieldValues list synchronized with inline entry customFields.
  const cfBySession = new Map();
  const nonSessionCf = [];
  for (const cf of customFieldValues) {
    if (!cf || typeof cf !== "object" || !VALID_RECORD_TYPES.has(cf.recordType)) {
      throw new Error(`Invalid customFieldValues record: ${JSON.stringify(cf)}`);
    }
    if (cf.recordType === "session") {
      const map = cfBySession.get(cf.recordId) ?? {};
      map[cf.key] = cf.value;
      cfBySession.set(cf.recordId, map);
    } else {
      nonSessionCf.push(cf);
    }
  }

  const categoryDomain = new Map(categories.map((c) => [c.id, normalizeDomain(c.legacyDomain)]));
  const compiledEntries = sortEntries(entries).map((entry) => {
    const mergedFields = { ...(cfBySession.get(entry.id) ?? {}), ...(entry.customFields ?? {}) };
    const categoryId = entry.categoryId ?? entry.category ?? entry.domain ?? "other";
    const domain = entry.domain ?? categoryDomain.get(categoryId) ?? normalizeDomain(entry.category ?? categoryId);
    return {
      ...entry,
      domain,
      category: entry.category ?? domain,
      categoryId,
      customFields: mergedFields,
    };
  });

  const compiledSessionCf = [];
  for (const entry of compiledEntries) {
    for (const [key, value] of Object.entries(entry.customFields)) {
      if (value !== undefined) {
        compiledSessionCf.push({ recordType: "session", recordId: entry.id, key, value });
      }
    }
  }

  const preferences = {
    timezone: "America/New_York",
    weekStartsOn: "monday",
    dayBoundary: "user-assigned",
    ...(meta.preferences && typeof meta.preferences === "object" ? meta.preferences : {}),
  };

  return {
    schemaVersion: 1,
    preferences,
    categories,
    fieldDefinitions,
    customFieldValues: [...nonSessionCf, ...compiledSessionCf],
    games,
    dailies,
    dailyCompletions,
    plannedSessions,
    deadlines: sortDeadlines(deadlines),
    entries: compiledEntries,
  };
}

function assertUniqueIds(label, items) {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.id)) throw new Error(`Duplicate id in ${label}: ${item.id}`);
    seen.add(item.id);
  }
}

export function writeCanonicalData(state, root = process.cwd()) {
  const dataDir = path.join(root, "data");
  const entriesDir = path.join(dataDir, "entries");
  mkdirSync(entriesDir, { recursive: true });

  const nonSessionCf = (state.customFieldValues ?? []).filter((cf) => cf.recordType !== "session");
  const meta = {
    schemaVersion: 1,
    preferences: state.preferences ?? {
      timezone: "America/New_York",
      weekStartsOn: "monday",
      dayBoundary: "user-assigned",
    },
    categories: state.categories ?? [],
    fieldDefinitions: state.fieldDefinitions ?? [],
    customFieldValues: nonSessionCf,
    games: state.games ?? [],
    dailies: state.dailies ?? [],
    dailyCompletions: state.dailyCompletions ?? [],
    plannedSessions: state.plannedSessions ?? [],
    deadlines: sortDeadlines(state.deadlines ?? []),
  };
  writeFileSync(path.join(dataDir, "meta.json"), JSON.stringify(meta, null, 2) + "\n", "utf8");

  const byMonth = new Map();
  for (const entry of state.entries ?? []) {
    validateEntry(entry);
    const month = entry.date.slice(0, 7);
    const list = byMonth.get(month) ?? [];
    list.push(entry);
    byMonth.set(month, list);
  }

  for (const [month, list] of [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    writeFileSync(
      path.join(entriesDir, `${month}.json`),
      JSON.stringify(sortEntries(list), null, 2) + "\n",
      "utf8",
    );
  }
}
