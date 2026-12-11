// DEATHCOST-2026-12-10 (requirement safety.md S1; owner 2026-12-07: "killing 1 toon takes away 14 days of grinding"): the party card shows the
// party's deaths of the last 24 h with the cause line each dying character wrote to Logs/deaths.log (swarm.js deathLine). Read only: the rows
// come from GET /api/overview?hours=24&detail=deaths (the same rows as the Overview deaths sheet), every 60 s while the tab is visible.
// Exposes window.PartyDeaths = { line(leader), forParty(rows, leader), refresh() }.
(function () {
  const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = { rows: null, busy: false };
  /** pure: this party's deaths, newest first */
  function forParty(rows, leader) { return (rows || []).filter(r => r && (r.party === leader || r.name === leader)).sort((a, b) => b.at - a.at); }
  const hm = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  function inner(leader) {
    const L = forParty(S.rows, leader); if (!L.length) return '';
    const last = L[0], why = last.cause || (last.killer ? 'killed by ' + last.killer : 'cause not logged');
    return `<b>☠ ${L.length} death${L.length > 1 ? 's' : ''} in 24 h</b> · last ${E(hm(last.at))} ${E(last.name)}: <span class="pdwhy">${E(why)}</span>`;
  }
  function line(leader) { return `<div class="pdeaths" data-pdeaths="${E(leader)}" style="color:var(--bad,#e66);font-size:max(12px, var(--fs-floor, 0px));overflow-wrap:anywhere;margin:2px 0">${S.rows ? inner(leader) : ''}</div>`; }
  function apply() { document.querySelectorAll('[data-pdeaths]').forEach(el => { const h = inner(el.dataset.pdeaths); if (el.innerHTML !== h) el.innerHTML = h; }); }
  async function refresh() {
    if (S.busy) return; S.busy = true;
    try { const k = new URLSearchParams(location.search).get('key'); const r = await fetch('/api/overview?hours=24&detail=deaths' + (k ? '&key=' + encodeURIComponent(k) : ''), { cache: 'no-store' }); if (r.ok) { const j = await r.json(); if (j && j.ok) S.rows = j.rows || []; } } catch (e) { }
    S.busy = false; apply();
  }
  new MutationObserver(() => { if (S.rows) apply(); }).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  setTimeout(refresh, 800);
  window.PartyDeaths = { line, forParty, refresh, _state: S };
})();
