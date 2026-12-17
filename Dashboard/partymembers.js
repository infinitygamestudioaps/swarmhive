// PARTY MEMBERS sheet (owner 2026-12-16: "Make sure we can create a new party and select who's in party, who's out of party; if we only want to
// invite a blade dancer for dances, songs from a sword singer, buffs from Prophecy of Fire, that should be possible"; team.md OOPMEMBER /
// PROTECTHEALER / BUFFWINDOW, pages.md "Party members sheet"). A "👥 Members" button on every party card opens a sheet:
//   - every member row: a segmented control In party / Out of party / Buffer only (the leader is always in the party);
//   - a buffer: the buffs it casts (its known dances / songs / buffs from its own report; none ticked = all it knows) + "Buff window" on/off;
//   - an out-of-party member: "heal below %" (default 70, Hive);
//   - "Protect healers" (default ON with a healer) + who: healers / everyone / chosen names;
//   - "New party": pick a leader and its members (Dashboard/partymove_api.js moves them; the new party gets the old one's settings).
// Every save asks once and names who changes (G1 / G14: uiConfirm with the list; a file changed meanwhile asks "Overwrite?"). Phone 390 px,
// 44 px targets (G2). No alert / confirm / prompt (G4). Data: GET / POST /api/partymembers (Dashboard/partymembers_api.js).
(function () {
  'use strict';
  const E = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPES = [['party', 'In party'], ['oop', 'Out of party'], ['buffer', 'Buffer only'], ['puller', 'Puller']];
  const label = (t) => (TYPES.find(x => x[0] === t) || TYPES[0])[1];
  /** pure: the start state + the edited state -> { body for POST, lines: [plain words for the confirm] } */
  function diff(info, ed) {
    const members = {}, lines = [];
    (info.members || []).forEach(m => {
      const e = ed.members[m.name] || {}, o = {};
      if (e.membership !== m.membership) { o.membership = e.membership; lines.push(`${m.name}: ${label(m.membership)} -> ${label(e.membership)}`); }
      const b0 = JSON.stringify((m.oop && m.oop.buffs) || []), b1 = JSON.stringify(e.buffs || []);
      if (b1 !== b0) { o.buffs = e.buffs || []; lines.push(`${m.name} casts: ${(e.buffs || []).length ? e.buffs.join(', ') : 'every buff it knows'}`); }
      const w0 = !(m.oop && m.oop.window === false); if (e.window !== w0) { o.window = e.window; lines.push(`${m.name}: buff window ${e.window ? 'ON' : 'OFF (single-target buffs only)'}`); }
      const s0 = (m.oop && m.oop.seekR) || 2500; if (Number(e.seekR) !== s0) { o.seekR = Number(e.seekR); lines.push(`${m.name}: pulls up to ${e.seekR} from the party`); }
      const c0 = (m.oop && m.oop.maxCamp) || 8; if (Number(e.maxCamp) !== c0) { o.maxCamp = Number(e.maxCamp); lines.push(`${m.name}: stops pulling at ${e.maxCamp} monsters at the party`); }
      const h0 = (m.oop && m.oop.healAt) || 70; if (Number(e.healAt) !== h0) { o.healAt = Number(e.healAt); lines.push(`${m.name}: healed below ${e.healAt} %`); }
      const f0 = (m.oop && m.oop.follow) || 700; if (e.membership === 'oop' && Number(e.follow) !== f0) { o.follow = Number(e.follow); lines.push(`${m.name}: follows the leader at ${e.follow}`); }
      if (Object.keys(o).length) members[m.name] = o;
    });
    const p0 = info.protect || {}, p1 = ed.protect, protect = {};
    if (p1.on !== p0.on || (!p0.set && p1.touched)) { protect.on = p1.on; lines.push(`Protect: ${p1.on ? 'ON' : 'OFF'}`); }
    const w0 = JSON.stringify(p0.who || 'healers'), w1 = JSON.stringify(p1.who); if (w1 !== w0) { protect.who = p1.who; lines.push(`Protect who: ${Array.isArray(p1.who) ? p1.who.join(', ') : p1.who === 'all' ? 'everyone' : 'the healers'}`); }
    const body = { leader: info.leader, members, confirm: true, rev: info.rev };
    if (Object.keys(protect).length) body.protect = protect;
    return { body, lines };
  }
  /** pure: the sheet's HTML (no handlers) */
  function render(info, ed) {
    const rows = (info.members || []).map(m => {
      const e = ed.members[m.name];
      const seg = TYPES.map(([v, l]) => `<button type="button" class="pmb-seg${e.membership === v ? ' on' : ''}" data-pmb-type="${E(m.name)}" data-v="${v}"${m.leader && v !== 'party' ? ' disabled title="the leader is always in the party"' : ''} aria-pressed="${e.membership === v}">${l}</button>`).join('');
      let extra = '';
      if (e.membership === 'buffer') {
        const known = (m.buffs || []); const tick = (n) => (e.buffs || []).includes(n);
        extra += `<div class="pmb-sub"><label class="pmb-chk"><input type="checkbox" data-pmb-win="${E(m.name)}"${e.window ? ' checked' : ''}> Buff window (joins for at most 45 s out of combat, then rests 5 min)</label></div>`;
        extra += known.length ? `<div class="pmb-sub"><div class="muted">Buffs it casts (none ticked = all it knows):</div><div class="pmb-buffs">${known.map(k => `<label class="pmb-chk"><input type="checkbox" data-pmb-buff="${E(m.name)}" value="${E(k.name)}"${tick(k.name) ? ' checked' : ''}> ${E(k.name)}${k.kind === 'party' ? ' <span class="muted">(party)</span>' : ''}</label>`).join('')}</div></div>`
          : `<div class="pmb-sub muted">No buff report from ${E(m.name)} yet (log it in once): it casts every buff it knows.</div>`;
      }
      if (e.membership === 'puller') extra += `<div class="pmb-sub muted">Never in the in-game party. It runs out from the leader, tags up to 3 monsters, runs back and stands there until the party has them. The party kills what hits it first.</div><div class="pmb-sub"><label>Pull monsters up to <input type="number" min="800" max="4000" step="100" inputmode="numeric" class="pmb-num" data-pmb-seek="${E(m.name)}" value="${E(e.seekR)}"> from the party</label></div><div class="pmb-sub"><label>Do not pull while <input type="number" min="2" max="30" step="1" inputmode="numeric" class="pmb-num" data-pmb-maxcamp="${E(m.name)}" value="${E(e.maxCamp)}"> or more monsters are at the party</label></div><div class="pmb-sub"><label>Heal it below <input type="number" min="10" max="99" step="5" inputmode="numeric" class="pmb-num" data-pmb-heal="${E(m.name)}" value="${E(e.healAt)}"> %</label></div>`;
      if (e.membership === 'oop') extra += `<div class="pmb-sub"><label>Heal it below <input type="number" min="10" max="99" step="5" inputmode="numeric" class="pmb-num" data-pmb-heal="${E(m.name)}" value="${E(e.healAt)}"> %</label></div><div class="pmb-sub"><label>Follow the leader at <input type="number" min="100" max="2000" step="50" inputmode="numeric" class="pmb-num" data-pmb-follow="${E(m.name)}" value="${E(e.follow)}"> (units behind him)</label></div>`;
      return `<div class="pmb-row"><div class="pmb-name"><b>${E(m.name)}</b> <span class="muted">${E(m.role)}${m.leader ? ' · leader' : ''}${m.healer ? ' · healer' : ''}</span></div><div class="pmb-segs" role="group" aria-label="${E(m.name)} membership">${seg}</div>${extra}</div>`;
    }).join('');
    const p = ed.protect, names = (info.members || []).map(m => m.name);
    const whoArr = Array.isArray(p.who) ? p.who : [];
    const prot = `<div class="pmb-row"><label class="pmb-chk"><input type="checkbox" id="pmbProtOn"${p.on ? ' checked' : ''}> <b>Protect healers</b> — every fighter kills a monster hitting them before finishing its own target${info.protect && !info.protect.hasHealer ? ' <span class="muted">(no healer in this party)</span>' : ''}</label>
      <div class="pmb-segs" role="group" aria-label="who is protected">${[['healers', 'Healers'], ['all', 'Everyone'], ['list', 'Chosen']].map(([v, l]) => `<button type="button" class="pmb-seg${(v === 'list' ? Array.isArray(p.who) : p.who === v) ? ' on' : ''}" data-pmb-who="${v}">${l}</button>`).join('')}</div>
      ${Array.isArray(p.who) ? `<div class="pmb-buffs">${names.map(n => `<label class="pmb-chk"><input type="checkbox" data-pmb-prot="${E(n)}"${whoArr.includes(n) ? ' checked' : ''}> ${E(n)}</label>`).join('')}</div>` : ''}</div>`;
    return `<div class="pmb-head"><b>Members of party ${E(info.leader)}</b><button type="button" class="pmb-x" data-pmb-close aria-label="Close">✕</button></div>
      <div class="muted pmb-intro">Out of party = never invited in the game; it follows, heals and buffs by direct target. Buffer only = invited only for a short buff window. Puller = out of party, runs out and brings monsters to the party (off unless you pick it).</div>
      ${rows}${prot}
      <div class="pmb-bar"><button type="button" class="pmb-btn" data-pmb-new>＋ New party…</button><button type="button" class="pmb-btn primary" data-pmb-save>Save…</button></div>`;
  }
  const CSS = `.pmb-ov{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:900;display:flex;align-items:flex-end;justify-content:center}
.pmb-sheet{background:#1b1712;color:#e8dcc0;width:100%;max-width:640px;max-height:92vh;overflow:auto;padding:12px 16px 16px;border-radius:10px 10px 0 0;box-sizing:border-box}
@media(min-width:700px){.pmb-ov{align-items:center}.pmb-sheet{border-radius:10px}}
.pmb-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}.pmb-intro{margin-bottom:8px}
.pmb-row{border-top:1px solid #3a3226;padding:8px 0}.pmb-name{margin-bottom:6px;overflow-wrap:anywhere}
.pmb-segs{display:flex;gap:4px;flex-wrap:wrap}.pmb-seg{flex:1 1 0;min-width:90px;min-height:44px;border:1px solid #6b5a3a;background:#2a241b;color:#e8dcc0;border-radius:6px}
.pmb-seg.on{background:#7a5c22;border-color:#d4af37;color:#fff}.pmb-seg:disabled{opacity:.45}
.pmb-sub{margin-top:6px}.pmb-buffs{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:4px}.pmb-chk{display:inline-flex;align-items:center;gap:6px;min-height:44px}
.pmb-chk input{width:22px;height:22px}.pmb-num{width:72px;min-height:44px}.pmb-x{min-width:44px;min-height:44px}
.pmb-bar{position:sticky;bottom:-16px;background:#1b1712;display:flex;gap:8px;justify-content:space-between;padding:10px 0 0}.pmb-btn{min-height:44px;padding:0 14px}
.pmb-open{min-height:36px}`;
  const call = async (u, o) => { const r = await fetch(u, Object.assign({}, o || {}, { headers: { 'x-key': (typeof KEY !== 'undefined' ? KEY : ''), 'Content-Type': 'application/json' } })); const j = await r.json().catch(() => ({})); j._status = r.status; return j; };
  let S = null;   // { info, ed, ov }
  function edOf(info) {
    const ed = { members: {}, protect: { on: !!(info.protect && info.protect.on), who: (info.protect && info.protect.who) || 'healers', touched: false } };
    (info.members || []).forEach(m => { ed.members[m.name] = { membership: m.membership, buffs: ((m.oop && m.oop.buffs) || []).slice(), window: !(m.oop && m.oop.window === false), healAt: (m.oop && m.oop.healAt) || 70, seekR: (m.oop && m.oop.seekR) || 2500, maxCamp: (m.oop && m.oop.maxCamp) || 8, follow: (m.oop && m.oop.follow) || 700 }; });
    return ed;
  }
  function draw() { if (!S) return; S.ov.querySelector('.pmb-sheet').innerHTML = render(S.info, S.ed); }
  async function open(leader) {
    if (!document.getElementById('pmbCss')) { const st = document.createElement('style'); st.id = 'pmbCss'; st.textContent = CSS; document.head.appendChild(st); }
    const info = await call('/api/partymembers?leader=' + encodeURIComponent(leader));
    if (!info || info.error) { await uiAlert({ title: 'Members', body: (info && info.error) || 'no answer', kind: 'error' }); return; }
    close();
    const ov = document.createElement('div'); ov.className = 'pmb-ov'; ov.innerHTML = '<div class="pmb-sheet" role="dialog" aria-modal="true" aria-label="Party members"></div>';
    document.body.appendChild(ov); S = { info, ed: edOf(info), ov }; draw();
    ov.addEventListener('click', onClick); ov.addEventListener('change', onChange);
  }
  function dirty() { return S && diff(S.info, S.ed).lines.length > 0; }
  async function close(ask) {
    if (!S) return;
    if (ask && dirty() && !(await uiConfirm({ title: 'Close without saving?', body: 'Your member changes are thrown away.', confirmText: 'Close', cancelText: 'Keep editing' }))) return;
    S.ov.remove(); S = null;
  }
  function onChange(e) {
    const t = e.target; if (!S) return;
    if (t.dataset.pmbWin) S.ed.members[t.dataset.pmbWin].window = t.checked;
    else if (t.dataset.pmbBuff) { const m = S.ed.members[t.dataset.pmbBuff], v = t.value; m.buffs = m.buffs.filter(x => x !== v); if (t.checked) m.buffs.push(v); }
    else if (t.dataset.pmbSeek) S.ed.members[t.dataset.pmbSeek].seekR = Math.max(800, Math.min(4000, Number(t.value) || 2500));
    else if (t.dataset.pmbMaxcamp) S.ed.members[t.dataset.pmbMaxcamp].maxCamp = Math.max(2, Math.min(30, Number(t.value) || 8));
    else if (t.dataset.pmbHeal) S.ed.members[t.dataset.pmbHeal].healAt = Math.max(10, Math.min(99, Number(t.value) || 70));
    else if (t.dataset.pmbFollow) S.ed.members[t.dataset.pmbFollow].follow = Math.max(100, Math.min(2000, Number(t.value) || 700));
    else if (t.id === 'pmbProtOn') { S.ed.protect.on = t.checked; S.ed.protect.touched = true; }
    else if (t.dataset.pmbProt) { const w = Array.isArray(S.ed.protect.who) ? S.ed.protect.who : []; S.ed.protect.who = w.filter(x => x !== t.dataset.pmbProt).concat(t.checked ? [t.dataset.pmbProt] : []); }
  }
  function onClick(e) {
    if (!S) return;
    if (e.target === S.ov || e.target.closest('[data-pmb-close]')) { close(true); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pmbType) { S.ed.members[b.dataset.pmbType].membership = b.dataset.v; draw(); return; }
    if (b.dataset.pmbWho) { S.ed.protect.who = b.dataset.pmbWho === 'list' ? (Array.isArray(S.ed.protect.who) ? S.ed.protect.who : []) : b.dataset.pmbWho; draw(); return; }
    if (b.hasAttribute('data-pmb-save')) { save().catch(er => uiAlert({ title: 'Members', body: String(er.message || er), kind: 'error' })); return; }
    if (b.hasAttribute('data-pmb-new')) { newParty().catch(er => uiAlert({ title: 'New party', body: String(er.message || er), kind: 'error' })); }
  }
  async function save(force) {
    const d = diff(S.info, S.ed);
    if (!d.lines.length) { await uiAlert({ title: 'Members', body: 'Nothing changed.', kind: 'info' }); return; }
    const who = [...new Set(Object.keys(d.body.members))];
    if (!force && !(await uiConfirm({ title: `Save the members of party ${S.info.leader}?`, body: [uiP(`${who.length ? who.join(', ') : 'Party ' + S.info.leader} (${who.length || 'the party'}${who.length ? ' character' + (who.length > 1 ? 's' : '') : ''}) change:`), uiList(d.lines), uiNote('The bots read it by themselves within about a minute: an out-of-party member leaves the in-game party, a buffer joins only for its buff window. Nothing is restarted.')], confirmText: 'Save' }))) return;
    if (force) d.body.force = true;
    const r = await call('/api/partymembers', { method: 'POST', body: JSON.stringify(d.body) });
    if (r && r.conflict) { if (await uiConfirm({ title: 'Overwrite?', body: 'swarm.config.json or party_auto.json changed since you opened this sheet. Save your changes over it?', confirmText: 'Overwrite' })) return save(true); return; }
    await uiAlert({ title: 'Members', body: r && r.ok ? [uiP('Saved.'), uiList(r.changes || []), uiNote(r.note || '')] : ((r && r.error) || 'failed'), kind: r && r.ok ? 'ok' : 'error' });
    if (r && r.ok) { const leader = S.info.leader; S.ov.remove(); S = null; open(leader); }
  }
  async function newParty() {
    const all = S.info.all || [];
    const f1 = await uiForm({ title: 'New party', body: 'Who leads the new party?', fields: [{ id: 'lead', label: 'Leader', search: 'Find a character', column: true, options: all.map(a => ({ label: `${a.name} (now in ${a.party}${a.leads ? ', leads it' : ''})`, value: a.name })) }], buttons: [{ label: 'Next', value: 'next', primary: true }, { label: 'Cancel', value: null }] });
    if (!f1 || f1.value !== 'next' || !f1.values.lead) return;
    const lead = f1.values.lead;
    const f2 = await uiForm({ title: `New party of ${lead}`, body: 'Who joins it? (In party / out of party is set on the sheet afterwards.)', fields: [{ id: 'mem', label: 'Members', multi: true, column: true, search: 'Find a character', options: all.filter(a => a.name !== lead).map(a => ({ label: `${a.name} (now in ${a.party})`, value: a.name })) }], buttons: [{ label: 'Next', value: 'next', primary: true }, { label: 'Cancel', value: null }] });
    if (!f2 || f2.value !== 'next') return;
    const mem = f2.values.mem || [];
    if (!(await uiConfirm({ title: `Make a new party of ${lead}?`, body: [uiP(`${1 + mem.length} character${mem.length ? 's' : ''} change party:`), uiList([`${lead} leads it (its own new party, with a copy of its old party's settings)`].concat(mem.map(n => `${n} joins ${lead}`))), uiNote('Backups first (Settings\\backup\\partymove_…). The in-game parties change by themselves within about a minute.')], confirmText: 'Make the party' }))) return;
    const r = await call('/api/partymembers', { method: 'POST', body: JSON.stringify({ newParty: { leader: lead, members: mem }, confirm: true }) });
    await uiAlert({ title: 'New party', body: r && r.ok ? [uiP(`Party ${lead} is made.`), uiList(r.changes || []), uiNote(r.note || '')] : [uiP((r && r.error) || 'failed')].concat(r && r.changes && r.changes.length ? [uiNote('Already done:'), uiList(r.changes)] : []), kind: r && r.ok ? 'ok' : 'error' });
    if (r && r.ok) { close(); open(lead); }
  }
  function button(leader) { return `<button type="button" class="psbtn pmb-open" data-pmbopen="${E(leader)}" title="Who is in the in-game party, out of it, or a buffer only; protect the healers; make a new party">👥 Members</button>`; }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-pmbopen]'); if (!b) return; e.preventDefault(); e.stopPropagation(); open(b.dataset.pmbopen).catch(er => uiAlert({ title: 'Members', body: String(er.message || er), kind: 'error' })); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S) close(true); });
  }
  const api = { button, open, close, render, diff, edOf, _state: () => S };
  if (typeof window !== 'undefined') window.PartyMembers = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
