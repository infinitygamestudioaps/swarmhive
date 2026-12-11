// PARTY HEALTH (pages.md DESIGN2026 D1 TRUSTSTATUS, owner 2026-12-10: "status you can trust"; critique F1: the card said "● Running" and
// Overview "Hunting · 14k kills/h" while nobody had reported for 13 days). ONE state per party, used by the party card's state line
// (runswitch.js), the header count and Overview:
//   stopped   ○ Stopped                         the party switch is off
//   handsoff  ✋ Hands off                       every member is hands off (Hive leaves them to you)
//   nodata    ◌ Switched on · no data since …   switched on, but NOBODY in the party reports (grey, never green)
//   dead      ☠ N dead                          switched on, a reporting member is dead
//   partial   ● Running · N of M report         switched on, some members do not report (amber)
//   hold      ■ HOLD                            switched on, standing still and fighting
//   working   ● Running                         switched on, everyone reports
// Browser: window.PartyHealth; node: module.exports (test docs/plan/tools/test_partyhealth.js).
(function (root) {
  'use strict';
  const LIMIT_SEC = 30;                       // the same "reporting" limit as the header (index.html refresh: ageSec <= 30)
  // PARTYHEALTH-PURE-BEGIN
  /** in: { on, hold, handsOff: [names], members: [{ name, ageSec, dead }], nowMs, limitSec } -> { key, cls, label, reporting, total, lastAt } */
  function partyHealth(i) {
    const o = i || {}, mem = Array.isArray(o.members) ? o.members.filter(m => m && m.name) : [], lim = Number(o.limitSec) > 0 ? Number(o.limitSec) : LIMIT_SEC;
    const age = (m) => (m.ageSec == null || !isFinite(+m.ageSec)) ? Infinity : +m.ageSec;
    const live = mem.filter(m => age(m) <= lim), total = mem.length, reporting = live.length;
    const ho = new Set(Array.isArray(o.handsOff) ? o.handsOff : []);
    const nowMs = Number(o.nowMs) || Date.now();
    const youngest = mem.reduce((a, m) => Math.min(a, age(m)), Infinity);
    const lastAt = isFinite(youngest) ? nowMs - youngest * 1000 : null;   // when the party last reported (null = never)
    const R = (key, cls, label) => ({ key, cls, label, reporting, total, lastAt });
    if (!o.on) return R('stopped', 'off', '○ Stopped');
    if (total && mem.every(m => ho.has(m.name))) return R('handsoff', 'ho', '✋ Hands off');
    if (!reporting) return R('nodata', 'nodata', '◌ Switched on · no data');
    const dead = live.filter(m => m.dead).length;
    if (dead) return R('dead', 'dead', `☠ ${dead} dead`);
    if (reporting < total) return R('partial', 'partial', `● Running · ${reporting} of ${total} report`);
    if (o.hold) return R('hold', 'hold', '■ HOLD');
    return R('working', 'on', '● Running');
  }
  /** "15:52" today, "3 Dec 15:52" another day, "never" without a time */
  function lastKnown(ms, nowMs) {
    if (ms == null || !isFinite(ms)) return 'never';
    const d = new Date(ms), n = new Date(Number(nowMs) || Date.now()), p2 = (x) => String(x).padStart(2, '0');
    const hm = p2(d.getHours()) + ':' + p2(d.getMinutes());
    return d.toDateString() === n.toDateString() ? hm : d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + hm;
  }
  /** the header count: "N switched on · M reporting" (was "27/27 parties running" while 0 characters reported) */
  function headerCount(parties, chars, limitSec) {
    const lim = Number(limitSec) > 0 ? Number(limitSec) : LIMIT_SEC, P = Array.isArray(parties) ? parties : [], C = Array.isArray(chars) ? chars : [];
    const byName = {}; C.forEach(c => { if (c && c.name) byName[c.name] = c; });
    const on = P.filter(p => p && p.on);
    const rep = on.filter(p => (p.members && p.members.length ? p.members : [p.leader]).some(n => byName[n] && byName[n].ageSec != null && +byName[n].ageSec <= lim));
    return { on: on.length, n: P.length, reporting: rep.length, text: `${on.length}/${P.length} switched on · ${rep.length} reporting` };
  }
  /** WHYIDLE-2026-12-10 (pages.md DESIGN2026 D3 CALMCARD, critique F9 / tester #26 "party just stands"): one plain "Why idle?" line for a party that is
   *  switched on and reporting but not working. in: { health (partyHealth result), leader: { name, task, dead, ageSec, notes[] }, held: [names],
   *  limitSec } -> null (working, or the state line already says why: stopped / hands off / no data) | { cls: 'warn'|'bad', text } */
  function whyIdle(i) {
    const o = i || {}, H = o.health || {}, L = o.leader || null, lim = Number(o.limitSec) > 0 ? Number(o.limitSec) : LIMIT_SEC;
    if (!H.key || /^(stopped|handsoff|nodata)$/.test(H.key)) return null;
    if (H.key === 'hold') return { cls: 'warn', text: 'HOLD is on: the party stands still and fights where it is until you switch HOLD off.' };
    if (!L || L.ageSec == null || +L.ageSec > lim) return { cls: 'warn', text: `The leader${L && L.name ? ' ' + L.name : ''} does not report: the others wait for him.` };
    if (L.dead) return { cls: 'bad', text: `The leader ${L.name} is dead: the party waits for a resurrection or his respawn.` };
    const task = String(L.task || '').trim();
    if (!/^(|idle|farming \(bot\)|waiting( for (orders|the next order))?)$/i.test(task)) return null;   // the leader is busy: not idle
    const why = (Array.isArray(L.notes) ? L.notes.slice(-5).reverse() : []).map(String)
      .find(n => /could not|cannot|can't|failed|gave up|no spot|no route|closed|refused|not found|skipped|blocked|waits? for/i.test(n) && !/finding a new path|trying a straight line/i.test(n));
    const held = Array.isArray(o.held) && o.held.length ? ` Stopped on their own: ${o.held.join(', ')}.` : '';
    return { cls: 'warn', text: why ? `The leader ${L.name} has nothing to do. Last: ${why.replace(/^\d\d:\d\d(:\d\d)?\s*/, '').slice(0, 160)}${held}`
      : `The leader ${L.name} has nothing to do: press ▶ Start again, or pick a spot or a plan (⚙ Settings / 📋 Plan).${held}` };
  }
  // PARTYHEALTH-PURE-END
  const API = { partyHealth, lastKnown, headerCount, whyIdle, LIMIT_SEC };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.PartyHealth = API;
})(typeof window !== 'undefined' ? window : null);
