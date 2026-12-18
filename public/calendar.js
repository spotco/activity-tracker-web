import { addDays, localDate } from "./core.js";
import { buildIndex, groups, groupFor, intentions, weekBuckets, summarizeWeek, weekOf, nextMonth, format, duration } from "./calendar-model.js";
import { catalog } from "./art-catalog.js";
import { titles, games, apps, dayArt, recordArt, identify, nextVisit, scene, portrait, launchOrder, calendarCoverOverrides } from "./calendar-art.js";

const $ = id => document.getElementById(id);
const paths = {
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h1m5 0h1',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  game:'M7 6h10q3 0 4 6l1 5q0 4-4 1l-2-2H8l-2 2q-4 3-4-1l1-5q1-6 4-6ZM6 11h4m-2-2v4m7-1h.2m2.3-2h.2',
  refresh:'M20 9a8 8 0 0 0-14-3L3 9m0-5v5h5m-4 6a8 8 0 0 0 14 3l3-3m0 5v-5h-5',
  flag:'M5 21V4c5-5 9 5 15 0v10c-6 5-10-5-15 0',
  shuffle:"M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-1 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3",
  chart:'M4 20v-6m5 6V8m6 12V4m5 16V10',
  check:'m4 12 5 5L20 6', x:'M6 6l12 12M6 18 18 6',
  left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 21v-2q0-5 7-5t7 5v2',
};
const icon = name => `<svg class="icon i-${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
document.querySelectorAll("[data-icon]").forEach(el => el.outerHTML = icon(el.dataset.icon));

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const shortDate = date => format(date,{month:"short",day:"numeric"});
const fullDate = date => format(date,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
const estimation = d => d.dateQuality === "confirmed" ? "" : "~";
const shortGame = name => ({
  "Sword of Convallaria":"SoC", "Genshin Impact":"Genshin", "Honkai: Star Rail":"Star Rail",
  "Hello Kitty Island Adventure":"HKIA",
})[name] || name;
const entryLabel = (entry, featured=false) => {
  const caption = entry.customFields?.calendar_caption;
  return featured && typeof caption === "string" && caption.trim()
    ? caption.trim() : entry.subject.split(" — ")[0];
};
const visit = nextVisit();
const dateSeed = date => visit + Math.floor(Date.parse(date)/86400000);
const titleOf = key => titles[key][0];
function avatar(key, alternate=false, extraClass="") {
  return key ? `<img class="portrait${extraClass}" width="20" height="20" alt="" title="${esc(titleOf(key))}" loading="lazy" src="${portrait(key,alternate)}">` : "";
}
const mark = (record,fallback="") => avatar(recordArt(record)[0]) || fallback;
const sceneImg = (key, seed, thumb=true) =>
  `<img class="scene" alt="" loading="lazy" decoding="async" src="${scene(key,seed,thumb)}">`;

// Banner selection is cosmetic and never writes to the tracker.
let turn=visit, bannerKey, bannerIndex;
function banner(key,slot) {
  bannerKey=key;
  bannerIndex=slot%catalog[key].scenes.length;
  $("panorama").src=scene(key,bannerIndex);
  $("gallery").innerHTML=avatar(key,true)+`<span>${esc(titleOf(key))}</span>${icon("down")}`;
  $("gallery").setAttribute("aria-label","Choose artwork · "+titleOf(key));
}
function cycleBanner() {
  const key=launchOrder[turn%launchOrder.length];
  banner(key, Math.floor(turn/launchOrder.length));
  turn++;
}
function galleryGrid(key) {
  return catalog[key].scenes.map((_,i)=>
    `<button class="choice" data-scene="${i}" aria-label="Use ${esc(titleOf(key))} scene ${i+1}" aria-pressed="${key===bannerKey&&i===bannerIndex}">${sceneImg(key,i)}</button>`
  ).join("");
}
$("shuffle").onclick=cycleBanner;
$("gallery").onclick=()=>{
  const options=group=>Object.keys(group).filter(k=>catalog[k]).map(k=>
    `<option value="${k}" ${k===bannerKey?"selected":""}>${esc(titleOf(k))}</option>`).join("");
  show("Choose a banner",`<label class="artPicker">Game or app<select id="collection">
    <optgroup label="Games">${options(games)}</optgroup>
    <optgroup label="Apps">${options(apps)}</optgroup></select>${icon("down")}</label>
    <div id="choices">${galleryGrid(bannerKey)}</div>`);
  $("collection").onchange=e=>{$("choices").innerHTML=galleryGrid(e.target.value)};
  $("choices").onclick=e=>{
    const tile=e.target.closest("[data-scene]");
    if(!tile)return;
    banner($("collection").value, Number(tile.dataset.scene));
    closeDialog(false);
  };
};
cycleBanner();

function coverPicture(key,date) {
  const override=calendarCoverOverrides[date];
  const seed=override?.key===key ? override.scene : dateSeed(date);
  return sceneImg(key,seed,false)+
    `<span class="coverTitle">${avatar(key)}${esc(titleOf(key))}</span>`;
}
function dayCover(date,day,detail=false) {
  const {cover,keys}=dayArt(day);
  if(!cover)return "";
  return `<div class="dayCover">${coverPicture(cover,date)}</div>`+
    (detail&&keys.length>1 ? `<div class="dayStrip" role="group" aria-label="Artwork for this day">${keys.map(key=>
      `<button data-art="${key}" aria-label="Show ${esc(titleOf(key))} artwork" aria-pressed="${key===cover}">${avatar(key)}</button>`
    ).join("")}</div>` : "");
}
function orderJournal(entries) {
  const featured=entries.filter(entry=>entry.customFields?.calendar_highlight===true);
  return featured.length ? [...featured,...entries.filter(entry=>entry.customFields?.calendar_highlight!==true)] : entries;
}
const color = id => `<i class="swatch ${id}"></i>`;
const plural = (n,one,many=one+"s") => n+" "+(n===1?one:many);
const grid = $("weeks"), dialog = $("detail"), peek = $("peek");
let index, state, today, focusDate, displayedMonth, firstWeek, sunday, tipTimer, jumpYear, reviewWeek;
let deadlineScope="all", deadlineGame="all", hasLoadedState=false;
const weeks = 25, center = 10;
const rowHeight = () => grid.firstElementChild.getBoundingClientRect().height;
const offset = () => Math.round(grid.scrollTop/rowHeight());
const categories = data => Object.keys(groups).filter(id => data.times[id]);
function bar(data, scale=data.minutes) {
  if(!data.minutes) return "";
  return `<span class="bar" aria-hidden="true">${categories(data).map(id =>
    `<i class="${id}" style="width:${100*data.times[id]/scale}%"></i>`).join("")}</span>`;
}
function breakdown(data) {
  return `<div class="breakdown">${categories(data).map(id=>
    `<div>${color(id)}${groups[id]}<strong>${duration(data.times[id])}</strong></div>`).join("")}</div>`;
}
function timeSummary() {
  const data=$("period").value==="visible" ? index.range(35,addDays(firstWeek,offset()*7+34)) : index.range(Number($("period").value));
  $("summary").innerHTML = `<div class="number">${data.minutes ? duration(data.minutes) : "No timed entries"}</div>
    ${bar(data)}${breakdown(data)}
    <div class="journalTotal">${icon("book")}${plural(data.journal.length,"journal entry","journal entries")} without time</div>`;
}
function dateDistance(start,end) {
  return Math.round((Date.parse(end+"T12:00:00Z")-Date.parse(start+"T12:00:00Z"))/86400000);
}
function rangeLabel(start,end) {
  const startYear=start.slice(0,4), endYear=end.slice(0,4);
  const startDay=Number(start.slice(-2)), endDay=Number(end.slice(-2));
  if(startYear===endYear && start.slice(0,7)===end.slice(0,7)) return `${format(start,{month:"short"})} ${startDay}–${endDay}, ${endYear}`;
  const first=format(start,{month:"short",day:"numeric"});
  const last=format(end,{month:"short",day:"numeric"});
  return startYear===endYear ? `${first}–${last}, ${endYear}` : `${first}, ${startYear}–${last}, ${endYear}`;
}
function weekBarRow(label,data,scale) {
  const segments=Object.keys(groups).filter(id=>data.byCategory[id]>0).map(id=>
    `<i class="${id}" style="width:${100*data.byCategory[id]/data.minutes}%"></i>`).join("");
  const width=data.minutes?100*data.minutes/scale:0;
  const value=data.minutes?duration(data.minutes):"No timed entries";
  return `<div class="weekBarRow"><span>${label}</span><span class="weekTrack" role="img" aria-label="${esc(label)}: ${esc(value)} tracked"><span class="weekStack" style="width:${width}%">${segments}</span></span><strong>${esc(value)}</strong></div>`;
}
function dimensionRows(title,now,prior,labels) {
  const keys=Object.keys(labels).filter(id=>now[id]||prior[id]);
  return `<section class="weekDimension"><h4>${esc(title)}</h4>${keys.length?`<div class="weekDimHeading"><span>Type</span><span>This</span><span>Prior</span></div>${keys.map(id=>
    `<div><span>${esc(labels[id])}</span><b>${duration(now[id]||0)}</b><small>${duration(prior[id]||0)}</small></div>`).join("")}`:`<p>No timed minutes recorded.</p>`}</section>`;
}
function renderWeekAgenda() {
  if(!index||!reviewWeek)return;
  const end=addDays(reviewWeek,6);
  $("week-agenda-range").textContent=rangeLabel(reviewWeek,end);
  const rows=Array.from({length:7},(_,i)=>addDays(reviewWeek,i)).filter(date=>{
    const d=index.get(date);
    return d.entries.length||d.deadlines.length||d.done.length;
  });
  if(!rows.length){
    $("week-agenda-days").innerHTML='<p class="agendaEmpty">No saved records this week. Blank dates are not assessed.</p>';
    return;
  }
  $("week-agenda-days").innerHTML=rows.map(date=>{
    const d=index.get(date), journal=orderJournal(d.journal);
    const featured=e=>e.customFields?.calendar_highlight===true;
    const counts=[d.minutes?duration(d.minutes)+" tracked":"",d.journal.length?plural(d.journal.length,"journal entry","journal entries"):"",
      d.deadlines.length?plural(d.deadlines.length,"open deadline"):"",d.done.length?plural(d.done.length,"completed item"):""]
      .filter(Boolean).join(" · ");
    const previews=[
      ...journal.slice(0,2).map(e=>`<span class="agendaItem journalItem">${mark(e,icon("book"))}<span>${esc(entryLabel(e,featured(e)))}</span></span>`),
      ...d.timed.slice(0,1).map(e=>`<span class="agendaItem timedItem">${mark(e,color(groupFor(e)))}<span>${esc(e.subject)}${e.minutes?` · ${duration(e.minutes)}`:""}</span></span>`),
      ...d.deadlines.slice(0,2).map(item=>`<span class="agendaItem deadlineItem">${mark(item,icon("flag"))}<span>${esc(estimation(item)+shortGame(item.game)+": "+item.title)}</span></span>`),
    ];
    return `<button type="button" class="agendaDay" data-agenda-date="${date}">
      <span class="agendaDate"><strong>${format(date,{weekday:"short"})}</strong><span>${format(date,{month:"short",day:"numeric"})}</span></span>
      <span class="agendaBody"><span class="agendaCounts">${esc(counts)}</span><span class="agendaItems">${previews.length?previews.join(""):'<span class="agendaItem">Saved record</span>'}</span></span>${icon("right")}</button>`;
  }).join("");
}
function renderWeekReview() {
  if(!state||!reviewWeek)return;
  renderWeekAgenda();
  const fullEnd=addDays(reviewWeek,6);
  $("review-range").textContent=rangeLabel(reviewWeek,fullEnd);
  const elapsedDays=reviewWeek>today?0:Math.min(7,dateDistance(reviewWeek,today)+1);
  if(!elapsedDays){
    $("week-review").innerHTML=`<p class="weekEmpty">This week has not started. Future dates are not counted as zero time.</p>`;
    return;
  }
  const currentEnd=addDays(reviewWeek,elapsedDays-1);
  const previousStart=addDays(reviewWeek,-7), previousEnd=addDays(previousStart,elapsedDays-1);
  const inRange=(start,end)=>state.entries.filter(entry=>entry.date>=start&&entry.date<=end);
  const current=summarizeWeek(inRange(reviewWeek,currentEnd));
  const previous=summarizeWeek(inRange(previousStart,previousEnd));
  const scale=Math.max(1,current.minutes,previous.minutes);
  const currentLabel=rangeLabel(reviewWeek,currentEnd)+(elapsedDays<7?" so far":"");
  const previousLabel=rangeLabel(previousStart,previousEnd);
  const delta=current.minutes-previous.minutes;
  const deltaText=current.minutes===0&&previous.minutes===0?"Neither span has timed entries recorded.":
    delta===0?"The recorded totals match for these spans.":
    `Change in recorded time: ${delta>0?"+":"−"}${duration(Math.abs(delta))}.`;
  const coverage=`Entries on ${current.coveredDays}/${elapsedDays} elapsed ${elapsedDays===1?"date":"dates"}; dates without entries have unknown coverage.`;
  const bucketRows=weekBuckets.map(bucket=>`<div class="weekBucketRow ${bucket.id}"><span>${esc(bucket.label)}</span><b>${duration(current.buckets[bucket.id])}</b><small>${duration(previous.buckets[bucket.id])}</small></div>`).join("");
  const categoryNames={...groups};
  for(const category of [...Object.keys(current.byCategory),...Object.keys(previous.byCategory)]){
    categoryNames[category]=state.categories?.find(item=>item.id===category)?.name||categoryNames[category]||category;
  }
  const categories={};
  for(const id of Object.keys(categoryNames))if(current.byCategory[id]||previous.byCategory[id])categories[id]=categoryNames[id];
  const displacement=current.displaced.length?`<div class="displacedList"><h4>Entries that name a displaced activity</h4><ul>${current.displaced.slice(0,4).map(([activity,item])=>
    `<li><span>${esc(activity)}</span><small>${item.entries} ${item.entries===1?"entry":"entries"}; ${item.minutes?duration(item.minutes)+" logged":"no duration"}${item.untimed?`, ${item.untimed} untimed` : ""}</small></li>`).join("")}</ul></div>`:
    `<div class="displacedList"><h4>Entries that name a displaced activity</h4><p>None recorded for this period.</p></div>`;
  $("week-review").innerHTML=`
    <div class="weekTotals">
      <div><span class="weekMetricLabel">Selected period</span><strong>${current.minutes?duration(current.minutes):"No timed entries"}</strong><small>${esc(currentLabel)}</small></div>
      <div><span class="weekMetricLabel">Previous comparable period</span><strong>${previous.minutes?duration(previous.minutes):"No timed entries"}</strong><small>${esc(previousLabel)}</small></div>
    </div>
    <p class="weekTrend">${esc(deltaText)}</p>
    <div class="weekCounts"><span><b>${current.untimedCount}</b> untimed ${current.untimedCount===1?"entry":"entries"}<small>previous ${previous.untimedCount}</small></span><span>This <b>${current.coveredDays}/${elapsedDays}</b> dates</span><span>Prior <b>${previous.coveredDays}/${elapsedDays}</b> dates</span></div>
    <p class="weekCoverage">${esc(coverage)}</p>
    <div class="weekBars" aria-label="Compare tracked time by category">${weekBarRow("This",current,scale)}${weekBarRow("Prior",previous,scale)}</div>
    <div class="weekBucketHeading"><span>Activity classification</span><span>This</span><span>Prior</span></div>
    <div class="weekBuckets">${bucketRows}</div>
    <details class="weekMore"><summary>Category and intention breakdown</summary>
      <div class="weekDimensions">${dimensionRows("By category",current.byCategory,previous.byCategory,categories)}${dimensionRows("By intention",current.byIntention,previous.byIntention,intentions)}</div>
      ${displacement}
      <p class="weekNote">Buckets combine explicit labels: planned gaming, planned development, necessary intent in work categories, any unwanted diversion, and the remainder. Category and intention totals above stay independent. Only positive recorded minutes count; foreground app logs remain aggregates. Displacement labels are recorded context; logged minutes describe the session, not the time displaced.</p>
    </details>`;
}
function deadlineLine(d, list=false) {
  const key=identify(d.game)[0];
  const near=d.date===today ? "Today" : d.date===addDays(today,1) ? "Tomorrow" : "";
  const date=shortDate(d.date).split(" ");
  return `<button class="due" data-day="${esc(d.date)}" data-event="${esc(d.id)}">
    ${key?sceneImg(key,dateSeed(d.date)+1+index.get(d.date).deadlines.indexOf(d)):""}
    <span class="badge ${near?'near':''}">${date[0]}<b>${date[1]}</b></span>
    <span class="copy"><span class="game">${avatar(key)}${esc(d.game)}${near?`<em>${near}</em>`: ""}${estimation(d)?`<em class="${list?"estimatedTarget":""}">${list?"Estimated target date":"Est."}</em>`:""}${list && d.date.slice(0,4)!==today.slice(0,4)?' · '+d.date.slice(0,4):""}</span>
      <span class="dueTitle">${esc(d.title)}</span></span>${icon("right")}</button>`;
}
function dayCell(date) {
  const day = index.get(date), { journal, timed, minutes, deadlines, done } = day;
  const isToday = today===date, due=deadlines[0], number=Number(date.slice(-2));
  const deadlineGames=[...new Set(deadlines.map(item=>item.game).filter(Boolean))];
  const visibleDeadlineGames=deadlineGames.slice(0,2);
  const extraDeadlineCount=Math.max(0,deadlines.length-visibleDeadlineGames.length);
  const estimatedDeadlines=deadlines.filter(estimation).length;
  const highlighted=orderJournal(journal), curated=journal.some(e=>e.customFields?.calendar_highlight===true);
  const highlights=highlighted.slice(0,2), hidden=journal.length-highlights.length;
  const primary=highlights[0] || (!journal.length?timed[0]:null), secondary=highlights[1];
  const {cover,keys}=dayArt(day);
  const labeled=[primary,due?null:secondary].filter(Boolean).map(e=>recordArt(e)[0]);
  const others=[cover,...keys.filter(key=>games[key]&&key!==cover)]
    .filter(key=>key&&!labeled.includes(key)).slice(0,3);
  const chip=(e, tail=0, second=false, featured=false)=>`<span class="highlight${second?' second':''}${featured?' curated':''}">${mark(e,journal.length?icon("book"):color(groupFor(e)))}<span>${esc(entryLabel(e,featured))}</span>${tail>0?`<small>+${tail}</small>`:""}</span>`;
  const month=number===1 ? format(date,{month:"short"})+" " : "";
  const compact=minutes>=60 ? Math.floor(minutes/60)+":"+String(minutes%60).padStart(2,"0") : duration(minutes);
  const activities = [
    fullDate(date), minutes ? duration(minutes) : "", journal.length?plural(journal.length,"journal entry","journal entries"):"",
    due ? plural(deadlines.length,"deadline"):"", estimatedDeadlines?plural(estimatedDeadlines,"estimated target date"):"",
    done.length?done.length+" completed":"", ...highlights.map(e=>entryLabel(e,curated)), primary?.subject, ...deadlineGames,
  ].filter(Boolean).join(", ");
  return `<button class="day${isToday?" current":""}${date>today?" future":""}" data-date="${date}" tabindex="${date===focusDate?0:-1}" aria-label="${esc(activities)}" ${isToday?'aria-current="date"':""}>
    ${cover?sceneImg(cover,dateSeed(date)):""}
    <span class="dateLine"><span class="dateNumber${month?" first":""}">${month}${number}</span>
      ${done.length?icon("check"):""}${minutes?`<strong><span class="longTime">${duration(minutes)}</span><span class="shortTime">${compact}</span></strong>`:""}</span>
    ${bar(day,Math.max(480,minutes))}
    ${cover?`<span class="artLine" aria-hidden="true">${avatar(cover,false," compactCover")}${others.map(k=>avatar(k)).join("")}</span>`:""}
    ${primary?chip(primary,highlights.length===1?hidden:0,false,curated):""}
    ${secondary?chip(secondary,hidden,true,curated):""}
    ${journal.length>1?`<small class="mobileCount">+${journal.length-1}</small>`:""}
    ${due?`<span class="dueChip" title="${esc(deadlineGames.join(", "))}">${icon("flag")}${estimatedDeadlines?"~":""}${visibleDeadlineGames.map(game=>`<span>${esc(shortGame(game))}</span>`).join("")}${extraDeadlineCount?`<small class="wideDue">+${extraDeadlineCount}</small>`:""}${deadlines.length>1?`<small class="compactDue">+${deadlines.length-1}</small>`:""}</span>`:""}
  </button>`;
}
function title(month) {
  if(month===displayedMonth) return;
  displayedMonth=month;
  $("month").textContent=format(month+"-01",{month:"long"});
  $("year").textContent=month.slice(0,4);
  grid.querySelectorAll(".day").forEach(el=>el.classList.toggle("outside",!el.dataset.date.startsWith(month)));
}
function render(top, active=top, month=addDays(top,14).slice(0,7)) {
  anchorMonth=month;
  firstWeek=addDays(top,-center*7);
  focusDate=active>=top && active<=addDays(top,34)?active:top;
  grid.innerHTML=Array.from({length:weeks},(_,i)=>
    `<div class="week">${Array.from({length:7},(_,j)=>dayCell(addDays(firstWeek,7*i+j))).join("")}</div>`).join("");
  displayedMonth=null;
  title(month);
  grid.scrollTop=center*rowHeight();
  if($("period").value==="visible")timeSummary();
}
function goToday() {
  reviewWeek=weekOf(today,sunday);
  render(addDays(reviewWeek,-14),today,today.slice(0,7));
  renderWeekReview();
}
function goMonth(date) {
  reviewWeek=weekOf(date,sunday);
  render(addDays(reviewWeek,-14),date,date.slice(0,7));
  renderWeekReview();
}
function moveReviewWeek(step) {
  reviewWeek=addDays(reviewWeek,step*7);
  render(addDays(reviewWeek,-14),reviewWeek,reviewWeek.slice(0,7));
  renderWeekReview();
}
function hideTip() {
  clearTimeout(tipTimer);
  peek.hidden=true;
}
let scrollTimer, anchorMonth;
grid.addEventListener("scroll",()=>{
  hideTip();
  clearTimeout(scrollTimer);
  scrollTimer=setTimeout(()=>{
    const pos=offset(), top=addDays(firstWeek,pos*7);
    title(pos===center ? anchorMonth : addDays(top,17).slice(0,7));
    if($("period").value==="visible")timeSummary();
    const centeredWeek=weekOf(addDays(top,14),sunday);
    if(centeredWeek!==reviewWeek){reviewWeek=centeredWeek;renderWeekReview();}
    if(focusDate<top || focusDate>addDays(top,34)) {
      grid.querySelector('[tabindex="0"]').tabIndex=-1;
      focusDate=top;
      grid.querySelector('[data-date="'+top+'"]').tabIndex=0;
    }
    if(pos<3 || pos>weeks-8) {
      const focused=grid.contains(document.activeElement);
      const selected=document.activeElement.dataset.date;
      render(top,selected>=top && selected<=addDays(top,34)?selected:top,displayedMonth);
      if(focused) grid.querySelector('[tabindex="0"]').focus({preventScroll:true});
    }
  },100);
});
let lastHeight;
new ResizeObserver(()=>{
  if(!firstWeek)return;
  const h=rowHeight();
  if(lastHeight && h!==lastHeight)grid.scrollTop=Math.round(grid.scrollTop/lastHeight)*h;
  lastHeight=h;
}).observe(grid);

function preview(el) {
  hideTip();
  const date=el.dataset.date, d=index.get(date);
  if(!(d.entries.length || d.deadlines.length || d.done.length))return;
  tipTimer=setTimeout(()=>{
    const journal=orderJournal(d.journal);
    const featured=journal.filter(e=>e.customFields?.calendar_highlight===true);
    const ordinary=journal.filter(e=>e.customFields?.calendar_highlight!==true);
    const items=[...featured.map(e=>mark(e,icon("book"))+esc(entryLabel(e,true))),
      ...d.deadlines.map(x=>mark(x,icon("flag"))+esc(estimation(x)+x.game+" · "+x.title)),
      ...ordinary.map(e=>mark(e,icon("book"))+esc(entryLabel(e))),
      ...d.timed.map(e=>mark(e,color(groupFor(e)))+esc(e.subject)+" · "+duration(e.minutes)),
      ...d.done.map(x=>icon("check")+esc(x.title))];
    peek.innerHTML=`${dayCover(date,d)}<strong>${fullDate(date)}</strong>${d.minutes?`<div>${duration(d.minutes)} tracked</div>${breakdown(d)}`:""}
      ${items.slice(0,4).map(x=>`<p>${x}</p>`).join("")}<footer>${items.length>4?"+"+(items.length-4)+" more · ":""}Open day for details</footer>`;
    peek.hidden=false;
    const r=el.getBoundingClientRect(), w=peek.offsetWidth, h=peek.offsetHeight;
    peek.style.left=Math.max(8,r.right+w+12<innerWidth?r.right+8:r.left-w-8)+"px";
    peek.style.top=Math.max(8,Math.min(innerHeight-h-8,r.top))+"px";
  },180);
}
grid.addEventListener("pointerover",e=>{
  const el=e.target.closest(".day");
  if(el && !el.contains(e.relatedTarget) && e.pointerType==="mouse" && !dialog.open)preview(el);
});
grid.addEventListener("pointerleave",hideTip);
grid.addEventListener("pointerout",e=>{
  const el=e.target.closest(".day");
  if(el && !el.contains(e.relatedTarget))hideTip();
});
grid.addEventListener("focusout",hideTip);
grid.addEventListener("focusin",e=>{
  if(e.target.matches(".day:focus-visible"))preview(e.target);
});
grid.addEventListener("keydown",e=>{
  const delta=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7})[e.key];
  if(e.key==="Escape")hideTip();
  if(!delta)return;
  e.preventDefault();
  const start=e.target.dataset.date || focusDate;
  focusDate=addDays(start,delta);
  const focusedWeek=weekOf(focusDate,sunday);
  if(focusedWeek!==reviewWeek){reviewWeek=focusedWeek;renderWeekReview();}
  let el=grid.querySelector(`[data-date="${focusDate}"]`);
  if(!el){
    render(weekOf(focusDate,sunday),focusDate);
    el=grid.querySelector('[tabindex="0"]');
  }
  grid.querySelector('[tabindex="0"]').tabIndex=-1;
  el.tabIndex=0;
  el.focus({preventScroll:true});
  el.scrollIntoView({block:"nearest"});
});

function show(heading, body) {
  hideTip();
  $("heading").textContent=heading;
  $("content").innerHTML=body;
  if(!dialog.open)dialog.showModal();
  $("content").scrollTop=0;
}
function deadlineBrowserHtml() {
  const games=[...new Set([...index.upcoming,...index.past].map(item=>item.game).filter(game=>typeof game==="string"&&game.trim()))]
    .sort((a,b)=>a.localeCompare(b));
  if(deadlineGame!=="all"&&!games.includes(deadlineGame))deadlineGame="all";
  const gameOptions=[`<option value="all" ${deadlineGame==="all"?"selected":""}>All games</option>`,
    ...games.map(game=>`<option value="${esc(game)}" ${game===deadlineGame?"selected":""}>${esc(game)}</option>`)].join("");
  const controls=`<div class="deadlineControls">
    <label class="deadlineGameFilter"><span>Filter by game</span><span class="deadlineSelect"><select id="deadline-game-filter" aria-label="Filter deadlines by game">${gameOptions}</select>${icon("down")}</span></label>
    <div class="deadlineModes" role="group" aria-label="Deadline date range">
      <button type="button" data-deadline-scope="all" aria-pressed="${deadlineScope==="all"}">All open</button>
      <button type="button" data-deadline-scope="14" aria-pressed="${deadlineScope==="14"}">Next 14 days</button>
    </div>
  </div>`;
  const filter=list=>list.filter(item=>deadlineGame==="all"||item.game===deadlineGame);
  const list=(items,empty)=>items.length?items.map(item=>deadlineLine(item,true)).join(""):`<p class="deadlineEmpty">${esc(empty)}</p>`;

  if(deadlineScope==="14"){
    const end=addDays(today,13);
    const next=filter(index.upcoming).filter(item=>item.date<=end);
    const empty=deadlineGame==="all"?"No open deadlines in this date range.":`No open ${deadlineGame} deadlines in this date range.`;
    return `${controls}<h3>Next 14 days <span class="deadlineRange">${esc(rangeLabel(today,end))}</span></h3>${list(next,empty)}`;
  }

  const upcoming=filter(index.upcoming), past=filter(index.past);
  const noUpcoming=deadlineGame==="all"?"No future open deadlines.":`No future open deadlines for ${deadlineGame}.`;
  return `${controls}<h3>Upcoming · ${upcoming.length}</h3>${list(upcoming,noUpcoming)}
    ${past.length?`<h3>Past dates · still open · ${past.length}</h3>${list(past,"No past open deadlines.")}`:""}`;
}
function updateDeadlineBrowser(focusTarget) {
  $("content").innerHTML=deadlineBrowserHtml();
  if(focusTarget==="game")$("deadline-game-filter").focus();
  if(focusTarget==="scope")$("content").querySelector(`[data-deadline-scope="${deadlineScope}"]`)?.focus();
}
function deadlineDetail(d) {
  const link=/^https?:\/\//i.test(d.sourceUrl||"") ?
    `<a class="link" href="${esc(d.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source${d.checkedOn?" · checked "+esc(d.checkedOn):""}</a>`:"";
  const target=estimation(d)?"Estimated target date":"Confirmed target date";
  return `<article data-id="${esc(d.id)}"><div class="meta">${mark(d)}${d.done?icon("check")+"Completed · ":icon("flag")}
    ${esc(d.game)} · ${estimation(d)?"Estimated":"Confirmed"} · ${d.priority==="hard"?"Hard":"Soft"}</div>
    <h4>${esc(d.title)}</h4><p class="deadlineTarget"><strong>${target}: ${esc(fullDate(d.date))}.</strong> This tracker records a date only; no exact cutoff time is implied.</p>
    <p>${esc(d.notes)}</p>${link}</article>`;
}
function entryDetail(e) {
  const id=groupFor(e);
  const name=state.categories?.find(c=>c.id===e.categoryId)?.name || groups[id];
  const extra=`${e.displacedActivity?`<p>Displaced ${esc(e.displacedActivity)}</p>`:""}${e.note?`<p>${esc(e.note)}</p>`:""}`;
  const related=recordArt(e).slice(1);
  const details=related.length?`<div class="related">${related.map(key=>`<span>${avatar(key)}${esc(titleOf(key))}</span>`).join("")}</div>`:"";
  const title=`<span class="session">${mark(e,color(id))}<span>${esc(e.subject)}</span>${e.minutes?`<strong>${duration(e.minutes)}</strong>`:""}</span>
    <span class="meta">${esc(name)} · ${esc(intentions[e.intention] || "Unclassified")}</span>`;
  const fields=e.customFields||{};
  const canFeature=!Number.isInteger(e.minutes)||e.minutes<=0;
  const editor=canFeature?`<div class="featureEditor" data-feature-for="${esc(e.id)}">
    <label class="featureCheck"><input type="checkbox" data-feature-toggle ${fields.calendar_highlight===true?"checked":""}>Feature on calendar</label>
    <label class="featureCaption">Caption <input type="text" data-feature-caption maxlength="60" value="${esc(fields.calendar_caption||"")}" placeholder="Use entry title"></label>
    <button class="saveFeature" type="button" data-save-feature="${esc(e.id)}">Save</button>
    <span class="featureStatus" role="status"></span></div>`:"";
  return `<details class="entryDetail" data-entry-id="${esc(e.id)}" open><summary>${title}</summary>${details}${extra}${editor}</details>`;
}
async function saveFeature(id, button) {
  const editor=[...dialog.querySelectorAll("[data-feature-for]")].find(el=>el.dataset.featureFor===id);
  const entry=state.entries.find(el=>el.id===id);
  if(!editor||!entry||(Number.isInteger(entry.minutes)&&entry.minutes>0))return;
  const highlighted=editor.querySelector("[data-feature-toggle]").checked;
  const caption=editor.querySelector("[data-feature-caption]").value.trim();
  const status=editor.querySelector(".featureStatus");
  if(caption.length>60){status.textContent="Keep captions to 60 characters.";return;}
  button.disabled=true;status.textContent="Saving…";
  try {
    const response=await fetch("/api/actions",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"entry.highlight",id,highlighted,caption})});
    const result=await response.json();
    if(!response.ok||result.error)throw new Error(result.error||"Could not save this highlight.");
    entry.customFields={...(entry.customFields||{})};
    if(highlighted)entry.customFields.calendar_highlight=true;else delete entry.customFields.calendar_highlight;
    if(caption)entry.customFields.calendar_caption=caption;else delete entry.customFields.calendar_caption;
    index=buildIndex(state,today);
    const visibleTop=addDays(firstWeek,7*offset()), month=displayedMonth;
    render(visibleTop,focusDate,month);
    openDay(entry.date);
    const saved=[...dialog.querySelectorAll("[data-feature-for]")].find(el=>el.dataset.featureFor===id);
    if(saved)saved.querySelector(".featureStatus").textContent="Saved";
  } catch(error) {
    status.textContent=error instanceof Error?error.message:"Could not save this highlight.";
    button.disabled=false;
  }
}
function isDayKey(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||""))return false;
  const year=Number(value.slice(0,4));
  if(year<1001||year>9998)return false;
  const parsed=new Date(value+"T12:00:00Z");
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}
function readDayPermalink() {
  const url=new URL(location.href), value=url.searchParams.get("date");
  if(value===null)return null;
  if(isDayKey(value))return value;
  url.searchParams.delete("date");
  history.replaceState(history.state,"",url);
  return null;
}
function setDayPermalink(date,replace=false) {
  if(!isDayKey(date))return;
  const url=new URL(location.href);
  if(url.searchParams.get("date")===date)return;
  url.searchParams.set("date",date);
  history[replace?"replaceState":"pushState"]({calendarDate:date},"",url);
}
function clearDayPermalink() {
  const url=new URL(location.href);
  if(!url.searchParams.has("date"))return;
  url.searchParams.delete("date");
  history.replaceState(history.state,"",url);
}
function closeDialog(clearLink=true) {
  if(clearLink)clearDayPermalink();
  if(dialog.open)dialog.close();
}
function openDay(date,eventId,options={}) {
  if(options.updatePermalink!==false)setDayPermalink(date,options.replace===true);
  const d=index.get(date);
  show(fullDate(date), `${dayCover(date,d,true)}${d.minutes?`<div class="number">${duration(d.minutes)} tracked</div>${bar(d)}${breakdown(d)}`:""}
    ${d.deadlines.length?`<h3>Deadlines</h3>${d.deadlines.map(deadlineDetail).join("")}`:""}
    ${d.journal.length?`<h3>Journal · no time recorded</h3>${orderJournal(d.journal).map(entryDetail).join("")}`:""}
    ${d.timed.length?`<h3>Time log</h3>${d.timed.map(entryDetail).join("")}`:""}
    ${d.done.length?`<h3>Completed</h3>${d.done.map(deadlineDetail).join("")}`:""}
    ${!d.entries.length&&!d.deadlines.length&&!d.done.length?"<p>No entries or deadlines for this day.</p>":""}`);
  const strip=dialog.querySelector(".dayStrip");
  if(strip)strip.onclick=event=>{
    const button=event.target.closest("[data-art]");
    if(!button)return;
    const key=button.dataset.art;
    strip.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(button===b)));
    dialog.querySelector(".dayCover").innerHTML=coverPicture(key,date);
  };
  if(eventId)Array.from(dialog.querySelectorAll("article")).find(a=>a.dataset.id===eventId)?.scrollIntoView({block:"nearest"});
}
function picker() {
  show("Jump to month", `<div class="step"><button aria-label="Previous year" data-step="-1">${icon("left")}</button>
    <strong>${jumpYear}</strong><button aria-label="Next year" data-step="1">${icon("right")}</button></div>
    <div class="months">${Array.from({length:12},(_,i)=>{
      const m=jumpYear+"-"+String(i+1).padStart(2,"0");
      return `<button data-month="${m}" class="${m===displayedMonth?"chosen":""}">${format(m+"-01",{month:"short"})}</button>`;
    }).join("")}</div>`);
}
$("jump").onclick=()=>{jumpYear=Number(displayedMonth.slice(0,4));picker()};
$("close").onclick=()=>closeDialog();
dialog.addEventListener("cancel",clearDayPermalink);
dialog.onclick=e=>{if(e.target===dialog){
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();
}};
document.addEventListener("click",e=>{
  const button=e.target.closest("button");
  if(!button)return;
  const {date,day,event,month,step,agendaDate}=button.dataset;
  if(button.dataset.saveFeature){saveFeature(button.dataset.saveFeature,button);return;}
  if(agendaDate){openDay(agendaDate);return;}
  if(button.id==="review-prev"){moveReviewWeek(-1);return;}
  if(button.id==="review-next"){moveReviewWeek(1);return;}
  if(step){jumpYear=Math.min(9998,Math.max(1001,jumpYear+Number(step)));picker()}
  if(month){closeDialog();goMonth(month+"-01")}
  if(date) {
    const previous=grid.querySelector('[tabindex="0"]');
    if(previous)previous.tabIndex=-1;
    button.tabIndex=0;
    focusDate=date;
    reviewWeek=weekOf(date,sunday);
    renderWeekReview();
    openDay(date);
    return;
  }
  if(day){
    reviewWeek=weekOf(day,sunday);
    render(addDays(reviewWeek,-14),day,day.slice(0,7));
    renderWeekReview();
    if(dialog.open)closeDialog();
    openDay(day,event);
  }
});
window.addEventListener("popstate",()=>{
  const date=readDayPermalink();
  if(date&&index){
    reviewWeek=weekOf(date,sunday);
    render(addDays(reviewWeek,-14),date,date.slice(0,7));
    renderWeekReview();
    openDay(date,undefined,{updatePermalink:false});
  } else if(dialog.open)closeDialog(false);
});
$("back").onclick=()=>goMonth(nextMonth(displayedMonth,-1));
$("forward").onclick=()=>goMonth(nextMonth(displayedMonth,1));
$("today").onclick=goToday;
$("content").addEventListener("change",event=>{
  if(event.target.id!=="deadline-game-filter")return;
  deadlineGame=event.target.value;
  updateDeadlineBrowser("game");
});
$("content").addEventListener("click",event=>{
  const button=event.target.closest("[data-deadline-scope]");
  if(!button)return;
  deadlineScope=button.dataset.deadlineScope;
  updateDeadlineBrowser("scope");
});
$("all").onclick=()=>{
  deadlineScope="all";
  deadlineGame="all";
  show("Deadlines",deadlineBrowserHtml());
};
$("period").onchange=timeSummary;
window.addEventListener("scroll",hideTip,true);
window.addEventListener("blur",hideTip);
async function refresh() {
  if($("reload").disabled)return;
  $("reload").disabled=true;
  try {
    const response=await fetch("/api/state",{credentials:"same-origin",cache:"no-store"});
    if(response.status===401){
      location.assign("/signin-with-chatgpt?return_to=%2Fcalendar.html");
      return;
    }
    if(!response.ok)throw Error("Unable to read tracker");
    const data=await response.json();
    const linkedDate=hasLoadedState?null:readDayPermalink();
    hasLoadedState=true;
    const now=localDate(data.preferences.timezone);
    const top=firstWeek && today===now ? addDays(firstWeek,7*offset()) : null;
    index=buildIndex(data,now);
    state=data;
    sunday=data.preferences.weekStartsOn==="sunday";
    today=now;
    if(!reviewWeek)reviewWeek=weekOf(today,sunday);
    $("message").hidden=true;
    document.querySelector("main").hidden=false;
    const name=data.displayName?.split("@")[0];
    if(name)$("profile").textContent=name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase();
    $("weekdays").innerHTML=Array.from({length:7},(_,i)=>`<span>${format(addDays(weekOf(today,sunday),i),{weekday:"short"})}</span>`).join("");
    if(linkedDate){
      reviewWeek=weekOf(linkedDate,sunday);
      render(addDays(reviewWeek,-14),linkedDate,linkedDate.slice(0,7));
      renderWeekReview();
      openDay(linkedDate,undefined,{updatePermalink:false});
    } else if(top)render(top,focusDate,displayedMonth);
    else goToday();
    timeSummary();
    renderWeekReview();
    $("deadlines").innerHTML=index.upcoming.slice(0,5).map(d=>deadlineLine(d)).join("")||"<p>No upcoming deadlines.</p>";
  } catch {
    $("message").hidden=false;
    $("message").innerHTML=`${state?"Refresh failed. Showing the last loaded data.":"Couldn’t load your tracker."} <button class="link" id="retry">Try again</button>`;
    $("retry").onclick=refresh;
  } finally {
    $("reload").disabled=false;
  }
}
$("reload").onclick=refresh;
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible" && !dialog.open)refresh();
});
refresh();
