// FARROOM-FOG-2026-12-10 (hunting.md FARROOM, WORKPLAN P2.1; Grigory 2026-12-07 19:44: "All my bots who farm fog just afk at entrance";
// Vykaax 17:28: "select a far room and they don't even try to make the journey").
// Found: a party standing at a walk-in entrance is outside the dungeon, but rgPlan placed it by height alone. The FoG entrance (z -2432)
// lies within 300 of the Hall of Flames band (-2300..-500, a floor only the Klein teleporter reaches) -> every re-plan from the entrance said
// "no walkable way ... from Hall of Flames" and the party stood there. Same for every catacomb / necropolis, Cruma, Ant Nest, Cave of Trials
// (0 rooms from their entrance). Fix: ROOMGRAPH-PURE rgNearEntrance - near a walk-in entrance the outside is a start too.
// Second part: a refused room trip says why on the party card (swarm.js state.roomFail -> partystatus.js "CAN'T REACH ROOM").
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i + 1); if (i < 0 || j < i) throw new Error('block not found: ' + a); return src.slice(i, j); };
const num = (v) => typeof v === 'bigint' ? Number(v) : (Number(v) || 0);
const blk = cut('// ROOMGRAPH-PURE-BEGIN', '// ROOMGRAPH-PURE-END');
const M = new Function('num', blk + '\nreturn { rgBuild, rgPlan, rgZf, rgNearEntrance };')(num);
const OLD = new Function('num', blk.replace('function rgNearEntrance(d, p) {', 'function rgNearEntrance(d, p) { return null;') + '\nreturn { rgBuild, rgPlan };')(num);
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const DATA = path.join(ROOT, 'Scripts', 'data');
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };
const withGraph = (D0) => { const G = rd(path.join(DATA, 'dungeon_graph', D0.key + '.json')); return Object.assign({}, D0, { floors: D0.floors.map((F, i) => Object.assign({}, F, { graph: G.floors[i] && G.floors[i].graph })) }); };
const roomsOf = (d) => { const out = []; d.floors.forEach(F => (F.rooms || []).forEach(r => { if ((r.polyInfo || {}).quality !== 'duplicate' && !r.mergedInto) out.push(r); })); return out; };
const ALL = rd(path.join(DATA, 'dungeon_rooms.json'));

// 1) FoG: the entrance is placed in the Hall of Flames band by height (the defect), but every room is planned from it now
const F0 = ALL.find(d => d.key === 'forge'), fog = withGraph(F0), E = F0.entrance;
check(M.rgZf(fog, E.z) === 2, `the FoG entrance z ${E.z} falls into floor 2 "${fog.floors[2].name}" by height alone (the cause)`);
check(!!M.rgNearEntrance(fog, E), 'rgNearEntrance: the entrance point is next to the walk-in entrance');
check(!M.rgNearEntrance(fog, { x: E.x + 5000, y: E.y, z: E.z }), 'rgNearEntrance: 5000 away is not');
check(!M.rgNearEntrance(fog, { x: E.x, y: E.y, z: E.z - 2000 }), 'rgNearEntrance: 2000 below is not');
const R1 = M.rgBuild(fog), R0 = OLD.rgBuild(fog), fr = roomsOf(fog);
const okNow = fr.filter(r => M.rgPlan(R1, E, { room: r.id }).ok).length, okOld = fr.filter(r => OLD.rgPlan(R0, E, { room: r.id }).ok).length;
check(okNow === fr.length, `FoG: every room (${okNow}/${fr.length}) has a route from a party standing at the entrance`);
check(okOld < 10, `mutation: without rgNearEntrance only ${okOld}/${fr.length} FoG rooms are planned from the entrance (the testers' "afk at entrance")`);
const far = M.rgPlan(R1, E, { room: fr.filter(r => /forge-2-/.test(r.id)).pop().id });
check(far.ok && far.steps.some(s => s.floor === 1), `FoG: a lower-level room is walked down floor by floor (${far.ok ? far.text.slice(0, 140) : far.why})`);

// 2) no dungeon gets worse from its entrance; the catacombs / Cruma / Ant Nest / Cave of Trials now plan every room
const better = [];
for (const D0 of ALL) {
  if (!D0.entrance || !fs.existsSync(path.join(DATA, 'dungeon_graph', D0.key + '.json'))) continue;
  const d = withGraph(D0), a = M.rgBuild(d), b = OLD.rgBuild(d), rs = roomsOf(d);
  const now = rs.filter(r => M.rgPlan(a, D0.entrance, { room: r.id }).ok).length, old = rs.filter(r => OLD.rgPlan(b, D0.entrance, { room: r.id }).ok).length;
  if (now < old) check(false, `${D0.key}: fewer rooms from the entrance than before (${now} < ${old})`);
  if (now > old) better.push(`${D0.key} ${old}->${now}`);
}
check(better.length >= 10, `rooms planned from the entrance, better in ${better.length} dungeons, worse in none (${better.slice(0, 6).join(', ')} ...)`);

// 3) the refusal says why on the party card
check(/if \(isLeader\(\)\) state\.roomFail = \{ at: new Date\(\)\.toISOString\(\), room: r\.name \|\| r\.id, dungeon: \(d && d\.name\) \|\| '', why: String\(res\.why/.test(src), 'a refused room trip stores its reason (state.roomFail, leader)');
check(/dungeonLog\(`in the room: [^\n]*state\.roomFail = null; return true; \}/.test(src), 'a room reached clears it');
check(/roomFail: state\.roomFail && Date\.now\(\) - \(Date\.parse\(state\.roomFail\.at\) \|\| 0\) < 2 \* 3600000 \? state\.roomFail : null,/.test(src), 'swarm_state carries it for 2 h');
const PS = fs.readFileSync(path.join(ROOT, 'Dashboard', 'partystatus.js'), 'utf8');
check(/const rf = c && c\.roomFail;[^\n]*\n[^\n]*<b>CAN'T REACH ROOM<\/b> \$\{esc\(rf\.room/.test(PS), 'the party card shows CAN\'T REACH ROOM + the reason');
console.log(fails ? `\n${fails} check(s) FAILED` : '\nall checks passed');
process.exit(fails ? 1 : 0);
