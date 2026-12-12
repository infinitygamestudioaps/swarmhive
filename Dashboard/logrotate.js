'use strict';
// LOGROTATE-2026-11-04 (owner: YES to an automatic log rotation - our Logs folder was 3.7 GB / 4983 files; tester Vykaax 4.7 GB asked if
// deleting Logs is safe). Runs from Dashboard/server.js at start and every 6 h (public package too).
//   * STATE files are never touched: only top-level Logs/*.log text files (cut) and old dialog page dumps (*.html, deleted) are handled -
//     every other file (json state, folders walkpaths / geopath / brain_cache / orders / handover / itemjobs / raid_reports / cmd ...) is left alone.
//   * a *.log above maxMb is cut to its newest keepMb (whole lines, temp file + rename = atomic); the cut-off older part is gzip'ed to
//     Logs/archive/<name>.<YYYY-MM-DD>.log.gz; a file another process holds (rename refused) is skipped and retried next round.
//   * KEEP_LOG: history logs other code reads IN FULL (raid history, ledger, loot) are never cut. TAIL_LOG: logs read back only for their
//     newest lines (cut is safe). docs/plan/tools/test_logrotate.js fails when code reads a Logs/*.log that is in neither list.
//   * archives older than archiveDays and dialog page dumps older than htmlDays are deleted (KEEP_HTML pages are kept: a tool reads them).
//   * never anything outside Logs/. Settings: Scripts/data/log_rotate.json { on, maxMb, keepMb, archiveDays, htmlDays }.
//   GET /api/logrotate (key checked inside): { last: { at, freedMb, totalMb, cut, deleted, skipped } }
// LOGCAP-2026-12-03 (tester Vykaax, report #15: Logs 2.69 GB / 87,089 files with 128 accounts; 20 MB intent logs holding lines from 2 months
// ago; his collector alone 15,000+ files; owner: "I can decrease it so it's only enabled during debug"):
//   * smaller caps: a Logs/*.log above maxMb (5) keeps its newest keepMb (2); a per-character log (CHAR_LOG: intent_<Name>.log ...) above
//     charMaxMb (2) keeps its newest charKeepMb (1) - 128 characters x 20 MB intent logs were ~2.5 GB. Archives are kept archiveDays (3).
//   * an old settings file that still holds the OLD defaults (20 / 5 / 14 days, no "v": 2) is read as the new defaults (OLD_DEF).
//   * runs every everyMin (30) minutes instead of every 6 h (a 5 MB cap checked 4x a day let a busy log reach 20+ MB in between).
//   * Logs/handover/ (the 15k files: every hand-over writes <id>.json + <id>_<giver>.json + <id>_<receiver>.json and nothing ever removed
//     them): order files older than handoverDays (10; a parked crafter hand-in waits at most 7 days) are deleted; _active_ / _pending_ files
//     and every order a _pending_ file still lists are kept. handoverDays 0 = off. (docs/requirements/logs.md R2)
//   * the debug-only switch for the diagnostic logs themselves is `debugLogs` in this same settings file (read by swarm.js, LOGCAP).
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const DEF = { v: 2, on: true, maxMb: 5, keepMb: 2, charMaxMb: 2, charKeepMb: 1, archiveDays: 3, htmlDays: 3, everyMin: 30, handoverDays: 10, debugLogs: false };   // owner OK 2026-12-03 ("Yes"): hand-over pruning on, 10 days (logs.md R2)
const OLD_DEF = { maxMb: 20, keepMb: 5, archiveDays: 14 };   // LOGCAP: the defaults every install's log_rotate.json was written with
// per-character logs (one file per character: 128 accounts = 128 files) get the smaller charMaxMb cap
const CHAR_LOG = [/^(intent|swarm_chat|xfer|viewsample|xmlfix)_.+\.log$/];
// read IN FULL by code (raid_log.js history, the bank ledger, loot pages, L2Swarm's own LOG.log which L2Swarm rotates itself) - never cut
const KEEP_LOG = [/^LOG\.log$/i, /^zaken_runs\.log$/ /* INSTLIVE-2026-12-12: one line per Zaken run, the zaken page history */, /^deaths\.log$/ /* DEATHCOST-2026-12-10 (safety.md S1): one line per death, kept */, /^accounts\.log$/ /* ACCREMOVE-2026-12-10: Remove from Hive / Add back, a few lines a year */,/^raid_(seen|loot|respawn|heals|dmg_raw)\.log$/, /^raidcircuit\.log$/, /^crafter_ledger.*\.log$/, /^loot_.*\.log$/,
  /^l2day_rewards\.log$/, /^enchant\.log$/, /^gear_upgrades\.log$/, /^pshop_buys\.log$/, /^purse\.log$/, /^transfer\.log$/, /^soul\.log$/];
// read back only for their newest lines (tails, timelines, status) - a cut keeps what they need
const TAIL_LOG = [/^intent_.+\.log$/, /^rift\.log$/ /* INSTLIVE-2026-12-12: rooms + fragment farming, the rift page reads its tail */, /^swarm_chat_.+\.log$/, /^xfer_.+\.log$/, /^viewsample_.+\.log$/, /^xmlfix_.+\.log$/,
  /^(academy|alts|autofund|brain|brain_host|clan|client_mode|combatprofile|craftmake|daily|dashboard_commands|dashboard_perf|dashboard_restart|dataservice|dawn|deploy_swarm|dispatch|engine_switch|floor_maps|handover|itemjobs|kamaloka|l2swarm_ctl|loot_kept|memwatch|mob_ignore|nav_atlas_runs|orders|polyedit|questplan_edits|supervisor|swarm_buffs|swarm_errors|whauto|whtake|whsell|trade|warnings|vitality|v8gc|toi_scout|town_landings_new|agent_perf|announcements|assist_diag|spoil|positional|tactics|raid_heals_dbg|dialog|letters|teamwatch_.+)\.log$/];
const KEEP_HTML = [/^clan_page_/];   // docs/plan/tools/clan_ranks.js reads the newest clan_page_levelup_*.html

const keepLog = (n) => KEEP_LOG.some(r => r.test(n));
const tailLog = (n) => TAIL_LOG.some(r => r.test(n));
const charLog = (n) => CHAR_LOG.some(r => r.test(n));
/** pure (LOGCAP): the settings file's object -> the effective settings (old-default values read as the new defaults) */
function cfgFrom(j) {
  j = Object.assign({}, j || {});
  if (!(Number(j.v) >= 2)) Object.keys(OLD_DEF).forEach(k => { if (Number(j[k]) === OLD_DEF[k]) delete j[k]; });
  const o = Object.assign({}, DEF, j);
  ['maxMb', 'keepMb', 'charMaxMb', 'charKeepMb', 'archiveDays', 'htmlDays', 'everyMin'].forEach(k => { o[k] = Math.max(1, Number(o[k]) || DEF[k]); });
  o.handoverDays = Math.max(0, Number(o.handoverDays) >= 0 ? Number(o.handoverDays) : DEF.handoverDays);
  if (o.handoverDays > 0 && o.handoverDays < 8) o.handoverDays = 8;                       // a parked crafter hand-in may wait 7 days
  if (o.keepMb >= o.maxMb) o.keepMb = Math.max(1, Math.floor(o.maxMb / 4));
  if (o.charMaxMb > o.maxMb) o.charMaxMb = o.maxMb;
  if (o.charKeepMb >= o.charMaxMb) o.charKeepMb = Math.max(0.5, o.charMaxMb / 2);
  o.debugLogs = o.debugLogs === true;
  return o;
}
function cfgOf(DATA) {
  let j = {}; try { j = JSON.parse(fs.readFileSync(path.join(DATA, 'log_rotate.json'), 'utf8').replace(/^﻿/, '')) || {}; } catch (e) { }
  return cfgFrom(j);
}
/** pure: files = [{ name, size, mtimeMs, dir: '' | 'archive' }] -> { cut: [names], delHtml: [names], delArchive: [names] } */
function decide(files, cfg, nowMs) {
  const MB = 1048576, out = { cut: [], delHtml: [], delArchive: [] };
  (files || []).forEach(f => {
    if (!f || !f.name) return;
    if (f.dir === 'archive') { if (/\.log\.gz$/.test(f.name) && nowMs - f.mtimeMs > cfg.archiveDays * 86400000) out.delArchive.push(f.name); return; }
    if (f.dir) return;                                                                     // never inside other folders
    if (/\.log$/i.test(f.name)) { if (!keepLog(f.name) && f.size > (charLog(f.name) ? (cfg.charMaxMb || cfg.maxMb) : cfg.maxMb) * MB) out.cut.push(f.name); return; }
    if (/\.html?$/i.test(f.name)) { if (!KEEP_HTML.some(r => r.test(f.name)) && nowMs - f.mtimeMs > cfg.htmlDays * 86400000) out.delHtml.push(f.name); }
  });
  return out;
}
/** pure (LOGCAP): Logs/handover files [{ name, mtimeMs }] + the order ids _pending_ files still list -> names to delete. Kept: _active_ /
 *  _pending_ files, anything not a .json, anything newer than handoverDays, every file of a pending order (<id>.json, <id>_<name>.json). */
function decideHandover(files, pendingIds, cfg, nowMs) {
  const days = Number(cfg && cfg.handoverDays) || 0; if (days <= 0) return [];
  const ids = (pendingIds || []).map(String).filter(Boolean);
  return (files || []).filter(f => f && f.name && /\.json$/i.test(f.name) && !/^_(active|pending)_/i.test(f.name) && nowMs - f.mtimeMs > days * 86400000
    && !ids.some(id => f.name === id + '.json' || f.name.indexOf(id + '_') === 0)).map(f => f.name);
}
/** the order ids every Logs/handover/_pending_<name>.json still lists (swarm.js crinPendWrite: { name, ids: [{ id, at }] }) */
function pendingHandoverIds(HDIR) {
  const out = []; let names = []; try { names = fs.readdirSync(HDIR).filter(n => /^_pending_.+\.json$/i.test(n)); } catch (e) { return out; }
  names.forEach(n => { try { const j = JSON.parse(fs.readFileSync(path.join(HDIR, n), 'utf8').replace(/^﻿/, '')); (Array.isArray(j.ids) ? j.ids : []).forEach(p => { if (p && p.id) out.push(String(p.id)); }); } catch (e) { out.push('\u0000unreadable'); } });
  return out;
}
function dirSize(p) { let n = 0; try { for (const e of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, e.name); try { n += e.isDirectory() ? dirSize(q) : fs.statSync(q).size; } catch (x) { } } } catch (e) { } return n; }
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
/** cut one log: gzip the older part to archive/, keep the newest keepBytes (from a line start), temp + rename. -> freed bytes | -1 skipped */
async function cutOne(LOGS, name, keepBytes, nowMs) {
  const f = path.join(LOGS, name), st = fs.statSync(f), size = st.size; if (size <= keepBytes) return 0;
  const start = size - keepBytes, fd = fs.openSync(f, 'r');
  let tail; try { tail = Buffer.alloc(keepBytes); fs.readSync(fd, tail, 0, keepBytes, start); } finally { fs.closeSync(fd); }
  const nl = tail.indexOf(10); if (nl >= 0 && nl < tail.length - 1) tail = tail.subarray(nl + 1);   // whole lines only
  const headEnd = size - tail.length, arch = path.join(LOGS, 'archive'); try { fs.mkdirSync(arch, { recursive: true }); } catch (e) { }
  const gz = path.join(arch, `${name.replace(/\.log$/i, '')}.${day(nowMs)}.log.gz`);
  await new Promise((res, rej) => { const r = fs.createReadStream(f, { start: 0, end: Math.max(0, headEnd - 1) }), z = zlib.createGzip(), w = fs.createWriteStream(gz, { flags: 'a' });
    r.on('error', rej); w.on('error', rej); w.on('finish', res); r.pipe(z).pipe(w); });
  const tmp = f + '.rot_tmp'; fs.writeFileSync(tmp, tail);
  try { fs.renameSync(tmp, f); } catch (e) { try { fs.unlinkSync(tmp); } catch (x) { } return -1; }   // held open by a process: next round
  return headEnd;
}
const RUN = { busy: false, last: null };
async function run(ctx, nowMs) {
  if (RUN.busy) return RUN.last; RUN.busy = true;
  const now = nowMs || Date.now(), LOGS = ctx.LOGS, cfg = cfgOf(ctx.DATA), res = { at: new Date(now).toISOString(), freedMb: 0, cut: [], deleted: 0, skipped: [], totalMb: 0, on: cfg.on };
  try {
    if (!cfg.on) return res;
    const files = []; const push = (dir, base) => { try { fs.readdirSync(base, { withFileTypes: true }).forEach(e => { if (e.isFile()) { try { const s = fs.statSync(path.join(base, e.name)); files.push({ name: e.name, size: s.size, mtimeMs: s.mtimeMs, dir }); } catch (x) { } } }); } catch (e) { } };
    push('', LOGS); push('archive', path.join(LOGS, 'archive'));
    const d = decide(files, cfg, now); let freed = 0;
    for (const n of d.cut) { try { const b = await cutOne(LOGS, n, Math.floor((charLog(n) ? cfg.charKeepMb : cfg.keepMb) * 1048576), now); if (b < 0) res.skipped.push(n); else { freed += b; res.cut.push(n); } } catch (e) { res.skipped.push(n); } }
    d.delHtml.forEach(n => { try { const s = fs.statSync(path.join(LOGS, n)).size; fs.unlinkSync(path.join(LOGS, n)); freed += s; res.deleted++; } catch (e) { } });
    d.delArchive.forEach(n => { try { const p = path.join(LOGS, 'archive', n), s = fs.statSync(p).size; fs.unlinkSync(p); freed += s; res.deleted++; } catch (e) { } });
    // LOGCAP-2026-12-03: old hand-over order files (Logs/handover/<id>*.json); an unreadable _pending_ file = skip the folder this round
    res.handoverDeleted = 0;
    if (cfg.handoverDays > 0) {
      const HDIR = path.join(LOGS, 'handover'), pend = pendingHandoverIds(HDIR);
      if (!pend.includes('\u0000unreadable')) {
        const hf = []; try { fs.readdirSync(HDIR, { withFileTypes: true }).forEach(e => { if (e.isFile()) { try { hf.push({ name: e.name, mtimeMs: fs.statSync(path.join(HDIR, e.name)).mtimeMs }); } catch (x) { } } }); } catch (e) { }
        decideHandover(hf, pend, cfg, now).forEach(n => { try { const p = path.join(HDIR, n), s = fs.statSync(p).size; fs.unlinkSync(p); freed += s; res.deleted++; res.handoverDeleted++; } catch (e) { } });
      }
    }
    res.freedMb = Math.round(freed / 1048576); res.totalMb = Math.round(dirSize(LOGS) / 1048576);
    try { fs.writeFileSync(path.join(LOGS, 'log_rotate_state.json'), JSON.stringify(res, null, 1)); } catch (e) { }
  } finally { RUN.busy = false; RUN.last = res; }
  return res;
}
function start(ctx) {
  setTimeout(() => { run(ctx).catch(() => { }); }, 60000);                  // a minute after the dashboard start
  // LOGCAP-2026-12-03: every everyMin (default 30) minutes instead of every 6 h; the setting is re-read each round
  let last = Date.now();
  setInterval(() => { let m = DEF.everyMin; try { m = cfgOf(ctx.DATA).everyMin; } catch (e) { } if (Date.now() - last < m * 60000) return; last = Date.now(); run(ctx).catch(() => { }); }, 5 * 60000);
}
async function handle(req, res, url, ctx) {
  if (url.pathname !== '/api/logrotate') return false;
  if (!ctx.allowed(req, url)) { ctx.send(res, 401, 'text/plain; charset=utf-8', 'Access denied'); return true; }
  let last = RUN.last; if (!last) { try { last = JSON.parse(fs.readFileSync(path.join(ctx.LOGS, 'log_rotate_state.json'), 'utf8')); } catch (e) { last = null; } }
  ctx.json(res, 200, { ok: true, cfg: cfgOf(ctx.DATA), last }); return true;   // server.js json(res, code, obj)
}
module.exports = { decide, decideHandover, pendingHandoverIds, cutOne, run, start, handle, cfgOf, cfgFrom, keepLog, tailLog, charLog, KEEP_LOG, TAIL_LOG, CHAR_LOG, KEEP_HTML, DEF, OLD_DEF };
