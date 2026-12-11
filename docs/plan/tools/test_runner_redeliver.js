// RUNNERREDELIVER-2026-12-10 guard (crafter.md R9, WORKPLAN P3.1; LuckyStrikz 2026-12-07 00:56: "runner does not hand to the clan leader /
// storage toon or deposit after a run - pack rat"). A delivery that failed (bank busy / no answer in 10 min) was only tried again after the NEXT
// party call: an idle runner in Giran kept the load. Now the idle runner in Giran delivers what it still carries every 10 min.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const t = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' - ' + JSON.stringify(x) : '')); } };
const i = SRC.indexOf('// RUNNERREDELIVER-PURE-BEGIN'), j = SRC.indexOf('// RUNNERREDELIVER-PURE-END');
t('RUNNERREDELIVER-PURE block present', i > 0 && j > i);
const { crunRedeliverDue: due } = new Function(SRC.slice(i, j) + '\nreturn { crunRedeliverDue };')();

const base = { go: true, giran: true, call: false, carry: 12, adenaOver: 0, last: 0, nowMs: 3600000 };
t('idle in Giran, no call, 12 kinds outside the package -> deliver', due(base) === true);
t('adena above the 10M keep only -> deliver', due(Object.assign({}, base, { carry: 0, adenaOver: 5000000 })) === true);
t('nothing outside the package -> nothing to do', due(Object.assign({}, base, { carry: 0 })) === false);
t('a call is waiting -> the call first (it delivers after it)', due(Object.assign({}, base, { call: true })) === false);
t('not in Giran / not free (trade, fight, dead) -> no', due(Object.assign({}, base, { giran: false })) === false && due(Object.assign({}, base, { go: false })) === false);
t('at most every 10 min (a failed delivery never loops)', due(Object.assign({}, base, { last: base.nowMs - 599000 })) === false && due(Object.assign({}, base, { last: base.nowMs - 600000 })) === true);

const serve = SRC.slice(SRC.indexOf('async function crunServe('), SRC.indexOf('async function crunServe(') + 9000);
t('crunServe hands over through the shared crunDeliver (one delivery code)', /const D = await crunDeliver\(S, c\.party\)/.test(serve));
const dl = SRC.slice(SRC.indexOf('async function crunDeliver('), SRC.indexOf('async function crunDeliver(') + 2200);
t('crunDeliver: everything outside the runner package, adena above 10M to a bank, waits up to 10 min for the order', /rolePackage\(/.test(dl) && /keepAdena = 10000000/.test(dl) && /crunWaitOrder\(id, Me\.Name, 600000\)/.test(dl) && /CRUNP\.redAt = now\(\)/.test(dl));
const loop = SRC.slice(SRC.indexOf('// RUNNERREDELIVER-2026-12-10: idle in Giran'), SRC.indexOf('// RUNNERREDELIVER-2026-12-10: idle in Giran') + 1400);
t('the idle loop: in Giran, no call -> crunDeliver(S, \'\') when due; busy while it runs', /if \(!c && !CRUNS\.busy && g\.go && currentTownKey\(\) === 'Giran'/.test(loop) && /crunDeliver\(S, ''\)/.test(loop) && /CRUNS\.busy = true/.test(loop));

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
