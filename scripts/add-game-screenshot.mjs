import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const [key, inputPath, ...extra] = process.argv.slice(2);
if (!key || !inputPath || extra.length || !/^[a-z0-9-]+$/.test(key)) {
  console.error("Usage: npm run art:add -- <game-key> <screenshot-file>");
  process.exit(64);
}

const manifestPath = path.join(root, "data/art", `${key}.json`);
const artDirectory = path.join(root, "public/art", key);
if (!existsSync(manifestPath) || !existsSync(artDirectory)) {
  console.error(`No artwork collection exists for '${key}'. Use a key from data/art/.`);
  process.exit(2);
}
const source = path.resolve(root, inputPath);
if (!existsSync(source)) {
  console.error(`Screenshot not found: ${source}`);
  process.exit(2);
}
const oldManifest = readFileSync(manifestPath);
const manifest = JSON.parse(oldManifest.toString("utf8"));
const sceneNumbers = Object.keys(manifest)
  .map(name => /^(\d+)\.webp$/.exec(name)?.[1])
  .filter(Boolean)
  .map(Number);
const next = Math.max(0, ...sceneNumbers) + 1;
const filename = `${String(next).padStart(2, "0")}.webp`;
const target = path.join(artDirectory, filename);
if (existsSync(target)) {
  console.error(`Scene already exists: ${target}`);
  process.exit(2);
}

const publicUrl = `https://spotco.github.io/life-games-time-rotation/art/${key}/${filename}`;
const catalogPath = path.join(root, "public/art-catalog.js");
const oldCatalog = readFileSync(catalogPath);
try {
  execFileSync("convert", [source, "-strip", "-resize", "1400x1400>", "-define", "webp:method=6", "-quality", "72", target]);
  manifest[filename] = publicUrl;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  execFileSync(process.execPath, [path.join(root, "scripts/calendar-art.mjs")], { cwd: root, stdio: "inherit" });
  const bytes = readFileSync(target);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  const thumb = path.join(artDirectory, "thumbs", `${hash}.webp`);
  if (!existsSync(thumb)) throw new Error("Artwork generator did not create a thumbnail.");
  console.log(`Added ${filename} to ${key}; its banner and gallery thumbnail are ready.`);
} catch (error) {
  writeFileSync(manifestPath, oldManifest);
  writeFileSync(catalogPath, oldCatalog);
  rmSync(target, { force: true });
  throw error;
}
