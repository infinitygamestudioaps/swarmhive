// test_l2sg.js - walls.md R15 L2SG (tester Vykaax 2026-12-04, L2Swarm 3.14.0: "Height maps are no longer loading correctly. AL is showing the
// mountain instead of the internal caves, Cruma only shows the marsh" + "every place I click it thinks there is a wall").
// L2Swarm 3.14.0 ships geodata as .l2sg (no .l2j any more); geopath.js / geopath_fast.js read only .l2j -> no geodata = every leg a wall, and the
// floor-map draw saved an EMPTY index that was never redrawn. Checks: the .l2sg reader (geodata_io.js) against an independent encoder, damaged /
// foreign files refused, .l2j preferred, geopath + geopath_fast on an .l2sg-only folder, the floor-map index rules, and (when the real
// geodata-h5 package and our .l2j are both on this PC) real regions cell for cell.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const IO = require('./geodata_io');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };

// ---------- an independent L2SG encoder (from the layout in geodata_io.js's header) + a synthetic .l2j region ----------
let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
function synthRegion() {                    // -> { l2j: Buffer, cells: [64 blocks... flattened] }
  const parts = [];
  for (let b = 0; b < 65536; b++) {
    const kind = b < 200 ? (b % 3) : 0;      // the first 200 blocks mixed, the rest flat
    if (kind === 0) { const B = Buffer.alloc(3); B[0] = 0; B.writeInt16LE(-4000 + (b % 50) * 8, 1); parts.push(B); }
    else if (kind === 1) {
      const B = Buffer.alloc(129); B[0] = 1; const base = -3000 + rnd(40) * 8;
      for (let c = 0; c < 64; c++) { const h = base + rnd(b % 7 === 0 ? 400 : 6) * 8, n = b % 5 === 0 ? rnd(16) : 15; B.writeInt16LE(((h << 1) | n) << 16 >> 16, 1 + c * 2); }
      parts.push(B);
    } else {
      const cells = []; let len = 1;
      for (let c = 0; c < 64; c++) { const n = 1 + rnd(3); const L = []; let h = 2000 + rnd(30) * 8; for (let i = 0; i < n; i++) { L.push({ h, n: b % 4 === 0 ? 15 : rnd(16) }); h -= 200 + rnd(20) * 8; } cells.push(L); len += 1 + n * 2; }
      const B = Buffer.alloc(len); B[0] = 2; let p = 1;
      cells.forEach(L => { B[p++] = L.length; L.forEach(x => { B.writeInt16LE(((x.h << 1) | x.n) << 16 >> 16, p); p += 2; }); });
      parts.push(B);
    }
  }
  return Buffer.concat(parts);
}
function encodeL2sg(lj, rx, ry) {
  const table = Buffer.alloc(65536 * 4), data = []; let dlen = 0, p = 0;
  const pack = (vals, bits) => { const out = Buffer.alloc(Math.ceil(vals.length * bits / 8)); let k = 0; vals.forEach(v => { for (let i = 0; i < bits; i++, k++) if (v & (1 << i)) out[k >> 3] |= 1 << (k & 7); }); return out; };
  for (let b = 0; b < 65536; b++) {
    const ty = lj[p++];
    if (ty === 0) { const h = lj.readInt16LE(p); p += 2; table.writeUInt32LE((h & 0xffff) >>> 0, b * 4); continue; }
    let counts = null, cells = [];
    if (ty === 1) { for (let c = 0; c < 64; c++) { const v = lj.readInt16LE(p); p += 2; cells.push({ h: (v & ~15) >> 1, n: v & 15 }); } }
    else { counts = []; for (let c = 0; c < 64; c++) { const n = lj[p++]; counts.push(n); for (let i = 0; i < n; i++) { const v = lj.readInt16LE(p); p += 2; cells.push({ h: (v & ~15) >> 1, n: v & 15 }); } } }
    const min = Math.min(...cells.map(x => x.h)), range = (Math.max(...cells.map(x => x.h)) - min) / 8;
    const bits = range ? Math.ceil(Math.log2(range + 1)) : 0, hasN = cells.some(x => x.n !== 15) ? 1 : 0;
    const head = Buffer.alloc(4); head.writeInt16LE(min / 8, 0); head[2] = bits; head[3] = hasN;
    const body = [head]; if (counts) body.push(Buffer.from(counts));
    body.push(pack(cells.map(x => (x.h - min) / 8), bits)); if (hasN) body.push(pack(cells.map(x => x.n), 4));
    const blk = Buffer.concat(body);
    table.writeUInt32LE(((ty << 30) | dlen) >>> 0, b * 4); data.push(blk); dlen += blk.length;
  }
  const after = Buffer.concat([table, ...data]), hdr = Buffer.alloc(32);
  hdr.write('L2SG', 0, 'ascii'); hdr.writeUInt32LE(1, 4); hdr[8] = rx; hdr[9] = ry; hdr.writeUInt32LE(dlen, 12); hdr.writeUInt32LE(IO.crc32(after), 16); hdr.writeUInt32LE(lj.length, 20);
  return Buffer.concat([hdr, after]);
}
function cellsOf(lj) {                       // l2j buffer -> flat list of "h/n" strings per cell (layout-independent comparison)
  const out = []; let p = 0;
  for (let b = 0; b < 65536; b++) {
    const ty = lj[p++];
    if (ty === 0) { const h = lj.readInt16LE(p); p += 2; for (let c = 0; c < 64; c++) out.push(h + '/15'); }
    else if (ty === 1) { for (let c = 0; c < 64; c++) { const v = lj.readInt16LE(p); p += 2; out.push(((v & ~15) >> 1) + '/' + (v & 15)); } }
    else { for (let c = 0; c < 64; c++) { const n = lj[p++]; const L = []; for (let i = 0; i < n; i++) { const v = lj.readInt16LE(p); p += 2; L.push(((v & ~15) >> 1) + '/' + (v & 15)); } out.push(L.join(',')); } }
  }
  return out;
}

const LJ = synthRegion(), SG = encodeL2sg(LJ, 20, 22);
const back = IO.l2sgToL2j(SG, '20_22');
t('L2SG: a synthetic region (flat, complex with walls / tall steps, multilayer) decodes to the same .l2j bytes', back.equals(LJ));
t('L2SG: ... and the same cells', cellsOf(back).join(';') === cellsOf(LJ).join(';'));
{ const D = Buffer.from(SG); D[40000] ^= 4; let e = ''; try { IO.l2sgToL2j(D, 'x'); } catch (x) { e = x.message; } t('L2SG: a damaged file is refused (CRC-32), never read as walls', /CRC-32/.test(e)); }
{ const D = Buffer.from(SG); D.write('L2SX', 0, 'ascii'); let e = ''; try { IO.l2sgToL2j(D, 'x'); } catch (x) { e = x.message; } t('L2SG: a foreign file is refused (magic)', /not an L2SG file/.test(e)); }
{ const D = Buffer.from(SG); D.writeUInt32LE(2, 4); let e = ''; try { IO.l2sgToL2j(D, 'x'); } catch (x) { e = x.message; } t('L2SG: an unknown version is refused by name', /unknown L2SG version 2/.test(e)); }
{ let e = ''; try { IO.l2sgToL2j(SG.subarray(0, SG.length - 5), 'x'); } catch (x) { e = x.message; } t('L2SG: a cut-off file is refused (size)', /does not match its header/.test(e)); }

// ---------- folder rules: .l2j first, else .l2sg, else null ----------
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'l2sg_'));
const onlySg = path.join(TMP, 'sg'), both = path.join(TMP, 'both'), none = path.join(TMP, 'none');
[onlySg, both, none].forEach(d => fs.mkdirSync(d));
fs.writeFileSync(path.join(onlySg, '20_22.l2sg'), SG);
fs.writeFileSync(path.join(both, '20_22.l2sg'), Buffer.from('L2SG garbage'));   // would throw if it were read
fs.writeFileSync(path.join(both, '20_22.l2j'), LJ);
t('L2SG: an .l2sg-only folder (L2Swarm 3.14) gives the region', (IO.regionBuffer(onlySg, 20, 22) || Buffer.alloc(0)).equals(LJ));
t('L2SG: .l2j wins when both are there (L2Swarm <= 3.13 data untouched)', (IO.regionBuffer(both, 20, 22) || Buffer.alloc(0)).equals(LJ));
t('L2SG: no file = null (outside the world), not an error', IO.regionBuffer(none, 20, 22) === null);
t('L2SG: folderFormat names what is installed', IO.folderFormat(onlySg) === 'l2sg' && IO.folderFormat(both) === 'both' && IO.folderFormat(none) === 'none');

// ---------- geopath + geopath_fast on an .l2sg-only folder: same answers as on .l2j ----------
const probe = `const gp=require(${JSON.stringify(path.join(__dirname, 'geopath.js'))}),gf=require(${JSON.stringify(path.join(__dirname, 'geopath_fast.js'))});
const o=[];for(let i=0;i<300;i++){const gx=(20-11)*2048+(i*37)%2048,gy=(22-10)*2048+(i*53)%2048;const L=gp.layers(gx,gy);o.push(L?L.map(l=>l.h+'/'+l.nswe).join(','):'-');}
const wx=gp.toWorldX((20-11)*2048+8),wy=gp.toWorldY((22-10)*2048+1200);const A={x:wx,y:wy,z:-3900},B={x:wx+3000,y:wy+900,z:-3900};
o.push(String(gp.lineClear(A,B)));const r=gp.findPath(A,B,{maxMs:5000,noLearned:true,swim:false});o.push(r.ok+':'+(r.points||[]).length);
const f=gf.findPath(A,B,{maxMs:5000,noLearned:true,swim:false});o.push(f.ok+':'+(f.points||[]).length);process.stdout.write(o.join('|'));`;
const run = (dir) => cp.execFileSync(process.execPath, ['-e', probe], { env: Object.assign({}, process.env, { GEO_DIR: dir, GEO_BLOCKED: path.join(TMP, 'none.json') }), encoding: 'utf8' });
const ljDir = path.join(TMP, 'lj'); fs.mkdirSync(ljDir); fs.writeFileSync(path.join(ljDir, '20_22.l2j'), LJ);
const rSg = run(onlySg), rLj = run(ljDir);
t('L2SG: geopath heights, walls, a path and the fast path finder give the same answers on .l2sg as on .l2j', rSg === rLj && rSg.split('|').length === 303);
t('L2SG: ... and there IS geodata (the old reader saw none and called every leg a wall)', !rSg.split('|').slice(0, 300).includes('-'));

// ---------- floor maps: an empty index is redrawn; floor_maps never writes an empty one ----------
const FM = require('./floor_maps');
const idx = (j) => { const f = path.join(TMP, 'idx_' + Math.random().toString(36).slice(2) + '.json'); if (j !== undefined) fs.writeFileSync(f, j); return f; };
t('L2SG: floor-map index {} (the 3.14 first draw) = draw again', FM.floorIndexEmpty(idx('{}')) === true);
t('L2SG: floor-map index missing / broken = draw again', FM.floorIndexEmpty(idx()) === true && FM.floorIndexEmpty(idx('{oops')) === true);
t('L2SG: floor-map index with a drawn floor = kept', FM.floorIndexEmpty(idx(JSON.stringify({ 'Cruma Tower': { 0: { f: 'cruma_0.png', x: 1, y: 2, w: 3, h: 4 } } }))) === false);
const FMS = fs.readFileSync(path.join(__dirname, 'floor_maps.js'), 'utf8');
t('L2SG: floor_maps.js never saves an empty index (no geodata read = retry next start)', /if \(!Object\.keys\(idx\)\.length\) \{[^\n]*index NOT written[^\n]*return; \}\s*\n\s*fs\.writeFileSync\(idxFile/.test(FMS));
const SRV = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Dashboard', 'server.js'), 'utf8');
t('L2SG: the dashboard redraws when the index lists no floor (DUNMAPBG + floorIndexEmpty)', /if \(fs\.existsSync\(idx\) && !require\(tool\)\.floorIndexEmpty\(idx\)\) return;/.test(SRV) && !/if \(fs\.existsSync\(idx\) \|\| !fs\.existsSync\(tool\)/.test(SRV));
['geopath.js', 'geopath_fast.js'].forEach(f => { const S = fs.readFileSync(path.join(__dirname, f), 'utf8');
  t(`L2SG: ${f} loads regions through geodata_io (no own .l2j-only open)`, /regionBuffer\(GEO_DIR, rx, ry\)/.test(S) && !/path\.join\(GEO_DIR,[^)]*'\.l2j'\)/.test(S)); });

// ---------- real data (only where both the geodata-h5 package and the old .l2j are on this PC) ----------
const REAL_SG = process.env.L2SG_DIR || 'C:/L2/l2sg_test/Geodata', REAL_LJ = path.join(__dirname, '..', '..', '..', 'Geodata');
if (fs.existsSync(path.join(REAL_SG, '12_24.l2sg')) && fs.existsSync(path.join(REAL_LJ, '12_24.l2j'))) {
  ['12_24', '20_22', '17_25'].forEach(k => {          // Cruma / Dion (multilayer tower), Antharas area, Giran
    const a = path.join(REAL_SG, k + '.l2sg'), b = path.join(REAL_LJ, k + '.l2j'); if (!fs.existsSync(a) || !fs.existsSync(b)) return;
    t(`L2SG: real region ${k} from geodata-h5 1.0.3 = the 3.12.7 .l2j cell for cell`, cellsOf(IO.l2sgToL2j(fs.readFileSync(a), k)).join(';') === cellsOf(fs.readFileSync(b)).join(';'));
  });
} else console.log('skip real-data checks (geodata-h5 package or .l2j not on this PC)');

try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { }
console.log(`l2sg: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
