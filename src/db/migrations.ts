// Plain SQL migrations tracked by PRAGMA user_version. Works with expo-sqlite
// and, in tests, with node:sqlite. Never edit an applied migration: add a new one.

export const MIGRATIONS: string[] = [
  `
  CREATE TABLE decks (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    source TEXT NOT NULL DEFAULT 'user',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE cards (
    id TEXT PRIMARY KEY NOT NULL,
    deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    prompt_text TEXT NOT NULL,
    answer_text TEXT NOT NULL,
    transcription TEXT,
    example TEXT,
    image_path TEXT,
    audio_path TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX cards_deck_idx ON cards(deck_id, position);
  CREATE TABLE tags (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL UNIQUE
  );
  CREATE TABLE card_tags (
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (card_id, tag_id)
  );
  CREATE TABLE drill_items (
    card_id TEXT PRIMARY KEY NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    queue_position INTEGER NOT NULL,
    swipe_down_count INTEGER NOT NULL DEFAULT 0,
    added_at INTEGER NOT NULL
  );
  CREATE INDEX drill_items_pos_idx ON drill_items(queue_position);
  CREATE TABLE review_progress (
    card_id TEXT PRIMARY KEY NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'new',
    due_at INTEGER,
    repetitions INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    last_reviewed_at INTEGER
  );
  CREATE TABLE study_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX study_events_at_idx ON study_events(at);
  CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  // 2: queue due values for the card order algorithm
  `
  ALTER TABLE drill_items ADD COLUMN due INTEGER NOT NULL DEFAULT 0;
  UPDATE drill_items SET due = queue_position * 2;
  `,
];

export interface SqlRunner {
  exec(sql: string): void;
  getUserVersion(): number;
}

export function runMigrations(db: SqlRunner): number {
  const current = db.getUserVersion();
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return MIGRATIONS.length;
}
