import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const decks = sqliteTable('decks', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  source: text('source').notNull().default('user'), // 'user' | 'starter' | 'library'
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const cards = sqliteTable(
  'cards',
  {
    id: text('id').primaryKey(),
    deckId: text('deck_id').notNull().references(() => decks.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
    promptText: text('prompt_text').notNull(), // Dremo side: Russian situation or question
    answerText: text('answer_text').notNull(), // Memo side: British English phrase
    transcription: text('transcription'),
    example: text('example'),
    imagePath: text('image_path'), // relative path, files live outside the database
    audioPath: text('audio_path'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('cards_deck_idx').on(t.deckId, t.position)],
);

export const drillItems = sqliteTable('drill_items', {
  cardId: text('card_id').primaryKey().references(() => cards.id, { onDelete: 'cascade' }),
  queuePosition: integer('queue_position').notNull(),
  swipeDownCount: integer('swipe_down_count').notNull().default(0),
  due: integer('due').notNull().default(0),
  addedAt: integer('added_at').notNull(),
});

export const reviewProgress = sqliteTable('review_progress', {
  cardId: text('card_id').primaryKey().references(() => cards.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('new'),
  dueAt: integer('due_at'),
  repetitions: integer('repetitions').notNull().default(0),
  lapses: integer('lapses').notNull().default(0),
  lastReviewedAt: integer('last_reviewed_at'),
});

export const studyEvents = sqliteTable('study_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  cardId: text('card_id').notNull().references(() => cards.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // 'down' | 'up'
  at: integer('at').notNull(),
});

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const tags = sqliteTable('tags', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
});

export const cardTags = sqliteTable(
  'card_tags',
  {
    cardId: text('card_id').notNull().references(() => cards.id, { onDelete: 'cascade' }),
    tagId: text('tag_id').notNull().references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.cardId, t.tagId] })],
);
