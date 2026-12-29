import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS, runMigrations } from '../src/db/migrations.ts';

function runner(db: DatabaseSync) {
  return {
    exec: (sql: string) => db.exec(sql),
    getUserVersion: () => Number((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version),
  };
}

test('migrations create the schema and are idempotent', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  const r = runner(db);
  runMigrations(r);
  runMigrations(r);
  assert.equal(r.getUserVersion(), MIGRATIONS.length);
  const tables = (db.prepare("select name from sqlite_master where type='table'").all() as { name: string }[]).map((t) => t.name);
  for (const t of ['decks', 'cards', 'drill_items', 'review_progress', 'study_events', 'settings', 'tags', 'card_tags']) {
    assert.ok(tables.includes(t), `missing table ${t}`);
  }
});

test('deleting a deck removes its cards and queue entries', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  runMigrations(runner(db));
  db.exec(`INSERT INTO decks VALUES ('d','Deck',NULL,'user',1,1);
    INSERT INTO cards (id,deck_id,prompt_text,answer_text,created_at,updated_at) VALUES ('c','d','q','a',1,1);
    INSERT INTO drill_items (card_id,queue_position,swipe_down_count,added_at) VALUES ('c',0,0,1);
    DELETE FROM decks WHERE id='d';`);
  assert.equal((db.prepare('select count(*) n from cards').get() as { n: number }).n, 0);
  assert.equal((db.prepare('select count(*) n from drill_items').get() as { n: number }).n, 0);
});

test('upgrading from version 1 fills the due column from the queue order', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  const r = runner(db);
  db.exec('BEGIN');
  db.exec(MIGRATIONS[0]);
  db.exec('PRAGMA user_version = 1');
  db.exec('COMMIT');
  db.exec(`INSERT INTO decks VALUES ('d','Deck',NULL,'user',1,1);
    INSERT INTO cards (id,deck_id,prompt_text,answer_text,created_at,updated_at) VALUES ('a','d','q','a',1,1),('b','d','q','a',1,1);
    INSERT INTO drill_items VALUES ('a',0,0,1),('b',1,0,1);`);
  runMigrations(r);
  const rows = db.prepare('select card_id, due from drill_items order by queue_position').all() as { card_id: string; due: number }[];
  assert.deepEqual(rows.map((x) => x.due), [0, 2]);
  assert.equal(r.getUserVersion(), MIGRATIONS.length);
});
