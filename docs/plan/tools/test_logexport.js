// LOGEXPORT 2026-12-12 (pages.md #/pc LOGEXPORT; LuckyStrikz: "a way for testers to export / send logs").
// Guards: the file pick (hours, characters, private names never, 4 MB cut, 60 MB cap), the download name guard, a real zip that opens again
// (every entry inflates to its own bytes and CRC), the key check, the page wiring. Runs in a temp folder: never the real Logs.
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..', '..');
const X = require(path.join(ROOT, 'Dashboard', 'logexport_api.js'));
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const NOW = Date.parse('2026-12-12T12:00:00Z'), H = 3600000;
const E = [
  { name: 'LOG.log', size: 1000, mtime: NOW - H },
  { name: 'swarm_errors.log', size: 2000, mtime: NOW - 2 * H },
  { name: 'runner_Dagger1.log', size: 3000, mtime: NOW - H },
  { name: 'activity_Tank1.json', size: 100, mtime: NOW - H },
  { name: 'old.log', size: 100, mtime: NOW - 48 * H },
  { name: 'api_key_backup.txt', size: 10, mtime: NOW - H },
  { name: 'passwords.json', size: 10, mtime: NOW - H },
  { name: 'big.log', size: 9 * 1024 * 1024, mtime: NOW - H },
  { name: 'shot.png', size: 10, mtime: NOW - H },
];
const all = ['Dagger1', 'Tank1'];
const p24 = X.pickFiles(E, { hours: 24, now: NOW, allChars: all }), n24 = p24.take.map(f => f.name);
t('24 h: the recent logs are in', ['LOG.log', 'swarm_errors.log', 'runner_Dagger1.log', 'activity_Tank1.json', 'big.log'].every(n => n24.includes(n)), n24);
t('older than the chosen hours = out', !n24.includes('old.log'));
t('a name with key / password = never (and counted as private)', !n24.includes('api_key_backup.txt') && !n24.includes('passwords.json') && p24.skipped.some(s => s.name === 'passwords.json' && s.priv));
t('another character\'s private file is not even counted when only some characters were picked', !X.pickFiles([{ name: 'partykey_Tank1.txt', size: 1, mtime: NOW - H }], { hours: 24, now: NOW, chars: ['Dagger1'], allChars: all }).skipped.length);
t('only log / json / txt / html files', !n24.includes('shot.png'));
t('a big log is cut to 4 MB', p24.take.find(f => f.name === 'big.log').cut === true && p24.take.find(f => f.name === 'big.log').size === 4 * 1024 * 1024);
t('72 h takes the older one too', X.pickFiles(E, { hours: 72, now: NOW, allChars: all }).take.some(f => f.name === 'old.log'));
t('an unknown hours value = 24', X.pickFiles(E, { hours: 5, now: NOW, allChars: all }).hours === 24);
const pq = X.pickFiles(E, { hours: 24, now: NOW, chars: ['Dagger1'], allChars: all }).take.map(f => f.name);
t('only Dagger1: his file + the shared logs, never another character\'s file', pq.includes('runner_Dagger1.log') && pq.includes('LOG.log') && !pq.includes('activity_Tank1.json'), pq);
const many = Array.from({ length: 20 }, (_, i) => ({ name: `f${i}.log`, size: 4 * 1024 * 1024, mtime: NOW - i * 1000 }));
const pm = X.pickFiles(many, { hours: 24, now: NOW });
t('60 MB in all: the rest is left out (newest first)', pm.take.length === 15 && pm.take[0].name === 'f0.log' && pm.skipped.length === 5, pm.take.length);
t('download name guard: only our own zips', X.okZipName('hivelogs_20261212_120000.zip') && !X.okZipName('../key.txt') && !X.okZipName('hivelogs_x.zip'));

// a real zip that opens again
function unzip(buf) {
  const out = {}; let eo = buf.length - 22; while (eo >= 0 && buf.readUInt32LE(eo) !== 0x06054b50) eo--;
  const n = buf.readUInt16LE(eo + 10); let p = buf.readUInt32LE(eo + 16);
  for (let i = 0; i < n; i++) {
    const crc = buf.readUInt32LE(p + 16), cs = buf.readUInt32LE(p + 20), us = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); const lnl = buf.readUInt16LE(off + 26), lel = buf.readUInt16LE(off + 28);
    const data = zlib.inflateRawSync(buf.slice(off + 30 + lnl + lel, off + 30 + lnl + lel + cs));
    out[name] = { data, crcOk: X.crc32(data) === crc && data.length === us }; p += 46 + nl;
  }
  return out;
}
const z = unzip(X.makeZip([{ name: 'a.txt', data: Buffer.from('hello hive'), mtime: new Date() }, { name: 'Logs/ø.log', data: Buffer.from('x'.repeat(5000)), mtime: new Date() }]));
t('makeZip: both files come back with the right bytes and CRC', z['a.txt'] && z['a.txt'].data.toString() === 'hello hive' && z['a.txt'].crcOk && z['Logs/ø.log'].crcOk && z['Logs/ø.log'].data.length === 5000);

// the handler end to end in a temp folder
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logx-')), LOGS = path.join(tmp, 'Logs'); fs.mkdirSync(LOGS);
  fs.writeFileSync(path.join(tmp, 'swarm.config.json'), JSON.stringify({ accounts: [{ character: 'Dagger1' }, { character: 'Tank1' }] }));
  fs.writeFileSync(path.join(LOGS, 'LOG.log'), 'line 1\r\n'); fs.writeFileSync(path.join(LOGS, 'runner_Dagger1.log'), 'run'); fs.writeFileSync(path.join(LOGS, 'activity_Tank1.json'), '{}'); fs.writeFileSync(path.join(LOGS, 'key.txt'), 'SECRET');
  const mkRes = () => { const r = { code: 0, body: null, headers: {} }; r.writeHead = (c, h) => { r.code = c; r.headers = h || {}; }; r.end = (b) => { r.body = b; }; return r; };
  const ctx = (allow) => ({ ROOT: tmp, LOGS, allowed: () => allow, json: (res, c, o) => { res.code = c; res.body = o; }, send: (res, c) => { res.code = c; }, body: async (req) => req._b });
  const r0 = mkRes(); await X.handle({ method: 'POST', _b: {} }, r0, new URL('http://x/api/logexport'), ctx(false));
  t('no key = 401, nothing made', r0.code === 401 && !fs.existsSync(path.join(LOGS, 'export')));
  const r1 = mkRes(); await X.handle({ method: 'POST', _b: { hours: 24, chars: ['Dagger1'], note: 'runner died' } }, r1, new URL('http://x/api/logexport'), ctx(true));
  t('POST makes a zip', r1.code === 200 && r1.body.ok && X.okZipName(r1.body.name), r1.body);
  const zz = unzip(fs.readFileSync(path.join(LOGS, 'export', r1.body.name)));
  t('the zip holds README + the logs, Dagger1 only, never key.txt', zz['README.txt'] && zz['Logs/LOG.log'] && zz['Logs/runner_Dagger1.log'] && !zz['Logs/activity_Tank1.json'] && !zz['Logs/key.txt'], Object.keys(zz));
  t('README never names a private file (count only)', !/^  key\.txt/m.test(zz['README.txt'].data) && /Left out as private: 1 file/.test(zz['README.txt'].data), zz['README.txt'].data.toString());
  t('README carries the note and the never-included list', /runner died/.test(zz['README.txt'].data) && /Never included: Settings\/\*\.xml/.test(zz['README.txt'].data));
  const r2 = mkRes(); await X.handle({ method: 'GET' }, r2, new URL('http://x/api/logexport'), ctx(true));
  t('GET lists the characters and the zip', r2.body.chars.join() === 'Dagger1,Tank1' && r2.body.files.length === 1);
  const r3 = mkRes(); await X.handle({ method: 'GET' }, r3, new URL('http://x/api/logexport/file?name=..%2Fkey.txt'), ctx(true));
  t('a download outside our zips = 404', r3.code === 404);
  fs.rmSync(tmp, { recursive: true, force: true });
  const SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), IX = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8');
  t('server: the API is mounted and /logexport.js is served', /optRequire\('\.\/logexport_api'\)/.test(SV) && /url\.pathname === '\/logexport\.js'/.test(SV));
  t('index.html loads the PC page box', /<script src="\/logexport\.js"><\/script>/.test(IX));
  console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
