import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,existsSync} from "node:fs";
import {catalog} from "../public/art-catalog.js";
import {identify,dayArt,recordArt,portrait,scene,poolScene,sceneByName,titles,launchOrder,mostPlayedGame,mostDevelopedKey,assignDayScreenshots,dayCoverChoice,developmentMajority} from "../public/calendar-art.js";
import {screenshots} from "../public/calendar-screenshots.js";
import {buildIndex} from "../public/calendar-model.js";

test("Art sources, thumbnails, canonical titles and icons agree",()=>{
  execFileSync(process.execPath,["scripts/calendar-art.mjs","--check"]);
  execFileSync(process.execPath,["scripts/calendar-screenshots.mjs","--check"]);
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
  assert.deepEqual(recordArt({subject:"Roblox Studio — development",categoryId:"development"}),["robeats","roblox"]);
  assert.deepEqual(recordArt({subject:"Roblox Player",categoryId:"gaming"}),["roblox"]);
});
test("Prioritize featured entries, open deadlines and actual games without affecting totals",()=>{
  const date="2026-12-12";
  const entries=[{date,subject:"RoBeats / Roblox Studio",minutes:45,categoryId:"development"},
    {date,subject:"Aniimo",minutes:30,categoryId:"gaming"}];
  const deadlines=[{game:"Honkai: Star Rail",date}];
  const day=()=>buildIndex({entries,deadlines},date).get(date);
  assert.equal(developmentMajority(day()),true);
  assert.equal(dayArt(day()).cover,"robeats");
  deadlines[0].done=true;
  assert.equal(dayArt(day()).cover,"robeats");
  entries.push({date,subject:"OSPhoto",minutes:null,customFields:{calendar_highlight:true,calendar_caption:"Milestone"}});
  assert.equal(dayArt(day()).cover,"osphoto");
  assert.deepEqual(dayArt(day()).keys,["osphoto","robeats","roblox","aniimo","hsr"]);
  assert.equal(day().minutes,75);
  const gamingDay=buildIndex({entries:[{date,subject:"Aniimo",minutes:40,categoryId:"gaming"},{date,subject:"RoBeats / Roblox Studio",minutes:20,categoryId:"development"}],deadlines:[{game:"Honkai: Star Rail",date}]},date).get(date);
  assert.equal(developmentMajority(gamingDay),false);
  assert.equal(dayArt(gamingDay).cover,"hsr");
  assert.deepEqual(dayArt(buildIndex({entries:[],deadlines:[]},date).get(date)).keys,[]);
});
test("Development-majority days prefer a dated feature screenshot, otherwise the development pool",()=>{
  const shots=[{key:"robeats",scene:"16",date:"2026-12-12"}];
  const entries=[
    {date:"2026-12-12",subject:"Cursor / Terminal — mixed technical work",minutes:80,categoryId:"development"},
    {date:"2026-12-12",subject:"RoBeats / Roblox Studio",minutes:40,categoryId:"development"},
    {date:"2026-12-12",subject:"Sword of Convallaria",minutes:20,categoryId:"gaming"},
    {date:"2026-12-18",subject:"Antigravity web",minutes:90,categoryId:"development"},
    {date:"2026-12-18",subject:"Heartopia",minutes:10,categoryId:"gaming"},
  ];
  const data=buildIndex({entries,deadlines:[{game:"Aniimo",date:"2026-12-12"}]},"2026-12-18");
  const assigned=assignDayScreenshots(["2026-12-12","2026-12-18"],date=>data.get(date),shots);
  assert.equal(developmentMajority(data.get("2026-12-12")),true);
  assert.deepEqual(dayCoverChoice(data.get("2026-12-12"),"2026-12-12",assigned.get("2026-12-12")),{cover:"robeats",scene:"16"});
  assert.equal(developmentMajority(data.get("2026-12-18")),true);
  assert.deepEqual(dayCoverChoice(data.get("2026-12-18"),"2026-12-18",assigned.get("2026-12-18")),{cover:"agy",scene:null});
});
test("Roblox Studio development days use RoBeats art and leftover feature screenshots",()=>{
  const shots=[
    {key:"robeats",scene:"15",date:"2026-12-12"},
    {key:"robeats",scene:"16",date:"2026-12-12"},
  ];
  const entries=[
    {date:"2026-12-12",subject:"RoBeats / Roblox Studio",minutes:40,categoryId:"development"},
    {date:"2026-12-17",subject:"Cursor / Terminal — mixed technical work",minutes:82,categoryId:"development"},
    {date:"2026-12-17",subject:"Roblox Studio — development",minutes:18,categoryId:"development"},
    {date:"2026-12-18",subject:"Antigravity web",minutes:217,categoryId:"development"},
    {date:"2026-12-18",subject:"Roblox Studio — development",minutes:115,categoryId:"development"},
  ];
  const data=buildIndex({entries,deadlines:[]},"2026-12-18");
  const assigned=assignDayScreenshots(["2026-12-12","2026-12-17","2026-12-18"],date=>data.get(date),shots);
  assert.equal(mostDevelopedKey(data.get("2026-12-17")),"robeats");
  assert.equal(mostDevelopedKey(data.get("2026-12-18")),"robeats");
  assert.deepEqual(dayCoverChoice(data.get("2026-12-12"),"2026-12-12",assigned.get("2026-12-12")),{cover:"robeats",scene:"16"});
  assert.deepEqual(dayCoverChoice(data.get("2026-12-17"),"2026-12-17",assigned.get("2026-12-17")),{cover:"robeats",scene:null});
  assert.deepEqual(dayCoverChoice(data.get("2026-12-18"),"2026-12-18",assigned.get("2026-12-18")),{cover:"robeats",scene:null});
  assert.equal(poolScene("robeats",0,true).includes("/robeats/thumbs/"),true);
  assert.notEqual(poolScene("robeats",0),sceneByName("robeats","16"));
});
test("Dated screenshots cover the most-played game and focused day games",()=>{
  const shots=[
    {key:"soc",scene:"13",date:"2026-12-14"},
    {key:"aniimo",scene:"13",date:"2026-12-19"},
    {key:"heart",scene:"14",date:"2026-12-20"},
    {key:"soc",scene:"19",date:"2026-12-20"},
    {key:"uma",scene:"01",date:"2026-12-18"},
  ];
  const entries=[
    {date:"2026-12-14",subject:"Sword of Convallaria",minutes:80,categoryId:"gaming"},
    {date:"2026-12-18",subject:"Genshin Impact",minutes:20,categoryId:"gaming"},
    {date:"2026-12-19",subject:"Heartopia",minutes:14,categoryId:"gaming"},
    {date:"2026-12-19",subject:"Aniimo",minutes:2,categoryId:"gaming"},
    {date:"2026-12-20",subject:"Sword of Convallaria",minutes:110,categoryId:"gaming"},
    {date:"2026-12-20",subject:"Heartopia",minutes:45,categoryId:"gaming"},
    {date:"2026-12-21",subject:"Umamusume",minutes:12,categoryId:"gaming"},
  ];
  const data=buildIndex({entries,deadlines:[]},"2026-12-21");
  const dates=[...new Set(entries.map(entry=>entry.date))];
  const assigned=assignDayScreenshots(dates,date=>data.get(date),shots);
  assert.equal(mostPlayedGame(data.get("2026-12-20")),"soc");
  assert.deepEqual(dayCoverChoice(data.get("2026-12-14"),"2026-12-14",assigned.get("2026-12-14")),{cover:"soc",scene:"13"});
  assert.deepEqual(dayCoverChoice(data.get("2026-12-19"),"2026-12-19",assigned.get("2026-12-19")),{cover:"heart",scene:null});
  assert.equal(assigned.get("2026-12-19").get("aniimo"),"13");
  assert.deepEqual(dayCoverChoice(data.get("2026-12-20"),"2026-12-20",assigned.get("2026-12-20")),{cover:"soc",scene:"19"});
  assert.equal(assigned.get("2026-12-20").get("heart"),"14");
  assert.equal(assigned.get("2026-12-21").get("uma"),"01");
  assert.equal(sceneByName("soc","19"),"./art/soc/19.webp");
  assert(screenshots.some(shot=>shot.key==="soc"&&shot.scene==="19"&&shot.date==="2026-12-20"));
});
