// Draws the app icons (Erra's face: the red × with its two eyes) straight into PNG files,
// with no image library. Run: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

type Rgb = [number, number, number];
const CREAM: Rgb = [255, 247, 234];
const RED: Rgb = [232, 55, 44];
const INK: Rgb = [30, 27, 34];

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

const distToSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
};

/** `k` is how much of the square Erra fills: smaller for icons the system crops to a circle. */
function icon(size: number, k: number): Buffer {
  const at = (x: number, y: number): [number, number] => [0.5 + ((x - 120) / 100) * k, 0.5 + ((y - 100) / 100) * k];
  const [a1x, a1y] = at(70, 50);
  const [a2x, a2y] = at(170, 150);
  const [b1x, b1y] = at(170, 50);
  const [b2x, b2y] = at(70, 150);
  const eyes = [at(104, 84), at(136, 84)];
  const half = 0.17 * k;
  const eye = 0.054 * k;
  const edge = 1 / size; // one pixel, for smooth edges
  const cover = (d: number, r: number): number => Math.max(0, Math.min(1, (r - d) / edge + 0.5));

  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / size;
      const py = (y + 0.5) / size;
      const red = cover(Math.min(distToSegment(px, py, a1x, a1y, a2x, a2y), distToSegment(px, py, b1x, b1y, b2x, b2y)), half);
      const ink = Math.max(...eyes.map(([ex, ey]) => cover(Math.hypot(px - ex, py - ey), eye)));
      for (let c = 0; c < 3; c++) {
        const base = CREAM[c] + (RED[c] - CREAM[c]) * red;
        raw[row + 1 + x * 4 + c] = Math.round(base + (INK[c] - base) * ink);
      }
      raw[row + 1 + x * 4 + 3] = 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits per channel, RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array())]);
}

mkdirSync('public', { recursive: true });
const files: Array<[name: string, size: number, k: number]> = [
  ['icon-192.png', 192, 0.5],
  ['icon-512.png', 512, 0.5],
  ['icon-maskable-512.png', 512, 0.36],
  ['apple-touch-icon.png', 180, 0.46],
];
for (const [name, size, k] of files) {
  const png = icon(size, k);
  writeFileSync(`public/${name}`, png);
  console.log(`public/${name}  ${size}×${size}  ${png.length} bytes`);
}
