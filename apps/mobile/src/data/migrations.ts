/**
 * Schema migrations, versioned in code and tracked in `PRAGMA user_version`. Each migration runs in its own transaction, so a
 * crash in the middle leaves the previous version intact. Never edit a released migration; add the next one.
 *
 * Three kinds of tables:
 * - **Reference data** (`central_file`, `ref_*`, `doc_course|container|document|item|page_keys|sync_state|group`):
 *   replaceable, re-fetched from the central data, the ILIAS and Alma feeds and ILIAS listings. Keyed by the packages' stable ids.
 * - **User state** (`user_row` since V2, `document_state`, `learning_event`): the student's own rows, overlaid on reference rows
 *   by id. Every write stamps `updated_at` from a hybrid logical clock (and `updated_by` with the device) and deletions are
 *   tombstones (`deleted`), so sync merges them between the student's devices by their stamps (docs/sync.md). An acknowledged
 *   document version is stamped in `seen_t`/`seen_by`; `learning_event` is append-only, syncs as the learning log and names in
 *   `source` the device whose file brought an event.
 * - **Device** (`device_value`, `card_state`, `review_log`, `doc_change`): this device only; `card_state` and `review_log` are
 *   caches of the learning log, `doc_change` holds what the student hasn't seen on ILIAS besides files.
 */
import type { Db } from "./db";

const V1 = `
CREATE TABLE device_value (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE central_file (name TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at INTEGER NOT NULL, data TEXT);
CREATE TABLE ref_event (id TEXT PRIMARY KEY, source TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX ref_event_source ON ref_event (source);
CREATE TABLE ref_series (id TEXT PRIMARY KEY, layer TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX ref_series_layer ON ref_series (layer);
CREATE TABLE ref_session (
  layer TEXT NOT NULL, series_id TEXT NOT NULL, date TEXT NOT NULL, start_minute INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (layer, series_id, date, start_minute)
);
CREATE TABLE ref_group (id TEXT PRIMARY KEY, data TEXT NOT NULL);

CREATE TABLE profile (
  id INTEGER PRIMARY KEY CHECK (id = 1), study_start TEXT, track TEXT NOT NULL, leave_semesters TEXT NOT NULL,
  target_grade REAL, onboarded INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE module_state (code TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE key_skill_course (id TEXT PRIMARY KEY, ects REAL NOT NULL, passed INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE event_state (
  event_id TEXT PRIMARY KEY, done INTEGER NOT NULL, hidden INTEGER NOT NULL, note TEXT, updated_at INTEGER NOT NULL
);
CREATE TABLE own_event (id TEXT PRIMARY KEY, data TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL);
CREATE TABLE hidden_series (series_id TEXT PRIMARY KEY, hidden INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE todo (
  id TEXT PRIMARY KEY, text TEXT NOT NULL, module_code TEXT, due TEXT, done INTEGER NOT NULL, position INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
);
CREATE TABLE tick (
  key TEXT PRIMARY KEY, module_code TEXT NOT NULL, number TEXT NOT NULL, title TEXT NOT NULL, parent_number TEXT,
  parent_title TEXT, done INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE user_setting (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE deck (
  id TEXT PRIMARY KEY, module_code TEXT, title TEXT NOT NULL, paused INTEGER NOT NULL, position INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
);
CREATE TABLE note (
  id TEXT PRIMARY KEY, deck_id TEXT NOT NULL, kind TEXT NOT NULL, front TEXT NOT NULL, back TEXT NOT NULL, chapter TEXT,
  position INTEGER NOT NULL, source_key TEXT, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
);
CREATE INDEX note_deck ON note (deck_id);
CREATE TABLE learning_event (
  id TEXT PRIMARY KEY, device TEXT NOT NULL, seq INTEGER NOT NULL, t INTEGER NOT NULL, kind TEXT NOT NULL, card_id TEXT,
  rating INTEGER, duration_ms INTEGER, target TEXT, options TEXT, reschedule INTEGER
);
CREATE INDEX learning_event_card ON learning_event (card_id);
CREATE INDEX learning_event_kind ON learning_event (kind);
CREATE INDEX learning_event_order ON learning_event (t, device, seq);
CREATE TABLE card_state (
  card_id TEXT PRIMARY KEY, phase TEXT NOT NULL, step INTEGER NOT NULL, difficulty REAL NOT NULL, stability REAL NOT NULL,
  due_at INTEGER NOT NULL, due_day INTEGER NOT NULL, interval_days INTEGER NOT NULL, last_review_at INTEGER NOT NULL,
  reps INTEGER NOT NULL, lapses INTEGER NOT NULL, suspended INTEGER NOT NULL, leech INTEGER NOT NULL, buried_day INTEGER,
  introduced_day INTEGER
);
CREATE TABLE review_log (
  event_id TEXT PRIMARY KEY, card_id TEXT NOT NULL, t INTEGER NOT NULL, day INTEGER NOT NULL, rating INTEGER NOT NULL,
  phase_before TEXT NOT NULL, interval_before INTEGER NOT NULL, interval_after INTEGER NOT NULL, duration_ms INTEGER NOT NULL
);
CREATE INDEX review_log_day ON review_log (day);
CREATE INDEX review_log_card ON review_log (card_id);
CREATE TABLE learning_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1), head TEXT, options TEXT NOT NULL, clock TEXT NOT NULL, extra_new TEXT NOT NULL,
  extra_day INTEGER NOT NULL
);

CREATE TABLE doc_course (ref_id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE doc_container (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE doc_document (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE doc_page_keys (document_id TEXT NOT NULL, sha256 TEXT NOT NULL, pages TEXT NOT NULL, PRIMARY KEY (document_id, sha256));
CREATE TABLE doc_sync_state (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);
CREATE TABLE document_state (
  id TEXT PRIMARY KEY, seen_at INTEGER, seen_sha TEXT, new_version TEXT, updated_at INTEGER NOT NULL
);
`;

/**
 * The student's rows move from twelve typed tables into one `user_row` table (`userRows.ts`): the shape sync needs. Values keep
 * the in-memory field names; booleans become JSON booleans, missing optional fields JSON null. Rows written before this
 * migration name this device as their writer.
 */
const V2 = `
CREATE TABLE user_row (
  kind TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL, PRIMARY KEY (kind, key)
);
CREATE TEMP TABLE v2_device AS SELECT COALESCE((SELECT json_extract(value, '$') FROM device_value WHERE key = 'deviceId'), '') AS id;

INSERT INTO user_row (kind, key, value, updated_at, updated_by)
SELECT 'profile', 'profile', json_object('studyStart', study_start, 'track', track, 'leaveSemesters', json(leave_semesters),
  'targetGrade', target_grade, 'onboarded', json(CASE WHEN onboarded THEN 'true' ELSE 'false' END)), updated_at, (SELECT id FROM v2_device)
FROM profile;
INSERT INTO user_row (kind, key, value, updated_at, updated_by)
SELECT 'module', code, data, updated_at, (SELECT id FROM v2_device) FROM module_state;
INSERT INTO user_row (kind, key, value, updated_at, updated_by)
SELECT 'keySkillCourse', id, json_object('id', id, 'ects', ects, 'passed', json(CASE WHEN passed THEN 'true' ELSE 'false' END)),
  updated_at, (SELECT id FROM v2_device)
FROM key_skill_course;
INSERT INTO user_row (kind, key, value, updated_at, updated_by)
SELECT 'eventState', event_id, json_object('done', json(CASE WHEN done THEN 'true' ELSE 'false' END),
  'hidden', json(CASE WHEN hidden THEN 'true' ELSE 'false' END), 'note', note), updated_at, (SELECT id FROM v2_device)
FROM event_state;
INSERT INTO user_row (kind, key, value, deleted, updated_at, updated_by)
SELECT 'ownEvent', id, data, deleted, updated_at, (SELECT id FROM v2_device) FROM own_event;
INSERT INTO user_row (kind, key, value, updated_at, updated_by)
SELECT 'hiddenSeries', series_id, CASE WHEN hidden THEN 'true' ELSE 'false' END, updated_at, (SELECT id FROM v2_device) FROM hidden_series;
INSERT INTO user_row (kind, key, value, deleted, updated_at, updated_by)
SELECT 'todo', id, json_object('id', id, 'text', text, 'moduleCode', module_code, 'due', due,
  'done', json(CASE WHEN done THEN 'true' ELSE 'false' END), 'position', position), deleted, updated_at, (SELECT id FROM v2_device)
FROM todo;
INSERT INTO user_row (kind, key, value, updated_at, updated_by)
SELECT 'tick', key, json_object('key', key, 'moduleCode', module_code, 'number', number, 'title', title,
  'parent', json(CASE WHEN parent_number IS NOT NULL AND parent_title IS NOT NULL
    THEN json_object('number', parent_number, 'title', parent_title) ELSE 'null' END),
  'done', json(CASE WHEN done THEN 'true' ELSE 'false' END)), updated_at, (SELECT id FROM v2_device)
FROM tick;
INSERT INTO user_row (kind, key, value, updated_at, updated_by)
SELECT 'setting', key, value, updated_at, (SELECT id FROM v2_device) FROM user_setting;
INSERT INTO user_row (kind, key, value, deleted, updated_at, updated_by)
SELECT 'deck', id, json_object('id', id, 'moduleCode', module_code, 'title', title,
  'paused', json(CASE WHEN paused THEN 'true' ELSE 'false' END), 'position', position), deleted, updated_at, (SELECT id FROM v2_device)
FROM deck;
INSERT INTO user_row (kind, key, value, deleted, updated_at, updated_by)
SELECT 'note', id, json_object('id', id, 'deckId', deck_id, 'kind', kind, 'front', front, 'back', back, 'chapter', chapter,
  'position', position, 'sourceKey', source_key), deleted, updated_at, (SELECT id FROM v2_device)
FROM note;

DROP TABLE v2_device;
DROP TABLE profile;
DROP TABLE module_state;
DROP TABLE key_skill_course;
DROP TABLE event_state;
DROP TABLE own_event;
DROP TABLE hidden_series;
DROP TABLE todo;
DROP TABLE tick;
DROP TABLE user_setting;
DROP TABLE deck;
DROP TABLE note;
`;

/** What the ILIAS crawl learns besides files: the course of each exercise, and the groups on the memberships page. */
const V3 = `
CREATE TABLE doc_exercise (ref_id TEXT PRIMARY KEY, course_id TEXT NOT NULL);
CREATE TABLE doc_group (ref_id TEXT PRIMARY KEY, data TEXT NOT NULL);
`;

/**
 * Learning options are fixed, so the log loses its options columns. `learning_meta` goes: the device clock comes from the log,
 * today's extra new cards are a setting row. Older bundles read `learning_meta`.
 */
const V4 = `
DROP TABLE learning_meta;
ALTER TABLE learning_event DROP COLUMN options;
ALTER TABLE learning_event DROP COLUMN reschedule;
`;

/** `gruppen.json` is no longer read: the timetable's parallel groups carry everything (`withMyGroups`). Older bundles read it. */
const V5 = `
DROP TABLE ref_group;
`;

/**
 * Item rows: every object an ILIAS listing shows besides folders and files (forums, tests, links, groups one can't enter). They
 * replace `doc_exercise`, which stays for older bundles until a migration that breaks them anyway drops it.
 */
const V6 = `
CREATE TABLE doc_item (id TEXT PRIMARY KEY, data TEXT NOT NULL);
`;

/**
 * What the student hasn't seen on ILIAS besides files: edited page texts and descriptions with the text they last saw, and new
 * objects (`ChangeRow`). This device's for now, like the listings it comes from; marking seen deletes the row.
 */
const V7 = `
CREATE TABLE doc_change (id TEXT PRIMARY KEY, data TEXT NOT NULL);
`;

/**
 * Who wrote each row's value (`RowOrigin`: the student, their AI assistant, or the app's own housekeeping) and the time it counts
 * from (`effective_at`): an assistant's Lernplan change leaves a row whose value counts from after the change was sent, whatever
 * order changes apply in, and a row's stamp alone can't tell that. A null `effective_at` is the row's `updated_at`: rows from
 * before, and writes of an older bundle after an update rolled back, which name neither column and are the student's.
 */
const V8 = `
ALTER TABLE user_row ADD COLUMN origin TEXT NOT NULL DEFAULT 'student';
ALTER TABLE user_row ADD COLUMN effective_at INTEGER;
`;

/**
 * Sync between the student's devices (docs/sync.md). A document's acknowledgment (`seen_at`, `seen_sha`) gets its own stamp,
 * apart from `updated_at`, which `new_version` (this device's own finding) moves too. Acknowledgments made before take a
 * provisional stamp (1, below every real one: their row's time may be a later download's) and this device, so they pass to a
 * device that has none and give way to every acknowledgment made since. A learning event remembers the device whose sync file
 * brought it (`source`); NULL: this device brought it into the log (rated here, imported here), so its own files carry it.
 * Older bundles ignore both.
 */
const V9 = `
ALTER TABLE document_state ADD COLUMN seen_t INTEGER NOT NULL DEFAULT 0;
ALTER TABLE document_state ADD COLUMN seen_by TEXT NOT NULL DEFAULT '';
UPDATE document_state SET seen_t = 1, seen_by = COALESCE((SELECT json_extract(value, '$') FROM device_value WHERE key = 'deviceId'), '')
WHERE seen_at IS NOT NULL;
ALTER TABLE learning_event ADD COLUMN source TEXT;
`;

/** The learning log by device (this device's clock, `loadLearning`) and by the device that brought it (the sync's carrying). */
const V10 = `
CREATE INDEX IF NOT EXISTS learning_event_device ON learning_event (device, seq);
CREATE INDEX IF NOT EXISTS learning_event_source ON learning_event (source, t);
`;

export interface Migration {
  sql: string;
  /**
   * Older app versions can no longer read the result (a table they use is gone or changed). Every other migration only adds
   * tables, columns with defaults or indexes, which older versions ignore.
   */
  breaksOlder?: true;
}

export const MIGRATIONS: readonly Migration[] = [
  { sql: V1 },
  { sql: V2, breaksOlder: true },
  { sql: V3 },
  { sql: V4, breaksOlder: true },
  { sql: V5, breaksOlder: true },
  { sql: V6 },
  { sql: V7 },
  { sql: V8 },
  { sql: V9 },
  { sql: V10 },
];

/** `device_value` key: the oldest schema version that can read this database (the last migration that broke older readers). */
export const SCHEMA_FLOOR_KEY = "schemaFloor";

/** The database was migrated past a change this app can't read; only a newer app opens it. */
export class NewerDatabaseError extends Error {
  constructor(
    readonly version: number,
    readonly floor: number,
    readonly known: number,
  ) {
    super(`Database version ${version} needs app schema ${floor}; this app knows ${known}`);
    this.name = "NewerDatabaseError";
  }
}

/**
 * Brings the database to this app's version. A newer database opens unchanged when every migration past this app's version
 * only added: an over-the-air update may run migrations and then be rolled back to an older bundle (expo-updates does that
 * after a crash at launch), and that bundle must still start.
 */
export async function migrate(db: Db, migrations: readonly Migration[] = MIGRATIONS): Promise<number> {
  const row = await db.get<{ user_version: number }>("PRAGMA user_version");
  const current = row?.user_version ?? 0;
  if (current > migrations.length) {
    const stored = await db.get<{ value: string }>("SELECT value FROM device_value WHERE key = ?", [SCHEMA_FLOOR_KEY]);
    const floor = stored ? Number(stored.value) : 1;
    if (!(floor <= migrations.length)) throw new NewerDatabaseError(current, floor, migrations.length);
    return current;
  }
  for (let version = current; version < migrations.length; version++) {
    const migration = migrations[version] as Migration;
    await db.transaction(async (tx) => {
      await tx.exec(migration.sql);
      if (migration.breaksOlder) {
        await tx.run("INSERT OR REPLACE INTO device_value (key, value) VALUES (?, ?)", [
          SCHEMA_FLOOR_KEY,
          String(version + 1),
        ]);
      }
      await tx.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
  return migrations.length;
}

/** Every table but `device_value`, read from the schema itself: what leaving demo mode empties (`services/reset.ts`). */
export async function dataTables(db: Db): Promise<string[]> {
  const rows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name <> 'device_value' ORDER BY name",
  );
  return rows.map((row) => row.name);
}
