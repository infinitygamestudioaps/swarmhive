// MITHRILDEEP-2026-12-10 (hunting.md, WORKPLAN P2.8): is there a way from the Mithril Mines middle floor down to the lower tunnels and the
// deepest hall in the geodata? Flood fills (geopath_fast reach): FORWARD from the two crystal landings inside (where can you get to), and
// BACKWARD from the lower rooms / the deepest crystal (what can get to them), each walking only and walking + one-way DROPS off ledges (the
// raid-route rule: a fall is allowed, a climb is not; never lethal). Read-only: prints the result, writes Logs/mithril_deep.json.
//   node --max-old-space-size=6144 docs/plan/tools/mithril_deep.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const GF = require('./geopath_fast.js');
const d = require(path.join(ROOT, 'Scripts', 'data', 'dungeon_rooms.json'));
const arr = Array.isArray(d) ? d : (d.dungeons || Object.values(d));
const M = arr.find(x => /mithril/i.test(x.key || ''));
const C = (r) => { const c = Array.isArray(r.center) ? { x: r.center[0], y: r.center[1], z: r.center[2] } : r.center; return { x: Math.round(c.x), y: Math.round(c.y), z: Math.round(c.z) }; };
const CAP = 3e6;
// the crystal landings inside (datapack MithrilMinesTeleporter LOCS[1] "Enter the Mines" / LOCS[3] "Northern Entrance"): middle floor
const STARTS = [{ name: 'Enter the Mines landing', x: 175499, y: -181586, z: -904 }, { name: 'Northern Entrance landing', x: 179299, y: -182831, z: -224 }];
const rooms = []; [1, 2, 3].forEach(fi => M.floors[fi].rooms.forEach(r => { if (r.center) rooms.push(Object.assign({ floor: fi, id: r.id }, C(r))); }));
const DEEP = [{ name: 'crystal B (deepest hall)', x: 181941, y: -174614, z: -3568 }].concat(rooms.filter(r => r.floor === 2).slice(0, 3).map(r => ({ name: r.id, x: r.x, y: r.y, z: r.z })));
const out = { at: new Date().toISOString(), forward: [], backward: [] };
const fmt = (r) => r ? `${r.n} cells${r.capped ? ' (cap)' : ''}, z ${Math.round(r.minZ)}..${Math.round(r.maxZ)}, lowest ${r.lowest ? [r.lowest.x, r.lowest.y, r.lowest.z].join(',') : '-'}` : 'not on the geodata';
for (const s of STARTS) for (const drops of [false, true]) {
  const r = GF.reach(s.x, s.y, s.z, CAP, { drops }, 'out');
  const hit = r ? rooms.filter(m => r.has(m.x, m.y, m.z, 300)).map(m => m.id) : [];
  const row = { from: s.name, drops, n: r && r.n, minZ: r && r.minZ, maxZ: r && r.maxZ, lowest: r && r.lowest, reaches: hit,
    lower: hit.filter(h => /^mithril-3/.test(h)), deepest: hit.filter(h => /^mithril-4/.test(h)), crystalB: !!(r && r.has(181941, -174614, -3568, 300)) };
  out.forward.push(row);
  console.log(`FORWARD ${s.name} drops=${drops ? 'on ' : 'off'}: ${fmt(r)} | rooms ${hit.length} (lower ${row.lower.length}, deepest ${row.deepest.length}), crystal B ${row.crystalB ? 'YES' : 'no'}`);
}
for (const t of DEEP) for (const drops of [false, true]) {
  const r = GF.reach(t.x, t.y, t.z, CAP, { drops }, 'in');
  const hit = r ? rooms.filter(m => r.has(m.x, m.y, m.z, 300)).map(m => m.id) : [];
  const row = { to: t.name, drops, n: r && r.n, minZ: r && r.minZ, maxZ: r && r.maxZ, from: hit, middle: hit.filter(h => /^mithril-2/.test(h)),
    landings: STARTS.filter(s => r && r.has(s.x, s.y, s.z, 300)).map(s => s.name) };
  out.backward.push(row);
  console.log(`BACKWARD ${t.name} drops=${drops ? 'on ' : 'off'}: ${fmt(r)} | reachable from ${hit.length} rooms (middle ${row.middle.length}), landings: ${row.landings.join(', ') || 'none'}`);
}
fs.writeFileSync(path.join(ROOT, 'Logs', 'mithril_deep.json'), JSON.stringify(out, null, 1));
