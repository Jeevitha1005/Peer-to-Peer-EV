// Tiny dependency-free PNG generator for demo seed photos and the listing reproduction script.
// No "server-only": tsx runs it. Produces a soft two-tone gradient with stripes (clearly a placeholder).
import { deflateSync } from "node:zlib";

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

type Rgb = [number, number, number];

export function placeholderPng(width: number, height: number, top: Rgb, bottom: Rgb): Buffer {
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const t = y / Math.max(1, height - 1);
    const stripe = Math.floor(y / Math.max(1, Math.round(height / 12))) % 2 === 0 ? 1 : 0.94;
    raw[y * row] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const o = y * row + 1 + x * 3;
      for (let ch = 0; ch < 3; ch++) raw[o + ch] = Math.round((top[ch]! * (1 - t) + bottom[ch]! * t) * stripe);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Building = slate/sky, charger = emerald, so the two kinds are easy to tell apart. */
export const PLACEHOLDER_COLORS = {
  BUILDING: { top: [148, 163, 184] as Rgb, bottom: [56, 189, 248] as Rgb },
  CHARGER: { top: [16, 185, 129] as Rgb, bottom: [5, 150, 105] as Rgb },
} as const;
