// LAVAPATH-2026-12-10 guard (safety.md S5, hunting.md R10; WORKPLAN P0.5).
// Vykaax 2026-12-06 08:52 (#swarmhive, L2Swarm 3.14 + SwarmHive): "they started running like this instead of the green path that was fixed a while
// ago ... one member of a different party is currently drowning in lava when it tried to run back"; owner 09:36: "the pathing was changed".
// Found 2026-12-10: the lava under the Forge of the Gods lava stairs IS a server water zone (25_14_water2, z -6130..-5256 over the whole stairs
// room; our own Destroyer3 party died at 172728,-112680,-5984 on 2026-11-13: "#297 unable to breathe", "#110 Flame's effect"), and
//  - walkDirect gave every FoG leg more than 6000 from the chosen room to L2Swarm's own GoToPoint (FoG is no catacomb), whose 3.14 path finder knows
//    no water zones;
//  - the old path finder (geopath.js) SWAMS water zones (no geodata checks for a swimmer), lava included;
//  - the Hive port (hivenav.js) had left out Hive's water avoid (movement.rs Avoid::Catalog, AvoidCfg water 20);
//  - "wiggle free" clicked blindly up to 1200 away, off the stairs ramp.
// Now: water_zones.js DEADLY (the lava + the FoG bridge pool) = walls for every path finder (never swum; a walk starting inside walks out),
// hivenav.js plans with Hive's water cost like Hive, swarm.js walks dungeon floors with its own legs only (no GoToPoint) and wiggles short there.
// Reads files and the local geodata only (never the game).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const W = require('./water_zones'), G = require('./geopath'), H = require('./hivenav');
const GEO = G.layers(G.toGeoX(172728), G.toGeoY(-112680));

console.log('A) the deadly zones');
ok(W.DEADLY['25_14_water2'] && W.DEADLY['25_14_water1'], 'DEADLY = the FoG lava (25_14_water2) and the FoG bridge pool (25_14_water1)');
ok(!!W.deadlyAt(172728, -112680, -5984), 'the lava floor where Destroyer3 drowned (172728,-112680,-5984) is deadly');
ok(!!W.deadlyAt(172700, -115000, -4100), 'the pool under the FoG bridge (172700,-115000,-4100: FOGENTRY deaths) is deadly');
ok(!W.deadlyAt(173816, -112424, -5184), 'the dry route point on the stairs ramp (-5184, above the lava surface -5256) is not');
ok(!W.deadlyAt(171368, -112376, -3648), 'the stairs room entry ledge (-3648) is not');
ok(!W.deadlyAt(44120, 217928, -3819) && !!W.zoneAt(44120, 217928, -3819), 'ordinary sea water (Devil\'s Isle) stays water, not deadly (swims there are unchanged)');
const cw = W.cellWater(172728, -112680, [-5984]);
ok(!cw, 'a lava floor gives no swim slot (cellWater): nobody swims through the lava');
ok(W.deadlyIn(170000, -114000, 174000, -111000) && !W.deadlyIn(80000, 140000, 90000, 150000), 'deadlyIn: true at the stairs room, false in Giran');

// every point and every straight leg (sampled per 16 units on the floor nearest the leg height) must stay out of the deadly zones
const legWet = (a, b) => {
  const d = Math.hypot(b.x - a.x, b.y - a.y), k = Math.max(1, Math.ceil(d / 16));
  for (let i = 1; i <= k; i++) {
    const t = i / k, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
    const L = G.layers(G.toGeoX(x), G.toGeoY(y)) || []; let best = null;
    for (const l of L) if (!best || Math.abs(l.h - z) < Math.abs(best.h - z)) best = l;
    if (best && W.deadlyAt(x, y, best.h)) return true;
  }
  return false;
};
const dryPath = (a, r) => { if (!r || !r.ok) return false; let p = a; for (const q of r.points) { if (W.deadlyAt(q.x, q.y, q.z) || legWet(p, q)) return false; p = q; } return true; };

if (!GEO || !GEO.length) console.log('  (skipped B-D: no geodata for region 25_14 on this PC)');
else {
  console.log('B) walks through the lava stairs room and over the FoG bridge stay dry (both path finders)');
  const cases = [
    ['stairs room entry -> lower exit', { x: 171320, y: -112312, z: -3488 }, { x: 174280, y: -112264, z: -5304 }],
    ['lower exit -> stairs room entry (running back)', { x: 174280, y: -112264, z: -5304 }, { x: 171320, y: -112312, z: -3488 }],
    ['Lower level hall -> Top level (a member running back)', { x: 177256, y: -112344, z: -5744 }, { x: 171368, y: -112376, z: -3648 }],
    ['Top level -> Lower level hall', { x: 171368, y: -112376, z: -3648 }, { x: 177256, y: -112344, z: -5744 }],
    ['Goddard landing -> FoG Top-level entry (over the bridge pool)', { x: 169018, y: -116303, z: -2432 }, { x: 177800, y: -116696, z: -3672 }],
  ];
  for (const [n, a, b] of cases) {
    const h = H.findPath(a, b, { noCache: true });
    ok(dryPath(a, h), `Hive port: ${n} (${h.ok ? h.points.length + ' points' : h.reason})`);
    const g = G.findPath(a, b, { maxMs: 20000 });
    ok(dryPath(a, g), `old path finder: ${n} (${g.ok ? g.points.length + ' points' : g.reason})`);
  }

  console.log('C) standing IN the lava: the way out is found (the start\'s own zone is no wall)');
  const inLava = { x: 172728, y: -112680, z: -5984 }, out = { x: 174280, y: -112264, z: -5304 };
  const ho = H.findPath(inLava, out, { noCache: true });
  ok(ho.ok && !W.deadlyAt(ho.points[ho.points.length - 1].x, ho.points[ho.points.length - 1].y, ho.points[ho.points.length - 1].z), `Hive port walks out of the lava (${ho.ok ? ho.points.length + ' points' : ho.reason})`);

  console.log('D) Hive\'s water cost, as Hive plans (movement.rs Avoid::Catalog, AvoidCfg::default water 20)');
  const hv = fs.readFileSync(path.join(__dirname, 'hivenav.js'), 'utf8');
  ok(/const WATER_COST = 20;/.test(hv), 'WATER_COST 20 = Hive AvoidCfg::default().water');
  ok(/const extra = cx\.extra\(n\); if \(extra === null\) continue;/.test(hv) && /ca\.g \+ 10 \+ extra \+ wallCost/.test(hv), 'A*: a deadly cell is skipped, a water cell costs its extra (nav.rs: g + cost + extra + tight + dh/8)');
  ok(/limit = Math\.max\(ea, eb\)/.test(hv) && /e === null \|\| e > limit/.test(hv), 'straight lines: no cell dearer than the dearer end (nav.rs line_room limit)');
  ok(/water: opts && \(opts\.water === 0 \|\| opts\.water === false\) \? 0/.test(hv), 'water 0 = plain geodata (Hive PathOptions::default(): the Rust comparison fixtures)');
}

console.log('E) swarm.js: dungeon floors are walked with our own legs only');
const pure = SRC.slice(SRC.indexOf('// LAVAPATH-PURE-BEGIN'), SRC.indexOf('// LAVAPATH-PURE-END'));
ok(pure.length > 30, 'LAVAPATH-PURE block present');
const lavaNoNative = new Function(pure + '\nreturn lavaNoNative;')();
ok(lavaNoNative({ d: { name: 'Forge of the Gods' }, fi: 1 }, true) === true, 'on a FoG floor with room graphs: no GoToPoint');
ok(lavaNoNative({ d: { name: 'Forge of the Gods' }, fi: -1 }, true) === false, 'in the dungeon box but on no floor (outside, the slope): as before');
ok(lavaNoNative(null, false) === false && lavaNoNative({ d: { name: 'x' }, fi: 0 }, false) === false, 'outside dungeons / without room graphs: as before');
ok(/if \(noNativeNav\(\) \|\| rtFlag\('nativeWalk', true\) === false \|\| dunNoNative\(\)\) \{/.test(SRC), 'walkDirect: dunNoNative() sends a dungeon-floor leg to straight moves (never GoToPoint)');
const fft = SRC.slice(SRC.indexOf('async function freeFromTerrain('), SRC.indexOf('// QUEST RUNNER'));
ok(/const dists = dunNoNative\(\) \? \[150, 400\] : \[150, 400, 800, 1200\];/.test(fft) && /for \(const dist of dists\)/.test(fft), 'wiggle free: only 150 / 400 clicks on a dungeon floor (no blind 1200 click off the stairs ramp)');
ok(/if \(toward && !noNativeNav\(\) && !dunNoNative\(\)\)/.test(fft), 'wiggle free: no map-click path search on a dungeon floor');
const gp = fs.readFileSync(path.join(__dirname, 'geopath.js'), 'utf8');
ok(/if \(lava && deadly\(nx, ny, nl\)\) return;/.test(gp) && /blocked\(x, y, li\)/.test(gp), 'old path finder: deadly floors are walls in the search and in the straight-leg check');

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
