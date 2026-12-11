// SUPPLYLOWONLY + SHOTSALTID 2026-12-11 (hunting.md R3, crafter.md R23; testers Vykaax 2026-12-10 "out of shots -> town -> back -> town
// again" with the runner off, #23 "parties go to town anyway with the runner on", Grigory #22 "NO SHOTS with soulshots in the bag")
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i0 = SRC.indexOf('function supplyTripDecide(o)'), i1 = SRC.indexOf('\n', i0);
const decide = new Function(SRC.slice(i0, i1) + '\nreturn supplyTripDecide;')();
const base = { due: true, watchOn: true, anyLow: true, runner: false };
t('due + switch on + someone low + no runner = the Giran supply trip', decide(base) === true);
t('nothing low = no trip (the 30-min clock alone sent re-travels back to Giran)', decide(Object.assign({}, base, { anyLow: false })) === false);
t('runner on and answering = no trip (the low party calls the runner)', decide(Object.assign({}, base, { runner: true })) === false);
t('switch off = no trip (as before)', decide(Object.assign({}, base, { watchOn: false })) === false);
t('not due = no trip (as before)', decide(Object.assign({}, base, { due: false })) === false);
// wiring: both time-based Giran trips use it
const hub = SRC.slice(SRC.indexOf('const khHub = (() =>'), SRC.indexOf('const khHub = (() =>') + 900);
t('the re-travel Giran hub uses supplyTripWanted()', hub.includes('return supplyTripWanted();'));
const ns = SRC.slice(SRC.indexOf('function nearStartOk() {'), SRC.indexOf('function nearStartOk() {') + 300);
t('nearStartOk (the leadLevel Giran regroup) uses supplyTripWanted()', ns.includes('if (supplyTripWanted()) return false;'));
t('no other "due + switch" Giran gate is left outside the Giran regroup itself', (SRC.match(/supplyDueNow\(\) && pautoOn\('supplyWatch'\)/g) || []).length === 0);
const rc = SRC.slice(SRC.indexOf('function runnerCovers()'), SRC.indexOf('function runnerCovers()') + 400);
t('runnerCovers: runner switched on, a fresh runner position (< 60 s), not the runner itself, not the crafter', /S\.runnerOn && S\.runner && S\.runner !== Me\.Name && lp && now\(\) - lp\.at < 60000/.test(rc) && rc.includes('crafterModeMe()'));
// SHOTSALTID: auto-shots switch on for another bag item of the same kind + grade when the standard id is gone
const es = SRC.slice(SRC.indexOf('function enableShots() {'), SRC.indexOf('function enableShots() {') + 1500);
t('enableShots: no standard id in the bag -> the first bag shot of my kind and grade (cash / event ids)', /if \(id && itemCount\(id\) <= 0\) \{ const k = shotKind\(\)[\s\S]{0,400}shotKindGradeOf\(String\(it\.Name[\s\S]{0,200}x\.k === k[\s\S]{0,120}if \(alt\) id = alt;/.test(es));
t('enableShots: the alternative comes before the "nothing to switch on" return', es.indexOf('if (alt) id = alt;') > 0 && es.indexOf('if (alt) id = alt;') < es.indexOf('if (!id || itemCount(id) <= 0 || shotsOn === id) return;'));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
