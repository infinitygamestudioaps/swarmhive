// LOGEXPORT-2026-12-12 (pages.md #/pc LOGEXPORT; LuckyStrikz: "a way for testers to export / send logs"): the PC page box
// "Send logs to the SwarmHive team": pick the hours (and optionally characters), make one zip, download it, attach it on Discord.
(function () {
  'use strict';
  const K = () => (typeof KEY !== 'undefined' ? KEY : '');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mb = n => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB';
  const dl = n => `/api/logexport/file?name=${encodeURIComponent(n)}${K() ? '&key=' + encodeURIComponent(K()) : ''}`;
  function box() {
    const pc = document.getElementById('tab-pc'); if (!pc) return null;
    let b = document.getElementById('logxBox'); if (b) return b;
    b = document.createElement('div'); b.className = 'box'; b.id = 'logxBox'; b.style.marginTop = '10px';
    b.innerHTML = `<h3>Send logs to the SwarmHive team</h3>
      <div class="muted">Makes one zip file of your recent logs. Download it and attach it on Discord. Passwords and your dashboard key are never in it.</div>
      <div class="act" style="margin:8px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center">
        <label>Last <select id="logxHours"><option value="1">1 hour</option><option value="6">6 hours</option><option value="24" selected>24 hours</option><option value="72">3 days</option><option value="168">7 days</option></select></label>
        <label>Only characters <input id="logxChars" list="logxCharList" placeholder="empty = all  ·  e.g. Dagger1, Tank1" style="min-width:14em"></label>
        <datalist id="logxCharList"></datalist>
      </div>
      <div class="act" style="margin:4px 0"><input id="logxNote" placeholder="What went wrong? (goes into README.txt in the zip)" style="width:100%;max-width:40em"></div>
      <div class="act" style="margin:8px 0"><button id="logxMake">Make the log file</button></div>
      <div id="logxOut" class="muted"></div><div id="logxList" class="muted" style="margin-top:6px"></div>`;
    pc.appendChild(b);
    b.querySelector('#logxMake').addEventListener('click', make);
    return b;
  }
  async function load() {
    const b = box(); if (!b) return;
    try {
      const r = await fetch('/api/logexport', { headers: { 'x-key': K() } }); const d = await r.json();
      const dlst = b.querySelector('#logxCharList'); if (dlst && !dlst.childElementCount) dlst.innerHTML = (d.chars || []).map(c => `<option value="${esc(c)}">`).join('');
      b.querySelector('#logxList').innerHTML = (d.files || []).length ? 'Earlier files: ' + d.files.map(f => `<a href="${dl(f.name)}">${esc(f.name)}</a> (${mb(f.size)})`).join(' · ') : '';
    } catch (e) { }
  }
  async function make() {
    const b = box(), out = b.querySelector('#logxOut'), btn = b.querySelector('#logxMake');
    const chars = b.querySelector('#logxChars').value.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);
    btn.disabled = true; out.textContent = 'Making the zip…';
    try {
      const r = await fetch('/api/logexport', { method: 'POST', headers: { 'x-key': K(), 'Content-Type': 'application/json' }, body: JSON.stringify({ hours: Number(b.querySelector('#logxHours').value), chars, note: b.querySelector('#logxNote').value }) });
      const d = await r.json();
      if (!d.ok) { out.textContent = 'Could not make it: ' + (d.error || r.status); return; }
      out.innerHTML = `Ready: <a href="${dl(d.name)}"><b>${esc(d.name)}</b></a> (${mb(d.size)}, ${d.count} files${d.cut ? `, ${d.cut} cut to their last 4 MB` : ''}${d.skipped ? `, ${d.skipped} left out — see README.txt` : ''}). Download it and attach it on Discord.`;
      load();
    } catch (e) { out.textContent = 'Could not make it: ' + e.message; } finally { btn.disabled = false; }
  }
  window.LogExport = { load };
  const tick = () => { const pc = document.getElementById('tab-pc'); if (pc && !pc.hidden && !document.getElementById('logxBox')) load(); };
  window.addEventListener('hashchange', () => setTimeout(tick, 200)); document.addEventListener('click', () => setTimeout(tick, 200)); setTimeout(tick, 800);
})();
