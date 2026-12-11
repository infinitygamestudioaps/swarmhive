// RUN SWITCH (owner 2026-10-13 17:50: "You don't need to start the bots automatically ... just stop them and switch them on as you like").
// One big Start / Stop toggle per party card (fixed place, fixed width: no layout jump), a fixed-height state line under the party head, a
// toggle on the character page (members: stop / back with the party), and "Start all / Stop all" in the header. Every change asks first in
// the shared dialog (uidialog.js: uiConfirm, never alert / confirm / prompt). Data: STATE.run (/api/state) or /api/runstate; writes:
// POST /api/runstate (Dashboard/runstate_api.js) which also sends !start / !stop to the party. Default: every party OFF.
(function () {
  'use strict';
  const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let OWN = null, OWNAT = 0, BUSY = false;
  const call = (u, o) => (typeof api === 'function' ? api(u, o) : fetch(u, Object.assign({ headers: { 'Content-Type': 'application/json' } }, o || {})).then(r => r.json()));
  function data() {
    try { if (typeof STATE !== 'undefined' && STATE && STATE.run) return STATE.run; } catch (e) { }
    if (!OWN || Date.now() - OWNAT > 5000) { OWNAT = Date.now(); call('/api/runstate').then(r => { if (r && r.parties) OWN = r; }).catch(() => { }); }
    return OWN;
  }
  const party = (leader) => { const d = data(); return d ? (d.parties || []).find(p => p.leader === leader) || null : null; };
  const partyOfChar = (name) => { const d = data(); return d ? (d.parties || []).find(p => (p.members || []).includes(name)) || null : null; };
  /** TRUSTSTATUS-2026-12-10: the party's health from its members' report ages (STATE.chars) */
  function health(p) {
    if (!window.PartyHealth || !p) return null;
    let chars = []; try { chars = (typeof STATE !== 'undefined' && STATE && STATE.chars) || []; } catch (e) { }
    const by = {}; chars.forEach(c => { if (c && c.name) by[c.name] = c; });
    const names = (p.members && p.members.length) ? p.members : [p.leader], d = data();
    const ho = d && d.handsOff && typeof d.handsOff === 'object' ? names.filter(n => d.handsOff[n]) : [];
    return PartyHealth.partyHealth({ on: p.on, hold: p.hold, handsOff: ho, members: names.map(n => ({ name: n, ageSec: by[n] ? by[n].ageSec : null, dead: !!(by[n] && by[n].dead) })) });
  }
  const niceTask = (t) => String(t || '').replace(/\s*->\s*$/, '').replace(/:\s*$/, '').trim();

  /** the big toggle for a party card (put it first in the card's button row) */
  function partyButton(leader) {
    const p = party(leader), on = !!(p && p.on);
    const hold = !!(p && p.hold);   // HOLD-2026-11-04: the big "stand still and fight" button next to Start / Stop
    return `<button class="runsw ${on ? 'on' : 'off'}" data-runsw="party" data-name="${E(leader)}" data-on="${on ? 0 : 1}" title="${on ? 'Running — Stop: the party stops and does nothing on its own until Start' : 'Stopped — Start: switch the party on and start ' + E(p && p.plan ? p.plan.text : 'its activity')}">${on ? '■ Stop' : '▶ Start'}</button>`
      + `<button class="runsw runmode ${hold ? 'on' : 'off'}" data-holdsw="${E(leader)}" data-on="${hold ? 0 : 1}" style="font-weight:700" title="${hold ? 'HOLD is ON — click: normal automation again' : 'HOLD: the party stands still where it is and fights (no trips, teleports, pulls, hand-overs, jobs); healers keep healing'}">${hold ? '✋ HOLD ON' : '✋ HOLD'}</button>`
      + partyHoffButton(leader, p);
  }
  /** PARTYHOFF-2026-11-17 (LuckyStrikz: "a button on a party to stop hive from taking control so I can do things manually, then turn hive back on"):
   *  Hands off for every member of the party in one click; shown once the server sends handsOff */
  function partyHoffButton(leader, p) {
    const d = data(); if (!d || !d.handsOff || typeof d.handsOff !== 'object') return '';
    const mem = (p && p.members && p.members.length) ? p.members : [leader], allHo = mem.every(n => d.handsOff[n]);
    return `<button class="runsw runmode ${allHo ? 'on' : 'off'}" data-runsw="partyhoff" data-name="${E(leader)}" data-on="${allHo ? 0 : 1}" title="${allHo ? 'Hive takes the whole party back' : 'Hive leaves every member of this party to you (your own orders still run)'}">${allHo ? '▶ Hive back on' : '✋ Hands off'}</button>`;
  }
  /** the fixed-height state line under the party head */
  function partyLine(leader) {
    const p = party(leader);
    if (!p) return '<div class="runline off">○ STOPPED — does nothing until you press ▶ Start (green button)</div>';
    const task = niceTask(p.task);
    let txt = p.on ? `● Running${task ? ': ' + E(task) : ''}` : '○ STOPPED — does nothing until you press ▶ Start (green button)';
    // TRUSTSTATUS-2026-12-10 (pages.md D1): switched on is not the same as working - no green "Running" while nobody in the party reports
    const H = p.on ? health(p) : null;
    if (H && H.key === 'nodata') return `<div class="runline nodata" title="${E('Switched on, but no member of this party has reported for more than ' + (window.PartyHealth ? PartyHealth.LIMIT_SEC : 30) + ' s: they are offline or their script stopped. The last task below is old.')}">◌ Switched on · no data since ${E(PartyHealth.lastKnown(H.lastAt))}${task ? ` <span class="rl-last">(last known: ${E(task)})</span>` : ''}</div>`;
    if (H && H.key === 'partial') txt = `● Running · ${H.reporting} of ${H.total} report${task ? ': ' + E(task) : ''}`;
    if (H && H.key === 'dead') txt = `${E(H.label)} · running${task ? ': ' + E(task) : ''}`;
    let warn = '';
    if (p.seen === null && p.online) warn = ' · the bots run an older swarm.js: the switch works after the deploy';
    else if (p.seen !== null && p.seen !== p.on) warn = ' · the bots have not picked it up yet';
    const held = (p.held || []).length ? ` · stopped on their own: ${p.held.map(E).join(', ')}` : '';
    const d = data(), hoN = d && d.handsOff && typeof d.handsOff === 'object' ? (p.members || []).filter(n => d.handsOff[n]) : [];   // HOFFRACE-2026-10-27: the party card names its hands-off members
    const ho = hoN.length ? ` · <span class="runho" title="Hive leaves them alone (character page → Hands off); the party does not wait for them">✋ hands off: ${hoN.map(E).join(', ')}</span>` : '';
    return `<div class="runline ${p.on ? (H && (H.key === 'partial' || H.key === 'dead') ? 'on ' + H.cls : 'on') : 'off'}" title="${E((p.on ? 'Running' : 'Stopped') + (p.at ? ' since ' + new Date(p.at).toLocaleString() : '') + (p.by ? ' by ' + p.by : '') + (p.why ? ' (' + p.why + ')' : '') + (p.on ? '' : ' — Start does: ' + (p.plan ? p.plan.text : 'its activity')))}">${txt}${E(warn)}${held}${ho}</div>`;
  }
  /** the character page: a leader's toggle is its party's; a member can be stopped on its own */
  /** HANDSOFF-2026-10-26: the per-character "hands off" switch (Hive leaves it alone; only your own orders to it run). Shown once the
   *  dashboard server sends handsOff (after its restart); default OFF. */
  // HOFFRACE-2026-10-27 (owner, live test Healer14): say plainly what Hands off does NOT stop (L2Swarm's own profile keeps running)
  const HOFF_EXPLAIN = 'Hands off switches off the Hive for this character only. L2Swarm itself keeps running whatever this account\'s own profile has ticked (follow, attack, auto-skills, heals). To make it stand completely still, also untick follow / attack in its L2Swarm profile. Your own orders to it still work.';
  const handsOffOn = (name) => { const d = data(); return !!(d && d.handsOff && typeof d.handsOff === 'object' && d.handsOff[name]); };
  function handsOffBlock(name) {
    const d = data(); if (!d || !d.handsOff || typeof d.handsOff !== 'object') return '';
    const on = !!d.handsOff[name];
    return `<span class="runc"><button class="runsw runmode ${on ? 'on' : 'off'}" data-runsw="handsoff" data-name="${E(name)}" data-on="${on ? 0 : 1}" title="${E((on ? 'Hands off is ON — click: Hive runs ' + name + ' again. ' : 'Click: Hive leaves ' + name + ' alone. ') + HOFF_EXPLAIN)}">✋ Hands off: ${on ? 'ON' : 'OFF'}</button><span class="runct runho" title="${E(HOFF_EXPLAIN)}">${on ? 'Hive leaves it alone (no party orders, not waited for); your own orders still run · its L2Swarm profile (follow, attack, auto-skills, heals) keeps running — untick follow / attack there to make it stand still' : 'Hive runs it · ON = Hive leaves it to you (its L2Swarm profile keeps running)'}</span></span>`;
  }
  function charBlock(name) {
    const p = partyOfChar(name);
    if (!p) return handsOffBanner(name) + handsOffBlock(name);
    if (handsOffOn(name)) return `${handsOffBanner(name)}<span class="runc"><span class="runct runhoq" title="${E(HOFF_EXPLAIN)}">${p.leader === name ? 'party Start / Stop' : 'Stop / Start'} hidden — Hands off is on: Hive does not run ${E(name)}${p.leader === name ? ' (use the party card for the party)' : ' (party ' + E(p.leader) + ' goes on without it)'}; switch Hands off OFF first</span></span>${handsOffBlock(name)}`;   // HOFFRACE-2026-10-27: no "■ Stop · party running" next to "Hands off: ON"
    if (p.leader === name) return `<span class="runc">${partyButton(name)}<span class="runct">${p.on ? 'party running' : 'party stopped'}${(p.members || []).length > 1 ? ' (leads ' + (p.members.length) + ')' : ''}</span></span>${handsOffBlock(name)}`;
    const d = data(), own = d && d.chars ? d.chars[name] : null, held = !!(own && own.on === false);
    const btn = held
      ? `<button class="runsw off" data-runsw="char" data-name="${E(name)}" data-on="1" title="Back with party ${E(p.leader)}: follows + assists again">▶ Start</button>`
      : `<button class="runsw on" data-runsw="char" data-name="${E(name)}" data-on="0" title="Stop only ${E(name)}: it stands still, the party goes on without it">■ Stop</button>`;
    return `<span class="runc">${btn}<span class="runct">${held ? 'stopped on its own' : 'party ' + E(p.leader) + (p.on ? ' running' : ' stopped')}</span></span>${handsOffBlock(name)}`;
  }
  // HOFFSHOW-2026-11-27 (owner: Dagger1 stood idle for 12 days under a forgotten Hands off - "Make sure that it shows HANDS OFF some where
  // CLEAR so we can see it"): a red HANDS OFF banner in the header on every page naming each hands-off character (a link to its page), a red
  // HANDS OFF chip on its party-card row and a red banner on its character page
  const hoffNames = (d) => d && d.handsOff && typeof d.handsOff === 'object' ? Object.keys(d.handsOff).filter(n => d.handsOff[n]).sort() : [];
  const hoffSince = (h) => h && h.at ? ' since ' + new Date(h.at).toLocaleString() : '';
  function handsOffHeader(d) {
    const ns = hoffNames(d); if (!ns.length) return '';
    return `<span class="hoffbar" title="Hive does nothing for these characters (no hunting, runner trips, supplies, trades, party orders) until Hands off is switched OFF on the character page">✋ HANDS OFF: ${ns.map(n => `<a href="#/char/${encodeURIComponent(n)}" title="${E(n + hoffSince(d.handsOff[n]) + (d.handsOff[n].by ? ' by ' + d.handsOff[n].by : ''))}">${E(n)}</a>`).join(', ')}</span>`;
  }
  function handsOffChip(name) {
    const d = data(); if (!handsOffOn(name)) return '';
    return `<span class="chip hoffchip" title="${E('Hands off' + hoffSince(d.handsOff[name]) + ': Hive does nothing for ' + name + ' until you switch it OFF on the character page')}">✋ HANDS OFF</span>`;
  }
  function handsOffBanner(name) {
    const d = data(); if (!handsOffOn(name)) return '';
    return `<div class="hoffbig">✋ HANDS OFF${E(hoffSince(d.handsOff[name]))} — Hive does nothing for ${E(name)} (no hunting, runner trips, supplies, trades, party orders). Switch Hands off OFF below to give it back to the Hive.</div>`;
  }
  /** header: Start all / Stop all + how many parties run */
  function paintHeader() {
    const el = document.getElementById('runAll'); if (!el) return;
    const d = data(); if (!d) { el.innerHTML = ''; return; }
    const n = (d.parties || []).length, on = (d.parties || []).filter(p => p.on).length;
    // TRUSTSTATUS-2026-12-10 (pages.md D1): "27/27 switched on · 0 reporting" (was "27/27 parties running" while nobody reported)
    let hcTxt = `${on}/${n} ${n === 1 ? 'party' : 'parties'} switched on`;
    try { if (window.PartyHealth) hcTxt = PartyHealth.headerCount(d.parties, (typeof STATE !== 'undefined' && STATE && STATE.chars) || []).text; } catch (e) { }
    // LOGINALL-2026-11-26 (owner: "why is the bots not logging in? There is no button to log all in automatically?" -> "Yes add the button"):
    // one button = the command centre's @login to all parties (party by party, leader first, never two logins closer than the login gap; an
    // account L2Swarm already has open is never opened twice)
    const html = handsOffHeader(d) + `<button class="runsw off sm" data-loginall="1" title="Log every character in that is not in the game (party by party, leader first, one at a time)">⏻ Log in all</button><button class="runsw off sm" data-runsw="all" data-on="1" title="Switch every party on and start its activity">▶ Start all</button><button class="runsw on sm" data-runsw="all" data-on="0" title="Stop every party: nothing happens on its own until Start">■ Stop all</button><span class="runct">${hcTxt}</span>`;
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  async function ask(kind, name, on) {
    const d = data() || { parties: [] };
    if (kind === 'party') {
      const p = party(name) || { members: [name], plan: null };
      return uiConfirm(on ? {
        title: `Start party ${name}?`,
        body: [uiP('Switches the party ', uiEm('ON'), ' and starts:'), uiP(uiEm(p.plan ? p.plan.text : 'its configured activity')),
          uiNote('While it is on it works by itself again: leveling, supply runs, regroups, daily Kamaloka … (as you set them up). Stop switches it off again.')],
        confirmText: '▶ Start', cancelText: 'Cancel' } : {
        title: `Stop party ${name}?`,
        body: [uiP(`Everyone of party ${name} (${(p.members || []).length}) stops now and does `, uiEm('nothing on its own'), ' until you press Start: no leveling, no supply runs, no regroups, no resume after a restart.'),
          uiList(['They still heal, use potions, defend themselves, res each other and respawn in town.', 'They still answer trades and obey every order you send (the order runs, then they wait again).', 'A raid boss fight that is already on is finished first (raid rule).'])],
        confirmText: '■ Stop', cancelText: 'Cancel' });
    }
    if (kind === 'all') {
      const ps = d.parties || [];
      return uiConfirm(on ? {
        title: `Start all ${ps.length} parties?`,
        body: [uiP('Every party is switched ', uiEm('ON'), ' and starts:'), uiList(ps.map(p => `${p.leader}: ${p.plan ? p.plan.text : 'its activity'}`)), uiNote('Characters stopped on their own are switched back to their party.')],
        confirmText: '▶ Start all', cancelText: 'Cancel' } : {
        title: `Stop all ${ps.length} parties?`,
        body: [uiP('Every party stops now and does ', uiEm('nothing on its own'), ' until you press Start. Survival, trades and your orders still work.'), uiList(ps.map(p => p.leader))],
        confirmText: '■ Stop all', cancelText: 'Cancel' });
    }
    if (kind === 'partyhoff') {                                  // PARTYHOFF-2026-11-17
      const p = party(name) || { members: [name] };
      return uiConfirm(on ? { title: `Hands off party ${name}?`, body: [uiP(`Hive leaves every member of party ${name} (${(p.members || []).join(', ')}) alone until you press Hive back on. Your own orders still run.`), uiNote(HOFF_EXPLAIN)], confirmText: '✋ Hands off (party)', cancelText: 'Cancel' }
        : { title: `Hive back on for party ${name}?`, body: [uiP(`Hands off ends for every member; the party's Start / Stop decides what it does again.`)], confirmText: '▶ Hive back on', cancelText: 'Cancel' });
    }
    if (kind === 'handsoff') {                                   // HANDSOFF-2026-10-26
      return uiConfirm(on ? {
        title: `Hands off ${name}?`,
        body: [uiP(`Hive leaves ${name} completely alone: no hunting, leveling, follow, regroups, supplies, selling, trades, hand-overs, storing, Hive skills, heals or potions of its own, and no orders from its party leader.`),
          uiList([`Its party does not wait for it and does not count it.`, `Your own orders sent to ${name} (its character page / commands) still run.`, `Its L2Swarm profile (and you, in the game) decide what it does. Hive gives back the skill / heal lists it had switched off.`]), uiNote(HOFF_EXPLAIN)],
        confirmText: '✋ Hands off', cancelText: 'Cancel' } : {
        title: `Hive runs ${name} again?`, body: [uiP(`Hands off ends: ${name} is back with its party; the party's Start / Stop decides what it does.`)], confirmText: 'Hive runs it again', cancelText: 'Cancel' });
    }
    const p = partyOfChar(name);
    return uiConfirm(on ? {
      title: `Start ${name} again?`, body: [uiP(`${name} follows and assists party ${p ? p.leader : ''} again; the party's switch (${p && p.on ? 'running' : 'stopped'}) decides what it does.`)], confirmText: '▶ Start', cancelText: 'Cancel' } : {
      title: `Stop only ${name}?`,
      body: [uiP(`${name} stands still where it is: no follow, no assist, no team walks, no trips of its own. Party ${p ? p.leader : ''} goes on without it (the leader does not wait for it).`),
        uiNote('It still heals and defends itself, answers trades and obeys orders you send to it. Start brings it back.')],
      confirmText: '■ Stop', cancelText: 'Cancel' });
  }
  async function toggle(kind, name, on) {
    if (BUSY) return; BUSY = true;
    try {
      if (!(await ask(kind, name, on))) return;
      const body = kind === 'all' ? { all: true, on } : kind === 'party' ? { party: name, on } : kind === 'partyhoff' ? { party: name, handsOff: !!on } : kind === 'handsoff' ? { char: name, handsOff: !!on } : { char: name, on: on ? null : false };   // HANDSOFF-2026-10-26
      const r = await call('/api/runstate', { method: 'POST', body: JSON.stringify(body) });
      if (!r || r.error) { uiError((r && r.error) || 'no answer from the dashboard server', 'Not switched'); return; }
      if (r.state) { OWN = r.state; OWNAT = Date.now(); try { if (typeof STATE !== 'undefined' && STATE) STATE.run = r.state; } catch (e) { } }
      const failed = (r.sent || []).filter(s => !s.ok);
      if (failed.length) uiAlert({ title: 'Switched — but an order did not go out', kind: 'error', body: [uiP('The switch is saved (the bots read it within a few seconds). These orders could not be sent:'), uiList(failed.map(s => `${s.target} ${s.cmd}: ${s.error || '?'}`))] });
      paintHeader();
      try { if (typeof renderParties === 'function' && typeof TAB !== 'undefined' && TAB === 'parties') renderParties(); } catch (e) { }
      try { document.dispatchEvent(new CustomEvent('runswitch', { detail: r.state })); } catch (e) { }
    } finally { BUSY = false; }
  }
  /** LOGINALL-2026-11-26: who would be logged in (dry run), ask, then start the logins (they run on the server; the button does not wait) */
  async function loginAll(btn) {
    if (BUSY) return; BUSY = true;
    try {
      const dry = await call('/api/command', { method: 'POST', body: JSON.stringify({ cmd: '@login', target: 'all', dryRun: true }) });
      if (!dry || dry.error || !Array.isArray(dry.sends)) { uiError((dry && dry.error) || 'no answer from the dashboard server', 'Log in all'); return; }
      const off = dry.sends.filter(s => !s.online), onl = dry.sends.length - off.length;
      if (!off.length) { uiAlert({ title: 'Everyone is in the game', body: [uiP(`All ${dry.sends.length} characters report in right now - nothing to log in.`)] }); return; }
      const gapS = 8, mins = Math.max(1, Math.ceil(off.length * gapS / 60));
      const ok = await uiConfirm({ title: `Log in ${off.length} character${off.length === 1 ? '' : 's'}?`,
        body: [uiP('Not in the game right now (in this order: party by party, the leader first):'), uiList(off.map(s => s.to)),
          uiNote(`One login at a time, at least 5 s apart (about ${mins} min in all). ${onl} already in the game are left alone - an account L2Swarm has open is never opened twice. L2Swarm must be running.`)],
        confirmText: '⏻ Log in all', cancelText: 'Cancel' });
      if (!ok) return;
      btn.disabled = true; btn.textContent = '⏻ Logging in…';
      call('/api/command', { method: 'POST', body: JSON.stringify({ cmd: '@login', target: 'all', confirm: true, by: 'dashboard Log in all' }) })
        .then(r => { if (r && r.error) uiError(r.error, 'Log in all'); }).catch(() => { }).finally(() => { btn.disabled = false; btn.textContent = '⏻ Log in all'; });
      uiAlert({ title: 'Logging in', body: [uiP(`${off.length} logins started, one at a time. The party cards turn live as each character comes in.`)] });
    } finally { BUSY = false; }
  }
  document.addEventListener('click', (e) => {   // HOLD-2026-11-04: one click, no dialog - "!hold" / "!hold off" to the whole party
    const la = e.target.closest('[data-loginall]');
    if (la) { e.stopPropagation(); e.preventDefault(); loginAll(la); return; }
    const hb = e.target.closest('[data-holdsw]');
    if (hb) { e.stopPropagation(); e.preventDefault(); const on = hb.dataset.on === '1', leader = hb.dataset.holdsw;
      hb.disabled = true; hb.textContent = on ? '✋ HOLD ON' : '✋ HOLD';
      Promise.resolve(call('/api/command', { method: 'POST', body: JSON.stringify({ cmd: on ? '!hold' : '!hold off', targets: ['party:' + leader], confirm: true, by: 'dashboard HOLD button' }) }))
        .catch(() => { }).finally(() => { hb.disabled = false; });
      return; }
    const b = e.target.closest('[data-runsw]'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    toggle(b.dataset.runsw, b.dataset.name || '', b.dataset.on === '1');
  }, true);
  /** WHYIDLE-2026-12-10 (pages.md DESIGN2026 D3 CALMCARD): the "Why idle?" line under the state line (PartyHealth.whyIdle), '' when working */
  function whyIdleLine(leader) {
    const p = party(leader); if (!p || !window.PartyHealth || !PartyHealth.whyIdle) return '';
    let chars = []; try { chars = (typeof STATE !== 'undefined' && STATE && STATE.chars) || []; } catch (e) { }
    const L = chars.find(c => c && c.name === leader) || null;
    const w = PartyHealth.whyIdle({ health: health(p), held: p.held || [], leader: L ? { name: L.name, task: L.task, dead: !!L.dead, ageSec: L.ageSec, notes: L.notes || [] } : { name: leader, ageSec: null } });
    return w ? `<div class="whyidle ${w.cls}" role="status"><b>Why idle?</b> ${E(w.text)}</div>` : '';
  }
  window.RunSwitch = { partyButton, partyLine, whyIdleLine, charBlock, paintHeader, data, loginAll, handsOffChip, handsOffBanner };
})();
