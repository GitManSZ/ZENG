import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byLastChange, legacyKey, nextNumber, noteNumber } from '../src/domain/noteNumbers.ts';

test('text and voice share one sequence', () => {
  assert.equal(nextNumber(0, [], []), 1);
  assert.equal(nextNumber(2, ['1.md', '2.md'], []), 3);
  assert.equal(nextNumber(3, ['1.md'], ['3.m4a']), 4);
});

test('numbers of deleted notes are not used again', () => {
  assert.equal(nextNumber(7, ['1.md'], []), 8);
});

test('files on disk win over a lost counter', () => {
  assert.equal(nextNumber(Number(null), ['9.md', '10.md'], ['4.m4a']), 11);
});

test('only plain numbers count', () => {
  assert.equal(noteNumber('12.md', 'text'), 12);
  assert.equal(noteNumber('012.md', 'text'), null);
  assert.equal(noteNumber('12 (1).md', 'text'), null);
  assert.equal(noteNumber('12.m4a', 'text'), null);
});

test('old names are ordered by their date, the list by last change', () => {
  assert.equal(legacyKey('20261222-153000-a1.md', 0), '20261222-153000');
  const list = [
    { number: 2, modified: 5 },
    { number: 10, modified: 5 },
    { number: 1, modified: 9 },
  ];
  assert.deepEqual(list.sort(byLastChange).map((n) => n.number), [1, 10, 2]);
});
