// PAGEHELP-2026-12-10 (pages.md DESIGN2026 D4 NAVWORDS, critique F20: help was hover-only tooltips, nothing on a phone): a "? About this page"
// button in the header, next to Find character. A tap opens a dialog with what the open page is for: the page's Purpose from
// docs/requirements/pages.md (GET /api/pagehelp), else the page tab's own tooltip. The header is never re-rendered, so the button stays put.
(function () {
  'use strict';
  let pages = null, loading = null;
  const load = () => loading || (loading = (typeof api === 'function' ? api('/api/pagehelp') : fetch('/api/pagehelp').then(r => r.json()))
    .then(r => { pages = (r && r.pages) || {}; return pages; }).catch(() => { loading = null; return {}; }));
  const tabOf = () => (location.hash.replace(/^#\/?/, '').split('/')[0] || 'overview').toLowerCase();
  // PAGEHELP-PURE-BEGIN
  /** what to show for a route: pages.md first, else the tab tooltip; null = nothing known */
  function helpFor(route, P, tabTitle, tabLabel) {
    const p = P && P[route];
    if (p && p.purpose) return { title: p.title || tabLabel || route, text: p.purpose };
    if (tabTitle) return { title: tabLabel || route, text: tabTitle };
    return null;
  }
  // PAGEHELP-PURE-END
  if (typeof document === 'undefined') { if (typeof module !== 'undefined' && module.exports) module.exports = { helpFor }; return; }
  async function show() {
    const r = tabOf(), P = await load();
    const tb = document.querySelector(`#tabs [data-tab="${r}"]`);
    const h = helpFor(r, P, tb && tb.getAttribute('title'), tb && tb.textContent.trim());
    const title = h ? h.title : 'This page';
    const body = h ? h.text : 'There is no description for this page yet.';
    if (typeof uiAlert === 'function') uiAlert({ title: 'About: ' + title, body: [typeof uiP === 'function' ? uiP(body) : body], okText: 'Close' });
  }
  function button() {
    if (document.getElementById('phBtn')) return;
    const host = document.querySelector('header .hrow > div'), cf = document.getElementById('cfBtn'); if (!host) return;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'phBtn'; b.className = 'ph-btn';
    b.setAttribute('aria-label', 'About this page'); b.title = 'What this page is for';
    b.innerHTML = '<span class="ph-q" aria-hidden="true">?</span> About this page';
    b.addEventListener('click', show);
    if (cf && cf.parentNode === host) host.insertBefore(b, cf.nextSibling); else host.insertBefore(b, host.querySelector('#sum'));
  }
  function start() { button(); setTimeout(button, 1500); }   // after charfind.js placed its button
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.PageHelp = { show, helpFor };
})();
