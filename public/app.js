import { addDays, localDate, summarize, validateBackup } from "./core.js";

const $ = (id) => document.getElementById(id);
const TIME_ZONE = "America/New_York";
let data = null;
let periodDays = 7;
let selectedDailyDate = localDate(TIME_ZONE);

const colors = {
  gaming: "#70d8db",
  development: "#9ee3b9",
  necessary: "#edc481",
  distraction: "#efa5a5",
  other: "#bdaaff",
};
const bucketLabels = {
  gaming: "Planned gaming",
  development: "Planned development",
  necessary: "Unexpected necessary work",
  distraction: "Unwanted distractions",
  other: "Other / unclassified",
};
const domainLabels = {
  gaming: "Gaming",
  development: "Development / features",
  maintenance: "Technical work",
  life_admin: "Life / admin",
  other: "Other",
};
const intentionLabels = {
  planned: "Planned",
  necessary: "Unexpected but necessary",
  distraction: "Unwanted distraction",
  unclassified: "Unclassified",
};
const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));
const uid = () => crypto.randomUUID();
const dateObj = (date) => new Date(date + "T12:00:00Z");
const showDate = (date, options = { weekday: "short", month: "short", day: "numeric" }) =>
  dateObj(date).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
const hours = (minutes) => {
  if (minutes === null || minutes === undefined) return "Time unknown";
  if (!minutes) return "0m";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? String(h) + "h" + (m ? " " + m + "m" : "") : String(m) + "m";
};
const isKnown = (entry) => Number.isInteger(entry.minutes) && entry.minutes > 0;

function flash(message, error = false) {
  const toast = $("toast");
  toast.textContent = message;
  toast.style.background = error ? "#5a3030" : "";
  toast.classList.add("show");
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function setSaveState(message) {
  $("save-state").textContent = message;
}

async function api(action, payload = {}) {
  const response = await fetch("/api/actions", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The request failed.");
  return result;
}

async function loadState() {
  const response = await fetch("/api/state", { credentials: "same-origin" });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Could not load the private database.");
  data = result;
  return data;
}

function currentSummary() {
  return summarize(data.entries, periodDays, localDate(TIME_ZONE));
}

function renderMetrics() {
  const summary = currentSummary();
  const buckets = summary.byBucket;
  $("period-label").textContent = String(periodDays);
  $("m-total").textContent = hours(summary.total);
  $("m-game").textContent = hours(buckets.gaming);
  $("m-dev").textContent = hours(buckets.development);
  $("m-unplanned").textContent = hours(buckets.necessary + buckets.distraction);
  $("m-unknown").textContent = String(summary.unknownCount) + " entries without durations";
  $("m-driftsub").textContent = hours(buckets.necessary) + " necessary · " + hours(buckets.distraction) + " diverted";
  document.querySelectorAll("[data-days]").forEach((button) => {
    button.classList.toggle("on", Number(button.dataset.days) === periodDays);
  });
  const max = Math.max(60, ...Array.from({ length: periodDays }, (_, index) => {
    const date = addDays(localDate(TIME_ZONE), index + 1 - periodDays);
    return summary.known.filter((entry) => entry.date === date).reduce((sum, entry) => sum + entry.minutes, 0);
  }));
  $("days-plot").innerHTML = Array.from({ length: periodDays }, (_, index) => {
    const date = addDays(localDate(TIME_ZONE), index + 1 - periodDays);
    const entries = summary.known.filter((entry) => entry.date === date);
    const sum = entries.reduce((total, entry) => total + entry.minutes, 0);
    const bucketsForDay = { gaming: 0, development: 0, necessary: 0, distraction: 0, other: 0 };
    for (const entry of entries) {
      if (entry.intention === "distraction") bucketsForDay.distraction += entry.minutes;
      else if (entry.intention === "necessary") bucketsForDay.necessary += entry.minutes;
      else if (entry.intention === "planned" && entry.domain === "gaming") bucketsForDay.gaming += entry.minutes;
      else if (entry.intention === "planned" && entry.domain === "development") bucketsForDay.development += entry.minutes;
      else bucketsForDay.other += entry.minutes;
    }
    const bars = Object.keys(bucketsForDay).map((key) => {
      const minutes = bucketsForDay[key];
      return minutes ? '<div class="bar" title="' + escapeHTML(bucketLabels[key] + ": " + hours(minutes)) +
        '" style="background:' + colors[key] + ";width:" + (minutes / max * 100) + '%"></div>' : "";
    }).join("");
    return '<div class="day"><span>' + escapeHTML(showDate(date, { weekday: "short" })) +
      '</span><div class="barbg">' + bars + '</div><span style="text-align:right" class="muted">' +
      hours(sum) + "</span></div>";
  }).join("");
  $("legend").innerHTML = Object.keys(bucketLabels).map((key) =>
    '<span><i class="dot" style="background:' + colors[key] + '"></i>' + bucketLabels[key] + "</span>",
  ).join("");
  $("insight-legend").innerHTML = $("legend").innerHTML;
}

function summaryRows(title, values, names = {}) {
  const rows = Object.entries(values).sort((a, b) => b[1] - a[1]);
  return '<h3 class="mt">' + escapeHTML(title) + '</h3>' +
    (rows.length ? rows.map(([name, minutes]) =>
      '<div class="row" style="padding:7px 0;border-bottom:1px solid #283848"><span>' +
      escapeHTML(names[name] || name) + '</span><b>' + hours(minutes) + "</b></div>",
    ).join("") : '<div class="help">No recorded time in this period.</div>');
}

function renderInsights() {
  const summary = currentSummary();
  const total = summary.total || 1;
  $("category-flow").innerHTML = Object.keys(summary.byBucket).map((key) => {
    const minutes = summary.byBucket[key];
    return minutes ? '<div title="' + escapeHTML(bucketLabels[key] + ": " + hours(minutes)) +
      '" style="background:' + colors[key] + ";width:" + (minutes / total * 100) + '%"></div>' : "";
  }).join("");
  const intentionTotals = {};
  for (const entry of summary.known) {
    intentionTotals[entry.intention] = (intentionTotals[entry.intention] || 0) + entry.minutes;
  }
  const topSubjects = Object.fromEntries(Object.entries(summary.bySubject).sort((a, b) => b[1] - a[1]).slice(0, 8));
  $("category-breakdown").innerHTML =
    summaryRows("By activity domain", summary.byDomain, domainLabels) +
    summaryRows("By intention", intentionTotals, intentionLabels) +
    summaryRows("By game / project", topSubjects) +
    '<div class="help" style="margin-top:12px">' + summary.unknownCount +
    " entries have unknown duration. They are excluded from the totals.</div>";

  const plans = new Map(data.plannedSessions.map((plan) => [plan.id, plan]));
  const changes = summary.entries.filter((entry) => entry.displacedActivity || entry.plannedSessionId)
    .sort((a, b) => b.date.localeCompare(a.date));
  $("displaced-list").innerHTML = changes.length ? changes.map((entry) => {
    const plan = entry.plannedSessionId ? plans.get(entry.plannedSessionId) : null;
    const intended = plan ? plan.subject : entry.displacedActivity;
    return '<div class="entry"><div class="body"><div class="desc">' + escapeHTML(intended) +
      " → " + escapeHTML(entry.subject) + '</div><div class="meta">' + showDate(entry.date) + " · " +
      hours(entry.minutes) + " · " + escapeHTML(intentionLabels[entry.intention] || entry.intention) +
      '</div>' + (entry.note ? '<div class="notes">' + escapeHTML(entry.note) + "</div>" : "") +
      "</div></div>";
  }).join("") : '<div class="empty">No recorded substitutions in this period yet.</div>';
}

function completionFor(date, dailyId) {
  return data.dailyCompletions.find((entry) => entry.date === date && entry.dailyId === dailyId)?.completed ?? false;
}

function categoryName(idOrDomain){const c=data.categories?.find(x=>x.id===idOrDomain);return c?.name||domainLabels[idOrDomain]||idOrDomain;}
function renderDynamicFields(values={}){
  const defs=(data.fieldDefinitions||[]).filter(x=>x.recordType==="session"&&x.active);
  const host=$("entry-custom-fields");if(!host)return;
  host.innerHTML=defs.map(d=>{
    const value=values[d.key];let control="";
    if(d.fieldType==="boolean")control='<input type="checkbox" data-custom-field="'+escapeHTML(d.key)+'" '+(value===true?"checked":"")+'>';
    else if(d.fieldType==="long_text")control='<textarea data-custom-field="'+escapeHTML(d.key)+'">'+escapeHTML(value??"")+'</textarea>';
    else if(["single_choice","multi_choice"].includes(d.fieldType)){control='<select data-custom-field="'+escapeHTML(d.key)+'" '+(d.fieldType==="multi_choice"?"multiple":"")+'><option value="">Select…</option>'+((d.choices||[]).map(c=>'<option value="'+escapeHTML(c)+'" '+((Array.isArray(value)?value.includes(c):value===c)?"selected":"")+'>'+escapeHTML(c)+'</option>').join(""))+'</select>';}
    else {const t=({integer:"number",decimal:"number",date:"date",time:"time",datetime:"datetime-local",duration:"number",url:"url"})[d.fieldType]||"text";const maxLength=d.fieldType==="short_text"&&Number.isInteger(d.validation?.maxLength)?' maxlength="'+d.validation.maxLength+'"':'';control='<input type="'+t+'" data-custom-field="'+escapeHTML(d.key)+'" '+(["integer","decimal","duration"].includes(d.fieldType)?'step="'+(d.fieldType==="integer"||d.fieldType==="duration"?"1":"any")+'"':'')+maxLength+' value="'+escapeHTML(value??"")+'">';}
    return '<div class="field"><label>'+escapeHTML(d.displayName)+(d.required?' *':'')+'</label>'+control+(d.description?'<div class="help">'+escapeHTML(d.description)+'</div>':'')+'</div>';
  }).join("");
}
function getCustomFieldValues(){const values={};for(const input of document.querySelectorAll("[data-custom-field]")){const def=data.fieldDefinitions.find(x=>x.key===input.dataset.customField);if(!def)continue;let value;if(def.fieldType==="boolean")value=input.checked;else if(def.fieldType==="multi_choice")value=Array.from(input.selectedOptions).map(x=>x.value).filter(Boolean);else {value=input.value;if(value==="")continue;if(["integer","duration"].includes(def.fieldType))value=Number.parseInt(value,10);else if(def.fieldType==="decimal")value=Number(value);else if(def.fieldType==="datetime")value=new Date(value).toISOString();}values[def.key]=value;}return values;}
function renderCategoryChoices(selected=""){
  const select=$("entry-domain");if(!select)return;const cats=(data.categories||[]).filter(x=>x.active);select.innerHTML=cats.map(c=>'<option value="'+escapeHTML(c.id)+'">'+escapeHTML(c.parentId?"↳ "+c.name:c.name)+'</option>').join("");
  if(selected&&cats.some(c=>c.id===selected))select.value=selected;else if(cats.length)select.value="gaming";
  const filter=$("journal-domain");if(filter){const old=filter.value;filter.innerHTML='<option value="all">All categories</option>'+cats.map(c=>'<option value="'+escapeHTML(c.id)+'">'+escapeHTML(c.name)+'</option>').join("");if(cats.some(c=>c.id===old))filter.value=old;}
}

function renderDailies() {
  $("daily-date-input").value = selectedDailyDate;
  const dailyList = data.dailies.filter((daily) => daily.active !== false);
  $("daily-list").innerHTML = dailyList.map((daily) =>
    '<div class="daily"><input type="checkbox" data-daily-check="' + escapeHTML(daily.id) + '" ' +
    (completionFor(selectedDailyDate, daily.id) ? "checked" : "") + '><span class="name">' +
    escapeHTML(daily.name) + '</span><span class="tag ' + escapeHTML(daily.importance) + '">' +
    escapeHTML(daily.importance) + '</span><button class="iconbtn" type="button" data-edit-daily="' +
    escapeHTML(daily.id) + '">Edit</button><button class="iconbtn" type="button" data-delete-daily="' +
    escapeHTML(daily.id) + '" aria-label="Delete daily ' + escapeHTML(daily.name) + '">×</button></div>',
  ).join("") || '<div class="empty">No daily checklist items yet.</div>';
  document.querySelectorAll("[data-daily-check]").forEach((box) => {
    box.addEventListener("change", async () => {
      try {
        await api("daily.toggle", { date: selectedDailyDate, dailyId: box.dataset.dailyCheck, completed: box.checked });
        const old = data.dailyCompletions.find((entry) => entry.date === selectedDailyDate && entry.dailyId === box.dataset.dailyCheck);
        if (old) old.completed = box.checked;
        else data.dailyCompletions.push({ date: selectedDailyDate, dailyId: box.dataset.dailyCheck, completed: box.checked });
        flash("Checklist saved");
      } catch (error) {
        box.checked = !box.checked;
        flash(error.message, true);
      }
    });
  });
  document.querySelectorAll("[data-edit-daily]").forEach((button) => button.addEventListener("click", () => editDaily(button.dataset.editDaily)));
  document.querySelectorAll("[data-delete-daily]").forEach((button) => button.addEventListener("click", () => deleteDaily(button.dataset.deleteDaily)));
}

function displayEntry(entry) {
  const label = entry.minutes === null || entry.minutes === undefined ? "Time unknown" : hours(entry.minutes);
  return '<div class="entry"><div class="body"><div class="desc">' + escapeHTML(entry.subject) +
    ' · <span style="color:' + colors[entry.intention === "distraction" ? "distraction" : entry.intention === "necessary" ? "necessary" : entry.domain === "gaming" ? "gaming" : entry.domain === "development" ? "development" : "other"] +
    '">' + escapeHTML(label) + '</span></div><div class="meta">' + showDate(entry.date) + " · " +
    escapeHTML(categoryName(entry.categoryId||entry.domain)) + " · " +
    escapeHTML(intentionLabels[entry.intention] || entry.intention) + "</div>" +
    (entry.displacedActivity ? '<div class="notes">Displaced: ' + escapeHTML(entry.displacedActivity) + "</div>" : "") +
    (entry.note ? '<div class="notes">' + escapeHTML(entry.note) + "</div>" : "") +
    '</div><div class="actions"><button class="iconbtn" type="button" data-edit-entry="' +
    escapeHTML(entry.id) + '">Edit</button><button class="iconbtn" type="button" data-delete-entry="' +
    escapeHTML(entry.id) + '" aria-label="Delete entry">×</button></div></div>';
}

function attachEntryActions(container) {
  container.querySelectorAll("[data-edit-entry]").forEach((button) =>
    button.addEventListener("click", () => editEntry(button.dataset.editEntry)),
  );
  container.querySelectorAll("[data-delete-entry]").forEach((button) =>
    button.addEventListener("click", () => deleteEntry(button.dataset.deleteEntry)),
  );
}

function renderEntries(containerId, entries) {
  const container = $(containerId);
  container.innerHTML = entries.map(displayEntry).join("") ||
    '<div class="empty">No entries here yet. Log what you did above.</div>';
  attachEntryActions(container);
}

function renderJournal() {
  const filter = $("journal-filter").value;
  const domain = $("journal-domain").value;
  const search = $("journal-search").value.trim().toLowerCase();
  let entries = [...data.entries].sort((a, b) =>
    b.date.localeCompare(a.date) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
  );
  if (filter === "timed") entries = entries.filter(isKnown);
  if (filter === "unknown") entries = entries.filter((entry) => entry.minutes === null || entry.minutes === undefined);
  if (filter === "drift") entries = entries.filter((entry) => entry.intention === "distraction");
  if (filter === "necessary") entries = entries.filter((entry) => entry.intention === "necessary");
  if (filter === "planned") entries = entries.filter((entry) => entry.intention === "planned");
  if (domain !== "all") entries = entries.filter((entry) => (entry.categoryId||entry.domain) === domain);
  if (search) entries = entries.filter((entry) =>
    (entry.subject + " " + entry.note + " " + entry.displacedActivity).toLowerCase().includes(search),
  );
  renderEntries("journal-list", entries);
}

function renderRecent() {
  const entries = [...data.entries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  renderEntries("recent-list", entries);
}

function renderPlanOptions(selected = "") {
  const active = data.plannedSessions.filter((plan) => plan.status === "planned" || plan.id === selected);
  $("entry-plan").innerHTML = '<option value="">No linked plan</option>' + active.map((plan) =>
    '<option value="' + escapeHTML(plan.id) + '">' + escapeHTML(showDate(plan.date) + " · " + plan.subject) + "</option>",
  ).join("");
  $("entry-plan").value = selected;
}

function renderPlans() {
  const today = localDate(TIME_ZONE);
  const first = addDays(today, -3);
  const last = addDays(today, 14);
  const plans = [...data.plannedSessions].filter((plan) => plan.date >= first && plan.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date) || a.subject.localeCompare(b.subject));
  $("plan-list").innerHTML = plans.map((plan) =>
    '<div class="entry"><div class="body"><div class="desc">' + escapeHTML(plan.subject) + " · " +
    escapeHTML(hours(plan.plannedMinutes)) + '</div><div class="meta">' + showDate(plan.date) + " · " +
    escapeHTML(domainLabels[plan.domain] || plan.domain) + " · " + escapeHTML(plan.status) + "</div>" +
    (plan.notes ? '<div class="notes">' + escapeHTML(plan.notes) + "</div>" : "") +
    '</div><div class="actions"><button class="iconbtn" type="button" data-log-plan="' + escapeHTML(plan.id) +
    '">Log</button><button class="iconbtn" type="button" data-edit-plan="' + escapeHTML(plan.id) +
    '">Edit</button><button class="iconbtn" type="button" data-plan-status="' + escapeHTML(plan.id) +
    '" data-status=\"skipped\">Skip</button><button class="iconbtn" type="button" data-delete-plan="' +
    escapeHTML(plan.id) + '">×</button></div></div>',
  ).join("") || '<div class="empty">No plans around today. Add one if a plan would help.</div>';
  renderPlanOptions($("entry-plan").value);
  document.querySelectorAll("[data-log-plan]").forEach((button) => button.addEventListener("click", () => logPlan(button.dataset.logPlan)));
  document.querySelectorAll("[data-edit-plan]").forEach((button) => button.addEventListener("click", () => editPlan(button.dataset.editPlan)));
  document.querySelectorAll("[data-plan-status]").forEach((button) =>
    button.addEventListener("click", () => setPlanStatus(button.dataset.planStatus, button.dataset.status)),
  );
  document.querySelectorAll("[data-delete-plan]").forEach((button) => button.addEventListener("click", () => deletePlan(button.dataset.deletePlan)));
}

function gameCard(game) {
  return '<div class="game"><div class="row wrap"><div class="name">' + escapeHTML(game.name) +
    '</div><span class="tag">' + escapeHTML(game.tier) + '</span></div><div class="progress">' +
    escapeHTML(game.progress) + '</div><div class="next">Next: ' + escapeHTML(game.next || "—") +
    '</div><div class="row wrap"><button class="b small ghost" type="button" data-game-log="' +
    escapeHTML(game.id) + '">Log session →</button><button class="iconbtn" type="button" data-edit-game="' +
    escapeHTML(game.id) + '">Edit</button></div></div>';
}

function renderGames() {
  const byTier = (tier) => data.games.filter((game) => game.tier === tier).sort((a, b) =>
    Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || a.name.localeCompare(b.name),
  );
  $("game-main").innerHTML = byTier("main").map(gameCard).join("") || '<div class="empty">Add a main game.</div>';
  $("game-secondary").innerHTML = [...byTier("secondary"), ...byTier("optional")].map(gameCard).join("") ||
    '<div class="empty">No secondary or optional games.</div>';
  $("game-backlog").innerHTML = [...byTier("backlog"), ...byTier("future")].map((game) =>
    '<div class="entry"><div class="body"><div class="desc">' + escapeHTML(game.name) +
    '</div><div class="meta">' + escapeHTML(game.progress) + '</div></div><span class="tag">' +
    escapeHTML(game.tier) + '</span><button class="iconbtn" type="button" data-edit-game="' +
    escapeHTML(game.id) + '">Edit</button></div>',
  ).join("") || '<div class="empty">No backlog entries.</div>';
  $("detail-options").innerHTML = data.games.map((game) =>
    '<option value="' + escapeHTML(game.name) + '"></option>',
  ).join("");
  document.querySelectorAll("[data-game-log]").forEach((button) => button.addEventListener("click", () => {
    const game = data.games.find((item) => item.id === button.dataset.gameLog);
    if (!game) return;
    resetEntryForm();
    $("entry-domain").value = "gaming";
    $("entry-subject").value = game.name;
    $("entry-intention").value = "planned";
    nav("dashboard");
    $("entry-minutes").focus();
  }));
  document.querySelectorAll("[data-edit-game]").forEach((button) => button.addEventListener("click", () => editGame(button.dataset.editGame)));
}

function deadlineMarkup(item, mini = false) {
  const today = localDate(TIME_ZONE);
  const diff = Math.round((dateObj(item.date) - dateObj(today)) / 86400000);
  const relative = diff < 0 ? "Past target" : diff === 0 ? "Today" : diff + " days";
  const source = item.sourceUrl
    ? '<a href="' + escapeHTML(item.sourceUrl) + '" target="_blank" rel="noopener noreferrer">Source</a> · checked ' + escapeHTML(item.checkedOn || "date unknown")
    : "No source link recorded";
  return '<div class="task ' + (item.done ? "done" : "") + '"><div class="when"><strong>' +
    dateObj(item.date).toLocaleDateString("en-US", { day: "numeric", timeZone: "UTC" }) + '</strong>' +
    dateObj(item.date).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) +
    '</div><div class="body"><div class="tname">' + escapeHTML(item.game) + " · " + escapeHTML(item.title) +
    '</div><div class="meta"><span class="tag ' + escapeHTML(item.dateQuality) + '">' +
    (item.dateQuality === "confirmed" ? "Confirmed" : "Estimated") + '</span> <span class="tag ' +
    (item.priority === "hard" ? "hard" : "soft") + '">' + escapeHTML(item.priority) +
    " cutoff</span> · " + (item.done ? "Done" : relative) + "</div>" +
    (!mini && item.notes ? '<div class="notes">' + escapeHTML(item.notes) + "</div>" : "") +
    (!mini ? '<div class="meta">' + source + '</div><div style="margin-top:6px"><button class="iconbtn" data-edit-deadline="' +
    escapeHTML(item.id) + '">Edit</button> <button class="iconbtn" data-delete-deadline="' +
    escapeHTML(item.id) + '">Delete</button></div>' : "") +
    '</div><input type="checkbox" aria-label="Mark ' + escapeHTML(item.title) + ' complete" data-deadline-done="' +
    escapeHTML(item.id) + '" ' + (item.done ? "checked" : "") + "></div>";
}

function renderDeadlines() {
  const sorted = [...data.deadlines].sort((a, b) => Number(a.done) - Number(b.done) || a.date.localeCompare(b.date));
  $("deadline-list").innerHTML = sorted.map((item) => deadlineMarkup(item)).join("") ||
    '<div class="empty">No deadlines yet.</div>';
  $("upcoming-mini").innerHTML = sorted.filter((item) => !item.done).slice(0, 3).map((item) => deadlineMarkup(item, true)).join("") ||
    '<div class="empty">Nothing upcoming.</div>';
  document.querySelectorAll("[data-deadline-done]").forEach((box) => box.addEventListener("change", async () => {
    const item = data.deadlines.find((deadline) => deadline.id === box.dataset.deadlineDone);
    if (!item) return;
    const previous = item.done;
    item.done = box.checked;
    try {
      await saveDeadline(item);
      renderDeadlines();
      flash("Deadline updated");
    } catch (error) {
      item.done = previous;
      box.checked = previous;
      flash(error.message, true);
    }
  }));
  document.querySelectorAll("[data-edit-deadline]").forEach((button) =>
    button.addEventListener("click", () => editDeadline(button.dataset.editDeadline)),
  );
  document.querySelectorAll("[data-delete-deadline]").forEach((button) =>
    button.addEventListener("click", () => deleteDeadline(button.dataset.deleteDeadline)),
  );
}

function render() {
  if (!data) return;
  renderCategoryChoices($("entry-domain").value||"gaming");
  const editing=data.entries.find(x=>x.id===$("entry-id").value);renderDynamicFields(editing?.customFields||{});
  renderMetrics();
  renderInsights();
  renderDailies();
  renderRecent();
  renderJournal();
  renderPlans();
  renderGames();
  renderDeadlines();
  renderPlanOptions();
}

function nav(view) {
  document.querySelectorAll(".nav button").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  document.querySelectorAll(".view").forEach((section) => section.classList.toggle("active", section.id === view));
  location.hash = view;
  window.scrollTo({ top: 0, behavior: "instant" });
}

function resetEntryForm() {
  $("entry-form").reset();
  $("entry-id").value = "";
  $("entry-date").value = localDate(TIME_ZONE);
  $("entry-minutes").value = "";
  $("entry-plan").value = "";
  renderCategoryChoices("gaming");renderDynamicFields({});
  $("entry-submit").textContent = "Save session";
  $("entry-cancel").style.display = "none";
  renderPlanOptions();
}

function editEntry(id) {
  const entry = data.entries.find((item) => item.id === id);
  if (!entry) return;
  nav("dashboard");
  $("entry-id").value = entry.id;
  $("entry-date").value = entry.date;
  $("entry-minutes").value = entry.minutes ?? "";
  renderCategoryChoices(entry.categoryId||entry.domain);
  $("entry-subject").value = entry.subject;
  $("entry-intention").value = entry.intention;
  $("entry-instead").value = entry.displacedActivity || "";
  $("entry-note").value = entry.note || "";
  renderDynamicFields(entry.customFields||{});
  renderPlanOptions(entry.plannedSessionId || "");
  $("entry-submit").textContent = "Update session";
  $("entry-cancel").style.display = "inline-block";
  $("entry-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function deleteEntry(id) {
  if (!confirm("Delete this time entry?")) return;
  try {
    await api("entry.delete", { id });
    data.entries = data.entries.filter((item) => item.id !== id);
    render();
    flash("Entry deleted");
  } catch (error) {
    flash(error.message, true);
  }
}

async function saveEntry(event) {
  event.preventDefault();
  const id = $("entry-id").value || uid();
  const old = data.entries.find((item) => item.id === id);
  const minutes = $("entry-minutes").value.trim() === "" ? null : Number($("entry-minutes").value);
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) {
    flash("Enter 1–1440 minutes, or leave blank for an unknown duration.", true);
    return;
  }
  const record = {
    id,
    date: $("entry-date").value,
    minutes,
    domain: data.categories.find(c=>c.id===$("entry-domain").value)?.legacyDomain||"other",
    categoryId: $("entry-domain").value,
    subject: $("entry-subject").value.trim(),
    intention: $("entry-intention").value,
    plannedSessionId: $("entry-plan").value || null,
    displacedActivity: $("entry-instead").value.trim(),
    note: $("entry-note").value.trim(),
    customFields: getCustomFieldValues(),
    createdAt: old?.createdAt || new Date().toISOString(),
  };
  try {
    await api("entry.save", { record });
    const index = data.entries.findIndex((item) => item.id === id);
    if (index >= 0) data.entries[index] = { ...record, updatedAt: new Date().toISOString() };
    else data.entries.unshift({ ...record, updatedAt: new Date().toISOString() });
    if (record.plannedSessionId) {
      const plan = data.plannedSessions.find((item) => item.id === record.plannedSessionId);
      if (plan) plan.status = record.intention === "planned" ? "completed" : "displaced";
    }
    resetEntryForm();
    render();
    flash(minutes === null ? "Journal note saved; duration stays unknown." : "Time saved: " + hours(minutes));
  } catch (error) {
    flash(error.message, true);
  }
}

function preset(name) {
  const presets = {
    genshin: { domain: "gaming", subject: "Genshin Impact", intention: "planned", minutes: 15 },
    pokopia: { domain: "gaming", subject: "Pokémon Pokopia", intention: "planned", minutes: 60 },
    robeats: { domain: "development", subject: "RoBeats feature work", intention: "planned", minutes: 90 },
    necessary: { domain: "maintenance", subject: "Cursor / infrastructure debugging", intention: "necessary", minutes: 45, displaced: "Genshin Impact" },
    distraction: { domain: "other", subject: "Unwanted side quest", intention: "distraction", minutes: 20 },
    unknown: { domain: "gaming", subject: "", intention: "planned", minutes: "" },
  };
  const value = presets[name];
  if (!value) return;
  resetEntryForm();
  $("entry-domain").value = value.domain;
  $("entry-subject").value = value.subject;
  $("entry-intention").value = value.intention;
  $("entry-minutes").value = value.minutes;
  $("entry-instead").value = value.displaced || "";
  $("entry-note").focus();
}

function resetPlanForm() {
  $("plan-form").reset();
  $("plan-id").value = "";
  $("plan-date").value = localDate(TIME_ZONE);
}

function editPlan(id) {
  const plan = data.plannedSessions.find((item) => item.id === id);
  if (!plan) return;
  $("plan-id").value = plan.id;
  $("plan-date").value = plan.date;
  $("plan-minutes").value = plan.plannedMinutes ?? "";
  $("plan-domain").value = plan.domain;
  $("plan-subject").value = plan.subject;
  $("plan-notes").value = plan.notes || "";
  $("plan-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function savePlan(event) {
  event.preventDefault();
  const id = $("plan-id").value || uid();
  const old = data.plannedSessions.find((item) => item.id === id);
  const record = {
    id,
    date: $("plan-date").value,
    plannedMinutes: $("plan-minutes").value.trim() === "" ? null : Number($("plan-minutes").value),
    domain: $("plan-domain").value,
    subject: $("plan-subject").value.trim(),
    status: old?.status || "planned",
    notes: $("plan-notes").value.trim(),
    createdAt: old?.createdAt || new Date().toISOString(),
  };
  try {
    await api("plan.save", { record });
    const index = data.plannedSessions.findIndex((item) => item.id === id);
    if (index >= 0) data.plannedSessions[index] = record;
    else data.plannedSessions.push(record);
    resetPlanForm();
    render();
    flash("Plan saved");
  } catch (error) {
    flash(error.message, true);
  }
}

function logPlan(id) {
  const plan = data.plannedSessions.find((item) => item.id === id);
  if (!plan) return;
  resetEntryForm();
  $("entry-date").value = plan.date;
  $("entry-domain").value = plan.domain;
  $("entry-subject").value = plan.subject;
  $("entry-minutes").value = plan.plannedMinutes ?? "";
  $("entry-intention").value = "planned";
  renderPlanOptions(plan.id);
  nav("dashboard");
  $("entry-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function setPlanStatus(id, status) {
  try {
    await api("plan.status", { id, status });
    const plan = data.plannedSessions.find((item) => item.id === id);
    if (plan) plan.status = status;
    renderPlans();
    flash("Plan updated");
  } catch (error) {
    flash(error.message, true);
  }
}

async function deletePlan(id) {
  if (!confirm("Delete this planned session?")) return;
  try {
    await api("plan.delete", { id });
    data.plannedSessions = data.plannedSessions.filter((item) => item.id !== id);
    render();
    flash("Plan deleted");
  } catch (error) {
    flash(error.message, true);
  }
}

function editGame(id) {
  const game = data.games.find((item) => item.id === id);
  if (!game) return;
  $("game-id").value = game.id;
  $("game-name").value = game.name;
  $("game-tier").value = game.tier;
  $("game-progress").value = game.progress || "";
  $("game-next").value = game.next || "";
  $("game-form-heading").textContent = "Edit " + game.name;
  $("game-delete").style.display = "inline-block";
  $("game-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetGameForm() {
  $("game-form").reset();
  $("game-id").value = "";
  $("game-form-heading").textContent = "Add / edit game or project";
  $("game-delete").style.display = "none";
}

async function saveGame(event) {
  event.preventDefault();
  const id = $("game-id").value || uid();
  const old = data.games.find((item) => item.id === id);
  const record = {
    id,
    name: $("game-name").value.trim(),
    tier: $("game-tier").value,
    progress: $("game-progress").value.trim(),
    next: $("game-next").value.trim(),
    sortOrder: old?.sortOrder ?? data.games.length,
  };
  try {
    await api("game.save", { record });
    const index = data.games.findIndex((item) => item.id === id);
    if (index >= 0) data.games[index] = record;
    else data.games.push(record);
    resetGameForm();
    render();
    flash("Game or project saved");
  } catch (error) {
    flash(error.message, true);
  }
}

async function deleteGameFromForm() {
  const id = $("game-id").value;
  if (!id || !confirm("Remove this game from the rotation list? Historical time entries will stay.")) return;
  try {
    await api("game.delete", { id });
    data.games = data.games.filter((item) => item.id !== id);
    resetGameForm();
    render();
    flash("Game removed");
  } catch (error) {
    flash(error.message, true);
  }
}

function editDaily(id) {
  const daily = data.dailies.find((item) => item.id === id);
  if (!daily) return;
  $("daily-id").value = daily.id;
  $("daily-name").value = daily.name;
  $("daily-importance").value = daily.importance;
}

function resetDailyForm() {
  $("daily-form").reset();
  $("daily-id").value = "";
}

async function saveDaily(event) {
  event.preventDefault();
  const id = $("daily-id").value || uid();
  const old = data.dailies.find((item) => item.id === id);
  const record = {
    id,
    name: $("daily-name").value.trim(),
    importance: $("daily-importance").value,
    active: true,
    sortOrder: old?.sortOrder ?? data.dailies.length,
  };
  try {
    await api("daily.save", { record });
    const index = data.dailies.findIndex((item) => item.id === id);
    if (index >= 0) data.dailies[index] = record;
    else data.dailies.push(record);
    resetDailyForm();
    renderDailies();
    flash("Daily saved");
  } catch (error) {
    flash(error.message, true);
  }
}

async function deleteDaily(id) {
  if (!confirm("Delete this daily item and its checklist history?")) return;
  try {
    await api("daily.delete", { id });
    data.dailies = data.dailies.filter((item) => item.id !== id);
    data.dailyCompletions = data.dailyCompletions.filter((item) => item.dailyId !== id);
    renderDailies();
    flash("Daily deleted");
  } catch (error) {
    flash(error.message, true);
  }
}

function editDeadline(id) {
  const item = data.deadlines.find((deadline) => deadline.id === id);
  if (!item) return;
  $("deadline-id").value = item.id;
  $("dl-game").value = item.game;
  $("dl-title").value = item.title;
  $("dl-date").value = item.date;
  $("dl-quality").value = item.dateQuality;
  $("dl-priority").value = item.priority;
  $("dl-source").value = item.sourceUrl || "";
  $("dl-checked").value = item.checkedOn || "";
  $("dl-note").value = item.notes || "";
  $("deadline-form-heading").textContent = "Edit deadline";
  $("deadline-form").scrollIntoView({ behavior: "smooth", block: "center" });
}

function resetDeadlineForm() {
  $("deadline-form").reset();
  $("deadline-id").value = "";
  $("dl-quality").value = "estimated";
  $("deadline-form-heading").textContent = "Add / edit deadline";
}

async function saveDeadline(item) {
  await api("deadline.save", { record: item });
  const index = data.deadlines.findIndex((deadline) => deadline.id === item.id);
  if (index >= 0) data.deadlines[index] = item;
  else data.deadlines.push(item);
}

async function submitDeadline(event) {
  event.preventDefault();
  const id = $("deadline-id").value || uid();
  const old = data.deadlines.find((item) => item.id === id);
  const record = {
    id,
    game: $("dl-game").value.trim(),
    title: $("dl-title").value.trim(),
    date: $("dl-date").value,
    dateQuality: $("dl-quality").value,
    priority: $("dl-priority").value,
    done: old?.done || false,
    notes: $("dl-note").value.trim(),
    sourceUrl: $("dl-source").value.trim(),
    checkedOn: $("dl-checked").value || "",
    createdAt: old?.createdAt || new Date().toISOString(),
  };
  try {
    await saveDeadline(record);
    resetDeadlineForm();
    render();
    flash("Deadline saved");
  } catch (error) {
    flash(error.message, true);
  }
}

async function deleteDeadline(id) {
  if (!confirm("Delete this deadline?")) return;
  try {
    await api("deadline.delete", { id });
    data.deadlines = data.deadlines.filter((item) => item.id !== id);
    renderDeadlines();
    flash("Deadline deleted");
  } catch (error) {
    flash(error.message, true);
  }
}

function downloadBackup(value = data) {
  const blob = new Blob([JSON.stringify({
    schemaVersion: 1,
    source: { name: "Activity Tracker private tracker", exportedAt: new Date().toISOString() },
    preferences: value.preferences,
    games: value.games,
    dailies: value.dailies,
    dailyCompletions: value.dailyCompletions,
    plannedSessions: value.plannedSessions,
    deadlines: value.deadlines,
    entries: value.entries,
    categories: value.categories || [],
    fieldDefinitions: value.fieldDefinitions || [],
    customFieldValues: value.customFieldValues || [],
  }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "activity_tracker_backup_" + localDate(TIME_ZONE) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const backup = validateBackup(JSON.parse(await file.text()));
    const mode = $("import-mode").value;
    if (mode === "restore") {
      if (!confirm("Restore will replace the tracker data for this account. A backup of the current data will download first. Continue?")) return;
      downloadBackup();
      await api("import", { mode: "restore", data: backup });
    } else {
      await api("import", { mode: "merge", data: backup });
    }
    await loadState();
    render();
    flash(mode === "restore" ? "Backup restored" : "Missing records imported");
  } catch (error) {
    flash(error.message || "Import failed.", true);
  } finally {
    event.target.value = "";
  }
}

function setup() {
  const date = localDate(TIME_ZONE);
  $("date-pill").textContent = showDate(date, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + " · Private · " + TIME_ZONE;
  $("entry-date").value = date;
  $("plan-date").value = date;
  selectedDailyDate = date;
  document.querySelectorAll(".nav button").forEach((button) => button.addEventListener("click", () => nav(button.dataset.view)));
  document.querySelectorAll("[data-goto]").forEach((button) => button.addEventListener("click", () => nav(button.dataset.goto)));
  document.querySelectorAll("[data-days]").forEach((button) => button.addEventListener("click", () => {
    periodDays = Number(button.dataset.days);
    renderMetrics();
    renderInsights();
  }));
  document.querySelectorAll("[data-preset]").forEach((button) => button.addEventListener("click", () => preset(button.dataset.preset)));
  $("entry-form").addEventListener("submit", saveEntry);
  $("entry-cancel").addEventListener("click", resetEntryForm);
  $("daily-date-input").addEventListener("change", () => {
    selectedDailyDate = $("daily-date-input").value || localDate(TIME_ZONE);
    renderDailies();
  });
  $("daily-form").addEventListener("submit", saveDaily);
  $("daily-clear").addEventListener("click", resetDailyForm);
  $("plan-form").addEventListener("submit", savePlan);
  $("plan-clear").addEventListener("click", resetPlanForm);
  $("game-form").addEventListener("submit", saveGame);
  $("game-clear").addEventListener("click", resetGameForm);
  $("deadline-form").addEventListener("submit", submitDeadline);
  $("deadline-cancel").addEventListener("click", resetDeadlineForm);
  $("journal-filter").addEventListener("change", renderJournal);
  $("journal-domain").addEventListener("change", renderJournal);
  $("journal-search").addEventListener("input", renderJournal);
  $("export-btn").addEventListener("click", () => downloadBackup());
  $("import-file").addEventListener("change", importBackup);
  $("entry-domain").addEventListener("change", renderPlanOptions);
  $("game-form").insertAdjacentHTML("beforeend", '<div class="row" style="margin-top:10px"><button class="b danger small" type="button" id="game-delete" style="display:none">Delete game</button></div>');
  $("game-delete").addEventListener("click", deleteGameFromForm);
  const view = location.hash.slice(1);
  if (["dashboard", "insights", "games", "journal", "settings"].includes(view)) nav(view);
}

async function start() {
  setup();
  try {
    await api("seed");
    await loadState();
    render();
    setSaveState("Connected · private database · America/New_York");
  } catch (error) {
    setSaveState(error.message);
    flash(error.message, true);
  }
}

start();
