// OOPMEMBER / PROTECTHEALER / BUFFWINDOW (owner 2026-12-16: "I want an option where these two are in the same party but not in the party in-game,
// so they can still be controlled by the inspector ... a party where buffers are outside the party to power level fast").
// Offline: the pure decisions (OOPMEMBER-PURE of Scripts_dev/swarm.js) + the host wiring (invite loop, GHOSTPARTY, leaderback, L2Swarm lists, heals).
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', '..', '..');
const SW = fs.readFileSync(path.join(R, fs.existsSync(path.join(R, 'Scripts_dev', 'swarm.js')) ? 'Scripts_dev/swarm.js' : 'Scripts/swarm.js'), 'utf8');
let ok = 0, bad = 0;
const t = (name, c) => { if (c) ok++; else { bad++; console.log('FAIL', name); } };
const i = SW.indexOf('// OOPMEMBER-PURE-BEGIN'), j = SW.indexOf('// OOPMEMBER-PURE-END');
if (i < 0 || j < 0) { console.log('FAIL OOPMEMBER-PURE block missing'); process.exit(1); }
const P = new Function(SW.slice(i, j) + '\nreturn { memberTypeNorm, oopInviteOk, oopLeaveDecide, teamAllPick, protectResolve, oopHealPick, oopResPick, bufWinDecide, BUFWIN, OOPM };')();

// membership
t('missing / unknown membership = in the party', P.memberTypeNorm(undefined) === 'party' && P.memberTypeNorm('x') === 'party' && P.memberTypeNorm('OOP') === 'oop' && P.memberTypeNorm('buffer') === 'buffer');
t('a party member is invited', P.oopInviteOk('party', false));
t('an out-of-party member is never invited (not even in a window)', !P.oopInviteOk('oop', false) && !P.oopInviteOk('oop', true));
t('a buffer only during its window', !P.oopInviteOk('buffer', false) && P.oopInviteOk('buffer', true));
t('out of party in an in-game party: leaves', P.oopLeaveDecide({ type: 'oop', inParty: true }));
t('a buff-station visit holds it', !P.oopLeaveDecide({ type: 'oop', inParty: true, stationVisit: true }));
t('a buffer inside its window stays', !P.oopLeaveDecide({ type: 'buffer', inParty: true, winOpen: true }) && P.oopLeaveDecide({ type: 'buffer', inParty: true, winOpen: false }));
t('a party member never leaves by this rule', !P.oopLeaveDecide({ type: 'party', inParty: true }));

// teamNamesAll
const N = 1000000;
const all = P.teamAllPick({ me: 'Inspector1', inGame: ['Bob'], mates: [{ name: 'Bob', type: 'party', at: N }, { name: 'Healer1', type: 'oop', at: N - 2000 }, { name: 'Dancer', type: 'buffer', at: N - 20000 }, { name: 'Off', type: 'party', at: N }], now: N });
t('teamNamesAll = in-game + fresh out-of-party / buffer teammates (stale and not-in-game party ones not added)', JSON.stringify(all) === JSON.stringify(['Bob', 'Healer1']));

// protect
const team = [{ name: 'Inspector1', healer: false }, { name: 'Healer1', healer: true }, { name: 'Bob', healer: false }];
const p0 = P.protectResolve({ cfg: undefined, team, me: 'Inspector1' });
t('PROTECTHEALER: ON by default with a healer, protects the healers, 1500', p0.on && JSON.stringify(p0.names) === '["Healer1"]' && p0.dist === 1500);
t('PROTECTHEALER: no healer = off', !P.protectResolve({ team: [{ name: 'A' }, { name: 'B' }], me: 'A' }).on);
t('PROTECTHEALER: the party switch turns it off', !P.protectResolve({ cfg: { on: false }, team, me: 'Inspector1' }).on);
t('PROTECTHEALER: who all = everyone but me', JSON.stringify(P.protectResolve({ cfg: { who: 'all' }, team, me: 'Inspector1' }).names) === '["Healer1","Bob"]');
t('PROTECTHEALER: who [names] only those of the team; dist kept in 300-3000', (() => { const r = P.protectResolve({ cfg: { who: ['Bob', 'Stranger'], dist: 2000 }, team, me: 'Inspector1' }); return JSON.stringify(r.names) === '["Bob"]' && r.dist === 2000; })());
t('PROTECTHEALER: a silly distance falls back to 1500', P.protectResolve({ cfg: { dist: 99999 }, team, me: 'Inspector1' }).dist === 1500);

// heals
const mates = [{ name: 'Inspector1', type: 'party', objId: 11, hp: 50, mp: 40, x: 100, y: 0, at: N, role: 'tank' }, { name: 'Bob', type: 'party', objId: 12, hp: 80, x: 200, y: 0, at: N },
  { name: 'Far', type: 'party', objId: 13, hp: 10, x: 5000, y: 0, at: N }, { name: 'Old', type: 'party', objId: 14, hp: 10, x: 0, y: 0, at: N - 20000 }, { name: 'Oop', type: 'oop', objId: 15, hp: 60, x: 0, y: 0, at: N, healAt: 50 }];
const hOut = P.oopHealPick({ me: 'Healer1', myType: 'oop', mates, pos: { x: 0, y: 0 }, now: N });
t('OOP healer: heals its whole team by objId within 900, fresh only', JSON.stringify(hOut.map(x => x.name)) === '["Inspector1","Bob","Oop"]' && hOut.every(x => x.oop && x.objId));
t('OOP healer: heal at 70 % (Hive default): 80 % counts as full, 50 % stays 50', hOut.find(x => x.name === 'Bob').hp === 100 && hOut.find(x => x.name === 'Inspector1').hp === 50);
t('OOP healer: a member\'s own healAt wins (60 >= 50 = full)', hOut.find(x => x.name === 'Oop').hp === 100);
const hIn = P.oopHealPick({ me: 'Bishop1', myType: 'party', mates, pos: { x: 0, y: 0 }, now: N });
t('in-party healer: only the out-of-party teammates are added (the party list heals the rest)', JSON.stringify(hIn.map(x => x.name)) === '["Oop"]');
const deadM = mates.concat([{ name: 'DeadOop', type: 'oop', objId: 16, dead: true, x: 300, y: 0, at: N }, { name: 'DeadFar', type: 'oop', objId: 17, dead: true, x: 3000, y: 0, at: N }]);
t('OOP res: the nearest dead out-of-party teammate within 900', (P.oopResPick({ me: 'Bishop1', myType: 'party', mates: deadM, pos: { x: 0, y: 0 }, now: N }) || {}).name === 'DeadOop');
t('OOP res: nothing dead in reach = null', P.oopResPick({ me: 'Bishop1', myType: 'party', mates, pos: { x: 0, y: 0 }, now: N }) === null);

// buff window timings (Hive swarm.oopwindow: ask 30 s, stay max 45 s, rest 5 min; broken = 1 min, 5 min after 3 in a row; kick 30 s after)
const W = P.BUFWIN, base = { fresh: true, need: true, inParty: false };
t('BUFFWINDOW timings', W.askMs === 30000 && W.stayMs === 45000 && W.restMs === 300000 && W.failRestMs === 60000 && W.failRest3Ms === 300000 && W.kickMs === 30000);
let r = P.bufWinDecide({}, { ...base, now: N });
t('out of combat, no raid, buff missing: invite', r.act === 'invite' && r.s.phase === 'ask');
t('never in a fight', P.bufWinDecide({}, { ...base, now: N, fight: true }).act === '');
t('never with a raid boss near', P.bufWinDecide({}, { ...base, now: N, raid: true }).act === '');
t('nothing missing: no window', P.bufWinDecide({}, { ...base, now: N, need: false }).act === '');
let s = r.s; r = P.bufWinDecide(s, { ...base, now: N + 5000, inParty: true });
t('it joined: buffing', r.act === '' && r.s.phase === 'in');
s = r.s; r = P.bufWinDecide(s, { ...base, now: N + 20000, inParty: true, done: true });
t('done: it leaves, rests 5 min, no failure', r.act === 'end' && r.s.rest === N + 20000 + 300000 && r.s.fails === 0);
s = r.s; r = P.bufWinDecide(s, { ...base, now: N + 40000, inParty: true });
t('still in the party < 30 s after: wait', r.act === '');
r = P.bufWinDecide(s, { ...base, now: N + 51000, inParty: true });
t('still in the party 30 s after its window: kick', r.act === 'kick');
r = P.bufWinDecide(s, { ...base, now: N + 41000, inParty: false });
t('gone: resting', r.act === '' && r.s.phase === '');
t('resting 5 min: no new window', P.bufWinDecide(r.s, { ...base, now: N + 200000 }).act === '');
t('after the rest: a new window', P.bufWinDecide(r.s, { ...base, now: N + 330000 }).act === 'invite');
r = P.bufWinDecide({ phase: 'in', at: N }, { ...base, now: N + 46000, inParty: true });
t('45 s are up: it leaves (rest 5 min)', r.act === 'end' && r.s.rest === N + 46000 + 300000);
// broken windows
let b = P.bufWinDecide({ phase: 'ask', at: N }, { ...base, now: N + 31000 });
t('no join within 30 s = broken, rest 1 min', b.act === 'end' && b.s.fails === 1 && b.s.rest === N + 31000 + 60000);
b = P.bufWinDecide({ phase: 'in', at: N, fails: 1 }, { ...base, now: N + 10000, inParty: true, fight: true });
t('a fight inside the window = broken (2 in a row: still 1 min)', b.act === 'end' && b.s.fails === 2 && b.s.rest === N + 10000 + 60000);
b = P.bufWinDecide({ phase: 'in', at: N, fails: 2 }, { ...base, now: N + 10000, inParty: true, raid: true });
t('3 broken in a row = rest 5 min (count starts over)', b.act === 'end' && b.s.rest === N + 10000 + 300000 && b.s.fails === 0);
t('a buffer in the party outside its window is sent out', P.bufWinDecide({}, { ...base, now: N, inParty: true }).act === 'end');

// host wiring
t('start-up read: accounts[].membership -> CONFIG.membership', /if \(a\.membership\) \(CONFIG\.membership = CONFIG\.membership \|\| \{\}\)\[a\.character\] = String\(a\.membership\);/.test(SW));
t('the running read (academyRosterSync) follows membership changes', /const mt = memberTypeNorm\(a\.membership\), was = memberType\(n\);/.test(SW));
t('invite loop skips out-of-party / buffer outside its window', /benched\(n\)\) return;\n    if \(oopNoInvite\(n\)\) return;/.test(SW));
t('GHOSTPARTY never names out-of-party teammates', /!benched\(n\) && !oopNoInvite\(n\)\)\.map\(n => \{ const lp = livePos\[n\]; return \{ name: n, withLeader/.test(SW));
t('leaderback invite: an out-of-party member does not accept', /teamOf\(event\.data\.from\) !== teamOf\(Me\.Name\)\) return;\n  if \(oopNoInvite\(Me\.Name\)\) return;/.test(SW));
t('an out-of-party member never invites its leader back', /if \(oopMember\(Me\.Name\)\) return;\s+\/\/ OOPMEMBER-2026-12-16: out of the in-game party, I never invite my leader/.test(SW));
t('L2Swarm\'s own lists: NamesSendPartyList / NamesAcceptPartyList unticked, Regroup / Follow lists dropped', /untick\('NamesSendPartyList', drop\);/.test(SW) && /untick\('NamesAcceptPartyList', acc\);/.test(SW) && /\['NamesRegroupList', 'NamesFollowList'\]\.forEach\(k => \{ try \{ const L = Options\[k\]; if \(L && typeof L\.Remove === 'function'\) drop\.forEach/.test(SW));
t('the out-of-party member leaves an in-game party (oopLeaveDecide)', /if \(!oopLeaveDecide\(\{ type: t, inParty: inP, winOpen: bufWinOpen\(\), stationVisit: station \}\)/.test(SW) && /Send\.RequestWithDrawalParty\(\); \} catch \(e\) \{ logError\('oop leave', e\); \}/.test(SW));
t('teamNames stays in-game (out-of-party filtered), teamNotReady treats them as ready', /function teamNames\(\) \{[\s\S]{0,1200}oopDropNames\(names\);/.test(SW) && /const keep = names\.filter\(n => !oopMember\(n\)\);/.test(SW) && /if \(oopMember\(n\)\) return false;\s+\/\/ OOPMEMBER-2026-12-16/.test(SW));
t('heals: healTargets adds oopHealPick targets', /function healTargets\(\) \{[\s\S]{0,1600}oopHealAdd\(out\);/.test(SW) && /oopHealPick\(\{ me: Me\.Name, myType: memberType\(\), mates: oopMates\(\)/.test(SW));
t('heals: group heals never count out-of-party targets', /low\.filter\(x => !x\.oop\)\.length >= groupNeed/.test(SW) && /team\.filter\(t => !t\.oop && !lowWanted\(t\) && t\.hp < SC\.group\.below\)/.test(SW) && /team\.filter\(t => !t\.oop && t\.hp < SC\.group\.below\)\.length >= SC\.group\.count/.test(SW) && /const g = !tank\.oop && /.test(SW));
t('the OOP ticks do nothing without any membership set (no change for existing setups)', /if \(!state\.role \|\| !IsCharacterReady\(\) \|\| !CONFIG\.membership\) return;\n    if \(now\(\) - \(OOPT\.listAt \|\| 0\) > 20000\) \{ OOPT\.listAt = now\(\); try \{ oopListsTick\(\); \}/.test(SW));
t('buffer window: the leader invites through bufWinDecide, kicks an overstay', /const r = bufWinDecide\(s0, \{ now: now\(\), fight, raid,/.test(SW) && /Send\.RequestOustPartyMember\(b\); \} catch \(e\) \{ logError\('buff window kick', e\); \}/.test(SW));
t('buffer window: one window at a time, window:false = single-target buffs only', /let open = bufs\.find\(b => BUFW\.st\[b\] && \(BUFW\.st\[b\]\.phase === 'ask' \|\| BUFW\.st\[b\]\.phase === 'in'\)\);/.test(SW) && /if \(oopCfg\(b\)\.window === false\) return;/.test(SW));
t('single-target buffs: never in a fight, never inside a window, 30 % MP kept', /if \(BUFW\.busy \|\| now\(\) - BUFW\.tAt < 2500 \|\| resBusy \|\| Me\.IsDead \|\| bufWinOpen\(\) \|\| now\(\) - lastAttackerOnMe\.at < 6000 \|\| num\(Me\.MpPercent\) < 30\) return;/.test(SW));
console.log(`${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
