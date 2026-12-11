// DEATHLOOP-2026-12-11 guard (safety.md S1 DEATHLOOP): a solo character at a chosen spot is never only revived and sent back.
// Replay: Vykaax's FindStuff13 (solo, logs via the owner 2026-12-11): 300 "revived OK" lines in 2 days, each time back to its chosen
// Devil's Isle Caves room; the death handler returned before the death stop for every solo character at a chosen spot.
//   node docs/plan/tools/test_deathloop.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
function fnSrc(name) {
  const i = SRC.indexOf('function ' + name + '('); if (i < 0) return '';
  let d = 0, j = SRC.indexOf('{', i);
  for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; }
  return SRC.slice(i, j + 1);
}
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fnSrc('deathStopUntil') + '\n' + fnSrc('deathStopHold') + '\nthis.U = deathStopUntil; this.H = deathStopHold;', ctx);
const T = 1e12, H = 3600000;
const first = ctx.U([], T), again = ctx.U([T - 5 * H], T), old = ctx.U([T - 30 * H], T);
t('first death stop at a spot: wait 1 h', first.repeat === false && first.until === T + H);
t('another death stop at the same spot within 24 h: no time limit', again.repeat === true && again.until > T + 365 * 24 * H);
t('an older stop (30 h ago) counts as a first one again', old.repeat === false && old.until === T + H);
const h = { until: again.until, repeat: true, sig: 's', seq: 1, name: "Devil's Isle Caves" };
const txt = ctx.H(h, { now: T + 10 * H, sig: 's', seq: 1, ack: false });
t('repeat hold: still waiting 10 h later, and says why ("died again ... no going back")', /died again at Devil's Isle Caves/.test(txt));
t('repeat hold: Resolve / an order / another spot still end it',
  ctx.H(h, { now: T, sig: 's', seq: 1, ack: true }) === '' && ctx.H(h, { now: T, sig: 's', seq: 2, ack: false }) === '' && ctx.H(h, { now: T, sig: 'x', seq: 1, ack: false }) === '');
t('solo: the death handler returns early only without a spot (a chosen spot goes on to the death stop)',
  SRC.includes('if (soloNow) { soloDeathLearn(); if (!sp) { autoLvl.spot = null;') && !SRC.includes('if (soloNow) { soloDeathLearn(); if (!(sp && !sp.manual))'));
t('the hold uses deathStopUntil with the last hold at the same spot',
  /const du = deathStopUntil\(prevHolds, now\(\)\);\s+DEATHSTOP\.hold = \{ until: du\.until, repeat: du\.repeat,/.test(SRC));
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
