// ZIGALWAYS + DAWNALL (owner 2026-11-27, screenshot of Dagger1 in the Catacomb of the Branded entry hall running at the wall):
// "you ALWAYS have to ask the Gatekeeper Ziggurat to enter a catacomb or necropolis. You always teleport to the Gatekeeper Ziggurat and then
// you have to ask it to teleport into dungeon. Also you always have to be signed up for DAWN. It should just default that all toons sign up
// during the sign up week. Please make sure they are all signed up."
//  1. the room walk (rgWalk) and the hallway follow (rgFollow) never treat a Ziggurat dungeon's entry hall as the inside (same height band,
//     behind a wall); from the hall the only way in is enterDungeon = the Gatekeeper Ziggurat;
//  2. Seven Signs: every character is enrolled by default (swarm.js + the dashboard copy); "everyone": false in seven_signs.json = the old list.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
const SSL = fs.readFileSync(path.join(__dirname, '../../../Dashboard/sslogic.js'), 'utf8'), SSA = fs.readFileSync(path.join(__dirname, '../../../Dashboard/sevensigns_api.js'), 'utf8');
const CATA = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../Scripts/data/catacombs.json'), 'utf8').replace(/^﻿/, ''));
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d).slice(0, 300) : '')); } };

// 1. the pure checks, with the real catacombs.json
const i0 = SRC.indexOf('function zigDungeonOf(d)'), i1 = SRC.indexOf('/** EVERY party member clicks the outer Ziggurat himself');
const gkNorm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const F = new Function('catacombs', 'gkNorm', 'Me', `function findDungeon(name) { const n = gkNorm(name); return catacombs().find(d => gkNorm(d.name) === n) || null; }\n${SRC.slice(i0, i1)}\nreturn { zigDungeonOf, zigHallAt, insideDungeon };`)(() => CATA, gkNorm, { X: 0, Y: 0, Z: 0 });
const br = { name: 'Catacomb of the Branded' }, c = CATA.find(x => x.name === 'Catacomb of the Branded');
t('the Catacomb of the Branded is a Ziggurat dungeon', !!F.zigDungeonOf(br));
t('Dagger1 replay (45960,170488,-4976, entry hall by the outer Ziggurat) = the hall, NOT inside', F.zigHallAt(br, 45960, 170488, -4976));
t('the inside landing = inside (no Ziggurat trip again)', !F.zigHallAt(br, c.inside.landing[0], c.inside.landing[1], c.inside.landing[2]));
t('deep inside the catacomb = inside', !F.zigHallAt(br, 47448, 171624, -4976));
t('no Ziggurat dungeon (Cruma Tower / a town) = never called the hall', !F.zigDungeonOf({ name: 'Cruma Tower' }) && !F.zigDungeonOf({ name: 'Giran', isTown: true }) && !F.zigHallAt({ name: 'Cruma Tower' }, 1, 1, 1));
const necro = CATA.filter(x => /necropolis|catacomb/i.test(x.name) && x.entranceNpc && /Ziggurat/i.test(x.entranceNpc.name || ''));
const badZ = necro.filter(x => !(F.zigHallAt({ name: x.name }, x.entranceNpc.x, x.entranceNpc.y, x.entranceNpc.z) && (!x.inside.landing || !F.zigHallAt({ name: x.name }, x.inside.landing[0], x.inside.landing[1], x.inside.landing[2])))).map(x => x.name);
t(`every catacomb / necropolis with a Ziggurat (${necro.length}): its outer Ziggurat spot is the hall, its landing never (also the far landings: Heretic, Apostate, Forbidden Path)`, necro.length >= 12 && !badZ.length, badZ);
t('far from the outer Ziggurat the floor check stays the judge (never "hall")', !F.zigHallAt(br, 52000, 175000, -4990) && !F.zigHallAt({ name: 'Catacomb of the Heretic' }, -53174, -250275, -7911));

// source wiring
const rw = SRC.slice(SRC.indexOf('async function rgWalk(d, target, o) {'), SRC.indexOf('// RECFLOOR-2026-10-18 (owner'));
t('rgWalk: "inside" excludes the Ziggurat entry hall', rw.includes("&& !(typeof zigHallAt === 'function' && zigHallAt(d, Me.X, Me.Y, Me.Z))"));
t('rgWalk: the way in of a Ziggurat dungeon is enterDungeon (the Ziggurat), never a walk', rw.includes("if (!o.onEnter && typeof zigDungeonOf === 'function' && zigDungeonOf(d)) o = Object.assign({}, o, { allowNpc: true, onEnter: async () => !!(await enterDungeon(zigDungeonOf(d).name)) });"));
t('rgFollow: no hallway walk between the hall and the inside', SRC.includes('if (a && a.d && a.fi >= 0 && (zigHallAt(a.d, Me.X, Me.Y, Me.Z) || zigHallAt(a.d, p.X, p.Y, p.Z || Me.Z))) return false;'));
t('enterDungeon still asks the Seven Signs gate and goes through zigguratEnter', /async function enterDungeon\(name\) \{[\s\S]{0,900}ssTeamAllowed\(ssKindOf\(d\.name\)\)/.test(SRC) && SRC.includes('async function zigguratEnter(d) {'));

// 2. DAWNALL
const j0 = SRC.indexOf('// SSOPTIN-PURE-BEGIN'), j1 = SRC.indexOf('// hand seal stones in?', j0);
const S = new Function(SRC.slice(j0, j1) + '\nreturn { ssoNorm, ssoEnrolled };')();
t('DAWNALL: no file / not listed = enrolled (every character signs up in the sign-up week)', S.ssoEnrolled(null, 'Dagger1', 'Dagger1') && S.ssoEnrolled(S.ssoNorm({ parties: ['Destroyer3'] }), 'Dagger1', 'Dagger1'));
t('DAWNALL: "everyone": false = only the list', !S.ssoEnrolled(S.ssoNorm({ parties: ['Destroyer3'], everyone: false }), 'Dagger1', 'Dagger1') && S.ssoEnrolled(S.ssoNorm({ parties: ['Destroyer3'], everyone: false }), 'Destroyer4', 'Destroyer3'));
t('DAWNALL: CONFIG.sevenSigns.everyone = true, side Dawn', /everyone: true, +\/\/ DAWNALL-2026-11-27/.test(SRC) && /side: 'dawn',/.test(SRC));
t('DAWNALL: the dashboard copy (sslogic.js) and the 7 Signs page (sevensigns_api.js) say the same', SSL.includes("if (!cfg || cfg.everyone !== false) return true;") && SSA.includes("if (cfg.everyone !== false) return 'everyone';") && SSA.includes('enrolled: cfg.everyone !== false ||'));
console.log(`zigalways: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
