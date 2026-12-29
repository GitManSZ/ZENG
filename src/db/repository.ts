import { asc, eq, sql } from 'drizzle-orm';
import { newId } from '../domain/id';
import type { QueueItem } from '../domain/queue';
import { removeMedia } from '../media';
import { db } from './client';
import { cards, decks, drillItems, settings, studyEvents } from './schema';

export type Card = typeof cards.$inferSelect;
export type DrillCard = Card & { due: number };

export interface CardInput {
  id?: string;
  deckId: string;
  promptText: string;
  answerText: string;
  imagePath: string | null;
}

// ---- decks -------------------------------------------------------------

export async function listDecks() {
  // Written out by hand: Drizzle drops the table name in single-table selects.
  return db
    .select({
      id: decks.id,
      name: decks.name,
      cardCount: sql<number>`(select count(*) from cards where cards.deck_id = decks.id)`,
    })
    .from(decks)
    .orderBy(decks.createdAt);
}

export async function getDeck(id: string) {
  const rows = await db.select().from(decks).where(eq(decks.id, id));
  return rows[0] ?? null;
}

export async function createDeck(name: string): Promise<string> {
  const id = newId();
  const now = Date.now();
  await db.insert(decks).values({ id, name: name.trim(), source: 'user', createdAt: now, updatedAt: now });
  return id;
}

export async function renameDeck(id: string, name: string) {
  await db.update(decks).set({ name: name.trim(), updatedAt: Date.now() }).where(eq(decks.id, id));
}

export async function deleteDeck(id: string) {
  const rows = await db.select().from(cards).where(eq(cards.deckId, id));
  for (const c of rows) {
    removeMedia(c.imagePath);
    removeMedia(c.audioPath); // audio attached by earlier versions
  }
  await db.delete(decks).where(eq(decks.id, id));
}

// ---- cards -------------------------------------------------------------

export async function listCards(deckId: string): Promise<Card[]> {
  return db.select().from(cards).where(eq(cards.deckId, deckId)).orderBy(asc(cards.position));
}

export async function getCard(id: string): Promise<Card | null> {
  const rows = await db.select().from(cards).where(eq(cards.id, id));
  return rows[0] ?? null;
}

export async function saveCard(input: CardInput): Promise<string> {
  const now = Date.now();
  const fields = {
    promptText: input.promptText.trim(),
    answerText: input.answerText.trim(),
    imagePath: input.imagePath,
    updatedAt: now,
  };
  const rows = await db
    .select({ n: sql<number>`coalesce(max(position), -1)` })
    .from(cards)
    .where(eq(cards.deckId, input.deckId));
  if (input.id) {
    const current = await getCard(input.id);
    const moved = current && current.deckId !== input.deckId;
    await db
      .update(cards)
      .set(moved ? { ...fields, deckId: input.deckId, position: (rows[0]?.n ?? -1) + 1 } : fields)
      .where(eq(cards.id, input.id));
    return input.id;
  }
  const id = newId();
  await db.insert(cards).values({
    id,
    deckId: input.deckId,
    position: (rows[0]?.n ?? -1) + 1,
    createdAt: now,
    ...fields,
  });
  return id;
}

export async function deleteCard(id: string) {
  const card = await getCard(id);
  if (!card) return;
  removeMedia(card.imagePath);
  removeMedia(card.audioPath); // audio attached by earlier versions
  await db.delete(cards).where(eq(cards.id, id));
}

// ---- drilling list -----------------------------------------------------

export async function getDrillQueue(deckId: string): Promise<DrillCard[]> {
  await addDeckToDrilling(deckId); // cards added to the deck later join the end of the queue
  const rows = await db
    .select({ card: cards, due: drillItems.due })
    .from(drillItems)
    .innerJoin(cards, eq(drillItems.cardId, cards.id))
    .where(eq(cards.deckId, deckId))
    .orderBy(asc(drillItems.due), asc(drillItems.queuePosition));
  return rows.map((r) => ({ ...r.card, due: r.due }));
}

/** Writes the queue order and due values of one deck in a single transaction. */
export async function saveQueue(queue: QueueItem[]) {
  await db.transaction(async (tx) => {
    for (const [i, item] of queue.entries()) {
      await tx
        .update(drillItems)
        .set({ queuePosition: i, due: item.due })
        .where(eq(drillItems.cardId, item.id));
    }
  });
}

export async function logSwipe(cardId: string, kind: 'know' | 'dont_know') {
  await db.insert(studyEvents).values({ cardId, kind, at: Date.now() });
}

async function addDeckToDrilling(deckId: string) {
  const max = await db
    .select({ n: sql<number>`coalesce(max(queue_position), -1)` })
    .from(drillItems);
  const start = (max[0]?.n ?? -1) + 1;
  const queued = new Set((await db.select({ id: drillItems.cardId }).from(drillItems)).map((r) => r.id));
  const missing = (await listCards(deckId)).filter((c) => !queued.has(c.id));
  if (missing.length === 0) return;
  const dueRow = await db
    .select({ n: sql<number>`coalesce(max(drill_items.due), -2)` })
    .from(drillItems)
    .innerJoin(cards, eq(drillItems.cardId, cards.id))
    .where(eq(cards.deckId, deckId));
  const firstDue = (dueRow[0]?.n ?? -2) + 2;
  const now = Date.now();
  await db.transaction(async (tx) => {
    for (const [i, c] of missing.entries()) {
      await tx
        .insert(drillItems)
        .values({ cardId: c.id, queuePosition: start + i, due: firstDue + 2 * i, addedAt: now });
    }
  });
}

/** The deck chosen for study; falls back to the first deck if none was chosen or it was deleted. */
export async function getActiveDeckId(): Promise<string | null> {
  const saved = await getSetting('active_deck');
  if (saved && (await getDeck(saved))) return saved;
  const all = await listDecks();
  return all[0]?.id ?? null;
}

export async function setActiveDeck(id: string) {
  await setSetting('active_deck', id);
}

// ---- settings ----------------------------------------------------------

export async function getSetting(key: string): Promise<string | null> {
  const rows = await db.select().from(settings).where(eq(settings.key, key));
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}
