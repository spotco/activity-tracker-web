import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const timeEntries = sqliteTable(
  "time_entries",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    localDate: text("local_date").notNull(),
    minutes: integer("minutes"),
    domain: text("domain").notNull(),
    categoryId: text("category_id"),
    subject: text("subject").notNull(),
    intention: text("intention").notNull(),
    plannedSessionId: text("planned_session_id"),
    displacedActivity: text("displaced_activity").notNull().default(""),
    note: text("note").notNull().default(""),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })],
);

export const games = sqliteTable(
  "games",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    tier: text("tier").notNull(),
    progress: text("progress").notNull().default(""),
    nextAction: text("next_action").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })],
);

export const dailyDefinitions = sqliteTable(
  "daily_definitions",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    importance: text("importance").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })],
);

export const dailyCompletions = sqliteTable(
  "daily_completions",
  {
    userId: text("user_id").notNull(),
    localDate: text("local_date").notNull(),
    dailyId: text("daily_id").notNull(),
    completed: integer("completed", { mode: "boolean" }).notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.localDate, table.dailyId],
    }),
  ],
);

export const plannedSessions = sqliteTable(
  "planned_sessions",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    localDate: text("local_date").notNull(),
    domain: text("domain").notNull(),
    categoryId: text("category_id"),
    subject: text("subject").notNull(),
    plannedMinutes: integer("planned_minutes"),
    status: text("status").notNull().default("planned"),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })],
);

export const deadlines = sqliteTable(
  "deadlines",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    game: text("game").notNull(),
    title: text("title").notNull(),
    dueDate: text("due_date").notNull(),
    dateQuality: text("date_quality").notNull(),
    priority: text("priority").notNull(),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    notes: text("notes").notNull().default(""),
    sourceUrl: text("source_url").notNull().default(""),
    checkedOn: text("checked_on").notNull().default(""),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })],
);

export const configuration = sqliteTable(
  "configuration",
  {
    userId: text("user_id").notNull(),
    key: text("key").notNull(),
    value: text("value").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.key] })],
);

export const categories = sqliteTable(
  "categories",
  {
    userId: text("user_id").notNull(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    parentId: text("parent_id"),
    color: text("color"),
    icon: text("icon"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    metadataJson: text("metadata_json").notNull().default("{}"),
    legacyDomain: text("legacy_domain").notNull().default("other"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("categories_user_parent_order_idx").on(table.userId, table.parentId, table.sortOrder),
  ],
);

export const customFieldDefinitions = sqliteTable(
  "custom_field_definitions",
  {
    userId: text("user_id").notNull(),
    key: text("key").notNull(),
    displayName: text("display_name").notNull(),
    description: text("description").notNull().default(""),
    fieldType: text("field_type").notNull(),
    recordType: text("record_type").notNull(),
    required: integer("required", { mode: "boolean" }).notNull().default(false),
    defaultValueJson: text("default_value_json"),
    validationJson: text("validation_json").notNull().default("{}"),
    choicesJson: text("choices_json").notNull().default("[]"),
    referenceRecordType: text("reference_record_type"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.key] }),
    index("custom_fields_user_record_active_order_idx").on(table.userId, table.recordType, table.active, table.sortOrder),
  ],
);

export const customFieldValues = sqliteTable(
  "custom_field_values",
  {
    userId: text("user_id").notNull(),
    recordType: text("record_type").notNull(),
    recordId: text("record_id").notNull(),
    fieldKey: text("field_key").notNull(),
    valueJson: text("value_json").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.recordType, table.recordId, table.fieldKey] }),
    index("custom_field_values_user_record_idx").on(table.userId, table.recordType, table.recordId),
    index("custom_field_values_user_key_idx").on(table.userId, table.fieldKey),
  ],
);
