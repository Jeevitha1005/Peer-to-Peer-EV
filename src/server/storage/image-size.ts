// Pure image header parsing (no "server-only", so scripts can use it). Reads width/height without decoding pixels.

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

/** Check the real file signature, not just the browser-supplied type. */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 4).toString("hex") === "89504e47") return "image/png";
  if (b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

/**
 * Removes EXIF (incl. GPS), XMP and comments without re-encoding pixels: JPEG APP1/APP3–13/APP15 + COM segments,
 * PNG eXIf/tEXt/iTXt/zTXt/tIME chunks, WebP EXIF/XMP chunks (and their VP8X flags). Callers have already checked the type.
 */
export function stripImageMetadata(bytes: Buffer, type: ImageType): Buffer {
  if (type === "image/jpeg") {
    const out: Buffer[] = [bytes.subarray(0, 2)];
    let i = 2;
    while (i + 4 <= bytes.length && bytes[i] === 0xff) {
      const marker = bytes[i + 1]!;
      if (marker === 0xda) break; // start of scan: the rest is image data
      const len = bytes.readUInt16BE(i + 2);
      // Drop APP1 (EXIF/GPS, XMP), APP3–APP13, APP15 and comments; keep APP2 (ICC colour profile) and APP14 (Adobe colour transform).
      const isMeta = (marker >= 0xe1 && marker <= 0xef && marker !== 0xe2 && marker !== 0xee) || marker === 0xfe;
      if (!isMeta) out.push(bytes.subarray(i, i + 2 + len));
      i += 2 + len;
    }
    out.push(bytes.subarray(i));
    return Buffer.concat(out);
  }

  if (type === "image/png") {
    const DROP = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);
    const out: Buffer[] = [bytes.subarray(0, 8)];
    let i = 8;
    while (i + 12 <= bytes.length) {
      const len = bytes.readUInt32BE(i);
      const chunkType = bytes.subarray(i + 4, i + 8).toString("ascii");
      const end = i + 12 + len;
      if (!DROP.has(chunkType)) out.push(bytes.subarray(i, end));
      i = end;
      if (chunkType === "IEND") break;
    }
    return Buffer.concat(out);
  }

  // WebP: RIFF header, then chunks (fourcc, LE size, data, pad to even).
  const out: Buffer[] = [];
  let i = 12;
  let vp8x: Buffer | null = null;
  while (i + 8 <= bytes.length) {
    const fourcc = bytes.subarray(i, i + 4).toString("ascii");
    const size = bytes.readUInt32LE(i + 4);
    const end = i + 8 + size + (size % 2);
    const chunk = Buffer.from(bytes.subarray(i, Math.min(end, bytes.length)));
    if (fourcc === "VP8X") vp8x = chunk;
    if (fourcc !== "EXIF" && fourcc !== "XMP ") out.push(chunk);
    i = end;
  }
  if (vp8x && vp8x.length > 8) vp8x[8] = vp8x[8]! & ~0x0c; // clear the EXIF (0x08) and XMP (0x04) flags
  const body = Buffer.concat(out);
  const header = Buffer.from(bytes.subarray(0, 12));
  header.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([header, body]);
}

export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = sniffImageType(b);
  if (type === "image/png" && b.length >= 24) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };

  if (type === "image/jpeg") {
    // Walk the markers to the first start-of-frame (SOF0–SOF15, except DHT/JPG/DAC).
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1]!;
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
    return null;
  }

  if (type === "image/webp" && b.length >= 30) {
    const chunk = b.subarray(12, 16).toString("ascii");
    if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  }
  return null;
}
