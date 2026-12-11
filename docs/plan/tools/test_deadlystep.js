// DEADLYSTEP + REBUFFHOLD 2026-12-11 (safety.md S5 LAVAPATH; Vykaax 2026-12-10: a FoG floor-2 member drowned and a FoG group looped
// "rebuff: walking to a safe spot" without fighting). Guards:
//  - the swarm.js deadly-zone list equals water_zones.json / water_zones.js DEADLY (same zones, same boxes)
//  - deadlyPoint / deadlyLine find the lava and the bridge pool, and leave dry lines alone
//  - the Arimanes room forge-2-straight-f replay: some old safeSpot() candidates crossed the lava, the filter drops every one of them
//  - safeSpot(), khSafePoint() and the room-graph last leg use the filter; khSafePoint no longer relies on a function that does not exist
//  - a rebuff retry while the team holds walks nowhere and sends no swarm.calm
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const b0 = SRC.indexOf('// DEADLYZ-PURE-BEGIN'), b1 = SRC.indexOf('// DEADLYZ-PURE-END');
t('DEADLYZ pure block exists', b0 > 0 && b1 > b0);
const blk = SRC.slice(b0, b1);
t('pure block has no host calls', !/\b(Me|Send|File|App|Inventory|MobsList|snapMobs|now)\b\s*[.(]/.test(blk.replace(/\/\/.*$/gm, '')));
const F = new Function(blk + '\nreturn { DEADLYZ, deadlyPoint, deadlyLine };')();

// same zones as the path finders
const WZ = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'water_zones.json'), 'utf8').replace(/^﻿/, '')).zones;
const wzSrc = fs.readFileSync(path.join(__dirname, 'water_zones.js'), 'utf8');
const dl = (wzSrc.match(/const DEADLY = \{([^}]*)\}/) || [])[1] || '';
const names = [...dl.matchAll(/'([^']+)':/g)].map(m => m[1]).sort();
t('swarm.js lists the same deadly zones as water_zones.js DEADLY', JSON.stringify(F.DEADLYZ.map(z => z.name).sort()) === JSON.stringify(names), { swarm: F.DEADLYZ.map(z => z.name), tools: names });
t('each deadly zone has the same box as water_zones.json', F.DEADLYZ.every(z => { const w = WZ.find(x => x.name === z.name); return w && ['minZ', 'maxZ', 'x1', 'x2', 'y1', 'y2'].every(k => w[k] === z[k]); }));

// points and lines
t('a point in the FoG lava is deadly', !!F.deadlyPoint(172000, -112500, -5600));
t('a point in the bridge pool is deadly', !!F.deadlyPoint(172000, -115000, -4400));
t('the same x/y far above the lava (another floor) is not', !F.deadlyPoint(172000, -112500, -3000));
t('a line across the lava is deadly, a dry line next to it is not', F.deadlyLine({ x: 170000, y: -112500, z: -5600 }, { x: 175000, y: -112500, z: -5600 }) && !F.deadlyLine({ x: 175000, y: -112500, z: -5600 }, { x: 176500, y: -112500, z: -5600 }));

// replay: Arimanes of Destruction room forge-2-straight-f (175747,-112235,-5525), the old safeSpot() candidates
const me = { x: 175747, y: -112235, z: -5525 };
let wet = 0, kept = 0;
for (const dist of [500, 900, 1400, 2000]) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, p = { x: Math.round(me.x + Math.cos(a) * dist), y: Math.round(me.y + Math.sin(a) * dist), z: me.z }; if (F.deadlyLine(me, p)) wet++; else kept++; }
t('replay forge-2-straight-f: the old candidate list held steps into / across the lava; the filter finds them', wet >= 3 && kept > 0, { wet, kept });

// source wiring
const fnSafe = SRC.slice(SRC.indexOf('function safeSpot() {'), SRC.indexOf('// TEAMJOIN-PURE-BEGIN'));
t('safeSpot() skips every candidate whose straight line touches a deadly zone', /if \(deadlyLine\(me, \{ x, y, z: Me\.Z \}\)\) continue;/.test(fnSafe));
const fnKh = SRC.slice(SRC.indexOf('function khSafePoint(clr, avoid) {'), SRC.indexOf('/** the lowest board-buff time left in my team'));
t('khSafePoint() checks the deadly line and no longer calls the missing canSeePoint', fnKh.includes('!deadlyLine({ x: Me.X, y: Me.Y, z: Me.Z }, { x, y, z: Me.Z })') && !/canSeePoint\(/.test(fnKh));
const rg = SRC.slice(SRC.indexOf('// ROOMGRAPH-PURE-BEGIN'), SRC.indexOf('// ROOMGRAPH-PURE-END'));
t('room-graph walk: the straight last leg into a deadly zone ends on the centreline', rg.includes("typeof deadlyLine === 'function' && deadlyLine(lastP, fin)"));
const fnRb = SRC.slice(SRC.indexOf('async function khSafeRebuffMaybe(solo) {'), SRC.indexOf('/** left behind and under attack: ALONE'));
t('REBUFFHOLD: a retry while holding tries where we stand (no safe-spot walk)', fnRb.includes('const holdRetry = !!khRb.pending;') && fnRb.includes('const sp = holdRetry ? { x: Me.X, y: Me.Y, z: Me.Z, here: true } : khSafePoint(1200, avoid);'));
t('REBUFFHOLD: no swarm.calm / stop of the fight on a hold retry', /if \(!holdRetry\) \{ stopCombatG\(\); try \{ App\.emit\('swarm\.calm'/.test(fnRb));
t('REBUFFHOLD: one try per hold retry, no party-chat spam every minute', fnRb.includes('let tries = holdRetry ? 1 : 0') && fnRb.includes('if (!solo && !holdRetry) SayToParty'));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
