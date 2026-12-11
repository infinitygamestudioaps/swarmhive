// MITHRILDEEP-2026-12-10 guard (hunting.md MITHRILDEEP, WORKPLAN P2.8): the Mithril Mines lower tunnels + deepest hall are a walk down the
// spiral, every crystal shows ITS OWN menu, no floor is entered from a point outside its own height band, and no fake "0 units" floor walk.
//   node docs/plan/tools/test_mithrildeep.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
const src = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

// ---- crystal menus per spawn (datapack MithrilMinesTeleporter: the page depends on where the crystal stands)
const MENUS = require('./npc_menus.js');
const at = (x, y) => MENUS.menuAt(32652, x, y).teleports.map(q => q.text + '>' + q.dest.z).sort().join(' | ');
// PKGSKIP-2026-12-11: the crystal pages come from the L2J datapack copy (Scripts/data/dp/ai_teleports + dp/html_teleporter), which the public
// package does not ship -> only these 3 per-spawn menu checks are skipped there
const DPDIR = path.join(ROOT, 'Scripts', 'data', 'dp');
if (fs.existsSync(path.join(DPDIR, 'ai_teleports')) && fs.existsSync(path.join(DPDIR, 'html_teleporter'))) {
  t('west entrance crystal: Leave (outside) + Enter (middle floor)', at(173147, -173762) === 'Enter the Mines.>-904 | Leave the Mines.>3440');
  t('deepest-hall crystal: only ways OUT (Western Entrance = top, Northern Entrance = middle)', at(181941, -174614) === 'Go to the Northern Entrance of the Mines.>-224 | Go to the Western Entrance of the Mines.>3480');
  t('middle crystal: its own page 03 (Leave -> north entrance, Enter -> middle landing)', at(179560, -182956) === 'Enter the Mines.>-904 | Leave the Mines.>-360');
} else console.log('skip crystal menu checks (3): need the datapack copy Scripts/data/dp/ai_teleports + dp/html_teleporter (not in the public package)');
t('an NPC without per-spawn pages: menuAt = menuOf', JSON.stringify(MENUS.menuAt(30483, 0, 0).teleports) === JSON.stringify(MENUS.menuOf(30483).teleports));
t('floor_links.js reads each spawn\'s own menu (menuAt)', /MENUS\.menuAt\(s\.id, s\.x, s\.y\)/.test(src('floor_links.js')));

// ---- FLOORLINKKEEP-2026-12-11: a floor_links.js rerun keeps each link's slot (room graphs address links by index) and live marks
const FL = require('./floor_links.js');
const kl = (k, to, npc, extra) => Object.assign({ kind: k, to, npc: npc ? { id: npc } : undefined, at: { x: to, y: 0, z: 0 } }, extra || {});
const oldL = [kl('npc', 2, 31540), kl('npc', 1, 32645), kl('walk', 1, 0, { id: 'fog-lava-stairs', verified: true })];
const nowL = [kl('walk', 1, 0, { id: 'fog-lava-stairs', verified: true }), kl('npc', 2, 31540), kl('npc', 1, 32645), kl('npc', 3, 99999)];
t('floor_links keepLinks: the FoG order stays Klein, Chandra, lava stairs; a new link goes to the end',
  FL.keepLinks(oldL, nowL).map(l => l.id || l.npc.id).join(',') === '31540,32645,fog-lava-stairs,99999');
const live = [kl('device', 1, 31843, { verified: 'live 2026-10-10 (Dagger1)', linkText: 'I am ready to face Core!' })];
t('floor_links keepLinks: a live-tested link is never replaced by an untested datapack copy (the Cruma cubic)',
  FL.keepLinks(live, [kl('device', 1, 31843, { verified: false, linkText: 'Go back to the 2nd floor.' })])[0].linkText === 'I am ready to face Core!');
t('floor_links.js runs only from the command line (require for a test never writes)', /if \(require\.main === module\)/.test(src('floor_links.js')));

// ---- generator rule: an entry point outside the floor's band is no entry point
t('room_graph.js: adjacent-floor search ignores an entry point outside the floor\'s own band', /const ownEntry = \(F\) => \{[^}]*inOwn\(F, p\) \? p : null/.test(src('room_graph.js')) && /const hasRep = \(F\) => !!ownEntry\(F\)/.test(src('room_graph.js')));
t('geopath_fast.js exports reach() (flood with heights, forward / backward)', typeof require('./geopath_fast.js').reach === 'function');

// ---- the data
const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'dungeon_rooms.json'), 'utf8').replace(/^﻿/, ''));
const M = (Array.isArray(d) ? d : (d.dungeons || Object.values(d))).find(x => x.key === 'mithril');
const inBand = (fi, z) => { const f = M.floors[fi]; return z >= f.z[0] - 60 && z <= f.z[1] + 60; };
t('lower tunnels + deepest hall: entered on foot from the middle floor (no copied teleporter entry)', [2, 3].every(fi => M.floors[fi].enter.how === 'walk' && !M.floors[fi].entryPoint && inBand(1, M.floors[fi].enter.from[2])));
t('every floor entry point lies inside its own floor band', M.floors.every((F, fi) => !F.entryPoint || inBand(fi, F.entryPoint.at[2])));
const links = M.floors.flatMap((F, fi) => (F.links || []).map(l => Object.assign({ fi }, l)));
const P = (p) => Array.isArray(p) ? p : p ? [p.x, p.y, p.z] : null;
const fake = links.filter(l => l.kind === 'walk' && l.from !== l.to && l.from >= 0 && l.to >= 0 && (() => { const a = P(l.at), b = P(l.land); return a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; })());
t('no fake floor walk (start = end point between two different floors): ' + fake.length, fake.length === 0);
const walk12 = links.find(l => l.kind === 'walk' && l.from === 1 && l.to === 2 && l.verified === 'geodata');
t('a real geodata walk from the middle to the lower tunnels (starts in the middle band, lands in the lower band)', !!walk12 && inBand(1, P(walk12.at)[2]) && inBand(2, P(walk12.land)[2]));
const deepOut = links.filter(l => l.from === 3 && l.kind === 'device').map(l => l.to).sort().join(',');
t('deepest hall crystal links: to the top (0) and the middle (1)', deepOut === '0,1');
// graph_report.json holds only the dungeons of the LAST room_graph run: Mithril's own report is kept in mithril_report.json (written after
// the MITHRILDEEP rebuild from that run's graph_report entry; re-save it whenever room_graph.js --only mithril runs again)
// PKGSKIP-2026-12-11: mithril_report.json is a dev-only generator report (docs/plan/room_polys is not shipped) -> only these 2 checks are skipped there
const MRF = path.join(ROOT, 'docs', 'plan', 'room_polys', 'mithril_report.json');
if (fs.existsSync(MRF)) {
const mr = (() => { try { return JSON.parse(fs.readFileSync(MRF, 'utf8')); } catch (e) { return null; } })();
const unreach = mr && mr.key === 'mithril' ? (mr.unreachable || []) : null;
t('Mithril report: every room of the 4 floors placed (' + (mr ? mr.floors.map(f => f.reachable + '/' + f.rooms).join(' ') : 'no report') + ')', !!mr && mr.floors.length === 4 && mr.floors.every(f => f.reachable === f.rooms));
t('room graph: every Mithril room reachable from the way in' + (unreach && unreach.length ? ' (unreachable: ' + unreach.map(u => u.id || u.room || u).slice(0, 5).join(', ') + ')' : ''), Array.isArray(unreach) && unreach.length === 0);
} else console.log('skip Mithril report checks (2): need docs/plan/room_polys/mithril_report.json (dev-only, not in the public package)');
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
