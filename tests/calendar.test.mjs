import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex, groupFor, duration, weekOf, nextMonth} from "../public/calendar-model.js";
import {localDate} from "../public/core.js";

const today = "2026-12-12";
const state = {
  entries:[
    {date:today,minutes:null,categoryId:"gaming"},
    {date:today,minutes:19,categoryId:"development",intention:"unclassified"},
    {date:today,minutes:41,categoryId:"gaming",intention:"planned"},
    {date:"2026-12-06",minutes:5,categoryId:"day_job"},
    {date:"2026-12-05",minutes:17,categoryId:"life_admin"},
    {date:"2026-12-13",minutes:12,categoryId:"other"},
    {date:"2026-12-13",minutes:8,categoryId:"social_media"},
    {date:"2026-12-11",minutes:null,customFields:{start_time:"2026-12-12T02:00:00-05:00"}},
  ],
  deadlines:[
    {date:"2026-12-16",dateQuality:"confirmed"},
    {date:"2026-12-11",dateQuality:"estimated"},
    {date:today,done:true},
    {date:today,dateQuality:"estimated"},
    {date:today,dateQuality:"confirmed"},
  ],
};
test("Use recorded dates and keep foreground time and journal context separate",()=>{
  const data=buildIndex(state,today);
  const day=data.get(today);
  assert.equal(day.minutes,60);
  assert.equal(day.journal.length,1);
  assert.equal(day.timed[0].minutes,41);
  assert.deepEqual(day.times,{gaming:41,development:19});
  assert.equal(day.timed[1].intention,"unclassified");
  assert.equal(data.get("2026-12-11").journal.length,1);
  assert.equal(data.get("2026-12-11").minutes,0);
  assert.equal(data.get("2026-10-05").entries.length,0);
});
test("Inclusive ranges, no future time, and independent historical windows",()=>{
  const data=buildIndex(state,today);
  assert.equal(data.range(7).minutes,65);
  assert.equal(data.range(7).journal.length,2);
  assert.equal(data.range(14).minutes,82);
  assert.equal(data.range(35,"2026-12-05").minutes,17);
  assert.equal(duration(65),"1h 5m");
  assert.equal(duration(60),"1h");
  assert.equal(duration(4),"4m");
});
test("Preserve date confidence, order and same-day collisions. Separate completed and older targets",()=>{
  const data=buildIndex(state,today);
  assert.equal(data.get(today).done.length,1);
  assert.equal(data.get(today).deadlines.length,2);
  assert.deepEqual(data.upcoming.map(d=>d.dateQuality),["estimated","confirmed","confirmed"]);
  assert.equal(data.past.length,1);
  assert.equal(data.upcoming[0].date,today);
});
test("Week starts, DST and year rollovers",()=>{
  assert.equal(weekOf("2026-11-01"),"2026-10-26");
  assert.equal(weekOf("2026-11-01",true),"2026-11-01");
  assert.equal(weekOf("2027-01-01"),"2026-12-28");
  assert.equal(nextMonth("2026-12",1),"2027-01-01");
  assert.equal(nextMonth("2024-03-31",-1),"2024-02-01");
  assert.equal(localDate("America/New_York",new Date("2026-12-13T01:40:00Z")),today);
});
test("Legacy domains and custom categories follow the tracker",()=>{
  assert.equal(groupFor({categoryId:"day_job",domain:"other"}),"day_job");
  assert.equal(groupFor({categoryId:"social_media"}),"social_media");
  assert.equal(buildIndex(state,today).get("2026-12-13").times.social_media,8);
  assert.equal(groupFor({categoryId:"custom",domain:"development"}),"development");
  assert.equal(groupFor({categoryId:"custom"}),"other");
  assert.equal(groupFor({category:"maintenance"}),"maintenance");
});
