import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const iconsDir = join(root, "icons");
mkdirSync(iconsDir, { recursive: true });

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const t = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

function png(width, height, paint) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a = 255] = paint(x, y, width, height);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

function paint(x, y, s) {
  const n = (v) => v / s;
  const px = n(x);
  const py = n(y);
  const cx = 0.5;
  const cy = 0.52;
  const dx = px - cx;
  const dy = py - cy;
  const r = Math.sqrt(dx * dx + dy * dy);
  const corner = 0.18;
  const inSquare = px > 0.06 && px < 0.94 && py > 0.06 && py < 0.94
    && !(px < 0.06 + corner && py < 0.06 + corner && Math.hypot(px - (0.06 + corner), py - (0.06 + corner)) > corner)
    && !(px > 0.94 - corner && py < 0.06 + corner && Math.hypot(px - (0.94 - corner), py - (0.06 + corner)) > corner)
    && !(px < 0.06 + corner && py > 0.94 - corner && Math.hypot(px - (0.06 + corner), py - (0.94 - corner)) > corner)
    && !(px > 0.94 - corner && py > 0.94 - corner && Math.hypot(px - (0.94 - corner), py - (0.94 - corner)) > corner);
  if (!inSquare) return [0, 0, 0, 0];
  let R = 26;
  let G = 138;
  let B = 156;
  if (py < 0.42) {
    R = 34;
    G = 160;
    B = 179;
  }
  const sunx = 0.5;
  const suny = 0.32;
  const sun = Math.hypot(px - sunx, py - suny);
  if (sun < 0.11) return [245, 158, 11, 255];
  for (let a = 0; a < 5; a++) {
    const ang = (-90 + a * 45) * Math.PI / 180;
    const rx = sunx + Math.cos(ang) * 0.155;
    const ry = suny + Math.sin(ang) * 0.155;
    if (Math.hypot(px - rx, py - ry) < 0.018) return [245, 158, 11, 255];
  }
  const arch = Math.abs(Math.hypot(px - 0.5, py - 0.62) - 0.22);
  if (py > 0.48 && py < 0.78 && arch < 0.035) return [255, 255, 255, 255];
  const arch2 = Math.abs(Math.hypot(px - 0.5, py - 0.68) - 0.16);
  if (py > 0.56 && py < 0.82 && arch2 < 0.028) return [232, 246, 248, 230];
  if (r > 0.46) {
    return [21, 104, 120, 255];
  }
  return [R, G, B, 255];
}

for (const size of [180, 192, 512]) {
  const buf = png(size, size, (x, y, w, h) => paint(x, y, w));
  const name = size === 180 ? "apple-touch-icon.png" : `icon-${size}.png`;
  writeFileSync(join(iconsDir, name), buf);
}

const fav = png(32, 32, (x, y, w) => paint(x, y, w));
writeFileSync(join(root, "favicon.png"), fav);
writeFileSync(join(root, "favicon.svg"), `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#1a8a9c"/>
  <circle cx="32" cy="20" r="8" fill="#f59e0b"/>
  <path d="M18 42c0-10 6.5-18 14-18s14 8 14 18" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
</svg>
`);
console.log("icons", createHash("sha1").update(fav).digest("hex"));
