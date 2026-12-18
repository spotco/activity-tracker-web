import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import seedData from "../../../data/life_games_seed.json";

export const dynamic = "force-dynamic";

type RecordValue = Record<string, unknown>;
type ImportMode = "ignore" | "replace";
type Domain = "gaming" | "development" | "maintenance" | "life_admin" | "other";
type Intention = "planned" | "necessary" | "distraction" | "unclassified";

const domains = new Set<Domain>(["gaming", "development", "maintenance", "life_admin", "other"]);
const intentions = new Set<Intention>(["planned", "necessary", "distraction", "unclassified"]);
const tiers = new Set(["main", "secondary", "optional", "backlog", "future"]);
const statuses = new Set(["planned", "completed", "displaced", "skipped"]);
const now = () => new Date().toISOString();
const db = () => env.DB;
const fail = (message: string, status = 400) => Response.json({ error: message }, { status });
const isRecord = (value: unknown): value is RecordValue =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const valueText = (value: unknown, field: string, max = 300, allowEmpty = false): string => {
  const result = typeof value === "string" ? value.trim() : "";
  if ((!allowEmpty && !result) || result.length > max) throw new Error(field + " is required and must be at most " + max + " characters.");
  return result;
};
const optionalText = (value: unknown, max = 1000): string => {
  const result = typeof value === "string" ? value.trim() : "";
  if (result.length > max) throw new Error("Text must be at most " + max + " characters.");
  return result;
};
const validDate = (value: unknown): string => {
  const date = valueText(value, "Date", 10);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + "T12:00:00Z") : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error("Use a valid date in YYYY-MM-DD format.");
  }
  return date;
};
const identifier = (value: unknown): string => {
  const id = valueText(value, "ID", 120);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error("ID contains unsupported characters.");
  return id;
};
const nullableMinutes = (value: unknown, label = "Minutes"): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 1440) throw new Error(label + " must be 1–1440 or blank.");
  return n;
};
function normalizeDomain(value: unknown): Domain {
  if (typeof value === "string" && domains.has(value as Domain)) return value as Domain;
  const old = String(value ?? "").toLowerCase();
  if (old === "gaming" || old.includes("game")) return "gaming";
  if (old.includes("robeats") || old.includes("feature") || old.includes("development")) return "development";
  if (old.includes("cursor") || old.includes("infrastructure") || old.includes("osphoto") || old.includes("sae") || old.includes("debug")) return "maintenance";
  if (old.includes("life") || old.includes("admin")) return "life_admin";
  return "other";
}
function normalizeIntention(value: unknown): Intention {
  const old = String(value ?? "unclassified").toLowerCase();
  const mapped = old === "drift" ? "distraction" : old === "necessary_unplanned" ? "necessary" : old;
  if (intentions.has(mapped as Intention)) return mapped as Intention;
  throw new Error("Intention must be planned, necessary, distraction, or unclassified.");
}
function normalizeEntry(raw: unknown) {
  if (!isRecord(raw)) throw new Error("Every time entry must be an object.");
  const subject = valueText(raw.subject ?? raw.detail, "Game, project, or task", 160);
  const activity = raw.domain ?? raw.activityDomain ?? raw.activity;
  return {
    id: identifier(raw.id),
    date: validDate(raw.date ?? raw.localDate),
    minutes: nullableMinutes(raw.minutes),
    domain: normalizeDomain(activity),
    categoryId: typeof raw.categoryId==="string"?identifier(raw.categoryId):normalizeDomain(activity),
    customFields:isRecord(raw.customFields)?raw.customFields:{},
    subject,
    intention: normalizeIntention(raw.intention ?? raw.intent),
    plannedSessionId: raw.plannedSessionId ? identifier(raw.plannedSessionId) : null,
    displacedActivity: optionalText(raw.displacedActivity ?? raw.insteadOf, 160),
    note: optionalText(raw.note, 1200),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now(),
  };
}
async function migrate(userId:string){const d=env.DB!;await d.batch([
 d.prepare("CREATE TABLE IF NOT EXISTS categories (user_id TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',parent_id TEXT,color TEXT,icon TEXT,sort_order INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,metadata_json TEXT NOT NULL DEFAULT '{}',legacy_domain TEXT NOT NULL DEFAULT 'other',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,id))"),
 d.prepare("CREATE TABLE IF NOT EXISTS custom_field_definitions (user_id TEXT NOT NULL,key TEXT NOT NULL,display_name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',field_type TEXT NOT NULL,record_type TEXT NOT NULL,required INTEGER NOT NULL DEFAULT 0,default_value_json TEXT,validation_json TEXT NOT NULL DEFAULT '{}',choices_json TEXT NOT NULL DEFAULT '[]',reference_record_type TEXT,sort_order INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,key))"),
 d.prepare("CREATE TABLE IF NOT EXISTS custom_field_values (user_id TEXT NOT NULL,record_type TEXT NOT NULL,record_id TEXT NOT NULL,field_key TEXT NOT NULL,value_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,record_type,record_id,field_key))"),
]);for(const [table,col] of [["time_entries","category_id"],["planned_sessions","category_id"]]){const info=await d.prepare(`PRAGMA table_info(${table})`).all<RecordValue>();if(!(info.results??[]).some(r=>r.name===col))await d.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} TEXT`).run();}const ts=now();for(const [id,name] of [["gaming","Gaming"],["development","Development"],["maintenance","Technical maintenance"],["life_admin","Life admin"],["other","Other"]])await d.prepare("INSERT OR IGNORE INTO categories (user_id,id,name,legacy_domain,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(userId,id,name,id,ts,ts).run();await d.batch([d.prepare("UPDATE time_entries SET category_id=domain WHERE user_id=? AND category_id IS NULL").bind(userId),d.prepare("UPDATE planned_sessions SET category_id=domain WHERE user_id=? AND category_id IS NULL").bind(userId)]);}
async function saveCustomFields(userId:string,recordId:string,values:unknown){if(values===undefined)return[];if(!isRecord(values))throw new Error("customFields must be an object keyed by field key.");const ts=now(),statements:D1PreparedStatement[]=[];for(const [key,value] of Object.entries(values)){const def=await env.DB!.prepare("SELECT field_type,choices_json,validation_json FROM custom_field_definitions WHERE user_id=? AND key=? AND record_type='session' AND active=1").bind(userId,key).first<RecordValue>();if(!def)throw new Error(`No active session field exists with key '${key}'.`);const type=String(def.field_type);let choices:unknown[]=[];let validation:RecordValue={};try{choices=JSON.parse(String(def.choices_json));}catch{}try{validation=JSON.parse(String(def.validation_json));}catch{};let valid=true;if(["short_text","long_text"].includes(type))valid=typeof value==="string"&&value.length<=Number(validation.maxLength??(type==="short_text"?300:5000));else if(["integer","duration"].includes(type))valid=Number.isInteger(value);else if(type==="decimal")valid=typeof value==="number"&&Number.isFinite(value);else if(type==="boolean")valid=typeof value==="boolean";else if(type==="single_choice")valid=typeof value==="string"&&choices.includes(value);else if(type==="multi_choice")valid=Array.isArray(value)&&value.every(v=>choices.includes(v));else if(type==="date")valid=typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value);else if(type==="time")valid=typeof value==="string"&&/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);else if(type==="datetime")valid=typeof value==="string"&&/(Z|[+-]\d\d:\d\d)$/.test(value)&&!Number.isNaN(Date.parse(value));else if(type==="url")valid=typeof value==="string"&&/^https?:\/\//i.test(value);if(!valid)throw new Error(`Value for '${key}' is invalid for field type ${type}.`);statements.push(env.DB!.prepare("INSERT INTO custom_field_values (user_id,record_type,record_id,field_key,value_json,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,record_type,record_id,field_key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at").bind(userId,"session",recordId,key,JSON.stringify(value),ts));}return statements;}
function normalizeGame(raw: unknown, index: number) {
  if (!isRecord(raw)) throw new Error("Every game must be an object.");
  const tier = String(raw.tier ?? "secondary");
  if (!tiers.has(tier)) throw new Error("Game tier must be main, secondary, optional, backlog, or future.");
  return {
    id: identifier(raw.id),
    name: valueText(raw.name, "Game name", 120),
    tier,
    progress: optionalText(raw.progress, 500),
    next: optionalText(raw.next ?? raw.nextAction, 300),
    sortOrder: Number.isInteger(raw.sortOrder) ? Number(raw.sortOrder) : index,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now(),
  };
}
function normalizeDaily(raw: unknown, index: number) {
  if (!isRecord(raw)) throw new Error("Every daily must be an object.");
  const importance = String(raw.importance ?? "soft");
  if (!["hard", "soft"].includes(importance)) throw new Error("Daily importance must be hard or soft.");
  return {
    id: identifier(raw.id),
    name: valueText(raw.name, "Daily name", 120),
    importance,
    active: raw.active === undefined ? true : Boolean(raw.active),
    sortOrder: Number.isInteger(raw.sortOrder) ? Number(raw.sortOrder) : index,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now(),
  };
}
function normalizePlan(raw: unknown) {
  if (!isRecord(raw)) throw new Error("Every planned session must be an object.");
  const status = String(raw.status ?? "planned");
  if (!statuses.has(status)) throw new Error("Planned-session status is invalid.");
  return {
    id: identifier(raw.id),
    date: validDate(raw.date ?? raw.localDate),
    domain: normalizeDomain(raw.domain ?? raw.activity),
    subject: valueText(raw.subject ?? raw.detail, "Planned activity", 160),
    plannedMinutes: nullableMinutes(raw.plannedMinutes ?? raw.minutes, "Planned minutes"),
    status,
    notes: optionalText(raw.notes ?? raw.note, 1200),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now(),
  };
}
function normalizeDeadline(raw: unknown) {
  if (!isRecord(raw)) throw new Error("Every deadline must be an object.");
  const dateQuality = String(raw.dateQuality ?? raw.date_quality ?? "estimated");
  const priority = String(raw.priority ?? "soft");
  if (!["confirmed", "estimated"].includes(dateQuality)) throw new Error("Deadline confidence must be confirmed or estimated.");
  if (!["hard", "soft"].includes(priority)) throw new Error("Deadline type must be hard or soft.");
  const sourceUrl = optionalText(raw.sourceUrl, 500);
  if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) throw new Error("Deadline source must be an http or https URL.");
  return {
    id: identifier(raw.id),
    game: valueText(raw.game, "Deadline game", 120),
    title: valueText(raw.title, "Deadline title", 180),
    date: validDate(raw.date ?? raw.dueDate),
    dateQuality,
    priority,
    done: Boolean(raw.done),
    notes: optionalText(raw.notes, 1200),
    sourceUrl,
    checkedOn: raw.checkedOn ? validDate(raw.checkedOn) : "",
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now(),
  };
}
function normalizeCompletion(raw: unknown) {
  if (!isRecord(raw)) throw new Error("Every daily completion must be an object.");
  return {
    date: validDate(raw.date ?? raw.localDate),
    dailyId: identifier(raw.dailyId ?? raw.id),
    completed: Boolean(raw.completed ?? true),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now(),
  };
}
function arrayField(data: RecordValue, key: string): unknown[] {
  const value = data[key];
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(key + " must be an array.");
  return value;
}
function normalizeBackup(value: unknown) {
  if (!isRecord(value) || Number(value.schemaVersion) !== 1) throw new Error("This is not a supported Activity Tracker backup (schema version 1).");
  const entries = arrayField(value, "entries").map(normalizeEntry);
  const gamesList = arrayField(value, "games").map(normalizeGame);
  const dailies = arrayField(value, "dailies").map(normalizeDaily);
  const plans = arrayField(value, "plannedSessions").map(normalizePlan);
  const deadlinesList = arrayField(value, "deadlines").map(normalizeDeadline);
  const completions = arrayField(value, "dailyCompletions").map(normalizeCompletion);
  const categories=arrayField(value,"categories").map((raw)=>{if(!isRecord(raw))throw new Error("Every category must be an object.");return {id:identifier(raw.id),name:valueText(raw.name,"Category name",120),description:optionalText(raw.description,500),parentId:raw.parentId?identifier(raw.parentId):null,color:raw.color?optionalText(raw.color,30):null,icon:raw.icon?optionalText(raw.icon,50):null,sortOrder:Number.isInteger(raw.sortOrder)?Number(raw.sortOrder):0,active:raw.active!==false,metadata:isRecord(raw.metadata)?raw.metadata:{},legacyDomain:normalizeDomain(raw.legacyDomain)};});
  const fieldTypes=new Set(["short_text","long_text","integer","decimal","boolean","date","time","datetime","duration","single_choice","multi_choice","url","reference"]),recordTypes=new Set(["session","game","deadline","planned_session"]);
  const fieldDefinitions=arrayField(value,"fieldDefinitions").map((raw)=>{if(!isRecord(raw))throw new Error("Every field definition must be an object.");if(!fieldTypes.has(String(raw.fieldType))||!recordTypes.has(String(raw.recordType)))throw new Error("A backup field has an unsupported type or record type.");const choices=Array.isArray(raw.choices)?raw.choices.map(c=>valueText(c,"Choice",100)):[];return {key:identifier(raw.key),displayName:valueText(raw.displayName,"Field display name",120),description:optionalText(raw.description,500),fieldType:String(raw.fieldType),recordType:String(raw.recordType),required:Boolean(raw.required),defaultValue:raw.defaultValue,validation:isRecord(raw.validation)?raw.validation:{},choices,referenceRecordType:raw.referenceRecordType?String(raw.referenceRecordType):null,sortOrder:Number.isInteger(raw.sortOrder)?Number(raw.sortOrder):0,active:raw.active!==false};});
  const customFieldValues=arrayField(value,"customFieldValues").map(raw=>{if(!isRecord(raw)||!recordTypes.has(String(raw.recordType)))throw new Error("A custom field value needs a valid recordType.");return {recordType:String(raw.recordType),recordId:identifier(raw.recordId),key:identifier(raw.key),value:raw.value};});
  if (isRecord(value.dailyChecks)) {
    for (const [date, ids] of Object.entries(value.dailyChecks)) {
      if (!Array.isArray(ids)) throw new Error("Daily checks must contain arrays of daily IDs.");
      for (const id of ids) completions.push({ date: validDate(date), dailyId: identifier(id), completed: true, updatedAt: now() });
    }
  }
  const total = entries.length + gamesList.length + dailies.length + plans.length + deadlinesList.length + completions.length;
  if (total > 850) throw new Error("This backup has too many records for one safe restore. Export smaller date ranges or restore on desktop.");
  const preferences = isRecord(value.preferences) ? value.preferences : {};
  return { entries, games: gamesList, dailies, plannedSessions: plans, deadlines: deadlinesList, dailyCompletions: completions, categories, fieldDefinitions, customFieldValues, preferences };
}
function insert(mode: ImportMode, table: string, columns: string[], values: unknown[]) {
  const operation = mode === "ignore" ? "INSERT OR IGNORE" : "INSERT OR REPLACE";
  return env.DB!.prepare(operation + " INTO " + table + " (" + columns.join(", ") + ") VALUES (" + columns.map(() => "?").join(", ") + ")").bind(...values);
}
function backupStatements(userId: string, data: ReturnType<typeof normalizeBackup>, mode: ImportMode) {
  const statements: D1PreparedStatement[] = [];
  data.categories.forEach((x)=>statements.push(insert(mode,"categories",["user_id","id","name","description","parent_id","color","icon","sort_order","active","metadata_json","legacy_domain","created_at","updated_at"],[userId,x.id,x.name,x.description,x.parentId,x.color,x.icon,x.sortOrder,x.active?1:0,JSON.stringify(x.metadata),x.legacyDomain,now(),now()])));
  data.fieldDefinitions.forEach((x)=>statements.push(insert(mode,"custom_field_definitions",["user_id","key","display_name","description","field_type","record_type","required","default_value_json","validation_json","choices_json","reference_record_type","sort_order","active","created_at","updated_at"],[userId,x.key,x.displayName,x.description,x.fieldType,x.recordType,x.required?1:0,x.defaultValue===undefined?null:JSON.stringify(x.defaultValue),JSON.stringify(x.validation),JSON.stringify(x.choices),x.referenceRecordType,x.sortOrder,x.active?1:0,now(),now()])));
  data.entries.forEach((x) => statements.push(insert(mode, "time_entries",
    ["user_id","id","local_date","minutes","domain","category_id","subject","intention","planned_session_id","displaced_activity","note","created_at","updated_at"],
    [userId,x.id,x.date,x.minutes,x.domain,x.categoryId,x.subject,x.intention,x.plannedSessionId,x.displacedActivity,x.note,x.createdAt,x.updatedAt])));
  data.games.forEach((x) => statements.push(insert(mode, "games",
    ["user_id","id","name","tier","progress","next_action","sort_order","updated_at"],
    [userId,x.id,x.name,x.tier,x.progress,x.next,x.sortOrder,x.updatedAt])));
  data.dailies.forEach((x) => statements.push(insert(mode, "daily_definitions",
    ["user_id","id","name","importance","active","sort_order","updated_at"],
    [userId,x.id,x.name,x.importance,x.active ? 1 : 0,x.sortOrder,x.updatedAt])));
  data.dailyCompletions.forEach((x) => statements.push(insert(mode, "daily_completions",
    ["user_id","local_date","daily_id","completed","updated_at"],
    [userId,x.date,x.dailyId,x.completed ? 1 : 0,x.updatedAt])));
  data.plannedSessions.forEach((x) => statements.push(insert(mode, "planned_sessions",
    ["user_id","id","local_date","domain","subject","planned_minutes","status","notes","created_at","updated_at"],
    [userId,x.id,x.date,x.domain,x.subject,x.plannedMinutes,x.status,x.notes,x.createdAt,x.updatedAt])));
  data.deadlines.forEach((x) => statements.push(insert(mode, "deadlines",
    ["user_id","id","game","title","due_date","date_quality","priority","done","notes","source_url","checked_on","created_at","updated_at"],
    [userId,x.id,x.game,x.title,x.date,x.dateQuality,x.priority,x.done ? 1 : 0,x.notes,x.sourceUrl,x.checkedOn,x.createdAt,x.updatedAt])));
  data.customFieldValues.forEach((x)=>statements.push(insert(mode,"custom_field_values",["user_id","record_type","record_id","field_key","value_json","updated_at"],[userId,x.recordType,x.recordId,x.key,JSON.stringify(x.value),now()])));
  data.entries.forEach((x)=>{const fields=(x as typeof x & {customFields?:Record<string,unknown>}).customFields;if(fields)for(const [key,value] of Object.entries(fields))statements.push(insert(mode,"custom_field_values",["user_id","record_type","record_id","field_key","value_json","updated_at"],[userId,"session",x.id,key,JSON.stringify(value),now()]));});
  const preferences = JSON.stringify({
    timezone: "America/New_York",
    weekStartsOn: "monday",
    dayBoundary: "user-assigned",
    ...data.preferences,
  });
  statements.push(insert(mode, "configuration", ["user_id","key","value","updated_at"], [userId,"preferences",preferences,now()]));
  return statements;
}
export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return fail("Sign in with ChatGPT to use this tracker.", 401);
  if (!env.DB) return fail("The private database is not available yet.", 503);
  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) return fail("Request body must be a JSON object.");
    const action = String(body.action ?? "");
    const dbValue = db()!;
    await migrate(user.userId);
    const timestamp = now();

    if (action === "seed") {
      const marker = await dbValue.prepare("SELECT value FROM configuration WHERE user_id=? AND key='seed_v1_imported'").bind(user.userId).first<{ value: string }>();
      if (marker) return Response.json({ ok: true, imported: false, reason: "already-imported" });
      const normalized = normalizeBackup(seedData);
      const statements = backupStatements(user.userId, normalized, "ignore");
      statements.push(dbValue.prepare("INSERT OR IGNORE INTO configuration (user_id,key,value,updated_at) VALUES (?,?,?,?)")
        .bind(user.userId, "seed_v1_imported", "2026-10-24", timestamp));
      await dbValue.batch(statements);
      return Response.json({ ok: true, imported: true, seededEntries: normalized.entries.length });
    }

    if (action === "import") {
      let normalized: ReturnType<typeof normalizeBackup>;
      try {
        normalized = normalizeBackup(body.data);
      } catch (error) {
        return fail(error instanceof Error ? error.message : "Backup validation failed.");
      }
      const mode = body.mode === "restore" ? "replace" : "ignore";
      const statements: D1PreparedStatement[] = [];
      if (mode === "replace") {
        for (const table of ["custom_field_values","custom_field_definitions","categories","time_entries","games","daily_definitions","daily_completions","planned_sessions","deadlines","configuration"]) {
          statements.push(dbValue.prepare("DELETE FROM " + table + " WHERE user_id=?").bind(user.userId));
        }
      }
      statements.push(...backupStatements(user.userId, normalized, mode));
      if (mode === "replace") {
        statements.push(dbValue.prepare("INSERT OR IGNORE INTO configuration (user_id,key,value,updated_at) VALUES (?,?,?,?)")
          .bind(user.userId, "seed_v1_imported", "backup-restored", timestamp));
      }
      if (statements.length > 900) return fail("Backup exceeds the safe import limit.");
      const result = await dbValue.batch(statements);
      const changed = result.reduce((sum, item) => sum + Number(item.meta?.changes ?? 0), 0);
      return Response.json({ ok: true, mode: body.mode === "restore" ? "restore" : "merge", changes: changed });
    }

    const raw = body.record;
    if (action === "entry.highlight") {
      const id = identifier(body.id);
      if (typeof body.highlighted !== "boolean") return fail("highlighted must be true or false.");
      const caption = typeof body.caption === "string" ? body.caption.trim() : "";
      if (caption.length > 60) return fail("Calendar captions must be 60 characters or fewer.");
      const entry = await dbValue.prepare("SELECT id FROM time_entries WHERE user_id=? AND id=?")
        .bind(user.userId, id).first<{id:string}>();
      if (!entry) return fail("The calendar entry no longer exists. Refresh the calendar and try again.", 404);
      const statements: D1PreparedStatement[] = [];
      if (body.highlighted) {
        statements.push(...await saveCustomFields(user.userId, id, { calendar_highlight: true }));
      } else {
        statements.push(dbValue.prepare("DELETE FROM custom_field_values WHERE user_id=? AND record_type='session' AND record_id=? AND field_key='calendar_highlight'").bind(user.userId,id));
      }
      if (caption) {
        statements.push(...await saveCustomFields(user.userId, id, { calendar_caption: caption }));
      } else {
        statements.push(dbValue.prepare("DELETE FROM custom_field_values WHERE user_id=? AND record_type='session' AND record_id=? AND field_key='calendar_caption'").bind(user.userId,id));
      }
      await dbValue.batch(statements);
      return Response.json({ ok: true, id, highlighted: body.highlighted, caption });
    }
    if (action === "entry.save") {
      const x = normalizeEntry(raw);
      const category=await dbValue.prepare("SELECT legacy_domain,active FROM categories WHERE user_id=? AND id=?").bind(user.userId,x.categoryId).first<RecordValue>();if(!category||!category.active)return fail("Choose an active category from the current category list.");x.domain=String(category.legacy_domain) as Domain;
      const statements = [
        dbValue.prepare("INSERT INTO time_entries (user_id,id,local_date,minutes,domain,category_id,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET local_date=excluded.local_date,minutes=excluded.minutes,domain=excluded.domain,category_id=excluded.category_id,subject=excluded.subject,intention=excluded.intention,planned_session_id=excluded.planned_session_id,displaced_activity=excluded.displaced_activity,note=excluded.note,updated_at=excluded.updated_at")
          .bind(user.userId,x.id,x.date,x.minutes,x.domain,x.categoryId,x.subject,x.intention,x.plannedSessionId,x.displacedActivity,x.note,x.createdAt,timestamp),
      ];
      statements.push(...await saveCustomFields(user.userId,x.id,(raw as RecordValue)?.customFields));
      if (x.plannedSessionId) statements.push(dbValue.prepare("UPDATE planned_sessions SET status=?,updated_at=? WHERE user_id=? AND id=?").bind(x.intention === "planned" ? "completed" : "displaced", timestamp, user.userId, x.plannedSessionId));
      await dbValue.batch(statements);
      return Response.json({ ok: true, id: x.id });
    }
    if (action === "entry.delete") {
      const id = identifier(body.id);
      const linked = await dbValue.prepare("SELECT planned_session_id FROM time_entries WHERE user_id=? AND id=?").bind(user.userId,id).first<{ planned_session_id: string | null }>();
      const statements = [dbValue.prepare("DELETE FROM time_entries WHERE user_id=? AND id=?").bind(user.userId,id),dbValue.prepare("DELETE FROM custom_field_values WHERE user_id=? AND record_type='session' AND record_id=?").bind(user.userId,id)];
      if (linked?.planned_session_id) statements.push(dbValue.prepare("UPDATE planned_sessions SET status='planned',updated_at=? WHERE user_id=? AND id=? AND NOT EXISTS (SELECT 1 FROM time_entries WHERE user_id=? AND planned_session_id=?)").bind(timestamp,user.userId,linked.planned_session_id,user.userId,linked.planned_session_id));
      await dbValue.batch(statements);
      return Response.json({ ok: true });
    }
    if (action === "daily.toggle") {
      const date = validDate(body.date);
      const dailyId = identifier(body.dailyId);
      await dbValue.prepare("INSERT INTO daily_completions (user_id,local_date,daily_id,completed,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id,local_date,daily_id) DO UPDATE SET completed=excluded.completed,updated_at=excluded.updated_at")
        .bind(user.userId,date,dailyId,body.completed ? 1 : 0,timestamp).run();
      return Response.json({ ok: true });
    }
    if (action === "game.save") {
      const x = normalizeGame(raw, 0);
      await dbValue.prepare("INSERT INTO games (user_id,id,name,tier,progress,next_action,sort_order,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET name=excluded.name,tier=excluded.tier,progress=excluded.progress,next_action=excluded.next_action,sort_order=excluded.sort_order,updated_at=excluded.updated_at")
        .bind(user.userId,x.id,x.name,x.tier,x.progress,x.next,x.sortOrder,timestamp).run();
      return Response.json({ ok: true, id: x.id });
    }
    if (action === "game.delete") {
      await dbValue.prepare("DELETE FROM games WHERE user_id=? AND id=?").bind(user.userId,identifier(body.id)).run();
      return Response.json({ ok: true });
    }
    if (action === "daily.save") {
      const x = normalizeDaily(raw, 0);
      await dbValue.prepare("INSERT INTO daily_definitions (user_id,id,name,importance,active,sort_order,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET name=excluded.name,importance=excluded.importance,active=excluded.active,sort_order=excluded.sort_order,updated_at=excluded.updated_at")
        .bind(user.userId,x.id,x.name,x.importance,x.active ? 1 : 0,x.sortOrder,timestamp).run();
      return Response.json({ ok: true, id: x.id });
    }
    if (action === "daily.delete") {
      const id = identifier(body.id);
      await dbValue.batch([
        dbValue.prepare("DELETE FROM daily_definitions WHERE user_id=? AND id=?").bind(user.userId,id),
        dbValue.prepare("DELETE FROM daily_completions WHERE user_id=? AND daily_id=?").bind(user.userId,id),
      ]);
      return Response.json({ ok: true });
    }
    if (action === "plan.save") {
      const x = normalizePlan(raw);
      await dbValue.prepare("INSERT INTO planned_sessions (user_id,id,local_date,domain,subject,planned_minutes,status,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET local_date=excluded.local_date,domain=excluded.domain,subject=excluded.subject,planned_minutes=excluded.planned_minutes,status=excluded.status,notes=excluded.notes,updated_at=excluded.updated_at")
        .bind(user.userId,x.id,x.date,x.domain,x.subject,x.plannedMinutes,x.status,x.notes,x.createdAt,timestamp).run();
      return Response.json({ ok: true, id: x.id });
    }
    if (action === "plan.status") {
      const status = String(body.status ?? "");
      if (!statuses.has(status)) return fail("Planned-session status is invalid.");
      await dbValue.prepare("UPDATE planned_sessions SET status=?,updated_at=? WHERE user_id=? AND id=?")
        .bind(status,timestamp,user.userId,identifier(body.id)).run();
      return Response.json({ ok: true });
    }
    if (action === "plan.delete") {
      await dbValue.prepare("DELETE FROM planned_sessions WHERE user_id=? AND id=?").bind(user.userId,identifier(body.id)).run();
      return Response.json({ ok: true });
    }
    if (action === "deadline.save") {
      const x = normalizeDeadline(raw);
      await dbValue.prepare("INSERT INTO deadlines (user_id,id,game,title,due_date,date_quality,priority,done,notes,source_url,checked_on,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET game=excluded.game,title=excluded.title,due_date=excluded.due_date,date_quality=excluded.date_quality,priority=excluded.priority,done=excluded.done,notes=excluded.notes,source_url=excluded.source_url,checked_on=excluded.checked_on,updated_at=excluded.updated_at")
        .bind(user.userId,x.id,x.game,x.title,x.date,x.dateQuality,x.priority,x.done ? 1 : 0,x.notes,x.sourceUrl,x.checkedOn,x.createdAt,timestamp).run();
      return Response.json({ ok: true, id: x.id });
    }
    if (action === "deadline.delete") {
      await dbValue.prepare("DELETE FROM deadlines WHERE user_id=? AND id=?").bind(user.userId,identifier(body.id)).run();
      return Response.json({ ok: true });
    }
    return fail("Unknown action.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected request error.";
    return fail(message);
  }
}
