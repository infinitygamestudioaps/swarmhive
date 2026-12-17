// ORDERKEEP guard test (owner 2026-12-16: "Make sure it never gets lost again ... You need to keep state of your things.").
// Replays the live case: `!whtake 7079:264 clan Tank1` reached Dagger1 17 s after a deploy (20:23:41Z deploy, 20:23:58Z order), it was marked
// "done (dispatched)", the reload killed it, nothing ran; the resend 20:28:11Z hit a window that is not the clan warehouse actor and returned silently.
//   1) ORDERKEEP-PURE (swarm.js) in node: the order is re-run exactly once after the reload, a second reload does not run it a third time,
//      too old / town orders are failed with a reason, the whtake re-run skips what was done (bag / hand-over)
//   2) with the REAL ORDERQ-PURE oqPlan: the taken order is never run twice by the queue itself, only by the resume
//   3) Dashboard/orderkeep.js: deploy window hold, the clan warehouse order is routed from the clan leader to the actor (Crafter1)
//   4) wiring source checks (swarm.js, server.js, deploy_swarm.ps1): "dispatched" is no longer done, whCommand never returns silently
//   node docs/plan/tools/test_orderkeep.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; console.log('FAIL ' + msg); } };
const blk = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('block not found: ' + a); return SRC.slice(i, j); };
const PURE = blk('// ORDERQ-PURE-BEGIN', '// ORDERQ-PURE-END'), KEEP = blk('// ORDERKEEP-PURE-BEGIN', '// ORDERKEEP-PURE-END'), STICK = blk('// ORDERSTICK-PURE-BEGIN', '// ORDERSTICK-PURE-END');
const P = new Function(STICK + PURE + KEEP + '\nreturn { OQ, oqPlan, okResumePlan, okWhStep, okWhTaken, okRefuse, okMaxAge, okKind, ORDER_CMDS };')();

// ---- 1) the replay -----------------------------------------------------------------------------------------------------------------------
const T0 = Date.parse('2026-12-16T20:23:58Z'), CMD = '!whtake 7079:264 clan Tank1';
const isOrderCmd = (c) => P.ORDER_CMDS.test(String(c).trim().split(/\s+/)[0].toLowerCase());
const queue = { v: 1, name: 'Dagger1', orders: [{ id: 'omxqkw3sg1frzd6', cmd: CMD, from: 'Dagger1', at: T0, ttlMs: 600000, state: 'queued' }] };
const ictx = (o) => Object.assign({ me: 'Dagger1', leader: 'Dagger1', now: T0 + 1000, ready: true, chat: [], isNew: () => false, isStop: () => false }, o);
let st = { orders: {} };
// run A (the script of the deploy): takes the order, acknowledged on disk, the handler starts and is cut off by the reload
let r = P.oqPlan(queue, st, ictx());
check(r.run.length === 1 && r.run[0].id === 'omxqkw3sg1frzd6', 'run A: the order is run');
st.orders.omxqkw3sg1frzd6 = { state: 'running', async: true, cmd: CMD, from: 'Dagger1', orderAt: T0, ttlMs: 600000, runId: 'A', at: T0 + 1000 };
// run B (the reload 37 s later): the queue itself must not run it (exactly once) ...
r = P.oqPlan(queue, st, ictx({ now: T0 + 40000 }));
check(r.run.length === 0, 'run B: the queue never runs a taken order again');
// ... the resume does, once
let plan = P.okResumePlan(st, { runId: 'B', now: T0 + 40000, isOrderCmd });
check(plan.length === 1 && plan[0].action === 'resume' && /again once/.test(plan[0].why), 'run B: the order is resumed once');
Object.assign(st.orders.omxqkw3sg1frzd6, { state: 'acknowledged', resumes: 1, runId: 'B' });   // what oqResumeScan writes before it dispatches
check(P.okResumePlan(st, { runId: 'B', now: T0 + 41000, isOrderCmd }).length === 0, 'run B: scanned again = nothing (never doubled)');
// run C: another reload while the re-run ran: NOT a third time
plan = P.okResumePlan(st, { runId: 'C', now: T0 + 90000, isOrderCmd });
check(plan.length === 1 && plan[0].action === 'failed' && /third time/.test(plan[0].why), 'run C: a second cut-off = failed with a reason, not run a third time');
// too old
st.orders.omxqkw3sg1frzd6 = { state: 'running', cmd: CMD, orderAt: T0, runId: 'A' };
plan = P.okResumePlan(st, { runId: 'B', now: T0 + 31 * 60000, isOrderCmd });
check(plan[0].action === 'failed' && /older than 30 min/.test(plan[0].why), 'older than 30 min = failed + reason');
// kinds
check(P.okMaxAge('!market') === 600000 && P.okMaxAge('!whtake x') === 1800000, 'max age per kind');
st.orders.o1 = { state: 'running', cmd: '!town giran', orderAt: T0, runId: 'A' }; st.orders.o2 = { state: 'running', cmd: '!stop', orderAt: T0, runId: 'A' };
plan = P.okResumePlan({ orders: { o1: st.orders.o1, o2: st.orders.o2 } }, { runId: 'B', now: T0 + 5000, isOrderCmd });
check(plan.find(p => p.id === 'o1').action === 'failed' && plan.find(p => p.id === 'o2').action === 'done', 'a town order is left to resumeOrder (failed + reason), a !stop stays done');
check(P.okResumePlan({ orders: { x: { state: 'done', cmd: CMD, runId: 'A' }, y: { state: 'failed', cmd: CMD, runId: 'A' } } }, { runId: 'B', now: T0, isOrderCmd }).length === 0, 'finished orders are never touched');
// whtake re-run steps
const want = [{ id: 7079, count: 264 }];
check(P.okWhStep({ resumes: 1 }, want, {}) === 'take', 'whtake re-run: nothing done yet = take');
check(P.okWhStep({ resumes: 1, bag0: { 7079: 10 } }, want, { 7079: 274 }) === 'handover', 'whtake re-run: the 264 are already in the bag = no second take');
check(P.okWhStep({ resumes: 1, bag0: { 7079: 10 } }, want, { 7079: 100 }) === 'take', 'whtake re-run: only part in the bag = take again');
check(P.okWhStep({ resumes: 1, took: [{ id: 7079, count: 264 }] }, want, {}) === 'handover', 'whtake re-run: took recorded = hand-over step');
check(P.okWhStep({ resumes: 1, took: [{ id: 7079 }], hov: 'wht_shaded_x' }, want, {}) === 'wait-handover', 'whtake re-run: hand-over made = only wait for it');
check(P.okWhTaken([{ id: 5, count: 'all' }], { 5: 0 }, { 5: 3 }) && !P.okWhTaken([{ id: 5, count: 'all' }], { 5: 3 }, { 5: 3 }), 'take all = the stack grew');
const rf = P.okRefuse('the clan warehouse actor is Crafter1'); check(rf.state === 'failed' && /Crafter1/.test(rf.why), 'refuse = failed + reason');

// ---- 3) dashboard side ---------------------------------------------------------------------------------------------------------------------
const OK = require(path.join(ROOT, 'Dashboard', 'orderkeep.js'));
const crafter = { crafter: 'Crafter1', bank: 'Crafter1', cwhWithdraw: true, runner: 'Dagger1' };
check(OK.cwhActor(crafter, 'Dagger1') === 'Crafter1', 'actor = the bank Crafter1');
check(OK.cwhActor(Object.assign({}, crafter, { cwhWithdraw: false }), 'Dagger1') === 'Dagger1', 'withdraw off = the clan leader');
check(OK.isCwhOrder(CMD) && OK.isCwhOrder('#!whsell 1:1') && !OK.isCwhOrder('!whtake 1:1 private Tank1'), 'which orders the actor runs');
let rt = OK.routeCwhTargets(CMD, ['Dagger1'], 'Crafter1', 'Dagger1');
check(rt.names.length === 1 && rt.names[0] === 'Crafter1' && /Crafter1/.test(rt.note), 'the resend aimed at Dagger1 goes to Crafter1');
rt = OK.routeCwhTargets('!whtake 1:1 private Tank1', ['Dagger1'], 'Crafter1', 'Dagger1'); check(rt.names[0] === 'Dagger1' && !rt.note, 'a private take is not rerouted');
rt = OK.routeCwhTargets(CMD, ['Crafter1'], 'Crafter1', 'Dagger1'); check(rt.names[0] === 'Crafter1' && !rt.note, 'already the actor: unchanged');
// the deploy 20:23:41Z writes the marker (120 s); the order 17 s later is held, and sent after the settle time
const dep = Date.parse('2026-12-16T20:23:41Z'), marker = { startedAt: dep, until: dep + 120000 };
const w1 = OK.deployWindow(marker, T0); check(w1.active, 'the order 17 s after the deploy falls into the window');
check(OK.holdUntil(w1) >= dep + 120000 + 30000, 'it is held until the reload settled');
check(!OK.deployWindow(marker, dep + 121000).active && !OK.deployWindow(null, T0).active, 'no window = nothing held');

// ---- 4) wiring ----------------------------------------------------------------------------------------------------------------------------
const wh = SRC.slice(SRC.indexOf('function whCommand(parts)'), SRC.indexOf('// --- CLAN (user 2026-10-07'));
check(!/dispatched \(it reports/.test(SRC), '"dispatched" is no longer a done state');
check(/noEnd: true/.test(SRC) && /oqResumeScan/.test(SRC) && /oqTrack\(whClanFor\(/.test(wh), 'swarm.js: honest started + resume scan + whtake tracked');
check(/forwarded the order to/.test(wh) && /oqRefuse\(/.test(wh), 'whCommand: the clan leader forwards, anyone else says failed + why');
check(!/if \(!forMe\) return;/.test(wh), 'whCommand never returns silently');
const SRV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8');
check(/ORDERKEEP\.deployWindow/.test(SRV) && /ORDERKEEP\.routeCwhTargets/.test(SRV), 'server.js: deploy hold + actor routing');
const DEP = fs.readFileSync(path.join(ROOT, 'docs', 'plan', 'tools', 'deploy_swarm.ps1'), 'utf8');
check(/deploy_window\.json/.test(DEP), 'deploy_swarm.ps1 writes the deploy window marker');
console.log(`test_orderkeep: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
