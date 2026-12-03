// GUARD TEST ROUTEDROP-2026-12-01 (tester Vykaax):
//   #4 Zaken path: "3 party members jumped off, the others did not. Then they started spamming that they were off route and drowning and the
//      leader sent everyone to town" (chat: "route walk: STUCK before point 108/137 at 54984,211704,-2480", "out of breath ... swimming back").
//   #6 Paniel the Unicorn: "it kept falling off a bridge and looping somewhere in Enchanted Valley".
// Root causes (Scripts_dev/swarm.js, ROUTEDROP-PURE): the Zaken atlas walk's cliff into the sea (point 109: 16 out, 1,331 down) is flagged SWIM
// only, never DROP -> members "reached" it in 2D at the cliff top, the ladder walked them back / around, the breath rule turned swimmers back to
// the cliff top, the leader's floor rule sent the ones above to .town; a bridge fall counted bridge points reached in 2D from under the bridge
// and every re-try planned back to the same point on the bridge. Offline: no game, no L2Swarm, no MCP.
//   node docs/plan/tools/test_routedrop.js [--swarm <file>]     (exit 1 on a failure)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const ai = process.argv.indexOf('--swarm');
const SWARM = ai > 0 ? path.resolve(process.argv[ai + 1]) : path.join(ROOT, 'Scripts_dev', 'swarm.js');
const SRC = fs.readFileSync(SWARM, 'utf8');
const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^﻿/, ''));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const slice = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('not found: ' + a); return SRC.slice(i, j); };

// ------------------------------------------------------------------------------------------------ 1) pure
console.log('1) ROUTEDROP-PURE + MOVETOGETHER-PURE');
const PURE = slice('// MOVETOGETHER-PURE-BEGIN', '// MOVETOGETHER-PURE-END') + '\n' + slice('// ROUTEDROP-PURE-BEGIN', '// ROUTEDROP-PURE-END');
const pc = { Math, JSON, Number, String, Object, Array, isFinite, Set };
vm.createContext(pc);
vm.runInContext(PURE + '\n;globalThis.__M = { MT, RD, mtLadderNext, mtSwimDist, mtBreath, mtRejoinPick, routeDropMark, routeDropAim, routeDropDone, routeFell, routeFallSpot, routeFallCands, routeFallPathOk };', pc);
const M = pc.__M;

// --- #4 Zaken: the real atlas walk (Scripts/data/nav_atlas/raid.json raid:29022)
const Z = rd('Scripts/data/nav_atlas/raid.json').routes['raid:29022'];
const zw = Z.steps.find(s => s.do === 'walk'), zsw = new Set(zw.swim || []);
const zpts0 = []; for (let k = 0; k < zw.points.length; k += 3) { const p = { x: zw.points[k], y: zw.points[k + 1], z: zw.points[k + 2] }; if (zsw.has(k / 3)) p.swim = true; zpts0.push(p); }
ok(zpts0.length === 138 && zpts0[108].swim && !zpts0[108].drop && zpts0[107].z - zpts0[108].z > 1300, 'Zaken atlas walk: point 109 is 1,331 below point 108, 16 out, flagged swim only (the report\'s "point 108/137" = the walk from point 2)');
const zpts = M.routeDropMark(zpts0);
const drops = zpts.map((p, i) => p.drop ? i : -1).filter(i => i >= 0);
ok(drops.length === 1 && drops[0] === 108 && zpts[108].swim && zpts[108].drop === 1331, `routeDropMark: the cliff into the sea becomes a planned drop (swim kept), nothing else (${JSON.stringify(drops)})`);
ok(!zpts0[108].drop, 'routeDropMark copies: the atlas points are not changed');
// a member at the reported spot (54984,211704,-2480) - the cliff top, 80 from the drop point
const top = { x: 54984, y: 211704, z: -2480 }, dp = zpts[108];
const aim = M.routeDropAim(top, dp, zpts[107]);
ok(Math.hypot(aim.x - top.x, aim.y - top.y) > Math.hypot(dp.x - top.x, dp.y - top.y) + 100, `the jump aims past the edge (${aim.x},${aim.y}: ${Math.round(Math.hypot(aim.x - top.x, aim.y - top.y))} from the spot, the point is ${Math.round(Math.hypot(dp.x - top.x, dp.y - top.y))})`);
const onP = { x: zpts[107].x, y: zpts[107].y, z: zpts[107].z };
const aim2 = M.routeDropAim(onP, dp, zpts[107]);
ok(Math.hypot(aim2.x - dp.x, aim2.y - dp.y) >= M.RD.past - 2 && Math.hypot(aim2.x - onP.x, aim2.y - onP.y) > Math.hypot(dp.x - onP.x, dp.y - onP.y), 'standing ON the point before the drop: the jump still aims past the edge (run-up direction from the previous point)');
ok(!M.routeDropDone(dp, top), 'at the cliff top (80 from the drop point in 2D) the drop is NOT done (it was "reached" in 2D before)');
ok(M.routeDropDone(dp, { x: 55050, y: 211790, z: -3760 }), 'down in the water near the drop point = done');
// the unstick ladder above a drop: jump, never a side-step / re-plan away / detours that "reach" it in 2D
const lad = []; for (let s = 0; s < 4; s++) lad.push(M.mtLadderNext({ stage: s }, { flat: false, special: true, wet: false, drop: true }));
ok(lad[0] === 'drop' && !lad.includes('sidestep') && !lad.includes('around') && !lad.includes('replan'), `ladder above a drop: ${lad.join(' > ')}`);
ok(M.mtLadderNext({ stage: 0 }, { flat: false, special: true, wet: true, drop: true }) === 'drop', 'ladder above a drop into water: jump first (was: swim back)');
ok(M.mtLadderNext({ stage: 0 }, { flat: true, special: false, wet: false }) === 'sidestep' && M.mtLadderNext({ stage: 0 }, { wet: true }) === 'back', 'ladder elsewhere unchanged (flat: side-step first; in water: back first)');
// breath after the jump: no "swim back to dry ground" up the cliff
const inSea = { x: 55060, y: 211900 };
const sd = M.mtSwimDist(zpts, 108, inSea);
ok(sd.toPrev === -1, `in the sea after the drop (reached point 109): no dry ground behind (toPrev ${sd.toPrev}; it was the cliff top 1,331 above)`);
const sd2 = M.mtSwimDist(zpts, 107, inSea);
ok(sd2.toPrev === -1, `in the sea before counting the drop point (fell / jumped early): no way back either (toPrev ${sd2.toPrev})`);
const b = M.mtBreath({ swimMs: 50000, toNext: sd.toNext, toPrev: sd.toPrev });
ok(b !== 'back' && b !== 'nearest-back', `breath check after the drop: '${b}' (never turned back toward the cliff)`);
const sd0 = M.mtSwimDist(zpts0, 108, inSea);
ok(sd0.toPrev >= 0 && sd0.prev === 107, `(the old unflagged route: toPrev ${Math.round(sd0.toPrev)} to point 108 = the cliff top: the drowning loop)`);
// a normal swim from a beach still turns back
const beach = [{ x: 0, y: 0, z: -3700 }, { x: 500, y: 0, z: -3720, swim: true }, { x: 4000, y: 0, z: -3720, swim: true }, { x: 4500, y: 0, z: -3700 }];
ok(M.mtSwimDist(beach, 1, { x: 900, y: 0 }).toPrev > 0, 'a swim from a beach (no drop) keeps its way back to dry ground');
// the leader's floor rule: members above a planned drop are not "on another floor" (they were sent to .town after 3 min)
const rj = (dropAhead) => M.mtRejoinPick({ now: 1e9, phase: 'gate', gate: 108, waited: 200000, last: {}, floorMs: 180000, allTriesMs: 180000, againMs: 900000,
  members: [{ name: 'A', online: true, alive: true, benched: false, left: false, reached: 107, stuck: null, zgap: 1331, dropAhead }] });
ok(rj(true).length === 0, 'leader at the bottom of a drop: a member still above it (zgap 1,331, 200 s) is NOT sent to .town');
ok(rj(false).length === 1 && rj(false)[0].floor, '(no drop between them: the floor rule still sends it its own way back)');
ok(M.mtRejoinPick({ now: 1e9, phase: 'gate', gate: 108, waited: 400000, last: {}, floorMs: 180000, allTriesMs: 180000, againMs: 900000,
  members: [{ name: 'A', online: true, alive: true, benched: false, left: false, reached: 107, stuck: { stage: 'wait', since: 1e9 - 200000 }, zgap: 1331, dropAhead: true }] }).length === 1, 'above a drop with every unstick step used (wait, 200 s): the all-tries rule still applies');

// --- #6 Paniel: the locked own route over the bridge near the boss
const PR = rd('Scripts/data/routes/raid/25159.json').points;
ok(M.routeDropMark(PR) === PR, 'Paniel own route: no steep fall = nothing marked (the bridge is a walk)');
const a = PR[91], c = PR[92];   // points 92 -> 93 on the bridge (z -3720 / -3768), the ground below at about -4528
ok(Math.abs(a.x - 122952) < 2 && Math.abs(c.x - 123240) < 2, `bridge leg 92 -> 93 (${a.x},${a.y},${a.z} -> ${c.x},${c.y},${c.z})`);
const under = { x: 123100, y: 43190, z: -4528 };
ok(M.routeFell(a, c, under), 'fell off the bridge (808 below both ends of my leg) = an unplanned fall');
ok(!M.routeFell(a, c, { x: 123100, y: 43190, z: -3740 }), 'on the bridge = no fall');
ok(!M.routeFell(zpts[107], zpts[108], { x: 55050, y: 211790, z: -3760 }), 'below a PLANNED drop = no "fall" (the drop leg)');
ok(!M.routeFell({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 0, z: -5000 }), 'route points without heights: never a fall');
const spot = M.routeFallSpot(a, c, under);
ok(Math.hypot(spot.x - under.x, spot.y - under.y) < 60 && spot.z <= -3700 && spot.z >= -3770, `the spot I fell from = on the bridge right above me (${spot.x},${spot.y},${spot.z})`);
// "looping back to the same spot": the old re-try walked the path finder's way back onto the bridge to the same point
const backOver = [{ x: 122500, y: 42400, z: -4300 }, { x: 122616, y: 42696, z: -3720 }, { x: spot.x - 40, y: spot.y - 40, z: -3730 }, { x: c.x, y: c.y, z: c.z }];
const below = [{ x: 123400, y: 43300, z: -4500 }, { x: 124000, y: 43700, z: -4100 }, { x: 124040, y: 43656, z: -3784 }];
ok(!M.routeFallPathOk(backOver, spot), 'a way back over the bridge spot I fell from is refused (no loop onto the same edge)');
ok(M.routeFallPathOk(below, spot), 'a way from where I landed that never passes that spot is taken');
ok(M.routeFallPathOk([{ x: spot.x, y: spot.y, z: -4528 }, { x: 124040, y: 43656, z: -3784 }], spot), 'starting right UNDER the spot (my landing) is fine (height counts)');
const cands = M.routeFallCands(PR.length, 92, 99);
ok(cands[0] === 92 && cands.every(k => k >= 92 && k <= 99) && cands.length === M.RD.cands, `re-plan targets: ${cands.join(',')} (never back, never past the team's waypoint)`);
ok(M.routeFallCands(PR.length, 92, 92).join() === '92', 'the team waits at the next point: only that one');

// ------------------------------------------------------------------------------------------------ 2) host replays
console.log('2) host replays (real routeDropHop / routeFallReplan on a fake world)');
function world(o) {
  const W = { t: 0, me: Object.assign({ X: 0, Y: 0, Z: 0, IsDead: false }, o.me), goal: null, notes: [], walked: [] };
  const sleep = async (ms) => { const n = Math.max(1, Math.round(ms / 100)); for (let k = 0; k < n; k++) { W.t += 100; if (W.goal) { const dx = W.goal.x - W.me.X, dy = W.goal.y - W.me.Y, d = Math.hypot(dx, dy); const s = Math.min(1, 20 / Math.max(d, 1)); if (d > 1) { W.me.X += dx * s; W.me.Y += dy * s; } else W.goal = null; o.ground(W.me); } } };
  const ctx = {
    Math, JSON, Number, String, Object, Array, isFinite, Promise, Set,
    Me: W.me, now: () => W.t, sleep, note: (m) => W.notes.push(m), P: (x, y, z) => `${Math.round(x)},${Math.round(y)}${z !== undefined ? ',' + Math.round(z) : ''}`, logError: () => { },
    Send: { MoveBackwardToLocation: (x, y, z) => { W.goal = { x, y, z }; }, StopMove: () => { W.goal = null; } },
    swimPlan: () => { }, geoCache: { key: '' }, rsLegMs: () => 30000, castRunSpeed: () => 200,
    walkDirect: async (x, y, z, dist, ms, abort) => { W.walked.push({ x, y }); W.goal = { x, y, z }; const t0 = W.t; while (W.t - t0 < ms) { if (abort && abort()) return false; if (Math.hypot(x - W.me.X, y - W.me.Y) <= Math.max(dist, 30)) { W.goal = null; return true; } await sleep(100); } return false; },
    geoRoute: async (x, y, z) => o.geo ? o.geo({ x, y, z }) : { ok: false },
  };
  vm.createContext(ctx);
  vm.runInContext(PURE + '\nlet routeHopActive = false;\n' + slice('async function routeDropHop(', 'async function routeHop(') + '\n' + slice('async function routeFallReplan(', '\n}\n') + '\n}\n;globalThis.__H = { routeDropHop, routeFallReplan };', ctx);
  W.H = ctx.__H; return W;
}
(async () => {
  // #4: the cliff edge at y 211740: north of it the sea (z -3780), south the cliff top (z -2488)
  const cliff = (me) => { if (me.Y > 211740) me.Z = -3780; else me.Z = -2488; };
  {
    const W = world({ me: { X: 54984, Y: 211704, Z: -2480 }, ground: cliff });
    const r = await W.H.routeDropHop(dp, () => false, zpts[107]);
    ok(r === true && W.me.Z < -3500, `routeDropHop from the reported spot: jumped (z ${Math.round(W.me.Z)}, ${(W.t / 1000).toFixed(1)} s)`);
  }
  {
    const W = world({ me: { X: zpts[107].x, Y: zpts[107].y, Z: zpts[107].z }, ground: cliff });
    const r = await W.H.routeDropHop(dp, () => false, zpts[107]);
    ok(r === true && W.me.Z < -3500, 'routeDropHop standing ON the point before the drop (16 from it): jumped too');
  }
  {
    const W = world({ me: { X: 54984, Y: 211704, Z: -2480 }, ground: (me) => { me.Z = -2488; if (me.Y > 211720) me.Y = 211720; } });   // an invisible wall at the edge
    const r = await W.H.routeDropHop(dp, () => false, zpts[107]);
    ok(r === false && W.me.Z > -2600 && W.t <= 17000, `the jump blocked: false after the time limit (${(W.t / 1000).toFixed(1)} s), still on top - the ladder jumps again, never walks away`);
  }
  // #6: fell off the bridge at the spot -> planned ways: to point 93 the path finder goes back over the same spot, to point 94 it does not
  {
    const geo = (t) => Math.hypot(t.x - c.x, t.y - c.y) < 5 ? { ok: true, points: backOver } : Math.hypot(t.x - PR[93].x, t.y - PR[93].y) < 5 ? { ok: true, points: below.slice(0, 2).concat([{ x: PR[93].x, y: PR[93].y, z: PR[93].z }]) } : { ok: false };
    const W = world({ me: { X: under.x, Y: under.y, Z: under.z }, ground: (me) => { me.Z = Math.hypot(me.X - PR[93].x, me.Y - PR[93].y) < 300 ? PR[93].z : -4528; }, geo });   // the way out of the gorge comes up at point 94
    const k = await W.H.routeFallReplan(PR, 92, 99, () => false);
    const overSpot = W.walked.some(q => Math.hypot(q.x - spot.x, q.y - spot.y) < 200);
    ok(k === 93 && !overSpot, `routeFallReplan: re-planned from the landing to point ${k + 1} (not back over the bridge spot; walked ${W.walked.length} points)`);
    ok(W.notes.some(n => /fell off the way/.test(n)), 'said in the log / party: fell off, re-planning from where I landed');
  }
  {
    const W = world({ me: { X: under.x, Y: under.y, Z: under.z }, ground: () => { }, geo: () => ({ ok: false }) });
    const k = await W.H.routeFallReplan(PR, 92, 99, () => false);
    ok(k === -1 && W.walked.length === 0, 'no planned way at all: -1 (no blind walk; the unstick steps / own way back take over)');
  }

  // ------------------------------------------------------------------------------------------------ 3) source wiring
  console.log('3) source wiring (Scripts_dev/swarm.js)');
  const lrw = slice('async function leadRouteWalk(', '/** the detours found on a route walk');
  ok(/pts = routeDropMark\(pts\)/.test(lrw), 'leadRouteWalk marks steep falls as drops for the whole team (leader + members get the same points)');
  ok(/if \(p && p\.drop\) return await routeDropHop\(p, abort, prev\)/.test(SRC), 'routeHop: a drop point = routeDropHop (no 2D "arrived" at the top)');
  const step = slice('function memberRouteStep() {', 'setInterval(memberRouteStep, 1000);');
  ok(/routeFell\(m\.pts\[m\.my\], m\.pts\[next\]/.test(step) && /routeFallReplan\(m\.pts, next,/.test(step), 'member step: an unplanned fall re-plans from where it landed (before any hop / ladder)');
  ok(step.indexOf('routeFallReplan(') < step.indexOf('if (m.stuckNow || m.fails >= 1)'), 'member step: the fall re-plan comes before the unstick ladder');
  ok(/if \(ok && m\.mt && m\.my >= 0 && \(m\.fellTries \|\| 0\) < RD\.tries && routeFell\(/.test(step), 'member hop: "reached" in 2D far under the point does not count');
  ok(/drop: !!\(p\.drop && !routeDropDone\(p,/.test(step), 'member ladder: still above a drop = the drop ladder');
  const mlw = slice('async function mtLeadRouteWalk(', '/** ROUTEZ-2026-10-14');
  ok(/routeFallReplan\(pts, j,/.test(mlw) && /if \(jump > j\)/.test(mlw), 'leader walk: its own fall re-plans to a point ahead and the team waypoint moves there');
  ok(/dropAhead: L\.pts\.some\(/.test(SRC), "leader's floor rule gets dropAhead per member");
  const ladRun = slice('async function mtLadderRun(', 'function memberRouteStep() {');
  ok(/act === 'back' && isFinite\(prev\.z\) && prev\.z - Me\.Z > RD\.fellDz\) return \{\}/.test(ladRun) && /act === 'drop'/.test(ladRun), "ladder: 'back' never walks up a ledge; 'drop' jumps again");
  ok(/from\.z - Me\.Z > 200 && from\.z - Me\.Z <= RD\.fellDz/.test(ladRun), 'side-step: a real fall is never walked "back up" straight');
  console.log(`\n${pass} ok, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERROR ' + (e && e.stack || e)); process.exit(1); });
