// ACCREMOVE-2026-12-10 (pages.md #/accounts, WORKPLAN P4.4, Discord #32): Remove from Hive / Add back.
// Pure rules + the API on a temporary swarm.config.json with a stub MCP (never the real config, never the game) + the page wiring.
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..', '..', '..');
const AR = require(path.join(ROOT, 'Dashboard', 'accountremove_api.js'));
let pass = 0, fail = 0;
const t = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' - ' + JSON.stringify(x) : '')); } };

const CFG = { mainLeader: 'Tank1', accounts: [
  { login: 'mylogin1', character: 'Tank1', config: 'Tank1.xml', autoStart: true, enabled: true },
  { login: 'mylogin2', character: 'Bishop1', config: 'Bishop1.xml', autoStart: true, enabled: true },
  { login: 'mylogin3', character: 'Destroyer1', config: 'Destroyer1.xml', autoStart: false, enabled: false } ] };

// pure
let r = AR.applyAccountChange(CFG, 'mylogin2', 'remove', '2026-12-10T20:00:00Z');
t('remove: enabled + autoStart off, removedAt set', r.entry && r.entry.enabled === false && r.entry.autoStart === false && r.entry.removedAt === '2026-12-10T20:00:00Z');
t('remove: the input object is not changed', CFG.accounts[1].enabled === true && CFG.accounts[1].autoStart === true);
t('remove: other accounts untouched, nothing deleted', r.cfg.accounts.length === 3 && r.cfg.accounts[0] === CFG.accounts[0] && r.cfg.accounts[1].config === 'Bishop1.xml');
t('remove: case-insensitive login', !AR.applyAccountChange(CFG, 'Mylogin2', 'remove', 'x').error);
t('remove: the main leader is refused', /main leader/.test(AR.applyAccountChange(CFG, 'mylogin1', 'remove', 'x').error || ''));
t('remove: unknown login refused', /no account/.test(AR.applyAccountChange(CFG, 'nope', 'remove', 'x').error || ''));
t('remove: bad login refused', !!AR.applyAccountChange(CFG, '', 'remove', 'x').error);
const r2 = AR.applyAccountChange(r.cfg, 'mylogin2', 'restore');
t('restore: enabled again, removedAt gone, auto-start stays off', r2.entry.enabled === true && !('removedAt' in r2.entry) && r2.entry.autoStart === false);
t('restore: an account Hive already runs is refused', /already in Hive/.test(AR.applyAccountChange(CFG, 'mylogin2', 'restore').error || ''));
t('removed list: only switched-off accounts, no password field', JSON.stringify(AR.removedList(r.cfg).map(a => a.login)) === '["mylogin2","mylogin3"]' && !/password/i.test(JSON.stringify(AR.removedList(r.cfg))));

// API on a temp config
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'accremove-')), F = path.join(dir, 'swarm.config.json');
  fs.mkdirSync(path.join(dir, 'Logs')); fs.mkdirSync(path.join(dir, 'Settings'));
  fs.writeFileSync(F, '﻿' + JSON.stringify(CFG, null, 2).replace(/\n/g, '\r\n') + '\r\n');
  const calls = [];
  const ctx = { ROOT: dir, LOGS: path.join(dir, 'Logs'), SETTINGS: path.join(dir, 'Settings'), CONFIG_FILE: F, allowed: () => true,
    json: (res, code, o) => { res.code = code; res.body = o; }, send: (res, code) => { res.code = code; }, mcpCall: async (tool, a) => { calls.push([tool, a]); return {}; } };
  const call = async (method, p, body) => {
    const { Readable } = require('stream'); const req = Readable.from(body ? [JSON.stringify(body)] : []); req.method = method; const res = {};
    const handled = await AR.handle(req, res, new URL('http://x' + p), ctx); return Object.assign(res, { handled });
  };
  t('other paths are not handled', (await call('GET', '/api/addaccount')).handled === false);
  t('remove without confirm is refused', (await call('POST', '/api/account/remove', { login: 'mylogin2' })).code === 400);
  const a = await call('POST', '/api/account/remove', { login: 'mylogin2', confirm: true });
  const after = JSON.parse(fs.readFileSync(F, 'utf8').replace(/^﻿/, ''));
  t('remove: 200 + the file says enabled false', a.code === 200 && after.accounts[1].enabled === false && after.accounts[1].autoStart === false, a.body);
  t('remove: the file keeps BOM + CRLF', fs.readFileSync(F, 'utf8').charCodeAt(0) === 0xFEFF && /\r\n/.test(fs.readFileSync(F, 'utf8')));
  t('remove: the live account is logged out of L2Swarm (close_account)', calls.length === 1 && calls[0][0] === 'close_account' && calls[0][1].account_name === 'mylogin2' && a.body.closed === true);
  t('remove: a backup of the old config', fs.readdirSync(path.join(dir, 'Settings', 'backup', 'swarm_config_history')).some(f => /accremove/.test(f)));
  t('remove: logged in Logs/accounts.log', /remove mylogin2 \(Bishop1\)/.test(fs.readFileSync(path.join(dir, 'Logs', 'accounts.log'), 'utf8')));
  const g = await call('GET', '/api/account/removed');
  t('GET removed lists it', g.code === 200 && g.body.removed.some(x => x.login === 'mylogin2'));
  const b = await call('POST', '/api/account/restore', { login: 'mylogin2' });
  t('restore: 200, enabled again, no second logout', b.code === 200 && JSON.parse(fs.readFileSync(F, 'utf8').replace(/^﻿/, '')).accounts[1].enabled === true && calls.length === 1);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { }

  // wiring
  const SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), IX = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8');
  t('server.js routes to accountremove_api', /optRequire\('\.\/accountremove_api'\)/.test(SV));
  t('server.js marks rows inHive from swarm.config.json', /inHive: !off\.has\(tag\('Name'\)\.toLowerCase\(\)\)/.test(SV));
  t('page: Remove… per row (danger confirm, says nothing is deleted)', /data-accremove="\$\{esc\(a\.login\)\}"/.test(IX) && /danger: true,\s*body: \[uiP\('Hive stops running this account/.test(IX) && /Nothing is deleted/.test(IX));
  t('page: Add back for removed rows + the Removed from Hive list', /a\.inHive === false \? `<button class="btn-sm" data-accrestore/.test(IX) && /id="accRemovedBox"/.test(IX));
  t('the page never offers to delete the game character', !/data-accdelete|delete (the )?character/i.test(IX.slice(IX.indexOf('ACCREMOVE-2026-12-10'), IX.indexOf('ACCREMOVE-2026-12-10') + 3000)));
  console.log(`\naccremove: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
