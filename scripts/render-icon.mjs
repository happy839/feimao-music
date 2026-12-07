/** 画出飞猫音乐的占位图标，不依赖额外图片库。 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/public/icons');

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function inRoundRect(x, y, size, radius) {
  const inMain = x >= radius && x < size - radius || y >= radius && y < size - radius;
  if (x >= radius && x < size - radius && y >= 0 && y < size) return true;
  if (y >= radius && y < size - radius && x >= 0 && x < size) return true;
  const corners = [[radius, radius], [size - radius, radius], [radius, size - radius], [size - radius, size - radius]];
  return corners.some(([cx, cy]) => (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) || inMain;
}

function png(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 64;
  const set = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = a;
  };
  const fillCircle = (cx, cy, rad, color) => {
    const r = rad * scale;
    const ccx = cx * scale;
    const ccy = cy * scale;
    for (let y = Math.floor(ccy - r); y <= ccy + r; y += 1) {
      for (let x = Math.floor(ccx - r); x <= ccx + r; x += 1) {
        if ((x - ccx) ** 2 + (y - ccy) ** 2 <= r * r) set(x, y, ...color);
      }
    }
  };
  const radius = 14 * scale;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (inRoundRect(x + 0.5, y + 0.5, size, radius)) set(x, y, 255, 106, 61);
    }
  }
  fillCircle(32, 36, 16, [255, 244, 234]);
  fillCircle(26, 35, 2.3, [42, 19, 14]);
  fillCircle(38, 35, 2.3, [42, 19, 14]);
  for (let t = 0; t <= 1; t += 0.02) {
    const x = (29 + (35 - 29) * t) * scale;
    const y = (41 + Math.sin(t * Math.PI) * 2.2) * scale;
    fillCircle(x / scale, y / scale, 0.7, [42, 19, 14]);
  }
  // 两只耳朵
  for (const [x0, y0, x1, y1, x2, y2] of [
    [16, 28, 22, 12, 30, 26],
    [48, 28, 42, 12, 34, 26],
  ]) {
    const ax = x0 * scale;
    const ay = y0 * scale;
    const bx = x1 * scale;
    const by = y1 * scale;
    const cx = x2 * scale;
    const cy = y2 * scale;
    const minX = Math.floor(Math.min(ax, bx, cx));
    const maxX = Math.ceil(Math.max(ax, bx, cx));
    const minY = Math.floor(Math.min(ay, by, cy));
    const maxY = Math.ceil(Math.max(ay, by, cy));
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
        const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
        const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
        const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
        const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
        if (!(hasNeg && hasPos)) set(x, y, 42, 19, 14);
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon-192.png'), png(192));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), png(512));
console.log('已生成图标');
