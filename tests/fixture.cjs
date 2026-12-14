'use strict';
const { deflateSync } = require('node:zlib');

// Synthetic two-tone strip; every byte is generated locally (no file metadata).
function stripePng() {
  function chunk(type, data) {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    let crc = 0xffffffff;
    for (const byte of body) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    const box = Buffer.alloc(body.length + 8);
    box.writeUInt32BE(data.length); body.copy(box, 4);
    box.writeUInt32BE((~crc) >>> 0, box.length - 4);
    return box;
  }
  const width = 96, height = 12;
  const hdr = Buffer.alloc(13); hdr.writeUInt32BE(width); hdr.writeUInt32BE(height, 4);
  hdr[8] = 8; hdr[9] = 2; // RGB, 8 bits/component
  const scan = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = (width * 3 + 1) * y + 1 + x * 3;
      (x < width / 2 ? [54, 108, 122] : [235, 159, 79]).forEach((b, i) => { scan[p + i] = b; });
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', hdr),
    chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]);
}
const src = 'data:image/png;base64,' + stripePng().toString('base64');
module.exports = { stripePng, src };
