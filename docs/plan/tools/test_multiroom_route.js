// test_multiroom_route.js - requirement walls.md R14 (MULTIROOM-2026-12-03, tester Grigory 2026-12-03, Catacomb of the Heretic, 2 rooms chosen in
// Hive: "after he clear one room, he stuck in wall and cant find path ... he just ignore path and my order just trying to kill somebody in different
// room"). The rotation moved on to the next room (hunt polygon = that room); the leader stood OUTSIDE it at its wall and every monster inside it
// went to wallApproach = a straight move into the wall. Pure decisions + source checks (no game, no live files).
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const grab = (name) => { const i = SRC.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0; for (let k = SRC.indexOf('{', i); k < SRC.length; k++) { if (SRC[k] === '{') d++; else if (SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };
const R = new Function(grab('roomTargetDecide') + '\n' + grab('roomChaseDecide') + '\nreturn { roomTargetDecide, roomChaseDecide };')();
// the tester's case: target inside the chosen room, behind a wall, I stand outside that room
t('MULTIROOM: target in our room behind a wall, me OUTSIDE the room = the room path (route), never the straight approach', R.roomTargetDecide({ visible: false, inPoly: true, meIn: false }) === 'route');
t('MULTIROOM: me in another dungeon room than the target (polygon covers both) = route', R.roomTargetDecide({ visible: false, inPoly: true, meIn: true, meRoom: 'heretic-1-straight-g', mobRoom: 'heretic-1-straight-b' }) === 'route');
t('MULTIROOM: same room behind a pillar = the old corner approach', R.roomTargetDecide({ visible: false, inPoly: true, meIn: true, meRoom: 'heretic-1-straight-b', mobRoom: 'heretic-1-straight-b' }) === 'approach');
t('MULTIROOM: in a hallway / unknown room (no room id) inside the polygon = the old approach', R.roomTargetDecide({ visible: false, inPoly: true, meIn: true, meRoom: '', mobRoom: 'x' }) === 'approach' && R.roomTargetDecide({ visible: false, inPoly: true, meIn: true, meRoom: null, mobRoom: null }) === 'approach');
t('MULTIROOM: old rules kept (visible = attack, outside the polygon = drop, no polygon = approach)', R.roomTargetDecide({ visible: true, inPoly: true, meIn: false }) === 'attack' && R.roomTargetDecide({ visible: false, inPoly: false, meIn: false }) === 'drop' && R.roomTargetDecide({ visible: false, inPoly: null }) === 'approach' && R.roomTargetDecide({ visible: false, inPoly: true }) === 'approach');
t('MULTIROOM: a team route walk still drops (ROOMCHASE), a hit on me still fights', R.roomChaseDecide({ visible: false, hitMe: false, teamWalk: true, inPoly: true, meIn: false }) === 'drop' && R.roomChaseDecide({ visible: false, hitMe: true, teamWalk: false, inPoly: true, meIn: false }) === 'attack');
t('MULTIROOM: outside a team walk the room path reaches srvAttack', R.roomChaseDecide({ visible: false, hitMe: false, teamWalk: false, inPoly: true, meIn: false }) === 'route');
// host wiring
const sa = grab('srvAttack');
t('MULTIROOM: srvAttack passes meIn / meRoom / mobRoom (only when the target is inside the polygon) and routes instead of wallApproach',
  /const ip = huntPolyHas\(m\), dec = roomChaseDecide\(\{ visible: false, hitMe: false, teamWalk: tw, inPoly: ip, meIn: ip === true \? huntPolyHas\(Me\) : null, meRoom: ip === true \? huntRoomAt\(Me\) : null, mobRoom: ip === true \? huntRoomAt\(m\) : null \}\)/.test(sa)
  && /else if \(dec === 'route'\) roomRouteApproach\(o, m\);[^\n]*? else wallApproach\(o, m\);/.test(sa) && /Send\.Attack\(o\)/.test(sa));
const ra = grab('roomRouteApproach');
t('MULTIROOM: the room path reuses walkToInner (room-graph centrelines + doors, geoWalk) - no straight MoveBackwardToLocation', /walkToInner\(num\(m\.X\), num\(m\.Y\), num\(m\.Z\), 150, 30000, abort\)/.test(ra) && !/MoveBackwardToLocation/.test(ra));
t('MULTIROOM: one room walk at a time, stops when the target is in sight / dead / gone / a new task', /if \(ROOMROUTE\.busy \|\|/.test(ra) && /canSee\(mm\)/.test(ra) && /interrupted\(g0\)/.test(ra) && /ROOMROUTE\.busy = false/.test(ra));
t('MULTIROOM: walkToInner takes the room graph first inside a dungeon', /async function walkToInner\([\s\S]{0,1200}rgWalkInside\(x, y, z, dist, until, abort\)/.test(SRC));
const hr = grab('huntRoomAt');
t('MULTIROOM: huntRoomAt = the dungeon_rooms.json room on the creature\'s floor (merged id), \'\' in a hallway, null outside a dungeon', /dzFloor\(dungeonRooms\(\), x, y, num\(p\.Z\)\)/.test(hr) && /String\(r\.mergedInto \|\| r\.id\)/.test(hr) && /return r \? [^:]+ : '';/.test(hr));
// pure check of huntRoomAt on a fake 2-room floor
{
  const inPolygon = new Function(grab('inPolygon') + '\nreturn inPolygon;')();
  const D = [{ bbox: [0, 10000, 0, 10000], floors: [{ z: [-100, 100], rooms: [{ id: 'A', poly: [[0, 0], [1000, 0], [1000, 1000], [0, 1000]] }, { id: 'B', poly: [[2000, 0], [3000, 0], [3000, 1000], [2000, 1000]] }] }] }];
  const fn = new Function('num', 'dungeonRooms', 'dzFloor', 'inPolygon', 'roomPolyPts', hr + '\nreturn huntRoomAt;');
  const dz = (Dd, x, y, z) => { const d = Dd[0]; if (x < d.bbox[0] || x > d.bbox[1] || y < d.bbox[2] || y > d.bbox[3]) return null; const f = d.floors[0]; return z >= f.z[0] && z <= f.z[1] ? { d, fi: 0, f } : { d, fi: -1, f: null }; };
  const H = fn(Number, () => D, dz, inPolygon, (r) => r.poly.map(p => ({ x: p[0], y: p[1] })));
  t('MULTIROOM: huntRoomAt tells the two rooms apart (A / B), hallway \'\', outdoors null', H({ X: 500, Y: 500, Z: 0 }) === 'A' && H({ X: 2500, Y: 500, Z: 0 }) === 'B' && H({ X: 1500, Y: 500, Z: 0 }) === '' && H({ X: 50000, Y: 500, Z: 0 }) === null);
}
console.log(`multiroom route: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
