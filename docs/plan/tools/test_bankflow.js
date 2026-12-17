// BANKFLOW 2026-12-11 (crafter.md R9 / R15 / R17, trade.md; WORKPLAN P3.1 #20 / #21 + Discord item 7):
//  COLLSTORE  - the collector stores its bag also with "Sell marked items" OFF and when it is not the clan leader (only the SALE needs both)
//  BANKREFUSE - a refused hand-over makes the bank's sweep due; a deposit that stored less than asked is said in party chat
//  RUNNERACK  - a giver on its way to the runner (its hand-over order runs) keeps the runner waiting (within its 8-min cap)
//  TRADEHALF  - a trade window with no session of ours is cancelled; a late add of an ended trade cancels; a refused / cancelled session closes its window
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
// COLLSTORE
const col = SRC.slice(SRC.indexOf('// COLLECTOR stay: every 30 s'), SRC.indexOf('// GEARPASS host (2026-10-27'));
t('COLLSTORE: no early return for a collector that is not the clan leader', !col.includes("if (here !== 'Giran' || Me.Name !== clanLeaderName()) return;"));
t('COLLSTORE: no early return when selling is off', !col.includes("if (!pautoOn('sell')) { COLLT.checkAt = now(); return; }"));
t('COLLSTORE: the sale still needs clan leader + sell switch', col.includes("const sellOk = Me.Name === clanLeaderName() && pautoOn('sell');") && col.includes('const W = !sellOk ? [] :'));
t('COLLSTORE: storing the bag (stashRun) comes after the sale part and is not behind sellOk', col.indexOf("stashRun('collector: store the bag'") > col.indexOf('const sellOk'));
// BANKREFUSE
const i0 = SRC.indexOf('function crunSweepDue(o) {'), i1 = SRC.indexOf('\n}\n', i0) + 2;
const due = new Function(SRC.slice(i0, i1) + '\nreturn crunSweepDue;')();
const b = { role: 'bank', inGiran: true, busy: false, lvl: '', kinds: 40, lastAt: 0, now: 10 * 3600000 };
t('BANKREFUSE: a bank with 40 kinds and no refusal: not due (as before)', due(b) === false);
t('BANKREFUSE: the same bank after a refused hand-over: due', due(Object.assign({}, b, { refused: true })) === true);
t('BANKREFUSE: never while busy / out of Giran / within 10 min of the last sweep', !due(Object.assign({}, b, { refused: true, busy: true })) && !due(Object.assign({}, b, { refused: true, inGiran: false })) && !due(Object.assign({}, b, { refused: true, lastAt: b.now - 60000 })));
t('BANKREFUSE: the receiver records the refusal and the sweep passes it (30 min)', SRC.includes("if (typeof CRSW !== 'undefined') CRSW.refusedAt = now();") && SRC.includes('refused: now() - (CRSW.refusedAt || 0) < 1800000'));
t('BANKREFUSE: a short deposit is said in party chat', /if \(\(r && r\.done \|\| \[\]\)\.length < put\.length\) \{ const m = `bank: my bag stays full[\s\S]{0,400}SayToParty/.test(SRC));
// RUNNERACK
t('RUNNERACK: the giver says it is coming when its hand-over order starts, and stops saying it in the finally', SRC.includes("const coming = (until) => { try { App.emit('swarm.handover.coming'") && SRC.includes('coming(now() + 12 * 60000);') && SRC.includes('away(0); coming(0);'));
t('RUNNERACK: the receiver keeps the givers on their way', SRC.includes("App.on('swarm.handover.coming', (e) => { const d = e.data || {}; if (d.to !== Me.Name || !d.giver) return; HOV.host.coming = HOV.host.coming || {}; HOV.host.coming[d.giver] = Number(d.until) || 0; });"));
t('RUNNERACK: the runner counts them as receiving (its 8-min cap in runnerStayDecide is unchanged)', SRC.includes('Object.values(HOV.host.coming || {}).some(u => num(u) > now())') && /if \(Number\(o\.sinceHere\) >= 480000\) return 'timeout';/.test(SRC));
// TRADEHALF
t('TRADEHALF: a window with no session is cancelled after 3 s (not on hands off; TRADEPLAYER 2026-12-16: only when its partner is one of our own characters)', /if \(!r\.apply && ev === 'started' && !tradeState\) setTimeout\(\(\) => \{ try \{ if \(!tradeState && tradeAutoCloseOk\(\{[^\n]{0,260}handsOff: \(typeof handsOffMe === 'function' && handsOffMe\(\)\)[\s\S]{0,300}clearStuckTrade\('a trade window with no session'\)/.test(SRC));
t('TRADEHALF: a late add of an ended trade cancels its window', SRC.includes("if (!tradeState) clearStuckTrade('a late add of an ended trade'); return; }"));
t('TRADEHALF: both trade finallys close a refused / cancelled session', (SRC.match(/if \(!tradeState \|\| !tradeState\.done \|\| \/\^\(refused\|cancel\)\$\/\.test\(String\(tradeState\.done\)\)\) \{ try \{ Send\.TradeDone\(0\); \}/g) || []).length === 2);
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
