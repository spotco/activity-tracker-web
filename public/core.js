export const TIME_ZONE = "America/New_York";

export function localDate(timeZone = TIME_ZONE, instant = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

export function addDays(date, amount) {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function summarize(entries, days, today = localDate()) {
  const first = addDays(today, 1 - days);
  const inRange = entries.filter((entry) => entry.date >= first && entry.date <= today);
  const known = inRange.filter((entry) => Number.isInteger(entry.minutes) && entry.minutes > 0);
  const byDomain = {};
  const byIntention = {};
  const bySubject = {};
  const byBucket = {
    gaming: 0,
    development: 0,
    necessary: 0,
    distraction: 0,
    other: 0,
  };
  for (const entry of known) {
    const minutes = entry.minutes;
    byDomain[entry.domain] = (byDomain[entry.domain] || 0) + minutes;
    byIntention[entry.intention] = (byIntention[entry.intention] || 0) + minutes;
    bySubject[entry.subject] = (bySubject[entry.subject] || 0) + minutes;
    if (entry.intention === "distraction") byBucket.distraction += minutes;
    else if (entry.intention === "necessary") byBucket.necessary += minutes;
    else if (entry.intention === "planned" && entry.domain === "gaming") byBucket.gaming += minutes;
    else if (entry.intention === "planned" && entry.domain === "development") byBucket.development += minutes;
    else byBucket.other += minutes;
  }
  return {
    entries: inRange,
    known,
    unknownCount: inRange.filter((entry) => entry.minutes === null || entry.minutes === undefined).length,
    total: known.reduce((sum, entry) => sum + entry.minutes, 0),
    byDomain,
    byIntention,
    bySubject,
    byBucket,
  };
}

export function validateBackup(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Number(value.schemaVersion) !== 1) {
    throw new Error("This is not a supported Activity Tracker backup (schema version 1).");
  }
  const fields = ["games", "dailies", "deadlines", "entries"];
  for (const field of fields) {
    if (value[field] !== undefined && !Array.isArray(value[field])) {
      throw new Error(field + " must be an array.");
    }
  }
  for (const field of ["plannedSessions", "dailyCompletions"]) {
    if (value[field] !== undefined && !Array.isArray(value[field])) {
      throw new Error(field + " must be an array.");
    }
  }
  return value;
}

export function mergeById(existing, incoming) {
  const ids = new Set(existing.map((item) => item.id));
  return incoming.filter((item) => item && typeof item.id === "string" && !ids.has(item.id));
}

export function bucketFor(entry) {
  if (entry.intention === "distraction") return "distraction";
  if (entry.intention === "necessary") return "necessary";
  if (entry.intention === "planned" && entry.domain === "gaming") return "gaming";
  if (entry.intention === "planned" && entry.domain === "development") return "development";
  return "other";
}
