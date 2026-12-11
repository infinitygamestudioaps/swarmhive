// test_runner_safe.js - requirement safety.md S2 RUNNERSAFE (testers Vykaax + Grigory 2026-12-08: the runner lost 2 levels overnight, died 24
// times; Niclas: "Why is it not using stealth?").
//   A  swarm.js RUNNERSAFE-PURE: 2 deaths within an hour = hold (stays until the owner switches the runner off and on), escape decision
//   B  the wiring: OnDie counts, the runner tick stops + says why, switching off clears, a hit puts stealth back on, the escape watch
//   node docs/plan/tools/test_runner_safe.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, x) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (x !== undefined ? ' -- got ' + JSON.stringify(x) : '')); } };
const blk = (b, e) => { const i = src.indexOf(b), j = src.indexOf(e, i + 1); if (i < 0 || j < i) { console.error(b + ' block not found'); process.exit(1); } return src.slice(i, j); };
const P = new Function(blk('// RUNNERSAFE-PURE-BEGIN', '// RUNNERSAFE-PURE-END') + '\nreturn { RUNNERSAFE, runnerSafeHold, runnerSafeOnDeath, runnerEscapeDecide, RUNNERSAFE_ESC_RE };')();
const H = 3600000, T = Date.parse('2026-12-10T03:00:00Z');

// A1 the death count
t('A one death = no hold', !P.runnerSafeHold([T], T).hold);
t('A two deaths within an hour = hold', P.runnerSafeHold([T - 50 * 60000, T], T).hold);
t('A two deaths 61 min apart = no hold', !P.runnerSafeHold([T - 61 * 60000, T], T).hold);
let f = P.runnerSafeOnDeath(null, T - 30 * 60000);
t('A first death: counted, no hold', f.deaths.length === 1 && !f.hold, f);
f = P.runnerSafeOnDeath(f, T);
t('A second death within the hour: hold with why + time', f.hold && f.hold.at === T && /died 2 times within an hour/.test(f.hold.why), f);
const f2 = P.runnerSafeOnDeath(f, T + 2 * H);
t('A the hold stays (no automatic restart: the owner switches the runner off and on)', f2.hold && f2.hold.at === T, f2);
let g = null; for (let i = 0; i < 30; i++) g = P.runnerSafeOnDeath(g, T + i * 2 * H);
t('A the death list is capped', g.deaths.length === P.RUNNERSAFE.keep, g.deaths.length);

// A2 the escape decision
const b = { runner: true, trip: true, ownerFight: false, hitAgoMs: 500, town: false, dead: false, escaping: false, partyNear: false, hp: 90 };
const D = (o) => P.runnerEscapeDecide(Object.assign({}, b, o));
t('A hit on the way, nobody near = escape', D({}));
t('A hit at the party with good HP = stays (its teammates take the monster)', !D({ partyNear: true }));
t('A hit at the party below 50 % HP = escape', D({ partyNear: true, hp: 40 }));
t('A no hit / an old hit = nothing', !D({ hitAgoMs: null }) && !D({ hitAgoMs: 5000 }));
t('A never: in town, dead, already escaping, no trip, not the runner, a fight the owner started', !D({ town: true }) && !D({ dead: true }) && !D({ escaping: true }) && !D({ trip: false }) && !D({ runner: false }) && !D({ ownerFight: true }));
t('A escape skill: Ultimate Evasion yes, never Fake Death (owner 2026-12-10)', P.RUNNERSAFE_ESC_RE.test('Ultimate Evasion') && !P.RUNNERSAFE_ESC_RE.test('Fake Death'));

// B wiring
t('B OnDie counts the runner\'s deaths', /if \(IsMe\(objId\)\) \{[^\n]*try \{ rsafeDied\(\); \}/.test(src));
t('B the runner tick: switched off = clear, a hold = no calls / rotation, waits in Giran, the state says why',
  /if \(!S\.runnerOn\) \{ rsafeClear\(\); return; \}/.test(src) && /const H = rsafeRead\(\)\.hold; if \(H\) \{[\s\S]{0,200}CRUNS\.state = `stopped: \$\{H\.why\}/.test(src) && /safety stop - waiting in Giran/.test(src));
t('B the hold is kept in Logs/runner_safe.json (survives restarts)', /Logs\\\\runner_safe\.json/.test(src));
t('B the runner\'s stealth is ON the whole trip (owner 2026-12-10: "whole trip stealth"), a hit = recast at once', /if \(SCOUT_SPEED\.always\) near = true;/.test(src) && /function rsafeHitAgo\(\) \{[^\n]*HITME/.test(src));
t('B the escape watch runs escapeFight on a runner trip', /runnerEscapeDecide\(\{ runner: true, trip: true,[^\n]*\n[\s\S]{0,700}escapeFight\('runner hit on a trip'\)/.test(src));
t('B "Hive picks my skills" OFF is said (the stealth is not used then)', /my stealth is NOT used - "Hive picks my skills" is OFF/.test(src));

console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
