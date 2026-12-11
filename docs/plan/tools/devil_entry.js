// DEVIL'S ISLE WAY IN (WORKPLAN P2.1 FARROOM / P2.3 DEVILTUNNEL, 2026-12-10; testers Vykaax 2026-12-07: "far rooms never leave the GK landing
// room", "they spawn in and then crash into this wall instead of using the north tunnel"): dungeon_rooms.json devils_isle_caves had no entrance,
// no gatekeeperRoute and floors[].enter = null, so the room graph had no 'outside' -> floor link and swarm.js rgPlan answered "no way from here".
// This fills the way in FROM THE DATA (nothing typed by hand):
//   landing      = teleports_h5.json "Giran -> Devil Isle" (datapack teleport 1061; Clan Hall / Giran Castle land on the same point)
//   live link    = gk_live/Clarissa.json "Devil's Isle - 5000" (Giran gatekeeper)
//   floor check  = the landing lies on the lower caves' geodata (z band) -> floors[0].enter = walk in from the landing; the upper caves are
//                  entered from the lower caves (room_graph.js walkLinks finds the stairs / tunnels in the geodata)
// Written through manual_guard writeGuarded (kind 'room': dashboard room edits are kept). cave_dungeon.js carries the same values (CAVES extra /
// floorEnter), so a rebuild of the cave keeps them. Afterwards: node docs/plan/tools/room_graph.js --only devils_isle_caves --stitch-rooms-only
//   node docs/plan/tools/devil_entry.js [--dry]
'use strict';
const fs = require('fs'), path = require('path');
const MG = require('./manual_guard');
const GP = require('./geopath');
const ROOT = path.join(__dirname, '..', '..', '..'), DATA = path.join(ROOT, 'Scripts', 'data'), FILE = path.join(DATA, 'dungeon_rooms.json');
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const KEY = 'devils_isle_caves';

/** the way-in data for the cave entry d (pure apart from the data files it is handed) */
function wayIn(d, teleports, clarissa) {
  const tp = teleports.find(t => /^Giran -> Devil Isle$/i.test(String(t.desc || '')));
  if (!tp) throw new Error('teleports_h5.json has no "Giran -> Devil Isle"');
  const landing = [tp.x, tp.y, tp.z];
  const live = clarissa ? [].concat(...Object.values(clarissa.pages || {})).find(s => /devil'?s isle/i.test(s)) : null;
  const same = teleports.filter(t => /devils? isle/i.test(String(t.desc || '')) && t.x === tp.x && t.y === tp.y).map(t => `${t.desc} (${t.id})`);
  const fl = d.floors.findIndex(F => F.z && tp.z >= F.z[0] && tp.z <= F.z[1]);
  if (fl < 0) throw new Error(`the landing z ${tp.z} is in no floor band of ${d.name}`);
  return {
    landing, floor: fl,
    gatekeeperRoute: { town: 'Giran', gatekeeper: 'Clarissa', destination: "Devil's Isle", price: live && /(\d+)\s*&#\d+;\s*$/.test(live) ? Number(live.match(/(\d+)\s*&#\d+;\s*$/)[1]) : tp.price, landing, liveMenu: !!live,
      note: `Live text '${live ? live.replace(/\s*&#\d+;\s*$/, '') : '?'}' (gk_live/Clarissa.json; datapack price ${tp.price}). Datapack ${same.join(', ')} land at ${landing.join(',')} inside the lower caves' band (the Krantz hall). Walk through the north tunnel along the room graph (walls.md R16 DEVILTUNNEL).` },
    entrance: { x: landing[0], y: landing[1], z: landing[2], desc: "Giran gatekeeper Clarissa \"Devil's Isle\" landing in the lower caves (Zaken's Butcher Krantz hall). Every room is walked to along the room graph (doors, corridors, the north tunnel); the upper pirate tunnels are reached from the lower caves." },
    enter: (fi) => ({ how: 'walk', from: landing.slice(), npc: null, landing: null, note: fi === fl ? "Walk in from the Giran gatekeeper landing (Devil's Isle)." : "From the Devil's Isle landing through the lower caves (geodata stairs / tunnels)." }),
    sources: ['datapack teleports_h5.json (Giran -> Devil Isle)', 'gk_live/Clarissa.json', 'geopath.js'],
  };
}

if (require.main === module) {
  const dry = process.argv.includes('--dry');
  const all = rd(FILE), d = all.find(e => e.key === KEY);
  if (!d) { console.error('no ' + KEY + ' in dungeon_rooms.json'); process.exit(2); }
  let clar = null; try { clar = rd(path.join(DATA, 'gk_live', 'Clarissa.json')); } catch (e) { clar = null; }
  const W = wayIn(d, rd(path.join(DATA, 'teleports_h5.json')), clar);
  // the landing must stand on walkable geodata near its z (else the entry vertex cannot be placed)
  const ls = GP.layers(GP.toGeoX(W.landing[0]), GP.toGeoY(W.landing[1])) || [];
  const dz = ls.length ? Math.min(...ls.map(l => Math.abs(l.h - W.landing[2]))) : null;
  if (dz === null || dz > 64) { console.error(`landing ${W.landing.join(',')} is not on the geodata (nearest layer dz ${dz})`); process.exit(3); }
  d.gatekeeperRoute = W.gatekeeperRoute;
  d.entrance = W.entrance;
  d.floors.forEach((F, fi) => { F.enter = W.enter(fi); });
  d.sources = Array.from(new Set((d.sources || []).concat(W.sources)));
  d.wayIn = { by: 'devil_entry.js', at: new Date().toISOString() };
  console.log(`${d.name}: landing ${W.landing.join(',')} on floor ${W.floor + 1} (${d.floors[W.floor].name}), geodata dz ${dz}; gatekeeper ${W.gatekeeperRoute.gatekeeper} ${W.gatekeeperRoute.price} (live menu ${W.gatekeeperRoute.liveMenu})`);
  if (dry) { console.log('dry run: not written'); process.exit(0); }
  const bak = path.join(ROOT, 'Settings', 'backup', `dungeon_rooms_before_devil_entry_${Date.now()}.json`); fs.copyFileSync(FILE, bak);
  MG.writeGuarded(FILE, all, 'room', { who: 'devil_entry.js' });
  console.log('written (backup ' + path.relative(ROOT, bak) + ')');
}
module.exports = { wayIn, KEY };
