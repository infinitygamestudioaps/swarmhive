// PHONEBAR-2026-12-10 (pages.md DESIGN2026 D2 PHONEFIRST, critique F2: "820 px tab grid before content" on a phone).
// On a phone (<= 760 px) the 46-button tab grid is hidden; a bottom bar in the game skin carries the five things used most:
// Overview · Parties · Find (character finder) · Commands (command center) · More (a sheet with every page, the same buttons as the tab grid).
// The More sheet closes on Esc, Back, a tap outside and any page change. Desktop keeps the tab grid; the bar is not shown there.
// Uses index.html globals only through the DOM (#tabs buttons, location.hash) and window.CharFind / window.CmdCenter when present.
(function () {
  'use strict';
  const ICON = '/icons/L2UI_CT1/crop/';
  const ITEMS = [
    { key: 'overview', label: 'Overview', icon: '/icons/L2UI_CT1/ICON_DF_premium.png', hash: '#/overview' },
    { key: 'parties', label: 'Parties', icon: ICON + 'Icon_DF_MenuWnd_Clan.png', hash: '#/parties' },
    { key: 'find', label: 'Find', icon: ICON + 'Icon_DF_MenuWnd_Character.png' },
    { key: 'cmd', label: 'Commands', icon: ICON + 'Icon_DF_MenuWnd_Action.png' },
    { key: 'more', label: 'More', icon: ICON + 'Icon_DF_MenuWnd_SystemMenu.png' },
  ];
  const S = { more: false, popping: false };
  const tabOf = () => (location.hash.replace(/^#\/?/, '').split('/')[0] || 'overview').toLowerCase();

  function overviewIcon() {   // the tab grid's own Overview icon (keeps one icon per page)
    const b = document.querySelector('#tabs [data-tab="overview"] img'); return b ? b.getAttribute('src') : ITEMS[0].icon;
  }
  function build() {
    if (document.getElementById('phoneBar')) return;
    const nav = document.createElement('nav'); nav.id = 'phoneBar'; nav.setAttribute('aria-label', 'Main');
    nav.innerHTML = ITEMS.map(it => `<button type="button" data-pb="${it.key}"${it.key === 'more' ? ' aria-haspopup="dialog" aria-expanded="false"' : ''}><img class="gi" src="${it.key === 'overview' ? overviewIcon() : it.icon}" alt=""><span>${it.label}</span></button>`).join('');
    nav.addEventListener('click', onBar);
    document.body.appendChild(nav);
    const sh = document.createElement('div'); sh.id = 'phoneMore'; sh.hidden = true; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', 'All pages');
    sh.innerHTML = `<div class="pm-box"><div class="pm-head"><b>All pages</b><button type="button" data-pmclose aria-label="Close">Close</button></div><div class="pm-grid" id="pmGrid"></div></div>`;
    sh.addEventListener('click', (e) => {
      if (e.target === sh || e.target.closest('[data-pmclose]')) { closeMore(); return; }
      const b = e.target.closest('[data-tab]'); if (!b) return;
      const h = '#/' + b.dataset.tab; closeMore(true); if (location.hash !== h) location.hash = h;
    });
    document.body.appendChild(sh);
    mark();
  }
  function onBar(e) {
    const b = e.target.closest('[data-pb]'); if (!b) return;
    const k = b.dataset.pb, it = ITEMS.find(x => x.key === k);
    if (k !== 'more' && S.more) closeMore(true);
    if (it && it.hash) { if (location.hash !== it.hash) location.hash = it.hash; return; }
    if (k === 'find') { if (window.CharFind && CharFind.open) CharFind.open(); return; }
    if (k === 'cmd') { if (window.CmdCenter && CmdCenter.open) CmdCenter.open(); return; }
    if (k === 'more') { S.more ? closeMore() : openMore(); }
  }
  function openMore() {
    const sh = document.getElementById('phoneMore'), g = document.getElementById('pmGrid'), tabs = document.getElementById('tabs'); if (!sh || !g) return;
    const btn = (b) => { const c = b.cloneNode(true); c.removeAttribute('id'); c.classList.toggle('on', b.dataset.tab === tabOf()); return c.outerHTML; };
    const all = tabs ? [...tabs.querySelectorAll('button[data-tab]')] : [];
    // NAVGROUPS-2026-12-10 (pages.md D4): the same 6 groups as the tab grid, each under its heading
    if (window.NavGroups && NavGroups.arrange) {
      const by = {}; all.forEach(b => { by[b.dataset.tab] = b; });
      g.innerHTML = NavGroups.arrange(all.map(b => b.dataset.tab)).map(G => `<div class="pm-gh">${G.label}</div>` + G.tabs.map(t => btn(by[t])).join('')).join('');
    } else g.innerHTML = all.map(btn).join('');
    sh.hidden = false; S.more = true; document.documentElement.classList.add('pm-lock');
    const mb = document.querySelector('#phoneBar [data-pb="more"]'); if (mb) mb.setAttribute('aria-expanded', 'true');
    try { if (!(history.state && history.state.pmSheet)) history.pushState({ pmSheet: 1 }, '', location.href); } catch (e) { }
    try { (g.querySelector('button.on') || g.querySelector('button')).focus(); } catch (e) { }
  }
  /** closeMore(navigating): navigating = a page was picked, the history marker is replaced by the new page instead of popped */
  function closeMore(navigating) {
    const sh = document.getElementById('phoneMore'); if (!sh || !S.more) return;
    sh.hidden = true; S.more = false; document.documentElement.classList.remove('pm-lock');
    const mb = document.querySelector('#phoneBar [data-pb="more"]'); if (mb) { mb.setAttribute('aria-expanded', 'false'); if (!navigating) try { mb.focus(); } catch (e) { } }
    try { if (history.state && history.state.pmSheet) { if (navigating) history.replaceState(null, '', location.href); else { S.popping = true; history.back(); } } } catch (e) { }
  }
  function mark() {
    const t = tabOf(), cur = t === 'party' ? 'parties' : t === 'char' ? 'find' : t;   // a character page is what Find opens
    document.querySelectorAll('#phoneBar [data-pb]').forEach(b => { const on = b.dataset.pb === cur || (b.dataset.pb === 'more' && !ITEMS.some(i => i.key === cur) && !!cur); b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  window.addEventListener('hashchange', () => { if (S.more) closeMore(true); mark(); });
  window.addEventListener('popstate', () => { if (S.popping) { S.popping = false; return; } if (S.more) closeMore(true); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.more && !e.defaultPrevented) { e.preventDefault(); closeMore(); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
  window.PhoneBar = { open: openMore, close: closeMore, _state: S, ITEMS };
})();
