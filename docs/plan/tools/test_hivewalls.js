// test_hivewalls.js - requirement walls.md R17 HIVESIGHT + HIVEWALLS (owner 2026-12-10: "... and the line of sight and wall fixes" from Hive):
//   A  hivenav.js lineOfSight = Hive targeting.rs line_of_sight (eye 40, a cell blocks only when every floor is > 64 over the line);
//      sight = the old sight + Hive's eye-height rule, never "seen" where the gate refuses (canSee and the gate agree)
//   B  brain host: ONE wall gate (WALLTARGET) in the Send proxy for Action (select / talk / pick up) + Attack; GeoSight = hivenav.sight;
//      GeoClearLine binding
//   C  swarm.js: wallApproach = Hive WALLWALK (no select, one step along Hive's path, no straight move into the wall), WALLASIDE kept,
//      NPCWALL (straight to an NPC only with wall room), HEALWALK (HEALREACH walks round to an unseen hurt teammate), path service 'hive-near'
//   node docs/plan/tools/test_hivewalls.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
const host = fs.readFileSync(path.join(ROOT, 'Dashboard', 'brain_host', 'host.js'), 'utf8');
const svc = fs.readFileSync(path.join(__dirname, 'geopath_service.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, x) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (x !== undefined ? ' -- got ' + JSON.stringify(x).slice(0, 300) : '')); } };
const H = require('./hivenav'), G = require('./geopath');
const hasGeo = fs.existsSync(path.join(ROOT, 'Geodata', '22_22.l2j')) || fs.existsSync(path.join(ROOT, 'Geodata', '22_22.l2sg'));

// A ---------------------------------------------------------------------------------------------------------------------------------
if (!hasGeo) console.log('skip A: no Geodata/22_22 (Giran) on this install');
else {
  t('A Giran: the landing does not see Helvetia through the shops', H.lineOfSight({ x: 83473, y: 148554, z: -3408 }, { x: 80424, y: 147880, z: -3504 }) === false);
  t('A Giran: down the open street = seen', H.lineOfSight({ x: 83473, y: 148554, z: -3408 }, { x: 83473, y: 148152, z: -3400 }) === true);
  t('A no geodata (far off the map) = open', H.lineOfSight({ x: 900000, y: 900000, z: 0 }, { x: 900500, y: 900000, z: 0 }) === true);
  // sampled: sight never says "seen" where Hive's line of sight refuses; it only adds what the old sight refused on single floors
  let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let n = 0, incoherent = 0, superOld = 0, added = 0;
  for (const c of [[81000, 148000], [17000, 114000], [-19000, 136000], [43000, -48000]]) {
    for (let i = 0; i < 250; i++) {
      const fl = (x, y) => { const l = G.layers(G.toGeoX(x), G.toGeoY(y)); return l && l.length ? l[0].h : null; };
      const ax = Math.round(c[0] + (r() - 0.5) * 3000), ay = Math.round(c[1] + (r() - 0.5) * 3000), bx = Math.round(ax + (r() - 0.5) * 1600), by = Math.round(ay + (r() - 0.5) * 1600);
      const az = fl(ax, ay), bz = fl(bx, by); if (az === null || bz === null) continue;
      const a = { x: ax, y: ay, z: az }, b = { x: bx, y: by, z: bz }, s = H.sight(a, b), los = H.lineOfSight(a, b), old = G.sight(a, b);
      n++; if (s === true && !los) incoherent++; if (old === true && los && s !== true) superOld++; if (old === false && s === true) added++;
    }
  }
  t(`A ${n} sampled lines: sight "seen" => the gate passes (0 disagreements)`, n > 300 && incoherent === 0, { n, incoherent });
  t('A sight keeps everything the old sight saw (unless Hive sees a ridge / roof)', superOld === 0, superOld);
  console.log(`     (${added} lines the old sight refused are seen now: slopes / crests)`);
}

// B ---------------------------------------------------------------------------------------------------------------------------------
const { wallTargetHides } = require(path.join(ROOT, 'Dashboard', 'brain_host', 'host.js'));
const me = { objId: 1, X: 0, Y: 0, Z: 0 }, objs = { 5: { X: 100, Y: 0, Z: 0, Name: 'Orc' }, 6: { X: 300, Y: 0, Z: 0, Name: 'Grocer' }, 7: { X: 50, Y: 0, Z: 0 } };
const find = (id) => objs[id] || null, wallAt200 = (a, b) => !(Math.min(a.x, b.x) < 200 && Math.max(a.x, b.x) > 200);
t('B gate: a monster in sight passes', wallTargetHides(me, 5, find, wallAt200) === null);
t('B gate: an NPC behind a wall is refused by name', wallTargetHides(me, 6, find, wallAt200) === 'Grocer');
t('B gate: myself / an unknown object / no id pass', wallTargetHides(me, 1, find, () => false) === null && wallTargetHides(me, 99, find, () => false) === null && wallTargetHides(me, 0, find, () => false) === null);
t('B gate: an item without a name is named by its id', wallTargetHides(me, 7, find, () => false) === '#7');
t('B gate: no position = passes (never blocks on missing data)', wallTargetHides({ objId: 1 }, 5, find, () => false) === null);
t('B the Send proxy gates Action + Attack with Hive\'s line of sight, creatures and ground items', /\(k === 'Action' \|\| k === 'Attack'\) && args\.length && !process\.env\.NO_WALL_GATE/.test(host) && /mirror\.cr\.get\(id\) \|\| \(mirror\.drops \|\| \[\]\)\.find/.test(host) && /hiveNav\(\)\.lineOfSight\(a, b\)/.test(host));
t('B a refusal is counted and logged (Logs/walltarget.log, once a minute)', /walltarget\.log/.test(host) && /count\('\(refused: wall\) Send\.' \+ k\)/.test(host));
t('B the gate runs BEFORE the order goes to the agent', host.indexOf('wallTargetHides(mirror.me') < host.indexOf("return fwd('Send.' + k, args, false)"));
t('B GeoSight = hivenav sight, GeoClearLine = hivenav clearLine', /GeoSight: \([^)]*\) => \{ try \{ return hiveNav\(\)\.sight\(/.test(host) && /GeoClearLine: \([^)]*\) => \{ try \{ return hiveNav\(\)\.clearLine\(/.test(host));

// C ---------------------------------------------------------------------------------------------------------------------------------
const blk = (s, e) => { const i = src.indexOf(s), j = src.indexOf(e, i + 1); if (i < 0 || j < i) { console.error(s + ' not found'); process.exit(1); } return src.slice(i, j); };
const wa = blk('function wallApproach(o, m) {', '\n}\n');
// HILLSELECT-2026-12-11 (owner: a hill they can walk straight over = select at once; a wall / a hill they cannot cross = NO): the only select in
// wallApproach is behind the walkable-straight test
t('C wallApproach never selects the monster behind a wall (only behind a hill it can walk straight over)', (wa.match(/Send\.Action/g) || []).length === 1 && /if \(hill === true\) \{ try \{ if \(!Target \|\| num\(Target\.objId\) !== o\) Send\.Action\(o\);/.test(wa) && /hill = GeoClearLine\(Me\.X, Me\.Y, Me\.Z, tx, ty, tz, 0\)/.test(wa));
{ // HILLSELECT gate: a select through a crest passes only when the straight line is walkable; an attack never
  const H = require(path.join(ROOT, 'Dashboard', 'brain_host', 'host.js'));
  const me = { objId: 1, X: 0, Y: 0, Z: 0 }, find = () => ({ X: 500, Y: 0, Z: 0, Name: 'Orc' }), noLos = () => false;
  t('C gate: hidden + walkable straight -> a select passes', H.wallTargetHides(me, 2, find, noLos, () => true) === null);
  t('C gate: hidden + not walkable (a wall / a cliff) -> refused', H.wallTargetHides(me, 2, find, noLos, () => false) === 'Orc');
  t('C gate: an attack gets no walk test (refused while hidden)', H.wallTargetHides(me, 2, find, noLos) === 'Orc' && /k === 'Action' \? \(a, b\) => hiveNav\(\)\.clearLine\(a, b, 0\) === true : null/.test(fs.readFileSync(path.join(ROOT, 'Dashboard', 'brain_host', 'host.js'), 'utf8')));
}
t('C wallApproach steps along Hive\'s path (nav hive-near), at most once a second, one walk at a time', /geoRoute\(tx, ty, tz, 3000, undefined, 'hive-near'\)/.test(wa) && /now\(\) - WALLWALK\.at < 1000/.test(wa) && /WALLWALK\.busy/.test(wa) && /> 40\)/.test(wa) && /R\.pts\.find/.test(wa));
t('C wallApproach never waits: a straight step only until Hive\'s path for this monster is there (kept 4 s)', /if \(!p\) p = \{ x: tx, y: ty, z: tz \}/.test(wa) && /now\(\) - R\.at < 4000/.test(wa) && /if \(fresh \|\| WALLWALK\.busy/.test(wa));
t('C WALLASIDE kept: 10 s, then 2 min, then 10 min', /function huntWallAsideMs\(n\) \{ return n >= 3 \? 600000 : n === 2 \? 120000 : 10000; \}/.test(src));
t('C geoRoute takes navForce and sends nav hive-near', /async function geoRoute\(x, y, z, timeoutMs, avoid, navForce\)/.test(src) && /nav: hive \? \(hive === 'hive-near' \? 'hive-near' : 'hive'\)/.test(src));
const on = blk('NPCWALL-2026-12-10', "Helt hen til NPC'en");
t('C NPCWALL: straight to the NPC front only with wall room 2, else the path (up to 6000)', /GeoClearLine\(Me\.X, Me\.Y, Me\.Z, fq\.x, fq\.y, fq\.z, 2\)/.test(on) && /cl === false/.test(on) && /await walkTo\(fq\.x/.test(on) && /Distance\(npc\) <= 6000/.test(on));
t('C HEALWALK: HEALREACH walks a healer round to an unseen hurt teammate', /seen: d < HEAL\.range && canSee\(/.test(src) && /walkTo\(t\.x, t\.y, t\.z, HEALREACH\.near/.test(src));
t('C path service: nav hive-near = Hive next_step search (60,000 cells, margin 40), no old-finder fallback', /req\.nav === 'hive-near' \? \{ avoid: req\.avoid \|\| \[\], maxNodes: 60000, margin: 40 \}/.test(svc) && /if \(!r\.ok && req\.nav === 'hive'\)/.test(svc));

console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
