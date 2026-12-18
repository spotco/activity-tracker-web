import { env } from "cloudflare:workers";
import { buildSaveGameMutation } from "../../lib/save-game.mjs";

export const dynamic = "force-dynamic";

type Args = Record<string, unknown>;
type Row = Record<string, unknown>;
type Tool = { name: string; description: string; inputSchema: Record<string, unknown> };
const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object", properties, required, additionalProperties: false,
});
const str = (description: string, extra: Record<string, unknown> = {}) => ({ type: "string", description, ...extra });
const date = (description: string) => str(description, { pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
const nullableMinutes = { anyOf: [{ type: "integer", minimum: 1, maximum: 1440 }, { type: "null" }] };
const intention = { type: "string", enum: ["planned", "necessary", "distraction", "unclassified"] };
const domain = { type: "string", enum: ["gaming", "development", "maintenance", "life_admin", "other"] };
const fieldTypes = ["short_text","long_text","integer","decimal","boolean","date","time","datetime","duration","single_choice","multi_choice","url","reference"] as const;
const recordTypes = ["session","game","deadline","planned_session"] as const;
const tier = { type: "string", enum: ["main", "secondary", "optional", "backlog", "future"] };
const tools: Tool[] = [
  { name: "get_tracker_state", description: "Read the full current Activity Tracker: preferences, games, dailies, dated completions, plans, deadlines, and time entries.", inputSchema: object({}) },
  { name: "list_sessions", description: "Search actual time and journal entries by dates, activity/category, intention, subject, displacement, and custom field values. Unknown-duration records remain separate.", inputSchema: object({ from: date("Inclusive start date."), to: date("Inclusive end date."), game: str("Exact or partial game name."), project: str("Exact or partial project/task name."), category: str("Category ID or legacy domain."), categoryId:str("Category ID."), intention, displacedActivity:str("Exact or partial displaced activity."), customFieldKey:str("Optional custom-field key filter."), customFieldValue:{}, limit: { type: "integer", minimum: 1, maximum: 500 }, offset: { type: "integer", minimum: 0 } }) },
  { name: "get_session", description: "Read one session by its stable ID.", inputSchema: object({ id: str("Stable session ID.") }, ["id"]) },
  { name: "create_session", description: "Create an actual session or journal entry. Choose a dynamic categoryId or use the legacy category. Supply a stable ID and reuse it on retries. customFields are validated by their definitions.", inputSchema: object({ id: str("Stable unique ID; reuse the same ID if retrying."), date: date("User-assigned logical activity date. Never inferred from timestamp fields."), minutes: nullableMinutes, category: str("Legacy domain or category ID."), categoryId:str("Dynamic category ID."), subject: str("Game, project, or activity."), intention, displacedActivity: str("What this displaced, if anything."), note: str("Optional note."), plannedSessionId: str("Optional linked planned-session ID."),customFields:{type:"object",description:"Map of defined session field keys to values."} }, ["id", "date", "subject", "intention"]) },
  { name: "update_session", description: "Update only supplied session fields by stable ID. Pass minutes=null to set unknown duration. categoryId selects a dynamic category. Other fields remain unchanged.", inputSchema: object({ id: str("Stable session ID."), date: date("New user-assigned date."), minutes: nullableMinutes, category: str("Legacy domain or category ID."), categoryId:str("Dynamic category ID."), subject: str("Game, project, or activity."), intention, displacedActivity: str("What this displaced."), note: str("Optional note."), plannedSessionId: { anyOf: [str("Linked plan ID."), { type: "null" }] },customFields:{type:"object",description:"Map of defined session field keys to values; only listed keys change."} }, ["id"]) },
  { name: "delete_session", description: "Delete one session by stable ID. This cannot be undone.", inputSchema: object({ id: str("Stable session ID to delete.") }, ["id"]) },
  { name: "get_daily_checklist", description: "Read hard and soft daily activities and completion state for a date.", inputSchema: object({ date: date("Date to read.") }, ["date"]) },
  { name: "set_daily_completion", description: "Mark one daily complete or incomplete for a specified date.", inputSchema: object({ date: date("User-assigned local date."), dailyId: str("Stable daily activity ID."), completed: { type: "boolean" } }, ["date", "dailyId", "completed"]) },
  { name: "save_daily_activity", description: "Create or update a hard or soft daily checklist item. Use the existing ID to update a record; omitted optional fields keep defaults for new records.", inputSchema: object({ id: str("Stable daily ID; use the existing ID to update."), name: str("Game or activity name."), importance: { type: "string", enum: ["hard", "soft"] }, active: { type: "boolean" }, sortOrder: { type: "integer" } }, ["id", "name", "importance"]) },
  { name: "update_daily_activity", description: "Update only supplied fields on one daily checklist item. Other fields remain unchanged.", inputSchema: object({ id: str("Stable daily ID."), name: str("New display name."), importance: { type: "string", enum: ["hard", "soft"] }, active: { type: "boolean" }, sortOrder: { type: "integer" } }, ["id"]) },
  { name: "delete_daily_activity", description: "Remove a daily item and its dated completion records.", inputSchema: object({ id: str("Stable daily ID.") }, ["id"]) },
  { name: "list_games", description: "Read the full rotation, including main, secondary, optional, backlog, and future tiers.", inputSchema: object({}) },
  { name: "save_game", description: "Create or update a game record, including its tier, progress, next objective, and order. Use the existing ID to update.", inputSchema: object({ id: str("Stable game ID."), name: str("Game name."), tier, progress: str("Progress notes."), next: str("Next objective."), sortOrder: { type: "integer" } }, ["id", "name", "tier"]) },
  { name: "update_game", description: "Update only supplied fields on one game. Other fields remain unchanged.", inputSchema: object({ id: str("Stable game ID."), name: str("Game name."), tier, progress: str("Progress notes."), next: str("Next objective."), sortOrder: { type: "integer" } }, ["id"]) },
  { name: "delete_game", description: "Remove a game from the rotation and list by stable ID.", inputSchema: object({ id: str("Stable game ID.") }, ["id"]) },
  { name: "list_planned_sessions", description: "Read planned activities for a date range, including status and intended duration.", inputSchema: object({ from: date("Optional inclusive start date."), to: date("Optional inclusive end date."), status: { type: "string", enum: ["planned", "completed", "displaced", "skipped"] } }) },
  { name: "save_planned_session", description: "Create or replace a planned activity with a stable ID.", inputSchema: object({ id: str("Stable plan ID."), date: date("Planned local date."), category: domain, subject: str("Planned activity."), plannedMinutes: nullableMinutes, status: { type: "string", enum: ["planned", "completed", "displaced", "skipped"] }, notes: str("Notes.") }, ["id", "date", "category", "subject"]) },
  { name: "update_planned_session", description: "Update only supplied fields on one planned activity; other fields remain unchanged.", inputSchema: object({ id: str("Stable plan ID."), date: date("Planned local date."), category: domain, subject: str("Planned activity."), plannedMinutes: nullableMinutes, status: { type: "string", enum: ["planned", "completed", "displaced", "skipped"] }, notes: str("Notes.") }, ["id"]) },
  { name: "delete_planned_session", description: "Delete one planned activity by stable ID.", inputSchema: object({ id: str("Stable plan ID.") }, ["id"]) },
  { name: "list_deadlines", description: "Read upcoming or historical deadlines, retaining estimated versus confirmed dates and hard versus soft targets.", inputSchema: object({ includeDone: { type: "boolean" }, from: date("Optional inclusive date."), to: date("Optional inclusive date.") }) },
  { name: "save_deadline", description: "Create or update a deadline. The dateQuality field must be supplied and is never inferred from date changes.", inputSchema: object({ id: str("Stable deadline ID."), game: str("Game or activity."), title: str("Event, quest, or target."), date: date("Due or target date."), dateQuality: { type: "string", enum: ["confirmed", "estimated"] }, priority: { type: "string", enum: ["hard", "soft"] }, done: { type: "boolean" }, notes: str("Outstanding content or notes."), sourceUrl: str("Optional source URL."), checkedOn: date("Optional date source was checked.") }, ["id", "game", "title", "date", "dateQuality", "priority"]) },
  { name: "update_deadline", description: "Update only supplied fields on an existing deadline. Changing a date leaves confirmed/estimated status untouched unless dateQuality is explicitly supplied.", inputSchema: object({ id: str("Stable deadline ID."), game: str("Game or activity."), title: str("Event, quest, or target."), date: date("Due or target date."), dateQuality: { type: "string", enum: ["confirmed", "estimated"] }, priority: { type: "string", enum: ["hard", "soft"] }, done: { type: "boolean" }, notes: str("Outstanding content or notes."), sourceUrl: str("Optional source URL."), checkedOn: date("Date source was checked.") }, ["id"]) },
  { name: "complete_deadline", description: "Mark a deadline complete or incomplete without changing its date confidence or other fields.", inputSchema: object({ id: str("Stable deadline ID."), done: { type: "boolean" } }, ["id", "done"]) },
  { name: "delete_deadline", description: "Delete one deadline by stable ID.", inputSchema: object({ id: str("Stable deadline ID.") }, ["id"]) },
  { name: "get_activity_report", description: "Return date-range totals, raw records, category direct totals and parent rollups, intention comparisons, and optional custom-field filtering/grouping. Rollup totals overlap direct child totals; do not sum both sections. Unknown-duration records never enter numeric totals.", inputSchema: object({ from: date("Inclusive start date."), to: date("Inclusive end date."),customFieldKey:str("Optional exact custom-field key."),customFieldValue:{},groupByCustomField:str("Optional field key to group known-duration totals by.") }, ["from", "to"]) },
  { name: "get_preferences", description: "Read saved user preferences, including timezone, week start, days off, and day-boundary convention.", inputSchema: object({}) },
  { name: "update_preferences", description: "Update only supplied preference fields. Omitted fields are preserved.", inputSchema: object({ timezone: str("IANA timezone."), weekStartsOn: { type: "string", enum: ["monday", "sunday"] }, dayBoundary: str("How the user assigns sessions across dates."), daysOff: { type: "array", items: { type: "string", enum: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] } }, daysOffThrough: date("Optional end date for days-off preference.") }) },
  { name: "export_tracker_backup", description: "Export all tracker data in schemaVersion 1 JSON, suitable for import or archival.", inputSchema: object({}) },
  { name: "import_tracker_backup", description: "Validate and merge an Activity Tracker schemaVersion 1 backup using stable IDs. Existing records are preserved; duplicate IDs are ignored. This does not replace current data.", inputSchema: object({ data: { type: "object", description: "A complete or partial Activity Tracker backup (schemaVersion 1)." } }, ["data"]) },
  { name: "check_data_integrity", description: "Check tracker record IDs, enum values, date and duration validity, linked plans, daily definitions, and duplicate IDs without changing data.", inputSchema: object({}) },
  { name: "list_categories", description: "List active categories and optionally archived categories, including parent hierarchy and legacy domain mappings.", inputSchema: object({includeArchived:{type:"boolean"}}) },
  { name: "get_category", description: "Read one category by stable ID.", inputSchema: object({id:str("Stable category ID.")},["id"]) },
  { name: "create_category", description: "Create a data-backed category or subcategory. Existing records are never reclassified automatically.", inputSchema: object({id:str("Stable ID; use lowercase letters, numbers, underscores, or hyphens."),name:str("Display name."),description:str("Optional description."),parentId:str("Optional parent category ID."),color:str("Optional display color."),icon:str("Optional icon name."),sortOrder:{type:"integer"},legacyDomain:domain},["id","name"]) },
  { name: "update_category", description: "Update only supplied category fields; existing records keep their category assignment.", inputSchema: object({id:str("Stable category ID."),name:str("Display name."),description:str("Description."),parentId:{anyOf:[str("Parent ID."),{type:"null"}]},color:{anyOf:[str("Color."),{type:"null"}]},icon:{anyOf:[str("Icon."),{type:"null"}]},sortOrder:{type:"integer"},active:{type:"boolean"},legacyDomain:domain},["id"]) },
  { name: "archive_category", description: "Archive a category without deleting or reclassifying historical records.", inputSchema: object({id:str("Stable category ID.")},["id"]) },
  { name: "list_field_definitions", description: "List typed custom field definitions for a record type. Definitions are dynamic and need no code deployment.", inputSchema: object({recordType:{type:"string",enum:recordTypes},includeArchived:{type:"boolean"}}) },
  { name: "create_field_definition", description: "Create a validated optional or required typed field. Existing records stay valid; required fields need a default when records already exist.", inputSchema: object({key:str("Stable field key."),displayName:str("Display name."),description:str("Description."),fieldType:{type:"string",enum:fieldTypes},recordType:{type:"string",enum:recordTypes},required:{type:"boolean"},defaultValue:{},validation:{type:"object"},choices:{type:"array",items:{type:"string"}},referenceRecordType:{type:"string",enum:recordTypes},sortOrder:{type:"integer"}},["key","displayName","fieldType","recordType"]) },
  { name: "update_field_definition", description: "Update field metadata and validation. Type changes are refused while values exist; archive and create a new key for an incompatible type.", inputSchema: object({key:str("Stable field key."),displayName:str("Display name."),description:str("Description."),required:{type:"boolean"},defaultValue:{},validation:{type:"object"},choices:{type:"array",items:{type:"string"}},sortOrder:{type:"integer"},active:{type:"boolean"}},["key"]) },
  { name: "archive_field_definition", description: "Archive a field definition while preserving all historical values.", inputSchema: object({key:str("Stable field key.")},["key"]) },
  { name: "get_record_custom_fields", description: "Read active and archived custom-field values on a record.", inputSchema: object({recordType:{type:"string",enum:recordTypes},recordId:str("Stable record ID.")},["recordType","recordId"]) },
  { name: "set_record_custom_fields", description: "Set only named custom-field values on a record. Other record fields and custom values are untouched.", inputSchema: object({recordType:{type:"string",enum:recordTypes},recordId:str("Stable record ID."),values:{type:"object",description:"Map of field keys to typed values."}},["recordType","recordId","values"]) },
  { name: "clear_record_custom_field", description: "Clear one value without changing its definition or other record values.", inputSchema: object({recordType:{type:"string",enum:recordTypes},recordId:str("Stable record ID."),key:str("Field key.")},["recordType","recordId","key"]) },
];

const text = (value: unknown, field: string, max = 1200, required = false): string => {
  if (value === undefined && !required) return "";
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const result = value.trim();
  if ((required && !result) || result.length > max) throw new Error(`${field} is required and must be at most ${max} characters.`);
  return result;
};
const idValue = (value: unknown, field = "ID"): string => {
  const result = text(value, field, 120, true);
  if (!/^[A-Za-z0-9_-]+$/.test(result)) throw new Error(`${field} may contain only letters, numbers, underscores, and hyphens.`);
  return result;
};
const validDate = (value: unknown, field = "Date"): string => {
  const result = text(value, field, 10, true);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(result) ? new Date(`${result}T12:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== result) throw new Error(`${field} must be a real date in YYYY-MM-DD format.`);
  return result;
};
const enumValue = <T extends string>(value: unknown, field: string, values: readonly T[]): T => {
  if (typeof value !== "string" || !values.includes(value as T)) throw new Error(`${field} must be one of: ${values.join(", ")}.`);
  return value as T;
};
const entryDomains = ["gaming", "development", "maintenance", "life_admin", "other"] as const;
const intentions = ["planned", "necessary", "distraction", "unclassified"] as const;
const now = () => new Date().toISOString();
const db = () => { if (!env.DB) throw new Error("The tracker database is unavailable."); return env.DB; };
const all = async <T extends Row>(sql: string, values: unknown[]) => (await db().prepare(sql).bind(...values).all<T>()).results ?? [];
const first = async <T extends Row>(sql: string, values: unknown[]) => db().prepare(sql).bind(...values).first<T>();
const run = async (sql: string, values: unknown[]) => db().prepare(sql).bind(...values).run();
const insertIgnore = (table: string, columns: string[], values: unknown[]) => db().prepare(`INSERT OR IGNORE INTO ${table} (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})`).bind(...values);

async function readState(userId: string) {
  const queries = [
    all<Row>("SELECT * FROM time_entries WHERE user_id=? ORDER BY local_date DESC, created_at DESC", [userId]),
    all<Row>("SELECT * FROM games WHERE user_id=? ORDER BY sort_order,name", [userId]),
    all<Row>("SELECT * FROM daily_definitions WHERE user_id=? ORDER BY sort_order,name", [userId]),
    all<Row>("SELECT * FROM daily_completions WHERE user_id=? ORDER BY local_date DESC", [userId]),
    all<Row>("SELECT * FROM planned_sessions WHERE user_id=? ORDER BY local_date DESC,created_at DESC", [userId]),
    all<Row>("SELECT * FROM deadlines WHERE user_id=? ORDER BY due_date,title", [userId]),
    all<Row>("SELECT key,value FROM configuration WHERE user_id=?", [userId]),
    all<Row>("SELECT * FROM categories WHERE user_id=? ORDER BY parent_id,sort_order,name", [userId]),
    all<Row>("SELECT * FROM custom_field_definitions WHERE user_id=? ORDER BY record_type,sort_order,display_name", [userId]),
    all<Row>("SELECT record_type,record_id,field_key,value_json FROM custom_field_values WHERE user_id=?", [userId]),
  ];
  const [entries, games, dailies, completions, plans, deadlines, config,categories,fieldDefinitions,fieldValues] = await Promise.all(queries);
  const valuesByRecord=new Map<string,Args>();for(const v of fieldValues){const k=`${v.record_type}:${v.record_id}`;const item=valuesByRecord.get(k)??{};item[String(v.field_key)]=parseJson(v.value_json,null);valuesByRecord.set(k,item);}
  const preferences = Object.fromEntries(config.map((r) => { try { return [r.key, JSON.parse(String(r.value))]; } catch { return [r.key, r.value]; } }));
  return {
    schemaVersion: 1,
    categories: categories.map(categoryOut),
    fieldDefinitions: fieldDefinitions.map(fieldOut),
    customFieldValues: fieldValues.map(v=>({recordType:v.record_type,recordId:v.record_id,key:v.field_key,value:parseJson(v.value_json,null)})),
    preferences: { timezone: "America/New_York", weekStartsOn: "monday", dayBoundary: "user-assigned", ...(preferences.preferences ?? {}) },
    entries: entries.map((r) => ({ id:r.id, date:r.local_date, minutes:r.minutes, category:r.domain, categoryId:r.category_id??r.domain, subject:r.subject, intention:r.intention, plannedSessionId:r.planned_session_id, displacedActivity:r.displaced_activity, note:r.note, customFields:valuesByRecord.get(`session:${r.id}`)??{}, createdAt:r.created_at, updatedAt:r.updated_at })),
    games: games.map((r) => ({ id:r.id, name:r.name, tier:r.tier, progress:r.progress, next:r.next_action, customFields:valuesByRecord.get(`game:${r.id}`)??{},sortOrder:r.sort_order, updatedAt:r.updated_at })),
    dailies: dailies.map((r) => ({ id:r.id, name:r.name, importance:r.importance, active:Boolean(r.active), sortOrder:r.sort_order, updatedAt:r.updated_at })),
    dailyCompletions: completions.map((r) => ({ date:r.local_date, dailyId:r.daily_id, completed:Boolean(r.completed), updatedAt:r.updated_at })),
    plannedSessions: plans.map((r) => ({ id:r.id, date:r.local_date, category:r.domain, categoryId:r.category_id??r.domain, subject:r.subject, plannedMinutes:r.planned_minutes, status:r.status, notes:r.notes, customFields:valuesByRecord.get(`planned_session:${r.id}`)??{},createdAt:r.created_at, updatedAt:r.updated_at })),
    deadlines: deadlines.map((r) => ({ id:r.id, game:r.game, title:r.title, date:r.due_date, dateQuality:r.date_quality, priority:r.priority, done:Boolean(r.done), notes:r.notes, sourceUrl:r.source_url, checkedOn:r.checked_on,customFields:valuesByRecord.get(`deadline:${r.id}`)??{}, createdAt:r.created_at, updatedAt:r.updated_at })),
  };
}

async function ensureDynamicSchema(userId: string) {
  // Additive, idempotent migration against the existing authenticated D1 database.
  await db().batch([
    db().prepare("CREATE TABLE IF NOT EXISTS categories (user_id TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',parent_id TEXT,color TEXT,icon TEXT,sort_order INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,metadata_json TEXT NOT NULL DEFAULT '{}',legacy_domain TEXT NOT NULL DEFAULT 'other',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,id))"),
    db().prepare("CREATE TABLE IF NOT EXISTS custom_field_definitions (user_id TEXT NOT NULL,key TEXT NOT NULL,display_name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',field_type TEXT NOT NULL,record_type TEXT NOT NULL,required INTEGER NOT NULL DEFAULT 0,default_value_json TEXT,validation_json TEXT NOT NULL DEFAULT '{}',choices_json TEXT NOT NULL DEFAULT '[]',reference_record_type TEXT,sort_order INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,key))"),
    db().prepare("CREATE TABLE IF NOT EXISTS custom_field_values (user_id TEXT NOT NULL,record_type TEXT NOT NULL,record_id TEXT NOT NULL,field_key TEXT NOT NULL,value_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,record_type,record_id,field_key))"),
  ]);
  const addColumn = async (table: string, column: string) => {
    const info = await all<Row>(`PRAGMA table_info(${table})`, []);
    if (!info.some((r) => r.name === column)) await run(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT`, []);
  };
  await addColumn("time_entries", "category_id");
  await addColumn("planned_sessions", "category_id");
  const ts = now();
  const users = await all<Row>("SELECT user_id FROM time_entries UNION SELECT user_id FROM planned_sessions UNION SELECT user_id FROM configuration", []);
  for (const u of users) {
    const owner = String(u.user_id);
    for (const [id,name] of [["gaming","Gaming"],["development","Development"],["maintenance","Technical maintenance"],["life_admin","Life admin"],["other","Other"]]) {
      await db().prepare("INSERT OR IGNORE INTO categories (user_id,id,name,legacy_domain,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(owner,id,name,id,ts,ts).run();
    }
    await run("UPDATE time_entries SET category_id=domain WHERE user_id=? AND category_id IS NULL", [owner]);
    await run("UPDATE planned_sessions SET category_id=domain WHERE user_id=? AND category_id IS NULL", [owner]);
  }
  for (const [id,name] of [["gaming","Gaming"],["development","Development"],["maintenance","Technical maintenance"],["life_admin","Life admin"],["other","Other"]]) {
    await db().prepare("INSERT OR IGNORE INTO categories (user_id,id,name,legacy_domain,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(userId,id,name,id,ts,ts).run();
  }
  await run("UPDATE time_entries SET category_id=domain WHERE user_id=? AND category_id IS NULL", [userId]);
  await run("UPDATE planned_sessions SET category_id=domain WHERE user_id=? AND category_id IS NULL", [userId]);
}

function parseJson(value: unknown, fallback: unknown = {}) { try { return JSON.parse(String(value ?? "")); } catch { return fallback; } }
function validateDefinitionValue(type: string, choices: unknown[], constraints: Args, value: unknown, key: string) {
  const fail=()=>{throw new Error(`Default for '${key}' does not match the ${type} definition.`);};
  if(value===null)return;
  if(["short_text","long_text"].includes(type)){if(typeof value!=="string")fail();}
  else if(["integer","duration"].includes(type)){if(!Number.isInteger(value))fail();}
  else if(type==="decimal"){if(typeof value!=="number"||!Number.isFinite(value))fail();}
  else if(type==="boolean"){if(typeof value!=="boolean")fail();}
  else if(type==="date"){try{validDate(value,key);}catch{fail();}}
  else if(type==="time"){if(typeof value!=="string"||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value))fail();}
  else if(type==="datetime"){if(typeof value!=="string"||!/(Z|[+-]\d\d:\d\d)$/.test(value)||Number.isNaN(Date.parse(value)))fail();}
  else if(type==="single_choice"){if(typeof value!=="string"||!choices.includes(value))fail();}
  else if(type==="multi_choice"){if(!Array.isArray(value)||value.some(x=>!choices.includes(x)))fail();}
  else if(type==="url"){if(typeof value!=="string"||!/^https?:\/\//i.test(value))fail();}
  if(typeof value==="number"&&((constraints.minimum!==undefined&&value<Number(constraints.minimum))||(constraints.maximum!==undefined&&value>Number(constraints.maximum))))fail();
}
async function assertRecord(userId:string,recordType:string,recordId:string){const table=({session:"time_entries",game:"games",deadline:"deadlines",planned_session:"planned_sessions"} as Record<string,string>)[recordType];if(!table||!(await first(`SELECT id FROM ${table} WHERE user_id=? AND id=?`,[userId,recordId])))throw new Error(`No ${recordType} record exists with ID '${recordId}' for this account.`);}
async function resolveCategory(userId:string,value:unknown){const raw=text(value,"category",120,true);const row=await first<Row>("SELECT * FROM categories WHERE user_id=? AND (id=? OR legacy_domain=?) AND active=1 ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END LIMIT 1",[userId,raw,raw,raw]);if(!row)throw new Error(`No active category exists with ID or legacy domain '${raw}'. List categories first.`);return {id:String(row.id),domain:String(row.legacy_domain)};}
function categoryOut(r: Row) { return {id:r.id,name:r.name,description:r.description,parentId:r.parent_id,color:r.color,icon:r.icon,sortOrder:r.sort_order,active:Boolean(r.active),legacyDomain:r.legacy_domain,metadata:parseJson(r.metadata_json,{})}; }
function fieldOut(r: Row) { return {key:r.key,displayName:r.display_name,description:r.description,fieldType:r.field_type,recordType:r.record_type,required:Boolean(r.required),defaultValue:r.default_value_json===null?null:parseJson(r.default_value_json,null),validation:parseJson(r.validation_json,{}),choices:parseJson(r.choices_json,[]),referenceRecordType:r.reference_record_type,sortOrder:r.sort_order,active:Boolean(r.active)}; }
async function fieldsFor(userId: string, recordType: string, recordId: string) {
  const rows = await all<Row>("SELECT v.field_key,v.value_json,d.* FROM custom_field_values v LEFT JOIN custom_field_definitions d ON d.user_id=v.user_id AND d.key=v.field_key WHERE v.user_id=? AND v.record_type=? AND v.record_id=?", [userId,recordType,recordId]);
  return Object.fromEntries(rows.map(r=>[String(r.field_key),parseJson(r.value_json,null)]));
}
async function validateFieldValue(userId: string, key: string, recordType: string, value: unknown, includeArchived = false) {
  const d = await first<Row>(`SELECT * FROM custom_field_definitions WHERE user_id=? AND key=? AND record_type=?${includeArchived?"":" AND active=1"}`, [userId,key,recordType]);
  if(!d) throw new Error(`No active ${recordType} field exists with key '${key}'.`);
  const type=String(d.field_type), constraints=parseJson(d.validation_json,{}), choices=parseJson(d.choices_json,[]);
  const invalid=():never=>{throw new Error(`Value for '${key}' must satisfy the ${type} field definition${constraints.minimum!==undefined||constraints.maximum!==undefined?` (range ${constraints.minimum??"−∞"} to ${constraints.maximum??"∞"})`:""}.`);};
  if(value===null){if(Boolean(d.required))invalid();return null;}
  if(type==="short_text"||type==="long_text"){if(typeof value!=="string"||value.length>Math.min(type==="short_text"?300:5000,Number(constraints.maxLength??(type==="short_text"?300:5000))))invalid();}
  else if(type==="integer"||type==="duration"){if(!Number.isInteger(value)||(type==="duration"&&Number(value)<0))invalid();}
  else if(type==="decimal"){if(typeof value!=="number"||!Number.isFinite(value))invalid();}
  else if(type==="boolean"){if(typeof value!=="boolean")invalid();}
  else if(type==="date"){try{validDate(value,key);}catch{invalid();}}
  else if(type==="time"){if(typeof value!=="string"||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value))invalid();}
  else if(type==="datetime"){if(typeof value!=="string"||!/T/.test(value)||!/(Z|[+-]\d\d:\d\d)$/.test(value)||Number.isNaN(Date.parse(value)))invalid();}
  else if(type==="single_choice"){if(typeof value!=="string"||!choices.includes(value))invalid();}
  else if(type==="multi_choice"){if(!Array.isArray(value)||value.some(x=>typeof x!=="string"||!choices.includes(x)))invalid();}
  else if(type==="url"){if(typeof value!=="string"||!/^https?:\/\//i.test(value))invalid();}
  else if(type==="reference"){if(typeof value!=="string"||!value)invalid();const target=String(d.reference_record_type??"");const table=({session:"time_entries",game:"games",deadline:"deadlines",planned_session:"planned_sessions"} as Record<string,string>)[target];if(!table||!(await first(`SELECT id FROM ${table} WHERE user_id=? AND id=?`,[userId,value])))throw new Error(`Reference '${key}' must name an existing ${target} record for this account.`);}
  if(typeof value==="number"){if(constraints.minimum!==undefined&&value<constraints.minimum)invalid();if(constraints.maximum!==undefined&&value>constraints.maximum)invalid();}
  return value;
}

async function callTool(name: string, a: Args, userId: string): Promise<unknown> {
  const timestamp = now();
  if (name === "list_categories") return (await all<Row>(`SELECT * FROM categories WHERE user_id=?${a.includeArchived?"":" AND active=1"} ORDER BY parent_id,sort_order,name`,[userId])).map(categoryOut);
  if (name === "get_category") { const r=await first<Row>("SELECT * FROM categories WHERE user_id=? AND id=?",[userId,idValue(a.id)]);if(!r)throw new Error("Category not found.");return categoryOut(r); }
  if (name === "create_category") {
    const id=idValue(a.id,"Category ID"), nameText=text(a.name,"name",120,true), parent=a.parentId? idValue(a.parentId,"parentId"):null;
    if(parent&&!(await first("SELECT id FROM categories WHERE user_id=? AND id=? AND active=1",[userId,parent])))throw new Error("Active parent category not found.");
    const legacy=enumValue(a.legacyDomain??(parent?((await first<Row>("SELECT legacy_domain FROM categories WHERE user_id=? AND id=?",[userId,parent]))?.legacy_domain??"other"):"other"),"legacyDomain",entryDomains);
    await run("INSERT INTO categories (user_id,id,name,description,parent_id,color,icon,sort_order,active,metadata_json,legacy_domain,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,1,'{}',?,?,?)",[userId,id,nameText,text(a.description,"description",500),parent,a.color??null,a.icon??null,Number.isInteger(a.sortOrder)?a.sortOrder:0,legacy,timestamp,timestamp]);
    return callTool("get_category",{id},userId);
  }
  if (name === "update_category") {
    const id=idValue(a.id),old=await first<Row>("SELECT * FROM categories WHERE user_id=? AND id=?",[userId,id]);if(!old)throw new Error("Category not found.");
    const map:Record<string,[string,(v:unknown)=>unknown]>={name:["name",v=>text(v,"name",120,true)],description:["description",v=>text(v,"description",500)],parentId:["parent_id",v=>v===null?null:idValue(v,"parentId")],color:["color",v=>v===null?null:text(v,"color",30)],icon:["icon",v=>v===null?null:text(v,"icon",50)],sortOrder:["sort_order",v=>{if(!Number.isInteger(v))throw new Error("sortOrder must be an integer.");return v;}],active:["active",v=>{if(typeof v!=="boolean")throw new Error("active must be boolean.");return v?1:0;}],legacyDomain:["legacy_domain",v=>enumValue(v,"legacyDomain",entryDomains)]};
    const set:string[]=[],vals:unknown[]=[];for(const [k,[c,parse]] of Object.entries(map))if(Object.hasOwn(a,k)){set.push(`${c}=?`);vals.push(parse(a[k]));}
    if(!set.length)throw new Error("Provide at least one category field to update.");set.push("updated_at=?");vals.push(timestamp,userId,id);await run(`UPDATE categories SET ${set.join(",")} WHERE user_id=? AND id=?`,vals);return callTool("get_category",{id},userId);
  }
  if (name === "archive_category") {const id=idValue(a.id);if(!(await first("SELECT id FROM categories WHERE user_id=? AND id=?",[userId,id])))throw new Error("Category not found.");await run("UPDATE categories SET active=0,updated_at=? WHERE user_id=? AND id=?",[timestamp,userId,id]);return {id,archived:true};}
  if (name === "list_field_definitions") {const clauses=["user_id=?"],vals:unknown[]=[userId];if(a.recordType){clauses.push("record_type=?");vals.push(enumValue(a.recordType,"recordType",recordTypes));}if(!a.includeArchived)clauses.push("active=1");return (await all<Row>(`SELECT * FROM custom_field_definitions WHERE ${clauses.join(" AND ")} ORDER BY record_type,sort_order,display_name`,vals)).map(fieldOut);}
  if (name === "create_field_definition") {
    const key=idValue(a.key,"Field key"),recordType=enumValue(a.recordType,"recordType",recordTypes),fieldType=enumValue(a.fieldType,"fieldType",fieldTypes),display=text(a.displayName,"displayName",120,true),choices=Array.isArray(a.choices)?a.choices.map((x)=>text(x,"choice",100,true)):[];
    if(["single_choice","multi_choice"].includes(fieldType)&&(!choices.length||new Set(choices).size!==choices.length))throw new Error("Choice fields require a non-empty list of unique choices.");
    const count=await first<Row>(`SELECT COUNT(*) AS count FROM ${({session:"time_entries",game:"games",deadline:"deadlines",planned_session:"planned_sessions"} as Record<string,string>)[recordType]} WHERE user_id=?`,[userId]);
    const required=a.required===true; if(required&&Number(count?.count??0)>0&&a.defaultValue===undefined)throw new Error("A required field on existing records needs a default value; use an optional field or supply a default.");
    let defaultJson:string|null=null;if(a.defaultValue!==undefined){await validateDefinitionValue(fieldType,choices,a.validation??{},a.defaultValue,key);defaultJson=JSON.stringify(a.defaultValue);}
    if(fieldType==="reference"&&!recordTypes.includes(a.referenceRecordType as never))throw new Error("Reference fields need a valid referenceRecordType.");
    await run("INSERT INTO custom_field_definitions (user_id,key,display_name,description,field_type,record_type,required,default_value_json,validation_json,choices_json,reference_record_type,sort_order,active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)",[userId,key,display,text(a.description,"description",500),fieldType,recordType,required?1:0,defaultJson,JSON.stringify(a.validation??{}),JSON.stringify(choices),a.referenceRecordType??null,Number.isInteger(a.sortOrder)?a.sortOrder:0,timestamp,timestamp]);
    if(required&&defaultJson!==null){const table=({session:"time_entries",game:"games",deadline:"deadlines",planned_session:"planned_sessions"} as Record<string,string>)[recordType];const rows=await all<Row>(`SELECT id FROM ${table} WHERE user_id=?`,[userId]);for(const r of rows)await run("INSERT OR IGNORE INTO custom_field_values (user_id,record_type,record_id,field_key,value_json,updated_at) VALUES (?,?,?,?,?,?)",[userId,recordType,r.id,key,defaultJson,timestamp]);}
    return (await callTool("list_field_definitions",{recordType,includeArchived:true},userId) as Row[]).find(r=>r.key===key);
  }
  if (name === "update_field_definition") {
    const key=idValue(a.key),old=await first<Row>("SELECT * FROM custom_field_definitions WHERE user_id=? AND key=?",[userId,key]);if(!old)throw new Error("Field definition not found.");
    const valuesCount=await first<Row>("SELECT COUNT(*) AS count FROM custom_field_values WHERE user_id=? AND field_key=?",[userId,key]);
    const map:Record<string,[string,(v:unknown)=>unknown]>={displayName:["display_name",v=>text(v,"displayName",120,true)],description:["description",v=>text(v,"description",500)],required:["required",v=>{if(typeof v!=="boolean")throw new Error("required must be boolean.");return v?1:0;}],validation:["validation_json",v=>JSON.stringify(v)],choices:["choices_json",v=>{if(!Array.isArray(v))throw new Error("choices must be an array.");return JSON.stringify(v.map(x=>text(x,"choice",100,true)));}],sortOrder:["sort_order",v=>{if(!Number.isInteger(v))throw new Error("sortOrder must be an integer.");return v;}],active:["active",v=>{if(typeof v!=="boolean")throw new Error("active must be boolean.");return v?1:0;}],defaultValue:["default_value_json",v=>v===null?null:JSON.stringify(v)]};
    if(a.fieldType!==undefined&&a.fieldType!==old.field_type&&Number(valuesCount?.count??0)>0)throw new Error("Field type cannot change while stored values exist. Archive this key and create a new field; historical values remain intact.");
    const set:string[]=[],vals:unknown[]=[];for(const [k,[c,parse]] of Object.entries(map))if(Object.hasOwn(a,k)){set.push(`${c}=?`);vals.push(parse(a[k]));}if(!set.length)throw new Error("Provide at least one definition field to update.");set.push("updated_at=?");vals.push(timestamp,userId,key);await run(`UPDATE custom_field_definitions SET ${set.join(",")} WHERE user_id=? AND key=?`,vals);return (await callTool("list_field_definitions",{includeArchived:true},userId) as Row[]).find(r=>r.key===key);
  }
  if (name === "archive_field_definition") {const key=idValue(a.key);if(!(await first("SELECT key FROM custom_field_definitions WHERE user_id=? AND key=?",[userId,key])))throw new Error("Field definition not found.");await run("UPDATE custom_field_definitions SET active=0,updated_at=? WHERE user_id=? AND key=?",[timestamp,userId,key]);return {key,archived:true,valuesPreserved:true};}
  if (name === "get_record_custom_fields") {const rt=enumValue(a.recordType,"recordType",recordTypes),rid=idValue(a.recordId,"recordId");await assertRecord(userId,rt,rid);return {recordType:rt,recordId:rid,values:await fieldsFor(userId,rt,rid)};}
  if (name === "set_record_custom_fields") {const rt=enumValue(a.recordType,"recordType",recordTypes),rid=idValue(a.recordId,"recordId");await assertRecord(userId,rt,rid);if(!a.values||typeof a.values!=="object"||Array.isArray(a.values))throw new Error("values must be an object keyed by field key.");const statements:D1PreparedStatement[]=[];for(const [key,value] of Object.entries(a.values as Args)){const checked=await validateFieldValue(userId,key,rt,value);statements.push(db().prepare("INSERT INTO custom_field_values (user_id,record_type,record_id,field_key,value_json,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,record_type,record_id,field_key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at").bind(userId,rt,rid,key,JSON.stringify(checked),timestamp));}if(!statements.length)throw new Error("Provide at least one field value.");await db().batch(statements);return {recordType:rt,recordId:rid,values:await fieldsFor(userId,rt,rid)};}
  if (name === "clear_record_custom_field") {const rt=enumValue(a.recordType,"recordType",recordTypes),rid=idValue(a.recordId,"recordId"),key=idValue(a.key,"key");await run("DELETE FROM custom_field_values WHERE user_id=? AND record_type=? AND record_id=? AND field_key=?",[userId,rt,rid,key]);return {recordType:rt,recordId:rid,key,cleared:true};}
  if (name === "get_tracker_state") return readState(userId);
  if (name === "list_sessions") {
    const clauses = ["user_id=?"], values: unknown[] = [userId];
    if (a.from !== undefined) { clauses.push("local_date>=?"); values.push(validDate(a.from, "from")); }
    if (a.to !== undefined) { clauses.push("local_date<=?"); values.push(validDate(a.to, "to")); }
    if (a.game !== undefined) { clauses.push("domain='gaming' AND subject LIKE ?"); values.push(`%${text(a.game,"game",160,true)}%`); }
    if (a.project !== undefined) { clauses.push("domain<>'gaming' AND subject LIKE ?"); values.push(`%${text(a.project,"project",160,true)}%`); }
    if (a.categoryId !== undefined || a.category !== undefined) {const category=await resolveCategory(userId,a.categoryId??a.category);clauses.push("category_id=?");values.push(category.id);}
    if (a.displacedActivity !== undefined) {clauses.push("displaced_activity LIKE ?");values.push(`%${text(a.displacedActivity,"displacedActivity",160,true)}%`);}
    if(a.customFieldKey!==undefined){const key=idValue(a.customFieldKey,"customFieldKey");const v=JSON.stringify(a.customFieldValue);clauses.push("EXISTS (SELECT 1 FROM custom_field_values cv WHERE cv.user_id=time_entries.user_id AND cv.record_type='session' AND cv.record_id=time_entries.id AND cv.field_key=?"+(a.customFieldValue!==undefined?" AND cv.value_json=?":"")+")");values.push(key);if(a.customFieldValue!==undefined)values.push(v);}
    if (a.intention !== undefined) { clauses.push("intention=?"); values.push(enumValue(a.intention,"intention",intentions)); }
    const limit = Math.min(500, Math.max(1, Number.isInteger(a.limit) ? Number(a.limit) : 100));
    const offset = Math.max(0, Number.isInteger(a.offset) ? Number(a.offset) : 0);
    const rows = await all<Row>(`SELECT * FROM time_entries WHERE ${clauses.join(" AND ")} ORDER BY local_date DESC,created_at DESC LIMIT ? OFFSET ?`, [...values,limit,offset]);
    return Promise.all(rows.map(async (r) => ({ id:r.id,date:r.local_date,minutes:r.minutes,category:r.domain,categoryId:r.category_id??r.domain,subject:r.subject,intention:r.intention,plannedSessionId:r.planned_session_id,displacedActivity:r.displaced_activity,note:r.note,customFields:await fieldsFor(userId,"session",String(r.id)),createdAt:r.created_at,updatedAt:r.updated_at })));
  }
  if (name === "get_session") {
    const r = await first<Row>("SELECT * FROM time_entries WHERE user_id=? AND id=?", [userId,idValue(a.id)]);
    if (!r) throw new Error("No session exists with that ID.");
    return { id:r.id,date:r.local_date,minutes:r.minutes,category:r.domain,categoryId:r.category_id??r.domain,subject:r.subject,intention:r.intention,plannedSessionId:r.planned_session_id,displacedActivity:r.displaced_activity,note:r.note,customFields:await fieldsFor(userId,"session",String(r.id)),createdAt:r.created_at,updatedAt:r.updated_at };
  }
  if (name === "create_session") {
    const id = idValue(a.id,"Session ID"), day = validDate(a.date), cat = await resolveCategory(userId,a.categoryId??a.category), subject = text(a.subject,"subject",160,true), intent = enumValue(a.intention,"intention",intentions);
    const minutes = a.minutes === undefined || a.minutes === null ? null : Number(a.minutes);
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) throw new Error("minutes must be null or an integer from 1 to 1440.");
    const displaced = text(a.displacedActivity,"displacedActivity",160), note=text(a.note,"note",1200);
    const planned = a.plannedSessionId === undefined || a.plannedSessionId === null || a.plannedSessionId === "" ? null : idValue(a.plannedSessionId,"plannedSessionId");
    if (planned && !(await first("SELECT id FROM planned_sessions WHERE user_id=? AND id=?",[userId,planned]))) throw new Error("The linked planned session was not found for this user.");
    const existing = await first<Row>("SELECT * FROM time_entries WHERE user_id=? AND id=?", [userId,id]);
    if (existing) {
      const same = existing.local_date===day && existing.minutes===minutes && existing.category_id===cat.id && existing.subject===subject && existing.intention===intent && existing.displaced_activity===displaced && existing.note===note && existing.planned_session_id===planned;
      if (!same) throw new Error("That session ID already exists with different values. Read it first and use update_session; no record was changed.");
      return { id,created:false,session:await callTool("get_session",{id},userId),message:"This exact session already exists; no duplicate was created." };
    }
    const statements=[db().prepare("INSERT INTO time_entries (user_id,id,local_date,minutes,domain,category_id,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(userId,id,day,minutes,cat.domain,cat.id,subject,intent,planned,displaced,note,timestamp,timestamp)];
    if(planned)statements.push(db().prepare("UPDATE planned_sessions SET status=?,updated_at=? WHERE user_id=? AND id=?").bind(intent==="planned"?"completed":"displaced",timestamp,userId,planned));
    if(a.customFields!==undefined){if(!a.customFields||typeof a.customFields!=="object"||Array.isArray(a.customFields))throw new Error("customFields must be an object keyed by field key.");for(const [key,value] of Object.entries(a.customFields as Args)){const checked=await validateFieldValue(userId,key,"session",value);statements.push(db().prepare("INSERT INTO custom_field_values (user_id,record_type,record_id,field_key,value_json,updated_at) VALUES (?,?,?,?,?,?)").bind(userId,"session",id,key,JSON.stringify(checked),timestamp));}}
    await db().batch(statements);
    return { id,created:true,session:await callTool("get_session",{id},userId) };
  }
  if (name === "update_session") {
    const id=idValue(a.id), current=await first<Row>("SELECT * FROM time_entries WHERE user_id=? AND id=?",[userId,id]);
    if (!current) throw new Error("No session exists with that ID. No record was changed.");
    const cols: Record<string,[string,(v:unknown)=>unknown]> = {
      date:["local_date",v=>validDate(v)], minutes:["minutes",v=>{ if(v===null)return null; const n=Number(v); if(!Number.isInteger(n)||n<1||n>1440) throw new Error("minutes must be null or an integer from 1 to 1440."); return n; }],
      subject:["subject",v=>text(v,"subject",160,true)], intention:["intention",v=>enumValue(v,"intention",intentions)],
      displacedActivity:["displaced_activity",v=>text(v,"displacedActivity",160)], note:["note",v=>text(v,"note",1200)], plannedSessionId:["planned_session_id",v=>v===null||v===""?null:idValue(v,"plannedSessionId")],
    };
    const sets:string[]=[], vals:unknown[]=[];
    for(const [key,[col,parse]] of Object.entries(cols)) if(Object.hasOwn(a,key)){ sets.push(`${col}=?`); vals.push(parse(a[key])); }
    if(Object.hasOwn(a,"category")||Object.hasOwn(a,"categoryId")){const category=await resolveCategory(userId,a.categoryId??a.category);sets.push("domain=?","category_id=?");vals.push(category.domain,category.id);}
    if(!sets.length) throw new Error("Provide at least one field to update.");
    sets.push("updated_at=?"); vals.push(timestamp,userId,id);
    const newPlan=Object.hasOwn(a,"plannedSessionId")?(a.plannedSessionId===null||a.plannedSessionId===""?null:idValue(a.plannedSessionId,"plannedSessionId")):current.planned_session_id;
    const newIntent=enumValue(a.intention===undefined?current.intention:a.intention,"intention",intentions);
    if(newPlan&&!(await first("SELECT id FROM planned_sessions WHERE user_id=? AND id=?",[userId,newPlan])))throw new Error("The linked planned session was not found for this user.");
    const statements=[db().prepare(`UPDATE time_entries SET ${sets.join(",")} WHERE user_id=? AND id=?`).bind(...vals)];
    if(current.planned_session_id&&current.planned_session_id!==newPlan)statements.push(db().prepare("UPDATE planned_sessions SET status='planned',updated_at=? WHERE user_id=? AND id=? AND NOT EXISTS (SELECT 1 FROM time_entries WHERE user_id=? AND planned_session_id=?)").bind(timestamp,userId,current.planned_session_id,userId,current.planned_session_id));
    if(newPlan)statements.push(db().prepare("UPDATE planned_sessions SET status=?,updated_at=? WHERE user_id=? AND id=?").bind(newIntent==="planned"?"completed":"displaced",timestamp,userId,newPlan));
    if(a.customFields!==undefined){if(!a.customFields||typeof a.customFields!=="object"||Array.isArray(a.customFields))throw new Error("customFields must be an object keyed by field key.");for(const [key,value] of Object.entries(a.customFields as Args)){const checked=await validateFieldValue(userId,key,"session",value);statements.push(db().prepare("INSERT INTO custom_field_values (user_id,record_type,record_id,field_key,value_json,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,record_type,record_id,field_key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at").bind(userId,"session",id,key,JSON.stringify(checked),timestamp));}}
    await db().batch(statements);
    return { id,session:await callTool("get_session",{id},userId) };
  }
  if (name === "delete_session") {
    const id=idValue(a.id), r=await first<Row>("SELECT planned_session_id FROM time_entries WHERE user_id=? AND id=?",[userId,id]);
    if(!r) throw new Error("No session exists with that ID; nothing was deleted.");
    const statements=[db().prepare("DELETE FROM time_entries WHERE user_id=? AND id=?").bind(userId,id),db().prepare("DELETE FROM custom_field_values WHERE user_id=? AND record_type='session' AND record_id=?").bind(userId,id)];
    if(r.planned_session_id)statements.push(db().prepare("UPDATE planned_sessions SET status='planned',updated_at=? WHERE user_id=? AND id=? AND NOT EXISTS (SELECT 1 FROM time_entries WHERE user_id=? AND planned_session_id=?)").bind(timestamp,userId,r.planned_session_id,userId,r.planned_session_id));
    await db().batch(statements); return {deleted:true,id};
  }
  if (name === "get_daily_checklist") {
    const day=validDate(a.date), [definitions,checks]=await Promise.all([
      all<Row>("SELECT id,name,importance,active,sort_order FROM daily_definitions WHERE user_id=? AND active=1 ORDER BY sort_order,name",[userId]),
      all<Row>("SELECT daily_id,completed FROM daily_completions WHERE user_id=? AND local_date=?",[userId,day]),
    ]);
    const done=new Map(checks.map(r=>[r.daily_id,Boolean(r.completed)]));
    return {date:day,items:definitions.map(r=>({id:r.id,name:r.name,importance:r.importance,completed:done.get(r.id)??false}))};
  }
  if (name === "set_daily_completion") {
    const day=validDate(a.date),dailyId=idValue(a.dailyId,"dailyId");
    if(typeof a.completed!=="boolean") throw new Error("completed must be true or false.");
    if(!(await first("SELECT id FROM daily_definitions WHERE user_id=? AND id=? AND active=1",[userId,dailyId]))) throw new Error("That active daily activity was not found.");
    await run("INSERT INTO daily_completions (user_id,local_date,daily_id,completed,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id,local_date,daily_id) DO UPDATE SET completed=excluded.completed,updated_at=excluded.updated_at",[userId,day,dailyId,a.completed?1:0,timestamp]);
    return {date:day,dailyId,completed:a.completed};
  }
  if (name === "save_daily_activity") {
    const id=idValue(a.id),name=text(a.name,"name",120,true),importance=enumValue(a.importance,"importance",["hard","soft"] as const);
    const old=await first<Row>("SELECT * FROM daily_definitions WHERE user_id=? AND id=?",[userId,id]);
    await run("INSERT INTO daily_definitions (user_id,id,name,importance,active,sort_order,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET name=excluded.name,importance=excluded.importance,active=excluded.active,sort_order=excluded.sort_order,updated_at=excluded.updated_at",[userId,id,name,importance,a.active===undefined?(old?.active??1):(a.active?1:0),Number.isInteger(a.sortOrder)?a.sortOrder:(old?.sort_order??0),timestamp]);
    return {id,saved:true};
  }
  if (name === "update_daily_activity") {
    const id=idValue(a.id),old=await first<Row>("SELECT * FROM daily_definitions WHERE user_id=? AND id=?",[userId,id]); if(!old)throw new Error("Daily activity not found.");
    if(a.active!==undefined&&typeof a.active!=="boolean")throw new Error("active must be true or false.");
    if(a.sortOrder!==undefined&&!Number.isInteger(a.sortOrder))throw new Error("sortOrder must be an integer.");
    await run("UPDATE daily_definitions SET name=?,importance=?,active=?,sort_order=?,updated_at=? WHERE user_id=? AND id=?",[a.name===undefined?old.name:text(a.name,"name",120,true),a.importance===undefined?old.importance:enumValue(a.importance,"importance",["hard","soft"] as const),a.active===undefined?old.active:(a.active?1:0),a.sortOrder===undefined?old.sort_order:a.sortOrder,timestamp,userId,id]); return {id,updated:true};
  }
  if (name === "delete_daily_activity") {
    const id=idValue(a.id),old=await first("SELECT id FROM daily_definitions WHERE user_id=? AND id=?",[userId,id]); if(!old) throw new Error("Daily activity not found.");
    await db().batch([db().prepare("DELETE FROM daily_definitions WHERE user_id=? AND id=?").bind(userId,id),db().prepare("DELETE FROM daily_completions WHERE user_id=? AND daily_id=?").bind(userId,id)]); return {id,deleted:true};
  }
  if (name === "list_games") return (await all<Row>("SELECT * FROM games WHERE user_id=? ORDER BY sort_order,name",[userId])).map(r=>({id:r.id,name:r.name,tier:r.tier,progress:r.progress,next:r.next_action,sortOrder:r.sort_order,updatedAt:r.updated_at}));
  if (name === "save_game") {
    const id=idValue(a.id),old=await first<Row>("SELECT * FROM games WHERE user_id=? AND id=?",[userId,id]);
    const mutation=buildSaveGameMutation({userId,id:a.id,name:a.name,tier:a.tier,progress:a.progress,next:a.next,sortOrder:a.sortOrder},old,timestamp);
    await run(mutation.sql,mutation.values); return {id,saved:true,created:!old};
  }
  if (name === "update_game") {
    const id=idValue(a.id),old=await first<Row>("SELECT * FROM games WHERE user_id=? AND id=?",[userId,id]); if(!old)throw new Error("Game not found.");
    if(a.sortOrder!==undefined&&!Number.isInteger(a.sortOrder))throw new Error("sortOrder must be an integer.");
    await run("UPDATE games SET name=?,tier=?,progress=?,next_action=?,sort_order=?,updated_at=? WHERE user_id=? AND id=?",[a.name===undefined?old.name:text(a.name,"name",120,true),a.tier===undefined?old.tier:enumValue(a.tier,"tier",["main","secondary","optional","backlog","future"] as const),a.progress===undefined?old.progress:text(a.progress,"progress",500),a.next===undefined?old.next_action:text(a.next,"next",300),a.sortOrder===undefined?old.sort_order:a.sortOrder,timestamp,userId,id]); return {id,updated:true};
  }
  if (name === "delete_game") { const id=idValue(a.id),old=await first("SELECT id FROM games WHERE user_id=? AND id=?",[userId,id]); if(!old) throw new Error("Game not found."); await db().batch([db().prepare("DELETE FROM games WHERE user_id=? AND id=?").bind(userId,id),db().prepare("DELETE FROM custom_field_values WHERE user_id=? AND record_type='game' AND record_id=?").bind(userId,id)]); return {id,deleted:true}; }
  if (name === "list_planned_sessions") {
    const c=["user_id=?"],v:unknown[]=[userId]; if(a.from!==undefined){c.push("local_date>=?");v.push(validDate(a.from,"from"));} if(a.to!==undefined){c.push("local_date<=?");v.push(validDate(a.to,"to"));} if(a.status!==undefined){c.push("status=?");v.push(enumValue(a.status,"status",["planned","completed","displaced","skipped"] as const));}
    return (await all<Row>(`SELECT * FROM planned_sessions WHERE ${c.join(" AND ")} ORDER BY local_date,created_at`,v)).map(r=>({id:r.id,date:r.local_date,category:r.domain,subject:r.subject,plannedMinutes:r.planned_minutes,status:r.status,notes:r.notes}));
  }
  if (name === "save_planned_session") {
    const id=idValue(a.id),day=validDate(a.date),cat=enumValue(a.category,"category",entryDomains),subject=text(a.subject,"subject",160,true),old=await first<Row>("SELECT * FROM planned_sessions WHERE user_id=? AND id=?",[userId,id]);
    const mins=a.plannedMinutes==null?null:Number(a.plannedMinutes);if(mins!==null&&(!Number.isInteger(mins)||mins<1||mins>1440))throw new Error("plannedMinutes must be null or an integer from 1 to 1440.");
    const status=a.status===undefined?(old?.status??"planned"):enumValue(a.status,"status",["planned","completed","displaced","skipped"] as const),notes=text(a.notes,"notes",1200);
    await run("INSERT INTO planned_sessions (user_id,id,local_date,domain,subject,planned_minutes,status,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET local_date=excluded.local_date,domain=excluded.domain,subject=excluded.subject,planned_minutes=excluded.planned_minutes,status=excluded.status,notes=excluded.notes,updated_at=excluded.updated_at",[userId,id,day,cat,subject,mins,status,notes,old?.created_at??timestamp,timestamp]);return {id,saved:true};
  }
  if (name === "update_planned_session") {
    const id=idValue(a.id),old=await first<Row>("SELECT * FROM planned_sessions WHERE user_id=? AND id=?",[userId,id]);if(!old)throw new Error("Planned session not found.");
    const fields:Record<string,[string,(v:unknown)=>unknown]>={date:["local_date",v=>validDate(v)],category:["domain",v=>enumValue(v,"category",entryDomains)],subject:["subject",v=>text(v,"subject",160,true)],plannedMinutes:["planned_minutes",v=>{if(v===null)return null;const n=Number(v);if(!Number.isInteger(n)||n<1||n>1440)throw new Error("plannedMinutes must be null or 1–1440.");return n;}],status:["status",v=>enumValue(v,"status",["planned","completed","displaced","skipped"] as const)],notes:["notes",v=>text(v,"notes",1200)]};
    const sets:string[]=[],values:unknown[]=[];for(const [k,[col,parse]] of Object.entries(fields))if(Object.hasOwn(a,k)){sets.push(`${col}=?`);values.push(parse(a[k]));}if(!sets.length)throw new Error("Provide at least one field to update.");sets.push("updated_at=?");values.push(timestamp,userId,id);await run(`UPDATE planned_sessions SET ${sets.join(",")} WHERE user_id=? AND id=?`,values);return {id,updated:true};
  }
  if (name === "delete_planned_session") {const id=idValue(a.id),old=await first("SELECT id FROM planned_sessions WHERE user_id=? AND id=?",[userId,id]);if(!old)throw new Error("Planned session not found.");await db().batch([db().prepare("DELETE FROM planned_sessions WHERE user_id=? AND id=?").bind(userId,id),db().prepare("DELETE FROM custom_field_values WHERE user_id=? AND record_type='planned_session' AND record_id=?").bind(userId,id)]);return {id,deleted:true};}
  if (name === "list_deadlines") {
    const c=["user_id=?"],v:unknown[]=[userId]; if(!a.includeDone)c.push("done=0"); if(a.from!==undefined){c.push("due_date>=?");v.push(validDate(a.from,"from"));} if(a.to!==undefined){c.push("due_date<=?");v.push(validDate(a.to,"to"));}
    return (await all<Row>(`SELECT * FROM deadlines WHERE ${c.join(" AND ")} ORDER BY due_date,title`,v)).map(r=>({id:r.id,game:r.game,title:r.title,date:r.due_date,dateQuality:r.date_quality,priority:r.priority,done:Boolean(r.done),notes:r.notes,sourceUrl:r.source_url,checkedOn:r.checked_on}));
  }
  if (name === "save_deadline") {
    const id=idValue(a.id),game=text(a.game,"game",120,true),title=text(a.title,"title",180,true),day=validDate(a.date),quality=enumValue(a.dateQuality,"dateQuality",["confirmed","estimated"] as const),priority=enumValue(a.priority,"priority",["hard","soft"] as const),old=await first<Row>("SELECT * FROM deadlines WHERE user_id=? AND id=?",[userId,id]);
    const done=a.done===undefined?Boolean(old?.done):Boolean(a.done),notes=text(a.notes,"notes",1200),sourceUrl=text(a.sourceUrl,"sourceUrl",500); if(sourceUrl&&!/^https?:\/\//i.test(sourceUrl)) throw new Error("sourceUrl must be http or https."); const checkedOn=a.checkedOn===undefined?(old?.checked_on??""):validDate(a.checkedOn,"checkedOn");
    await run("INSERT INTO deadlines (user_id,id,game,title,due_date,date_quality,priority,done,notes,source_url,checked_on,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET game=excluded.game,title=excluded.title,due_date=excluded.due_date,date_quality=excluded.date_quality,priority=excluded.priority,done=excluded.done,notes=excluded.notes,source_url=excluded.source_url,checked_on=excluded.checked_on,updated_at=excluded.updated_at",[userId,id,game,title,day,quality,priority,done?1:0,notes,sourceUrl,checkedOn,old?.created_at??timestamp,timestamp]); return {id,saved:true,dateQuality:quality,priority,done};
  }
  if (name === "update_deadline") {
    const id=idValue(a.id),old=await first<Row>("SELECT * FROM deadlines WHERE user_id=? AND id=?",[userId,id]);if(!old)throw new Error("Deadline not found.");
    const merged:Args={id,game:old.game,title:old.title,date:old.due_date,dateQuality:old.date_quality,priority:old.priority,done:Boolean(old.done),notes:old.notes,sourceUrl:old.source_url,checkedOn:old.checked_on,...a}; return callTool("save_deadline",merged,userId);
  }
  if (name === "complete_deadline") { const id=idValue(a.id); if(typeof a.done!=="boolean") throw new Error("done must be true or false."); const old=await first("SELECT id FROM deadlines WHERE user_id=? AND id=?",[userId,id]); if(!old)throw new Error("Deadline not found."); await run("UPDATE deadlines SET done=?,updated_at=? WHERE user_id=? AND id=?",[a.done?1:0,timestamp,userId,id]); return {id,done:a.done}; }
  if (name === "delete_deadline") { const id=idValue(a.id),old=await first("SELECT id FROM deadlines WHERE user_id=? AND id=?",[userId,id]); if(!old)throw new Error("Deadline not found."); await db().batch([db().prepare("DELETE FROM deadlines WHERE user_id=? AND id=?").bind(userId,id),db().prepare("DELETE FROM custom_field_values WHERE user_id=? AND record_type='deadline' AND record_id=?").bind(userId,id)]); return {id,deleted:true}; }
  if (name === "get_activity_report") {
    const from=validDate(a.from,"from"),to=validDate(a.to,"to"); if(from>to)throw new Error("from must be on or before to.");
    const [entries,plans]=await Promise.all([all<Row>("SELECT * FROM time_entries WHERE user_id=? AND local_date>=? AND local_date<=? ORDER BY local_date,created_at",[userId,from,to]),all<Row>("SELECT * FROM planned_sessions WHERE user_id=? AND local_date>=? AND local_date<=? ORDER BY local_date,created_at",[userId,from,to])]);
    const categories=await all<Row>("SELECT id,name,parent_id,legacy_domain FROM categories WHERE user_id=?",[userId]);const catMap=new Map(categories.map(c=>[String(c.id),c]));
    const selected=[] as Row[];for(const r of entries){const fields=await fieldsFor(userId,"session",String(r.id));if(a.customFieldKey!==undefined){const k=idValue(a.customFieldKey,"customFieldKey");if(!Object.hasOwn(fields,k))continue;if(a.customFieldValue!==undefined&&JSON.stringify(fields[k])!==JSON.stringify(a.customFieldValue))continue;}selected.push({...r,customFields:fields});}
    const totals={recordedMinutes:0,unknownDurationEntries:0,unknownGamingEntries:0,byCategory:{} as Record<string,number>,byCategoryDirect:{} as Record<string,number>,byCategoryRollup:{} as Record<string,number>,byIntention:{} as Record<string,number>,byCategoryAndIntention:{} as Record<string,number>,byCustomField:{} as Record<string,number>};
    for(const r of selected){if(r.minutes===null){totals.unknownDurationEntries++;if(r.domain==="gaming")totals.unknownGamingEntries++;continue;}const n=Number(r.minutes);totals.recordedMinutes+=n;const categoryId=String(r.category_id??r.domain),cat=catMap.get(categoryId),label=String(cat?.name??categoryId);totals.byCategoryDirect[categoryId]=(totals.byCategoryDirect[categoryId]??0)+n;totals.byCategory[label]=(totals.byCategory[label]??0)+n;let cursor=cat;const seen=new Set<string>();while(cursor){const id=String(cursor.id);if(seen.has(id))break;seen.add(id);totals.byCategoryRollup[id]=(totals.byCategoryRollup[id]??0)+n;cursor=cursor.parent_id?catMap.get(String(cursor.parent_id)):undefined;}totals.byIntention[String(r.intention)]=(totals.byIntention[String(r.intention)]??0)+n;const k=`${label}/${r.intention}`;totals.byCategoryAndIntention[k]=(totals.byCategoryAndIntention[k]??0)+n;if(a.groupByCustomField){const g=idValue(a.groupByCustomField,"groupByCustomField"),val=(r.customFields as Args)[g],group=val===undefined?"(unset)":JSON.stringify(val);totals.byCustomField[group]=(totals.byCustomField[group]??0)+n;}}
    return {from,to,aggregation:{direct:"Each entry contributes to exactly its assigned category.",parentRollup:"Each entry contributes once to its assigned category and once to each ancestor. Parent rollups overlap child totals; do not sum both."},totals,entries:selected.map(r=>({id:r.id,date:r.local_date,minutes:r.minutes,category:r.domain,categoryId:r.category_id??r.domain,subject:r.subject,intention:r.intention,displacedActivity:r.displaced_activity,note:r.note,customFields:r.customFields})),plans:plans.map(r=>({id:r.id,date:r.local_date,category:r.domain,subject:r.subject,plannedMinutes:r.planned_minutes,status:r.status,notes:r.notes})),plannedVsActual:{plans:plans.length,completed:plans.filter(r=>r.status==="completed").length,displaced:plans.filter(r=>r.status==="displaced").length,skipped:plans.filter(r=>r.status==="skipped").length,actualEntries:selected.length,entriesWithDisplacedActivity:selected.filter(r=>Boolean(r.displaced_activity)).map(r=>({id:r.id,date:r.local_date,activity:r.subject,displacedActivity:r.displaced_activity,minutes:r.minutes}))}};
  }
  if (name === "get_preferences") { const r=await first<Row>("SELECT value FROM configuration WHERE user_id=? AND key='preferences'",[userId]); let prefs={}; if(r)try{prefs=JSON.parse(String(r.value));}catch{} return {timezone:"America/New_York",weekStartsOn:"monday",dayBoundary:"user-assigned",...prefs as object}; }
  if (name === "update_preferences") {
    const r=await first<Row>("SELECT value FROM configuration WHERE user_id=? AND key='preferences'",[userId]); let current:Args={timezone:"America/New_York",weekStartsOn:"monday",dayBoundary:"user-assigned"}; if(r)try{current={...current,...JSON.parse(String(r.value))};}catch{}
    const allowed=["timezone","weekStartsOn","dayBoundary","daysOff","daysOffThrough"]; for(const k of Object.keys(a))if(!allowed.includes(k))throw new Error(`Unsupported preference: ${k}.`);
    if(a.timezone!==undefined){const tz=text(a.timezone,"timezone",80,true);try{new Intl.DateTimeFormat("en-US",{timeZone:tz});}catch{throw new Error("timezone must be a valid IANA timezone.");}current.timezone=tz;}
    if(a.weekStartsOn!==undefined)current.weekStartsOn=enumValue(a.weekStartsOn,"weekStartsOn",["monday","sunday"] as const);
    if(a.dayBoundary!==undefined)current.dayBoundary=text(a.dayBoundary,"dayBoundary",80,true);
    if(a.daysOff!==undefined){if(!Array.isArray(a.daysOff)||a.daysOff.some(v=>typeof v!=="string"||!/[a-z]/.test(v)))throw new Error("daysOff must be an array of weekday names.");current.daysOff=a.daysOff;}
    if(a.daysOffThrough!==undefined)current.daysOffThrough=validDate(a.daysOffThrough,"daysOffThrough");
    await run("INSERT INTO configuration (user_id,key,value,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",[userId,"preferences",JSON.stringify(current),timestamp]); return current;
  }
  if (name === "export_tracker_backup") return readState(userId);
  if (name === "import_tracker_backup") return importBackup(a.data,userId);
  if (name === "check_data_integrity") return checkIntegrity(userId);
  throw new Error(`Unknown Activity Tracker tool: ${name}.`);
}

async function importBackup(value: unknown, userId: string) {
  if(!value||typeof value!=="object"||Array.isArray(value)||(value as Args).schemaVersion!==1)throw new Error("Backup must be an object with schemaVersion 1.");
  const data=value as Args, arrays=["entries","games","dailies","dailyCompletions","plannedSessions","deadlines","categories","fieldDefinitions","customFieldValues"];
  for(const key of arrays) if(data[key]!==undefined&&!Array.isArray(data[key]))throw new Error(`${key} must be an array.`);
  const entries=(data.entries??[]) as Args[],games=(data.games??[]) as Args[],dailies=(data.dailies??[]) as Args[],completions=(data.dailyCompletions??[]) as Args[],plans=(data.plannedSessions??[]) as Args[],deadlines=(data.deadlines??[]) as Args[],categories=(data.categories??[]) as Args[],definitions=(data.fieldDefinitions??[]) as Args[],customValues=(data.customFieldValues??[]) as Args[];
  const statements:D1PreparedStatement[]=[]; const ts=now();
  for(const c of categories){const id=idValue(c.id,"category id"),name=text(c.name,"category name",120,true),parent=c.parentId? idValue(c.parentId,"parentId"):null,legacy=enumValue(c.legacyDomain??"other","legacyDomain",entryDomains);statements.push(insertIgnore("categories",["user_id","id","name","description","parent_id","color","icon","sort_order","active","metadata_json","legacy_domain","created_at","updated_at"],[userId,id,name,text(c.description,"description",500),parent,c.color??null,c.icon??null,Number.isInteger(c.sortOrder)?c.sortOrder:0,c.active===false?0:1,JSON.stringify(c.metadata??{}),legacy,ts,ts]));}
  for(const d of definitions){const key=idValue(d.key,"field key"),type=enumValue(d.fieldType,"fieldType",fieldTypes),rt=enumValue(d.recordType,"recordType",recordTypes),choices=Array.isArray(d.choices)?d.choices:[];statements.push(insertIgnore("custom_field_definitions",["user_id","key","display_name","description","field_type","record_type","required","default_value_json","validation_json","choices_json","reference_record_type","sort_order","active","created_at","updated_at"],[userId,key,text(d.displayName,"displayName",120,true),text(d.description,"description",500),type,rt,d.required?1:0,d.defaultValue===null||d.defaultValue===undefined?null:JSON.stringify(d.defaultValue),JSON.stringify(d.validation??{}),JSON.stringify(choices),d.referenceRecordType??null,Number.isInteger(d.sortOrder)?d.sortOrder:0,d.active===false?0:1,ts,ts]));}
  for(const e of entries){const id=idValue(e.id),day=validDate(e.date),cat=enumValue(e.category,"category",entryDomains),catId=e.categoryId?idValue(e.categoryId,"categoryId"):cat,sub=text(e.subject,"subject",160,true),intent=enumValue(e.intention,"intention",intentions),mins=e.minutes===null?null:Number(e.minutes);if(mins!==null&&(!Number.isInteger(mins)||mins<1||mins>1440))throw new Error("Backup entry minutes must be null or 1–1440.");statements.push(insertIgnore("time_entries",["user_id","id","local_date","minutes","domain","category_id","subject","intention","planned_session_id","displaced_activity","note","created_at","updated_at"],[userId,id,day,mins,cat,catId,sub,intent,e.plannedSessionId??null,text(e.displacedActivity,"displacedActivity",160),text(e.note,"note",1200),e.createdAt??ts,e.updatedAt??ts]));}
  for(const g of games){const id=idValue(g.id),n=text(g.name,"game name",120,true),t=enumValue(g.tier,"tier",["main","secondary","optional","backlog","future"] as const);statements.push(insertIgnore("games",["user_id","id","name","tier","progress","next_action","sort_order","updated_at"],[userId,id,n,t,text(g.progress,"progress",500),text(g.next,"next",300),Number.isInteger(g.sortOrder)?g.sortOrder:0,ts]));}
  for(const d of dailies){const id=idValue(d.id),n=text(d.name,"daily name",120,true),imp=enumValue(d.importance,"importance",["hard","soft"] as const);statements.push(insertIgnore("daily_definitions",["user_id","id","name","importance","active","sort_order","updated_at"],[userId,id,n,imp,d.active===false?0:1,Number.isInteger(d.sortOrder)?d.sortOrder:0,ts]));}
  for(const c of completions){const day=validDate(c.date),id=idValue(c.dailyId,"dailyId");statements.push(insertIgnore("daily_completions",["user_id","local_date","daily_id","completed","updated_at"],[userId,day,id,c.completed===false?0:1,ts]));}
  for(const p of plans){const id=idValue(p.id),day=validDate(p.date),cat=enumValue(p.category,"category",entryDomains),sub=text(p.subject,"planned subject",160,true),status=enumValue(p.status??"planned","status",["planned","completed","displaced","skipped"] as const),mins=p.plannedMinutes==null?null:Number(p.plannedMinutes);if(mins!==null&&(!Number.isInteger(mins)||mins<1||mins>1440))throw new Error("plannedMinutes must be null or 1–1440.");statements.push(insertIgnore("planned_sessions",["user_id","id","local_date","domain","subject","planned_minutes","status","notes","created_at","updated_at"],[userId,id,day,cat,sub,mins,status,text(p.notes,"notes",1200),p.createdAt??ts,ts]));}
  for(const d of deadlines){const id=idValue(d.id),game=text(d.game,"deadline game",120,true),title=text(d.title,"title",180,true),day=validDate(d.date),quality=enumValue(d.dateQuality,"dateQuality",["confirmed","estimated"] as const),priority=enumValue(d.priority,"priority",["hard","soft"] as const);statements.push(insertIgnore("deadlines",["user_id","id","game","title","due_date","date_quality","priority","done","notes","source_url","checked_on","created_at","updated_at"],[userId,id,game,title,day,quality,priority,d.done?1:0,text(d.notes,"notes",1200),text(d.sourceUrl,"sourceUrl",500),d.checkedOn?validDate(d.checkedOn,"checkedOn"):"",d.createdAt??ts,ts]));}
  const baseResults=statements.length?await db().batch(statements):[];const baseInserted=baseResults.reduce((sum,r)=>sum+Number(r.meta?.changes??0),0);statements.length=0;
  for(const x of customValues){const rt=enumValue(x.recordType,"recordType",recordTypes),rid=idValue(x.recordId,"recordId"),key=idValue(x.key,"field key");const checked=await validateFieldValue(userId,key,rt,x.value,true);statements.push(insertIgnore("custom_field_values",["user_id","record_type","record_id","field_key","value_json","updated_at"],[userId,rt,rid,key,JSON.stringify(checked),ts]));}
  for(const e of entries)if(e.customFields&&typeof e.customFields==="object"&&!Array.isArray(e.customFields))for(const [key,value] of Object.entries(e.customFields as Args)){const checked=await validateFieldValue(userId,key,"session",value,true);statements.push(insertIgnore("custom_field_values",["user_id","record_type","record_id","field_key","value_json","updated_at"],[userId,"session",idValue(e.id),idValue(key,"field key"),JSON.stringify(checked),ts]));}
  if(statements.length>900)throw new Error("Backup exceeds 900 records; split it before importing.");
  const results=statements.length?await db().batch(statements):[]; const inserted=baseInserted+results.reduce((sum,r)=>sum+Number(r.meta?.changes??0),0);
  const prefs=data.preferences&&typeof data.preferences==="object"?data.preferences:{}; const pref=await insertIgnore("configuration",["user_id","key","value","updated_at"],[userId,"preferences",JSON.stringify(prefs),ts]).run();
  return {validated:true,inserted,existingRecordsPreserved:true,preferencesInserted:Number(pref.meta?.changes??0)>0};
}

async function checkIntegrity(userId:string) {
  const state=await readState(userId), issues:string[]=[];
  const categoryIds=new Set(state.categories.map(c=>String(c.id)));const ids=new Set<string>(); for(const e of state.entries){if(ids.has(`entry:${e.id}`))issues.push(`Duplicate session ID ${e.id}`);ids.add(`entry:${e.id}`);if(e.minutes!==null&&(!Number.isInteger(e.minutes)||Number(e.minutes)<1||Number(e.minutes)>1440))issues.push(`Invalid duration on ${e.id}`);if(!categoryIds.has(String(e.categoryId)))issues.push(`Session ${e.id} references missing category ${e.categoryId}`);if(!intentions.includes(e.intention as typeof intentions[number]))issues.push(`Invalid intention on ${e.id}`);if(e.plannedSessionId&&!state.plannedSessions.some(p=>p.id===e.plannedSessionId))issues.push(`Session ${e.id} links to missing plan ${e.plannedSessionId}`);}
  const dailyIds=new Set(state.dailies.map(d=>d.id));for(const c of state.dailyCompletions)if(!dailyIds.has(c.dailyId))issues.push(`Completion on ${c.date} references missing daily ${c.dailyId}`);
  for(const g of state.games)if(!["main","secondary","optional","backlog","future"].includes(String(g.tier)))issues.push(`Invalid tier on game ${g.id}`);
  for(const d of state.deadlines){if(!["confirmed","estimated"].includes(String(d.dateQuality)))issues.push(`Invalid date confidence on deadline ${d.id}`);if(!["hard","soft"].includes(String(d.priority)))issues.push(`Invalid deadline priority on ${d.id}`);}
  const required=state.fieldDefinitions.filter(f=>f.active&&f.required);for(const f of required){const records=({session:state.entries,game:state.games,deadline:state.deadlines,planned_session:state.plannedSessions} as Record<string,Row[]>)[String(f.recordType)]??[];for(const record of records)if(!Object.hasOwn(record.customFields??{},String(f.key)))issues.push(`Required field ${f.key} is missing on ${f.recordType} ${record.id}`);}
  return {ok:issues.length===0,issues,counts:{sessions:state.entries.length,games:state.games.length,dailies:state.dailies.length,completions:state.dailyCompletions.length,plannedSessions:state.plannedSessions.length,deadlines:state.deadlines.length,categories:state.categories.length,fieldDefinitions:state.fieldDefinitions.length,customFieldValues:state.customFieldValues.length}};
}

function jsonRpcError(id: unknown, code: number, message: string) { return Response.json({ jsonrpc:"2.0",id,error:{code,message} },{headers:{"cache-control":"private, no-store"}}); }
export async function POST(request: Request) {
  let body: Args; try { body=await request.json() as Args; } catch { return jsonRpcError(null,-32700,"Request body must be valid JSON."); }
  const id=body.id??null, method=body.method;
  if(body.jsonrpc!=="2.0"||typeof method!=="string")return jsonRpcError(id,-32600,"Invalid JSON-RPC request.");
  if(method==="server/discover")return Response.json({jsonrpc:"2.0",id,result:{supportedVersions:["2026-07-28"],capabilities:{tools:{}}}},{headers:{"cache-control":"private, no-store"}});
  if(method==="tools/list")return Response.json({jsonrpc:"2.0",id,result:{tools}},{headers:{"cache-control":"private, no-store"}});
  if(method!=="tools/call")return jsonRpcError(id,-32601,"Unknown MCP method.");
  const userId=request.headers.get("oai-authenticated-user-id"),email=request.headers.get("oai-authenticated-user-email");
  if(!userId||!email)return jsonRpcError(id,-32001,"Sign in with ChatGPT and connect the private Activity Tracker app to access tracker data.");
  const params=(body.params&&typeof body.params==="object"?body.params:{}) as Args;
  const name=typeof params.name==="string"?params.name:"";
  if(!tools.some(t=>t.name===name))return jsonRpcError(id,-32602,`Unknown tool '${name}'. Use tools/list to see available Activity Tracker tools.`);
  try {
    await ensureDynamicSchema(userId);
    const result=await callTool(name,(params.arguments&&typeof params.arguments==="object"?params.arguments:{}) as Args,userId);
    return Response.json({jsonrpc:"2.0",id,result:{content:[{type:"text",text:JSON.stringify(result)}],structuredContent:result}},{headers:{"cache-control":"private, no-store"}});
  } catch(error) {
    const message=error instanceof Error?error.message:"Tracker request failed.";
    return Response.json({jsonrpc:"2.0",id,result:{isError:true,content:[{type:"text",text:message}]}},{headers:{"cache-control":"private, no-store"}});
  }
}

export async function GET() {
  return new Response("Activity Tracker MCP endpoint. Use authenticated JSON-RPC POST requests.",{status:405,headers:{allow:"POST","cache-control":"private, no-store"}});
}
