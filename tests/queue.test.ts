import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DONT_KNOW_AFTER, KNOW_AFTER, type Answer, type QueueItem, initialQueue, rate } from '../src/domain/queue.ts';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);
const order = (q: QueueItem[]) => q.map((i) => i.id);

test("Don't know returns the card behind 2 other cards", () => {
  const q = rate(initialQueue(ids(10)), 'dont_know');
  assert.deepEqual(order(q).slice(0, 3), ['c1', 'c2', 'c0']);
  assert.equal(order(q).indexOf('c0'), DONT_KNOW_AFTER);
});

test('Know returns the card behind 5 other cards', () => {
  const q = rate(initialQueue(ids(10)), 'know');
  assert.deepEqual(order(q).slice(0, 6), ['c1', 'c2', 'c3', 'c4', 'c5', 'c0']);
  assert.equal(order(q).indexOf('c0'), KNOW_AFTER);
});

test('with few cards the card goes to the end', () => {
  assert.deepEqual(order(rate(initialQueue(ids(3)), 'know')), ['c1', 'c2', 'c0']);
  assert.deepEqual(order(rate(initialQueue(ids(2)), 'dont_know')), ['c1', 'c0']);
  assert.deepEqual(order(rate(initialQueue(['only']), 'know')), ['only']);
});

function simulate(n: number, pick: (t: number) => Answer, turns: number) {
  let q = initialQueue(ids(n));
  const last = new Map<string, number>();
  let worst = 0;
  let minGap = Infinity;
  for (let t = 0; t < turns; t++) {
    const head = q[0].id;
    if (last.has(head)) {
      const gap = t - last.get(head)!;
      worst = Math.max(worst, gap);
    }
    last.set(head, t);
    const answer = pick(t);
    const next = rate(q, answer);
    if (n > 7) {
      const others = next.findIndex((i) => i.id === head);
      minGap = Math.min(minGap, others);
      assert.ok(others >= (answer === 'know' ? KNOW_AFTER : DONT_KNOW_AFTER), `returned after only ${others} cards`);
    }
    assert.equal(next.length, n);
    assert.equal(new Set(next.map((i) => i.id)).size, n, 'no duplicates, no lost cards');
    q = next;
  }
  return { worst, seen: last.size };
}

test('only "Know": every card of a long deck keeps coming back', () => {
  for (const n of [8, 12, 30, 100]) {
    const r = simulate(n, () => 'know', 30 * n);
    assert.equal(r.seen, n);
    assert.ok(r.worst <= 3 * n, `deck of ${n}: longest wait ${r.worst}`);
  }
});

test('only "Don\'t know": every card keeps coming back', () => {
  for (const n of [8, 30]) {
    const r = simulate(n, () => 'dont_know', 30 * n);
    assert.equal(r.seen, n);
    assert.ok(r.worst <= 3 * n, `deck of ${n}: longest wait ${r.worst}`);
  }
});

test('mixed answers: no card waits for ever and nothing is lost', () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const r = simulate(40, () => (rnd() < 0.5 ? 'know' : 'dont_know'), 5000);
  assert.equal(r.seen, 40);
  assert.ok(r.worst <= 160, `longest wait ${r.worst}`);
});
