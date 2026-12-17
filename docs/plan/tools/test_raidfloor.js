// RAIDFLOOR / HEALPRIO / RAIDBUFFED / PLWAIT / SOLOUNCOVERED / SPOTPLACE guard (safety.md S12-S15, hunting.md SOLOUNCOVERED + SPOTPLACE, powerlevel.md PLWAIT).
// Replays 2026-12-16: the Death Lord Hallate wipe (Destroyer1 at z -3616 while the team stood at -2128; Tank1 fell 85 -> 5 % while Bishop1 healed 88-90 %
// members; team 78 vs boss 73 never killed), Healer1 stuck 223k from Inspector1, Inspector1's ban under "(Lv61-65)" bypassed by "(Lv60-65)".
//   node docs/plan/tools/test_raidfloor.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
const a = SRC.indexOf('// RAIDFLOOR-PURE-BEGIN'), b = SRC.indexOf('// RAIDFLOOR-PURE-END');
t('the PURE block exists', a > 0 && b > a);
const ctx = {}; vm.createContext(ctx);
vm.runInContext(SRC.slice(a, b) + '\nthis.X = { RFLOOR, duelFloorOk, raidFloorCall, bodyFloorDecide, raidWallStreak, spotBadMatch, spotSamePlace, plTripTargetPick, plTripNext, plWaitDecide, soloUncoveredBlocks, stopKeepsHeals, raidHealOrder, healNoLand, raidSpacingOk, tankBigHeals, raidBuffedGate, raidWipeOutcome };', ctx);
const X = ctx.X;

// 1. RAIDFLOOR: Destroyer2 / Destroyer1 at -3616, team at -2128
t('duel: a partner 1488 below is refused, the same floor is fine', X.duelFloorOk(-2128, -3616) === false && X.duelFloorOk(-2128, -2000) === true && X.duelFloorOk(-2128, undefined) === true);
const st = { since: 0 };
t('floor call: 10 s off the tank by 700+ calls the member back, not before', X.raidFloorCall(st, -1488, 1000) === '' && X.raidFloorCall(st, -1488, 6000) === '' && X.raidFloorCall(st, -1488, 11000) === 'call' && X.raidFloorCall({ since: 0 }, 500, 1) === '');
t('body on another floor: wait < 3 min, a healer walks 3-6 min, the village after 6 min (or 3 min with no healer)',
  X.bodyFloorDecide({ dz: -1488, deadMs: 60000, healerAlive: true }) === 'wait' && X.bodyFloorDecide({ dz: -1488, deadMs: 200000, healerAlive: true }) === 'walk' &&
  X.bodyFloorDecide({ dz: -1488, deadMs: 400000, healerAlive: true }) === 'village' && X.bodyFloorDecide({ dz: -1488, deadMs: 200000, healerAlive: false }) === 'village' && X.bodyFloorDecide({ dz: 100, deadMs: 999999, healerAlive: true }) === 'wait');
const w = { first: 0, last: 0 }; let un = false;
for (let s = 0; s <= 130; s += 5) un = X.raidWallStreak(w, 1e6 + s * 1000);
t('3,000 wall refusals over 2 min = unreachable; a quiet gap restarts the count', un === true && X.raidWallStreak({ first: 1e6, last: 1e6 }, 1e6 + 60000) === false);
t('host: duelHit checks the floor, the z log + floor call + body walk run in a raid, wall refusals feed raid_unreachable',
  /async function duelHit\(p\) \{[\s\S]{0,400}duelFloorOk\(Me\.Z, p\.Z\)/.test(SRC) && /intent\('raid z'/.test(SRC) && /raidFloorCall\(RFLOORST\.floor, dz, t\) === 'call'/.test(SRC)
  && /function wallRefused\(what, c\) \{ try \{ raidWallTick\(\)/.test(SRC) && /raidUnreachable\(name\); raidHunt\.skip\[name\] = true/.test(SRC));

// 2. HEALPRIO: 18:43 numbers
const team = [{ name: 'Necro1', hp: 90 }, { name: 'Chanter1', hp: 88 }, { name: 'Saint1', hp: 88 }, { name: 'Bishop1', hp: 88 }, { name: 'Tank1', hp: 85 }];
t('replay 18:43: Tank1 (85) is healed before everyone at 88 - the tank weighs more; Necro1 at 90 is not healed', X.raidHealOrder(team, 'Tank1')[0] === 'Tank1' && !X.raidHealOrder(team, 'Tank1').includes('Necro1'));
t('owner 2026-12-16: in a raid healers heal below 90 % (the line is 90, the tank weight puts him first at 88 too)', X.RFLOOR.healAt === 90 && X.raidHealOrder([{ name: 'A', hp: 89 }, { name: 'Tank1', hp: 88 }], 'Tank1')[0] === 'Tank1' && X.raidHealOrder([{ name: 'A', hp: 90 }], 'Tank1').length === 0);
const nl = {};
t('no-land: 2 casts in a row that raised nothing = move for sight; a rise resets it', X.healNoLand(nl, 'Tank1', 60, 60) === false && X.healNoLand(nl, 'Tank1', 60, 58) === true && X.healNoLand(nl, 'Tank1', 40, 55) === false && X.healNoLand(nl, 'Tank1', 55, 55) === false);
t('raid spacing never takes a healer out of reach / sight of a hurt tank (641-902 away in the log)', X.raidSpacingOk({ healer: true, tankHurt: true, spotToTank: 1000, healRange: 1100, tankSeen: true }) === false
  && X.raidSpacingOk({ healer: true, tankHurt: true, spotToTank: 500, healRange: 1100, tankSeen: false }) === false && X.raidSpacingOk({ healer: true, tankHurt: true, spotToTank: 500, healRange: 1100, tankSeen: true }) === true
  && X.raidSpacingOk({ healer: false, tankHurt: true, spotToTank: 2000, healRange: 1100, tankSeen: false }) === true);
t('a tank under 50 % gets the biggest heals by name', X.tankBigHeals(40).includes('Greater Heal') && X.tankBigHeals(40).includes('Balance Life') && X.tankBigHeals(60).length === 0);
t('host: the raid heal line is 90 (HEAL.spamBelow + RH normal), tank line 75, tank weight in the sort, no-land walk, spacing guard',
  /range: 1100, spamBelow: 90,/.test(SRC) && /normal: \{ spamBelow: 90, tankBelow: 75,/.test(SRC) && /tank\.hp < RFLOOR\.tankBelow/.test(SRC) && /RFLOOR\.tankWeight : 0\)\) - \(b\.hp/.test(SRC)
  && /healNoLand\(RFLOORST\.noLand, t\.name/.test(SRC) && /!raidSpacingOk\(\{ healer: true/.test(SRC) && /swarm\.healfail/.test(SRC) && /tankBigHeals\(tank\.hp\)/.test(SRC));
const dash = fs.readFileSync(path.join(ROOT, 'Dashboard', 'raidheallogic.js'), 'utf8');
t('Dashboard/raidheallogic.js (text copy) has the same normal defaults', /normal: \{ spamBelow: 90, tankBelow: 75,/.test(dash));
t('host: an owner Stop in an engaged raid keeps a healer healing', X.stopKeepsHeals({ healer: true, raid: true, engaged: true }) && !X.stopKeepsHeals({ healer: false, raid: true, engaged: true }) && !X.stopKeepsHeals({ healer: true, raid: true, engaged: false })
  && /stopKeepsHeals\(\{ healer: isHealerRole\(\), raid: inRaid\(\), engaged: raidTeamEngaged\(\) \}\)\) \{ note/.test(SRC));

// 3. RAIDBUFFED: team 78, Hallate curse 73, never killed
const T = 1e12;
const g1 = X.raidBuffedGate({ t: T, killed: false, curse: 73, teamMin: 78, banUntil: 0 });
t('replay: team 78 vs boss 73 never killed = the circuit asks, it does not go', g1.act === 'ask' && /never killed/.test(g1.why));
t('a boss 10+ below the team min goes; a boss this party killed goes at any level and comes first', X.raidBuffedGate({ t: T, curse: 68, teamMin: 78 }).act === 'go' && X.raidBuffedGate({ t: T, killed: true, curse: 73, teamMin: 78 }).act === 'go' && X.raidBuffedGate({ t: T, killed: true, curse: 73, teamMin: 78 }).proven === true);
t('after a wipe the boss is banned (also a proven one) until unbanned', X.raidBuffedGate({ t: T, killed: true, curse: 50, teamMin: 78, banUntil: T + 1 }).act === 'ban');
t('wipe outcomes: wiped / lost / a timeout with 3+ dead ban; dead and not-found do not', X.raidWipeOutcome('wiped', 0) && X.raidWipeOutcome('lost', 0) && X.raidWipeOutcome('timeout', 7) && !X.raidWipeOutcome('timeout', 1) && !X.raidWipeOutcome('dead', 8) && !X.raidWipeOutcome('not-found', 0));
t('host: finish bans, the circuit plan and raidhunt use the gate, proven first, the kill is recorded',
  /async function raidMissionFinish\(boss, outcome\) \{[\s\S]{0,200}raidWipeBan\(boss, outcome\); if \(outcome === 'dead'\) raidKillNote\(boss\)/.test(SRC) && /const g = raidBuffGate\(b\); r\.proven = !!g\.proven/.test(SRC) && /\.filter\(b => !raidBuffWhy\(b\)\)/.test(SRC));
const hallate = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'raidbosses_h5.json'), 'utf8')); const hb = (hallate.bosses || hallate).find(x => x.name === 'Death Lord Hallate');
if (!fs.existsSync(path.join(ROOT, 'Logs', 'spot_ban_Tank1.json')) && !fs.existsSync(path.join(ROOT, 'docs', 'requirements', 'safety.md'))) console.log('  skipped: owner-only (the seeded spot-ban file is in the owner Logs, not in the package)');
else t('data: Hallate is npc 25220 and its ban is seeded for party Tank1 (spot_ban + banner row)', hb && hb.id === 25220 && (() => { try { const B = JSON.parse(fs.readFileSync(path.join(ROOT, 'Logs', 'spot_ban_Tank1.json'), 'utf8')); return B['raid:25220'] > Date.now(); } catch (e) { return false; } })());

// 4. SPOTPLACE: Inspector1's 24 h ban under (Lv61-65), re-pick (Lv60-65)
const until = T + 86400e3, B = { 'Devotion Necropolis (Mobs 60-70) (Lv61-65)': until, 'area:outlaw-forest-5': until };
t('replay: the ban stored as "(Lv61-65)" also blocks "(Lv60-65)"', X.spotBadMatch(B, 'Devotion Necropolis (Mobs 60-70) (Lv60-65)', T) === true);
t('a different place or a non-overlapping level band is not banned; an expired ban is not', X.spotBadMatch(B, 'Cemetery (Lv60-65)', T) === false && X.spotBadMatch(B, 'Devotion Necropolis (Mobs 60-70) (Lv40-45)', T) === false && X.spotBadMatch(B, 'Devotion Necropolis (Mobs 60-70) (Lv60-65)', until + 1) === false);
t('room / area keys stay exact', X.spotBadMatch(B, 'area:outlaw-forest-6', T) === false && X.spotBadMatch(B, 'area:outlaw-forest-5', T) === true);
t('host: spotBad matches by place', /const spotBad = \(name\) => \(autoLvl\.bad\[name\] && autoLvl\.bad\[name\] > now\(\)\) \|\| spotBadMatch\(autoLvl\.bad, name, now\(\)\)/.test(SRC));

// 5. PLWAIT + trip target + cap
t('replay: Healer1 223k away = Inspector1 does not hunt; a healer within 2500 = he may', X.plWaitDecide({ pairOn: true, healerAlive: true, healerDist: 223000, inTown: false }).wait === true && X.plWaitDecide({ pairOn: true, healerAlive: true, healerDist: 800, inTown: false }).wait === false
  && X.plWaitDecide({ pairOn: true, healerAlive: false, healerDist: 100, inTown: true }).wait === true && X.plWaitDecide({ pairOn: false }).wait === false);
const lvPos = { x: -47941, y: 81974, z: -4746 }, stale = { x: 14878, y: 118893, z: -12080, name: 'Cruma Tower 1st floor, left: Excuro room (cruma-1-left-b)' };
t('replay: the stale Cruma pair spot is not used while he hunts in the necropolis - his real position is', X.plTripTargetPick(null, stale, lvPos).kind === 'pos' && X.plTripTargetPick({ name: 'x', x: 1, y: 2, z: 3 }, stale, lvPos).kind === 'pub' && X.plTripTargetPick(null, stale, { x: 15000, y: 118900, z: -12000 }).kind === 'pair');
const ts = { n: 0, pausedUntil: 0 };
const r1 = X.plTripNext(ts, 1000, false), r2 = X.plTripNext(ts, 2000, false), r3 = X.plTripNext(ts, 3000, false), r4 = X.plTripNext(ts, 4000, false), r5 = X.plTripNext(ts, 5000, false);
t('trip cap: 3 tries, then one alert and a pause; arriving resets', r1.go && r2.go && r3.go && !r4.go && r4.alert === true && !r5.go && !r5.alert && X.plTripNext(ts, 700000, false).go === true && X.plTripNext(ts, 700001, true).go === true && ts.n === 0);
t('host: the trip uses the target pick + cap, the autolevel loop waits (PLWAIT)', /plTripTargetPick\(lsp, m\.pair\.spot/.test(SRC) && /plTripNext\(PL\.trip, now\(\), false\)/.test(SRC) && /const pw = plWaitDecide\(\{ pairOn: true/.test(SRC));

// 6. SOLOUNCOVERED
t('a solo character without a healer within 2500 never takes a dungeon spot; with one it may; a field spot is not blocked', X.soloUncoveredBlocks({ solo: true, dungeonSpot: true, healerAlive: false, healerDist: 0 }) === true
  && X.soloUncoveredBlocks({ solo: true, dungeonSpot: true, healerAlive: true, healerDist: 900 }) === false && X.soloUncoveredBlocks({ solo: true, dungeonSpot: false, healerAlive: false }) === false && X.soloUncoveredBlocks({ solo: false, dungeonSpot: true }) === false);
t('host: ssSpotOk (every pick path) applies the rule', /function ssSpotOk\(s\) \{[\s\S]{0,300}soloUncoveredBlocks\(\{ solo: true, dungeonSpot: true, healerAlive: soloHealerNear\(\)/.test(SRC));

console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
