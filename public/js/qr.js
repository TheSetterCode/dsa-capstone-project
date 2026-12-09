/* Small QR Code Model 2 encoder: byte mode, Version 5, error correction L.
 * Kept as a tiny standalone module so the application treats it as an encoder. */
const SIZE = 37;
const DATA_CODEWORDS = 108;
const ECC_CODEWORDS = 26;

function gfMultiply(left, right) {
  let result = 0;
  while (right) {
    if (right & 1) result ^= left;
    left <<= 1;
    if (left & 0x100) left ^= 0x11d;
    right >>>= 1;
  }
  return result;
}

function generator(degree) {
  let poly = [1];
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    const next = Array(poly.length + 1).fill(0);
    poly.forEach((value, index) => {
      next[index] ^= value;
      next[index + 1] ^= gfMultiply(value, root);
    });
    poly = next;
    root = gfMultiply(root, 2);
  }
  return poly;
}

function bytesFor(text) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > 106) throw new RangeError('Ticket code is too long for this QR encoder (maximum 106 UTF-8 bytes).');
  const bits = [];
  const push = (value, count) => { for (let i = count - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1); };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const byte of bytes) push(byte, 8);
  for (let i = 0; i < Math.min(4, DATA_CODEWORDS * 8 - bits.length); i += 1) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((n, bit) => (n << 1) | bit, 0));
  for (let pad = 0; data.length < DATA_CODEWORDS; pad += 1) data.push(pad % 2 === 0 ? 0xec : 0x11);
  return data;
}

function codewords(data) {
  const divisor = generator(ECC_CODEWORDS);
  const remainder = Array(ECC_CODEWORDS).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder.shift();
    remainder.push(0);
    for (let i = 0; i < ECC_CODEWORDS; i += 1) remainder[i] ^= gfMultiply(divisor[i + 1], factor);
  }
  return [...data, ...remainder];
}

export function encodeQrMatrix(value) {
  if (typeof value !== 'string' || !value) throw new TypeError('QR content must be a non-empty string');
  const matrix = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const set = (x, y, dark) => { if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) matrix[y][x] = Boolean(dark); };
  const finder = (cx, cy) => {
    for (let dy = -1; dy <= 7; dy += 1) for (let dx = -1; dx <= 7; dx += 1) {
      const x = cx + dx; const y = cy + dy;
      const inside = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
      const dark = inside && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
      set(x, y, dark);
    }
  };
  finder(0, 0); finder(SIZE - 7, 0); finder(0, SIZE - 7);
  for (let i = 8; i < SIZE - 8; i += 1) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
    const distance = Math.max(Math.abs(dx), Math.abs(dy)); set(30 + dx, 30 + dy, distance !== 1);
  }
  const formatBits = (0b01 << 3) | 0; // Error correction L, mask 0.
  let rem = formatBits;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
  const format = ((formatBits << 10) | rem) ^ 0x5412;
  const bit = (index) => ((format >>> index) & 1) !== 0;
  for (let i = 0; i <= 5; i += 1) set(8, i, bit(i));
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
  for (let i = 9; i < 15; i += 1) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i += 1) set(SIZE - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i += 1) set(8, SIZE - 15 + i, bit(i));
  set(8, SIZE - 8, true);

  const dataBits = codewords(bytesFor(value)).flatMap((byte) => Array.from({ length: 8 }, (_, i) => (byte >>> (7 - i)) & 1));
  let index = 0; let upward = true;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right -= 1;
    for (let step = 0; step < SIZE; step += 1) {
      const y = upward ? SIZE - 1 - step : step;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (matrix[y][x] !== null) continue;
        const source = index < dataBits.length ? dataBits[index++] : 0;
        set(x, y, Boolean(source ^ ((x + y) % 2 === 0)));
      }
    }
    upward = !upward;
  }
  return matrix;
}

export function createQrSvg(value, { documentRef = document, quietZone = 4 } = {}) {
  const matrix = encodeQrMatrix(value);
  const total = SIZE + quietZone * 2;
  const svg = documentRef.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ticket-qr-code');
  svg.setAttribute('viewBox', `0 0 ${total} ${total}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Ticket check-in QR code');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const background = documentRef.createElementNS('http://www.w3.org/2000/svg', 'rect');
  background.setAttribute('width', String(total)); background.setAttribute('height', String(total)); background.setAttribute('fill', 'white'); svg.append(background);
  const path = documentRef.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('fill', 'black');
  let instructions = '';
  matrix.forEach((row, y) => row.forEach((dark, x) => { if (dark) instructions += `M${x + quietZone},${y + quietZone}h1v1h-1z`; }));
  path.setAttribute('d', instructions); svg.append(path);
  return svg;
}
