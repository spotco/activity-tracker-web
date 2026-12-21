import { addDays } from "./core.js";

export const groups = {
  gaming: "Gaming", development: "Development", maintenance: "Maintenance",
  day_job: "Day job", social_media: "Social media", life_admin: "Life & admin", other: "Other",
};
export const intentions = {
  planned: "Planned", necessary: "Unexpected but necessary",
  distraction: "Unwanted diversion", unclassified: "Unclassified",
};
export const weekBuckets = [
  { id: "plannedGaming", label: "Planned gaming" },
  { id: "plannedDevelopment", label: "Planned development" },
  { id: "necessaryWork", label: "Necessary unplanned work" },
  { id: "diversion", label: "Unwanted diversion" },
  { id: "other", label: "Other / unclassified" },
];

export const utc = date => new Date(date + "T12:00:00Z");
export const format = (date, options) => utc(date).toLocaleDateString("en-US", { ...options, timeZone:"UTC" });
export function weekOf(date, sunday = false) {
  return addDays(date, -((utc(date).getUTCDay() + (sunday ? 0 : 6)) % 7));
}
export function nextMonth(date, step) {
  const value = utc(date.slice(0,7) + "-01");
  value.setUTCMonth(value.getUTCMonth() + step);
  return value.toISOString().slice(0,10);
}
export function duration(n) {
  const h = Math.floor(n / 60), m = n % 60;
  return [h && h+"h", (m || !h) && m+"m"].filter(Boolean).join(" ");
}
export function groupFor(entry) {
  for (const id of [entry.categoryId, entry.domain, entry.category]) {
    if (Object.hasOwn(groups,id)) return id;
  }
  return "other";
}
export function summarize(entries) {
  const times = {}, journal = [], timed = [];
  let minutes = 0;
  for (const entry of entries) {
    if (!Number.isInteger(entry.minutes) || entry.minutes <= 0) {
      journal.push(entry);
      continue;
    }
    const id = groupFor(entry);
    times[id] = (times[id] || 0) + entry.minutes;
    minutes += entry.minutes;
    timed.push(entry);
  }
  timed.sort((a,b) => b.minutes - a.minutes);
  return { times, journal, timed, minutes };
}

export function summarizeWeek(entries) {
  const timed = entries.filter(entry => Number.isInteger(entry.minutes) && entry.minutes > 0);
  const journal = entries.filter(entry => !Number.isInteger(entry.minutes) || entry.minutes <= 0);
  const byCategory = {};
  const byIntention = { planned: 0, necessary: 0, distraction: 0, unclassified: 0 };
  const buckets = { plannedGaming: 0, plannedDevelopment: 0, necessaryWork: 0, diversion: 0, other: 0 };
  const displaced = new Map();
  let minutes = 0;

  for (const entry of timed) {
    const category = groupFor(entry);
    const intention = Object.hasOwn(intentions, entry.intention) ? entry.intention : "unclassified";
    minutes += entry.minutes;
    byCategory[category] = (byCategory[category] || 0) + entry.minutes;
    byIntention[intention] += entry.minutes;

    if (intention === "planned" && category === "gaming") buckets.plannedGaming += entry.minutes;
    else if (intention === "planned" && category === "development") buckets.plannedDevelopment += entry.minutes;
    else if (intention === "necessary" && ["development", "maintenance", "day_job"].includes(category)) buckets.necessaryWork += entry.minutes;
    else if (intention === "distraction") buckets.diversion += entry.minutes;
    else buckets.other += entry.minutes;

    const displacedActivity = typeof entry.displacedActivity === "string" ? entry.displacedActivity.trim() : "";
    if (displacedActivity) {
      const item = displaced.get(displacedActivity) || { entries: 0, minutes: 0, untimed: 0 };
      item.entries += 1;
      item.minutes += entry.minutes;
      displaced.set(displacedActivity, item);
    }
  }

  for (const entry of journal) {
    const displacedActivity = typeof entry.displacedActivity === "string" ? entry.displacedActivity.trim() : "";
    if (!displacedActivity) continue;
    const item = displaced.get(displacedActivity) || { entries: 0, minutes: 0, untimed: 0 };
    item.entries += 1;
    item.untimed += 1;
    displaced.set(displacedActivity, item);
  }

  return {
    entries: entries.length,
    minutes,
    untimedCount: journal.length,
    coveredDays: new Set(entries.map(entry => entry.date)).size,
    byCategory,
    byIntention,
    buckets,
    displaced: [...displaced.entries()].sort((a, b) => b[1].minutes - a[1].minutes),
  };
}
export function buildIndex(state, today) {
  const days = new Map(), upcoming = [], past = [];
  function day(date) {
    if (!days.has(date)) days.set(date, { entries:[], deadlines:[], done:[] });
    return days.get(date);
  }
  for (const e of state.entries) day(e.date).entries.push(e);
  for (const d of [...state.deadlines].sort((a,b) => a.date.localeCompare(b.date))) {
    if (d.done) day(d.date).done.push(d);
    else {
      day(d.date).deadlines.push(d);
      (d.date >= today ? upcoming : past).push(d);
    }
  }
  for (const data of days.values()) Object.assign(data, summarize(data.entries));
  const empty = {entries:[], deadlines:[], done:[], ...summarize([])};
  return {
    get: date => days.get(date) || empty,
    range(count, end=today) {
      const start=addDays(end,1-count);
      return summarize(state.entries.filter(e => e.date >= start && e.date <= end));
    },
    upcoming, past: past.reverse(),
  };
}
