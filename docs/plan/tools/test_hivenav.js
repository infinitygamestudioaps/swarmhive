// test_hivenav.js - requirement towns.md R6 HIVENAV (owner 2026-12-10: "take the GPS and navigation from the HIVE project when navigating
// inside town" + "Use Hive's direct path in Giran"):
//   A  hivenav.js (the port of Hive's crates/hive-core/src/nav.rs) gives EXACTLY Hive's waypoints on 15 real trips (fixtures/hivenav_rust.json,
//      made by Hive's Rust nav::find_path on the same Geodata: Giran, Aden, Oren, Rune, Goddard, Gludio)
//   B  the rules on the routes: straight legs (no slant closer than 128 to a wall), clear_line / next_step, wall cost
//   C  swarm.js: HIVENAV-PURE hiveNavWanted; geoRoute asks the service for nav 'hive' in a town; town walks + Giran use it first, the old
//      street graph / recorded routes only after it; the path service answers nav 'hive' with hivenav.js (old finder when no way)
//   node docs/plan/tools/test_hivenav.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
const svc = fs.readFileSync(path.join(__dirname, 'geopath_service.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, x) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (x !== undefined ? ' -- got ' + JSON.stringify(x).slice(0, 400) : '')); } };
const H = require('./hivenav');
const hasGeo = fs.existsSync(path.join(ROOT, 'Geodata', '22_22.l2j')) || fs.existsSync(path.join(ROOT, 'Geodata', '22_22.l2sg'));

// A ---------------------------------------------------------------------------------------------------------------------------------
// PKGSKIP-2026-12-11: the fixture is read only when A/B run (the public package ships no Geodata and no fixtures/hivenav_rust.json)
const FIXF = path.join(__dirname, 'fixtures', 'hivenav_rust.json');
if (!hasGeo) console.log('skip A/B: no Geodata/22_22 (Giran) on this install');
else if (!fs.existsSync(FIXF)) console.log('skip A/B: fixtures/hivenav_rust.json is not shipped in this install');
else {
  const FIX = JSON.parse(fs.readFileSync(FIXF, 'utf8'));
  for (const tr of FIX.trips) {
    const a = { x: tr.from[0], y: tr.from[1], z: tr.from[2] }, b = { x: tr.to[0], y: tr.to[1], z: tr.to[2] };
    const r = H.findPath(a, b, { noCache: true }), js = r.ok ? r.points.map(p => [p.x, p.y, p.z]) : null;
    t(`A ${tr.from.join(',')} -> ${tr.to.join(',')}: Hive's ${tr.rust ? tr.rust.length : 0} waypoints exactly`, JSON.stringify(js) === JSON.stringify(tr.rust), { js, rust: tr.rust });
  }
  // B ---------------------------------------------------------------------------------------------------------------------------------
  const giran = FIX.trips[0], a = { x: giran.from[0], y: giran.from[1], z: giran.from[2] }, b = { x: giran.to[0], y: giran.to[1], z: giran.to[2] };
  const r = H.findPath(a, b);
  t('B a Giran walk is found and cached the second time', r.ok && H.findPath(a, b).cached === true);
  let slant = 0, prev = a; for (const p of r.points) { if (Math.abs(p.x - prev.x) >= 64 && Math.abs(p.y - prev.y) >= 64 && !H.clearLine(prev, p, H.SLANT_ROOM)) slant++; prev = p; }
  t('B no slanted leg passes closer than 128 to a wall', slant === 0, slant);
  let walk = 0; prev = a; for (const p of r.points) { if (!H.clearLine(prev, p, 0)) walk++; prev = p; }
  t('B every leg is walkable on the geodata', walk === 0, walk);
  const ns = H.nextStep(a, b);
  t('B next_step = the first path point more than 40 away (not the goal through a wall)', ns && r.points.some(p => p.x === ns.x && p.y === ns.y) && !(ns.x === b.x && ns.y === b.y), ns);
  t('B clear_line: the landing -> Helvetia straight line is NOT clear (shops between)', H.clearLine({ x: 83473, y: 148554, z: -3408 }, { x: 80424, y: 147880, z: -3504 }, 2) === false);
}
t('B wall cost: 0 room costs 96, 8+ room only the open-ground slope, 16 room nothing', H.wallCost(0) === 2 * 16 + 64 && H.wallCost(8) === 16 && H.wallCost(16) === 0);

// C ---------------------------------------------------------------------------------------------------------------------------------
const blk = (s, e) => { const i = src.indexOf(s), j = src.indexOf(e, i + 1); if (i < 0 || j < i) { console.error(s + ' not found'); process.exit(1); } return src.slice(i, j); };
const P = new Function(blk('// HIVENAV-PURE-BEGIN', '// HIVENAV-PURE-END') + '\nreturn { hiveNavWanted };')();
const cfg = { hiveTown: true, hiveMax: 12000 };
t('C same town, 5000 away = Hive nav', P.hiveNavWanted('Giran', 'Giran', 5000, cfg) === true);
t('C another town / the field = not here', P.hiveNavWanted('Giran', 'Dion', 5000, cfg) === false && P.hiveNavWanted('Giran', null, 5000, cfg) === false && P.hiveNavWanted(null, null, 100, cfg) === false);
t('C farther than hiveMax = not here', P.hiveNavWanted('Aden', 'Aden', 13000, cfg) === false);
t('C switch nav.hiveTown off = the old town walks', P.hiveNavWanted('Giran', 'Giran', 500, { hiveTown: false }) === false);
t('C CONFIG.nav carries hiveTown: true + hiveMax', /nav: \{[^\n]*hiveTown: true, hiveMax: 12000 \}/.test(src));
const gr = blk('async function geoRoute(', '\n}\n');
t('C geoRoute asks for nav hive in a town (and keys its cache by it)', /const hive = navForce \|\| hiveNavFor\(x, y\)/.test(gr) && /nav: hive \? \(hive === 'hive-near' \? 'hive-near' : 'hive'\) : undefined/.test(gr) && /\$\{hive \? \(hive === 'hive-near' \? 'N' : 'H'\) : ''\}/.test(gr));
const rgi = blk('async function rgWalkInside(', '\n}\n');
t('C rgWalkInside leaves a town walk to geoWalk (Hive) before the street graph', rgi.indexOf('if (hiveNavFor(x, y)) return null;') > 0 && rgi.indexOf('if (hiveNavFor(x, y)) return null;') < rgi.indexOf('townGraphAt(Me.X'));
const tw = blk('async function townWalkToNpc(', '\n}\n');
t('C townWalkToNpc: Hive path to the NPC front first, then the recorded route / street graph', tw.indexOf('hiveNavFor(hx, hy)') > 0 && tw.indexOf('hiveNavFor(hx, hy)') < tw.indexOf('await giranRoute()') && tw.indexOf('hiveNavFor(hx, hy)') < tw.indexOf('await rgWalk(TD'));
const gg = blk('async function giranGo(', '\n}\n');
t('C giranGo: Hive direct path first (owner 2026-12-10), recorded route only after it', gg.indexOf("Hive's direct path") > 0 && gg.indexOf("Hive's direct path") < gg.indexOf('the recorded point closest to me') && /geoWalk\(e\[0\], e\[1\], e\[2\]/.test(gg));
t('C giranGo: the owner\'s Stop ends the Hive walk too', /stoppedH\(\)\) \{ try \{ Send\.StopMove/.test(gg));
t('C path service: nav hive = hivenav.js, the old finder only when Hive finds no way', /req\.nav === 'hive'/.test(svc) && /hivenav\(\)\.findPath\(req\.from, req\.to/.test(svc) && /if \(!r\.ok && req\.nav === 'hive'\) \{[^}]*geo\.findPath/.test(svc));
// HIVETOWNALL-2026-12-10 (owner: "new routes from HIVE ... 90 degree angles ... Giran and cities"): no town walk bypasses Hive's path
const wti = blk('async function walkToInner(', '\n}\n');
t('D walkToInner: a short town walk (> 150) takes geoWalk (Hive) too, not only walks over 400', /if \(distTo\(x, y\) > 400 \|\| \(distTo\(x, y\) > 150 && hiveNavFor\(x, y\)\)\) \{\n\s+const g = await geoWalk\(/.test(wti));
const oni = blk('async function openNpcInner(', '\n}\n');
t('D NPC not answering in a town: walk round along Hive\'s path before L2Swarm MoveToNpc', oni.indexOf('hiveNavFor(npc.X, npc.Y)) { const hf = npcFront(npc); walkTo(') > 0 && oni.indexOf('hiveNavFor(npc.X, npc.Y)) { const hf') < oni.indexOf('MoveToNpc(String(npc.Name)'));
t('D the team walk (leadTeamWalk) plans with geoRoute (Hive in a town) and every member walks that list', /r = await geoRoute\(x, y, z, 20000\)/.test(blk('async function leadTeamWalk(', '\n}\n')));

console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
