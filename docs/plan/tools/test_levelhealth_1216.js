// LEVELHEALTH2 (hunting.md, WORKPLAN P7.10, LuckyStrikz DM 12-13: RustyOne 36-39 for 5 weeks): replay of its log.
//   node docs/plan/tools/test_levelhealth_1216.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0; const t = (m, c, d) => { n++; if (!c) { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } else console.log('ok   ' + m); };
const block = (name) => { const a = SRC.indexOf(`// ${name}-PURE-BEGIN`), b = SRC.indexOf(`// ${name}-PURE-END`); return a < 0 || b < 0 ? '' : SRC.slice(a, b); };
const fnSrc = (name) => { const i = SRC.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0, j = SRC.indexOf('{', i); for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; } return SRC.slice(i, j + 1); };
const ctx = {}; vm.createContext(ctx);
vm.runInContext(block('LEADERFUND') + block('RESCUECAP') + 'var REACHFAIL = ' + (/var REACHFAIL = (\{[^}]*\});/.exec(SRC) || [0, '{}'])[1] + ';\n' + fnSrc('reachFailCount') + fnSrc('reachFailWait') + fnSrc('deathStopUntil') + fnSrc('choiceOnlyHold') + fnSrc('planSpotUnreachable') +
  '\nthis.P = collectPlanLean; this.RC = rescueCapCheck; this.RS = rescueCapStart; this.RR = rescueCapResult; this.F = reachFailCount; this.W = reachFailWait; this.H = choiceOnlyHold; this.U = deathStopUntil;', ctx);

// 1. LEADERFUND replay: leader 2 adena, nine members keep 2M below level 40
const keepFor = (lv) => lv < 40 ? 2000000 : lv < 76 ? 2500000 : 3000000, floorFor = () => 50000;
const mem = ['RustyTwo', 'RustyThree', 'RustyFour', 'RustyFive', 'RustySix', 'RustySeven', 'RustyEight', 'RustyNine'].map((nm, i) => ({ name: nm, level: 37, adena: 2000000 + i * 1000 }));
const old = mem.filter(m => m.adena - keepFor(m.level) >= 50000);
t('replay: with the old keep rule nobody pays the leader (members 2,000,000 .. 2,007,000, keep 2M)', old.length === 0);
const p = ctx.P(mem, { leaderAdena: 2, minFunds: 500000, collectMin: 50000, keepFor, floorFor });
const sum = p.reduce((s, a) => s + a.give, 0);
t('LEADERFUND: a leader with 2 adena gets its minimum (500,000) from the members', sum >= 499998 && sum <= 500000 + 1, sum);
t('LEADERFUND: the richest member pays first and nobody drops below the floor', p[0].name === 'RustyNine' && p.every(a => a.adena - a.give >= 50000), p);
t('LEADERFUND: a leader with enough money = the old rule (nobody below their keep pays)', ctx.P(mem, { leaderAdena: 900000, minFunds: 500000, collectMin: 50000, keepFor, floorFor }).length === 0);
const rich = [{ name: 'A', level: 37, adena: 5000000 }];
const pr = ctx.P(rich, { leaderAdena: 2, minFunds: 500000, collectMin: 50000, keepFor, floorFor });
t('LEADERFUND: a member above its keep still gives that (3M), the rest comes from below the keep', pr.length === 1 && pr[0].give >= 3000000 && pr[0].lean === false, pr);
t('host: both collect steps use collectPlanFor (supply run + !collect)', (SRC.match(/const plan = collectPlanFor\(st\.got\);/g) || []).length === 2);
t('host: CONFIG.lead.leaderMinFunds exists (500000)', /leaderMinFunds: 500000/.test(SRC));

// 2. RESCUECAP replay: 397 rescue trips, "could not get there" again and again
let h, T = 1000000, started = 0, blocked = 0;
for (let i = 0; i < 400; i++) { const c = ctx.RC(h, T); h = c.h; if (!c.ok) { blocked++; T += 120000; continue; } h = ctx.RS(h, T); started++; h = ctx.RR(h, false, T); T += 120000; }
t('replay: 400 rescue attempts every 2 min for 13 h -> far fewer than 397 trips started', started < 30 && blocked > 350, { started, blocked });
let h2 = ctx.RS(undefined, 0); h2 = ctx.RR(h2, false, 1); h2 = ctx.RR(h2, false, 2);
t('RESCUECAP: 2 failures in a row still allowed', ctx.RC(h2, 3).ok === true);
h2 = ctx.RR(h2, false, 3); const c3 = ctx.RC(h2, 4);
t('RESCUECAP: the 3rd failure in a row pauses 30 min, with a reason', c3.ok === false && /3 failed in a row/.test(c3.why) && c3.h.until === 4 + 30 * 60000 && c3.h.trips === 1, c3);
t('RESCUECAP: after the pause it may go again', ctx.RC(c3.h, 4 + 30 * 60000 + 1).ok === true);
let h3; for (let i = 0; i < 6; i++) h3 = ctx.RS(h3, 1000 * i); h3 = ctx.RR(h3, true, 7000);
t('RESCUECAP: a success resets the failures, but 6 starts in 30 min pause too', ctx.RC(h3, 8000).ok === false);
t('host: the rescue loop asks rescueCapOk, records the start and the result', /rescueCapOk\(n\)\);/.test(SRC) && /rescueCapStart\(rescueCap\[name\]/.test(SRC) && /rescueCapResult\(rescueCap\[name\], false/.test(SRC));

// 3. REACHBACKOFF replay: Ant Nest "did not get to" 310 times
let fc; const waits = []; for (let i = 0; i < 6; i++) { fc = ctx.F(fc, 'plan:ant', 1000 + i); waits.push(ctx.W(fc.n)); }
t('REACHBACKOFF: the wait grows 5 min, 15, 45, 2 h 15, 6 h, 6 h', JSON.stringify(waits) === JSON.stringify([300000, 900000, 2700000, 8100000, 21600000, 21600000]), waits);
t('REACHBACKOFF: a new choice (another sig) starts again at 5 min', ctx.F(fc, 'plan:other', 5000).n === 1);
t('REACHBACKOFF: 24 h later the count starts again', ctx.F(fc, 'plan:ant', 1000 + 25 * 3600000).n === 1);
const e = { mode: 'manual', by: 'plan', stay: false };
t('the next spot, not town: a PLAN spot with 3 failed trips is not held (the automatic spot levels on)', ctx.H(null, e, { kind: 'fallback-auto', detail: 'could not get there', retryAt: 99999999, fails: 3 }, 1000, false) === null);
t('a PLAN spot with 1 failed trip still waits for its retry (as before)', typeof ctx.H(null, e, { kind: 'fallback-auto', detail: 'x', retryAt: 99999999, fails: 1 }, 1000, false) === 'string');
t('a spot YOU chose keeps waiting however often it failed', typeof ctx.H(null, { mode: 'manual', by: 'user', stay: false }, { kind: 'fallback-auto', detail: 'x', retryAt: 99999999, fails: 9 }, 1000, false) === 'string');
t('host: manualSpotOnTravel counts the failures per sig and resets them on arrival', /reachFailCount\(manualSw\.failN, sg0, now\(\)\)/.test(SRC) && /manualSw\.failN = null; manualSwSet\('arrived'/.test(SRC));

// 4. "blocked until 2036": the no-time-limit hold is 10 years; a plan spot never gets it
t('replay: the repeat hold lasts 3650 days (= 2036)', new Date(ctx.U([1], 2).until + 1797196239232).getUTCFullYear() >= 2036 || ctx.U([1], 2).until > 3 * 365 * 24 * 3600000);
t('host: a repeated death stop at a PLAN spot (not "stay") is held 1 h only (prevHolds cleared), the spot is banned 24 h', /pe\.by === 'plan' && !pe\.stay\) prevHolds = \[\];/.test(SRC));
t('host: DEATHLOOP pattern kept: deathStopUntil(prevHolds, now())', /const du = deathStopUntil\(prevHolds, now\(\)\);\s+DEATHSTOP\.hold = \{ until: du\.until, repeat: du\.repeat,/.test(SRC));
console.log(`\n${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
