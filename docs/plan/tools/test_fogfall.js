// FOGFALL 2026-12-16 (safety.md S5; LuckyStrikz log 2026-12-13 01:29-01:33): Rusty0ldtank's hunting team walk "to 169624,-115688" from
// 173352,-115928 on the FoG Top level ran as straight legs across the bowl; the whole party fell into the pool under the bridge, Warlordx died
// there and lay 18.5 h. Geodata 2026-12-16: the FoG ramp is open to the pool on its whole inner side. Guards:
//  - LAVAPATH-PURE dunFloorWalkPlan: same room-graph floor = 'room' (centrelines), target off it = 'refuse', no graph under me = 'old'
//  - the replay: both 2026-12-13 points lie on the FoG Top level of dungeon_rooms.json with a room graph -> 'room', never straight legs
//  - leadTeamWalk asks dunFloorWalkPlan BEFORE the move-together / geoWalk / straight-leg branches and walks rgWalk with team: true
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const a = SRC.indexOf('// LAVAPATH-PURE-BEGIN'), b = SRC.indexOf('// LAVAPATH-PURE-END');
t('the LAVAPATH pure block exists', a > 0 && b > a);
const F = new Function(SRC.slice(a, b) + '\nreturn { dunFloorWalkPlan };')();
const W = F.dunFloorWalkPlan;
t('same floor of a room-graph dungeon: the room route', W({ di: 3, fi: 0, graph: true }, { di: 3, fi: 0 }, 3736, 300) === 'room');
t('stairs between floors of the same dungeon: still the room route (rgWalk takes the floor links)', W({ di: 3, fi: 0, graph: true }, { di: 3, fi: 1 }, 5000, 300) === 'room');
t('target outside every dungeon: the room route OUT first (then the old walk from outside)', W({ di: 3, fi: 0, graph: true }, null, 3736, 300) === 'out');
t('target in the dungeon box but on no floor: refused', W({ di: 3, fi: 0, graph: true }, { di: 3, fi: -1 }, 3736, 300) === 'refuse');
t('target in another dungeon: refused', W({ di: 3, fi: 0, graph: true }, { di: 5, fi: 0 }, 3736, 300) === 'refuse');
t('a dungeon floor without a room graph: the old team walk', W({ di: 3, fi: 0, graph: false }, { di: 3, fi: 0 }, 3736, 300) === 'old');
t('the open field (no floor under me): the old team walk', W(null, null, 3736, 300) === 'old');
t('already there: nothing to walk', W({ di: 3, fi: 0, graph: true }, { di: 3, fi: 0 }, 200, 300) === 'here');

// replay against the real data: both points of the 2026-12-13 walk lie on a FoG floor that has a room graph
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'dungeon_rooms.json'), 'utf8'));
const list = Array.isArray(D) ? D : (D.dungeons || Object.values(D));
const fog = list.find(d => /forge/i.test(String(d.key || d.name || '')));
t('dungeon_rooms.json has Forge of the Gods', !!fog, list.length);
t('Forge of the Gods has a room graph (dungeon_graph/forge.json)', fs.existsSync(path.join(ROOT, 'Scripts', 'data', 'dungeon_graph', 'forge.json')));
const fnSrc = (name) => { const i = SRC.indexOf('function ' + name + '('); return SRC.slice(i, SRC.indexOf('\n}\n', i) + 2); };
const Z = new Function(fnSrc('zFloorIdx') + fnSrc('dzFloor') + '\nreturn { dzFloor };')();
const from = Z.dzFloor(list, 173352, -115928, -3664), to = Z.dzFloor(list, 169624, -115688, -3664);
t('replay 2026-12-13: the leader (173352,-115928,-3664) stood on a FoG floor', !!(from && from.d === fog && from.fi >= 0), from && { di: from.di, fi: from.fi });
t('replay: the walk target (169624,-115688,-3664) lies outside the FoG box (the team was walking out west)', to === null, to && { di: to.di, fi: to.fi });
t('replay: that walk now goes OUT by the room route, never straight legs across the bowl', from && W({ di: from.di, fi: from.fi, graph: true }, to, 3736, 300) === 'out');

// wiring in leadTeamWalk
const i0 = SRC.indexOf('async function leadTeamWalk('), body = SRC.slice(i0, SRC.indexOf('\nasync function ', i0 + 30));
const iPlan = body.indexOf('dunFloorWalkPlan('), iMt = body.indexOf('if (mtOn() && !huntWalk'), iGeo = body.indexOf('gw = await geoWalk('), iStraight = body.indexOf('const step = Math.min(d, g.stageDist)');
t('leadTeamWalk asks dunFloorWalkPlan', iPlan > 0);
t('... before the move-together, geoWalk and straight-leg branches', iPlan > 0 && iPlan < iMt && iPlan < iGeo && iPlan < iStraight, { iPlan, iMt, iGeo, iStraight });
t("'room' walks rgWalk with the team", /plan === 'room'[\s\S]{0,200}rgWalk\(a\.d, \{ x, y, z: tz \}, \{ team: true/.test(body));
t("'out' walks rgWalk { outside: true } with the team and stops when still inside", /plan === 'out'[\s\S]{0,200}rgWalk\(a\.d, \{ outside: true \}, \{ team: true/.test(body) && /still inside'\} — no straight legs/.test(body));
t("'refuse' returns false without walking", /plan === 'refuse'\) \{[^\n]*return false; \}/.test(body));
console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
