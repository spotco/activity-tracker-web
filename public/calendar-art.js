// Add artwork via CALENDAR_ART.md. Match labels, never infer a session from its notes.
import { catalog } from "./art-catalog.js";
import { screenshots } from "./calendar-screenshots.js";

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
  // Standing default: Roblox Studio development is RoBeats unless the record names another project.
  if(keys.includes("roblox") && !keys.includes("robeats") && (entry.categoryId||entry.domain||entry.category)==="development") {
    return ["robeats", ...keys];
  }
  return keys;
}

const categoryOf = entry => entry.categoryId || entry.domain || entry.category;
const developmentArtKey = key => key==="robeats" || Boolean(apps[key]);

export function developmentMajority(day) {
  const total=day.minutes||0;
  return total>0 && (day.times?.development||0)*2>total;
}

// Development covers prefer a named project or tool from that day's development records.
export function developmentArtKeys(day) {
  const minutes=new Map();
  for(const entry of [...(day.timed||[]),...(day.journal||[])]) {
    if(categoryOf(entry)!=="development") continue;
    for(const key of recordArt(entry).filter(developmentArtKey)) {
      minutes.set(key,(minutes.get(key)||0)+(entry.minutes||0));
    }
  }
  return [...minutes.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([key])=>key);
}

export function mostDevelopedKey(day) {
  const keys=developmentArtKeys(day);
  return keys.find(key=>games[key]) || keys[0];
}

// The cover is illustrative. Leave untimed items untimed, including featured posts.
export function dayArt(day) {
  const featured=day.journal.filter(e=>e.customFields?.calendar_highlight===true);
  const keys = [...new Set([...featured,...day.deadlines,...day.timed,...day.journal,...day.done]
    .flatMap(e=>recordArt(e)))];
  const featuredKeys = featured.flatMap(e=>identify(e.game || e.subject));
  const deadlineKeys = day.deadlines.flatMap(e=>identify(e.game || e.subject));
  const played = day.timed.filter(e=>categoryOf(e)==="gaming")
    .flatMap(e=>identify(e.subject)).find(key=>games[key]);
  const gameKeys = keys.filter(key=>games[key]);
  const developed = developmentMajority(day) ? mostDevelopedKey(day) : null;
  return {keys, cover:featuredKeys[0] || developed || deadlineKeys[0] || played || gameKeys[0] || keys[0]};
}

const datedScenes=new Map();
for(const shot of screenshots) {
  if(!shot.date) continue;
  const names=datedScenes.get(shot.key) || new Set();
  names.add(String(shot.scene).padStart(2,"0"));
  datedScenes.set(shot.key, names);
}
export function scene(key, seed, thumb=false) {
  const set=catalog[key], i=seed%set.scenes.length;
  const file=thumb ? "thumbs/"+set.thumbs[i] : set.scenes[i];
  return "./art/"+key+"/"+file+".webp";
}
// Day covers fall back to undated pool scenes so a dated capture stays on its calendar day.
export function poolScene(key, seed, thumb=false) {
  const set=catalog[key], dated=datedScenes.get(key);
  const pool=set.scenes.map((name,i)=>({name,i})).filter(item=>!dated?.has(item.name));
  const pick=(pool.length?pool:set.scenes.map((name,i)=>({name,i})))[seed%(pool.length||set.scenes.length)];
  const file=thumb ? "thumbs/"+set.thumbs[pick.i] : set.scenes[pick.i];
  return "./art/"+key+"/"+file+".webp";
}
export function sceneByName(key, name, thumb=false) {
  const set=catalog[key], sceneName=String(name).padStart(2,"0");
  const i=set.scenes.indexOf(sceneName);
  if(i<0) return scene(key,0,thumb);
  const file=thumb ? "thumbs/"+set.thumbs[i] : set.scenes[i];
  return "./art/"+key+"/"+file+".webp";
}
export function mostPlayedGame(day) {
  const minutes=new Map();
  for(const entry of day.timed||[]) {
    if((entry.categoryId||entry.domain||entry.category)!=="gaming") continue;
    const key=identify(entry.subject).find(item=>games[item]);
    if(!key) continue;
    minutes.set(key,(minutes.get(key)||0)+(entry.minutes||0));
  }
  return [...minutes.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0];
}
function shotId(shot) {
  return shot.key+"/"+String(shot.scene).padStart(2,"0");
}
// Same-day captures stay on that date. Leftover shots fill later days for the same game.
export function assignDayScreenshots(dates, getDay, shots) {
  const screenshots=(shots||[]).map(shot=>({
    key:shot.key, scene:String(shot.scene).padStart(2,"0"), date:shot.date||null,
  }));
  const used=new Set();
  const byDay=new Map();
  const ordered=[...dates].sort();
  for(const date of ordered) {
    const map=new Map();
    for(const key of dayArt(getDay(date)).keys) {
      const same=screenshots.filter(shot=>shot.key===key && shot.date===date);
      if(!same.length) continue;
      map.set(key, same[same.length-1].scene);
      for(const shot of same) used.add(shotId(shot));
    }
    byDay.set(date, map);
  }
  const unused=screenshots.filter(shot=>!used.has(shotId(shot)))
    .sort((a,b)=>(a.date||"").localeCompare(b.date||"")||a.scene.localeCompare(b.scene));
  for(const date of ordered) {
    const day=getDay(date), map=byDay.get(date);
    const played=mostPlayedGame(day);
    const gameKeys=dayArt(day).keys.filter(key=>games[key]);
    const developed=developmentMajority(day) ? developmentArtKeys(day) : [];
    const order=[...developed, ...(played ? [played, ...gameKeys.filter(key=>key!==played)] : gameKeys)]
      .filter((key,index,list)=>key && list.indexOf(key)===index);
    for(const key of order) {
      if(map.has(key)) continue;
      const index=unused.findIndex(shot=>shot.key===key && (!shot.date || shot.date<=date));
      if(index<0) continue;
      const [pick]=unused.splice(index,1);
      map.set(key, pick.scene);
    }
  }
  return byDay;
}
export function dayCoverChoice(day, date, assigned) {
  const shots=assigned || new Map();
  const featured=day.journal?.some(e=>e.customFields?.calendar_highlight===true);
  if(!featured && developmentMajority(day)) {
    const developed=developmentArtKeys(day);
    const featuredShot=developed.find(key=>games[key]&&shots.has(key)) || developed.find(key=>shots.has(key));
    if(featuredShot) return {cover:featuredShot, scene:shots.get(featuredShot)};
    const cover=dayArt(day).cover;
    if(cover && shots.has(cover)) return {cover, scene:shots.get(cover)};
    return {cover, scene:null};
  }
  const played=mostPlayedGame(day);
  if(played && shots.has(played)) return {cover:played, scene:shots.get(played)};
  const cover=dayArt(day).cover;
  if(cover && shots.has(cover)) return {cover, scene:shots.get(cover)};
  return {cover, scene:null};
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
