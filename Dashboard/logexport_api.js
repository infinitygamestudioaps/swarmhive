// LOGEXPORT-2026-12-12 (pages.md #/pc LOGEXPORT; LuckyStrikz 2026-12-10 02:11: "a way for testers to export / send logs" - he wanted to send
// his runner file; owner: "Good idea, I will do that right away"). PC page -> "Send logs to the SwarmHive team": one zip of the recent logs.
//   GET  /api/logexport            -> { chars: [...], files: [ { name, size, at } ] }   (earlier zips in Logs/export)
//   POST /api/logexport {hours, chars?: [names], note?} -> builds Logs/export/hivelogs_<stamp>.zip -> { ok, name, size, count, cut, skipped }
//   GET  /api/logexport/file?name= -> the zip (download)
// Privacy: NEVER Settings/*.xml (passwords), key.txt, swarm.config.json, or any file whose name says key / password / secret / token / cred.
// Only files straight inside Logs/ that changed in the chosen hours; a big log is cut to its last 4 MB; 60 MB in all. A README.txt in the
// zip lists every file and every cut. Nothing is sent anywhere: the tester attaches the zip himself.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');

// LOGEXPORT-PURE-BEGIN
const LOGX = { exts: /\.(log|json|txt|html)$/i, secret: /key|passw|secret|token|cred/i, maxFile: 4 * 1024 * 1024, maxAll: 60 * 1024 * 1024, hours: [1, 6, 24, 72, 168] };
/** which Logs/ files go into the zip. entries = [{ name, size, mtime }] (straight inside Logs/), o = { hours, now, chars: [wanted], allChars: [every character] }
 *  -> { take: [{ name, size, cut }], skipped: [{ name, why }] }; newest first; a file named after a character that was not chosen stays out */
function pickFiles(entries, o) {
  const c = o || {}, hours = LOGX.hours.includes(Number(c.hours)) ? Number(c.hours) : 24, since = Number(c.now || 0) - hours * 3600000;
  const want = (c.chars || []).map(s => String(s).toLowerCase()).filter(Boolean), all = (c.allChars || []).map(s => String(s).toLowerCase()).filter(s => s.length >= 3);
  const take = [], skipped = []; let total = 0;
  [...(entries || [])].sort((a, b) => Number(b.mtime) - Number(a.mtime)).forEach(e => {
    const n = String(e.name || ''), ln = n.toLowerCase();
    if (!LOGX.exts.test(n)) return;
    if (Number(e.mtime) < since) return;
    if (want.length) { const who = all.filter(ch => ln.includes(ch)); if (who.length && !who.some(ch => want.includes(ch))) return; }
    if (LOGX.secret.test(n)) { skipped.push({ name: n, why: 'private (name)', priv: true }); return; }
    const size = Math.min(Number(e.size) || 0, LOGX.maxFile), cut = (Number(e.size) || 0) > LOGX.maxFile;
    if (total + size > LOGX.maxAll) { skipped.push({ name: n, why: 'over 60 MB in all' }); return; }
    total += size; take.push({ name: n, size, cut });
  });
  return { take, skipped, hours };
}
/** a zip file name we made ourselves (download guard) */
function okZipName(n) { return /^hivelogs_\d{8}_\d{6}\.zip$/.test(String(n || '')); }
// LOGEXPORT-PURE-END

// --- a small zip writer (deflate; no extra packages) ---
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files) {   // files = [{ name, data: Buffer, mtime: Date }]
  const parts = [], central = []; let off = 0;
  for (const f of files) {
    const nameB = Buffer.from(f.name, 'utf8'), comp = zlib.deflateRawSync(f.data), crc = crc32(f.data), d = f.mtime || new Date();
    const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt16LE(tm, 10); lh.writeUInt16LE(dt, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(f.data.length, 22); lh.writeUInt16LE(nameB.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nameB, comp);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt16LE(tm, 12); ch.writeUInt16LE(dt, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(f.data.length, 24); ch.writeUInt16LE(nameB.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, nameB);
    off += 30 + nameB.length + comp.length;
  }
  const cen = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cen.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cen, end]);
}
function readTail(file, max) {
  const st = fs.statSync(file); if (st.size <= max) return fs.readFileSync(file);
  const fd = fs.openSync(file, 'r'); try { const b = Buffer.alloc(max); fs.readSync(fd, b, 0, max, st.size - max); return Buffer.concat([Buffer.from(`[... cut: only the last ${Math.round(max / 1048576)} MB of ${Math.round(st.size / 1048576)} MB ...]\r\n`), b]); } finally { fs.closeSync(fd); }
}
function allChars(ROOT) { try { const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'swarm.config.json'), 'utf8').replace(/^﻿/, '')); return (c.accounts || []).map(a => a.character || a.name).filter(Boolean).sort(); } catch (e) { return []; } }
function stamp(d) { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; }

async function handle(req, res, url, ctx) {
  if (!/^\/api\/logexport(\/file)?$/.test(url.pathname)) return false;
  if (!ctx.allowed(req, url)) { ctx.send(res, 401, 'text/plain; charset=utf-8', 'Access denied'); return true; }
  const LOGS = ctx.LOGS, OUT = path.join(LOGS, 'export');
  if (url.pathname === '/api/logexport/file') {
    const n = url.searchParams.get('name') || '';
    if (!okZipName(n) || !fs.existsSync(path.join(OUT, n))) { ctx.send(res, 404, 'text/plain; charset=utf-8', 'No such log file'); return true; }
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${n}"`, 'Cache-Control': 'no-store' });
    fs.createReadStream(path.join(OUT, n)).pipe(res); return true;
  }
  if (req.method === 'GET') {
    let files = []; try { files = fs.readdirSync(OUT).filter(okZipName).map(n => { const s = fs.statSync(path.join(OUT, n)); return { name: n, size: s.size, at: s.mtimeMs }; }).sort((a, b) => b.at - a.at).slice(0, 10); } catch (e) { }
    ctx.json(res, 200, { chars: allChars(ctx.ROOT), hours: LOGX.hours, files }); return true;
  }
  if (req.method !== 'POST') return false;
  let b = {}; try { b = await ctx.body(req); } catch (e) { }
  const entries = []; try { fs.readdirSync(LOGS, { withFileTypes: true }).forEach(d => { if (!d.isFile()) return; try { const s = fs.statSync(path.join(LOGS, d.name)); entries.push({ name: d.name, size: s.size, mtime: s.mtimeMs }); } catch (e) { } }); } catch (e) { }
  const pick = pickFiles(entries, { hours: b.hours, now: Date.now(), chars: Array.isArray(b.chars) ? b.chars : [], allChars: allChars(ctx.ROOT) });
  const files = [], read = [];
  for (const f of pick.take) { try { const p = path.join(LOGS, f.name); files.push({ name: 'Logs/' + f.name, data: readTail(p, LOGX.maxFile), mtime: fs.statSync(p).mtime }); read.push(f); } catch (e) { pick.skipped.push({ name: f.name, why: 'could not read (' + e.code + ')' }); } }
  const readme = [`SwarmHive log export ${new Date().toISOString()}`, `Last ${pick.hours} h` + ((b.chars || []).length ? `, characters: ${(b.chars || []).join(', ')}` : ', all characters'),
    b.note ? `Note: ${String(b.note).slice(0, 2000)}` : '', '', `Files (${read.length}):`, ...read.map(f => `  ${f.name}  ${Math.round(f.size / 1024)} KB${f.cut ? '  (cut to the last 4 MB)' : ''}`),
    pick.skipped.length ? '' : null, ...(pick.skipped.some(s => s.priv) ? [`Left out as private: ${pick.skipped.filter(s => s.priv).length} file(s) whose name says key / password / secret / token / cred`] : []), ...(pick.skipped.some(s => !s.priv) ? ['Left out:', ...pick.skipped.filter(s => !s.priv).map(s => `  ${s.name}: ${s.why}`)] : []), '', 'Never included: Settings/*.xml (passwords), key.txt, swarm.config.json.'].filter(x => x !== null).join('\r\n');
  files.unshift({ name: 'README.txt', data: Buffer.from(readme, 'utf8'), mtime: new Date() });
  try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) { }
  const name = `hivelogs_${stamp(new Date())}.zip`, zip = makeZip(files);
  fs.writeFileSync(path.join(OUT, name), zip);
  // keep the last 10 zips
  try { fs.readdirSync(OUT).filter(okZipName).sort().reverse().slice(10).forEach(n => { try { fs.unlinkSync(path.join(OUT, n)); } catch (e) { } }); } catch (e) { }
  ctx.json(res, 200, { ok: true, name, size: zip.length, count: read.length, cut: read.filter(f => f.cut).length, skipped: pick.skipped.length });
  return true;
}
module.exports = { handle, pickFiles, okZipName, makeZip, crc32, LOGX };
