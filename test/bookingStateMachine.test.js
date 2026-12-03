import test from 'node:test';
import assert from 'node:assert/strict';
import { assertTransition, canTransition } from '../src/domain/bookingStateMachine.js';

const allowed = [
  ['pending', 'paid'], ['pending', 'cancelled'],
  ['paid', 'checked_in'], ['paid', 'refunded'], ['paid', 'cancelled'],
];
const states = ['pending', 'paid', 'cancelled', 'refunded', 'checked_in'];

test('every allowed booking state transition is accepted', () => {
  for (const [from, to] of allowed) {
    assert.equal(canTransition(from, to), true);
    assert.equal(assertTransition(from, to), true);
  }
});

test('every other known state transition is rejected with INVALID_TRANSITION', () => {
  for (const from of states) {
    for (const to of states) {
      if (allowed.some(([allowedFrom, allowedTo]) => allowedFrom === from && allowedTo === to)) continue;
      assert.equal(canTransition(from, to), false, `${from} -> ${to}`);
      assert.throws(() => assertTransition(from, to), { code: 'INVALID_TRANSITION' });
    }
  }
});

test('unknown states cannot transition', () => {
  assert.equal(canTransition('unknown', 'paid'), false);
  assert.throws(() => assertTransition('unknown', 'paid'), { code: 'INVALID_TRANSITION' });
});
