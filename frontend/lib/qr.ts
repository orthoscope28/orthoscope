/**
 * Minimal QR Code encoder (byte mode, error correction level L, versions 1–9,
 * mask pattern 0). Runs fully in the browser, so assignment links and the data
 * they carry are never sent to a third-party QR image service.
 *
 * Implemented from ISO/IEC 18004. Capacity is 230 UTF-8 bytes.
 */

const DATA_CODEWORDS: Record<number, number> = { 1: 19, 2: 34, 3: 55, 4: 80, 5: 108, 6: 136, 7: 156, 8: 194, 9: 232 };
const ECC_PER_BLOCK: Record<number, number> = { 1: 7, 2: 10, 3: 15, 4: 20, 5: 26, 6: 18, 7: 20, 8: 24, 9: 30 };
const BLOCKS: Record<number, number[]> = {
  1: [1],
  2: [1],
  3: [1],
  4: [1],
  5: [1],
  6: [2],
  7: [2],
  8: [2],
  9: [2],
};
const ALIGNMENT: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
};

function gfMul(a: number, b: number): number {
  let r = 0;
  for (let i = 7; i >= 0; i--) {
    r = (r << 1) ^ ((r >>> 7) * 0x11d);
    if ((b >>> i) & 1) r ^= a;
  }
  return r & 0xff;
}

function rsGenerator(degree: number): number[] {
  let poly = [1];
  let root = 1;
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
    root = gfMul(root, 2);
  }
  return poly;
}

function rsRemainder(data: number[], degree: number): number[] {
  const gen = rsGenerator(degree);
  const rem = new Array(degree).fill(0);
  for (const b of data) {
    const factor = b ^ rem[0];
    rem.shift();
    rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] ^= gfMul(gen[i + 1], factor);
  }
  return rem;
}

function utf8Bytes(text: string): number[] {
  return Array.from(new TextEncoder().encode(text));
}

function chooseVersion(byteLength: number): number {
  for (let v = 1; v <= 9; v++) {
    if (byteLength <= DATA_CODEWORDS[v] - 2) return v;
  }
  throw new Error("Text is too long for this QR encoder (limit 230 bytes).");
}

function encodeData(bytes: number[], version: number): number[] {
  const capacity = DATA_CODEWORDS[version];
  const bits: number[] = [];
  const append = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  append(0b0100, 4);
  append(bytes.length, 8);
  for (const b of bytes) append(b, 8);
  const maxBits = capacity * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j++) value = (value << 1) | bits[i + j];
    out.push(value);
  }
  const pads = [0xec, 0x11];
  let p = 0;
  while (out.length < capacity) out.push(pads[p++ % 2]);
  return out;
}

function addCodewords(data: number[], version: number): number[] {
  const blockCount = BLOCKS[version][0];
  const eccLen = ECC_PER_BLOCK[version];
  const totalData = data.length;
  const shortLen = Math.floor(totalData / blockCount);
  const numLong = totalData % blockCount;
  const dataBlocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (let i = 0; i < blockCount; i++) {
    const len = shortLen + (i >= blockCount - numLong ? 1 : 0);
    const block = data.slice(offset, offset + len);
    offset += len;
    dataBlocks.push(block);
    eccBlocks.push(rsRemainder(block, eccLen));
  }
  const out: number[] = [];
  const maxData = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxData; i++) {
    for (const block of dataBlocks) if (i < block.length) out.push(block[i]);
  }
  for (let i = 0; i < eccLen; i++) {
    for (const block of eccBlocks) out.push(block[i]);
  }
  return out;
}

function bchVersion(version: number): number {
  let d = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((d >>> i) & 1) d ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | d;
}

function formatBits(mask: number): number {
  const data = (0b01 << 3) | mask; // ECC level L = 01
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | (rem & 0x3ff)) ^ 0x5412;
}

/** Return a square matrix of booleans (true = dark) for the QR code. */
export function encodeQr(text: string): boolean[][] {
  const bytes = utf8Bytes(text);
  const version = chooseVersion(bytes.length);
  const size = 17 + 4 * version;
  const matrix: Array<Array<boolean | null>> = Array.from({ length: size }, () => new Array<boolean | null>(size).fill(null));
  const reserved: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  const setFunction = (x: number, y: number, dark: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    matrix[y][x] = dark;
    reserved[y][x] = true;
  };

  // Finder patterns and separators
  const finder = (cx: number, cy: number) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const dist = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
        setFunction(x, y, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(0, 0);
  finder(size - 7, 0);
  finder(0, size - 7);

  // Timing patterns
  for (let i = 0; i < size; i++) {
    if (!reserved[6][i]) setFunction(i, 6, i % 2 === 0);
    if (!reserved[i][6]) setFunction(6, i, i % 2 === 0);
  }

  // Alignment patterns
  const centers = ALIGNMENT[version];
  for (const cy of centers) {
    for (const cx of centers) {
      const inFinder =
        (cx <= 8 && cy <= 8) || (cx >= size - 9 && cy <= 8) || (cx <= 8 && cy >= size - 9);
      if (inFinder) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  // Format information (dummy draw, then final draw after masking)
  const drawFormat = (mask: number) => {
    const bits = formatBits(mask);
    const bit = (i: number) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) setFunction(8, i, bit(i));
    setFunction(8, 7, bit(6));
    setFunction(8, 8, bit(7));
    setFunction(7, 8, bit(8));
    for (let i = 9; i <= 14; i++) setFunction(14 - i, 8, bit(i));
    for (let i = 0; i <= 7; i++) setFunction(size - 1 - i, 8, bit(i));
    for (let i = 8; i <= 14; i++) setFunction(8, size - 15 + i, bit(i));
    setFunction(8, size - 8, true);
  };
  drawFormat(0);

  // Version information (versions 7–9)
  if (version >= 7) {
    const bits = bchVersion(version);
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunction(a, b, dark);
      setFunction(b, a, dark);
    }
  }

  // Data + error correction
  const data = encodeData(bytes, version);
  const all = addCodewords(data, version);
  let bitIndex = 0;
  let upward = true;
  for (let x = size - 1; x >= 1; x -= 2) {
    if (x === 6) x = 5;
    for (let i = 0; i < size; i++) {
      const y = upward ? size - 1 - i : i;
      for (let dx = 0; dx < 2; dx++) {
        const xx = x - dx;
        if (reserved[y][xx]) continue;
        let dark = false;
        if (bitIndex < all.length * 8) {
          dark = ((all[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) !== 0;
        }
        bitIndex++;
        if ((xx + y) % 2 === 0) dark = !dark; // mask pattern 0
        matrix[y][xx] = dark;
      }
    }
    upward = !upward;
  }

  drawFormat(0);
  return matrix.map((row) => row.map((v) => Boolean(v)));
}

/** Render an SVG path string (unit modules) for a QR matrix. */
export function qrSvgPath(matrix: boolean[][]): string {
  let d = "";
  for (let y = 0; y < matrix.length; y++) {
    let x = 0;
    while (x < matrix.length) {
      if (!matrix[y][x]) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < matrix.length && matrix[y][x + run]) run++;
      d += `M${x},${y}h${run}v1h-${run}z`;
      x += run;
    }
  }
  return d;
}
