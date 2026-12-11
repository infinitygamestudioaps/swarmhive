// FLOORLINKKEEP-2026-12-11: undo the 2026-12-10 22:04 floor_links.js run for every dungeon EXCEPT Mithril Mines.
// That run (all dungeons, no --only) re-ordered the floor links (the room graphs address them by index: FoG's lava stairs took Klein's
// slot -> the Lower level unreachable) and dropped the live marks it rebuilds from Logs/floor_*.html, which this PC no longer has
// (Cruma: Ponti / Penelope / the Core cubic back to datapack values). Restores floors[].links + entryLinks from the backup taken right
// before that run; Mithril keeps its new links. Backup of the current file first; written through manual_guard.
//   node docs/plan/tools/floorlinks_restore.js [--dry]
'use strict';
const fs = require('fs'), path = require('path');
const MG = require('./manual_guard.js');
const ROOT = path.join(__dirname, '..', '..', '..'), FILE = path.join(ROOT, 'Scripts', 'data', 'dungeon_rooms.json');
const BAK = path.join(ROOT, 'Settings', 'backup', 'dungeon_rooms_before_floorlinks_2026-12-10T21-04-03-837Z.json');
const KEEP = new Set(['mithril']);
const dry = process.argv.includes('--dry');
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const list = (j) => Array.isArray(j) ? j : (j.dungeons || Object.values(j));
const all = rd(FILE), old = list(rd(BAK));
let n = 0;
list(all).forEach(d => {
  if (KEEP.has(d.key)) return;
  const o = old.find(x => x.key === d.key); if (!o) return;
  const was = JSON.stringify([(d.floors || []).map(F => F.links || null), d.entryLinks || null]);
  (d.floors || []).forEach((F, i) => { const OF = (o.floors || [])[i]; if (!OF) return; if (OF.links) F.links = OF.links; else delete F.links; });
  if (o.entryLinks) d.entryLinks = o.entryLinks; else delete d.entryLinks;
  if (JSON.stringify([(d.floors || []).map(F => F.links || null), d.entryLinks || null]) !== was) { n++; console.log('restored ' + d.key); }
});
console.log(n + ' dungeon(s) restored');
if (dry) { console.log('dry run, nothing written'); process.exit(0); }
const bak = path.join(ROOT, 'Scripts', 'data', 'history', 'dungeon_rooms_before_floorlinkkeep_' + Date.now() + '.json');
fs.mkdirSync(path.dirname(bak), { recursive: true }); fs.copyFileSync(FILE, bak); console.log('backup ' + bak);
MG.writeGuarded(FILE, all, 'room', { who: 'floorlinks_restore.js' });
console.log('written');
