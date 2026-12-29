import { eq } from 'drizzle-orm';
import starter from '../data/starter.json';
import type { Db } from './client';
import { cards, decks, drillItems, settings } from './schema';

const SEED_KEY = 'seed_starter_v1';

/** Copies the bundled example deck into the database on first launch only. It can be edited or deleted. */
export async function seedStarterContent(db: Db): Promise<void> {
  const done = await db.select().from(settings).where(eq(settings.key, SEED_KEY));
  if (done.length > 0) return;

  const now = Date.now();
  await db.transaction(async (tx) => {
    await tx.insert(decks).values({
      id: starter.deck.id,
      name: starter.deck.name,
      source: 'user',
      createdAt: now,
      updatedAt: now,
    });
    for (const [i, c] of starter.cards.entries()) {
      await tx.insert(cards).values({
        id: c.id,
        deckId: starter.deck.id,
        position: i,
        promptText: c.front,
        answerText: c.back,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(drillItems).values({ cardId: c.id, queuePosition: i, due: 2 * i, addedAt: now });
    }
    await tx.insert(settings).values({ key: SEED_KEY, value: String(now) });
  });
}
