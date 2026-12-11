// GUARD TEST (WORKPLAN P2.1 FARROOM + P2.3 DEVILTUNNEL, 2026-12-10; requirements hunting.md FARROOM, walls.md R16 DEVILTUNNEL).
// Testers Vykaax 2026-12-07: "Select an early room and they make it, select a far room and they don't even try" (Devil's Isle, FoG) and
// "They spawn in and then crash into this wall instead of using the north tunnel". Found: dungeon_rooms.json devils_isle_caves had no
// entrance / gatekeeperRoute / floors[].enter / floor links and no room graph (Logs/dungeon.log "no way from here to Lower caves ...").
// Fixed by docs/plan/tools/devil_entry.js (way in from the datapack teleport + Clarissa's live menu) and room_graph.js (graph, ramps between the
// two cave floors found in the geodata). This test proves with the ROOMGRAPH-PURE planner of Scripts_dev/swarm.js that EVERY room of both
// floors has a route from the Devil's Isle gatekeeper landing, and that every leg of those routes is wall-free in the geodata.
//   node docs/plan/tools/test_devil_rooms.js      (exit code 1 when a check fails)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const geo = require('./geopath');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i + 1); if (i < 0 || j < i) throw new Error('block not found: ' + a); return src.slice(i, j); };
const num = (v) => typeof v === 'bigint' ? Number(v) : (Number(v) || 0);
const M = new Function('num', cut('// ROOMGRAPH-PURE-BEGIN', '// ROOMGRAPH-PURE-END') + '\nreturn { rgBuild, rgPlan, rgLocate, rgRoomVertex, rgZf };')(num);
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const DATA = path.join(ROOT, 'Scripts', 'data');
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };

const D0 = rd(path.join(DATA, 'dungeon_rooms.json')).find(d => d.key === 'devils_isle_caves');
check(!!D0, "dungeon_rooms.json has devils_isle_caves");
if (!D0) process.exit(1);
const gf = path.join(DATA, 'dungeon_graph', 'devils_isle_caves.json');
check(fs.existsSync(gf), 'room graph file Scripts/data/dungeon_graph/devils_isle_caves.json exists');
if (!fs.existsSync(gf)) process.exit(1);
const G = rd(gf);
const d = Object.assign({}, D0, { floors: D0.floors.map((F, i) => Object.assign({}, F, { graph: G.floors[i] && G.floors[i].graph })) });

// ---- 1) the way in comes from the data (datapack teleport + live gatekeeper menu), not typed by hand -------------------------------
const tp = rd(path.join(DATA, 'teleports_h5.json')).find(t => t.desc === 'Giran -> Devil Isle');
const L = tp ? { x: tp.x, y: tp.y, z: tp.z } : null;
check(!!L, `datapack teleport "Giran -> Devil Isle" found (${L ? [L.x, L.y, L.z].join(',') : '-'})`);
check(!!(D0.entrance && L && D0.entrance.x === L.x && D0.entrance.y === L.y && D0.entrance.z === L.z), 'entrance = the Devil\'s Isle gatekeeper landing');
check(!!(D0.gatekeeperRoute && D0.gatekeeperRoute.gatekeeper === 'Clarissa' && D0.gatekeeperRoute.liveMenu === true && String(D0.gatekeeperRoute.landing) === String([L.x, L.y, L.z])), 'gatekeeperRoute: Giran Clarissa "Devil\'s Isle" (live menu), landing = the datapack landing');
check(D0.floors.every(F => F.enter && F.enter.how === 'walk' && String(F.enter.from) === String([L.x, L.y, L.z])), 'every floor: enter = walk in from the landing (was null)');
check(M.rgZf(d, L.z) === 0, 'the landing lies in the lower caves\' band (floor 1)');
check(d.floors.every(F => F.graph && F.graph.v.length && F.graph.e.length), `both floors have a room graph (${d.floors.map(F => F.graph ? F.graph.v.length + 'v/' + F.graph.e.length + 'e' : 'none').join(', ')})`);
const up = (D0.floors[0].links || []).filter(l => l.kind === 'walk' && l.to === 1 && l.verified === 'geodata'), down = (D0.floors[1].links || []).filter(l => l.kind === 'walk' && l.to === 0 && l.verified === 'geodata');
check(up.length >= 1 && down.length === up.length, `floor links lower <-> upper caves from the geodata (${up.length} ramps up: ${up.map(l => `${l.at.x},${l.at.y},${l.at.z}`).join(' | ')})`);

// ---- 2) every room of both floors has a route from the landing (outside -> enter, and from a party standing on the landing) -----------
const RG = M.rgBuild(d);
const rooms = []; d.floors.forEach((F, fi) => (F.rooms || []).forEach(r => { if ((r.polyInfo || {}).quality !== 'duplicate' && !r.mergedInto) rooms.push({ r, fi }); }));
// a leg is a WALL when the straight move is refused in BOTH directions by both geopath rules: lineClear (land) and legOk (the server's move
// rule incl. swims in the flooded east caves). One direction alone is the known rasterisation / one-way-NSWE difference (room_graph.js
// symmetrize: the graph keeps only two-way steps, the Bresenham line differs per direction).
const legFree = (a, b) => geo.lineClear(a, b) || geo.lineClear(b, a) || geo.legOk(a, b) || geo.legOk(b, a);
const legsBad = (plan, from) => { let bad = 0, n = 0, prev = from; const where = []; plan.steps.forEach(s => { if (s.do !== 'walk' && s.do !== 'stairs') { prev = null; return; } (s.pts || []).forEach(p => { if (prev) { n++; if (!legFree(prev, p)) { bad++; if (where.length < 3) where.push(`${prev.x},${prev.y} -> ${p.x},${p.y}`); } } prev = p; }); }); return { bad, n, where }; };
const noOut = [], noLanding = [], walled = []; let legs = 0, farRooms = 0;
rooms.forEach(({ r, fi }) => {
  const p1 = M.rgPlan(RG, { start: 'outside' }, { room: r.id });
  if (!p1.ok || !p1.steps.length || p1.steps[0].do !== 'enter' || p1.steps[0].floor !== 0) noOut.push(`${r.id}: ${p1.why || 'first step ' + (p1.steps[0] || {}).do}`);
  const p2 = M.rgPlan(RG, L, { room: r.id });
  if (!p2.ok) { noLanding.push(`${r.id}: ${p2.why}`); return; }
  if (p2.rooms > 1) farRooms++;
  const lb = legsBad(p2, L); legs += lb.n; if (lb.bad) walled.push(`${r.id}: ${lb.bad} legs (${lb.where.join('; ')})`);
  if (fi === 1 && !p2.steps.some(s => s.do === 'stairs' || (s.floor === 1 && s.do === 'walk'))) noLanding.push(`${r.id}: no walk onto the upper caves`);
});
const n0 = rooms.filter(x => x.fi === 0).length, n1 = rooms.filter(x => x.fi === 1).length;
check(n0 >= 50 && n1 >= 16, `rooms counted: lower caves ${n0}, upper caves ${n1}`);
check(!noOut.length, `FARROOM: every room has a route from outside (enter the lower caves at the landing, then room by room)${noOut.length ? ' - missing: ' + noOut.slice(0, 5).join(' | ') : ''}`);
check(!noLanding.length, `FARROOM: every room of both floors has a route from a party standing on the landing (${rooms.length - noLanding.length}/${rooms.length})${noLanding.length ? ' - missing: ' + noLanding.slice(0, 5).join(' | ') : ''}`);
check(farRooms >= rooms.length / 2, `FARROOM: far rooms are walked room by room through other rooms (${farRooms} routes pass more than one room)`);
check(!walled.length && legs > 500, `DEVILTUNNEL: no leg of any route from the landing crosses a geodata wall (${legs} legs checked)${walled.length ? ' - walls: ' + walled.slice(0, 4).join(' | ') : ''}`);

// ---- 3) the far upper room is reached over the ramp, not by a straight line ---------------------------------------------------------
const far = M.rgPlan(RG, L, { room: 'devils_isle_caves-2-16' });
check(far.ok && far.steps.some(s => s.do === 'stairs' || (s.do === 'walk' && s.floor === 1)) && far.len > Math.hypot(52232 - L.x, 218936 - L.y), `far upper room 2-16: ${far.ok ? far.text.slice(0, 160) : far.why}`);

// ---- 4) the defect stays visible: the data as the testers had it (no graph, no floor links) gives no way ---------------------------
const bare = Object.assign({}, D0, { entrance: null, entryLinks: [], floors: D0.floors.map(F => Object.assign({}, F, { enter: null, links: [], graph: null })) });
const pb = M.rgPlan(M.rgBuild(bare), L, { room: 'devils_isle_caves-1-5' });
check(!pb.ok, `mutation: without the room graph the planner has no way (${pb.why})`);
{ // the walk south to room 1-5 first leaves the Krantz hall NORTH-east (L2: smaller y = north) through the tunnel, never the straight line south
  const p5 = M.rgPlan(RG, L, { room: 'devils_isle_caves-1-5' }), pts = [].concat(...(p5.steps || []).map(s => s.pts || []));
  const first = pts.slice(0, 20), minY = Math.min(...first.map(q => q.y));
  check(p5.ok && minY < L.y - 1000 && first.every(q => q.y < L.y + 500), `DEVILTUNNEL: landing -> far south room 1-5 starts through the north tunnel (first 20 waypoints reach y ${minY}, landing y ${L.y})`);
}
check(!legFree(L,{ x: 49080, y: 220536, z: -3584 }), 'mutation: the straight line from the landing to the far south room 1-5 IS a wall for the leg check (the beeline the testers saw)');
const noLinks =Object.assign({}, d, { floors: d.floors.map(F => Object.assign({}, F, { links: [] })) });
const pn = M.rgPlan(M.rgBuild(noLinks), L, { room: 'devils_isle_caves-2-3' });
check(!pn.ok, `mutation: without the ramps lower <-> upper caves an upper room is unreachable (${pn.why})`);

console.log(fails ? `\n${fails} check(s) FAILED` : '\nall checks passed');
process.exit(fails ? 1 : 0);
