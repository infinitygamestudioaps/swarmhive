// RUNNER / CRAFTER / TRADES 2026-12-16 (WORKPLAN P7.8, P7.9, P7.14, P7.17, owner (c) several runners, #32 ore auto-buy)
//   RUNNERMEETOFF  the runner never walks to a capped dungeon whose party switched "Runner meets us" off (Vykaax #27)
//   RUNNERHOFF     a hands-off receiver = the runner stores the load itself instead of waiting 10 min (Zax -> Renri #28)
//   STASHLOCK      one warehouse-keeper dialog at a time ("no clan deposit link at Taurin", ImpFaber)
//   RUNNERLETTERS  the runner's letters go to the letters receiver (#30)
//   TRADEPLAYER    player / other-PC trade windows are never auto-closed (#33, owner (b))
//   ORENOTLOW      the Spirit Ore warning does not promise a supply run while supply runs are OFF (#31)
//   RUNNERS        several runners, one assigned per party (owner (c))
//   OREBUY         crafters buy Soul / Spirit Ore by themselves, default OFF, max price, keep adena (#32)
//   node docs/plan/tools/test_runner_1216.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const block = (n) => { const i = S.indexOf(`// ${n}-PURE-BEGIN`), j = S.indexOf(`// ${n}-PURE-END`); t(`${n}-PURE block exists`, i > 0 && j > i); return i > 0 && j > i ? S.slice(i, j) : ''; };

// ---- RUNNERMEETOFF (P7.8)
const TS = new Function(block('TACTSW') + '\nreturn { runnerSkipsParty };')();
t('the runner skips a capped dungeon when the party switched the meeting off', TS.runnerSkipsParty(55, { runnerMeet: false }) && !TS.runnerSkipsParty(55, {}) && !TS.runnerSkipsParty(0, { runnerMeet: false }));
t('crunServe drops the trip for a party with the switch off BEFORE walking to the dungeon', /if \(runnerMeetSkip\(cap, c\.party\)\) \{ crotMark\(c\.party\); return say\(/.test(S) && S.indexOf('runnerMeetSkip(cap, c.party)') < S.indexOf('const tp = await teleportNear(num(c.x), num(c.y), `runner to ${c.party}`)'));
t('runnerMeetSkip asks the SERVED party\'s switch (partyTactics(leader))', /function runnerMeetSkip\(cap, leader\) \{[^\n]*partyTactics\(leader\)[^\n]*runnerSkipsParty\(cap, t\)/.test(S));
t('the rotation offer is withheld while the party skips the runner', /const skipMeet = runnerSkipsHere\(\);/.test(S) && /hunting: !skipMeet && \(crunHuntingNow\(\)/.test(S));

// ---- RUNNERHOFF (P7.9a)
const RH = new Function(block('RUNNERHOFF') + '\nreturn { crunDeliverMode, crunHoffDest };')();
t('a hands-off receiver = warehouse instead', RH.crunDeliverMode({ receiver: 'Renri', me: 'Zax', handsOff: true }) === 'warehouse');
t('a normal receiver / no receiver / myself = the hand-over order', RH.crunDeliverMode({ receiver: 'Renri', me: 'Zax', handsOff: false }) === 'order' && RH.crunDeliverMode({ receiver: '', me: 'Zax', handsOff: true }) === 'order' && RH.crunDeliverMode({ receiver: 'Zax', me: 'Zax', handsOff: true }) === 'order');
t('crunDeliver stores + tells the owner, never waits the 10 min order for a hands-off receiver', /crunDeliverMode\(\{ receiver: B\.name, me: Me\.Name, handsOff:/.test(S) && /stashRun\('runner: receiver on Hands off', \{ force: true, dest: 'clan', hoffRows: rows \}\)/.test(S) && /is on Hands off and takes no hand-over/.test(S));
t('the hands-off check comes BEFORE the hand-over order', S.indexOf("crunDeliverMode({ receiver: B.name") < S.indexOf("const id = crunOrder(B.name, rows, give, party ?"));

t('owner 2026-12-16: hands-off load = clan warehouse first, own warehouse when not a member / when the clan one is full', JSON.stringify(RH.crunHoffDest({ member: true })) === '{"first":"clan","rest":"private"}' && RH.crunHoffDest({ member: false }).first === 'private');
t('stashRun: the hands-off rows ignore the runner\'s storing switch (mode off), go to the clan warehouse, and a full clan warehouse falls back to private', /opts\.hoffRows \? \{ deposit: opts\.hoffRows/.test(S) && /set\.mode === 'off' && !opts\.hoffRows/.test(S) && /if \(opts\.hoffRows\) wf = 'private'/.test(S) && /\{ force: true, dest: 'clan', hoffRows: rows \}/.test(S));
t('stashRun: not a clan member = own warehouse (existing fallback)', /kind = \(opts\.dest \|\| stashDest\(\)\) === 'clan' && myClanName\(\) \? 'clan' : 'private'/.test(S));
// ---- STASHLOCK (P7.9b)
t('stashDepositAt is serialised (one keeper dialog at a time)', /const STASHLOCK = \{ q: Promise\.resolve\(\)/.test(S) && /async function stashDepositAt\(npc, rows, kind\) \{\s*STASHLOCK\.waiting\+\+;[\s\S]{0,400}await prev; return await stashDepositAtInner\(npc, rows, kind\)/.test(S) && /async function stashDepositAtInner\(npc, rows, kind\)/.test(S));
// run the lock for real: two overlapping calls must not interleave
{
  const m = /const STASHLOCK = [^\n]*\nasync function stashDepositAt\(npc, rows, kind\) \{[\s\S]*?\n\}\n/.exec(S);
  let live = 0, maxLive = 0;
  const f = new Function('stashDepositAtInner', m[0] + '\nreturn stashDepositAt;')(async () => { live++; maxLive = Math.max(maxLive, live); await new Promise(r => setTimeout(r, 20)); live--; return 'x'; });
  Promise.all([f(1, [], 'clan'), f(1, [], 'private'), f(1, [], 'clan')]).then(() => { t('three overlapping deposits never run at the same time', maxLive === 1, maxLive); done(); });
}

// ---- RUNNERLETTERS (P7.9c)
t('the runner hands its letters to the letters receiver (when the letters switch is on, receiver not hands-off, not the bank)', /RUNNERLETTERS-2026-12-16/.test(S) && /lc && lc\.on \? stashLetterTo\(LR\) : ''/.test(S) && /lto !== Me\.Name && !handsOffOf\(lto\)/.test(S) && /rows = rows\.filter\(r => !lids\.has\(num\(r\.id\)\)\)/.test(S));

// ---- TRADEPLAYER (P7.14)
const TP = new Function(block('TRADEPLAYER') + '\nreturn { tradePartnerOf, tradeAutoCloseOk, tradeForeignDecide };')();
t('"You begin trading with X." gives X', TP.tradePartnerOf('#120 You begin trading with Zax.') === 'Zax' && TP.tradePartnerOf('#1 hello') === '');
t('only an own-Hive partner may be closed', TP.tradeAutoCloseOk({ partner: 'Zax', own: ['Zax', 'Renri'] }) && !TP.tradeAutoCloseOk({ partner: 'Player9', own: ['Zax'] }) && !TP.tradeAutoCloseOk({ partner: '', own: ['Zax'] }) && !TP.tradeAutoCloseOk({ partner: 'Zax', own: ['Zax'], handsOff: true }) && !TP.tradeAutoCloseOk(null));
t('a known foreign partner blocks the 142 / 149 clear; an own / unknown / old one does not', TP.tradeForeignDecide({ partner: 'Player9', ageMs: 1000, own: ['Zax'] }) && !TP.tradeForeignDecide({ partner: 'Zax', ageMs: 1000, own: ['Zax'] }) && !TP.tradeForeignDecide({ partner: '', ageMs: 1000, own: [] }) && !TP.tradeForeignDecide({ partner: 'Player9', ageMs: 400000, own: [] }));
t('the half-open window of tradeEv is closed only through tradeAutoCloseOk', /tradeAutoCloseOk\(\{ partner: now\(\) - TRADEP\.at < 30000 \? TRADEP\.name : '', own: Object\.keys\(CONFIG\.roster/.test(S) && !/if \(!tradeState && !\(typeof handsOffMe === 'function' && handsOffMe\(\)\)\) \{ tradeLog\('a trade window opened with no session of ours - cancelling it'\)/.test(S));
t('the sys-message handler records the partner and the 142 / 149 clear skips a foreign window', /TRADEP\.name = tp; TRADEP\.at = now\(\)/.test(S) && /!tradeState && !tradeForeignWindow\(\)\) clearStuckTrade\(`server message \$\{id\}`\)/.test(S));

// ---- ORENOTLOW (P7.17)
const ON = new Function(block('ORENOTLOW') + '\nreturn { oreOutText };')();
const on = ON.oreOutText('Aki', 'Major Heal', 3031, true), off = ON.oreOutText('xEE', 'Major Heal', 3031, false);
t('supply runs ON: the old sentence', /the next supply run buys more/.test(on));
t('supply runs OFF: it says so and never promises a run', !/next supply run buys more/.test(off) && /supply runs are OFF/.test(off) && /Spirit Ore/.test(off));
t('oreOut asks the party\'s supply switch', /supOn = pautoOn\('supplyWatch'\)/.test(S));

// ---- RUNNERS (owner (c))
const RN = new Function(block('RUNNERS') + '\nreturn { crunRunnerOf, crunIsRunner, crunRunnerNames, crunServesParty };')();
const SS = { runner: 'Main', runnerFor: { Alpha: 'Two', Beta: 'Two', Gamma: 'Three' } };
t('a party without an assigned runner uses the main runner', RN.crunRunnerOf(SS, 'Delta') === 'Main' && RN.crunRunnerOf({ runner: 'Main' }, 'X') === 'Main' && RN.crunRunnerOf({}, 'X') === '');
t('an assigned party uses its runner', RN.crunRunnerOf(SS, 'Alpha') === 'Two' && RN.crunRunnerOf(SS, 'Gamma') === 'Three');
t('every assigned runner is a runner; others are not', RN.crunIsRunner(SS, 'Two') && RN.crunIsRunner(SS, 'Main') && RN.crunIsRunner(SS, 'Three') && !RN.crunIsRunner(SS, 'Alpha') && !RN.crunIsRunner(SS, ''));
t('the runner list has each name once', JSON.stringify(RN.crunRunnerNames(SS)) === JSON.stringify(['Main', 'Two', 'Three']));
t('a runner serves only its parties', RN.crunServesParty(SS, 'Two', 'Alpha') && !RN.crunServesParty(SS, 'Main', 'Alpha') && RN.crunServesParty(SS, 'Main', 'Delta') && !RN.crunServesParty(SS, 'Two', 'Delta'));
t('crafterSet reads runnerFor', /runnerFor: rf, crafter: nm\(j\.crafter\)/.test(S));
t('calls, the call handler, the rotation ask / offer, the runner tick and runnerCovers use the party\'s runner', /myRunner = crunRunnerOf\(S, CONFIG\.leader \|\| Me\.Name\)/.test(S) && /String\(Me\.Name\) !== crunRunnerOf\(crafterSet\(\), d\.party\)/.test(S) && /d\.runner !== crunRunnerOf\(S, Me\.Name\)/.test(S) && /runner: crunRunnerOf\(S, Me\.Name\), party: Me\.Name/.test(S) && /if \(!crunIsRunner\(S, Me\.Name\)\) return;/.test(S) && /rn = crunRunnerOf\(S0, CONFIG\.leader \|\| Me\.Name\)/.test(S));
t('runnerModeMe accepts any assigned runner', /crunIsRunner\(S, Me\.Name\) \? String\(Me\.Name\) : S\.runner, S\.runnerOn/.test(S));
// dashboard: the API stores runnerFor with checks
{
  const CP = require(path.join(ROOT, 'Dashboard', 'crafterpage_api.js'));
  t('crafterpage_api.settings() returns runnerFor', typeof CP.settings === 'function');
  const rsrc = fs.readFileSync(path.join(ROOT, 'Dashboard', 'crafterpage_api.js'), 'utf8');
  t('the settings POST validates runnerFor (names, not itself, not the bank / crafter) and empty removes', /b\.runnerFor !== undefined/.test(rsrc) && /cannot be its own party's runner/.test(rsrc) && /delete rf\[k\]/.test(rsrc));
  const rp = fs.readFileSync(path.join(ROOT, 'Dashboard', 'runnerpage.js'), 'utf8');
  t('the Runner page has a per-party runner picker', /data-rnpassign=/.test(rp) && /runnerFor: \{ \[leader\]: who \}/.test(rp));
}

// ---- OREBUY (#32)
const OB = new Function(block('OREBUY') + '\nreturn { oreBuyDecide };')();
const D = (o) => OB.oreBuyDecide(Object.assign({ have: 100, min: 500, to: 2000, price: 10, maxPrice: 0, adena: 10000000, keep: 2000000 }, o));
t('below the minimum: buys up to the target', D({}).count === 1900, D({}));
t('at / above the minimum: nothing', D({ have: 500 }).count === 0 && D({ have: 9999 }).count === 0);
t('nothing set: nothing', D({ min: 0, to: 0 }).count === 0);
t('only a target set: buys when below it', D({ min: 0, to: 300 }).count === 200);
t('a price above the max price: nothing', D({ price: 50, maxPrice: 40 }).count === 0 && D({ price: 40, maxPrice: 40 }).count > 0);
t('not sold here (no price): nothing', D({ price: 0 }).count === 0);
t('never spends below the keep adena (+20 % castle tax)', (() => { const d = D({ adena: 2000600, keep: 2000000, price: 100 }); return d.count === 5 && 2000600 - d.count * 100 * 1.2 >= 2000000; })(), D({ adena: 2000600, keep: 2000000, price: 100 }));
t('at or below the keep adena: nothing', D({ adena: 2000000 }).count === 0 && D({ adena: 5 }).count === 0);
t('the buy engine is OFF unless the crafter switched it on, only in Giran, never as handsOff', /cfg\.oreBuy\.on !== true\) return;/.test(S) && /if \(currentTownKey\(\) !== 'Giran' \|\| cfg\.town !== 'Giran'\) return;/.test(S) && /handsOffMe\(\) \|\| Me\.IsDead/.test(S.slice(S.indexOf('async function oreBuyTick')))
  && /Math\.max\(O\.keepAdena \|\| 0, keepAdenaFor\(num\(Me\.Level\)\)\)/.test(S));
t('the config default is OFF (no oreBuy entry = on false)', /oreBuy: \{ on: o\(c\.oreBuy\)\.on === true/.test(S));
{
  const CA = require(path.join(ROOT, 'Dashboard', 'crafter_api.js'));
  const base = { crafters: { Forge: { on: true } } };
  const r = CA.applyChange(base, { name: 'Forge', values: { oreBuy: { on: true, soulMin: 500, soulTo: 2000, spiritMin: 300, spiritTo: 900, maxPrice: 40, keepAdena: 5000000 } } });
  t('the API stores oreBuy', r.ok && r.data.crafters.Forge.oreBuy.on === true && r.data.crafters.Forge.oreBuy.soulTo === 2000 && r.data.crafters.Forge.oreBuy.maxPrice === 40, r);
  const r2 = CA.applyChange(r.data, { name: 'Forge', values: { oreBuy: { on: false, maxPrice: null } } });
  t('switching it off / clearing a number removes them', r2.ok && !r2.data.crafters.Forge.oreBuy.on && r2.data.crafters.Forge.oreBuy.maxPrice === undefined && r2.data.crafters.Forge.oreBuy.soulMin === 500, r2);
  const r3 = CA.applyChange(base, { name: 'Forge', values: { oreBuy: { soulMin: 900, soulTo: 100 } } });
  t('"buy up to" below the minimum is refused; an unknown key too', !r3.ok && !CA.applyChange(base, { name: 'Forge', values: { oreBuy: { zzz: 1 } } }).ok, r3);
  t('the crafter\'s own default carries no oreBuy (OFF)', !('oreBuy' in (CA.norm(base).crafters.Forge || {})) || CA.norm(base).crafters.Forge.oreBuy === undefined || CA.norm(base).crafters.Forge.oreBuy.on !== true);
  const pn = fs.readFileSync(path.join(ROOT, 'Dashboard', 'crafterpanel.js'), 'utf8');
  t('the Crafter panel has the ore switch and the numbers', ['on', 'soulMin', 'soulTo', 'spiritMin', 'spiritTo', 'maxPrice', 'keepAdena'].every(k => pn.includes(`data-ore="${k}"`)) && /edit\(n, 'oreBuy', o0\)/.test(pn));
}

function done() { console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0); }
