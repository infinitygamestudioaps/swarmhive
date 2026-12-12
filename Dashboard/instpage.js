// INSTPAGE-2026-12-12 (owner: "I want detailed page to follow progress the same for rifts. ... It needs to be easy for users to manage and
// control what is going on, if something breaks or goes wrong the user can help fix it"; answers 2026-12-12: both screens equally, point and
// fix, two separate pages). pages.md #/zaken + #/rift.
//   #/zaken[/<leader>]  the Zaken run: what needs you, the three cavern floors (candles + rooms left + the team), now + controls, team, log, runs
//   #/rift[/<leader>]   the Rift run: the same frame with the tier's rooms, entries, fragments per member
// Data: GET /api/instlive?kind= (Dashboard/instlive_api.js) every second while a run reports, else every 5 s. Fixes: '!inst <fix>' to the
// party leader (commands.js instfix) through confirmOrder (G1: asks first, names the party). Start: '!mission raid <29176|29181>' /
// '!mission rift'; Stop run: '!mission stop'. Nothing is sent without the owner's yes.
// Uses index.html globals: api, esc, confirmOrder, send, uiError, STATE, TAB, stopChar.
(function () {
  'use strict';
  const SEC = 'tab-instpage';
  const ICON = { zaken: '/icons/icon/accessory_earring_of_zaken_i00.png', rift: '/icons/icon/etc_broken_crystal_blue_i00.png' };
  const MODES = [{ id: '29176', label: 'Day 60', note: 'level 55+, 9-27 members' }, { id: '29181', label: 'Day 83', note: 'level 78+, Vorpal rolls' }];
  const S = { open: false, kind: '', leader: '', d: null, err: '', timers: [], pop: null, lastSig: '', at: 0 };
  const $id = (i) => document.getElementById(i);
  const E = (s) => { try { return esc(s); } catch (e) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); } };
  const ago = (iso) => { const t = Date.parse(iso); if (isNaN(t)) return ''; const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`; };
  const clock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const hhmm = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toTimeString().slice(0, 5); };
  const PHASE = { zaken: { start: 'Starting', npctrip: 'Travelling', dialog: 'Entering', search: 'Searching candles', candles: 'Searching candles', gather: 'Gathering', lastcandle: 'Last candle', stage: 'Getting ready', fight: 'Fighting Zaken' },
    rift: { start: 'Starting', travel: 'Travelling', waiting: 'Waiting room', room: 'In a room' } };

  // ---- routing ----------------------------------------------------------------------------------------------------------------------
  function route(kind, arg) {
    if (kind !== 'zaken' && kind !== 'rift') { close(); return false; }
    open(kind, arg ? decodeURIComponent(arg) : '');
    return true;
  }
  function section() {
    let s = $id(SEC); if (s) return s;
    s = document.createElement('section'); s.id = SEC; s.className = 'win ip'; s.hidden = true;
    s.innerHTML = '<div id="ipView"></div>';
    (document.querySelector('main') || document.body).appendChild(s);
    s.addEventListener('click', onClick);
    // keyboard: Enter / Space on an SVG candle or room opens its menu (a <g> gets no synthetic click)
    s.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-ipcandle],[data-iproom]')) { e.preventDefault(); onClick(e); } });
    s.addEventListener('pointerdown', () => { S.down = true; }); window.addEventListener('pointerup', () => { S.down = false; }); window.addEventListener('pointercancel', () => { S.down = false; });
    document.addEventListener('keydown', (e) => {
      if (!S.pop) return;
      if (e.key === 'Escape') { closePop(true); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const bs = [...S.pop.querySelectorAll('button')], i = bs.indexOf(document.activeElement); e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); }
    });
    try { const mq = window.matchMedia('(max-width: 760px)'); S.phone = mq.matches; mq.addEventListener('change', () => { S.phone = mq.matches; S.lastSig = ''; render(); }); } catch (e) { }
    window.addEventListener('scroll', () => { if (S.pop && Math.abs(window.scrollY - (S.popY || 0)) > 40) closePop(); }, { passive: true });   // a small scroll from the tap itself keeps the menu
    return s;
  }
  function open(kind, leader) {
    const s = section();
    try { stopChar(); } catch (e) { }
    try { TAB = kind; } catch (e) { }
    try { const T = $id('tabs'); if (T) [...T.children].forEach(b => b.classList.toggle('on', b.dataset.tab === kind)); } catch (e) { }
    document.querySelectorAll('main > section').forEach(x => { if (x.id !== SEC) x.hidden = true; });
    s.hidden = false;
    if (S.kind !== kind || S.leader !== leader) { S.d = null; S.lastSig = ''; window.scrollTo(0, 0); }
    Object.assign(S, { open: true, kind, leader });
    stopTimers(); S.timers = [setInterval(tick, 1000)];
    render(); load();
  }
  function close() { if (!S.open) return; S.open = false; stopTimers(); closePop(); const s = $id(SEC); if (s) s.hidden = true; }
  function stopTimers() { S.timers.forEach(clearInterval); S.timers = []; }
  let busy = false;
  async function load() {
    if (busy || !S.open) return; busy = true;
    try { S.d = await api('/api/instlive?kind=' + S.kind); S.err = ''; S.at = Date.now(); } catch (e) { S.err = String(e.message || e); }
    busy = false; render();
  }
  function tick() {
    if (!S.open || document.hidden) return;
    const L = live(), fast = L && L.on && L.fresh && dashOk();
    if (fast || Date.now() - S.at > 5000) load(); else render(true);
    clocks();
  }
  /** the dashboard answered within 10 s (else what is on screen is the last known state) */
  function dashOk() { return !S.err && S.at && Date.now() - S.at < 10000; }
  /** a ticking number: since (run time) / until (a need's countdown); filled by clocks(), never part of the rebuild signature */
  const clk = (mode, iso) => `<b class="ip-num" data-ipclock="${mode}" data-t="${E(iso)}"></b>`;
  function clocks() {
    const base = dashOk() ? Date.now() : (S.at || Date.now());   // frozen when the dashboard stopped answering
    document.querySelectorAll('#ipView [data-ipclock]').forEach(b => { const t = Date.parse(b.dataset.t); if (isNaN(t)) return; const v = clock(b.dataset.ipclock === 'until' ? Math.max(0, t - base) : base - t); if (b.textContent !== v) b.textContent = v; });
  }

  // ---- data helpers -----------------------------------------------------------------------------------------------------------------
  function live() {
    const d = S.d; if (!d) return null;
    const ls = d.lives || [];
    return (S.leader && ls.find(l => l.leader === S.leader)) || ls.find(l => l.on && l.fresh) || ls.find(l => l.on) || null;
  }
  function parties() {
    try { const ch = (STATE && STATE.chars) || [], seen = {}; ch.forEach(c => { if (c.party && !seen[c.party]) seen[c.party] = { leader: c.party, n: 0, on: 0, lvl: [] }; if (c.party) { seen[c.party].n++; if (c.ageSec <= 60) seen[c.party].on++; seen[c.party].lvl.push(Number(c.level) || 0); } }); return Object.values(seen).sort((a, b) => b.on - a.on || a.leader.localeCompare(b.leader)); } catch (e) { return []; }
  }
  async function order(leader, cmd, label) {
    let okd = false;
    try { okd = await confirmOrder('party:' + leader, cmd, label); } catch (e) { okd = false; }
    if (!okd) return;
    try { await send('party:' + leader, null, cmd); flash(`Sent to ${leader}: ${label}`); } catch (e) { try { uiError(e.message, 'Not sent'); } catch (x) { } }
    setTimeout(load, 1500);
  }
  let flashT = 0;
  function flash(t) { const m = $id('ipFlash'); if (!m) return; m.textContent = t; m.hidden = false; clearTimeout(flashT); flashT = setTimeout(() => { m.hidden = true; }, 6000); }

  // ---- rendering --------------------------------------------------------------------------------------------------------------------
  function render(soft) {
    const v = $id('ipView'); if (!v) return;
    const L = live();
    const html = !S.d ? (S.err ? `<div class="ip-stalebar"><b>Could not read the run.</b> ${E(S.err)}. Trying again every 5 s.</div>` : skeleton()) : (dashBar() + (L ? runView(L) : idleView()));
    if (html === S.lastSig) { clocks(); return; }
    if (S.down || S.pop) { clocks(); return; }   // never swap the page under a finger or an open menu: the next second tries again
    S.lastSig = html;
    const a = document.activeElement, key = a && v.contains(a) ? ['ipcandle', 'iproom', 'ipmem', 'ipfix', 'ipcmd'].map(k => a.dataset && a.dataset[k] !== undefined ? `[data-${k}="${CSS.escape(a.dataset[k])}"]` : '').find(Boolean) : '';
    const y = window.scrollY; v.innerHTML = html; if (soft) window.scrollTo(0, y);
    clocks();
    if (key) { const n = v.querySelector(key); if (n) n.focus({ preventScroll: true }); }
  }
  function dashBar() { return S.err || !dashOk() ? `<div class="ip-stalebar"><b>No answer from the dashboard for ${E(ago(new Date(S.at).toISOString()))}</b>${S.err ? ' (' + E(S.err) + ')' : ''}. What you see is the last known state; orders may not arrive.</div>` : ''; }
  function skeleton() { return `<div class="ip-head"><div class="ip-title"><img src="${ICON[S.kind]}" alt=""><h1>${S.kind === 'zaken' ? 'Zaken' : 'Dimensional Rift'}</h1></div></div><div class="ip-skel"></div><div class="ip-skel ip-skel-b"></div>`; }

  function head(L) {
    const B = L.board || {}, z = B.zaken, r = B.rift;
    const ph = (PHASE[S.kind] || {})[L.phase] || L.phase || '';
    const title = S.kind === 'zaken' ? `Zaken <span class="ip-sub">${E(B.mode || '')}</span>` : `Dimensional Rift <span class="ip-sub">${E(r ? r.tier : '')}</span>`;
    const started = Date.parse(L.startedAt), ended = Date.parse(L.endedAt);
    const run = isNaN(started) ? '' : L.on ? clk('since', L.startedAt) : `<b class="ip-num">${clock(ended - started)}</b>`;
    const stat = [];
    stat.push(`party <b>${E(L.leader)}</b>${S.phone ? '' : ` · ${(L.team || []).length} in the run`}`);
    if (run) stat.push(`${L.on ? 'running' : 'took'} ${run}`);
    if (z) stat.push(`reds <b class="ip-num ip-red">${z.reds || 0}</b> · blues <b class="ip-num ip-blue">${z.blues || 0}</b>`);
    if (r) stat.push(`entries <b class="ip-num">${r.entries || 0}</b>${r.runs ? ' of ' + r.runs : ''}`);
    const state = !L.on ? `<span class="ip-state ip-done">Ended · ${E(L.result || '')}</span>` : !dashOk() ? `<span class="ip-state ip-stale">Dashboard not answering</span>` : !L.fresh ? `<span class="ip-state ip-stale">No report for ${E(ago(L.updatedAt))}</span>` : L.paused ? `<span class="ip-state ip-paused">Paused by you</span>` : `<span class="ip-state ip-go">${E(ph)}</span>`;
    const ctl = L.on ? `${L.paused ? fixBtn(L.leader, 'resume', 'Resume', 'Resume the run', 'go') : fixBtn(L.leader, 'pause', 'Pause', 'Pause the run at its next step', '')}
      <button class="ip-btn ip-bad" data-ipcmd="!mission stop" data-iplead="${E(L.leader)}" data-iplabel="Stop the ${S.kind === 'zaken' ? 'Zaken' : 'Rift'} run: the team stops and stays where it is">Stop run</button>` : '';
    const top = `<div class="ip-title"><img src="${ICON[S.kind]}" alt=""><h1>${title}</h1>${state}</div>`, more = `<div class="ip-stats">${stat.join('<span class="ip-dot">·</span>')}</div><div class="ip-ctl">${ctl}</div>`;
    const after = `<div id="ipFlash" class="ip-flash" role="status" hidden></div>${partySwitch(L)}`;
    // phone + open needs: the needs' fix buttons come right under the title (what needs you first), Pause / Stop below them
    if (S.phone && (L.needs || []).some(n => !n.pick) && L.on) return `<div class="ip-head">${top}</div>${needsView(L)}<div class="ip-head ip-head2">${more}</div>${after}`;
    return `<div class="ip-head">${top}${more}</div>${after}`;
  }
  function partySwitch(L) {
    const ls = (S.d && S.d.lives) || []; if (ls.length < 2) return '';
    return `<div class="ip-parties">${ls.map(l => `<a href="#/${S.kind}/${encodeURIComponent(l.leader)}" class="ip-pchip${l.leader === L.leader ? ' on' : ''}">${E(l.leader)} · ${l.on ? (l.fresh ? 'running' : 'no report') : 'ended ' + E(hhmm(l.endedAt))}</a>`).join('')}</div>`;
  }
  function fixBtn(leader, fix, text, label, cls) { return `<button class="ip-btn ${cls || ''}" data-ipfix="${E(fix)}" data-iplead="${E(leader)}" data-iplabel="${E(label)}">${E(text)}</button>`; }

  function needsView(L) {
    const open = (L.needs || []).filter(n => !n.pick);
    if (!L.on) return '';
    if (!open.length) return `<div class="ip-calm"><img class="ip-okic" src="/icons/icon/action016.png" alt=""> Nothing needs you. The run goes by itself; ${S.kind === 'rift' ? 'use the room buttons to jump, leave or stay,' : 'tap a candle or a room to correct the search,'} or tap a member to go on without them.</div>`;
    return `<div class="ip-needs"><h2>Needs you <span class="ip-count">${open.length}</span></h2><div class="ip-needlist">${open.map(n => {
      // the automatic line repeats the exact button label when exactly one button means the default ("Go on without them" -> "Go on without Inspector1")
      const fx = n.fixes || [], w3 = (t) => String(t || '').split(' ').slice(0, 3).join(' ').toLowerCase();
      const same = fx.filter(f => f.label === n.def).length ? fx.filter(f => f.label === n.def) : fx.filter(f => w3(f.label) === w3(n.def));
      const defLabel = same.length === 1 ? same[0].label : n.def;
      const def = n.def ? `<div class="ip-def">${n.until ? `Automatically in ${clk('until', n.until)}: ` : 'If nobody answers: '}<b>${E(defLabel)}</b></div>` : '';
      return `<div class="ip-need"><div class="ip-needt">${E(n.text)}</div>${n.why ? `<div class="ip-needw">${E(n.why)}</div>` : ''}
        <div class="ip-needb">${(n.fixes || []).map((f, i) => fixBtn(L.leader, f.fix, f.label, `${n.text}: ${f.label}`, i === 0 ? 'ip-warn' : '')).join('')}</div>${def}</div>`;
    }).join('')}</div></div>`;
  }

  // ---- the Zaken board --------------------------------------------------------------------------------------------------------------
  const ZB = { x0: 52900, y0: 216800, size: 4700, half: 560 };
  function floorOfZ(map, z) { const fl = (map && map.floors) || []; let best = 0, bd = 1e9; fl.forEach((fz, i) => { const d = Math.abs(fz - z); if (d < bd) { bd = d; best = i + 1; } }); return bd < 220 ? best : 0; }
  function zakenBoard(L) {
    const map = S.d && S.d.map, z = (L.board || {}).zaken || {}; if (!map) return '<div class="ip-empty">No cavern map (Scripts/data/zaken_cavern.json).</div>';
    const obs = z.obs || {}, left = new Set(z.left || map.rooms.map(r => r.id)), found = Number(z.room) || 0, next = z.next && z.next.id;
    const teamF = {}; (L.team || []).forEach(m => { const f = floorOfZ(map, m.z); if (f) (teamF[f] = teamF[f] || []).push(m); });
    const here = Number(z.floor) || (teamF[1] ? 1 : 0);
    const k = 1000 / ZB.size, X = (x) => ((x - ZB.x0) * k).toFixed(1), Y = (y) => ((y - ZB.y0) * k).toFixed(1), H = ZB.half * k;
    const floors = [1, 2, 3].map(f => {
      const rooms = map.rooms.filter(r => r.floor === f), anyLeft = rooms.some(r => left.has(r.id));
      let s = `<svg viewBox="0 0 1000 1000" class="ip-floor" role="group" aria-label="Floor ${f}">`;
      rooms.forEach(r => {
        const st = found === r.id ? 'found' : left.has(r.id) ? 'left' : 'out';
        const pct = st === 'left' && left.size > 1 ? Math.round(100 / left.size) + '%' : '';
        s += `<g class="ip-room ip-r-${st}" data-iproom="${r.id}" tabindex="0" role="button" aria-label="Room ${r.id}${st === 'out' ? ', ruled out' : st === 'found' ? ', Zaken is here' : ', possible'}">
          <rect x="${(X(r.x) - H).toFixed(1)}" y="${(Y(r.y) - H).toFixed(1)}" width="${(2 * H).toFixed(1)}" height="${(2 * H).toFixed(1)}" rx="10"/>
          <text x="${X(r.x)}" y="${(+Y(r.y) - (pct || st === 'found' ? 6 : -14)).toFixed(1)}" class="ip-rn">${r.id}</text>${pct ? `<text x="${X(r.x)}" y="${(+Y(r.y) + 40).toFixed(1)}" class="ip-rp">${pct}</text>` : ''}${st === 'found' ? `<text x="${X(r.x)}" y="${(+Y(r.y) + 42).toFixed(1)}" class="ip-rp">Zaken</text>` : ''}</g>`;
      });
      if (L.boss && floorOfZ(map, (map.floors || [])[f - 1]) === f && found && map.rooms.find(r => r.id === found && r.floor === f)) {
        const b = L.boss; s += `<g class="ip-boss"><circle cx="${X(b.x)}" cy="${Y(b.y)}" r="${b.range ? (b.range * k).toFixed(1) : 0}" class="ip-range"/><circle cx="${X(b.x)}" cy="${Y(b.y)}" r="22" class="ip-bossdot"/><text x="${X(b.x)}" y="${(+Y(b.y) + 52).toFixed(1)}" class="ip-rp">${b.hp}%</text></g>`;
      }
      (teamF[f] || []).forEach((m, i) => { s += `<circle cx="${X(m.x)}" cy="${Y(m.y)}" r="${m.name === L.leader ? 15 : 11}" class="ip-mem${m.dead ? ' ip-dead' : ''}${m.name === L.leader ? ' ip-lead' : ''}"><title>${E(m.name)}</title></circle>`; });
      map.candles.filter(c => c.floor === f).forEach(c => {
        const st = obs[c.id] || ((z.skip || []).includes(c.id) ? 'skip' : 'none');
        s += `<g class="ip-candle ip-c-${st}${c.id === next ? ' ip-next' : ''}" data-ipcandle="${c.id}" tabindex="0" role="button" aria-label="Candle ${c.id}: ${st === 'none' ? 'not lit' : st}${c.id === next ? ', next' : ''}">
          <circle cx="${X(c.x)}" cy="${Y(c.y)}" r="72" class="ip-hit"/>${c.id === next ? `<circle cx="${X(c.x)}" cy="${Y(c.y)}" r="${S.phone ? 54 : 40}" class="ip-nextring"/>` : ''}<circle cx="${X(c.x)}" cy="${Y(c.y)}" r="${S.phone ? 40 : 26}"/><text x="${X(c.x)}" y="${(+Y(c.y) + (S.phone ? 14 : 9)).toFixed(1)}">${c.id}</text></g>`;
      });
      s += '</svg>';
      const tag = f === here ? '<span class="ip-tg-here">team here</span>' : !anyLeft && !rooms.some(r => r.id === found) ? '<span class="ip-tg-out">ruled out</span>' : '';
      return `<figure class="ip-fl${f === here ? ' ip-here' : ''}${!anyLeft && found !== 0 ? '' : ''}"><figcaption>Floor ${f}${tag}${teamF[f] ? `<span class="ip-who">${teamF[f].length} of us</span>` : ''}</figcaption>${s}</figure>`;
    });
    const sum = found ? `<b class="ip-gold">Zaken is in room ${found}</b>${z.forced ? ' (you said so)' : ''}` : left.size === 15 ? 'No candle lit yet' : `<b class="ip-gold">${left.size} room${left.size === 1 ? '' : 's'} left</b> · ${[...left].join(', ')}`;
    const nx = z.next ? `<span class="ip-nextl">Next: candle <b>${z.next.id}</b>${z.next.by && z.next.by !== L.leader ? ' by ' + E(z.next.by) : ''} — ${E(z.next.why || '')}</span>` : '';
    return `<div class="ip-board"><div class="ip-bhead"><h2>Where is Zaken?</h2><div class="ip-bsum">${sum}</div>${nx}</div>
      <div class="ip-floors">${floors.join('')}</div>
      <div class="ip-legend"><span><i class="ip-lg ip-lg-red"></i>red · not his room</span><span><i class="ip-lg ip-lg-blue"></i>blue · his room</span><span><i class="ip-lg ip-lg-none"></i>not lit</span><span><i class="ip-lg ip-lg-skip"></i>skipped</span><span><i class="ip-lg ip-lg-mem"></i>our team</span><span><i class="ip-lr ip-lr-left"></i>possible room (chance)</span><span><i class="ip-lr ip-lr-out"></i>ruled out</span><span><i class="ip-lr ip-lr-found"></i>Zaken here</span><span class="ip-hint">Tap a candle to correct its colour · tap a room to say Zaken is there</span></div></div>`;
  }

  // ---- the Rift board ---------------------------------------------------------------------------------------------------------------
  function riftBoard(L) {
    const r = (L.board || {}).rift || {}, R = (S.d && S.d.rift) || {};
    const rooms = ((R.rooms || {})[String(r.tierN)] || []).slice().sort((a, b) => a.n - b.n);
    const visits = r.rooms || [], cur = r.inWaiting ? 0 : Number(r.room) || 0;
    const tile = (rm) => {
      const v = visits.filter(x => x.n === rm.n), lastV = v[v.length - 1], want = (r.wanted || []).map(Number).includes(rm.n);
      const st = rm.n === cur && L.on ? 'cur' : v.length ? 'seen' : 'new';
      const dec = st === 'cur' && lastV && lastV.dec === 'fight' && !lastV.result ? '' : lastV ? (lastV.dec === 'fight' ? `fought${lastV.result ? ' · ' + lastV.result : ''}${lastV.min ? ' · ' + lastV.min + ' min' : ''}` : lastV.dec === 'jump' ? 'jumped away' : 'left (out and in)') : want ? 'a room you want' : '';
      return `<div class="ip-rt ip-rt-${st}${rm.boss ? ' ip-rt-boss' : ''}${want ? ' ip-rt-want' : ''}"><div class="ip-rtn">${rm.n}</div><div class="ip-rtl">${rm.boss ? 'Anakazel' : 'Room'}</div>${dec ? `<div class="ip-rtd">${E(dec)}</div>` : ''}${st === 'cur' ? '<div class="ip-rtd ip-gold">the team is here</div>' : ''}</div>`;
    };
    const waiting = `<div class="ip-rt ip-rt-wait${r.inWaiting ? ' ip-rt-cur' : ''}"><div class="ip-rtn">W</div><div class="ip-rtl">Waiting room</div>${r.inWaiting ? '<div class="ip-rtd ip-gold">the team is here</div>' : ''}</div>`;
    const roomCtl = L.on && cur ? `<div class="ip-rctl">${fixBtn(L.leader, 'jump', 'Jump to another room', `Rift room ${cur}: jump to another room${r.jumpUsed ? ' (the jump of this entry is already used: the Rift may refuse)' : ''}`, '')}${fixBtn(L.leader, 'exit', 'Leave and re-enter (costs fragments)', `Rift room ${cur}: leave and enter again (costs fragments)`, '')}${fixBtn(L.leader, 'stay', 'Fight here', `Rift room ${cur}: fight here`, '')}</div>` : '';
    const cost = Number(r.cost) || 0, need = cost * Math.max(1, (Number(r.runs) || 1) - (Number(r.entries) || 0));
    const frags = (r.frags || []).map(m => { const p = need ? Math.min(100, Math.round(100 * m.frags / need)) : 100, low = m.frags < cost; return `<div class="ip-frag${low ? ' ip-low' : ''}"><span>${E(m.name)}</span><div class="ip-fbar"><i style="width:${p}%"></i></div><b class="ip-num">${m.frags}</b></div>`; }).join('');
    return `<div class="ip-board"><div class="ip-bhead"><h2>${E(r.tier || 'Rift')} rooms</h2><div class="ip-bsum">${cur ? `<b class="ip-gold">Room ${cur}${r.boss ? ' · Anakazel' : ''}</b>` : r.inWaiting ? 'In the waiting room' : 'On the way'} · entry ${r.entries || 0}${r.runs ? ' of ' + r.runs : ''}${r.jumpUsed ? ' · jump used' : ''}</div></div>
      <div class="ip-rgrid">${waiting}${rooms.map(tile).join('') || '<div class="ip-empty">No room list for this tier (Scripts/data/rift.json).</div>'}</div>${roomCtl}
      <div class="ip-frags"><h3>Dimensional Fragments <span class="ip-muted">${cost} per entry each${need > cost ? ' · ' + need + ' for the entries left' : ''}</span></h3>${frags || '<div class="ip-muted">No fragment count yet.</div>'}</div></div>`;
  }

  // ---- side: now, team, log ---------------------------------------------------------------------------------------------------------
  function nowView(L) {
    const z = (L.board || {}).zaken;
    const btns = L.on && S.kind === 'zaken' && z && z.next ? `<div class="ip-nowb">${fixBtn(L.leader, 'skip', `Skip candle ${z.next.id}`, `Skip candle ${z.next.id} (another one is picked)`, '')}${z.next.kind !== 'last' ? fixBtn(L.leader, 'tanklight', 'Tank lights it', `The tank lights candle ${z.next.id} (its monsters go for him)`, '') : ''}</div>` : '';
    return `<div class="ip-now"><h3>Now</h3><p>${E(L.step || (L.on ? '…' : L.result || ''))}</p>${btns}</div>`;
  }
  function teamView(L) {
    const rows = (L.team || []).map(m => {
      const st = m.dead ? 'dead' : m.age === null ? 'no report' : m.age > 15 ? `no report ${m.age} s` : m.without ? 'left out by you' : m.fight ? 'fighting' : '';
      const hp = m.hp == null ? 0 : m.hp, mp = m.mp == null ? 0 : m.mp;
      return `<button class="ip-m${m.dead ? ' ip-dead' : ''}${m.without ? ' ip-wo' : ''}${m.age > 15 || m.age === null ? ' ip-old' : ''}" data-ipmem="${E(m.name)}"><span class="ip-mn">${E(m.name)}${m.name === L.leader ? ' <i>lead</i>' : ''}</span>
        <span class="ip-bars" role="img" aria-label="HP ${m.hp == null ? 'unknown' : hp + ' %'}"><i class="ip-hp" style="width:${hp}%"></i></span><span class="ip-bars" role="img" aria-label="MP ${m.mp == null ? 'unknown' : mp + ' %'}"><i class="ip-mp" style="width:${mp}%"></i></span><span class="ip-mst">${E(st)}</span></button>`;
    }).join('');
    return `<div class="ip-team"><h3>Team <span class="ip-muted">${(L.team || []).length}</span></h3>${rows}</div>`;
  }
  function logView(L) {
    const ev = (L.events || []).slice().reverse().slice(0, 30);
    return `<div class="ip-log"><h3>What happened</h3><ol>${ev.map(e => `<li><span class="ip-num ip-muted">${E(e.t)}</span><span>${E(e.msg)}</span></li>`).join('') || '<li class="ip-muted">Nothing yet.</li>'}</ol></div>`;
  }
  function historyView() {
    const h = (S.d && S.d.history) || []; if (!h.length) return `<div class="ip-hist"><h2>Earlier runs</h2><p class="ip-muted">No ${S.kind === 'zaken' ? 'Zaken' : 'Rift'} run finished yet. Each run adds a line here (${S.kind === 'zaken' ? 'Logs/zaken_runs.log' : 'Logs/rift.log'}).</p></div>`;
    if (S.kind === 'zaken') return `<div class="ip-hist"><h2>Earlier runs</h2><div class="ip-tw"><table><thead><tr><th>When</th><th>Party</th><th>Mode</th><th>Result</th><th>Search</th><th>Red / blue</th><th>Room</th><th>Kill</th><th>In range</th></tr></thead><tbody>${h.map(r => `<tr><td class="ip-num">${E(new Date(r.at).toLocaleString().slice(0, 17))}</td><td>${E(r.leader)}</td><td>${E(r.mode)}</td><td class="${r.outcome === 'dead' ? 'ip-gold' : ''}">${E(r.outcome === 'dead' ? 'killed' : r.outcome)}</td><td class="ip-num">${E(r.search)}</td><td class="ip-num"><span class="ip-red">${r.reds}</span> / <span class="ip-blue">${r.blues}</span></td><td class="ip-num">${E(r.room)}</td><td>${E(r.kill)}</td><td>${r.inRange.length}${r.outRange.length ? ` <span class="ip-red">· ${E(r.outRange.join(', '))} out</span>` : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
    return `<div class="ip-hist"><h2>Earlier runs</h2><div class="ip-tw"><table><thead><tr><th>When</th><th>Party</th><th>Tier</th><th>Entries</th><th>Rooms</th><th>Result</th></tr></thead><tbody>${h.map(r => `<tr><td class="ip-num">${E(new Date(r.at).toLocaleString().slice(0, 17))}</td><td>${E(r.leader)}</td><td>${E(r.tier)}</td><td class="ip-num">${r.entries}</td><td class="ip-num">${r.rooms.length}</td><td>${E(r.result || (r.endAt ? '' : 'no end line'))}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  // ---- the two views ----------------------------------------------------------------------------------------------------------------
  function runView(L) {
    const stale = L.on && !L.fresh ? `<div class="ip-stalebar">The leader ${E(L.leader)} has not reported for ${E(ago(L.updatedAt))}. What you see is the last known state; fixes reach him only when he reports again.</div>` : '';
    const needsInHead = S.phone && L.on && (L.needs || []).some(n => !n.pick);   // the phone head already shows them first
    return `${head(L)}${stale}${needsInHead ? '' : needsView(L)}<div class="ip-main"><div class="ip-left">${S.kind === 'zaken' ? zakenBoard(L) : riftBoard(L)}</div>
      <div class="ip-right">${nowView(L)}${teamView(L)}${logView(L)}</div></div>${historyView()}`;
  }
  function idleView() {
    const P = parties(), isZ = S.kind === 'zaken';
    const rows = P.map(p => {
      const lo = p.lvl.length ? Math.min(...p.lvl) : 0;
      const btns = isZ ? MODES.map(m => `<button class="ip-btn" data-ipcmd="!mission raid ${m.id}" data-iplead="${E(p.leader)}" data-iplabel="Zaken ${m.label}: the party travels to the Pathfinder Worker (Devil's Isle), enters and searches the candles">${m.label}</button>`).join('')
        : `<button class="ip-btn" data-ipcmd="!mission rift" data-iplead="${E(p.leader)}" data-iplabel="Dimensional Rift: to the Gate Keeper, the waiting room, the Rift Post (every member needs the tier's fragments)">Enter the Rift</button><button class="ip-btn" data-ipcmd="!riftfrag" data-iplead="${E(p.leader)}" data-iplabel="Farm Dimensional Fragments in a catacomb / necropolis until every member has enough">Farm fragments</button>`;
      return `<div class="ip-prow"><span class="ip-pn"><b>${E(p.leader)}</b> <span class="ip-muted">${p.on}/${p.n} online · lowest lvl ${lo}</span></span><span class="ip-pb">${btns}</span></div>`;
    }).join('');
    return `<div class="ip-head"><div class="ip-title"><img src="${ICON[S.kind]}" alt=""><h1>${isZ ? 'Zaken' : 'Dimensional Rift'}</h1><span class="ip-state ip-done">No run going</span></div></div>
      <div class="ip-idle"><p>${isZ ? 'When a party runs Zaken, this page shows the candle search live: every candle seen, the rooms still possible, where each member stands, and what needs you. You can correct a candle, say where Zaken is, or let the run go on without someone.' : 'When a party runs the Dimensional Rift, this page shows the rooms live: which room the team is in, what it decided, every entry, and each member\'s fragments. You can jump, leave or stay in a room, and let the run go on without someone.'}</p>
      <h2>Start a run</h2><div class="ip-plist">${rows || '<p class="ip-muted">No party reports yet.</p>'}</div><p class="ip-muted">Each button asks first and names the party.</p></div>${historyView()}`;
  }

  // ---- the tap menus ----------------------------------------------------------------------------------------------------------------
  function closePop(back) { if (S.pop) { S.pop.remove(); S.pop = null; if (back && S.popFrom) { const n = document.querySelector(S.popFrom); if (n) n.focus({ preventScroll: true }); } } }
  function popAt(el, title, items) {
    closePop();
    S.popFrom = ['ipcandle', 'iproom', 'ipmem'].map(k => el.dataset && el.dataset[k] !== undefined ? `[data-${k}="${CSS.escape(el.dataset[k])}"]` : '').find(Boolean) || '';
    const r = el.getBoundingClientRect(), p = document.createElement('div');
    p.className = 'ip-pop'; p.setAttribute('role', 'menu');
    p.innerHTML = `<div class="ip-popt">${E(title)}</div>${items.map((it, i) => `<button role="menuitem" data-ippop="${i}" class="${it.cls || ''}">${E(it.text)}</button>`).join('')}<button role="menuitem" data-ippop="x" class="ip-popx">Cancel</button>`;
    document.body.appendChild(p);
    const w = p.offsetWidth, h = p.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.bottom + 8; if (y + h > vh - 8) y = Math.max(8, r.top - h - 8); x = Math.max(8, Math.min(vw - w - 8, x));
    p.style.left = x + 'px'; p.style.top = y + 'px';
    p.addEventListener('click', (e) => { const b = e.target.closest('[data-ippop]'); if (!b) return; e.stopPropagation(); const k = b.dataset.ippop; closePop(true); if (k !== 'x') items[Number(k)].run(); });
    S.pop = p; S.popY = window.scrollY; const f = p.querySelector('button'); if (f) f.focus();
  }
  function onClick(e) {
    const t = e.target;
    const fx = t.closest('[data-ipfix]'); if (fx) { e.preventDefault(); order(fx.dataset.iplead, '!inst ' + fx.dataset.ipfix, fx.dataset.iplabel); return; }
    const cm = t.closest('[data-ipcmd]'); if (cm) { e.preventDefault(); order(cm.dataset.iplead, cm.dataset.ipcmd, cm.dataset.iplabel); return; }
    const L = live(); if (!L || !L.on) return;
    const c = t.closest('[data-ipcandle]'); if (c) {
      const id = Number(c.dataset.ipcandle), cur = (((L.board || {}).zaken || {}).obs || {})[id];
      popAt(c, `Candle ${id}${cur ? ' — read as ' + cur : ' — not lit'}`, [
        { text: 'It is red (not his room)', cls: 'ip-pr', run: () => order(L.leader, `!inst mark ${id} red`, `Candle ${id} is RED: the rooms are worked out again`) },
        { text: 'It is blue (his room)', cls: 'ip-pb', run: () => order(L.leader, `!inst mark ${id} blue`, `Candle ${id} is BLUE: the rooms are worked out again`) },
        ...(cur ? [{ text: 'Forget this candle', run: () => order(L.leader, `!inst mark ${id} clear`, `Forget what candle ${id} showed`) }] : [])]);
      return;
    }
    const rm = t.closest('[data-iproom]'); if (rm) {
      const n = Number(rm.dataset.iproom), z = (L.board || {}).zaken || {};
      popAt(rm, `Room ${n}`, [{ text: 'Zaken is in this room', cls: 'ip-pg', run: () => order(L.leader, `!inst room ${n}`, `Zaken is in room ${n}: the team lights its candles (the tank the last one)`) },
        ...(z.forced ? [{ text: 'Forget my room pick', run: () => order(L.leader, '!inst room clear', 'Forget the room you set: the candles decide again') }] : [])]);
      return;
    }
    const m = t.closest('[data-ipmem]'); if (m) {
      const n = m.dataset.ipmem, mm = (L.team || []).find(x => x.name === n) || {};
      popAt(m, n, [...(n !== L.leader && !mm.without ? [{ text: `Go on without ${n}`, cls: 'ip-pg', run: () => order(L.leader, `!inst without ${n}`, `Go on without ${n} for this run (the team stops waiting for ${n})`) }] : []),
        { text: `Open ${n}'s page`, run: () => { location.hash = '#/char/' + encodeURIComponent(n); } }]);
    }
  }
  document.addEventListener('click', (e) => { if (S.pop && !e.target.closest('.ip-pop') && !e.target.closest('[data-ipcandle],[data-iproom],[data-ipmem]')) closePop(); });
  section();
  window.InstPage = { route };
  if (typeof module !== 'undefined' && module.exports) module.exports = { route };
})();
