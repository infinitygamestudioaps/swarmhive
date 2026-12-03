// GKWRONG2-2026-11-27 (owner: "why does shaded keep porting back to giran?"): Heine's gatekeeper "Field of Silence" lands at 91096,182303 on L2Toggle,
// 10.1k from the datapack landing (80987,182423); the 6k check said "landed in the wrong place" and Tank1 looped .giran -> .heine -> teleport for 30+ min.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const i0 = SRC.indexOf('const GKWRONG = {'), i1 = SRC.indexOf('function teleportTargets(text) {');
const F = new Function(SRC.slice(i0, i1) + '\nreturn gkWrongPlace;')();
const me = { x: 91096, y: 182303 };
t('Tank1 replay: Field of Silence 10.1k from the datapack spot, far from the Heine gatekeeper = that place (no loop)', !F({ dExp: 10109, dNpc: 40000, learned: null, me }));
t('a landing next to the gatekeeper (no real teleport) is still wrong', F({ dExp: 10109, dNpc: 300, learned: null, me }));
t('a totally different destination (30k away) is still wrong', F({ dExp: 30000, dNpc: 40000, learned: null, me }));
t('within 6k = fine as before', !F({ dExp: 2000, dNpc: 300, learned: null, me }));
t('a learned landing for this link = fine (even 30k from the datapack spot)', !F({ dExp: 30000, dNpc: 40000, learned: { x: 91100, y: 182300 }, me }));
t('gkTeleport uses it and learns the real landing (gk_landing_live.json, key link:<text>)', SRC.includes('gkWrongPlace({ dExp: Math.min(...exp.map(e => distTo(e.x, e.y))), dNpc:') && SRC.includes("gkLandingLearn({ desc: 'link:' + String(wanted.text).toLowerCase()"));
console.log(`gkwrong2: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
