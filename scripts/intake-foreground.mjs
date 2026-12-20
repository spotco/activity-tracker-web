// Intake helper for spotco/activity_tracker Windows foreground exports (schema_version 2).
// Dry-run by default; pass --apply to merge entries into data/entries/YYYY-MM.json and rebuild state.json.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { readCanonicalData, writeCanonicalData } from "./tracker-schema.mjs";
import { buildState } from "./build-state.mjs";

const KNOWN_GAMES = {
  "aniimo.exe": "Aniimo",
  "genshinimpact.exe": "Genshin Impact",
  "soc.exe": "Sword of Convallaria",
  "umamusumeprettyderby.exe": "Umamusume",
  "starrail.exe": "Honkai: Star Rail",
  "crimsondesert.exe": "Crimson Desert",
  "ffxiv_dx11.exe": "Final Fantasy XIV",
  "xdt.exe": "Heartopia",
};

const KNOWN_DEV_TOOLS = new Set([
  "cursor.exe",
  "windowsterminal.exe",
  "robloxstudiobeta.exe",
  "code.exe",
]);

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function digest(value) {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

function classifyProgram(program) {
  const exe = String(program.executable ?? "").toLowerCase();
  if (Object.hasOwn(KNOWN_GAMES, exe)) {
    return { subject: KNOWN_GAMES[exe], category: "gaming" };
  }
  if (KNOWN_DEV_TOOLS.has(exe)) {
    return { subject: `${program.executable} — development tools`, category: "development" };
  }
  return { subject: program.executable, category: "other" };
}

export function planForegroundIntake(state, exportData, { allowOverlap = false } = {}) {
  if (!exportData || exportData.schema_version !== 2 || exportData.source !== "windows_foreground_tracker") {
    throw new Error("Expected a Windows foreground tracker schema_version 2 export.");
  }
  const started = exportData.tracking_started_at;
  const exportedAt = exportData.exported_at;
  const exportedMs = Date.parse(exportedAt);
  if (!started || !Number.isFinite(exportedMs)) {
    throw new Error("Export is missing valid tracking_started_at or exported_at timestamps.");
  }

  const existingById = new Map(state.entries.map((entry) => [entry.id, entry]));
  const changes = [];
  const warnings = [];

  for (const day of exportData.days ?? []) {
    const date = day.date;
    const otherForeground = state.entries.filter(
      (entry) =>
        entry.date === date &&
        !entry.id.startsWith("windows-fg-") &&
        (entry.id.startsWith("foreground-") || String(entry.note ?? "").toLowerCase().includes("foreground")),
    );
    if (otherForeground.length && !allowOverlap) {
      warnings.push(`${date}: existing foreground entries (${otherForeground.length}); skipped to avoid double counting`);
      continue;
    }

    const groups = new Map();
    for (const program of day.programs ?? []) {
      const seconds = Number(program.seconds);
      if (!Number.isFinite(seconds) || seconds < 0) {
        throw new Error(`${date}: invalid duration for ${program.executable}`);
      }
      const key = String(program.executable ?? "").toLowerCase();
      const { subject, category } = classifyProgram(program);
      groups.set(key, {
        subject,
        category,
        seconds,
        domains: Array.isArray(program.browser_domains) ? program.browser_domains : [],
      });
    }

    // Balanced whole-minute rounding so per-app integers sum to the rounded day total.
    const totalSeconds = [...groups.values()].reduce((sum, g) => sum + g.seconds, 0);
    const targetMinutes = Math.round(totalSeconds / 60);
    const minutesByKey = new Map([...groups.entries()].map(([k, g]) => [k, Math.floor(g.seconds / 60)]));
    let remainder = targetMinutes - [...minutesByKey.values()].reduce((a, b) => a + b, 0);
    const ranked = [...groups.entries()].sort((a, b) => {
      const fracDiff = (b[1].seconds / 60 % 1) - (a[1].seconds / 60 % 1);
      return fracDiff !== 0 ? fracDiff : a[0].localeCompare(b[0]);
    });
    for (const [key] of ranked.slice(0, Math.max(0, remainder))) {
      minutesByKey.set(key, minutesByKey.get(key) + 1);
    }

    for (const [key, group] of groups.entries()) {
      const id = `windows-fg-${digest([started, date, key]).slice(0, 32)}`;
      const minutes = minutesByKey.get(key);
      const previous = existingById.get(id);

      if (!minutes) {
        if (previous) warnings.push(`${date}: retained prior record for sub-minute ${key}`);
        continue;
      }

      if (previous) {
        const meta = previous._foreground ?? {};
        const content = Object.fromEntries(Object.entries(previous).filter(([k]) => k !== "_foreground"));
        if (meta.digest && meta.digest !== digest(content)) {
          warnings.push(`${date}: manually edited record retained for ${key} (${id})`);
          continue;
        }
        if (meta.exportedAt && Date.parse(meta.exportedAt) >= exportedMs) {
          continue;
        }
      }

      const domainsText = group.domains
        .filter((d) => Number(d.seconds) > 0)
        .map((d) => `${d.hostname} ${(Number(d.seconds) / 60).toFixed(2)}m`)
        .join("; ");
      const note =
        `Windows foreground export ${exportedAt}. Measured ${(group.seconds / 60).toFixed(3)}m, ` +
        `${minutes}m after balanced whole-minute rounding. Aggregate foreground time; intention unknown.` +
        (domainsText ? ` Browser labels: ${domainsText}.` : "");

      const nowIso = new Date().toISOString();
      const record = {
        id,
        date,
        minutes,
        domain: group.category,
        category: group.category,
        categoryId: group.category,
        subject: group.subject,
        intention: "unclassified",
        plannedSessionId: null,
        displacedActivity: "",
        note,
        customFields: {},
        createdAt: previous?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      record._foreground = { exportedAt, digest: digest(record) };
      changes.push(record);
    }
  }

  return { changes, warnings };
}

export function applyForegroundIntake(inputPath, { root = process.cwd(), apply = false, allowOverlap = false } = {}) {
  const raw = readFileSync(inputPath, "utf8").replace(/^\uFEFF/, "");
  const exportData = JSON.parse(raw);
  const state = readCanonicalData(root);
  const { changes, warnings } = planForegroundIntake(state, exportData, { allowOverlap });

  if (apply && changes.length > 0) {
    const byId = new Map(state.entries.map((e) => [e.id, e]));
    for (const record of changes) byId.set(record.id, record);
    writeCanonicalData({ ...state, entries: [...byId.values()] }, root);
    buildState(root);
  }

  return {
    mode: apply ? "applied" : "dry-run",
    records: changes.length,
    minutes: changes.reduce((sum, r) => sum + r.minutes, 0),
    warnings,
    preview: apply ? undefined : changes.map(({ _foreground, ...rest }) => rest),
  };
}

if (process.argv[1]?.endsWith("intake-foreground.mjs")) {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const allowOverlap = args.includes("--allow-overlap");
  const fileArg = args.find((a) => !a.startsWith("--"));
  if (!fileArg) {
    console.error("Usage: node scripts/intake-foreground.mjs <foreground-export.json> [--apply] [--allow-overlap]");
    process.exit(64);
  }
  const result = applyForegroundIntake(path.resolve(fileArg), { apply, allowOverlap });
  console.log(JSON.stringify(result, null, 2));
}
