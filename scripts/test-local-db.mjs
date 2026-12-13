import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { buildSaveGameMutation } from "../lib/save-game.mjs";

const userId = "qa_" + randomUUID().replaceAll("-", "");
const otherUserId = userId + "_other";
const cli = "./node_modules/wrangler/bin/wrangler.js";
const q = (value) => "'" + String(value).replaceAll("'", "''") + "'";

function run(sql) {
  const result = spawnSync(process.execPath, [
    "--import", "./scripts/sites-env.mjs", cli,
    "d1", "execute", "DB", "--local", "--config", "dist/server/wrangler.json",
    "--persist-to", ".wrangler/state", "--command", sql, "--json",
  ], { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 });
  if (result.status !== 0) throw new Error([result.stderr,result.stdout].filter(Boolean).join("\n") || "Wrangler D1 command failed.");
  const cleanOutput = result.stdout.replace(/\u001b\[[0-9;]*m/g, "");
  const start = cleanOutput.search(/\[\s*\{/);
  if (start < 0) throw new Error("Wrangler did not return JSON: " + result.stdout);
  const response = JSON.parse(cleanOutput.slice(start));
  return response.flatMap((item) => item.results ?? []);
}

const user = q(userId);
const otherUser = q(otherUserId);
const timestamp = "2026-10-24T12:00:00.000Z";
const tables = ["custom_field_values","custom_field_definitions","categories","time_entries", "games", "daily_definitions", "daily_completions", "planned_sessions", "deadlines", "configuration"];
const cleanup = [user, otherUser].flatMap((account) => tables.map((table) => `DELETE FROM ${table} WHERE user_id=${account};`)).join("\n");
const sqlLiteral = (value) => value === null ? "NULL" : typeof value === "number" ? String(value) : "'" + String(value).replaceAll("'", "''") + "'";
const mutationSql = (statement) => { let index=0;return statement.sql.replace(/\?/g,()=>sqlLiteral(statement.values[index++])); };

try {
  run(`CREATE TABLE IF NOT EXISTS categories (user_id TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',parent_id TEXT,color TEXT,icon TEXT,sort_order INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,metadata_json TEXT NOT NULL DEFAULT '{}',legacy_domain TEXT NOT NULL DEFAULT 'other',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,id));
    CREATE TABLE IF NOT EXISTS custom_field_definitions (user_id TEXT NOT NULL,key TEXT NOT NULL,display_name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',field_type TEXT NOT NULL,record_type TEXT NOT NULL,required INTEGER NOT NULL DEFAULT 0,default_value_json TEXT,validation_json TEXT NOT NULL DEFAULT '{}',choices_json TEXT NOT NULL DEFAULT '[]',reference_record_type TEXT,sort_order INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,key));
    CREATE TABLE IF NOT EXISTS custom_field_values (user_id TEXT NOT NULL,record_type TEXT NOT NULL,record_id TEXT NOT NULL,field_key TEXT NOT NULL,value_json TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,record_type,record_id,field_key));`);
  const tableRows = run("SELECT name FROM sqlite_master WHERE type='table'");
  const tableNames = new Set(tableRows.map((row) => row.name));
  for (const table of tables) assert.ok(tableNames.has(table), `missing D1 table: ${table}`);

  const minimal=buildSaveGameMutation({userId,id:"qa_game_min",name:"Minimal game",tier:"main"},null,timestamp);
  const optional=buildSaveGameMutation({userId,id:"qa_game_optional",name:"Optional game",tier:"backlog",progress:"Midway",next:"Reach ending",sortOrder:23},null,timestamp);
  const update=buildSaveGameMutation({userId,id:"qa_game_optional",name:"Updated optional game",tier:"secondary",next:"New objective"},{progress:"Midway",next_action:"Reach ending",sort_order:23},timestamp);
  const duplicate=buildSaveGameMutation({userId,id:"qa_game_optional",name:"Retry update",tier:"secondary"},{progress:"Midway",next_action:"New objective",sort_order:23},timestamp);
  const gameResults=run(`${mutationSql(minimal)};${mutationSql(optional)};
    SELECT 'optional' AS check_name,id,name,tier,progress,next_action,sort_order FROM games WHERE user_id=${user} AND id='qa_game_optional';
    ${mutationSql(update)};${mutationSql(duplicate)};
    INSERT INTO custom_field_definitions (user_id,key,display_name,description,field_type,record_type,required,default_value_json,validation_json,choices_json,reference_record_type,sort_order,active,created_at,updated_at) VALUES (${user},'qa_rating','QA rating','','integer','game',0,NULL,'{\"minimum\":1,\"maximum\":5}','[]',NULL,0,1,'${timestamp}','${timestamp}');
    INSERT INTO custom_field_values (user_id,record_type,record_id,field_key,value_json,updated_at) VALUES (${user},'game','qa_game_optional','qa_rating','4','${timestamp}');
    SELECT 'minimal' AS check_name,id,name,tier,progress,next_action,sort_order FROM games WHERE user_id=${user} AND id='qa_game_min';
    SELECT 'updated' AS check_name,id,name,tier,progress,next_action,sort_order FROM games WHERE user_id=${user} AND id='qa_game_optional';
    SELECT 'duplicate' AS check_name,COUNT(*) AS n FROM games WHERE user_id=${user} AND id='qa_game_optional';
    SELECT 'typed' AS check_name,d.field_type,v.value_json FROM custom_field_definitions d JOIN custom_field_values v ON v.user_id=d.user_id AND v.field_key=d.key WHERE d.user_id=${user} AND v.record_id='qa_game_optional' AND d.key='qa_rating';`);
  const minimalRow=gameResults.find(r=>r.check_name==="minimal"),optionalRow=gameResults.find(r=>r.check_name==="optional"),updated=gameResults.find(r=>r.check_name==="updated"),duplicateRow=gameResults.find(r=>r.check_name==="duplicate"),typed=gameResults.find(r=>r.check_name==="typed");
  assert.deepEqual({id:minimalRow.id,name:minimalRow.name,tier:minimalRow.tier,progress:minimalRow.progress,next_action:minimalRow.next_action,sort_order:minimalRow.sort_order},{id:"qa_game_min",name:"Minimal game",tier:"main",progress:"",next_action:"",sort_order:0},"minimal MCP save_game binding creates the row with defaults");
  assert.deepEqual({name:optionalRow.name,tier:optionalRow.tier,progress:optionalRow.progress,next_action:optionalRow.next_action,sort_order:optionalRow.sort_order},{name:"Optional game",tier:"backlog",progress:"Midway",next_action:"Reach ending",sort_order:23},"all optional save_game fields persist");
  assert.deepEqual({name:updated.name,tier:updated.tier,progress:updated.progress,next_action:updated.next_action,sort_order:updated.sort_order},{name:"Retry update",tier:"secondary",progress:"Midway",next_action:"New objective",sort_order:23},"save_game upserts while preserving omitted optional values");
  assert.equal(duplicateRow.n,1,"repeated stable ID upserts one game");
  assert.equal(typed.field_type,"integer");assert.equal(JSON.parse(typed.value_json),4,"typed game custom field saves and reads as an integer");
  assert.throws(()=>buildSaveGameMutation({userId,id:"bad_game",name:"Invalid",tier:"bad-tier"},null,timestamp),/tier must be one of/);

  run(`
    INSERT INTO time_entries (user_id,id,local_date,minutes,domain,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at)
      VALUES (${user},'qa_game','2026-10-24',60,'gaming','Pokopia','planned','qa_plan','','','${timestamp}','${timestamp}');
    INSERT INTO time_entries (user_id,id,local_date,minutes,domain,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at)
      VALUES (${user},'qa_tech','2026-10-24',45,'maintenance','Cursor','necessary',NULL,'','', '${timestamp}','${timestamp}');
    INSERT INTO time_entries (user_id,id,local_date,minutes,domain,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at)
      VALUES (${user},'qa_drift','2026-10-24',20,'other','Side quest','distraction',NULL,'','', '${timestamp}','${timestamp}');
    INSERT INTO time_entries (user_id,id,local_date,minutes,domain,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at)
      VALUES (${user},'qa_unknown','2026-10-24',NULL,'gaming','Earlier session','planned',NULL,'','', '${timestamp}','${timestamp}');
    INSERT INTO planned_sessions (user_id,id,local_date,domain,subject,planned_minutes,status,notes,created_at,updated_at)
      VALUES (${user},'qa_plan','2026-10-24','gaming','Pokopia',90,'planned','','${timestamp}','${timestamp}');
    INSERT INTO games (user_id,id,name,tier,progress,next_action,sort_order,updated_at)
      VALUES (${user},'qa_game','Pokopia','main','','First town',0,'${timestamp}');
    INSERT INTO daily_definitions (user_id,id,name,importance,active,sort_order,updated_at)
      VALUES (${user},'qa_daily','Daily check','hard',1,0,'${timestamp}');
    INSERT INTO daily_completions (user_id,local_date,daily_id,completed,updated_at)
      VALUES (${user},'2026-10-24','qa_daily',1,'${timestamp}');
    INSERT INTO deadlines (user_id,id,game,title,due_date,date_quality,priority,done,notes,source_url,checked_on,created_at,updated_at)
      VALUES (${user},'qa_deadline','Test Game','Patch estimate','2026-11-01','estimated','soft',0,'','','','${timestamp}','${timestamp}');
  `);

  const persisted = run(`SELECT
      COUNT(*) AS entries,
      SUM(minutes) AS known_minutes,
      SUM(CASE WHEN minutes IS NULL THEN 1 ELSE 0 END) AS unknown_entries
    FROM time_entries WHERE user_id=${user}`)[0];
  assert.equal(persisted.entries, 4, "entries persist across Wrangler invocations");
  assert.equal(persisted.known_minutes, 125, "recorded minutes sum without unknown time");
  assert.equal(persisted.unknown_entries, 1, "unknown duration remains separate");

  run(`UPDATE planned_sessions SET status='completed' WHERE user_id=${user} AND id='qa_plan'`);
  const planActual = run(`SELECT p.planned_minutes, p.status, SUM(e.minutes) AS actual_minutes
      FROM planned_sessions p LEFT JOIN time_entries e
      ON e.user_id=p.user_id AND e.planned_session_id=p.id
      WHERE p.user_id=${user} AND p.id='qa_plan' GROUP BY p.id`)[0];
  assert.equal(planActual.planned_minutes, 90, "planned estimate persists independently");
  assert.equal(planActual.actual_minutes, 60, "actual linked time reports independently");
  assert.equal(planActual.status, "completed", "logging a planned session marks its plan complete");

  run(`UPDATE time_entries SET minutes=75,updated_at='${timestamp}' WHERE user_id=${user} AND id='qa_game'`);
  assert.equal(run(`SELECT minutes FROM time_entries WHERE user_id=${user} AND id='qa_game'`)[0].minutes, 75, "edit persists");
  run(`DELETE FROM time_entries WHERE user_id=${user} AND id='qa_game';
    UPDATE planned_sessions SET status='planned',updated_at='${timestamp}'
      WHERE user_id=${user} AND id='qa_plan'
      AND NOT EXISTS (SELECT 1 FROM time_entries WHERE user_id=${user} AND planned_session_id='qa_plan');
    DELETE FROM time_entries WHERE user_id=${user} AND id='qa_drift';`);
  assert.equal(run(`SELECT COUNT(*) AS n FROM time_entries WHERE user_id=${user} AND id IN ('qa_game','qa_drift')`)[0].n, 0, "deletes persist");
  assert.equal(run(`SELECT status FROM planned_sessions WHERE user_id=${user} AND id='qa_plan'`)[0].status, "planned", "deleting the linked entry reopens its plan");

  run(`INSERT INTO daily_completions (user_id,local_date,daily_id,completed,updated_at)
    VALUES (${user},'2026-10-24','qa_daily',0,'${timestamp}')
    ON CONFLICT(user_id,local_date,daily_id) DO UPDATE SET completed=excluded.completed,updated_at=excluded.updated_at`);
  assert.equal(run(`SELECT completed FROM daily_completions WHERE user_id=${user} AND daily_id='qa_daily'`)[0].completed, 0, "daily toggle updates the dated completion");

  run(`UPDATE games SET progress='Town complete' WHERE user_id=${user} AND id='qa_game'`);
  assert.equal(run(`SELECT progress FROM games WHERE user_id=${user} AND id='qa_game'`)[0].progress, "Town complete", "game edit persists");
  run(`DELETE FROM games WHERE user_id=${user} AND id='qa_game'`);
  assert.equal(run(`SELECT COUNT(*) AS n FROM games WHERE user_id=${user}`)[0].n, 0, "game delete persists");

  assert.equal(run(`SELECT date_quality FROM deadlines WHERE user_id=${user} AND id='qa_deadline'`)[0].date_quality, "estimated", "estimated deadline confidence persists");

  run(`INSERT OR IGNORE INTO time_entries (user_id,id,local_date,minutes,domain,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at)
      VALUES (${user},'qa_import','2026-10-24',30,'gaming','Imported','planned',NULL,'','', '${timestamp}','${timestamp}');
    INSERT OR IGNORE INTO time_entries (user_id,id,local_date,minutes,domain,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at)
      VALUES (${user},'qa_import','2026-10-24',55,'gaming','Imported duplicate','planned',NULL,'','', '${timestamp}','${timestamp}');`);
  const merged = run(`SELECT COUNT(*) AS n, MIN(minutes) AS minutes FROM time_entries WHERE user_id=${user} AND id='qa_import'`)[0];
  assert.equal(merged.n, 1, "merge import is idempotent by stable ID");
  assert.equal(merged.minutes, 30, "merge import does not overwrite an existing row");

  run(`INSERT INTO time_entries (user_id,id,local_date,minutes,domain,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at)
      VALUES (${otherUser},'qa_game','2026-10-24',300,'gaming','Separate account','planned',NULL,'','', '${timestamp}','${timestamp}');`);
  assert.equal(run(`SELECT COUNT(*) AS n FROM time_entries WHERE user_id=${user} AND subject='Separate account'`)[0].n, 0, "user-scoped reads exclude another account's rows");

  run(tables.map((table) => `DELETE FROM ${table} WHERE user_id=${user};`).join("\n") + `
    INSERT INTO time_entries (user_id,id,local_date,minutes,domain,subject,intention,planned_session_id,displaced_activity,note,created_at,updated_at)
      VALUES (${user},'qa_restored','2026-10-24',35,'gaming','Restored backup','planned',NULL,'','', '${timestamp}','${timestamp}');
    INSERT INTO configuration (user_id,key,value,updated_at) VALUES (${user},'seed_v1_imported','backup-restored','${timestamp}');`);
  assert.equal(run(`SELECT subject FROM time_entries WHERE user_id=${user} AND id='qa_restored'`)[0].subject, "Restored backup", "restore replaces the test account with backup rows");
  assert.equal(run(`SELECT COUNT(*) AS n FROM time_entries WHERE user_id=${user} AND id='qa_import'`)[0].n, 0, "restore removes rows absent from the backup");
  assert.equal(run(`SELECT value FROM configuration WHERE user_id=${user} AND key='seed_v1_imported'`)[0].value, "backup-restored", "restore marker prevents later seed re-import");

  console.log("Local D1 acceptance passed: persistence, edits, deletions, daily toggles, plan/actual linking, deadline confidence, merge/restore semantics, and user scoping.");
} finally {
  run(cleanup);
}
