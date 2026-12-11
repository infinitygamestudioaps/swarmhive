// MITHRILDEEP-2026-12-10 (hunting.md, WORKPLAN P2.8): Mithril Mines' lower tunnels (floor 2) and deepest hall (floor 3) are reached ON FOOT down
// the spiral, not by Tarun's teleporter: docs/plan/tools/mithril_deep.js (geodata flood) walks from both crystal landings to every one of
// their 13 rooms, and the datapack crystal script (MithrilMinesTeleporter) sends nobody into them (the deepest-hall crystal only leads OUT:
// "Western Entrance" -> the top, "Northern Entrance" -> the middle floor). Their copied "assumed" teleporter entry made every adjacent-floor
// search run from the middle floor's landing to itself ("geopath 0 units"). This writes the walk entry (format of the other walk floors).
// Backup first; written through manual_guard (lock, format kept). Run room_graph.js --only mithril afterwards.
//   node docs/plan/tools/mithril_deep_fix.js [--dry]
'use strict';
const fs = require('fs'), path = require('path');
const MG = require('./manual_guard.js');
const ROOT = path.join(__dirname, '..', '..', '..'), FILE = path.join(ROOT, 'Scripts', 'data', 'dungeon_rooms.json');
const dry = process.argv.includes('--dry');
const all = JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^﻿/, ''));
const list = Array.isArray(all) ? all : (all.dungeons || Object.values(all));
const M = list.find(x => x.key === 'mithril'); if (!M) { console.log('no mithril'); process.exit(1); }
const EV = 'MITHRILDEEP 2026-12-10: geodata flood from both crystal landings (docs/plan/tools/mithril_deep.js) reaches every room of this floor on foot; no crystal teleports into it.';
const changes = [];
[[2, 'Walk down the spiral from the middle tunnels.'], [3, 'Walk down the spiral from the lower tunnels. Its Teleport Crystal only leads out: "Go to the Western Entrance of the Mines." (top) and "Go to the Northern Entrance of the Mines." (middle tunnels).']].forEach(([fi, note]) => {
  const F = M.floors[fi]; const was = JSON.stringify(F.enter);
  // from = a point on the floor ABOVE (the middle-floor crystal landing, like coalmines#1/#2 share one): swarm.js rgGraph then sees a floor
  // entered from floor 1 (src 1 != fi), never a free walk-in from outside
  F.enter = { how: 'walk', from: [175499, -181586, -904], npc: null, landing: null, note: note + ' ' + EV };
  delete F.entryPoint;
  changes.push(`floor ${fi} ${F.name}: enter ${was.slice(0, 80)}... -> walk; entryPoint removed`);
});
changes.forEach(c => console.log(c));
if (dry) { console.log('dry run, nothing written'); process.exit(0); }
const bak = path.join(ROOT, 'Scripts', 'data', 'history', 'dungeon_rooms_before_mithrildeep_' + Date.now() + '.json');
fs.mkdirSync(path.dirname(bak), { recursive: true }); fs.copyFileSync(FILE, bak); console.log('backup ' + bak);
MG.writeGuarded(FILE, all, 'room', { who: 'mithril_deep_fix.js' });
console.log('written');
