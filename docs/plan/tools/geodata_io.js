// GEODATA IO (L2SG-2026-12-04): one place that loads a geodata region for geopath.js / geopath_fast.js.
// Tester Vykaax 2026-12-04 (L2Swarm 3.14.0): "Height maps are no longer loading correctly ... every place I click it thinks there is a wall".
// Cause: L2Swarm 3.14.0 ships its own geodata format (.l2sg, package geodata-h5 1.0.3) and no longer the L2J .l2j files we read.
// This module returns a region as an L2J-layout Buffer whatever is on disk: Geodata/<rx>_<ry>.l2j when present (L2Swarm <= 3.13),
// else Geodata/<rx>_<ry>.l2sg converted in memory. So the path finder, walls, floor maps and 3D view keep their one parser.
// Checked 2026-12-04: all 203 regions of geodata-h5 1.0.3 decode to exactly the cells of the 3.12.7 .l2j files (851,443,712 cells, 0 differences).
//
// L2SG layout (reverse-read from the files and verified against .l2j, little-endian):
//   header 32 bytes: "L2SG" | u32 version (1) | u8 rx | u8 ry | u16 0 | u32 data size | u32 CRC-32 of every byte after the header
//                    | u32 size of the matching .l2j | 8 x 0
//   block table: 65536 x u32 (blockX outer, blockY inner, as .l2j). top 2 bits = type, low 30 bits:
//     type 0 FLAT       : low 16 bits = int16 height (every direction open)
//     type 1 COMPLEX    : offset into the data area -> int16 base (x 8 = height) | u8 bits | u8 hasNswe
//                         | 64 x <bits> height steps (x 8, LSB-first bit packing) | if hasNswe: 64 x 4-bit NSWE (else 15)
//     type 2 MULTILAYER : offset -> int16 base | u8 bits | u8 hasNswe | 64 x u8 layer count
//                         | sum(count) x <bits> height steps | if hasNswe: sum(count) x 4-bit NSWE; layers in .l2j order
//   data area follows the table. Blocks with the same content share one offset.
'use strict';
const fs = require('fs'), path = require('path');

const HDR = 32, TABLE = 65536 * 4;
let CRC_T = null;
function crc32(buf) {
  try { const z = require('zlib'); if (typeof z.crc32 === 'function') return z.crc32(buf) >>> 0; } catch (e) { /* older node: table below */ }
  if (!CRC_T) { CRC_T = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c; } }
  let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
/** packed value of <bits> bits at bit index k (LSB-first) starting at byte o; bits <= 24 */
function bitsAt(buf, o, k, bits) {
  if (!bits) return 0;
  const p = o + (k >> 3), s = k & 7;
  const w = (buf[p] | ((buf[p + 1] || 0) << 8) | ((buf[p + 2] || 0) << 16) | ((buf[p + 3] || 0) << 24)) >>> 0;
  return (w >>> s) & ((1 << bits) - 1);
}
/** an .l2sg file's bytes -> the same region in L2J .l2j layout (throws on a bad magic / version / size / CRC) */
function l2sgToL2j(sg, key = '?') {
  if (sg.length < HDR + TABLE || sg.toString('ascii', 0, 4) !== 'L2SG') throw new Error(`${key}.l2sg: not an L2SG file`);
  const ver = sg.readUInt32LE(4);
  if (ver !== 1) throw new Error(`${key}.l2sg: unknown L2SG version ${ver}`);
  const dataSize = sg.readUInt32LE(12);
  if (HDR + TABLE + dataSize !== sg.length) throw new Error(`${key}.l2sg: size ${sg.length} does not match its header (${HDR + TABLE + dataSize})`);
  if (crc32(sg.subarray(HDR)) !== sg.readUInt32LE(16)) throw new Error(`${key}.l2sg: CRC-32 check failed (damaged file)`);
  const D = HDR + TABLE, hint = sg.readUInt32LE(20);
  let out = Buffer.allocUnsafe(hint > 0 && hint < 64 * 1024 * 1024 ? hint : 4 * 1024 * 1024), w = 0;
  const need = (n) => { if (w + n <= out.length) return; const o2 = Buffer.allocUnsafe(Math.max(out.length * 2, w + n)); out.copy(o2, 0, 0, w); out = o2; };
  const cell = (h, nswe) => { out.writeInt16LE(((h << 1) | nswe) << 16 >> 16, w); w += 2; };
  for (let b = 0; b < 65536; b++) {
    const e = sg.readUInt32LE(HDR + b * 4), ty = e >>> 30;
    if (ty === 0) { need(3); out[w++] = 0; out.writeInt16LE((e & 0xffff) << 16 >> 16, w); w += 2; continue; }
    const o = D + (e & 0x3fffffff);
    if (o + 4 > sg.length) throw new Error(`${key}.l2sg: block ${b} points outside the file`);
    const base = sg.readInt16LE(o) * 8, bits = sg[o + 2], hasN = sg[o + 3];
    if (bits > 16) throw new Error(`${key}.l2sg: block ${b} has ${bits} height bits`);
    if (ty === 1) {
      const hO = o + 4, nO = hO + Math.ceil(64 * bits / 8);
      need(129); out[w++] = 1;
      for (let c = 0; c < 64; c++) cell(base + bitsAt(sg, hO, c * bits, bits) * 8, hasN ? bitsAt(sg, nO, c * 4, 4) : 15);
    } else if (ty === 2) {
      let total = 0; for (let c = 0; c < 64; c++) total += sg[o + 4 + c];
      const hO = o + 68, nO = hO + Math.ceil(total * bits / 8);
      need(1 + 64 + total * 2); out[w++] = 2;
      let k = 0;
      for (let c = 0; c < 64; c++) {
        const n = sg[o + 4 + c]; out[w++] = n;
        for (let i = 0; i < n; i++, k++) cell(base + bitsAt(sg, hO, k * bits, bits) * 8, hasN ? bitsAt(sg, nO, k * 4, 4) : 15);
      }
    } else throw new Error(`${key}.l2sg: block ${b} has unknown type ${ty}`);
  }
  return out.subarray(0, w);
}
/** region rx_ry in .l2j layout from dir: the .l2j file when present, else the .l2sg converted; null = no geodata for that region */
function regionBuffer(dir, rx, ry) {
  const key = rx + '_' + ry, fj = path.join(dir, key + '.l2j');
  if (fs.existsSync(fj)) return fs.readFileSync(fj);
  const fs2 = path.join(dir, key + '.l2sg');
  if (fs.existsSync(fs2)) return l2sgToL2j(fs.readFileSync(fs2), key);
  return null;
}
/** which format a geodata folder holds: 'l2j' | 'l2sg' | 'both' | 'none' (for status lines and logs) */
function folderFormat(dir) {
  let j = false, s = false;
  try { for (const f of fs.readdirSync(dir)) { if (/^\d+_\d+\.l2j$/i.test(f)) j = true; else if (/^\d+_\d+\.l2sg$/i.test(f)) s = true; if (j && s) break; } } catch (e) { return 'none'; }
  return j && s ? 'both' : j ? 'l2j' : s ? 'l2sg' : 'none';
}
module.exports = { regionBuffer, l2sgToL2j, folderFormat, crc32 };
