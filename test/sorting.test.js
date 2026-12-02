import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../src/domain/errors.js';
import { mergeSort } from '../src/domain/sorting.js';

test('mergeSort returns a new ordered array and leaves its input unchanged', () => {
  const input = [5, 1, 4, 2, 3];
  const result = mergeSort(input, (left, right) => left - right);
  assert.deepEqual(result, [1, 2, 3, 4, 5]);
  assert.notStrictEqual(result, input);
  assert.deepEqual(input, [5, 1, 4, 2, 3]);
});

test('mergeSort is stable when the comparator considers items equal', () => {
  const input = [
    { key: 2, order: 'first two' },
    { key: 1, order: 'one' },
    { key: 2, order: 'second two' },
    { key: 2, order: 'third two' },
  ];
  const result = mergeSort(input, (left, right) => left.key - right.key);
  assert.deepEqual(result.map((item) => item.order), ['one', 'first two', 'second two', 'third two']);
});

test('mergeSort returns a different empty array for empty input', () => {
  const input = [];
  const result = mergeSort(input, () => 0);
  assert.deepEqual(result, []);
  assert.notStrictEqual(result, input);
});

test('mergeSort rejects invalid arguments', () => {
  assert.throws(() => mergeSort('not an array', () => 0), { code: 'VALIDATION' });
  assert.throws(() => mergeSort([], null), DomainError);
});
