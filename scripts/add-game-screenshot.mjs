import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { convertScene } from "./convert-image.mjs";

const root = process.cwd();
const args = process.argv.slice(2);
let date = null;
const dateFlag = args.indexOf("--date");
if (dateFlag >= 0) {
  date = args[dateFlag + 1];
  args.splice(dateFlag, 2);
}
const [key, inputPath, maybeDate, ...extra] = args;
if (!date && maybeDate && /^\d{4}-\d{2}-\d{2}$/.test(maybeDate)) date = maybeDate;
else if (maybeDate) extra.unshift(maybeDate);
if (!key || !inputPath || extra.length || !/^[a-z0-9-]+$/.test(key) || (date && !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
  console.error("Usage: npm run art:add -- <game-key> <screenshot-file> [YYYY-MM-DD]");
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

const publicUrl = `https://spotco.github.io/activity-tracker-web/art/${key}/${filename}`;
const catalogPath = path.join(root, "public/art-catalog.js");
const screenshotsPath = path.join(root, "data/calendar-screenshots.json");
const publishedScreenshotsPath = path.join(root, "public/calendar-screenshots.js");
const oldCatalog = readFileSync(catalogPath);
const oldScreenshots = existsSync(screenshotsPath) ? readFileSync(screenshotsPath) : null;
const oldPublishedScreenshots = existsSync(publishedScreenshotsPath) ? readFileSync(publishedScreenshotsPath) : null;
try {
  convertScene(source, target);
  manifest[filename] = publicUrl;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  execFileSync(process.execPath, [path.join(root, "scripts/calendar-art.mjs")], { cwd: root, stdio: "inherit" });
  if (date) {
    const registry = oldScreenshots ? JSON.parse(oldScreenshots.toString("utf8")) : { schema_version: 1, screenshots: [] };
    const scene = filename.slice(0, -5);
    registry.screenshots = (registry.screenshots || []).filter(item => !(item.key === key && String(item.scene).padStart(2, "0") === scene));
    registry.screenshots.push({ key, scene, date });
    writeFileSync(screenshotsPath, JSON.stringify(registry, null, 2) + "\n");
  }
  execFileSync(process.execPath, [path.join(root, "scripts/calendar-screenshots.mjs")], { cwd: root, stdio: "inherit" });
  const bytes = readFileSync(target);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  const thumb = path.join(artDirectory, "thumbs", `${hash}.webp`);
  if (!existsSync(thumb)) throw new Error("Artwork generator did not create a thumbnail.");
  console.log(`Added ${filename} to ${key}; its banner and gallery thumbnail are ready.`);
} catch (error) {
  writeFileSync(manifestPath, oldManifest);
  writeFileSync(catalogPath, oldCatalog);
  if (oldScreenshots) writeFileSync(screenshotsPath, oldScreenshots);
  if (oldPublishedScreenshots) writeFileSync(publishedScreenshotsPath, oldPublishedScreenshots);
  rmSync(target, { force: true });
  throw error;
}
