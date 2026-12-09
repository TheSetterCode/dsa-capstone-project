import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQrMatrix } from '../public/js/qr.js';

test('QR encoder returns a fixed-size boolean matrix with finder patterns', () => {
  const matrix = encodeQrMatrix('ticket-token-example');
  assert.equal(matrix.length, 37);
  assert.equal(matrix.every((row) => row.length === 37 && row.every((cell) => typeof cell === 'boolean')), true);
  assert.deepEqual(matrix.slice(0, 7).map((row) => row.slice(0, 7)), [
    [true,true,true,true,true,true,true], [true,false,false,false,false,false,true],
    [true,false,true,true,true,false,true], [true,false,true,true,true,false,true],
    [true,false,true,true,true,false,true], [true,false,false,false,false,false,true],
    [true,true,true,true,true,true,true],
  ]);
});

test('QR encoder rejects content beyond supported capacity', () => {
  assert.throws(() => encodeQrMatrix('x'.repeat(107)), /maximum 106/);
});
