// RIFTORDER 2026-12-16 (WORKPLAN P7.3 + P7.4 + the owner-approved "Rift boss kill"; Discord #7 #8 #9 #10 #11; tester logs hivelogs_20261214_054403):
//  - rift_links.json holds the REAL texts seen live (Rift Post "I want to go to the inner space of the rift.", the Ziggurat "Enter the Dimensional Rift",
//    the inner keeper "I'll join the fight!" -> "I'll do it!"); jump / exit stay empty (never seen live, nothing guessed)
//  - the OUTER Gatekeeper Ziggurat is tried first, the inner Dimensional Gate Keeper behind the wall only when no Ziggurat is near
//  - "entered" only on a real teleport (own port moved AND not in the waiting room)
//  - fragAccept takes the quest page "I'll do it!" at once (121x "no step 2 link"), at the inner Dimensional Gate Keeper (quest 634's NPC)
//  - Rift boss kill (party switch riftBoss, default OFF): the boss room is fought, never left; the room ends when the boss is dead
//  - after the run the team goes back to its previous activity
//  node docs/plan/tools/test_rift_order.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// RIFT-PURE-BEGIN'), j = S.indexOf('// RIFT-PURE-END');
t('RIFT-PURE block', i > 0 && j > i);
const P = new Function(S.slice(i, j) + '\nreturn { riftRoomDecide, riftLinkPick, riftRulesOf, riftEntered, riftWaitingNpcOrder };')();
const a = S.indexOf('// RIFTFRAG-PURE-BEGIN'), b = S.indexOf('// RIFTFRAG-PURE-END');
t('RIFTFRAG-PURE block', a > 0 && b > a);
const F = new Function(S.slice(a, b) + '\nreturn { fragLinkPick, fragNext };')();
const LC = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'rift_links.json'), 'utf8').replace(/^﻿/, ''));
const L = (...x) => x.map(text => ({ text }));

// --- the live pages of the tester logs (hivelogs_20261214_054403) ---
const POST = L('"I want to go to the inner space of the rift."', '"I want to go back to my world."', '"I want to go to the Blood Offering."', '"Where\'s a good place for me to fight?"', '"Please tell me the rules and characteristics of this place."');
const ZIG = L('Teleport', 'Enter the Dimensional Rift', 'Quest');
const KEEPER = L('"I\'ll join the fight!"', '"What is a dimension gap?"', 'Quest');
const KEEPER4 = L('"I\'ll do it!"');
t('rift_links.json: enter = the Rift Post text, picked from the real page (not "back to my world", not the Blood Offering)', P.riftLinkPick(POST, 'enter', 'Soldier', LC, false) && P.riftLinkPick(POST, 'enter', 'Soldier', LC, false).text.includes('inner space of the rift'));
t('rift_links.json: waiting = "Enter the Dimensional Rift" at the Ziggurat (not Teleport, not Quest)', P.riftLinkPick(ZIG, 'waiting', '', LC, false) && P.riftLinkPick(ZIG, 'waiting', '', LC, false).text === 'Enter the Dimensional Rift');
t('rift_links.json: the inner keeper page is a sub page ("I\'ll join the fight!"), then "I\'ll do it!" = waiting', P.riftLinkPick(KEEPER, 'waitingSub', '', LC, false).text.includes("join the fight") && P.riftLinkPick(KEEPER4, 'waiting', '', LC, false).text.includes("do it"));
t('the waiting link is never picked on the inner keeper page itself (no "Enter the Dimensional Rift" / "I\'ll do it!" there)', P.riftLinkPick(KEEPER, 'waiting', '', LC, false) === null);
t('"I\'ll do it!" also works HTML-encoded (&#39;)', P.riftLinkPick(L('&quot;I&#39;ll do it!&quot;'), 'waiting', '', LC, false) !== null);
t('jump / exit are still EMPTY: never seen live, nothing guessed', (LC.jump || []).length === 0 && (LC.exit || []).length === 0 && /NOT seen live/.test(JSON.stringify(LC._seen)));
t('the word switch stays OFF (owner rule)', LC._wordMatch === false);

// --- the outer Ziggurat first ---
t('Ziggurat + inner keeper near: the Ziggurat first, the keeper second', JSON.stringify(P.riftWaitingNpcOrder(['Dimensional Gate Keeper', 'Gatekeeper Ziggurat'])) === JSON.stringify(['Gatekeeper Ziggurat', 'Dimensional Gate Keeper']));
t('only the inner keeper near: it is the fallback', JSON.stringify(P.riftWaitingNpcOrder(['Dimensional Gate Keeper', 'Rift Post'])) === JSON.stringify(['Dimensional Gate Keeper']));
t('nothing near: nothing', P.riftWaitingNpcOrder([]).length === 0 && P.riftWaitingNpcOrder(['Rift Post Private']).length === 0);
t('swarm.js: riftToWaiting walks the order (no more keeper-first)', /riftWaitingNpcOrder\(near\)/.test(S) && !/riftClick\(\/Dimensional Gate Keeper\/i, 'waiting', '', 1800\);\s*\n\s*if \(!r\.ok && !riftHere\(\)\)/.test(S));

// --- entered only on a real teleport ---
t('entered: out of the waiting room AND the own port moved', P.riftEntered({ inWaiting: false, portBefore: 100, portAfter: 900 }) === true);
t('not entered: still in the waiting room', P.riftEntered({ inWaiting: true, portBefore: 100, portAfter: 900 }) === false);
t('not entered: no teleport since the click (the "last one 0 rooms" case: the leader stood outside the box)', P.riftEntered({ inWaiting: false, portBefore: 900, portAfter: 900 }) === false);
t('swarm.js: entries++ only after riftEntered', /const portBefore = state\.portAt \|\| 0;/.test(S) && /if \(!riftEntered\(\{ inWaiting: riftHere\(\), portBefore, portAfter: state\.portAt \|\| 0 \}\)\)/.test(S));

// --- P7.4: the fragment quest ---
const PAGE1 = L('"I\'ll do it!"');                       // the quest page right after "Quest" (log: no step 2 link at Dimensional Gate Keeper: "I'll do it!" 121x)
const nx = F.fragNext(PAGE1, 1);
t('step 2 page with only "I\'ll do it!" -> accepted at once (jumps to step 3)', nx.link && nx.step === 2, nx);
t('the normal quest list still picks the quest (step 2)', F.fragNext(L('[In Search of Fragments of Dimension]', '[Other]'), 1).step === 1);
t('the Ziggurat quest list ([Yoke of the Past] | [Into the Dimensional Rift]) has nothing to click', F.fragNext(L('[Yoke of the Past]', '[Into the Dimensional Rift]'), 1).link === null);
t('the progress page ("Who are the guardians..." / "I want to continue.") has nothing to click', F.fragNext(L('"Who are the guardians of ancient magic?"', '"I want to continue."', '"I want to take a break."'), 1).link === null);
t('the very first page never jumps to "I\'ll do it!" (that is the waiting-room link of OracleTeleport 4.htm)', F.fragNext(PAGE1, 0).link === null);
t('swarm.js: fragAccept uses fragNext and prefers the inner Dimensional Gate Keeper (quest 634\'s NPC)', /fragNext\(links, step\)/.test(S) && /riftNpcNear\(\/Dimensional Gate Keeper\/i, 2500\) \|\| riftNpcNear\(\/Gatekeeper Ziggurat\/i, 2500\)/.test(S));

// --- Rift boss kill ---
t('boss room + riftBoss ON = fight, even with other wanted rooms and the jump unused', P.riftRoomDecide({ room: 9, boss: true, bossKill: true, wanted: [5, 7], jumpUsed: false }) === 'fight');
t('boss room + riftBoss ON = fight, also with re-enter ON and fragments', P.riftRoomDecide({ room: 9, boss: true, bossKill: true, wanted: [5], jumpUsed: true, reenter: true, fragsOk: true }) === 'fight');
t('boss room + riftBoss OFF = as before (jump away from a not-wanted room)', P.riftRoomDecide({ room: 9, boss: true, bossKill: false, wanted: [5, 7], jumpUsed: false }) === 'jump');
t('riftBoss ON in a normal wrong room changes nothing (still jumps)', P.riftRoomDecide({ room: 3, boss: false, bossKill: true, wanted: [5], jumpUsed: false }) === 'jump');
t('the rule defaults OFF (riftRulesOf)', P.riftRulesOf({}, 'X').bossKill === false && P.riftRulesOf({ X: { bossKill: true } }, 'X').bossKill === true);
t('swarm.js: riftRules reads the party setting riftBoss === true', /bossKill: t\.riftBoss === true/.test(S));
t('swarm.js: the boss room fight ends when the boss is dead (bossEnd) and the leader leaves / waits for the rift', /\(!o\.stay \|\| o\.bossEnd\)/.test(S) && /bossEnd: boss && rules\.bossKill/.test(S) && /res === 'cleared' && boss && rules\.bossKill/.test(S));
const SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), PG = fs.readFileSync(path.join(ROOT, 'Dashboard', 'partysettings.js'), 'utf8');
t('dashboard: the server stores riftBoss only when true (default OFF = not stored)', /if \(get\('riftBoss'\) === true\) t\.riftBoss = true/.test(SV));
t('dashboard: the party setting exists, unchecked by default, kept by TACT_DEF', /riftBoss: false/.test(PG) && PG.includes('data-pschk="tactics.riftBoss"') && PG.includes("t.riftBoss === true ? ' checked'"));

// --- back to the previous activity ---
t('swarm.js: after the rift mission the team goes back to leveling / raid hunt (never idles in town)', /rift: done - back to leveling/.test(S) && /rift: done - back to the raid hunt/.test(S) && /const wasHunt = raidHunt\.active, wasLevel = autoLvl\.active/.test(S));
console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
