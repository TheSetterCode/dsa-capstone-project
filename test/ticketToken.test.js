import test from 'node:test';
import assert from 'node:assert/strict';
import { signTicketToken, verifyTicketToken } from '../src/lib/ticketToken.js';

const secret = 'ticket-secret-for-unit-tests-long-enough';

test('ticket token signs and verifies only the booking reference and issue time', () => {
  const token = signTicketToken('READ-123', { secret, issuedAt: 42 });
  assert.deepEqual(verifyTicketToken(token, { secret }), { reference: 'READ-123', issuedAt: 42 });
});

test('ticket token rejects a forged signature', () => {
  const token = signTicketToken('READ-123', { secret });
  assert.throws(() => verifyTicketToken(`${token.slice(0, -1)}x`, { secret }), { code: 'INVALID' });
});

test('ticket token rejects the login secret', () => {
  assert.throws(() => verifyTicketToken(signTicketToken('READ-123', { secret }), { secret: 'other-secret' }), { code: 'INVALID' });
});
