// Card queue engine. Pure functions, no UI and no database.
//
// Every card has a "due" value and the queue is ordered by it. After an answer the card returns:
//   Don't know: behind 2 other cards.   Know: behind 5 other cards.
// Normally that is exact. When many cards are waiting, the card may land a little later (never
// earlier), because cards that have waited longer must not be overtaken for ever. This keeps the
// spacing at least 2 or 5 cards and guarantees that no card stays at the back of the queue: every
// card keeps coming back, so nothing disappears from study.
//
// `due` is stored doubled, so that "half a step" needs no fractions.

export const DONT_KNOW_AFTER = 2;
export const KNOW_AFTER = 5;

export interface QueueItem {
  id: string;
  due: number;
}

export type Answer = 'know' | 'dont_know';

/** Initial queue for cards that have no history: one after another. */
export function initialQueue(ids: string[], startDue = 0): QueueItem[] {
  return ids.map((id, i) => ({ id, due: startDue + 2 * i }));
}

/** Applies an answer to the first card of the queue and returns the new queue (first card = next to show). */
export function rate(queue: QueueItem[], answer: Answer): QueueItem[] {
  if (queue.length < 2) return queue;
  const [head, ...rest] = queue;
  const after = answer === 'know' ? KNOW_AFTER : DONT_KNOW_AFTER;
  const wanted = head.due + 2 * after + 1;

  let index = rest.filter((item) => item.due <= wanted).length;
  index = Math.max(index, Math.min(after, rest.length)); // never fewer than `after` other cards
  const due = index > 0 ? Math.max(wanted, rest[index - 1].due) : wanted;
  return [...rest.slice(0, index), { id: head.id, due }, ...rest.slice(index)];
}
