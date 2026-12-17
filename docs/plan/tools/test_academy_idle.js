// GUARD TEST ACADIDLE-2026-12-16 (WORKPLAN P7.12; LuckyStrikz 2026-12-13: "the academy characters have not levelled in 3 weeks"; docs/requirements/academy.md ACADIDLE).
// The four causes found in the testers' logs (Logs/intent_*.log, swarm_buffs.log), each replayed on the pure blocks of Scripts_dev/swarm.js:
//   A  BOARDCAP  the Community Board refused every 'Buff Me' with server #701 "not enough required items" (no adena); the failed turn backed off 5 min but BUFFFIX
//                cleared that back-off at once in town -> a home + Buffs + scheme + Buff Me round every 6 s (11k failed clicks in 5 h).
//   B  TOWNCAP   ".gludin did not move me" 745x: Draviel10 stood frozen at -12664,122584 and the regroup / roll call asked for the same town again and again.
//   C  ACADCLAN  "NOT hunting - the clan list is not read yet (or older than 3 h)": only the clan leader's window wrote clan_state.json; the freshest of three
//                copies (leader file, my own clan intel, the shared clan copy) counts now, and a stale list is asked again.
//   D  ACADIDLE  an academy plan that stood 'blocked' / 'paused' waited for an order nobody gives: it tries the same step again by itself (15 min, 30, 1 h ... 6 h).
// Offline: no game, no L2Swarm, no live files.   node docs/plan/tools/test_academy_idle.js [--swarm <file>]   (exit 1 on a failure)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const ai = process.argv.indexOf('--swarm');
const SRC = fs.readFileSync(ai > 0 ? path.resolve(process.argv[ai + 1]) : path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const slice = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('not found: ' + a); return SRC.slice(i, j); };
const M = new Function(slice('// BOARDCAP-PURE-BEGIN', '// BOARDCAP-PURE-END') + '\n' + slice('// TOWNCAP-PURE-BEGIN', '// TOWNCAP-PURE-END') + '\n' +
  slice('// ACADCLAN-PURE-BEGIN', '// ACADCLAN-PURE-END') + '\n' + slice('// ACADIDLE-PURE-BEGIN', '// ACADIDLE-PURE-END') + '\n' +
  slice('// ACADFIRST-PURE-BEGIN', '// ACADFIRST-PURE-END') +
  '\nreturn { boardNoItemsKey, boardBackoffMs, boardResetOk, townCapFail, townCapLeft, acadPickClan, acadIdleDecide, acadFirstCheck };')();
const MIN = 60000, H = 3600000;

console.log('A) BOARDCAP: the 11k failed Buff Me clicks (server #701)');
ok(M.boardNoItemsKey('items') && M.boardNoItemsKey('adena') && !M.boardNoItemsKey('level') && !M.boardNoItemsKey(undefined), '#701 "a required item is missing" and "not enough adena" mean: nothing to pay with');
ok(M.boardBackoffMs(1, true, 300000) === 30 * MIN && M.boardBackoffMs(2, true, 300000) === H && M.boardBackoffMs(9, true, 300000) === 4 * H, 'no-items back-off: 30 min, 1 h ... never above 4 h');
ok(M.boardBackoffMs(1, false, 300000) === 5 * MIN && M.boardBackoffMs(9, false, 300000) === H, 'any other failure keeps the old 5 min ... 1 h');
{
  // replay: the 6-second loop of Velis2529 / Michelle: back-off cleared in town on every tick
  let t = 0, clears = 0, lastReset = 0, until = 0;
  const fails = 1; until = t + M.boardBackoffMs(fails, true, 300000);
  for (t = 0; t < 5 * H; t += 6000) {
    if (t < until && M.boardResetOk(lastReset, t, true)) { clears++; lastReset = t; until = t + M.boardBackoffMs(fails, true, 300000); }   // a clear = the next round runs = it fails again
  }
  ok(clears <= 5, `5 hours of 6-second ticks in town: the back-off is cleared at most ${clears} times (was ~3000 rounds = 11k clicks)`);
  ok(M.boardResetOk(0, 1e9, true) && !M.boardResetOk(1000, 1000 + 9 * MIN, false) && M.boardResetOk(1000, 1000 + 10 * MIN, false) && !M.boardResetOk(1000, 1000 + 59 * MIN, true), 'town clear: once per 10 min (1 h when nothing to pay with)');
}
ok(/state\.buffNoItems = !!\(e && e\.noItems\)/.test(SRC) && /if \(state\.buffNoItems\) break;/.test(SRC) && /boardResetOk\(state\.buffLastReset, now\(\), state\.buffNoItems\)/.test(SRC), 'wired: buffSelf marks it, the turn stops its retries, the town clear is rate-limited');
ok(/boardNoItemsKey\(sy\.key\)/.test(SRC) && /e\.noItems = true; throw e;/.test(SRC), 'wired: the Buff Me click reads the server refusal (DLG.last.sys) instead of ignoring the answer');

console.log('B) TOWNCAP: ".gludin did not move me" 745x');
{
  let rec = null, t = 0; const X = -12664, Y = 122584;
  for (let i = 0; i < 3; i++) { rec = M.townCapFail(rec, t += 2 * MIN, X, Y); }
  ok(M.townCapLeft(rec, t, X, Y) === 0, 'three failures from one spot: still open');
  rec = M.townCapFail(rec, t += 2 * MIN, X, Y);
  ok(M.townCapLeft(rec, t, X, Y) === 10 * MIN && rec.n === 4, 'the 4th closes the town command for 10 min');
  ok(M.townCapLeft(rec, t, X + 500, Y) === 0, 'a move of 100+ opens it again');
  let r2 = rec; for (let i = 0; i < 6; i++) r2 = M.townCapFail(r2, t += 11 * MIN, X, Y);
  ok(M.townCapLeft(r2, t, X, Y) <= 2 * H && M.townCapLeft(r2, t, X, Y) >= 40 * MIN, 'repeated failures double the pause, never above 2 h');
  ok(M.townCapFail(rec, t + 40 * MIN, X, Y).n === 1, 'older than 30 min = a new count');
  let calls = 0, rr = null; for (let tt = 0; tt < 10 * H; tt += 2 * MIN) { if (M.townCapLeft(rr, tt, X, Y) > 0) continue; calls++; rr = M.townCapFail(rr, tt, X, Y); }
  ok(calls < 30, `a frozen character over 10 h asks the server ${calls} times (was 745 in one log)`);
}
ok(/townCapLeft\(TOWNCAP\.rec, now\(\), Me\.X, Me\.Y\)/.test(SRC) && /TOWNCAP\.rec = townCapFail\(/.test(SRC) && /if \(ok\) \{ TOWNCAP\.rec = null; return true; \}/.test(SRC), 'wired into gkTeleport (a success clears it; a fight refusal is not counted)');

console.log('C) ACADCLAN: "the clan list is not read yet"');
{
  const now = Date.parse('2026-12-13T19:44:00Z'), mem = (u) => [{ name: 'Serera700', unit: u }];
  const leaderOld = { members: mem(-1), at: now - 5 * H }, mine = { members: mem(-1), at: now - 4 * MIN };
  ok(M.acadFirstCheck(leaderOld.members, leaderOld.at, now, ['Serera700']).ok === false, 'the leader file alone (5 h old) = the old refusal');
  const best = M.acadPickClan([leaderOld, mine, { members: [], at: now }, null]);
  ok(best === mine, 'the freshest copy with members wins (own clan intel, 4 min old)');
  ok(M.acadFirstCheck(best.members, best.at, now, ['Serera700']).ok === true, 'then the academy character may hunt');
  ok(M.acadPickClan([{ members: [], at: now }, null]) === null, 'no copy with members = none');
  ok(M.acadFirstCheck(mem(0), now - MIN, now, ['Serera700']).ok === false, 'a FRESH list that says "not in the Academy" still blocks (the owner rule stays)');
}
ok(/function acadFirstNow\(names\)/.test(SRC) && /clanIntelRequest\('academy check'\)/.test(SRC) && /acadPickClan\(cands\)/.test(SRC), 'wired: three sources + a throttled re-read when none is fresh');

console.log('D) ACADIDLE: a plan that waits for an order nobody gives');
{
  const base = { academy: true, on: true, running: false, planOn: true, left: 5, status: 'blocked', why: 'could not reach the Academy invite', parkWhy: 'order:plan-blocked', sinceMs: 20 * MIN, tries: 0 };
  ok(M.acadIdleDecide(base).act === 'retry', 'blocked for 20 min, the plan\'s own pause tag: tries the same step again');
  ok(M.acadIdleDecide(Object.assign({}, base, { sinceMs: 5 * MIN })).act === 'wait', 'not before 15 min');
  ok(M.acadIdleDecide(Object.assign({}, base, { tries: 1, sinceMs: 20 * MIN })).act === 'wait' && M.acadIdleDecide(Object.assign({}, base, { tries: 1, sinceMs: 31 * MIN })).act === 'retry', 'then 30 min, 1 h ...');
  ok(M.acadIdleDecide(Object.assign({}, base, { tries: 20, sinceMs: 6 * H })).act === 'retry', 'never longer than 6 h between tries');
  ok(M.acadIdleDecide(Object.assign({}, base, { status: 'paused', why: 'your order "!level" took over', parkWhy: 'order:plan-paused' })).act === 'retry', 'paused by an order that is long over: goes on');
  ok(M.acadIdleDecide(Object.assign({}, base, { status: 'paused', why: 'you paused the plan' })).act === '', 'the owner paused it: stays');
  ok(M.acadIdleDecide(Object.assign({}, base, { parkWhy: 'stop' })).act === '', 'the owner parked / stopped the party: stays');
  ok(M.acadIdleDecide(Object.assign({}, base, { status: 'waiting' })).act === '', 'a plan "wait for your order" step: stays');
  ok(M.acadIdleDecide(Object.assign({}, base, { on: false })).act === '' && M.acadIdleDecide(Object.assign({}, base, { academy: false })).act === '' && M.acadIdleDecide(Object.assign({}, base, { left: 0 })).act === '', 'party OFF / not academy / plan finished: nothing');
}
ok(/ACADIDLE-2026-12-16/.test(SRC) && /acadIdleDecide\(\{ academy: true,/.test(SRC) && /planRun\('academy plan: automatic retry \(ACADIDLE\)'\)/.test(SRC), 'wired: a 60 s watch of the academy leader');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
