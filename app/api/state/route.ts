import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";

export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;

async function rows(sql: string, userId: string): Promise<Row[]> {
  const result = await env.DB!.prepare(sql).bind(userId).all<Row>();
  return result.results ?? [];
}
async function migrate(userId:string){
  const d=env.DB!;await d.batch([
    d.prepare("CREATE TABLE IF NOT EXISTS categories (user_id TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',parent_id TEXT,color TEXT,icon TEXT,sort_order INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,metadata_json TEXT NOT NULL DEFAULT '{}',legacy_domain TEXT NOT NULL DEFAULT 'other',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,id))"),
    d.prepare("CREATE TABLE IF NOT EXISTS custom_field_definitions (user_id TEXT NOT NULL,key TEXT NOT NULL,display_name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',field_type TEXT NOT NULL,record_type TEXT NOT NULL,required INTEGER NOT NULL DEFAULT 0,default_value_json TEXT,validation_json TEXT NOT NULL DEFAULT '{}',choices_json TEXT NOT NULL DEFAULT '[]',reference_record_type TEXT,sort_order INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,key))"),
    d.prepare("CREATE TABLE IF NOT EXISTS custom_field_values (user_id TEXT NOT NULL,record_type TEXT NOT NULL,record_id TEXT NOT NULL,field_key TEXT NOT NULL,value_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,record_type,record_id,field_key))"),
  ]);
  for(const [table,col] of [["time_entries","category_id"],["planned_sessions","category_id"]]){const info=await d.prepare(`PRAGMA table_info(${table})`).all<Row>();if(!(info.results??[]).some(r=>r.name===col))await d.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} TEXT`).run();}
  const ts=new Date().toISOString();for(const [id,name] of [["gaming","Gaming"],["development","Development"],["maintenance","Technical maintenance"],["life_admin","Life admin"],["other","Other"]])await d.prepare("INSERT OR IGNORE INTO categories (user_id,id,name,legacy_domain,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(userId,id,name,id,ts,ts).run();
  await d.batch([d.prepare("UPDATE time_entries SET category_id=domain WHERE user_id=? AND category_id IS NULL").bind(userId),d.prepare("UPDATE planned_sessions SET category_id=domain WHERE user_id=? AND category_id IS NULL").bind(userId)]);
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) {
    return Response.json({ error: "Sign in with ChatGPT to use this tracker." }, { status: 401 });
  }
  if (!env.DB) {
    return Response.json({ error: "The private database is not available yet." }, { status: 503 });
  }

  try {
    await migrate(user.userId);
    const [entryRows, gameRows, dailyRows, completionRows, planRows, deadlineRows, configRows] =
      await Promise.all([
        rows("SELECT * FROM time_entries WHERE user_id = ? ORDER BY local_date DESC, created_at DESC", user.userId),
        rows("SELECT * FROM games WHERE user_id = ? ORDER BY sort_order, name", user.userId),
        rows("SELECT * FROM daily_definitions WHERE user_id = ? ORDER BY sort_order, name", user.userId),
        rows("SELECT * FROM daily_completions WHERE user_id = ? ORDER BY local_date DESC", user.userId),
        rows("SELECT * FROM planned_sessions WHERE user_id = ? ORDER BY local_date DESC, created_at DESC", user.userId),
        rows("SELECT * FROM deadlines WHERE user_id = ? ORDER BY due_date, title", user.userId),
        rows("SELECT * FROM configuration WHERE user_id = ?", user.userId),
      ]);
    const [categoryRows,definitionRows,valueRows]=await Promise.all([rows("SELECT * FROM categories WHERE user_id=? ORDER BY parent_id,sort_order,name",user.userId),rows("SELECT * FROM custom_field_definitions WHERE user_id=? ORDER BY record_type,sort_order,display_name",user.userId),rows("SELECT record_type,record_id,field_key,value_json FROM custom_field_values WHERE user_id=?",user.userId)]);
    const customByRecord=new Map<string,Record<string,unknown>>();for(const x of valueRows){const k=String(x.record_type)+":"+String(x.record_id),obj=customByRecord.get(k)??{};try{obj[String(x.field_key)]=JSON.parse(String(x.value_json));}catch{obj[String(x.field_key)]=null;}customByRecord.set(k,obj);}

    const configuration = Object.fromEntries(
      configRows.map((row) => {
        const value = String(row.value ?? "");
        try {
          return [String(row.key), JSON.parse(value)];
        } catch {
          return [String(row.key), value];
        }
      }),
    );

    return Response.json({
      schemaVersion: 1,
      categories:categoryRows.map(r=>({id:r.id,name:r.name,description:r.description,parentId:r.parent_id,color:r.color,icon:r.icon,sortOrder:r.sort_order,active:Boolean(r.active),legacyDomain:r.legacy_domain})),
      fieldDefinitions:definitionRows.map(r=>({key:r.key,displayName:r.display_name,description:r.description,fieldType:r.field_type,recordType:r.record_type,required:Boolean(r.required),defaultValue:r.default_value_json===null?null:JSON.parse(String(r.default_value_json)),validation:JSON.parse(String(r.validation_json??"{}")),choices:JSON.parse(String(r.choices_json??"[]")),referenceRecordType:r.reference_record_type,sortOrder:r.sort_order,active:Boolean(r.active)})),
      customFieldValues:valueRows.map(r=>({recordType:r.record_type,recordId:r.record_id,key:r.field_key,value:JSON.parse(String(r.value_json))})),
      displayName: user.displayName,
      preferences: {
        timezone: "America/New_York",
        weekStartsOn: "monday",
        dayBoundary: "user-assigned",
        ...(configuration.preferences && typeof configuration.preferences === "object"
          ? configuration.preferences
          : {}),
      },
      games: gameRows.map((r) => ({
        id: r.id, name: r.name, tier: r.tier, progress: r.progress, next: r.next_action,
        sortOrder: r.sort_order, updatedAt: r.updated_at,
      })),
      dailies: dailyRows.map((r) => ({
        id: r.id, name: r.name, importance: r.importance, active: Boolean(r.active),
        sortOrder: r.sort_order, updatedAt: r.updated_at,
      })),
      dailyCompletions: completionRows.map((r) => ({
        date: r.local_date, dailyId: r.daily_id, completed: Boolean(r.completed), updatedAt: r.updated_at,
      })),
      plannedSessions: planRows.map((r) => ({
        id: r.id, date: r.local_date, domain: r.domain, subject: r.subject,
        plannedMinutes: r.planned_minutes, status: r.status, notes: r.notes,
        createdAt: r.created_at, updatedAt: r.updated_at,
      })),
      deadlines: deadlineRows.map((r) => ({
        id: r.id, game: r.game, title: r.title, date: r.due_date,
        dateQuality: r.date_quality, priority: r.priority, done: Boolean(r.done),
        notes: r.notes, sourceUrl: r.source_url, checkedOn: r.checked_on,
        createdAt: r.created_at, updatedAt: r.updated_at,
      })),
      entries: entryRows.map((r) => ({
        id: r.id, date: r.local_date, minutes: r.minutes,
        domain: r.domain, categoryId:r.category_id??r.domain, subject: r.subject, intention: r.intention,
        plannedSessionId: r.planned_session_id, displacedActivity: r.displaced_activity,
        customFields:customByRecord.get("session:"+String(r.id))??{},
        note: r.note, createdAt: r.created_at, updatedAt: r.updated_at,
      })),
      configuration,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected database error";
    return Response.json({ error: message }, { status: 500 });
  }
}
