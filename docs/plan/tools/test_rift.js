// RIFT 2026-12-12 (owner: Dimensional Rift guide; Grigory #swarmhive 2026-12-12 08:08/08:18; hunting.md RIFTDAILY):
// the pure Rift decisions (tier, fragments, room by monster ids, waiting-room box, wrong-room choice, link picking, bad room, settings),
// the data file and the wiring in swarm.js + the dashboard.   node docs/plan/tools/test_rift.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// RIFT-PURE-BEGIN'), j = S.indexOf('// RIFT-PURE-END');
t('RIFT-PURE block', i > 0 && j > i);
const P = new Function(S.slice(i, j) + '\nreturn { RIFTDEF, riftTierFor, riftFragShort, riftRoomOf, riftInWaiting, riftRoomDecide, riftLinkPick, riftBadRoom, riftRulesOf };')();
const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'rift.json'), 'utf8'));
// data
t('rift.json: 6 tiers with costs + posts, 9 rooms each, fragment 7079', R.tiers.length === 6 && R.tiers.every(x => x.cost > 0 && x.postAt) && [1, 2, 3, 4, 5, 6].every(a => Object.keys(R.rooms[a]).length === 9) && R.fragment === 7079);
t('room 9 of every tier is the Anakazel room', [1, 2, 3, 4, 5, 6].every(a => R.rooms[a][9].boss) && [1, 2, 3, 4, 5, 6].every(a => !R.rooms[a][5].boss));
t('Soldier rooms 5 + 7 hold the EAC / EWC Invader Food', /EAC/.test(R.rooms[2][5].worth.join()) && /EWC/.test(R.rooms[2][7].worth.join()));
t('every Rift Post stands inside the waiting-room box', R.tiers.every(x => P.riftInWaiting(x.postAt.x, x.postAt.y, R.waiting)));
t('Gate Keepers know their dungeon (11+)', R.gateKeepers.filter(g => g.dungeon).length >= 11);
// waiting room = box, never a radius (room 1 starts at x < -115515, 800 from the waiting room)
t('a point in Rift room 1 (-117000,-181500) is NOT the waiting room', !P.riftInWaiting(-117000, -181500, R.waiting));
t('the waiting room centre is the waiting room', P.riftInWaiting(-114793, -180103, R.waiting));
t('no box = never the waiting room', !P.riftInWaiting(0, 0, null) && !P.riftInWaiting(-114793, -180103, { x: -114793, y: -180103, r: 3000 }));
// tiers
t('auto tier = the highest band the LOWEST member fits', P.riftTierFor([45, 38, 40], R.tiers).name === 'Soldier' && P.riftTierFor([80, 78], R.tiers).name === 'Hero');
t('a chosen tier above the lowest member is refused', P.riftTierFor([45, 38], R.tiers, 'Officer') === null && P.riftTierFor([45, 44], R.tiers, 'Officer').name === 'Officer');
t('a chosen lower tier is allowed (Soldier with level 45)', P.riftTierFor([45, 46], R.tiers, 'Soldier').name === 'Soldier' && P.riftTierFor([45], R.tiers, '2').name === 'Soldier');
t('below level 20 = no tier', P.riftTierFor([19, 30], R.tiers) === null);
// fragments
t('every member pays the whole cost', P.riftFragShort([{ name: 'A', frags: 21 }, { name: 'B', frags: 30 }], 21).ok && !P.riftFragShort([{ name: 'A', frags: 20 }], 21).ok);
t('the short list names who and how many', P.riftFragShort([{ name: 'A', frags: 3 }, { name: 'B' }], 21).short.join() === 'A 3/21,B 0/21');
// rooms by monster ids
const r2 = R.rooms[2];
t('a room is found by its monster ids', P.riftRoomOf(r2, r2[5].mobs.map(m => m.id)) === 5 && P.riftRoomOf(r2, r2[9].mobs.map(m => m.id).concat([1, 2])) === 9);
t('nothing known = 0', P.riftRoomOf(r2, [1, 2, 3]) === 0 && P.riftRoomOf(r2, []) === 0);
// wrong room
t('no wanted rooms = fight anywhere', P.riftRoomDecide({ room: 3, wanted: [] }) === 'fight');
t('wanted room = fight', P.riftRoomDecide({ room: 5, wanted: [5, 7] }) === 'fight');
t('wrong room + jump unused = jump', P.riftRoomDecide({ room: 3, wanted: [5, 7], jumpUsed: false }) === 'jump');
t('wrong room after the jump: exit only with re-enter ON and fragments', P.riftRoomDecide({ room: 3, wanted: [5], jumpUsed: true, reenter: true, fragsOk: true }) === 'exit'
  && P.riftRoomDecide({ room: 3, wanted: [5], jumpUsed: true, reenter: true, fragsOk: false }) === 'fight' && P.riftRoomDecide({ room: 3, wanted: [5], jumpUsed: true, reenter: false, fragsOk: true }) === 'fight');
t('unknown room = fight (never jump blind)', P.riftRoomDecide({ room: 0, wanted: [5], jumpUsed: false }) === 'fight');
// links (texts are not known live yet: words, then the L2J bypass names)
const L = (a) => a.map(([text, cmd]) => ({ text, cmd: cmd || '' }));
// RIFTDAILY "nothing is guessed": without a confirmed text and without the owner's word switch NOTHING is clicked
const GK = L([['Quest'], ['About Dimensional Fragments'], ['Go to the Dimensional Rift']]);
t('no confirmed text + word switch OFF = nothing clicked', P.riftLinkPick(GK, 'waiting', '', {}, false) === null && P.riftLinkPick(GK, 'waiting', '', null, false) === null);
t('a confirmed text is clicked', P.riftLinkPick(GK, 'waiting', '', { waiting: ['dimensional rift'] }, false).text === 'Go to the Dimensional Rift');
t('a confirmed text matching 2 links = nothing clicked', P.riftLinkPick(L([['Rift A'], ['Rift B']]), 'waiting', '', { waiting: ['rift'] }, false) === null);
t('confirmed enter text with {tier} picks the tier', P.riftLinkPick(L([['Enter Recruit Rift'], ['Enter Soldier Rift']]), 'enter', 'Soldier', { enter: ['enter {tier}'] }, false).text === 'Enter Soldier Rift');
t('word switch ON: waiting link by words, not the quest / fragment links', P.riftLinkPick(GK, 'waiting', '', {}, true).text === 'Go to the Dimensional Rift');
t('word switch ON: enter picks the tier link', P.riftLinkPick(L([['Enter Recruit'], ['Enter Soldier Rift'], ['Information']]), 'enter', 'Soldier', {}, true).text === 'Enter Soldier Rift');
t('word switch ON: jump and exit are told apart', P.riftLinkPick(L([['Exit the Rift'], ['Move to another room']]), 'jump', '', {}, true).text === 'Move to another room' && P.riftLinkPick(L([['Move to another room'], ['Exit the Rift']]), 'exit', '', {}, true).text === 'Exit the Rift');
t('word switch ON: two word matches = nothing clicked', P.riftLinkPick(L([['Leave'], ['Exit']]), 'exit', '', {}, true) === null);
t('word switch ON: no match = null', P.riftLinkPick(L([['Shop'], ['Quest']]), 'enter', 'Hero', {}, true) === null);
const RL = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'rift_links.json'), 'utf8'));
t('rift_links.json ships with word matching OFF', RL._wordMatch === false && Array.isArray(RL.waiting) && Array.isArray(RL.enter));
t('swarm.js passes the confirmed texts + the owner switch', /const LC = riftLinks\(\), wm = LC\._wordMatch === true;/.test(S) && /link = riftLinkPick\(links, kind, tierName, LC, wm\);/.test(S));
// bad room (guide thresholds)
t('bad room: healer < 30 % MP with 3+ alive, or 2+ dead', P.riftBadRoom({ healerMp: 25, mobs: 3, dead: 0 }) && P.riftBadRoom({ dead: 2 }) && !P.riftBadRoom({ healerMp: 25, mobs: 2, dead: 1 }) && !P.riftBadRoom({ healerMp: null, mobs: 9, dead: 0 }));
// settings
const rr = P.riftRulesOf({ X: { tier: 'Soldier', rooms: ['5', '7', 'x', '42'], reenter: 'yes', runs: 99 } }, 'X');
t('settings: rooms 1-9 only, reenter only when true, runs 1-20', rr.rooms.join() === '5,7' && rr.reenter === false && rr.runs === 20 && rr.tier === 'Soldier');
t('settings: defaults', JSON.stringify(P.riftRulesOf({}, 'Y').rooms) === '[]' && P.riftRulesOf({}, 'Y').tier === 'auto' && P.riftRulesOf({}, 'Y').runs === 1);
// wiring
t('leaderMission runs the rift kind', /\} else if \(kind === 'rift'\) \{[\s\S]{0,900}riftRun\(runId, arg\)/.test(S));
t('the rift checks fragments of EVERY member before the Rift Post', /const fr = riftFragShort\(mates, tier\.cost\);/.test(S) && /const now2 = riftMates\(\), f2 = riftFragShort\(now2, tier\.cost\);/.test(S));
t('never with a member missing from the waiting room', /not entered: \$\{miss\.join\(', '\)\} not in the waiting room/.test(S));
t('members report their fragments (rf)', /rf: itemCount\(7079\)/.test(S) && /rf: num\(d\.rf\) \|\| 0/.test(S));
t('the room fight holds the spot (stay) and ends on a teleport', /instanceFight\(data\.boss \|\| 'Anakazel', [^\n]*\{ stay: true, end[,} ]/.test(S) && /if \(o\.stay\) \{ setTask\('rift: room quiet/.test(S) && /dist\(p, A\) > 2500 && !o\.stay/.test(S));
t('every Rift page is saved', /function riftSavePage\(what, html\)/.test(S) && /riftSavePage\(kind, html\)/.test(S));
const SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), PG = fs.readFileSync(path.join(ROOT, 'Dashboard', 'partysettings.js'), 'utf8'), CM = fs.readFileSync(path.join(ROOT, 'Dashboard', 'commands.js'), 'utf8');
t('server stores riftTier / riftRooms / riftReenter / riftRuns', /t\.riftTier = tr/.test(SV) && /t\.riftRooms = /.test(SV) && /t\.riftReenter = true/.test(SV) && /t\.riftRuns = /.test(SV));
t('party settings show the Rift fields (kept by TACT_DEF)', /riftTier: 'auto', riftRooms: '', riftReenter: false, riftBoss: false, riftRuns: 1/.test(PG) && PG.includes("sel('tactics.riftTier'") && PG.includes("inp('tactics.riftRooms'"));
t('riftRooms / riftTier stay text (not turned into numbers)', PG.includes("/^tactics\\.(?!riftRooms$)/") && PG.includes("p !== 'tactics.riftTier'"));
t('capture mode: no fragment check, opens the Rift Post, saves the page, never enters', /const capture = \/\^capture\$\/i/.test(S) && /if \(!fr\.ok && !capture\)/.test(S) && /if \(capture\) \{[\s\S]{0,900}riftSavePage\('enter', html\)[\s\S]{0,500}\n  \}\n  let runs = 0/.test(S) && !/if \(capture\) \{[\s\S]{0,900}riftClick\(/.test(S.slice(S.indexOf('if (capture) {'), S.indexOf('let runs = 0, entries'))));
t('command catalog: !mission rift', /tpl: '!mission rift\[ \{tier\}\]'/.test(CM));
console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
