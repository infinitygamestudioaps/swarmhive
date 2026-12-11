// test_solostall.js - requirement safety.md S3 SOLOSTALL (tester Vykaax 2026-12-07 21:38 + 12-08 04:38: solo bots "take a nap until they die";
// FindStuff13: 453 deaths in Devil's Isle): a character hit in the last 3 s that has not attacked, cast or moved for 8 s fights back or escapes,
// and the intent log names every wait that held it.
//   A  swarm.js SOLOSTALL-PURE stallStep on the cases
//   B  the wiring: one watch for every character (healers + sitting too), HITME (hits on ME only), intent 'stall' + the holders, the actions
//   node docs/plan/tools/test_solostall.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, x) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (x !== undefined ? ' -- got ' + JSON.stringify(x) : '')); } };
const blk = (b, e) => { const i = src.indexOf(b), j = src.indexOf(e, i + 1); if (i < 0 || j < i) { console.error(b + ' block not found'); process.exit(1); } return src.slice(i, j); };
const P = new Function(blk('// SOLOSTALL-PURE-BEGIN', '// SOLOSTALL-PURE-END') + '\nreturn { STALL, stallStep };')();

const base = { hitAgo: 500, acting: false, dead: false, escaping: false, delevel: false, handsOff: false, swarmFight: false, raid: false, healer: false, hp: 80, attackers: 1, mateNear: false };
/** run the watch every second for `secs` seconds with o; returns the first action */
function run(o, secs, st) {
  st = st || { since: 0, actAt: 0 }; const T0 = 1e9;
  for (let s = 0; s <= secs; s++) { const r = P.stallStep(st, Object.assign({}, base, o, { nowMs: T0 + s * 1000 })); st.since = r.since; if (r.act) { st.actAt = T0 + s * 1000; return Object.assign(r, { at: s }); } }
  return { act: '', at: -1 };
}
t('A hit, idle 7 s = nothing yet', run({}, 7).act === '');
const r1 = run({}, 12);
t('A hit, idle 8 s, can win = fight back (after 8 s)', r1.act === 'fight' && r1.at === 8, r1);
t('A attacking / casting / moving = never a stall', run({ acting: true }, 30).act === '');
t('A no hit (or an old one) = never a stall', run({ hitAgo: null }, 30).act === '' && run({ hitAgo: 4000 }, 30).act === '');
t('A low HP alone = escape', run({ hp: 40 }, 12).act === 'escape');
t('A 3+ on me alone = escape', run({ attackers: 3 }, 12).act === 'escape');
t('A low HP but a teammate near (HP >= 30) = fight', run({ hp: 40, mateNear: true }, 12).act === 'fight');
t('A in a raid = fight (never escape from a raid)', run({ hp: 10, attackers: 5, raid: true }, 12).act === 'fight');
t('A healer alone = escape (healers never attack)', run({ healer: true }, 12).act === 'escape');
t('A healer with a teammate near / in a raid = report only', run({ healer: true, mateNear: true }, 12).act === 'report' && run({ healer: true, raid: true }, 12).act === 'report');
t('A hands off (the owner plays) = report only (safety.md S7)', run({ handsOff: true }, 12).act === 'report');
t('A Fight with L2Swarm = report only', run({ swarmFight: true }, 12).act === 'report');
t('A dead / escaping / delevel = nothing', run({ dead: true }, 30).act === '' && run({ escaping: true }, 30).act === '' && run({ delevel: true }, 30).act === '');
{ const st = { since: 0, actAt: 0 }; const a = run({}, 12, st); st.since = 0; const T = 1e9 + a.at * 1000;
  let r = P.stallStep(st, Object.assign({}, base, { nowMs: T + 1000 })); st.since = r.since;
  let first = ''; for (let s = 2; s <= 20 && !first; s++) { r = P.stallStep(st, Object.assign({}, base, { nowMs: T + s * 1000 })); st.since = r.since; if (r.act) first = s; }
  t('A after acting it waits again (8 s idle + 10 s apart), no spam', first >= 9, first); }
t('A the why names the seconds', /hit 8 s without fighting back/.test(r1.why), r1.why);

// B wiring
const w = blk('// SOLOSTALL-PURE-END', '}, 1000);');
t('B one watch for every character: no healer / sitting exclusion', !/isHealerRole\(\) \|\| \(typeof rest/.test(w) && /healer: isHealerRole\(\)/.test(w));
t('B hits on ME only (HITME), not a teammate\'s attacker', /Object\.keys\(HITME\)/.test(w) && !/lastAttackerOnMe/.test(w));
t('B intent log line "stall" with the holders', /intent\('stall', `\$\{r\.why\} \| held by: \$\{held\}`\)/.test(w) && /function stallHolders\(\)/.test(w));
t('B the holders list the known waits', ['flee hold', 'resting (sitting)', 'trade open', 'hand-over', 'follow hold', 'solo recover hold', 'party stopped', 'member: no own combat', 'control: '].every(k => w.includes(k)));
t('B fight = stand up, clear a stale flee hold, hit the monster on me', /if \(r\.act === 'fight'\)[\s\S]{0,400}state\.fleeUntil = 0[\s\S]{0,120}standUp\(\)[\s\S]{0,120}srvAttack\(id\)/.test(w));
t('B escape = stand up + escapeFight', /r\.act === 'escape'\) \{ standUp\(\); escapeFight\('stalled while hit'\)/.test(w));
t('B a monster that hits me is never "behind a wall" (SEEHIT3, walls.md R11)', /seeHitMe\(HITME, num\(c\.objId\), now\(\)\)\) return true;/.test(src));

console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
