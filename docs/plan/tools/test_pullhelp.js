// test_pullhelp.js - requirement safety.md S4 PULLHELP (tester Grigory 2026-12-08 16:20: "the party does not help a member who pulled while
// moving to the spot; he dies, they TP to town, repeat"; owner 2026-12-10 chose S4 over RUNON):
//   A  swarm.js MOVETOGETHER-PURE mtDecide on a leg: ONE monster on us stops the team; a member being hit stops it even after the leg budget;
//      nobody hit and no monster = run on; the waypoint rule is unchanged
//   B  the wiring: MT.legPack 1, members carry fight = their swarm.pos hit, mtTeamAttackers counts monsters on any teammate;
//      at the spot ATTACKFIRST switches to a monster hitting ANY teammate (healer first, me, then the rest)
//   node docs/plan/tools/test_pullhelp.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, x) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (x !== undefined ? ' -- got ' + JSON.stringify(x).slice(0, 300) : '')); } };
const blk = (b, e) => { const i = src.indexOf(b), j = src.indexOf(e, i + 1); if (i < 0 || j < i) { console.error(b + ' not found'); process.exit(1); } return src.slice(i, j); };

// A: run the real mtDecide (its block needs a few host helpers: stubbed)
const mtSrc = blk('// MOVETOGETHER-PURE-BEGIN', '// MOVETOGETHER-PURE-END');
const M = new Function('now', 'note', mtSrc + '\nreturn { MT, mtDecide };')(() => 0, () => { });
const mm = (o) => Object.assign({ name: 'A', online: true, alive: true, benched: false, left: false, reached: 3, prog: 3000, d: 50, stuck: null, fight: false, low: false, crit: false }, o);
const D = (o) => M.mtDecide(Object.assign({ now: 100000, phase: 'leg', gate: 3, n: 6, since: 99000, leaderProg: 3000, cfg: {}, trail: [], pacing: false, fightDone: false, fight: true, members: [mm({})], attackers: 0, legFightDone: false }, o));
const one = D({ attackers: 1 });
t('A one monster on a teammate on a leg -> the team stops and fights', one.act === 'fight', one);
const hit = D({ attackers: 0, members: [mm({ fight: true })] });
t('A a member being hit on a leg -> fight ("a teammate is being hit")', hit.act === 'fight' && /teammate is being hit/.test(hit.line || ''), hit);
t('A leg budget used up but a member still hit -> nobody walks on', D({ attackers: 3, legFightDone: true, members: [mm({ fight: true })] }).act === 'fight');
t('A leg budget used up and nobody hit -> run on (a respawning hallway never holds the team)', D({ attackers: 3, legFightDone: true }).act !== 'fight');
t('A nobody hit, no monster on us -> no fight stop', D({}).act !== 'fight');
t('A a dead / benched member being "hit" does not hold the team', D({ members: [mm({ fight: true, alive: false })] }).act !== 'fight' && D({ members: [mm({ fight: true, benched: true })] }).act !== 'fight');
t('A travel fights switched off by the route rules (fight false) -> no stop', D({ fight: false, attackers: 2, members: [mm({ fight: true })] }).act !== 'fight');

// B
t('B MT.legPack is 1 (S4)', M.MT.legPack === 1);
t('B members carry fight = their reported hit (swarm.pos)', /fight: !!\(lp && lp\.hit\)/.test(src));
t('B mtDecide gets the monsters on the team (mtTeamAttackers) on a leg', /attackers: phase === 'leg' \? mtTeamAttackers\(\) : 0/.test(src));
t('B at the spot: ATTACKFIRST switches to a monster hitting any teammate (healer, me, the rest)', /it is hitting our healer/.test(src) && /`it is hitting \$\{p\.on\}`/.test(src) && /Object\.keys\(inst\.attackers \|\| \{\}\)\.forEach/.test(src));

console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
