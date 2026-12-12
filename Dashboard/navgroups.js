// NAVGROUPS-2026-12-10 (pages.md DESIGN2026 D4 NAVWORDS, critique F3: "46 flat tabs"): the page tabs in 6 groups, each with a small label.
// The buttons stay DIRECT children of #tabs (several modules walk #tabs.children to light the current tab); this only REORDERS them and puts
// a <span class="tgl"> label in front of each group. Tabs added later by a module (Enchanting, Circuit ...) are placed when they appear;
// a tab not listed here goes into the last group. The phone "All pages" sheet (phonebar.js) shows the same groups with headings.
(function () {
  'use strict';
  // NAVGROUPS-PURE-BEGIN
  const GROUPS = [
    { key: 'watch', label: 'Watch', tabs: ['overview', 'parties', 'logs', 'map', 'auto', 'dispatch', 'tp'] },
    { key: 'hunt', label: 'Hunting', tabs: ['spots', 'zones', 'rooms', 'aoe', 'rotation', 'circuit', 'powerlevel', 'spoil', 'raids', 'zaken', 'rift', 'kamaloka', 'quests', 'sevensigns', 'l2day'] },
    { key: 'combat', label: 'Combat', tabs: ['combat', 'classes', 'buffs', 'skillenchant', 'boost'] },
    { key: 'gear', label: 'Gear & items', tabs: ['gear', 'upgrade', 'enchanting', 'items', 'augments', 'loot', 'crafting', 'crystals', 'storage'] },
    { key: 'money', label: 'Money & trade', tabs: ['trade', 'adena', 'market', 'runner', 'crafter'] },
    { key: 'setup', label: 'Clan & setup', tabs: ['clan', 'forts', 'castles', 'teams', 'accounts', 'plan', 'pc'] },
  ];
  /** tab ids (in page order) -> [{ key, label, tabs: [ids in group order] }], every id exactly once; unknown ids go to the last group */
  function arrange(ids) {
    const seen = new Set(), have = new Set(ids), out = GROUPS.map(g => ({ key: g.key, label: g.label, tabs: g.tabs.filter(t => have.has(t) && !seen.has(t) && seen.add(t)) }));
    ids.forEach(t => { if (!seen.has(t)) { seen.add(t); out[out.length - 1].tabs.push(t); } });
    return out.filter(g => g.tabs.length);
  }
  // NAVGROUPS-PURE-END
  if (typeof module !== 'undefined' && module.exports) { module.exports = { GROUPS, arrange }; return; }

  let busy = false, obs = null;
  function regroup() {
    const nav = document.getElementById('tabs'); if (!nav || busy) return;
    const btns = [...nav.querySelectorAll(':scope > button[data-tab]')], by = {}; btns.forEach(b => { by[b.dataset.tab] = b; });
    const plan = arrange(btns.map(b => b.dataset.tab));
    const want = plan.map(g => 'g:' + g.key + ',' + g.tabs.join(',')).join('|');
    if (nav.dataset.ngSig === want) return;   // already in this order
    busy = true; if (obs) obs.disconnect();
    try {
      nav.querySelectorAll(':scope > .tgl').forEach(s => s.remove());
      plan.forEach(g => {
        const s = document.createElement('span'); s.className = 'tgl'; s.dataset.group = g.key; s.textContent = g.label; nav.appendChild(s);
        g.tabs.forEach(t => nav.appendChild(by[t]));
      });
      nav.dataset.ngSig = want;
    } finally { busy = false; if (obs) obs.observe(nav, { childList: true }); }
  }
  function start() {
    const nav = document.getElementById('tabs'); if (!nav) return;
    regroup();
    obs = new MutationObserver(() => { if (!busy) setTimeout(regroup, 0); });
    obs.observe(nav, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.NavGroups = { GROUPS, arrange, regroup };
})();
