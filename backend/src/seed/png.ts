import { deflateSync } from 'zlib';

/** CRC32 for PNG chunks */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/**
 * A small real PNG (gradient between two colours with a diagonal band), so seeded photos,
 * logos and post images are valid images without shipping binary files in the repo.
 */
export function makePng(width: number, height: number, from: [number, number, number], to: [number, number, number]): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    row[0] = 0; // no filter
    for (let x = 0; x < width; x++) {
      const t = (x + y) / (width + height);
      const band = Math.abs(((x - y + height) % 80) - 40) < 6 ? 30 : 0;
      for (let c = 0; c < 3; c++) {
        row[1 + x * 3 + c] = Math.min(255, Math.round(from[c] + (to[c] - from[c]) * t) + band);
      }
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const PALETTE: [number, number, number][] = [
  [14, 45, 92], [200, 70, 60], [222, 170, 80], [40, 120, 110], [90, 60, 140], [30, 90, 170], [180, 120, 60],
];

/** An UploadedImage-shaped object, like multer gives the services */
export function image(name: string, seed = 0, width = 480, height = 320) {
  const a = PALETTE[seed % PALETTE.length];
  const b = PALETTE[(seed + 3) % PALETTE.length];
  const buffer = makePng(width, height, a, b);
  return { originalname: `${name}.png`, mimetype: 'image/png', size: buffer.length, buffer };
}
