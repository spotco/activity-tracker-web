// Resolve a real image converter. Never use Windows System32\convert.exe.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pillow = path.join(root, "scripts", "convert-webp.py");

function lookPath(command) {
  try {
    const output = execFileSync(process.platform === "win32" ? "where.exe" : "which", [command], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return output.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function isWindowsFilesystemConvert(candidate) {
  return process.platform === "win32" && /\\system32\\convert\.exe$/i.test(candidate);
}

function imagemagick() {
  for (const candidate of lookPath("magick")) {
    if (existsSync(candidate)) return { bin: candidate, prefix: [] };
  }
  for (const candidate of lookPath("convert")) {
    if (existsSync(candidate) && !isWindowsFilesystemConvert(candidate)) {
      return { bin: candidate, prefix: [] };
    }
  }
  return null;
}

function runMagick(args) {
  const magick = imagemagick();
  if (!magick) return false;
  execFileSync(magick.bin, [...magick.prefix, ...args]);
  return true;
}

function runPillow(kind, source, target) {
  execFileSync("python", [pillow, kind, source, target]);
}

export function convertScene(source, target) {
  // Pillow crops Steam letterbox bars before the shared 1400px resize.
  runPillow("scene", source, target);
}

export function convertThumb(source, target) {
  if (runMagick([source, "-thumbnail", "320x220>", "-strip", "-quality", "76", target])) {
    return;
  }
  runPillow("thumb", source, target);
}
