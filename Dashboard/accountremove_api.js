// ACCREMOVE-2026-12-10 (WORKPLAN P4.4, Discord #32: "How to delete accounts/characters in Hive" - a UI remove would help).
// "Remove from Hive" = the account stops being run by Hive: swarm.config.json enabled false + autoStart false + removedAt, and the live
// account is logged out of L2Swarm (close_account). Nothing is deleted: the L2Swarm settings file (Settings/<config>.xml, its encrypted
// password), the game character and every item stay; "Add back" switches it on again (auto-start stays off until the owner ticks it).
// The game character itself is never deleted from here (permanent, the player's own call in the game client).
// API: GET /api/account/removed -> { removed: [ { login, character, config, party, removedAt } ] }
//      POST /api/account/remove { login, confirm: true } | POST /api/account/restore { login }
const fs = require('fs'), path = require('path');

// ACCREMOVE-PURE-BEGIN
/** the config object after removing / restoring one login; { cfg, entry, error } (pure, never touches files) */
function applyAccountChange(cfg, login, action, nowIso) {
  if (!cfg || !Array.isArray(cfg.accounts)) return { error: 'swarm.config.json has no accounts list' };
  const L = String(login || '').trim().toLowerCase();
  if (!/^[a-z0-9_.-]{2,40}$/i.test(L)) return { error: 'login required' };
  const i = cfg.accounts.findIndex(a => a && String(a.login || '').toLowerCase() === L);
  if (i < 0) return { error: `no account with login ${login} in swarm.config.json` };
  const out = Object.assign({}, cfg, { accounts: cfg.accounts.slice() }), a = Object.assign({}, cfg.accounts[i]);
  if (action === 'remove') {
    if (a.enabled === false && a.removedAt) return { error: `${a.login} is already removed from Hive` };
    if (cfg.mainLeader && a.character && String(cfg.mainLeader).toLowerCase() === String(a.character).toLowerCase()) return { error: `${a.character} is the main leader in swarm.config.json - pick another main leader first` };
    a.enabled = false; a.autoStart = false; a.removedAt = nowIso;
  } else if (action === 'restore') {
    if (a.enabled !== false) return { error: `${a.login} is already in Hive` };
    a.enabled = true; delete a.removedAt;                     // auto-start stays off: the owner ticks it again
  } else return { error: 'action must be remove or restore' };
  out.accounts[i] = a;
  return { cfg: out, entry: a };
}
/** the removed list for the page (no password fields ever) */
function removedList(cfg) {
  return ((cfg && cfg.accounts) || []).filter(a => a && a.enabled === false)
    .map(a => ({ login: a.login, character: a.character || '', config: a.config || '', party: a.party || '', removedAt: a.removedAt || '' }));
}
// ACCREMOVE-PURE-END

const cfgFile = (ctx) => ctx.CONFIG_FILE || path.join(ctx.ROOT, 'swarm.config.json');
function readCfg(ctx) { const raw = fs.readFileSync(cfgFile(ctx), 'utf8'); return { raw, cfg: JSON.parse(raw.replace(/^﻿/, '')) }; }
function writeCfg(ctx, raw, cfg) {
  const F = cfgFile(ctx), H = path.join(ctx.SETTINGS || path.join(ctx.ROOT, 'Settings'), 'backup', 'swarm_config_history');
  fs.mkdirSync(H, { recursive: true });
  fs.writeFileSync(path.join(H, 'swarm.config.' + new Date().toISOString().replace(/[:.]/g, '-') + '.accremove.json'), raw);
  const bom = raw.charCodeAt(0) === 0xFEFF, NL = /\r\n/.test(raw) ? '\r\n' : '\n';
  const txt = (bom ? '﻿' : '') + JSON.stringify(cfg, null, 2).replace(/\n/g, NL) + NL;
  JSON.parse(txt.replace(/^﻿/, ''));
  const tmp = F + '.accremove.tmp'; fs.writeFileSync(tmp, txt, 'utf8'); fs.renameSync(tmp, F);
}
function logLine(ctx, s) { try { fs.appendFileSync(path.join(ctx.LOGS, 'accounts.log'), `${new Date().toISOString()} ${s}\n`); } catch (e) { } }
function readBody(req, max) {
  return new Promise((resolve, reject) => { let d = ''; req.on('data', c => { d += c; if (d.length > max) { reject(new Error('too big')); req.destroy(); } }); req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(e); } }); req.on('error', reject); });
}

async function handle(req, res, url, ctx) {
  const p = url.pathname;
  if (p !== '/api/account/removed' && p !== '/api/account/remove' && p !== '/api/account/restore') return false;
  if (!ctx.allowed(req, url)) { ctx.send(res, 401, 'text/plain; charset=utf-8', 'Access denied'); return true; }
  try {
    if (p === '/api/account/removed') { ctx.json(res, 200, { removed: removedList(readCfg(ctx).cfg) }); return true; }
    if (req.method !== 'POST') { ctx.json(res, 405, { error: 'POST' }); return true; }
    const b = await readBody(req, 4000), action = p.endsWith('/remove') ? 'remove' : 'restore';
    if (action === 'remove' && b.confirm !== true) { ctx.json(res, 400, { error: 'confirm: true required' }); return true; }
    const { raw, cfg } = readCfg(ctx), r = applyAccountChange(cfg, b.login, action, new Date().toISOString());
    if (r.error) { ctx.json(res, 400, { error: r.error }); return true; }
    writeCfg(ctx, raw, r.cfg);
    let closed = null;
    if (action === 'remove' && ctx.mcpCall) {
      try { await ctx.mcpCall('close_account', { account_name: r.entry.login }); closed = true; } catch (e) { closed = String(e && e.message || e).slice(0, 160); }
    }
    try { if (ctx.reloadCfg) ctx.reloadCfg(); } catch (e) { }
    logLine(ctx, `${action} ${r.entry.login} (${r.entry.character || '-'})${closed === null ? '' : closed === true ? ' - logged out of L2Swarm' : ' - logout: ' + closed}`);
    ctx.json(res, 200, { ok: true, action, login: r.entry.login, character: r.entry.character || '', closed });
  } catch (e) { ctx.json(res, 500, { error: String(e.message || e).slice(0, 300) }); }
  return true;
}
module.exports = { handle, applyAccountChange, removedList };
