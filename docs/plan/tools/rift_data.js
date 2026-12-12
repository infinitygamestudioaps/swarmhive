// RIFT-2026-12-12 (owner: Dimensional Rift guide, Grigory #swarmhive 08:08/08:18): builds Scripts/data/rift.json from the L2J H5 datapack.
//   node docs/plan/tools/rift_data.js [path to dimensionalRift.xml]
// Sources: datapack data/dimensionalRift.xml (rooms + spawns per area), Scripts/data/spawns_npc_h5.json (Rift Posts 31488-31493, Dimensional
// Gate Keepers 31494-31507, Gatekeeper Ziggurats), npcs_h5.json (names / levels), drops_h5.json (what a room is worth), catacombs.json (dungeons).
// Tier level bands + costs = L2J defaults from the owner's guide (VERIFY live: costs are server config).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const D = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', f), 'utf8').replace(/^﻿/, ''));
const XML = process.argv[2] || path.join(ROOT, '..', 'datapack_h5', 'dp', 'src', 'main', 'resources', 'data', 'dimensionalRift.xml');
const x = fs.readFileSync(XML, 'utf8');
const npcs = D('npcs_h5.json'), drops = D('drops_h5.json').monsters || {}, spawns = D('spawns_npc_h5.json');
const cats = (() => { const c = D('catacombs.json'); return Array.isArray(c) ? c : (c.dungeons || Object.values(c)); })();
const TIERS = [
  { n: 1, name: 'Recruit', min: 20, max: 30, cost: 18, post: 31488 }, { n: 2, name: 'Soldier', min: 31, max: 41, cost: 21, post: 31489 },
  { n: 3, name: 'Officer', min: 42, max: 51, cost: 24, post: 31490 }, { n: 4, name: 'Captain', min: 52, max: 61, cost: 27, post: 31491 },
  { n: 5, name: 'Commander', min: 62, max: 71, cost: 30, post: 31492 }, { n: 6, name: 'Hero', min: 72, max: 99, cost: 33, post: 31493 }];
const ENCH = { 951: 'EWC', 952: 'EAC', 955: 'EWD', 956: 'EAD', 947: 'EWB', 948: 'EAB', 729: 'EWA', 730: 'EAA', 959: 'EWS', 960: 'EAS', 6575: 'Blessed EWC', 6576: 'Blessed EAC', 6571: 'Blessed EWB', 6572: 'Blessed EAB' };
const sp = (id) => spawns.find(s => Number(s.id) === id);
const rooms = {}; let area = 0, room = 0; const re = /<area type="(\d)">|<room id="(\d+)">|<spawn mobId="(\d+)" count="(\d+)" delay="(\d+)"/g; let m;
while ((m = re.exec(x))) {
  if (m[1]) { area = +m[1]; rooms[area] = {}; continue; }
  if (m[2]) { room = +m[2]; rooms[area][room] = { mobs: [], boss: false, worth: [] }; continue; }
  const id = +m[3], n = npcs[id] || {}, R = rooms[area][room];
  R.mobs.push({ id, name: n.n || String(id), lvl: n.l || 0, count: +m[4], respawn: +m[5] });
  if (/RaidBoss/i.test(n.ty || '') || /^Anakazel$/i.test(n.n || '')) R.boss = true;
  ((drops[id] || {}).k || []).forEach(r => { if (ENCH[r[0]]) R.worth.push(`${ENCH[r[0]]} ${Math.round(r[3] * 100) / 100}% from ${n.n}`); });
}
const tiers = TIERS.map(t => { const p = sp(t.post); return Object.assign({}, t, { postAt: p ? { x: p.x, y: p.y, z: p.z } : null }); });
const posts = tiers.map(t => t.postAt).filter(Boolean);
const cx = Math.round(posts.reduce((a, p) => a + p.x, 0) / posts.length), cy = Math.round(posts.reduce((a, p) => a + p.y, 0) / posts.length);
// the waiting room = the datapack zone rift_between_worlds_waitroom (zones/no_summon_friend.xml); the rooms start right next to it (x < -115515)
const waiting = { x: cx, y: cy, z: posts[0].z, xMin: -115608, xMax: -113976, yMin: -182380, yMax: -177851, zMin: -6949, zMax: -6449 };
// every Dimensional Gate Keeper and the dungeon whose outer Ziggurat stands next to it (catacombs.json entranceNpc)
const gateKeepers = spawns.filter(s => Number(s.id) >= 31494 && Number(s.id) <= 31507).map(s => {
  let best = null, bd = 1e9; cats.forEach(c => { const e = c.entranceNpc; if (!e) return; const d = Math.hypot(e.x - s.x, e.y - s.y); if (d < bd && Math.abs(e.z - s.z) < 800) { bd = d; best = c; } });
  return { id: Number(s.id), x: s.x, y: s.y, z: s.z, dungeon: best && bd < 3000 ? best.name : null, zigDist: Math.round(bd) };
});
const out = { _readme: 'RIFT-2026-12-12: Dimensional Rift data (docs/plan/tools/rift_data.js from the L2J H5 datapack). Tier bands / costs = L2J defaults: VERIFY live. A room is recognised by its monster ids (unique per room). Timers are NOT here: L2Toggle changes them (Grigory: 30 min a room), the bot watches the teleport instead.',
  generated: new Date().toISOString(), fragment: 7079, minParty: 2, tiers, waiting, gateKeepers, rooms, bossIds: [25333, 25334, 25335, 25336, 25337, 25338] };
fs.writeFileSync(path.join(ROOT, 'Scripts', 'data', 'rift.json'), JSON.stringify(out, null, 1));
console.log(`rift.json: ${tiers.length} tiers, ${Object.values(rooms).reduce((a, r) => a + Object.keys(r).length, 0)} rooms, ${gateKeepers.length} gate keepers (${gateKeepers.filter(g => g.dungeon).length} with their dungeon), waiting room ${cx},${cy}`);
gateKeepers.forEach(g => console.log(`  ${g.id} ${g.dungeon || '?'} (${g.zigDist} from the Ziggurat)`));
Object.keys(rooms).forEach(a => Object.keys(rooms[a]).forEach(r => { const R = rooms[a][r]; if (R.worth.length || R.boss) console.log(`  ${TIERS[a - 1].name} room ${r}${R.boss ? ' BOSS' : ''}: ${R.worth.join('; ')}`); }));
