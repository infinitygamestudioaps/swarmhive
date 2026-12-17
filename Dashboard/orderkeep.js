// ORDERKEEP (owner 2026-12-16: "Make sure it never gets lost again, this is something we don't want. You need to keep state of your things.";
// docs/requirements/orders.md R5, docs/plan/tools/test_orderkeep.js). Pure helpers of the dashboard side; the bot side is the ORDERKEEP block of
// Scripts_dev/swarm.js. No file / network access in here.
'use strict';

/** = swarm.js cwhActorPick: the character that takes items out of the clan warehouse (the bank / crafter with cwhWithdraw on, else the clan leader) */
function cwhActor(crafterJson, clanLeader) {
  const c = crafterJson || {}, b = c.bank || c.crafter || '';
  return b && c.cwhWithdraw !== false ? String(b) : String(clanLeader || '');
}
/** commands the clan WAREHOUSE actor (not the clan leader) really runs: !whtake ... clan, !whsell */
function isCwhOrder(text) {
  const t = String(text || '').trim().replace(/^#(?=!)/, '');
  return /^!whtake\s+\S+\s+clan\b/i.test(t) || /^!whsell\b/i.test(t);
}
/** a send of a clan warehouse order to the clan leader goes to the actor instead: -> { names, note } (names changed only when the leader was a target) */
function routeCwhTargets(text, names, actor, clanLeader) {
  const list = (names || []).slice();
  if (!isCwhOrder(text) || !actor || !clanLeader || String(actor).toLowerCase() === String(clanLeader).toLowerCase()) return { names: list, note: '' };
  const i = list.findIndex(n => String(n).toLowerCase() === String(clanLeader).toLowerCase());
  if (i < 0) return { names: list, note: '' };
  list[i] = actor;
  return { names: [...new Set(list)], note: `the clan warehouse is worked by ${actor}, not the clan leader ${clanLeader} - the order goes to ${actor}` };
}
/** Logs/deploy_window.json { startedAt, until } written by deploy_swarm.ps1 before it copies swarm.js -> { active, until } */
function deployWindow(marker, now) {
  const m = marker || {}, until = Number(m.until) || 0;
  return { active: until > Number(now), until };
}
/** how long after the window an order is held: the reload of every window settles (staggered, party by party) */
const SETTLE_MS = 45000;
function holdUntil(win) { return Number(win && win.until || 0) + SETTLE_MS; }
module.exports = { cwhActor, isCwhOrder, routeCwhTargets, deployWindow, holdUntil, SETTLE_MS };
