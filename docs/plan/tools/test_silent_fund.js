// test_silent_fund.js - requirement trade.md R4 (SILENTFUND-2026-12-03, tester #16 Vykaax 2026-12-02: "It does the silent trade for normal
// hand-offs and trades, but not for the adena passing between party members to leader. That one still uses the regular trade").
// Root cause: xferGive judged the hidden trade (TransferItems) by my bag count; a party member's adena grows during the trade (party loot / drops
// while the leader collects), so moved < count -> 60 s wait -> the "rest" (my income) went through the visible trade window (live 2026-11-22
// Nuker33 -> Nuker30: "moved 1/1 kinds — 1 go through the trade window"). And a failed first approach skipped the hidden trade for the whole
// trade although the window loop got within reach later. Pure functions + source checks (no game, no live files). Exit 1 on a failure.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(process.env.SWARM_JS || path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const grab = (name) => { const i = SRC.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0; for (let k = SRC.indexOf('{', i); k < SRC.length; k++) { if (SRC[k] === '{') d++; else if (SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };
const i = SRC.indexOf('// XFER-PURE-BEGIN'), j = SRC.indexOf('// XFER-PURE-END');
t('XFER-PURE block present', i > 0 && j > i);
const X = new Function(SRC.slice(i, j) + '\nreturn { xferSettle, xferSplit };')();
const S = X.xferSettle;

// ---- pure: xferSettle ----
const ad = { adena: true, id: 57, count: 146000, name: '146000 adena' };
{ const r = S([{ row: ad, moved: 145000 }], false);
  t('adena row whose count went down at all = fully moved (my income during the trade is no "rest")', r.moved.length === 1 && r.left.length === 0); }
{ const r = S([{ row: ad, moved: 0 }], true);
  t('adena row with the server\'s "trade was successful" since the call = fully moved (the bag may not have caught up / income ate the drop)', r.moved.length === 1 && r.left.length === 0); }
{ const r = S([{ row: ad, moved: 0 }], false);
  t('adena row that did not move and no confirmation = the trade window takes it (the old fallback holds)', r.moved.length === 0 && r.left.length === 1 && r.left[0].count === 146000); }
{ const st = { objId: 5, id: 1835, stack: true, count: 2000, name: 'Soulshot' };
  const r = S([{ row: st, moved: 1500 }], true);
  t('a non-adena stack keeps the old rule: only what left my bag is moved, the rest (500) takes the window', r.moved.length === 1 && r.left.length === 1 && r.left[0].count === 500);
  const p = { objId: 3, id: 2384, count: 1, name: 'Zubei Breastplate' };
  const r2 = S([{ row: p, moved: 0 }, { row: st, moved: 2000 }], false);
  t('a piece that did not move takes the window, a stack that moved fully does not', r2.left.length === 1 && r2.left[0].objId === 3 && r2.moved.length === 1 && r2.moved[0].objId === 5); }
t('empty / junk input is safe', S(null, true).moved.length === 0 && S([null, {}], false).left.length === 0);
{ const sp = X.xferSplit([{ adena: true, count: 5000, name: '5000 adena' }], [{ objId: 6, id: 57, count: 900000 }]);
  t('the collect step\'s adena row (no objId, no id) goes the hidden way as item 57', sp.xfer.length === 1 && sp.xfer[0].id === 57 && sp.trade.length === 0); }

// ---- source: xferGive uses it ----
const xg = grab('xferGive');
t('xferGive: the call time + the server\'s #123 "trade was successful" since then', /const callAt = now\(\), okSeen = \(\) => \{[^\n]*Number\(m\.at\) >= callAt && \(num\(m\.id\) === 123 \|\| \/trade was successful\/i/.test(xg));
t('xferGive: the bag wait settles through xferSettle and ends as soon as nothing is left', /st = xferSettle\(mv, okSeen\(\)\); if \(!st\.left\.length\) break;/.test(xg));
t('xferGive: moved / left come from xferSettle (no own count arithmetic any more)', /const moved = st\.moved, left = sp\.trade\.slice\(\)\.concat\(st\.left\);/.test(xg) && !/m\.moved < c\) left\.push/.test(xg));
t('xferGive: still never a second TransferItems call after something moved (no double give)', /if \(!movedAny\(\) && d\.receiverAccountId\)/.test(xg));

// ---- source: giveItems retries the hidden trade once within reach ----
const gi = grab('giveItems');
t('giveItems: tryXfer - only within reach (tradeApproach / the window loop\'s own reach check), only once', /let xferTried = false;/.test(gi) && /if \(xferTried \|\| !xferHost\(\)\) return null;/.test(gi) && /const reach = reachOk \? \{ ok: true \} : await tradeApproach\(/.test(gi) && /if \(!reach\.ok\) return null;[^\n]*\n\s*xferTried = true;/.test(gi));
t('giveItems: tried before the window loop and again in a round that got within reach (before any TradeRequest)', /\{ const xd = await tryXfer\(false\); if \(xd\) return xd; \}/.test(gi) && /reachWhy = ''; \}\s*\{ const xd = await tryXfer\(true\); if \(xd\) return xd; \}[\s\S]{0,600}Send\.TradeRequest\(/.test(gi));
t('giveItems: all moved hidden = done without a window; the rest goes through the window', /xferAll = true; endOk = true;/.test(gi) && /d\.items = xr\.left; chk = d\.items; adenaBefore = itemCount\(57\);/.test(gi));

// ---- every adena pass to the leader goes through giveItems (the same silent path as the hand-offs) ----
const lc = grab('leadCollect'), cs = grab('collectAdenaSteps'), ga = grab('gearTeamAction');
t('the leader\'s collect (!collect / teleport fare / supply run) is a team trade step', /teamStep\(runId, `trade#c\$\{i\+\+\}`[\s\S]{0,200}items: \[\{ adena: true, count: p\.give/.test(lc) && /teamStep\(runId, `trade#c\$\{i\+\+\}`[\s\S]{0,200}items: \[\{ adena: true, count: p\.give/.test(cs));
t('a team trade step is giveItems on the giver (the hidden-trade path)', /if \(action\.startsWith\('trade#'\)\) \{\s*if \(data\.giver === Me\.Name\) return await giveItems\(data\);/.test(ga));
t('the hand-over (hand-offs) uses the same giveItems', /g = await giveItems\(\{ receiver: o\.receiver, receiverObjId: rv\.objId, receiverAccountId: rv\.accountId, items, step: 'handover' \}\)/.test(SRC));
t('marker SILENTFUND-2026-12-03 in swarm.js', (SRC.match(/SILENTFUND-2026-12-03/g) || []).length >= 3);

console.log(`silent fund: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
