import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildState } from "../scripts/build-state.mjs";
import { importBackupFile } from "../scripts/import-backup.mjs";
import { planForegroundIntake } from "../scripts/intake-foreground.mjs";

test("canonical data validates and public/data/state.json is in sync", () => {
  const result = buildState(process.cwd(), { check: true });
  assert.equal(result.upToDate, true);
  assert.equal(result.state.schemaVersion, 1);
  assert.ok(result.state.entries.length >= 260);
  assert.ok(result.state.deadlines.length >= 30);
});

test("foreground intake uses balanced whole-minute rounding and guards overlaps", () => {
  const existingState = {
    entries: [
      {
        id: "foreground-20261218-existing",
        date: "2026-12-18",
        minutes: 10,
        category: "other",
        categoryId: "other",
        subject: "Other",
        intention: "unclassified",
        note: "Windows foreground export",
      },
    ],
  };

  const fgExport = {
    schema_version: 2,
    source: "windows_foreground_tracker",
    tracking_started_at: "2026-12-19T08:00:00-05:00",
    exported_at: "2026-12-19T22:00:00-05:00",
    days: [
      {
        date: "2026-12-18",
        programs: [{ executable: "soc.exe", seconds: 600 }],
      },
      {
        date: "2026-12-19",
        programs: [
          { executable: "soc.exe", seconds: 100 }, // 1.667m -> 2m
          { executable: "cursor.exe", seconds: 100 }, // 1.667m -> 2m
          {
            executable: "brave.exe",
            seconds: 80, // 1.333m -> 1m (total 280s = 4.667m -> 5m)
            browser_domains: [{ hostname: "github.com", seconds: 80 }],
          },
        ],
      },
    ],
  };

  const first = planForegroundIntake(existingState, fgExport);
  assert.equal(first.warnings.length, 1);
  assert.match(first.warnings[0], /2026-12-18: existing foreground entries/);
  assert.equal(first.changes.length, 3);
  assert.equal(first.changes.reduce((s, r) => s + r.minutes, 0), 5);

  const soc = first.changes.find((r) => r.subject === "Sword of Convallaria");
  assert.equal(soc.categoryId, "gaming");
  assert.equal(soc.intention, "unclassified");

  const brave = first.changes.find((r) => r.subject === "brave.exe");
  assert.match(brave.note, /github\.com 1\.33m/);

  // Re-running with the same export produces zero changes; manual edits are preserved.
  const nextState = { entries: [...existingState.entries, ...first.changes] };
  const repeat = planForegroundIntake(nextState, fgExport);
  assert.equal(repeat.changes.length, 0);

  soc.subject = "Sword of Convallaria — Guard Trials";
  const newerExport = { ...fgExport, exported_at: "2026-12-19T23:00:00-05:00" };
  const afterEdit = planForegroundIntake(nextState, newerExport);
  assert.ok(afterEdit.warnings.some((w) => w.includes("manually edited record retained for soc.exe")));
});

test("importBackupFile merges idempotently in an isolated repo directory", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "tracker-import-"));
  try {
    const sample = {
      schemaVersion: 1,
      preferences: { timezone: "America/New_York", weekStartsOn: "monday" },
      categories: [{ id: "gaming", name: "Gaming", legacyDomain: "gaming", active: true }],
      fieldDefinitions: [],
      customFieldValues: [],
      games: [{ id: "soc", name: "Sword of Convallaria", tier: "main", progress: "", next: "", sortOrder: 0 }],
      dailies: [],
      dailyCompletions: [],
      plannedSessions: [],
      deadlines: [],
      entries: [
        {
          id: "e1",
          date: "2026-12-19",
          minutes: 45,
          category: "gaming",
          categoryId: "gaming",
          subject: "Sword of Convallaria",
          intention: "planned",
          note: "",
          customFields: {},
        },
      ],
    };
    const backupFile = path.join(dir, "backup.json");
    writeFileSync(backupFile, JSON.stringify(sample));

    const first = importBackupFile(backupFile, { root: dir });
    assert.equal(first.added.entries, 1);
    assert.equal(first.totals.entries, 1);

    const second = importBackupFile(backupFile, { root: dir });
    assert.equal(second.added.entries, 0);
    assert.equal(second.totals.entries, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
