// REBUFFNONE-2026-11-25 (owner "Yes" to the Spoiler14 fix): Spoiler14 died 14:16 in the Devil's Isle Musveren room - the board answered nothing in
// combat, .giran was refused "during the battle", and the safe-spot rebuff still walked the team back into the room with its buffs running out
// (then waited 30 min; with the batch fully gone it never tried again). Replay of that decision + the source wiring.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i0 = SRC.indexOf('const KHNONE = {'), i1 = SRC.indexOf('/** the leader (or a solo character): rebuff the team at a safe spot');
const F = new Function(SRC.slice(i0, i1) + '\nreturn { KHNONE, khRebuffAfter, khBuffDue };')();

// Spoiler14 14:06: both tries refused, ~2 min of buffs left -> leave, never back
const o = F.khRebuffAfter({ okAll: false, leftSec: 120, pending: 0 });
t('Spoiler14 replay: refused with 2 min of buffs left = leave (never back into the room), retry in 1 min', o.act === 'leave' && o.retryMs === 60000, o);
t('refused and the buffs are gone (-1) = leave', F.khRebuffAfter({ okAll: false, leftSec: -1 }).act === 'leave');
const b = F.khRebuffAfter({ okAll: false, leftSec: 40 * 60 });
t('refused but 40 min left = back, but again in 5 min (not 30)', b.act === 'back' && b.retryMs === 5 * 60000, b);
t('the board worked = back as before', F.khRebuffAfter({ okAll: true, leftSec: -1 }).act === 'back' && !F.khRebuffAfter({ okAll: true }).retryMs);
t('due: under the threshold as before; buffs fully gone only counts after a failed rebuff', F.khBuffDue(30 * 60, 60, true, 0) && !F.khBuffDue(-1, 60, true, 0) && F.khBuffDue(-1, 60, true, Date.now()) && !F.khBuffDue(-1, 60, false, Date.now()) && !F.khBuffDue(90 * 60, 60, true, Date.now()));

// source wiring
const fn = SRC.slice(SRC.indexOf('async function khSafeRebuffMaybe(solo) {'), SRC.indexOf('/** left behind and under attack: ALONE'));
t('source: a pending (failed) rebuff retries every minute instead of 30 min', fn.includes('now() - khRb.lastAt < (khRb.pending ? KHNONE.retryMs : 30 * 60000)') && fn.includes('buffDue = khBuffDue(left, cfg.minLeftMin, cfg.on, khRb.pending)'));
const iLeave = fn.indexOf("if (after.act === 'leave' && !Me.IsDead) {"), iBack = fn.indexOf("setTask('rebuff done: back to the hunting spot')");
t('source: the leave branch (out of combat -> Giran trip -> hold) comes BEFORE the walk back and returns', iLeave > 0 && iBack > iLeave && /waitOutOfCombat\(90000, 3000\)\) inTown = await khGiranRebuffTrip\(after\.why, solo\)/.test(fn) && fn.slice(iLeave, iBack).includes("return 'hold';") && fn.slice(iLeave, iBack).includes("return 'giran';"));
t('source: success clears the pending rebuff', fn.includes("say('[rebuff] done — back to the hunting spot'); khRb.pending = 0;") && fn.includes("if (inTown) { khRb.pending = 0; return 'giran'; }"));
t("source: the hunting loop holds new pulls on 'hold' but still fights a monster hitting it", SRC.includes("if (rb === 'hold') { autoLvl.khHoldUntil = now() + KHNONE.holdMs; autoLvl.khRbChkAt = 0; }")
  && SRC.includes("if (autoLvl.khHoldUntil > now() && khRb.pending && !Me.IsDead && !(now() - lastAttackerOnMe.at < 6000))"));
console.log(`rebuffnone: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
