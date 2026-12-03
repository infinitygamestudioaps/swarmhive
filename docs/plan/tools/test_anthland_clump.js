// Guard test for two tester reports (Vykaax 2026-11-26), offline, no game:
//  ANTHLAND-2026-12-01: "we are missing Antharas Lair teleport point from Hunters ... there should be a gatekeeper landing point there"
//    -> Dashboard/server.js landings() (the route map's gatekeeper landings) must contain "Hunters -> Antharas's Lair" at the datapack spot.
//  CLUMPPULL-2026-12-01: "3 Scorpion mob groups are clumped and they just charge into it"
//    -> swarm.js clumpPullOk / clumpPullCount: a target that brings more than max(3, team size) aggressive monsters at once is refused,
//       an edge target is fine, small groups unchanged.
// Usage: node docs/plan/tools/test_anthland_clump.js   (prints "x ok, y failed", exit 1 on failure)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const DATA = path.join(ROOT, 'Scripts', 'data');
let ok = 0, failed = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { failed++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } };
const cut = (src, a, b) => { const i = src.indexOf(a); if (i < 0) throw new Error('marker not found: ' + a); const j = src.indexOf(b, i + a.length); if (j < 0) throw new Error('marker not found: ' + b); return src.slice(i, j); };

// ---------- ANTHLAND: the real server.js code, real data ----------
{
  const src = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8');
  const code = cut(src, 'function gkStartList()', '// --- Zone editor data') + cut(src, 'const gkKey =', 'let SPAWNIDX');
  const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch (e) { return d; } };
  const ctx = { fs, path, DATA, readJson, TOWN_LANDINGS: {}, Date, JSON, Object, Number, String, Array, Set, Math };
  vm.createContext(ctx);
  vm.runInContext(code + '\n;this.landings = landings; this.gkKey = gkKey; this.gkStartList = gkStartList;', ctx);
  const K = ctx.gkKey;
  check('gkKey: possessive = datapack name', K("Hunters -> Antharas's Lair") === K('Hunters -> Antharas Lair'), K("Hunters -> Antharas's Lair") + ' vs ' + K('Hunters -> Antharas Lair'));
  check('gkKey: curly apostrophe too', K('Antharas’s Lair') === K('Antharas Lair'));
  check('gkKey: plural ignored (Cruma Marshland/s)', K('Cruma Marshland') === K('Cruma Marshlands'));
  check('gkKey: different places stay different', K('Antharas Lair') !== K('The Heart of Antharas Lair') && K('Dragon Valley') !== K('Antharas Lair'));
  check('gkKey: Giant\'s Cave alias kept', K("Entrance to The Giant's Cave") === 'entrancetogiantcave');
  check('live Esmeralda menu has the link', ctx.gkStartList().includes("Hunters -> Antharas's Lair"));
  const gk = ctx.landings().gk || [];
  const a = gk.find(g => g.desc === "Hunters -> Antharas's Lair");
  check('map landing for Hunters -> Antharas\'s Lair exists', !!a);
  check('landing at the datapack / learned Antharas Lair spot', a && Math.hypot(a.x - 131557, a.y - 114509) < 3000, a && `${a.x},${a.y}`);
  check('Dion -> Cruma Marshland landing exists', gk.some(g => g.desc === 'Dion -> Cruma Marshland'));
  check('Aden -> Entrance to The Giant\'s Cave landing still exists', gk.some(g => g.desc === "Aden -> Entrance to The Giant's Cave"));
  check('Hunters -> Dragon Valley still exists (no regression)', gk.some(g => g.desc === 'Hunters -> Dragon Valley'));
  // every landing must lie near SOME datapack teleport of its own destination name (no false matches from the plural rule)
  const tp = readJson(path.join(DATA, 'teleports_h5.json'), []);
  const bad = gk.filter(g => !g.learned && !tp.some(t => t.x === g.x && t.y === g.y));
  check('every unlearned landing is a datapack coordinate', bad.length === 0, bad.slice(0, 3).map(b => b.desc).join('; '));
}

// ---------- CLUMPPULL: the real pure functions from swarm.js ----------
{
  const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
  const cfgLine = src.split('\n').find(l => /^const CLUMPPULL = \{/.test(l));
  if (!cfgLine) throw new Error('CLUMPPULL config not found');
  const code = cfgLine + '\n' + cut(src, '// CLUMPPULL-PURE-START', '// CLUMPPULL-PURE-END');
  const ctx = { num: (v) => { const n = Number(v); return isFinite(n) ? n : 0; }, Math, String, isFinite };
  vm.createContext(ctx);
  vm.runInContext(code + '\n;this.CLUMPPULL = CLUMPPULL; this.clumpPullOk = clumpPullOk; this.clumpPullCount = clumpPullCount;', ctx);
  const { CLUMPPULL, clumpPullOk, clumpPullCount } = ctx;
  check('CLUMPPULL on by default', CLUMPPULL.on === true && CLUMPPULL.minMax === 3);
  // the bottleneck: 3 scorpion groups of 4, each group 250 apart, aggro range 400 (Vykaax's south bottleneck replay)
  let id = 1; const mobs = [];
  const group = (cx, cy) => { for (let i = 0; i < 4; i++) mobs.push({ id: id++, x: cx + (i % 2) * 80, y: cy + (i > 1 ? 80 : 0), z: -3000, ag: 400, dead: false, n: 'Scorpion' }); };
  group(0, 0); group(250, 0); group(125, 220);
  const me = { x: 0, y: -1500 };
  const mid = mobs[8];   // the third group, between the other two
  const r6 = clumpPullOk({ id: mid.id, x: mid.x, y: mid.y, z: mid.z }, me, mobs, 6, CLUMPPULL);
  check('team of 6: target inside the 12-monster clump refused', !r6.ok && r6.n === 12 && r6.max === 6, JSON.stringify(r6));
  check('refusal says why', /12 aggressive monsters at once/.test(r6.why) && /team of 6 takes 6/.test(r6.why));
  const r9 = clumpPullOk({ id: mid.id, x: mid.x, y: mid.y, z: mid.z }, me, mobs, 9, CLUMPPULL);
  check('team of 9 also refuses 12 at once', !r9.ok && r9.max === 9);
  const r12 = clumpPullOk({ id: mid.id, x: mid.x, y: mid.y, z: mid.z }, me, mobs, 12, CLUMPPULL);
  check('team of 12 takes 12', r12.ok);
  // edge pick: a lone scorpion 1200 west of the clump is fine; with the clump pick order the lone one wins
  const lone = { id: 99, x: -1300, y: 0, z: -3000, ag: 400, dead: false, n: 'Scorpion' }; mobs.push(lone);
  const rl = clumpPullOk({ id: lone.id, x: lone.x, y: lone.y, z: lone.z }, { x: -1300, y: -1500 }, mobs, 6, CLUMPPULL);
  check('a monster away from the clump is fine', rl.ok && rl.n === 1, JSON.stringify(rl));
  // the walk's last stretch counts: a target 300 past a group, walking through the group
  const thru = clumpPullCount({ id: 500, x: 125, y: 700, z: -3000 }, { x: 125, y: -1500 }, mobs, CLUMPPULL);
  const noWalk = clumpPullCount({ id: 500, x: 125, y: 700, z: -3000 }, { x: 125, y: 2500 }, mobs, CLUMPPULL);
  check('walking through a group to the target counts that group', thru.n > noWalk.n, `${thru.n} vs ${noWalk.n}`);
  // small groups unchanged: target + 2 others, team of 2 (max 3) -> ok
  const small = [{ id: 1, x: 0, y: 0, z: 0, ag: 300, n: 'A' }, { id: 2, x: 150, y: 0, z: 0, ag: 300, n: 'B' }, { id: 3, x: 0, y: 150, z: 0, ag: 300, n: 'C' }];
  check('small group (3 at once, duo) unchanged', clumpPullOk({ id: 1, x: 0, y: 0, z: 0 }, { x: 0, y: -800 }, small, 2, CLUMPPULL).ok);
  // passive / dead / other floor never count
  const quiet = [{ id: 2, x: 50, y: 0, z: 0, ag: 0, n: 'P' }, { id: 3, x: 60, y: 0, z: 0, ag: 500, dead: true, n: 'D' }, { id: 4, x: 70, y: 0, z: 900, ag: 500, n: 'F' },
    { id: 5, x: 80, y: 0, z: 0, ag: 500, n: 'X' }, { id: 6, x: 90, y: 0, z: 0, ag: 500, n: 'Y' }, { id: 7, x: 95, y: 0, z: 0, ag: 500, n: 'Z' }];
  const q = clumpPullCount({ id: 1, x: 0, y: 0, z: 0 }, { x: 0, y: -800 }, quiet, CLUMPPULL);
  check('passive, dead and other-floor monsters do not count', q.n === 4, JSON.stringify(q));
  check('team of 1 (no team data) still uses 3', clumpPullOk({ id: 1, x: 0, y: 0, z: 0 }, null, quiet, 0, CLUMPPULL).max === 3);
  // huntTarget wiring present (leader only, not solo / caster ball, fallback to the edge one)
  check('huntTarget uses clumpPullOk for the party leader', /cpL = CLUMPPULL\.on && !solo && !tightL && isLeader\(\)/.test(src) && /clumpPullOk\(\{ id: num\(mb\.objId\)/.test(src));
  check('huntTarget falls back to the edge one (never stands still)', /cFall\.sort\(\(x, y\) => x\.n - y\.n \|\| x\.d - y\.d\)/.test(src));
}

console.log(`${ok} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
