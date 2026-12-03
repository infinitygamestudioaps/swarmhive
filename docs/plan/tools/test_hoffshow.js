// HOFFSHOW-2026-11-27 (owner: "why is dagger1 not running?" - Dagger1 stood idle in Giran for 12 days under a Hands off nobody saw ->
// "Make sure that it shows HANDS OFF some where CLEAR so we can see it. Also he have death penalty"):
//  1. a red HANDS OFF banner in the dashboard header (every page) naming each hands-off character as a link to its page,
//     a red HANDS OFF chip on its party-card row and a red banner on its character page;
//  2. RUNNERDP: the runner (never levels, so no team DP trip reaches it), idle in Giran with a Death Penalty and no Recovery scroll,
//     buys + reads them at Helvetia (dpBuyMine), at most every 10 min.
const fs = require('fs'), path = require('path'), vm = require('vm');
const D = path.join(__dirname, '../../../Dashboard');
const RS = fs.readFileSync(path.join(D, 'runswitch.js'), 'utf8'), CSS = fs.readFileSync(path.join(D, 'runswitch.css'), 'utf8'), IDX = fs.readFileSync(path.join(D, 'index.html'), 'utf8');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d).slice(0, 300) : '')); } };

function sandbox(handsOff) {
  const el = { innerHTML: '' };
  const ctx = { window: {}, console, setTimeout, Promise, JSON, Date, encodeURIComponent, CustomEvent: function () { },
    document: { getElementById: (id) => id === 'runAll' ? el : null, addEventListener: () => { }, dispatchEvent: () => { } },
    STATE: { run: { parties: [{ leader: 'Dagger1', on: true, members: ['Dagger1'] }, { leader: 'Destroyer3', on: true, members: ['Destroyer3', 'Destroyer4'] }], handsOff } } };
  vm.createContext(ctx); vm.runInContext(RS, ctx);
  return { R: ctx.window.RunSwitch, el };
}
const ho = { Dagger1: { on: true, at: '2026-11-15T13:21:57.905Z', by: 'Claude' }, Tank1: { on: true, at: '2026-11-15T13:19:25.690Z', by: 'Claude' } };
const a = sandbox(ho); a.R.paintHeader();
t('header: a HANDS OFF banner names every hands-off character', /class="hoffbar"[^>]*>✋ HANDS OFF: /.test(a.el.innerHTML) && a.el.innerHTML.includes('>Dagger1</a>') && a.el.innerHTML.includes('>Tank1</a>'), a.el.innerHTML);
t('header: each name links to its character page', a.el.innerHTML.includes('href="#/char/Dagger1"') && a.el.innerHTML.includes('href="#/char/Tank1"'));
t('header: the banner comes first (before Log in all / Start all)', a.el.innerHTML.indexOf('hoffbar') < a.el.innerHTML.indexOf('data-loginall'));
const n = sandbox({}); n.R.paintHeader();
t('header: nobody hands off = no banner', !n.el.innerHTML.includes('hoffbar') && n.el.innerHTML.includes('data-loginall'));
t('party row: a red HANDS OFF chip for a hands-off character, none for the others', /class="chip hoffchip"[^>]*>✋ HANDS OFF</.test(a.R.handsOffChip('Dagger1')) && a.R.handsOffChip('Destroyer3') === '');
t('character page: a red HANDS OFF banner above the switch', /^<div class="hoffbig">✋ HANDS OFF/.test(a.R.charBlock('Dagger1')) && !a.R.charBlock('Destroyer3').includes('hoffbig'));
t('index.html: the party-card member row shows the chip', IDX.includes('RunSwitch.handsOffChip(c.name)'));
t('css: banner, chip and page banner are red with white bold text', /\.hoffbar \{[^}]*background: #b3261e;[^}]*color: #fff;[^}]*font-weight: 800/.test(CSS) && /\.chip\.hoffchip \{[^}]*background: #b3261e/.test(CSS) && /\.hoffbig \{[^}]*background: #b3261e/.test(CSS));

// RUNNERDP
const i0 = SRC.indexOf('const RUNNERDP = {'), i1 = SRC.indexOf('setInterval(() => {', i0);
const F = new Function(SRC.slice(i0, i1) + '\nreturn { RUNNERDP, crunDpDue };')();
const base = { go: true, lvl: false, dp: 1, scrolls: 0, giran: true, last: 0, nowMs: 10 * 3600000 };
t('Dagger1 replay: idle in Giran, DP 1, no scroll = buy + read now', F.crunDpDue(base));
t('a scroll in the bag = no buy (the 15 s reader uses it)', !F.crunDpDue(Object.assign({}, base, { scrolls: 1 })));
t('no penalty / not in Giran / busy / leveling = no buy', !F.crunDpDue(Object.assign({}, base, { dp: 0 })) && !F.crunDpDue(Object.assign({}, base, { giran: false })) && !F.crunDpDue(Object.assign({}, base, { go: false })) && !F.crunDpDue(Object.assign({}, base, { lvl: true })));
t('at most every 10 min (a failed buy does not loop)', !F.crunDpDue(Object.assign({}, base, { last: base.nowMs - 5 * 60000 })) && F.crunDpDue(Object.assign({}, base, { last: base.nowMs - 11 * 60000 })));
const tick = SRC.slice(SRC.indexOf('// RUNNERDP-2026-11-27: no call waiting'), SRC.indexOf('crunRotateTick(S)) return;'));
t('source: the runner tick checks it while waiting for calls (no call), before the rotation, after the hands-off stop', tick.includes('if (!c) try {') && tick.includes("dpBuyMine('runner idle in Giran')") && tick.includes('CRUNP.dpAt = now(); CRUNS.busy = true;') && SRC.indexOf("if (handsOffMe()) { CRUNS.state = 'hands off'; return; }") < SRC.indexOf("dpBuyMine('runner idle in Giran')"));
console.log(`hoffshow: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
