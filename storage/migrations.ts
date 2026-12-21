/**
 * Every schema change to the tracking database, in order, run by `storage/database.ts`. Keep them additive — new tables and new nullable columns, never a rename or a drop — and never edit one that has already run; add a new one with a new name.
 */

export type Migration = {
  name: string;
  statements: string[];
};

export const MIGRATIONS: Migration[] = [
  {
    name: '2026-10-19_tracking',
    statements: [
      `CREATE TABLE sleeps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        note TEXT NOT NULL DEFAULT ''
      )`,
      'CREATE INDEX sleeps_started_at ON sleeps (started_at)',
      `CREATE TABLE bottles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        prepared_at TEXT NOT NULL,
        touched_lips_at TEXT,
        amount_milliliters INTEGER NOT NULL,
        drank_milliliters INTEGER,
        note TEXT NOT NULL DEFAULT ''
      )`,
      'CREATE INDEX bottles_prepared_at ON bottles (prepared_at)',
      `CREATE TABLE diapers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        changed_at TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT ''
      )`,
      'CREATE INDEX diapers_changed_at ON diapers (changed_at)',
      /**
       * One row, always: the check keeps a second from ever being inserted.
       */
      `CREATE TABLE settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        prediction_method TEXT NOT NULL DEFAULT 'fixed',
        birth_date TEXT,
        two_nap_wake_window_minutes TEXT NOT NULL,
        three_nap_wake_window_minutes TEXT NOT NULL
      )`,
      `INSERT INTO settings (id, two_nap_wake_window_minutes, three_nap_wake_window_minutes) VALUES (1, '[180,210,240]', '[135,150,165,180]')`,
    ],
  },
  /**
   * The prepared amount became optional, but `amount_milliliters` is `NOT NULL` and SQLite cannot relax that without rebuilding the table. So the amount moves to a nullable column, and `amount_milliliters` is still written — as 0 when no amount was given — so the build before this one keeps working after a rollback.
   */
  {
    name: '2026-10-19_optional_prepared_amount',
    statements: ['ALTER TABLE bottles ADD COLUMN prepared_milliliters INTEGER', 'UPDATE bottles SET prepared_milliliters = amount_milliliters'],
  },
  /**
   * The notes about the app, linked from the footer. One row of markdown, and its earlier versions as reverse patches — see storage/notes-history.ts.
   */
  {
    name: '2026-10-20_notes',
    statements: [
      `CREATE TABLE notes (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        content TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE note_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        body TEXT NOT NULL,
        text_saved_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
    ],
  },
  /**
   * The day versus night cut-off times. Left null until someone saves them, which reads as the defaults in storage/tracking-types.ts.
   */
  {
    name: '2026-10-21_day_night_times',
    statements: ['ALTER TABLE settings ADD COLUMN day_starts_at TEXT', 'ALTER TABLE settings ADD COLUMN day_ends_at TEXT'],
  },
  /**
   * Whether a day's totals start at midnight or at the day start time. Null reads as midnight, which is how they were counted before.
   */
  {
    name: '2026-10-21_day_totals_from',
    statements: ['ALTER TABLE settings ADD COLUMN day_totals_from TEXT'],
  },
  /**
   * What the laptop kept in memory or in files, moved here so the app can run on serverless instances too: device cloud tokens, the login throttle, and the Nanit's last known state for when the laptop is off. Times are UTC ISO strings.
   */
  {
    name: '2026-10-21_cloud_state',
    statements: [
      'CREATE TABLE stored_secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)',
      'CREATE TABLE login_failures (client TEXT PRIMARY KEY, failure_count INTEGER NOT NULL, first_failed_at TEXT NOT NULL)',
      'CREATE TABLE device_state (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)',
    ],
  },
  /**
   * Webcam mode's introductions, which were held in one process's memory. Each phone's event stream polls these, so phones on different serverless instances still find each other. `stream_id` tells a phone's current stream from an older one of the same phone that is only now closing.
   */
  {
    name: '2026-10-21_webcam_signaling',
    statements: [
      'CREATE TABLE webcam_camera (slot INTEGER PRIMARY KEY CHECK (slot = 1), camera_id TEXT NOT NULL, stream_id TEXT NOT NULL, started_at TEXT NOT NULL, heartbeat_at TEXT NOT NULL)',
      'CREATE TABLE webcam_watchers (watcher_id TEXT PRIMARY KEY, stream_id TEXT NOT NULL, heartbeat_at TEXT NOT NULL)',
      'CREATE TABLE webcam_retired_cameras (camera_id TEXT PRIMARY KEY, retired_at TEXT NOT NULL)',
      'CREATE TABLE webcam_signals (id INTEGER PRIMARY KEY AUTOINCREMENT, recipient_id TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL)',
      'CREATE INDEX webcam_signals_recipient ON webcam_signals (recipient_id, id)',
    ],
  },
  /**
   * Every value a stored secret had before it was replaced, so that a bad write of the Tapo refresh token, which cannot be got back any other way, can be undone by hand.
   */
  {
    name: '2026-10-21_stored_secret_history',
    statements: [
      'CREATE TABLE stored_secret_history (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, value TEXT NOT NULL, updated_at TEXT NOT NULL, replaced_at TEXT NOT NULL)',
    ],
  },
  /**
   * Medicines given, with the dose in ml. The amount is `REAL` because a dose is often a fraction of a ml, such as 2.5.
   */
  {
    name: '2026-10-24_medicines',
    statements: [
      `CREATE TABLE medicines (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        given_at TEXT NOT NULL,
        name TEXT NOT NULL,
        amount_milliliters REAL NOT NULL
      )`,
      'CREATE INDEX medicines_given_at ON medicines (given_at)',
    ],
  },
  /**
   * A note on a medicine, like the other entries have. Nullable so the build before this one can still insert without it; null reads as no note.
   */
  {
    name: '2026-10-24_medicine_note',
    statements: ['ALTER TABLE medicines ADD COLUMN note TEXT'],
  },
  /**
   * When a bottle that was put down was taken up again. Nullable so the build before this one can still insert without it.
   */
  {
    name: '2026-10-31_bottle_resumed_at',
    statements: ['ALTER TABLE bottles ADD COLUMN resumed_at TEXT'],
  },
  /**
   * The temperature range wanted at the crib, which the worker steers the hallway ecobee toward (see ecobee_plan.md), and a log of every decision it makes about the thermostat. Null range columns mean no range has been set, and the loop does nothing. Times are UTC ISO strings.
   */
  {
    name: '2026-11-10_thermostat',
    statements: [
      'ALTER TABLE settings ADD COLUMN crib_low_celsius REAL',
      'ALTER TABLE settings ADD COLUMN crib_high_celsius REAL',
      `CREATE TABLE thermostat_decisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        decided_at TEXT NOT NULL,
        outcome TEXT NOT NULL,
        crib_celsius REAL,
        hallway_celsius REAL,
        offset_celsius REAL,
        mode TEXT,
        current_heat_celsius REAL,
        current_cool_celsius REAL,
        proposed_heat_celsius REAL,
        proposed_cool_celsius REAL
      )`,
      'CREATE INDEX thermostat_decisions_decided_at ON thermostat_decisions (decided_at)',
    ],
  },
  /**
   * Whether the worker may write to the thermostat, and the local hours when it does. Null means the defaults in storage/thermostat.ts: on, from 18:00 to 06:00.
   */
  {
    name: '2026-11-12_thermostat_active_hours',
    statements: [
      'ALTER TABLE settings ADD COLUMN thermostat_enabled INTEGER',
      'ALTER TABLE settings ADD COLUMN thermostat_active_from TEXT',
      'ALTER TABLE settings ADD COLUMN thermostat_active_until TEXT',
    ],
  },
  /**
   * The order the lullabies are listed and played in, shared by every phone, as a JSON array of file names. Null means the default order from storage/lullabies.ts.
   */
  {
    name: '2026-11-25_lullaby_order',
    statements: ['ALTER TABLE settings ADD COLUMN lullaby_order TEXT'],
  },
  /**
   * Whether a diaper was poop or pee. Every diaper logged before this is taken to be poop. Nullable so the build before this one can still insert without it; null reads as poop.
   */
  {
    name: '2026-11-28_diaper_kind',
    statements: ['ALTER TABLE diapers ADD COLUMN kind TEXT', "UPDATE diapers SET kind = 'poop'"],
  },
  /**
   * Who is using the app, chosen alongside the shared password at login. `role` is `parent` or `sitter`: messages go between the parents only. The nickname labels the settings tab.
   */
  {
    name: '2026-12-21_users',
    statements: [
      `CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        nickname TEXT NOT NULL,
        role TEXT NOT NULL
      )`,
      `INSERT INTO users (name, nickname, role) VALUES ('Ryan', 'Ryan', 'parent'), ('Katie', 'Katie', 'parent'), ('Babysitter', 'sitter', 'sitter')`,
    ],
  },
  /**
   * Messages between the parents. `read_at` stays null until the recipient opens the messages page.
   */
  {
    name: '2026-12-21_messages',
    statements: [
      `CREATE TABLE messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_user_id INTEGER NOT NULL REFERENCES users (id),
        recipient_user_id INTEGER NOT NULL REFERENCES users (id),
        body TEXT NOT NULL,
        created_at TEXT NOT NULL,
        read_at TEXT
      )`,
      'CREATE INDEX messages_created_at ON messages (created_at)',
      'CREATE INDEX messages_recipient_unread ON messages (recipient_user_id, read_at)',
    ],
  },
];
