// SOLOCROWD-2026-12-11 guard (hunting.md SOLOCROWD): a solo character that does not fight because every monster stands in a pack says so.
// Replay: Vykaax's FindStuff13 (logs via the owner 2026-12-11) stood at full HP in its chosen Cruma 2nd floor Ossiud room ("0 kills in
// 5 min with 9 monsters here"), went to Giran and back 6 times and never said why: the solo pull rule refused every monster silently.
//   node docs/plan/tools/test_solocrowd.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
const a = SRC.indexOf('// SOLOSAFE-PURE-BEGIN'), b = SRC.indexOf('// SOLOSAFE-PURE-END');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(SRC.slice(a, b) + '\nthis.R = { SOLOSAFE, SOLOCROWD, soloCrowdStep, soloPullOk };', ctx);
const R = ctx.R;
// the Ossiud room: 9 aggressive monsters in packs of 3 - each target has 2 others in its aggro range
const mobs = []; [[0, 0], [3000, 0], [0, 3000]].forEach(([x, y], g) => { for (let k = 0; k < 3; k++) mobs.push({ id: g * 3 + k + 1, x: x + k * 150, y, z: 0, ag: 400, n: 'Ossiud' }); });
const refused = mobs.filter(m => !R.soloPullOk({ id: m.id, x: m.x, y: m.y, z: m.z }, mobs, { raids: [] }, R.SOLOSAFE).ok).length;
t('replay: in a room of packs of 3 the pull rule refuses all 9 monsters (the rule itself is unchanged: max ' + R.SOLOSAFE.pullOthers + ' other)', refused === 9 && R.SOLOSAFE.pullOthers === 1);
const st = { since: 0, saidAt: 0, afterMs: 90000, everyMs: 600000 }, T = 1e9;
const o = (dt, extra) => Object.assign({ found: false, refused: 9, why: '2 other aggressive monsters would join (Ossiud, Ossiud)', now: T + dt }, extra || {});
t('not said at once (a pack may walk apart)', R.soloCrowdStep(st, o(0)) === '' && R.soloCrowdStep(st, o(60000)) === '');
const said = R.soloCrowdStep(st, o(95000));
t('said after 90 s with the reason and the way out (quieter room / a party)', /not fighting: all 9 monsters here stand in packs/.test(said) && /Choose a quieter room, or hunt here with a party/.test(said) && /would join/.test(said));
t('not repeated within 10 min, repeated after', R.soloCrowdStep(st, o(300000)) === '' && R.soloCrowdStep(st, o(95000 + 600001)) !== '');
t('a target found resets it (no word while it fights)', R.soloCrowdStep(st, o(2e6, { found: true })) === '' && st.since === 0);
t('no monster refused (an empty room) = nothing to say here (the slow-hunt check covers it)', R.soloCrowdStep({ since: 0, saidAt: 0, afterMs: 90000, everyMs: 600000 }, o(1e7, { refused: 0 })) === '');
t('nnFight counts the refusals and reports them for a solo character',
  /if \(!pk\.ok\) \{ pullNo\+\+; pullWhy = pk\.why; return; \}/.test(SRC) && /let bd = 1e9, pullNo = 0, pullWhy = '';/.test(SRC) && /soloCrowdStep\(SOLOCROWD, \{ found: !!t, refused: pullNo, why: pullWhy, now: now\(\) \}\)/.test(SRC));
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
