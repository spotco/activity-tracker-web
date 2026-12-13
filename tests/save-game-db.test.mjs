import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { buildSaveGameMutation } from "../lib/save-game.mjs";

test("save_game upsert and typed game fields work against SQLite", () => {
  const db=new DatabaseSync(":memory:");
  try {
    db.exec(`CREATE TABLE games (user_id TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,tier TEXT NOT NULL,progress TEXT NOT NULL DEFAULT '',next_action TEXT NOT NULL DEFAULT '',sort_order INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,id));
      CREATE TABLE custom_field_definitions (user_id TEXT NOT NULL,key TEXT NOT NULL,display_name TEXT NOT NULL,field_type TEXT NOT NULL,record_type TEXT NOT NULL,validation_json TEXT NOT NULL,PRIMARY KEY(user_id,key));
      CREATE TABLE custom_field_values (user_id TEXT NOT NULL,record_type TEXT NOT NULL,record_id TEXT NOT NULL,field_key TEXT NOT NULL,value_json TEXT NOT NULL,PRIMARY KEY(user_id,record_type,record_id,field_key));`);

    const save=(args,old=null)=>{const statement=buildSaveGameMutation({userId:"qa-user",...args},old,"2026-10-26T16:00:00.000Z");db.prepare(statement.sql).run(...statement.values);};
    save({id:"minimal",name:"Minimal",tier:"main"});
    assert.equal(db.prepare("SELECT tier FROM games WHERE id='minimal'").get().tier,"main");

    save({id:"all-fields",name:"All fields",tier:"backlog",progress:"Halfway",next:"Finish",sortOrder:22});
    const old=db.prepare("SELECT * FROM games WHERE id='all-fields'").get();
    assert.deepEqual([old.tier,old.progress,old.next_action,old.sort_order],["backlog","Halfway","Finish",22]);

    save({id:"all-fields",name:"Updated",tier:"secondary",next:"Next objective"},old);
    const updated=db.prepare("SELECT * FROM games WHERE id='all-fields'").get();
    assert.deepEqual([updated.name,updated.tier,updated.progress,updated.next_action,updated.sort_order],["Updated","secondary","Halfway","Next objective",22]);
    save({id:"all-fields",name:"Retry",tier:"secondary"},updated);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM games WHERE id='all-fields'").get().n,1);

    db.prepare("INSERT INTO custom_field_definitions VALUES (?,?,?,?,?,?)").run("qa-user","rating","Rating","integer","game",JSON.stringify({minimum:1,maximum:5}));
    db.prepare("INSERT INTO custom_field_values VALUES (?,?,?,?,?)").run("qa-user","game","all-fields","rating",JSON.stringify(4));
    const field=db.prepare("SELECT d.field_type,v.value_json FROM custom_field_definitions d JOIN custom_field_values v ON v.user_id=d.user_id AND v.field_key=d.key WHERE v.record_id=?").get("all-fields");
    assert.deepEqual({type:field.field_type,value:JSON.parse(field.value_json)},{type:"integer",value:4});
  } finally { db.close(); }
});
