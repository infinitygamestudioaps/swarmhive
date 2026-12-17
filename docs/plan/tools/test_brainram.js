// BRAINRAM (engine.md R19, WORKPLAN P7.23; owner 2026-12-16 "Free cache + 5 workers"):
//   A  vfs: the text of a big Scripts\data dataset is dropped dataTtlMs after its last read (heap measured), small / Logs files stay,
//      a changed file is re-read (no stale data)
//   B  worker count setting (perf.workers, default 5 with a config file, 0 = one per party, --workers) + slot map (one party = one worker)
//   C  ELU guard (> 45 % for 5 min -> warning once per 30 min) + wiring in the live files
// Offline: no brain host, no dashboard, no game.   Usage: node docs/plan/tools/test_brainram.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const BH = path.join(__dirname, '..', '..', '..', 'Dashboard', 'brain_host');
const { createVfs } = require(path.join(BH, 'vfs.js'));
const { Pool, workerCount, eluOver, DEFAULT_WORKERS } = require(path.join(BH, 'pool.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else fail++; };

function mkRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brainram_'));
  fs.mkdirSync(path.join(root, 'Scripts', 'data'), { recursive: true }); fs.mkdirSync(path.join(root, 'Logs'), { recursive: true });
  return root;
}
function bigJson(n, tag) { const a = []; for (let i = 0; i < n; i++) a.push({ id: i, name: 'monster ' + tag + ' ' + i, drops: [i, i + 1, i + 2] }); return JSON.stringify(a); }

if (process.argv[2] === '--mem') {            // child with --expose-gc: heap before / after the sweep
  const root = mkRoot(); const f = path.join(root, 'Scripts', 'data', 'big.json'); { const j = bigJson(120000, 'x'); fs.writeFileSync(f, j); }
  const v = createVfs({ root, sweepMs: 0, dataTtlMs: 10 }); const mem = () => { gc(); gc(); const m = process.memoryUsage(); return m.heapUsed + m.external; };
  const h0 = mem(); let len = 0;
  (function () { const t = v.File.ReadAllText(f); len = t.length; JSON.parse(t); })();   // the caller keeps nothing: only the vfs holds the text
  const h1 = mem(); v.sweep(Date.now() + 100); const h2 = mem();
  console.log(JSON.stringify({ len, held: h1 - h0, after: h2 - h0, files: v.st.files, bytes: v.st.bytesCached })); process.exit(0);
}

// ---------------------------------------------------------------- A. vfs
{
  const root = mkRoot(); const D = (r) => path.join(root, r);
  fs.writeFileSync(D('Scripts/data/big.json'), bigJson(4000, 'a'));                 // > 100 KB
  fs.writeFileSync(D('Scripts/data/mid.json'), JSON.stringify({ x: 'y'.repeat(20000) }));   // 4 KB .. 100 KB
  fs.writeFileSync(D('Logs/run_big.json'), bigJson(4000, 'l'));                       // big, but a state file
  const v = createVfs({ root, sweepMs: 0, dataTtlMs: 1000 });
  const t0 = v.File.ReadAllText(D('Scripts/data/big.json')); v.File.ReadAllText(D('Scripts/data/mid.json')); v.File.ReadAllText(D('Logs/run_big.json'));
  ok(t0.length >= 100000 && v.st.files === 3, 'A1 three files cached after the first reads');
  ok(v.sweep(Date.now() + 500) === 0 && v.st.files === 3, 'A2 nothing is dropped before dataTtlMs');
  const hit0 = v.st.hits; v.File.ReadAllText(D('Scripts/data/big.json')); ok(v.st.hits === hit0 + 1, 'A3 a read inside the TTL is a cache hit');
  const n = v.sweep(Date.now() + 5000);
  ok(n === 1 && v.cache.size === 2 && v.st.dropped === 1, 'A4 the big Scripts\\data text is dropped after the TTL (only that one)');
  ok(!Array.from(v.cache.keys()).some(k => /big\.json$/.test(k) && /scripts/.test(k)) && Array.from(v.cache.keys()).some(k => /run_big/.test(k)) && Array.from(v.cache.keys()).some(k => /mid\.json/.test(k)),
    'A5 the mid-size dataset and the Logs state file keep their cache');
  ok(v.st.bytesCached === fs.statSync(D('Scripts/data/mid.json')).size + fs.statSync(D('Logs/run_big.json')).size, 'A6 bytesCached (= the stats file vfsMb) follows the drop');
  const again = v.File.ReadAllText(D('Scripts/data/big.json')); ok(again === t0, 'A7 after the drop the file is read again, same content');
  // invalidation: a changed file is never served stale (mtime / size key), before and after a drop
  const j2 = bigJson(4100, 'b'); fs.writeFileSync(D('Scripts/data/big.json'), j2); const t2 = v.File.ReadAllText(D('Scripts/data/big.json'));
  ok(t2 === j2 && t2 !== t0, 'A8 a changed file is re-read at once (no stale data)');
  fs.writeFileSync(D('Scripts/data/mid.json'), JSON.stringify({ x: 'z'.repeat(20001) })); ok(/z{100}/.test(v.File.ReadAllText(D('Scripts/data/mid.json'))), 'A9 a changed small dataset is re-read too');
  let seen = 0; v.onBigRead = () => { seen++; }; v.sweep(Date.now() + 5000); v.File.ReadAllText(D('Scripts/data/big.json')); ok(seen === 1, 'A10 the shared-parse hook (onBigRead) still fires on a read after a drop');
  v.close();
  // the timer sweeps by itself (unref'd)
  const v2 = createVfs({ root, sweepMs: 20, dataTtlMs: 30 }); v2.File.ReadAllText(D('Scripts/data/big.json'));
  const s = fs.readFileSync(path.join(BH, 'vfs.js'), 'utf8'); ok(/iv\.unref/.test(s) && /sweepMs: 15000/.test(s) && /dataTtlMs: 60000/.test(s), 'A11 defaults: sweep 15 s, TTL 60 s, timer unref\'d');
  setTimeout(() => { ok(v2.cache.size === 0, 'A12 the interval sweep drops the text without any further read'); v2.close(); part2(); }, 250);
}
// A13 measured heap (child with --expose-gc)
function part2() {
  const r = cp.spawnSync(process.execPath, ['--expose-gc', __filename, '--mem'], { encoding: 'utf8' });
  let m = null; try { m = JSON.parse(r.stdout.trim().split('\n').pop()); } catch (e) { }
  ok(!!m, 'A13 measurement child ran'); if (m) {
    console.log(`     text ${(m.len / 1048576).toFixed(1)} MB; heap held with the cached text ${(m.held / 1048576).toFixed(1)} MB, after the sweep ${(m.after / 1048576).toFixed(1)} MB`);
    ok(m.files === 0 && m.bytes === 0, 'A14 the cache is empty after the sweep');
    ok(m.after < m.held - 0.6 * m.len, 'A15 the heap really shrinks by about the text size (' + ((m.held - m.after) / 1048576).toFixed(1) + ' MB freed)');
  }
  partB();
}

// ---------------------------------------------------------------- B. worker count + slot map
function partB() {
  ok(DEFAULT_WORKERS === 5, 'B1 DEFAULT_WORKERS is 5');
  ok(workerCount(undefined, true) === 5 && workerCount(null, true) === 5 && workerCount('', true) === 5, 'B2 no perf.workers + a config file -> 5');
  ok(workerCount(undefined, false) === 0, 'B3 no perf.workers and no config file (tests / bare pool) -> 0 = one per party');
  ok(workerCount(0, true) === 0 && workerCount(8, true) === 8 && workerCount('6', true) === 6 && workerCount(-2, true) === 0 && workerCount('x', true) === 0 && workerCount(999, true) === 64, 'B4 explicit values: 0 = one per party, 8 = old, junk -> 0, capped at 64');
  const root = mkRoot(), cfg = path.join(root, 'brain_host.json');
  const names = [], pm = {};
  const sizes = { P1: 9, P2: 6, P3: 5, P4: 5, P5: 4, P6: 4, P7: 3, P8: 3, P9: 3, P10: 2, P11: 2, P12: 2, P13: 2, P14: 1, P15: 1 };
  for (const [p, n] of Object.entries(sizes)) for (let i = 0; i < n; i++) { const nm = p + '_c' + i; names.push(nm); pm[nm] = p; }
  const mk = (perf, o) => { fs.writeFileSync(cfg, JSON.stringify(perf === undefined ? { on: true } : { on: true, perf: Object.assign({ priority: false, highQos: false, codeCache: false }, perf) })); return new Pool(Object.assign({ root, overlay: path.join(root, 'ov'), isolate: [], logFile: path.join(root, 'bh.log'), allow: names, partyOf: (n) => pm[n], configFile: cfg }, o || {})); };
  const p5 = mk({}); p5.setupPerf();
  ok(p5.slotN === 5 && p5.slotMap && p5.slotMap.size === 15, 'B5 brain_host.json without perf.workers: 5 slots for 15 parties');
  const per = {}; for (const [pt, k] of p5.slotMap) per[k] = (per[k] || 0) + sizes[pt];
  const loads = Object.values(per), tot = loads.reduce((a, b) => a + b, 0);
  ok(Object.keys(per).length === 5 && Math.max(...loads) - Math.min(...loads) <= 3, 'B6 greedy balance: ' + Object.keys(per).sort().map(k => k + '=' + per[k]).join(' ') + ' (max-min <= 3)');
  let oneSlot = true; for (const pt of Object.keys(sizes)) { const ks = new Set(names.filter(n => pm[n] === pt).map(n => p5.sk(pm[n]))); if (ks.size !== 1) oneSlot = false; }
  ok(oneSlot && p5.partiesOf('w1').every(pt => p5.sk(pt) === 'w1'), 'B7 every character of a party maps to the SAME slot (one party on one worker)');
  const k = p5.sk('NEWPARTY'); ok(/^w[1-5]$/.test(k) && p5.sk('NEWPARTY') === k, 'B8 a new party is assigned a slot once and keeps it');
  const p8 = mk({ workers: 8 }); p8.setupPerf(); ok(p8.slotN === 8, 'B9 perf.workers 8 in brain_host.json = the old count (rollback)');
  const p0 = mk({ workers: 0 }); p0.setupPerf(); ok(!p0.slotMap && p0.sk('P1') === 'P1', 'B10 perf.workers 0 = one worker per party (slot key = party)');
  const pc = mk({ workers: 8 }, { perf: { workers: 3 } }); pc.setupPerf(); ok(pc.slotN === 3, 'B11 the --workers command-line option overrides brain_host.json');
  const pn = mk(undefined); pn.setupPerf(); ok(pn.slotN === 5, 'B12 a brain_host.json with no perf block at all -> 5');
  const pb = new Pool({ root, overlay: path.join(root, 'ov'), logFile: path.join(root, 'bh.log'), allow: names, partyOf: (n) => pm[n] }); pb.setupPerf(); ok(!pb.slotMap, 'B13 a bare pool without a config file (the other brain tests) is unchanged');
  const live = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts', 'data', 'brain_host.json'), 'utf8'));
  ok(live.perf && live.perf.workers === 5, 'B14 Scripts/data/brain_host.json perf.workers = 5');
  const ps = fs.readFileSync(path.join(BH, 'pool.js'), 'utf8'); ok(/opt\('--workers', null\)/.test(ps) && /--workers/.test(ps), 'B15 pool.js reads --workers');
  const srv = fs.readFileSync(path.join(BH, '..', 'server.js'), 'utf8'); ok(/'--max-rss-mb', String\(c\.maxRssMb \|\| 3000\), '--mem-restart'/.test(srv), 'B16 server.js still passes the per-pool RSS cap (3000 MB) + --mem-restart');
  // memory guard with 5 workers x ~18 contexts: judged per character (heap - 45 base) / contexts, so a bigger worker is not an outlier by itself
  const ws = [1, 2, 3, 4, 5].map(i => ({ party: 'w' + i, heapMb: 45 + 18 * 15, contexts: new Array(18).fill({}) }));
  let restarted = 0; const g = mk({}); g.o.maxRssMb = 1000; g.o.memRestart = true; g.restart = () => { restarted++; }; g.workers = new Map(ws.map(w => [w.party, { party: w.party }])); g.liveFight = () => false; g.alert = () => { }; g.log = () => { };
  g.memGuard(2000, { workers: ws }); ok(restarted === 0, 'B17 5 even workers of 18 contexts above the cap: alert only, nobody restarted (no outlier)');
  ws[2].heapMb = 45 + 18 * 60; g.memRestartAt = 0; g.memGuard(2000, { workers: ws }); ok(restarted === 1, 'B18 one worker with 4x the heap per character is still restarted (leak rule unchanged)');
  partC();
}

// ---------------------------------------------------------------- C. ELU guard
function partC() {
  const st = new Map(), thr = 45, ms = 300000, again = 1800000; let t = 1000000;
  const run = (elu, dt) => { t += dt; return eluOver(st, [{ party: 'w1', elu }, { party: 'w2', elu: 10 }], t, thr, ms, again); };
  ok(run(60, 0).length === 0, 'C1 first sample above 45 % starts the clock, no warning');
  ok(run(70, 240000).length === 0, 'C2 4 min above 45 %: no warning yet');
  const w = run(50, 61000); ok(w.length === 1 && w[0].party === 'w1' && w[0].mins === 5, 'C3 5 min above 45 %: one warning for w1 only');
  ok(run(80, 10000).length === 0, 'C4 no repeat within 30 min');
  ok(run(20, 10000).length === 0 && run(60, 10000).length === 0, 'C5 a dip below 45 % restarts the clock');
  run(60, 300000); const again2 = run(60, 1900000); ok(again2.length === 1, 'C6 a warning again after 30 min while it lasts');
  const ps = fs.readFileSync(path.join(BH, 'pool.js'), 'utf8'); ok(/this\.eluGuard\(out, t\)/.test(ps) && /consider more workers/.test(ps), 'C7 writeStats calls the guard; the warning names the setting to change');
  const p = new Pool({ root: mkRoot(), logFile: path.join(os.tmpdir(), 'brainram_elu.log'), allow: [] }); const alerts = []; p.alert = (k, a, b, tx) => alerts.push([k, tx]);
  const now = Date.now(); p.eluGuard({ workers: [{ party: 'w1', elu: 90 }] }, now); p.eluGuard({ workers: [{ party: 'w1', elu: 90 }] }, now + 301000);
  ok(alerts.length === 1 && alerts[0][0] === 'elu' && /w1/.test(alerts[0][1]), 'C8 Pool.eluGuard raises one "elu" alert (brain_host.log ALERT line)');
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}
