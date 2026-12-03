// GUARD TEST (2026-12-01) for two tester reports (Vykaax):
//  #5 GATEKEY-2026-12-01: "Stuck here on the way to Demon Kuri, I have a Treasure Hunter with keys but they don't try to open the gate."
//     (Devil_003 = an Unlock 27 door; the member broke off without the door's object id; only the leader's bag counted for key items)
//  #9 ROOMCHASE-2026-12-01: "2nd floor Cruma top right corner, they get stuck again trying to kill something in the other room instead of
//     following the waypoints." (on a team route walk a target behind a wall was walked to in a straight line = into the wall)
//   node docs/plan/tools/test_gatekey_roomchase.js   (offline; exit 1 on a failure)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i + 1); if (i < 0 || j < i) throw new Error('block not found: ' + a); return src.slice(i, j); };
/** one whole function by its header (brace matching; strings / comments in these functions hold no unbalanced braces) */
const fn = (head) => { const i = src.indexOf(head); if (i < 0) throw new Error('function not found: ' + head); let k = src.indexOf('{', i), d = 0; for (; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } } throw new Error('unbalanced: ' + head); };
const rd = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^﻿/, ''));
let okN = 0, failN = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (ok) okN++; else failN++; };

// ---------------- #5 GATEKEY ----------------
const G = new Function(cut('// ROUTESM-PURE-BEGIN', '// ROUTESM-PURE-END') + cut('// GATEKEY-PURE-BEGIN', '// GATEKEY-PURE-END') + '\nreturn { gateKeyPlan, gateKeyDoorsAhead, rsmRules, rsmStateOf, rsmDoorBan };')();
let steps = null;
try { steps = rd('Scripts/data/nav_atlas/t/raid_25182.json').steps; } catch (e) { steps = null; }
if (!steps) steps = [{ do: 'town' }, { do: 'gk' }, { do: 'walk', points: [] }, { do: 'door', doorId: 21240003, name: 'Devil_003', at: [42161, 213285, -3712], need: { unlock: { skillId: 27, consumes: { id: 1661, name: 'Thief Key' } } } }, { do: 'walk', points: [] }, { do: 'arrive' }];
const di = steps.findIndex(s => s.do === 'door'), door = steps[di];
check(door && door.name === 'Devil_003' && G.rsmStateOf(door) === 'DOOR_OPEN_SKILL', `Demon Kuri route: the door step is Devil_003, state ${door && G.rsmStateOf(door)}`);
const rules = G.rsmRules({}, 'Leader');
check(G.rsmDoorBan(door, rules) === '', 'default route rules allow the Unlock door (no ban)');
// the replay: the leader has no Unlock, the Treasure Hunter has Unlock + 20 Thief Keys
const leaderPlan = G.gateKeyPlan(door.need, { unlock: false, keys: 0, items: {} }, rules);
check(leaderPlan.act === 'none' && !leaderPlan.mine, 'leader without Unlock / key: not his door, he asks the party (' + leaderPlan.why + ')');
const thPlan = G.gateKeyPlan(door.need, { unlock: true, keys: 20, items: {} }, rules);
check(thPlan.act === 'unlock', 'Treasure Hunter with Unlock + Thief Keys: uses Unlock on the gate');
check(G.gateKeyPlan(door.need, { unlock: true, keys: null, items: {} }, rules).act === 'unlock', 'Unlock with keys unknown: tries');
// rules off / no keys: a clear reason, never silent
const off = G.gateKeyPlan(door.need, { unlock: true, keys: 20, items: {} }, Object.assign({}, rules, { unlockDoors: false }));
check(off.act === 'none' && off.mine && /Unlock is switched off/.test(off.why) && /route rules/.test(off.why), 'rule "Unlock" off: says so (' + off.why + ')');
const noKey = G.gateKeyPlan(door.need, { unlock: true, keys: 0, items: {} }, Object.assign({}, rules, { buyKeys: false }));
check(noKey.act === 'none' && noKey.mine && /Thief Key/.test(noKey.why) && /Buy Thief Keys/.test(noKey.why), 'no Thief Key + buying off: says so (' + noKey.why + ')');
const closed = G.gateKeyPlan(door.need, { unlock: true, keys: 20, items: {} }, Object.assign({}, rules, { openDoors: false }));
check(closed.act === 'none' && /Pass closed doors/.test(closed.why), 'rule "pass closed doors" off: says so');
// key-item doors: whoever holds the key (member's own bag), rule "key items"
const keyDoor = { items: [{ id: 8060, name: 'Test Key' }, { id: 8061, name: 'Dead Key', noEffect: true }] };
const kp = G.gateKeyPlan(keyDoor, { unlock: false, keys: 0, items: { 8060: 1 } }, rules);
check(kp.act === 'item' && kp.id === 8060, 'a member holding the key item uses it');
check(G.gateKeyPlan(keyDoor, { unlock: false, keys: 0, items: { 8061: 3 } }, rules).act === 'none', 'a noEffect item is never used as the key');
const ko = G.gateKeyPlan(keyDoor, { unlock: false, keys: 0, items: { 8060: 1 } }, Object.assign({}, rules, { keyDoors: false }));
check(ko.act === 'none' && ko.mine && /Key items/.test(ko.why), 'rule "key items" off: says so (' + ko.why + ')');
check(G.gateKeyPlan(keyDoor, { unlock: true, keys: 5, items: { 8060: 1 } }, Object.assign({}, rules, { keyDoors: false })).act === 'unlock', 'key items off but Unlock on: Unlock');
check(G.gateKeyPlan({ wait: { maxWait: 60 } }, { unlock: true, keys: 5, items: {} }, rules).act === 'none', 'a timed door is not a key / Unlock door');
// the packet hook must be on BEFORE the door comes into view
check(G.gateKeyDoorsAhead(steps, 0) === true && G.gateKeyDoorsAhead(steps, di) === true && G.gateKeyDoorsAhead(steps, di + 1) === false, 'doorsAhead: true up to the door step, false after it');
// the member waits for the door object (the old handler broke off at once: "if (!id) break")
(async () => {
  const H = { t: 0, calls: 0, hook: 0, appear: 0 };
  const objWait = new Function('navDoorState', 'navDoorHookOn', 'sendAppearing', 'now', 'sleep', fn('async function gateKeyObjWait') + '\nreturn gateKeyObjWait;')(
    () => (++H.calls >= 4 ? { open: false, objId: 777 } : null), () => { H.hook++; }, () => { H.appear++; }, () => H.t, async (ms) => { H.t += ms; });
  const w = await objWait(21240003, 10000, () => false);
  check(w.id === 777 && !w.open && H.hook === 1 && H.appear === 1, `member waits for the door object (got ${w.id} after ${H.calls} looks, hook on + one Appearing)`);
  const H2 = { t: 0 };
  const objWait2 = new Function('navDoorState', 'navDoorHookOn', 'sendAppearing', 'now', 'sleep', fn('async function gateKeyObjWait') + '\nreturn gateKeyObjWait;')(() => null, () => { }, () => { }, () => H2.t, async (ms) => { H2.t += ms; });
  const w2 = await objWait2(1, 5000, () => false);
  check(w2.id === 0 && H2.t >= 5000, 'no door packet at all: gives up after the wait (then says why)');

  // host wiring
  const door$ = fn('async function navAtlasDoor'), unl = cut("App.on('swarm.navatlas.unlock'", "App.on('swarm.navatlas.unlockres'"), run = fn('async function navAtlasRun');
  check(/gateKeyPlan\(need, gateKeyMe\(need\), routeRulesNow\(\)\)/.test(door$) && /gateKeyObjWait\(/.test(door$), 'navAtlasDoor: my plan from my bag + route rules, waits for the door object');
  check(/need: \{ unlock: need\.unlock/.test(door$) && /GATEKEY\.res/.test(door$), 'navAtlasDoor: the party gets the door need (key items too) and the answers go into the failure reason');
  check(/gateKeyPlan\(need, gateKeyMe\(need\)/.test(unl) && /gateKeyObjWait\(/.test(unl) && !/if \(!id\) break/.test(unl) && !/if \(!mine\) return/.test(unl), 'member handler: Unlock OR key holder answers, waits for the door object (no silent break)');
  check(/swarm\.navatlas\.unlockres/.test(unl) && /SayToParty/.test(unl), 'member handler: tells the party / leader why not');
  check(/gateKeyDoorsAhead\(steps, i\)\) navDoorHookOn\(\)/.test(run) && /doorsAhead: gateKeyDoorsAhead\(steps, sm\.i\)/.test(run), 'navAtlasRun: hook on while doors lie ahead + doorsAhead sent to the members');
  check(/d\.doorsAhead && !d\.final\) navDoorHookOn\(\)/.test(cut("App.on('swarm.routesm'", 'GKLANDING-2026-10-15')), 'members: door packet hook on while the leader has doors ahead');

  // ---------------- #9 ROOMCHASE ----------------
  const R = new Function(fn('function roomTargetDecide') + cut('// ROOMCHASE-PURE-BEGIN', '// ROOMCHASE-PURE-END') + '\nreturn { roomTargetDecide, roomChaseDecide, roomChaseCounts };')();
  // the replay: Cruma 2F, team route walk, a monster in the next room (behind a wall, it did not hit me), no hunt polygon on the way
  check(R.roomTargetDecide({ visible: false, inPoly: null }) === 'approach', 'old rule (the bug): behind a wall, no hunt polygon -> approach (a straight walk into the wall)');
  check(R.roomChaseDecide({ visible: false, hitMe: false, teamWalk: true, inPoly: null }) === 'drop', 'team walk: a monster in the other room is set aside, the team follows the waypoints');
  check(R.roomChaseDecide({ visible: true, teamWalk: true }) === 'attack', 'team walk: a monster in sight (same room) is fought');
  check(R.roomChaseDecide({ visible: false, hitMe: true, teamWalk: true }) === 'attack', 'team walk: a monster that hits me is always fought');
  check(R.roomChaseDecide({ visible: false, teamWalk: false, inPoly: null }) === 'approach' && R.roomChaseDecide({ visible: false, teamWalk: false, inPoly: false }) === 'drop', 'not on a team walk: the old hunting rule is unchanged');
  check(R.roomChaseCounts({ hitMe: false, seenByMe: false, seenByTarget: false }) === false, 'leg fight: a monster in the next room with a teammate as target does not stop the team');
  check(R.roomChaseCounts({ seenByTarget: true }) && R.roomChaseCounts({ seenByMe: true }) && R.roomChaseCounts({ hitMe: true }), 'leg fight: one that hit me / that I or its target see counts');
  // mtTeamAttackers with stubs: one monster behind the wall targeting a member, one in the same room targeting me
  const mobs = [{ objId: 1, X: 600, Y: 0, Z: 0, TargetObjId: 22, IsDead: false, wall: true }, { objId: 2, X: 200, Y: 0, Z: 0, TargetObjId: 11, IsDead: false, wall: false }];
  const mk = (list) => new Function('Me', 'teamNames', 'livePos', 'now', 'num', 'snapMobs', 'ignoredMob', 'seeHitMe', 'HITME', 'canSee', 'roomChaseSight', 'roomChaseCounts', 'lastAttackerOnMe', fn('function mtTeamAttackers') + '\nreturn mtTeamAttackers;')(
    { objId: 11, X: 0, Y: 0, Z: 0 }, () => ['Mate'], { Mate: { objId: 22, X: 100, Y: 0, Z: 0, at: 1000 } }, () => 1000, (v) => Number(v) || 0, () => list, () => false, () => false, {},
    (m) => !m.wall, (p, m) => !m.wall, R.roomChaseCounts, { id: 0, at: 0 });
  check(mk(mobs)() === 1, 'mtTeamAttackers: the monster in the other room is not counted (1 of 2)');
  check(mk([mobs[0]])() === 0, 'mtTeamAttackers: only a monster behind the wall -> 0, no leg fight for it');
  // host wiring
  const sa = src.slice(src.indexOf('function srvAttack(id)'), src.indexOf('\n', src.indexOf('function srvAttack(id)')));
  check(/roomChaseDecide\(\{ visible: false, hitMe: false, teamWalk: tw/.test(sa) && /roomChaseDrop\(o, m\)/.test(sa) && /Send\.Attack\(o\)/.test(sa), 'srvAttack: on a team walk a hidden target is dropped, never approached (attack path intact)');
  check(/teamWalkNow\(\) && roomChaseDecide\(\{ visible: canSee\(mob\)/.test(src), 'help: a mate\'s attacker behind a wall is not chased on a team walk');
  check(/teamWalkNow\(\) && roomChaseDecide\(\{ visible: canSee\(tm\)/.test(src), 'assist: the leader\'s target behind a wall is not chased on a team walk');
  check(/roomChaseCounts\(\{ hitMe, seenByMe, seenByTarget \}\)/.test(fn('function mtTeamAttackers')), 'mtTeamAttackers uses the wall check');

  console.log(`\n${okN} ok, ${failN} failed`);
  process.exit(failN ? 1 : 0);
})().catch(e => { console.error(e); console.log(`\n${okN} ok, ${failN + 1} failed`); process.exit(1); });
