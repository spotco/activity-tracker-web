// Add artwork via CALENDAR_ART.md. Match labels, never infer a session from its notes.
import { catalog } from "./art-catalog.js";

export const games = {
  soc:["Sword of Convallaria","Convallaria","SoC"],
  genshin:["Genshin Impact","Genshin","GenshinImpact"],
  aniimo:["Aniimo"], uma:["Umamusume","Uma Musume","UmamusumePrettyDerby"],
  heart:["Heartopia"], crimson:["Crimson Desert","CrimsonDesert"],
  pokopia:["Pokémon Pokopia","Pokopia"], hki:["Hello Kitty Island Adventure","HKIA"],
  hsr:["Honkai: Star Rail","Star Rail","StarRail","HSR"],
  ffxiv:["Final Fantasy XIV","FFXIV"], robeats:["RoBeats","RobeatsSrc"],
  soundspace:["Sound Space","Soundspace"],
  fe:["Fire Emblem: Fortune’s Weave","Fortune's Weave"],
  inf:["Infinity GBC","Infinity Game Boy Color"], vag:["Vagrant Story"],
  pan:["Panzer Dragoon Saga"],suiko:["Suikoden I & II","Suikoden"],
  xeno:["Xenoblade Genesis"],
};
export const apps = {
  google:["Google services","Google AI access"], windows:["Windows Explorer","File Explorer","ApplicationFrameHost"],
  osphoto:["OSPhoto","SAE","Photopea"], dropbox:["Dropbox","SpotcoCloudBrowser"],
  drive:["Google Drive","GDrive"], github:["GitHub","SpotcoAgentComms"],
  agy:["Google Antigravity","Antigravity","AGY","AGY1","AGY2"],
  gemini:["Gemini"], colab:["Google Colab","Colab"], chatgpt:["ChatGPT"],
  cursor:["Cursor"], terminal:["Windows Terminal","Terminal","WindowsTerminal"],
  opencode:["OpenCode"], grok:["Grok","SuperGrok"], x:["X","X Premium"],
  discord:["Discord"], brave:["Brave"], glaze:["GlazeWM"],
  roblox:["Roblox Studio","Roblox","RobloxStudioBeta","RobloxPlayerBeta"],
  edge:["Microsoft Edge","Edge"], chrome:["Google Chrome","Chrome"],
  telegram:["Telegram"],youtube:["YouTube"],photoshop:["Adobe Photoshop","Photoshop"],
  steam:["Steam"],fpilot:["File Pilot","FPilot"],notepad:["Notepad"],
  snip:["Snipping Tool"],gcp:["Google Cloud","GCP"],ffmpeg:["FFmpeg"],
  playwright:["Playwright"],flow:["Google Flow","Flow AI"],audacity:["Audacity"],
  blender:["Blender"],tailscale:["Tailscale"],codex:["OpenAI Codex","Codex"],
};
export const titles = {...games,...apps};
// Owner-provided gameplay capture selected for its dated calendar entry.
export const calendarCoverOverrides = {
  "2026-12-14": {key:"soc",scene:12},
};
const normalize = text => " "+text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/[^a-z0-9]+/g," ").trim()+" ";
const terms = Object.entries(titles).map(([key,names])=>[key,names.map(normalize)]);

export function identify(label) {
  if (!label) return [];
  const text=normalize(label);
  return terms.flatMap(([key,aliases])=>{
    if(!catalog[key]) return [];
    const at=Math.min(...aliases.map(alias=>text.indexOf(alias)).filter(i=>i>=0));
    return Number.isFinite(at) ? [{key,at}] : [];
  }).sort((a,b)=>a.at-b.at).map(item=>item.key);
}

// Only these aggregate subjects explicitly list the observed applications in the note.
// Never pull art from displaced plans, unrelated journal prose, or private URLs.
export function recordArt(entry) {
  const keys=identify(entry.game || entry.subject);
  if(!keys.length && /^(Foreground tracker|Other (browser|desktop) activity|Developer web tools)\b/i.test(entry.subject||"")) {
    const observed=identify(entry.note?.replace(/\bFlow (?=\d)/g,"Google Flow ")).filter(key=>apps[key]);
    return observed.filter(key=>key!=="windows" || observed.length===1);
  }
  return keys;
}

// The cover is illustrative. Leave untimed items untimed, including featured posts.
export function dayArt(day) {
  const featured=day.journal.filter(e=>e.customFields?.calendar_highlight===true);
  const keys = [...new Set([...featured,...day.deadlines,...day.timed,...day.journal,...day.done]
    .flatMap(e=>recordArt(e)))];
  const priority = [...featured,...day.deadlines].flatMap(e=>identify(e.game || e.subject));
  const played = day.timed.filter(e=>(e.categoryId||e.domain||e.category)==="gaming")
    .flatMap(e=>identify(e.subject)).find(key=>games[key]);
  const gameKeys = keys.filter(key=>games[key]);
  return {keys, cover:priority[0] || played || gameKeys[0] || keys[0]};
}

export function scene(key, seed, thumb=false) {
  const set=catalog[key], i=seed%set.scenes.length;
  const file=thumb ? "thumbs/"+set.thumbs[i] : set.scenes[i];
  return "./art/"+key+"/"+file+".webp";
}
export function portrait(key,alt=false) {
  if (key==="soc") return "./art/soc/icon.webp";
  return "./art/"+key+"/icon"+(alt&&catalog[key].alternate?"2":"")+".webp";
}
export const launchOrder = ["genshin","soc","aniimo","uma","crimson","pokopia","robeats","hsr","heart","hki","ffxiv"];
// Keep a single number locally. A refresh within the page never rerolls a scene.
export function nextVisit() {
  const initial=Math.floor(Math.random()*100000);
  try {
    const stored=Number(localStorage.getItem("calendar.art.visit"));
    const next=Number.isSafeInteger(stored)&&stored>0 ? stored+1 : initial+1;
    localStorage.setItem("calendar.art.visit",String(next));
    return next;
  } catch { return initial; }
}
