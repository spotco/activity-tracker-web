import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,existsSync} from "node:fs";
import {catalog} from "../public/art-catalog.js";
import {identify,dayArt,recordArt,portrait,scene,titles,launchOrder} from "../public/calendar-art.js";
import {buildIndex} from "../public/calendar-model.js";

test("Art sources, thumbnails, canonical titles and icons agree",()=>{
  execFileSync(process.execPath,["scripts/calendar-art.mjs","--check"]);
  assert.deepEqual(Object.keys(catalog).sort(), Object.keys(titles).sort());
  for(const [key,assets] of Object.entries(catalog)){
    assert.equal(identify(titles[key][0])[0],key);
    for(const variant of [true,false]){
      const toPublic = rel => "public/" + rel.replace(/^\.\//, "");
      assert(existsSync(toPublic(portrait(key,variant))));
      const paths=assets.scenes.map((_,i)=>scene(key,i,variant));
      assert.equal(new Set(paths).size,paths.length);
      assert(paths.every(path=>existsSync(toPublic(path))));
      assert.equal(scene(key,paths.length,variant),paths[0]);
    }
  }
  for (const key of launchOrder) assert(catalog[key].scenes.length>=6);
  for(const g of JSON.parse(readFileSync("data/meta.json")).games)assert(identify(g.name).length,g.name);
});
test("Resolve project names, aliases and multi-title records without substring collisions",()=>{
  assert.deepEqual(identify("RoBeats × Soundspace — Cursor development"),["robeats","soundspace","cursor"]);
  assert.deepEqual(identify("Aniimo / Genshin Impact / Honkai: Star Rail — foreground"),["aniimo","genshin","hsr"]);
  assert.deepEqual(identify("dropbox_browser — UI fixes"),["dropbox"]);
  assert.deepEqual(identify("OSPhoto / SAE — terminal"),["osphoto","terminal"]);
  assert.deepEqual(identify("Social day — Pokémon Pokopia"),["pokopia"]);
  assert.deepEqual(identify("SuperGrok / RoBeats"),["grok","robeats"]);
  assert.deepEqual(identify("Mouse and keyboard setup"),[]);
  assert.deepEqual(recordArt({subject:"Other desktop activity",note:"Notepad 1m, Photoshop 3m"}),["notepad","photoshop"]);
  assert.deepEqual(recordArt({subject:"Moving",note:"Displaced Genshin"}),[]);
});
test("Prioritize featured entries, open deadlines and actual games without affecting totals",()=>{
  const date="2026-12-12";
  const entries=[{date,subject:"RoBeats / Roblox Studio",minutes:45,categoryId:"development"},
    {date,subject:"Aniimo",minutes:30,categoryId:"gaming"}];
  const deadlines=[{game:"Honkai: Star Rail",date}];
  const day=()=>buildIndex({entries,deadlines},date).get(date);
  assert.equal(dayArt(day()).cover,"hsr");
  deadlines[0].done=true;
  assert.equal(dayArt(day()).cover,"aniimo");
  entries.push({date,subject:"OSPhoto",minutes:null,customFields:{calendar_highlight:true,calendar_caption:"Milestone"}});
  assert.equal(dayArt(day()).cover,"osphoto");
  assert.deepEqual(dayArt(day()).keys,["osphoto","robeats","roblox","aniimo","hsr"]);
  assert.equal(day().minutes,75);
  assert.deepEqual(dayArt(buildIndex({entries:[],deadlines:[]},date).get(date)).keys,[]);
});
