// RUNNERCAP 2026-12-11 (tester Vykaax, #swarmhive 17:31: "the runners can't go in Cruma past lvl 56, so some of my dwarves sit in there
// carrying 150+ scrolls ... they never end up handing off"; requirement docs/requirements/crafter.md R4 RUNNERCAP):
// a runner above a dungeon's entry level cap never tries to enter it (also with stealth); ONE member comes out through the floor
// teleporters, takes the party's shots, hands over its loot and goes back to its spot.
//   node docs/plan/tools/test_runnercap.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// RUNNERCAP-PURE-BEGIN'), j = S.indexOf('// RUNNERCAP-PURE-END');
t('RUNNERCAP-PURE block', i > 0 && j > i);
const P = new Function(S.slice(i, j) + '\nreturn { RUNNERCAP, crunCapFor, crunMeetDecideCap };')();
// the cap = the datapack's (CrumaTower.java MAX_LEVEL; the html: "level 56 and above cannot enter")
const java = path.join(ROOT, 'Scripts', 'data', 'dp', 'ai_teleports', 'CrumaTower__CrumaTower.java');
if (fs.existsSync(java)) { const m = /MAX_LEVEL\s*=\s*(\d+)/.exec(fs.readFileSync(java, 'utf8')); t('the Cruma cap matches the datapack (MAX_LEVEL ' + (m && m[1]) + ')', m && Number(m[1]) === P.RUNNERCAP.cruma); }
else console.log('skip the datapack check (Scripts/data/dp not shipped)');   // PKGSKIP-2026-12-11
t('runner 56 at Cruma -> capped at 55', P.crunCapFor('cruma', 56) === 55);
t('runner 55 at Cruma -> may enter', P.crunCapFor('cruma', 55) === 0);
t('runner 80 in another dungeon -> no cap', P.crunCapFor('fog', 80) === 0 && P.crunCapFor('', 80) === 0);
const walk = { walkIn: true, why: 'walking in with stealth' };
const m = P.crunMeetDecideCap(walk, 'Cruma Tower', 55, 62);
t('the cap beats stealth: meet at the entrance, with the reason', m.walkIn === false && m.cap === 55 && /Cruma Tower lets only level 55 and below in \(I am 62\)/.test(m.why));
t('no cap = the old decision unchanged', P.crunMeetDecideCap(walk, 'Cruma Tower', 0, 50) === walk);
// wiring: runner side
t('the runner finds the dungeon of the party spot and applies the cap', /const cap = capD \? crunCapFor\(capD\.key, num\(Me\.Level\)\) : 0;/.test(S) && /if \(cap\) m = crunMeetDecideCap\(m, capD\.name, cap, num\(Me\.Level\)\);/.test(S));
t('the runner waits up to 8 min at the entrance for the member', /while \(now\(\) - t2 < 480000 && !Me\.IsDead\)/.test(S));
t('all the party\'s shots go to the member that came out', /const who = cap && meetWho \? meetWho : who0;/.test(S));
t('the meeting tells the member about the cap', /meet: meetWho, cap: cap \|\| 0,/.test(S));
// member side
t('the member walks out through the floor teleporters, hands over, then goes back to its spot', /rgWalk\(backD, \{ outside: true \}/.test(S) && /rgWalk\(backD, back, \{ team: false, label: 'back to my party'/.test(S) && /npcEnterDungeon\(backD\.name\)/.test(S));
t('it waits for its own hand-over before going back', /if \(st\.id\) \{ try \{ await crunWaitOrder\(st\.id, Me\.Name, 300000\); \}/.test(S) && /if \(capSt\) capSt\.id = id;/.test(S) && /const capSt = await crunCapOut\(d\);/.test(S) && /if \(capSt\) await crunCapBack\(capSt\);/.test(S));
// the planner: Cruma has a way out from every floor
try {
  const RRG = require('./room_routes_graph'), M = RRG.planner();
  const C = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'dungeon_rooms.json'), 'utf8').replace(/^﻿/, '')).find(d => d.key === 'cruma');
  const D = RRG.withGraph(C), RG = M.rgBuild(D);
  [0, 1].forEach(fi => {
    const r = (C.floors[fi].rooms || [])[0];
    const from = r && r.route && r.route.length ? { x: r.route[r.route.length - 1][0], y: r.route[r.route.length - 1][1], z: r.route[r.route.length - 1][2] } : null;
    const p = from ? M.rgPlan(RG, from, { outside: true }) : { ok: false, why: 'no room point' };
    t(`Cruma ${C.floors[fi].name} -> outside: a way out (${p.ok ? p.steps.filter(s => s.do === 'npc').map(s => s.label).join(' > ') : p.why})`, p.ok && p.steps.some(s => s.do === 'npc' && s.floor === -1));
  });
} catch (e) { if (/ENOENT|Geodata|geodata/.test(String(e))) console.log('skip the planner check (' + String(e).slice(0, 80) + ')'); else t('planner check ran', false, String(e)); }
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
