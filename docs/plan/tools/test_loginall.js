// LOGINALL-2026-11-26 (owner: "why is the bots not logging in? There is no button to log all in automatically?" -> "Yes add the button"):
// the header's "Log in all" = a dry run of @login to all parties, the owner's OK in the dialog, then @login to all (the server logs in party by
// party, leader first, one at a time >= the login gap, and never opens an account L2Swarm already has open).
const fs = require('fs'), path = require('path'), vm = require('vm');
const D = path.join(__dirname, '../../../Dashboard');
const SRC = fs.readFileSync(path.join(D, 'runswitch.js'), 'utf8'), SRV = fs.readFileSync(path.join(D, 'server.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d).slice(0, 300) : '')); } };

function sandbox(dry, confirmAnswer) {
  const calls = [], dialogs = [], el = { innerHTML: '' };
  const ctx = { window: {}, console, setTimeout, Promise, JSON, CustomEvent: function () { },
    document: { getElementById: (id) => id === 'runAll' ? el : null, addEventListener: () => { }, dispatchEvent: () => { } },
    STATE: { run: { parties: [{ leader: 'Destroyer3', on: true, members: ['Destroyer3'] }, { leader: 'Nuker30', on: false, members: ['Nuker30'] }] } },
    api: async (u, o) => { const b = JSON.parse(o.body); calls.push(b); return b.dryRun ? dry : { ok: true }; },
    uiConfirm: async (x) => { dialogs.push(['confirm', x]); return confirmAnswer; }, uiAlert: (x) => { dialogs.push(['alert', x]); }, uiError: (x) => { dialogs.push(['error', x]); },
    uiP: (...a) => a.join(''), uiEm: (s) => s, uiList: (a) => a.join('|'), uiNote: (s) => s };
  vm.createContext(ctx); vm.runInContext(SRC, ctx);
  return { RS: ctx.window.RunSwitch, calls, dialogs, el };
}
(async () => {
  const s0 = sandbox({ sends: [] }, true); s0.RS.paintHeader();
  t('header: "Log in all" sits next to Start all / Stop all', /data-loginall="1"[^>]*>⏻ Log in all<\/button><button[^>]*data-runsw="all" data-on="1"/.test(s0.el.innerHTML), s0.el.innerHTML);

  const dry = { sends: [{ to: 'Destroyer3', online: true }, { to: 'Nuker30', online: false }, { to: 'Nuker31', online: false }] };
  const btn = { disabled: false, textContent: '' };
  const a = sandbox(dry, true); await a.RS.loginAll(btn); await new Promise(r => setTimeout(r, 10));
  t('click: a dry run of @login to all parties first', a.calls[0] && a.calls[0].cmd === '@login' && a.calls[0].target === 'all' && a.calls[0].dryRun === true);
  const conf = a.dialogs.find(d => d[0] === 'confirm');
  t('it asks first and names only the ones not in the game', conf && /Log in 2 characters/.test(conf[1].title) && conf[1].body.join(' ').includes('Nuker30|Nuker31') && !conf[1].body.join(' ').includes('Destroyer3|'), conf && conf[1]);
  t('OK = @login to all parties with confirm (the server orders and spaces them)', a.calls[1] && a.calls[1].cmd === '@login' && a.calls[1].target === 'all' && a.calls[1].confirm === true && !a.calls[1].dryRun);

  const c = sandbox(dry, false); await c.RS.loginAll({ disabled: false, textContent: '' });
  t('Cancel = nothing is logged in', c.calls.length === 1 && c.calls[0].dryRun === true);
  const e = sandbox({ sends: [{ to: 'Destroyer3', online: true }] }, true); await e.RS.loginAll({ disabled: false, textContent: '' });
  t('everyone in the game = it says so, no login sent', e.calls.length === 1 && e.dialogs.some(d => d[0] === 'alert' && /Everyone is in the game/.test(d[1].title)));

  t('server: @login runs one at a time in party order, leader first', SRV.includes("p.command === '@login' ? 1 : 4") && SRV.includes('LOGINORD.partyOrder(sends'));
  t('server: an account already open in L2Swarm is never opened a 2nd time; logins wait for the login gap', SRV.includes("already open in L2Swarm (") && /await loginSlot\(\);\s+\/\/ LOGINPARTY-2026-11-25: never two logins closer than the login gap/.test(SRV));
  console.log(`loginall: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
