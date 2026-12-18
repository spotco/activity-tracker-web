import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { readCanonicalData } from "./tracker-schema.mjs";

export function buildState(root = process.cwd(), { check = false } = {}) {
  const state = readCanonicalData(root);
  const outputPath = path.join(root, "public/data/state.json");
  const serialized = JSON.stringify(state, null, 2) + "\n";

  if (check) {
    if (!existsSync(outputPath)) {
      throw new Error("Missing public/data/state.json. Run: npm run build");
    }
    const existing = readFileSync(outputPath, "utf8");
    if (existing !== serialized) {
      throw new Error("public/data/state.json is out of sync with data/. Run: npm run build");
    }
    return { state, outputPath, upToDate: true };
  }

  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, serialized, "utf8");
  return { state, outputPath, upToDate: false };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("build-state.mjs")) {
  const check = process.argv.includes("--check");
  const { state } = buildState(process.cwd(), { check });
  console.log(
    `${check ? "Verified" : "Built"} public/data/state.json (${state.entries.length} entries, ${state.deadlines.length} deadlines, ${state.games.length} games).`,
  );
}
