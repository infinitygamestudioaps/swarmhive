// BUSYHOLD guard test (owner 2026-12-16: "I clicked crystallize on items in Crafter1's inventory but he did not do what I asked him to").
// Replays the live case: 22:01:52Z Crafter1 got "!crystallize Crafter1 <14 object ids>", answered "not now: busy at the warehouse - send it again
// afterwards" and nobody sent it again; 22:02:34-22:04:03 the "marked" path crystallized 20 other pieces from the same bag.
//   1) BUSYHOLD-PURE (swarm.js) in node: the refusal text names the blocker, the held order waits, runs ONCE when the blocker is gone, fails after 30 min,
//      the crystallize retry skips ids that are already gone and says so
//   2) the journal walk (held -> acknowledged -> done) with the REAL ORDERQ-PURE oqPlan: the queue never re-runs a held order, a !stop drops it
//   3) wiring source checks (swarm.js, orderqueue.js, orders.js, plainwords.js): held is a journal state the dashboard shows truthfully
//   node docs/plan/tools/test_busyhold.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; console.log('FAIL ' + msg); } };
const blk = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('block not found: ' + a); return SRC.slice(i, j); };
const PURE = blk('// ORDERQ-PURE-BEGIN', '// ORDERQ-PURE-END'), STICK = blk('// ORDERSTICK-PURE-BEGIN', '// ORDERSTICK-PURE-END'), BH = blk('// BUSYHOLD-PURE-BEGIN', '// BUSYHOLD-PURE-END');
const P = new Function(STICK + PURE + BH + '\nreturn { OQ, OQ_TAKEN, oqPlan, bhBlocker, bhNote, bhDecide, bhCryTodo, BH_MAXAGE_MS, BH_GAP_MS };')();

// ---- 1) the replay -------------------------------------------------------------------------------------------------------------------------
const T0 = Date.parse('2026-12-16T22:01:52.606Z');
const IDS = [277889237, 277889238, 277889239, 277889240, 277889241, 277889242, 277889243, 277889244, 277889245, 277889246, 277889247, 277889248, 277889249, 277889250];
const CMD = '!crystallize Crafter1 ' + IDS.join(',');
const LIVE = 'not now: busy at the warehouse — send it again afterwards';   // the exact refusal text of cryRun
check(P.bhBlocker(LIVE) === 'the warehouse', 'the live refusal names its blocker: ' + P.bhBlocker(LIVE));
check(P.bhNote('the warehouse') === 'held: waiting for the warehouse, runs right after', 'the note says "held: waiting for <blocker>, runs right after"');
// every refusal text of the owner-order handlers is understood
const TEXTS = [
  ['not now: fighting — send it again afterwards', 'the fight to end'], ['not now: trading — send it again afterwards', 'the trade to end'],
  ['not now: hand-over h1 runs — send it again afterwards', 'hand-over h1 runs'], ['not now: crafting — send it again afterwards', 'the crafting to end'],
  ['busy with a raid / Kamaloka / mission — send it again afterwards', 'a raid / Kamaloka / mission'],
  ['!clanskill (P3) comes first — send it again afterwards', '!clanskill'], ['already at the warehouse', 'the warehouse job that runs now'],
  ['already crystallizing — wait for the report', 'the crystallize that runs now'],
  ['already busy with order h2 — send this one again when that one is done', 'order h2'],
  ['not now: dead — send it again afterwards', 'my respawn'],
];
TEXTS.forEach(([t, b]) => check(P.bhBlocker(t) === b, `refusal "${t}" -> "${b}" (got "${P.bhBlocker(t)}")`));
['crystallized 14 of 14 -> 80 D crystals', 'only the clan leader can take items out of the clan warehouse', 'I am in no clan', '', null].forEach(t => check(P.bhBlocker(t) === '', `"${t}" is not a busy refusal`));

// the journal of the order: delivered 22:01:52, refused at once, held
const e = { state: 'held', cmd: CMD, orderAt: T0, at: T0 + 4, heldAt: T0 + 4, heldFor: 'the warehouse', lastTryAt: T0 + 4 };
check(P.bhDecide(e, { now: T0 + 20000, free: false }).action === 'wait', 'the blocker still runs: the order waits');
check(P.bhDecide(e, { now: T0 + 20000 + 25 * 60000, free: false }).action === 'wait', 'still waiting after 25 min');
const fail = P.bhDecide(e, { now: T0 + 4 + 30 * 60000 + 1000, free: false });
check(fail.action === 'fail' && /held for 30 min/.test(fail.why) && /the warehouse/.test(fail.why), 'older than 30 min: failed with a reason naming the blocker');
check(P.bhDecide(e, { now: T0 + 4 + 31 * 60000, free: true }).action === 'fail', 'older than 30 min: failed even when the blocker is gone now (not run late)');
const go = P.bhDecide(e, { now: T0 + 90000, free: true });
check(go.action === 'run' && /running the held order now/.test(go.why), 'the blocker is gone: the held order runs');
check(P.bhDecide(Object.assign({}, e, { lastTryAt: T0 + 89000 }), { now: T0 + 90000, free: true }).action === 'wait', 'a try 1 s ago: no tight retry loop');
check(P.bhDecide({ state: 'done', heldAt: T0 }, { now: T0 + 90000, free: true }).action === 'none' && P.bhDecide({ state: 'failed', heldAt: T0 }, { now: T0 + 90000, free: true }).action === 'none', 'a finished order is never run by the hold');

// exactly once: simulate the tick (1 s) with the real decision; what acknowledged / done records do
let st = { orders: { o1: Object.assign({}, e) } }, runs = 0, t = T0 + 5000, busyUntil = T0 + 60000;
const tick = () => { Object.keys(st.orders).forEach(id => { const r = st.orders[id]; if (r.state !== 'held') return; const d = P.bhDecide(r, { now: t, free: t >= busyUntil }); if (d.action === 'run') { runs++; Object.assign(r, { state: 'acknowledged', lastTryAt: t }); } else if (d.action === 'fail') r.state = 'failed'; }); };
for (; t < T0 + 600000; t += 1000) tick();
check(runs === 1, 'over 10 minutes the held order runs exactly once (ran ' + runs + 'x)');
check(st.orders.o1.state === 'acknowledged', 'its record says acknowledged (the bot then ends it done / failed)');
// busy AGAIN when it tries (a refusal): back to held, the 30 min counted from the first hold, still never two real runs
st = { orders: { o2: Object.assign({}, e) } }; runs = 0; t = T0 + 5000; busyUntil = T0 + 20000;
let refusedOnce = false;
for (; t < T0 + 300000; t += 1000) {
  Object.keys(st.orders).forEach(id => { const r = st.orders[id]; if (r.state !== 'held') return; const d = P.bhDecide(r, { now: t, free: t >= busyUntil }); if (d.action !== 'run') return;
    if (!refusedOnce) { refusedOnce = true; r.lastTryAt = t; r.heldTries = 2; return; }   // the handler refused again: held again, nothing ran
    runs++; r.state = 'done'; });
}
check(refusedOnce && runs === 1 && st.orders.o2.state === 'done', 'refused again on the first try: held again, then it ran once');
check(st.orders.o2.heldAt === T0 + 4, 'the 30 min count starts at the FIRST hold');

// ---- crystallize: the ids the marked path already crystallized are skipped and said so ---------------------------------------------------
const inBag = new Set(IDS.slice(0, 9));                       // 5 of the 14 were crystallized at 22:02:34-22:04:03 by "[crystallize] marked:"
const sp = P.bhCryTodo(IDS, (id) => inBag.has(id));
check(sp.todo.length === 9 && sp.gone.length === 5 && sp.gone[0] === IDS[9], 'crystallize: 9 still in the bag are done, 5 already gone are skipped');
check(P.bhCryTodo([1, 1, 2], () => true).todo.length === 2, 'crystallize: an id twice in the order is done once');
const all = P.bhCryTodo(IDS, () => false);
check(all.todo.length === 0 && all.gone.length === 14, 'crystallize: all gone = nothing to do (the run says so, ok)');

// ---- 2) the journal and the queue ---------------------------------------------------------------------------------------------------------
check(P.OQ_TAKEN.held === 1, 'a held order is a taken order (the queue never runs it a second time)');
const queue = { v: 1, name: 'Crafter1', orders: [{ id: 'oabcd1234', cmd: CMD, from: 'Crafter1', at: T0, ttlMs: 600000, state: 'queued' }] };
const ictx = (o) => Object.assign({ me: 'Crafter1', leader: 'Crafter1', now: T0 + 1000, ready: true, chat: [], isNew: () => false, isStop: (o2) => /^!stop/.test(o2.cmd) }, o);
let r = P.oqPlan(queue, { orders: {} }, ictx());
check(r.run.length === 1, 'first look: the queue runs the order');
r = P.oqPlan(queue, { orders: { oabcd1234: Object.assign({}, e) } }, ictx({ now: T0 + 5 * 60000 }));
check(r.run.length === 0 && r.mark.length === 0, 'a held order is never run (or marked) again by the queue');
queue.orders.push({ id: 'ostop5678', cmd: '!stop', from: 'Crafter1', at: T0 + 60000, ttlMs: 600000, state: 'queued' });
r = P.oqPlan(queue, { orders: { oabcd1234: Object.assign({}, e) } }, ictx({ now: T0 + 61000 }));
check(r.endRunning.some(x => x.id === 'oabcd1234' && x.state === 'superseded'), 'a !stop drops a held order (superseded)');

// ---- the other owner-order handlers: whsell, craftmake, market, pshop (coordinator 2026-12-16: "NO order is lost") --------------------------------
const D = '\u2014';
check(P.bhBlocker('a clan warehouse sale is already running ' + D + ' send it again afterwards') === 'the clan warehouse sale that runs now', 'whsell: a second sale while one runs is held');
check(P.bhBlocker('another task held control ' + D + ' send it again afterwards') === 'the other task', 'craftmake: another task held control is held');
check(P.bhBlocker('already scanning ' + D + ' send it again afterwards') === 'the market scan that runs now', 'market: already scanning is held');
check(P.bhBlocker('!clanskill (P3) comes first ' + D + ' send it again afterwards') === '!clanskill' && P.bhBlocker('!market comes first') === '!market', 'market / pshop: "<task> (P3) comes first" is held');
check(P.bhBlocker('not in a town') === '' && P.bhBlocker('took it, but could not tell the new pieces in my bag') === '', 'market / whsell real failures are not held');
const ws = SRC.slice(SRC.indexOf('async function whSellLoop(items'), SRC.indexOf('async function whSellLoopInner'));
check(/return \{ ok: false, msg: 'a clan warehouse sale is already running/.test(ws), 'swarm.js whSellLoop: the refusal returns a holdable result');
const mk = SRC.slice(SRC.indexOf('async function marketScan(why)'), SRC.indexOf('/** the scan itself, without taking control'));
check(/already scanning \\u2014 send it again afterwards/.test(mk) && /comes first \\u2014 send it again afterwards/.test(mk), 'swarm.js marketScan: both refusals say "send it again afterwards"');
const ps = SRC.slice(SRC.indexOf('async function pshopOrder(parts)'), SRC.indexOf('/** PSHOP: the newest scan of a town'));
check(/comes first — held, runs right after it[^\n]*return \{ ok: false, msg: /.test(ps), 'swarm.js pshopOrder: control refusal returns a holdable result');
const cm = SRC.slice(SRC.indexOf('async function craftMakeOrder('), SRC.indexOf('async function craftMakeOrder(') + 3000);
check(/another task held control \\u2014 send it again afterwards/.test(cm), 'swarm.js craftMakeOrder: "another task held control" returns a holdable result');
check(/oqWrap\(whSell\(parts\)/.test(SRC) && /oqWrap\(craftMakeOrder\(/.test(SRC) && /oqWrap\(marketScan\('!market'\)/.test(SRC) && /oqWrap\(pshopOrder\(parts\)/.test(SRC), 'all four handlers are journal-tracked (oqWrap) so a hold reaches the journal');

// ---- 3) wiring ---------------------------------------------------------------------------------------------------------------------------
const cry = SRC.slice(SRC.indexOf('async function cryRun(p)'), SRC.indexOf('// CRYMARK-2026-11-01'));
check(/hold: bhBlocker\(/.test(cry) && /bhCryTodo\(p\.ids/.test(cry) && /for \(const objId of bhSplit\.todo\)/.test(cry), 'cryRun: the busy refusal carries the hold, ids that are gone are skipped');
check(/already gone \(crystallized or moved earlier\) - not done twice/.test(cry), 'cryRun: says which ids were already gone');
check(/oqWrap\(pr, 'crystallize'/.test(cry), 'cryCommand: the journal tracks the real end of !crystallize');
check(/function oqHold\(/.test(SRC) && /function oqHoldTick\(/.test(SRC) && /oqHoldTick\(t\)/.test(SRC), 'swarm.js: oqHold + oqHoldTick are wired into the order loop');
check(/const hb = r\.ok === false \? \(r\.hold \|\| bhBlocker\(r\.msg\)\)/.test(SRC), 'swarm.js: a tracked handler that refuses with "busy ... send it again" is held, not failed');
check(/oqSet\(id, 'acknowledged', \{ ranHeldAt: t[^]*?if \(!oqSave\(\)\)/.test(SRC), 'swarm.js: the held order is acknowledged on disk BEFORE it runs');
check(/oqSet\(id, 'failed', \{ why: d\.why \}\)/.test(SRC), 'swarm.js: a held order older than 30 min is failed with its reason');
const OQJ = fs.readFileSync(path.join(ROOT, 'Dashboard', 'orderqueue.js'), 'utf8'), ORD = fs.readFileSync(path.join(ROOT, 'Dashboard', 'orders.js'), 'utf8'), PW = fs.readFileSync(path.join(ROOT, 'Dashboard', 'plainwords.js'), 'utf8');
check(/TAKEN = new Set\(\['acknowledged', 'running', 'held'/.test(OQJ) && /rs\.some\(r => r\.state === 'held'\) \? 'held'/.test(OQJ), 'orderqueue.js: held is a taken, open state and shows as held');
check(/held: 'held - waits for the busy one'/.test(ORD) && /r\.state === 'held'/.test(ORD) && /s-held/.test(ORD), 'orders.js: the Orders list labels held and lets you cancel it');
check(/held: waiting for/.test(PW) && /held: 'waiting'/.test(PW), 'plainwords.js: held in plain words');
// ---- BUSYHOLD-2: !handover (giver busy) and the !clanwh look (2026-12-17) ----------------------------------------------------------------------
const HH = new Function(BH + '\n' + SRC.slice(SRC.indexOf('function hovHoldResult('), SRC.indexOf('function hovHoldResult(') + 700).replace(/^([^]*?\n\})[^]*$/, '$1') + '\nreturn { hovHoldResult, bhBlocker };')();
const busyH = HH.hovHoldResult({ state: 'failed', msg: 'already busy with order h2 ' + D + ' send this one again when that one is done' });
check(busyH.ok === false && busyH.hold === 'order h2', 'replay !handover: the giver busy with another hand-over = held (blocker order h2), got ' + JSON.stringify(busyH));
check(HH.hovHoldResult({ state: 'failed', msg: 'in a raid ' + D + ' send it again afterwards' }).ok === false && HH.hovHoldResult({ state: 'failed', msg: 'in a raid ' + D + ' send it again afterwards' }).hold === 'in a raid', 'replay !handover: busy in a raid = held');
check(HH.hovHoldResult({ state: 'failed', msg: 'Dagger1 (P3) kept control' }).ok === false, 'replay !handover: control kept by another task = held');
check(HH.hovHoldResult({ state: 'failed', msg: 'receiver Dagger1 is not in sight' }).ok === true && HH.hovHoldResult({ state: 'done', msg: 'gave 3' }).ok === true, '!handover: a real failure / a done hand-over is never held');
check(HH.bhBlocker('already at the warehouse') === 'the warehouse job that runs now' && HH.bhBlocker('busy with a raid / Kamaloka / mission ' + D + ' send it again afterwards') === 'a raid / Kamaloka / mission' && HH.bhBlocker('!clanwh (P3) comes first ' + D + ' send it again afterwards') === '!clanwh', 'replay !clanwh: every refusal string of the look names its blocker');
check(/case '!handover': \{[^]*?hovCommand\(parts\)[^]*?oqWrap\(hp\.then\(r => \{ const h = hovHoldResult\(r\)/.test(SRC) && /return hovGive\(o\)\.catch/.test(SRC), 'swarm.js: !handover is journal-tracked through oqWrap(hovHoldResult), hovCommand returns the promise');
check(/delete HOV\.seen\[/.test(SRC), 'swarm.js: a held hand-over clears HOV.seen so the retry is not eaten as a double hearing');
check(/cmd === '!clanwh'\) \{ if \(Me\.Name === cwhActorName\(\)\) oqWrap\(clanWarehouseLook\(\)/.test(SRC), 'swarm.js: the !clanwh look is journal-tracked, its refusal string is held');
console.log(`test_busyhold: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
