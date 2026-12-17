// DEATHSTOP BANNER (owner 2026-11-22: "announce it with a banner that can be resolved manually"): one red line per party that waits in town because it
// died 3 times within an hour at the spot you chose. Shown on every page under the header until "Resolve". Data: STATE.deathStops (/api/state) ->
// Dashboard/deathstop_api.js. Uses index.html globals: esc, api, uiError, uiConfirm. WIPESTOP 2026-12-16: the cause (3 deaths / a wipe) + Unban of the 24 h spot ban.
(function () {
  'use strict';
  const D = { busy: {}, sig: '' };
  const hm = (ms) => { const d = new Date(ms); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  function html(rows) {
    return rows.map(r => {
      const link = `<a href="#/party/${encodeURIComponent(r.leader)}">${esc(r.leader)}</a>`, when = r.deaths.length ? ` (${esc(r.deaths.map(hm).join(', '))})` : '';
      const ban = r.banUntil ? ` The spot is banned for this party until ${esc(hm(r.banUntil))}: it hunts its automatic spot. Unban = it may go back there.` : '';
      const now = r.waiting ? `The party waits in town until ${esc(hm(r.until))}. Resolve = it hunts again (its automatic spot while banned). Another spot or an order also ends the wait.${ban}`
        : `It is hunting again${r.ended && r.ended.why ? ` (${esc(r.ended.why)}${r.ended.at ? ', ' + esc(hm(r.ended.at)) : ''})` : ''}.${ban}${r.resolved ? '' : ' Resolve = hide this.'}`;
      return `<div class="ds-row"><div class="ds-txt"><div class="bk-t">⚠ ${link}'s party stopped: ${esc(r.cause || '3 deaths in an hour')} at <span class="bk-n">${esc(r.spot)}</span>${when}</div><div class="bk-w">${now}</div></div>
        ${r.resolved ? '' : `<button type="button" data-dsresolve="${esc(r.leader)}"${D.busy[r.leader] ? ' disabled' : ''}>${r.waiting ? 'Resolve: hunt again' : 'Resolve'}</button>`}${r.banUntil ? `<button type="button" data-dsunban="${esc(r.leader)}" data-dsspot="${esc(r.spot)}"${D.busy[r.leader] ? ' disabled' : ''}>Unban spot</button>` : ''}</div>`;
    }).join('');
  }
  function paint(rows) {
    const el = document.getElementById('deathStopBar'); if (!el) return;
    rows = Array.isArray(rows) ? rows : [];
    const h = rows.length ? html(rows) : '';
    if (h === D.sig && el.hidden === !h) return;
    D.sig = h; el.innerHTML = h; el.hidden = !h;
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-dsresolve]'); if (!b) return;
    e.preventDefault();
    const party = b.dataset.dsresolve; if (D.busy[party]) return;
    D.busy[party] = true; b.disabled = true;
    try { const r = await api('/api/deathstop', { method: 'POST', body: JSON.stringify({ party }) }); if (r && r.error) uiError(r.error, 'Not resolved'); else if (r && r.rows) paint(r.rows); }
    catch (er) { try { uiError(String(er.message || er), 'Not resolved'); } catch (e2) { } }
    finally { delete D.busy[party]; }
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-dsunban]'); if (!b) return;
    e.preventDefault();
    const party = b.dataset.dsunban, spot = b.dataset.dsspot || 'the spot'; if (D.busy[party]) return;
    let ok = false; try { ok = typeof uiConfirm === 'function' && await uiConfirm({ title: `Unban ${spot}?`, body: `For ${party}'s party. The party may hunt there again at once if it is still the chosen spot (it was banned after a death stop / wipe).`, confirmText: 'Unban' }); } catch (er) { ok = false; }
    if (!ok) return;
    D.busy[party] = true; b.disabled = true;
    try { const r = await api('/api/deathstop', { method: 'POST', body: JSON.stringify({ party, unban: true }) }); if (r && r.error) uiError(r.error, 'Not unbanned'); else if (r && r.rows) paint(r.rows); }
    catch (er) { try { uiError(String(er.message || er), 'Not unbanned'); } catch (e2) { } }
    finally { delete D.busy[party]; }
  });
  window.DeathStop = { paint, html };
})();
