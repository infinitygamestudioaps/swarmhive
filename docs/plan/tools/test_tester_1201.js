// Tester reports in #swarmhive since v1.14.8 (read 2026-12-01, docs/plan/discord_issues_2026-12-01.md).
//  #7 TOWNNOWAIT: "before .giran: waiting for GreenThree 22323 / 40k away" - the party waited in an unsafe spot for a dead / far member, 4 died.
//  #1 RAIDKILLSEEN: Demon Kuri "killed 9:48:11 PM", "not-found 9:48:48 PM" -> the boss page said "unknown - never seen dead".
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev/swarm.js'), 'utf8'), SRV = fs.readFileSync(path.join(ROOT, 'Dashboard/server.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
// --- #7
const i0 = SRC.indexOf('var TEAMJOIN = {'), i1 = SRC.indexOf('/** Before a raid trip: is the whole online team with me?');
const J = new Function(SRC.slice(i0, i1) + '\nreturn { holdFarPlan };')();
const far = [{ name: 'GreenThree', d: 22323, dead: false, ago: 1000, deadFor: 0 }];
const a = J.holdFarPlan({ t: 5000, now: 1e6, far, destIsTown: true });
t('replay: .giran with GreenThree 22k away -> go at once (it takes the same .town itself)', a.act === 'go' && a.skipped.some(s => s.name === 'GreenThree' && /too far/.test(s.why)), a);
const b = J.holdFarPlan({ t: 5000, now: 1e6, far: [{ name: 'GreenThree', d: 500, dead: true, ago: 1000, deadFor: 20000 }], destIsTown: true });
t('a dead teammate never holds a town port (respawns in town)', b.act === 'go' && /dead/.test(b.skipped[0].why), b);
t('a living teammate close by is still waited for before a town port', J.holdFarPlan({ t: 5000, now: 1e6, far: [{ name: 'X', d: 2000, dead: false, ago: 1000 }], destIsTown: true }).act === 'wait');
t('a FIELD port still waits for a far teammate (never leaves one behind in the field)', J.holdFarPlan({ t: 5000, now: 1e6, far, destIsTown: false }).act !== 'go');
// --- #1
const d0 = SRV.indexOf('function deathInfo(b, bs, s, all) {'), d1 = SRV.indexOf('\n}\n', d0) + 2;
const D = new Function(SRV.slice(d0, d1) + '\nreturn deathInfo;')();
const boss = { respawnMinH: 12, respawnMaxH: 60 };
const r = D(boss, null, { at: '2026-11-29T21:48:48Z', outcome: 'not-found' }, [{ at: '2026-11-29T21:48:11Z', outcome: 'dead' }, { at: '2026-11-29T21:48:48Z', outcome: 'not-found' }]);
t('replay: killed then not-found 37 s later -> dead (killed by us), never "never seen dead"', r.deathAt === '2026-11-29T21:48:11Z' && r.deathHow === 'killed' && !!r.earliest, r);
const f = D(boss, null, { at: '2026-11-29T21:48:48Z', outcome: 'not-found' }, [{ at: '2026-11-29T21:48:48Z', outcome: 'not-found' }]);
t('only a not-found -> found dead with a window', f.deathHow === 'found dead' && !!f.earliest, f);
t('the raid list passes every seen line of the boss', SRV.includes('...deathInfo(b, bs, s, seenAll[String(b.id)]),'));
// --- #8 DEADWAIT2
{ const k = SRC.indexOf('const DEADWAIT = {'), F = new Function(SRC.slice(k, SRC.indexOf('function resWaitReach() {', k)) + '\nreturn deadWaitNear;')();
  t('replay: the party pulled 9k away from the dead mage -> she still waits for a res (same area)', F(9000, 100, 6500));
  t('a teammate 20k away or on another floor (dz 1500) = no wait (respawn as before)', !F(20000, 0, 6500) && !F(3000, 1500, 6500));
  t('the watchdog uses it', SRC.includes('deadWaitNear(Math.hypot(p.X - Me.X, p.Y - Me.Y), Math.abs((p.Z || Me.Z) - Me.Z), resWaitReach())')); }
// --- #3 TANKSWING
{ const k = SRC.indexOf('const TANKSWING = {'), F = new Function(SRC.slice(k, SRC.indexOf('const bossOnOther = {', k)) + '\nreturn raidBossOnOtherNow;')(), T = 1e7;
  t('replay (Spirit of Andras hits everyone): the boss hit a teammate AND me 1 s ago -> it is on me, no Aggression spam', !F({ otherAt: T - 1000, meHitAt: T - 1000, agAt: 0, nowMs: T }));
  t('the boss hits only a teammate -> re-take it (Aggression)', F({ otherAt: T - 1000, meHitAt: T - 10000, agAt: 0, nowMs: T }));
  t('at most every 5 s (the swing lands in between)', !F({ otherAt: T - 1000, meHitAt: 0, agAt: T - 2000, nowMs: T }) && F({ otherAt: T - 1000, meHitAt: 0, agAt: T - 6000, nowMs: T }));
  t('the tank loop uses it with HITME (every monster that hit me)', SRC.includes('if (raidBossOnOtherNow({ otherAt: bossOnOther.at, meHitAt: num((HITME || {})[num(boss.objId)]), agAt: bossOnOther.agAt || 0, nowMs: now() })) { bossOnOther.agAt = now();')); }
console.log(`tester 1201: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
