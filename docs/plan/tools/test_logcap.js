// test_logcap.js - LOGCAP-2026-12-03, requirement logs.md R2 (tester Vykaax, report #15: Logs 2.69 GB / 87,089 files with 128 accounts,
// node writing 36 MB/s, announcements.log = 250,000 lines of one character's combat messages, 20 MB intent logs holding lines from 2 months
// ago, his collector 15,000+ files = Logs/handover orders never removed; owner: "I can decrease it so it's only enabled during debug").
// Pure decisions + source checks + a sandbox folder (never the live Logs).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const R = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8');
const LR = require(path.join(R, 'Dashboard', 'logrotate.js'));
let ok = 0, bad = 0; const t = (m, c, x) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 300))); } };
const grab = (name) => { const i = SRC.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0; for (let k = SRC.indexOf('{', i); k < SRC.length; k++) { if (SRC[k] === '{') d++; else if (SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };
const MB = 1048576, DAY = 86400000, now = Date.parse('2026-12-03T12:00:00Z');

// 1) the debug switch: default OFF, on from log_rotate.json or swarm.config.json, the diagnostic logs only through it
const dbg = new Function(grab('debugLogsPure') + '\nreturn debugLogsPure;')();
t('debugLogs: default OFF (no settings / false)', dbg(null, null) === false && dbg({}, {}) === false && dbg({ debugLogs: false }, { debugLogs: false }) === false);
t('debugLogs: on from Scripts/data/log_rotate.json or swarm.config.json', dbg(null, { debugLogs: true }) === true && dbg({ debugLogs: true }, null) === true);
t('debugLogs: re-read at most once a minute (no restart needed), appendDebug writes only when on',
  /function debugLogs\(\) \{\s*if \(now\(\) - LOGDBG\.at < 60000\) return LOGDBG\.on;[\s\S]{0,200}Scripts\\\\data\\\\log_rotate\.json/.test(SRC) && /function appendDebug\(path, text\) \{ if \(!debugLogs\(\)\) return false; return appendShared\(path, text\); \}/.test(SRC));
const debugOnly = [['assist_diag.log', /appendShared\([^\n]{0,40}assist_diag\.log/], ['caster_stats.log', /appendShared\([^\n]{0,40}caster_stats\.log/], ['positional.log', /appendShared\([^\n]{0,40}positional\.log/],
  ['sched_top.log', /appendShared\(SCHED_TOP_LOG/], ['threadpool.log 10 s line', /appendShared\(TPOOL\.log, `[^`]*pool busy=/]];
debugOnly.forEach(([n, rx]) => t(`${n}: written only through appendDebug (debug only)`, !rx.test(SRC)));
t('the diagnostic writers use appendDebug', (SRC.match(/appendDebug\(`\$\{SWARM_ROOT\}\\\\Logs\\\\assist_diag\.log`/g) || []).length === 3 && SRC.includes('appendDebug(`${SWARM_ROOT}\\\\Logs\\\\caster_stats.log`')
  && SRC.includes('appendDebug(`${__DIR__}\\\\Logs\\\\positional.log`') && SRC.includes('appendDebug(SCHED_TOP_LOG,') && /appendDebug\(TPOOL\.log, [^\n]*pool busy=/.test(SRC));

// 2) announcements.log: real announcements + boss lines always, the main leader's other system messages (combat spam) only in debug
const ann = new Function(grab('announceLogWanted') + '\nreturn announceLogWanted;')();
t('announcements: a system combat line (damage / EXP / soulshots) is NOT written by default', ann('system', false, false) === false);
t('announcements: a server announcement and a boss spawn / kill line are always written', ann('announce', false, false) === true && ann('system', true, false) === true);
t('announcements: debug writes every system line', ann('system', false, true) === true);
t('announcements: scanAnnouncement writes through announceLogWanted and still feeds the raid status',
  /if \(announceLogWanted\(src, boss, debugLogs\(\)\)\) appendShared\(SWARM_ROOT \+ '\\\\Logs\\\\announcements\.log'/.test(SRC) && /if \(boss\) raidStatusSet\(m\[1\]\.trim\(\)/.test(SRC)
  && !/\n  appendShared\(SWARM_ROOT \+ '\\\\Logs\\\\announcements\.log'/.test(SRC));

// 3) intent log: one line per assist tick -> a repeat of the same action + detail within a minute is not written again
const iw = new Function(grab('intentLogWanted') + '\nreturn intentLogWanted;')();
{ const m = { key: '', at: 0 };
  const a = iw(m, 'assist', 'Drakos (leader target)', 1000, false), b = iw(m, 'assist', 'Drakos (leader target)', 2000, false), c = iw(m, 'assist', 'Drakos (leader target)', 30000, false);
  const d = iw(m, 'assist', 'Necromancer (leader target)', 31000, false), e = iw(m, 'assist', 'Necromancer (leader target)', 95000, false);
  t('intent: the first line is written, the same again within 60 s is not', a === true && b === false && c === false, { a, b, c });
  t('intent: a new target / detail is written at once; the same after a minute again', d === true && e === true, { d, e });
  const m2 = { key: '', at: 0 }; iw(m2, 'assist', 'X', 1000, false);
  t('intent: debug writes every line', iw(m2, 'assist', 'X', 1500, true) === true); }
t('intent(): state.intent is still set before the filter; intentDone resets it (a result never stands without its start)',
  /state\.intent = \{ action, detail,[^\n]*\n[\s\S]{0,400}if \(!intentLogWanted\(INTENTLOG, action, detail, now\(\), debugLogs\(\)\)\) return;\s*appendShared\(`\$\{SWARM_ROOT\}\\\\Logs\\\\intent_\$\{Me\.Name\}\.log`/.test(SRC)
  && /function intentDone\([\s\S]{0,300}INTENTLOG\.key = '';/.test(SRC) && SRC.indexOf('const INTENTLOG') < SRC.indexOf('function intent('));

// 4) state files the bot reads back are never gated (they are written with WriteAllText, never through appendDebug)
t('state files are never written through appendDebug', !/appendDebug\([^\n]{0,80}\.json/.test(SRC) && !/appendDebug\([^\n]{0,80}(intent_|dungeon|swarm_buffs|trade|handover|raid_)/.test(SRC));

// 5) Dashboard/logrotate.js: smaller caps, per-character cap, old-default migration, 30 min rounds
const C = LR.cfgFrom({});
t('logrotate defaults: 5 MB -> keep 2, per-character 2 -> keep 1, archives 3 days, every 30 min, hand-overs 10 days (owner OK 2026-12-03), debugLogs off',
  C.maxMb === 5 && C.keepMb === 2 && C.charMaxMb === 2 && C.charKeepMb === 1 && C.archiveDays === 3 && C.everyMin === 30 && C.handoverDays === 10 && C.debugLogs === false, C);
const O = LR.cfgFrom({ on: true, maxMb: 20, keepMb: 5, archiveDays: 14, htmlDays: 3 });
t('logrotate: an old settings file with the OLD defaults (20/5/14, no v) gets the new caps', O.maxMb === 5 && O.keepMb === 2 && O.archiveDays === 3 && O.on === true, O);
const U = LR.cfgFrom({ v: 2, maxMb: 50, keepMb: 10, debugLogs: true, handoverDays: 0 });
t('logrotate: an owner value (v 2) is kept; handoverDays 0 = off; debugLogs read', U.maxMb === 50 && U.keepMb === 10 && U.debugLogs === true && U.handoverDays === 0, U);
t('logrotate: handoverDays never below 8 (a parked crafter hand-in waits up to 7 days)', LR.cfgFrom({ handoverDays: 2 }).handoverDays === 8);
const d = LR.decide([{ name: 'intent_Vykaax.log', size: 3 * MB, mtimeMs: now, dir: '' }, { name: 'dungeon.log', size: 3 * MB, mtimeMs: now, dir: '' },
  { name: 'dungeon2.log', size: 6 * MB, mtimeMs: now, dir: '' }, { name: 'swarm_state_Vykaax.json', size: 99 * MB, mtimeMs: 0, dir: '' }, { name: 'LOG.log', size: 99 * MB, mtimeMs: 0, dir: '' }], C, now);
t('logrotate: a 3 MB per-character intent log is cut (2 MB cap), a 3 MB shared log not (5 MB cap), a 6 MB one is', d.cut.includes('intent_Vykaax.log') && !d.cut.includes('dungeon.log') && d.cut.includes('dungeon2.log'), d.cut);
t('logrotate: state json and KEEP logs still never cut', !d.cut.includes('swarm_state_Vykaax.json') && !d.cut.includes('LOG.log'), d.cut);
const LRSRC = fs.readFileSync(path.join(R, 'Dashboard', 'logrotate.js'), 'utf8');
t('logrotate: a per-character log keeps charKeepMb, the round runs every everyMin minutes',
  LRSRC.includes('cutOne(LOGS, n, Math.floor((charLog(n) ? cfg.charKeepMb : cfg.keepMb) * 1048576), now)') && /if \(Date\.now\(\) - last < m \* 60000\) return;/.test(LRSRC) && !LRSRC.includes('6 * 3600000'));

// 6) Logs/handover: old order files pruned, active / pending kept (the collector's 15,000 files)
const hf = [{ name: 'hme0hfbag8bd1.json', mtimeMs: now - 12 * DAY }, { name: 'hme0hfbag8bd1_xCollector.json', mtimeMs: now - 12 * DAY }, { name: 'hme0hfbag8bd1_Mule1.json', mtimeMs: now - 12 * DAY },
  { name: 'hnew000001.json', mtimeMs: now - 2 * DAY }, { name: 'hnew000001_xCollector.json', mtimeMs: now - 2 * DAY },
  { name: '_active_xCollector.json', mtimeMs: now - 40 * DAY }, { name: '_pending_Mule2.json', mtimeMs: now - 40 * DAY },
  { name: 'crinabc123.json', mtimeMs: now - 20 * DAY }, { name: 'crinabc123_Mule2.json', mtimeMs: now - 20 * DAY }, { name: 'notes.txt', mtimeMs: now - 90 * DAY }];
const H10 = LR.cfgFrom({ v: 2, handoverDays: 10 });   // the pruning as it works once the owner switches it on (default 0 = off)
t('handover: the default prunes (owner OK 2026-12-03) - same result as handoverDays 10', JSON.stringify(LR.decideHandover(hf, ['crinabc123'], C, now)) === JSON.stringify(LR.decideHandover(hf, ['crinabc123'], H10, now)));
const del = LR.decideHandover(hf, ['crinabc123'], H10, now);
t('handover: order files older than 10 days are deleted (order + giver + receiver)', ['hme0hfbag8bd1.json', 'hme0hfbag8bd1_xCollector.json', 'hme0hfbag8bd1_Mule1.json'].every(n => del.includes(n)), del);
t('handover: newer orders, _active_ / _pending_ files, orders a _pending_ file lists and non-json files are kept',
  !del.some(n => /^hnew|^_active_|^_pending_|^crinabc123|notes\.txt/.test(n)), del);
t('handover: off with handoverDays 0', LR.decideHandover(hf, [], U, now).length === 0);
// sandbox: pendingHandoverIds reads _pending_ files (swarm.js crinPendWrite format); an unreadable one makes run() skip the folder
{ const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logcap_'));
  fs.writeFileSync(path.join(dir, '_pending_Mule2.json'), JSON.stringify({ name: 'Mule2', ids: [{ id: 'crinabc123', at: now }] }));
  const ids = LR.pendingHandoverIds(dir);
  fs.writeFileSync(path.join(dir, '_pending_Bad.json'), '{ broken');
  const ids2 = LR.pendingHandoverIds(dir);
  t('handover: the pending ids come from _pending_<name>.json { ids: [{ id }] }; a broken one is flagged', ids.length === 1 && ids[0] === 'crinabc123' && ids2.includes('\u0000unreadable'), { ids, ids2 });
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
t('handover: run() skips the folder when a _pending_ file is unreadable', LRSRC.includes("if (!pend.includes('\\u0000unreadable')) {"));
t('swarm.js still writes the _pending_ file in the format the pruner reads', /function crinPendWrite\(list\)[^\n]*File\.WriteAllText\(crinPendFile\(\), JSON\.stringify\(\{ name: Me\.Name, ids: list \}\)\)/.test(SRC) && SRC.includes('function crinPendFile() { return `${HOV_DIR}\\\\_pending_${Me.Name}.json`; }'));
t('swarm.js: a parked hand-in still gives up after 7 days (the pruner keeps 10)', /const CRY_PEND_MAX = 7 \* 24 \* 3600000;/.test(SRC) && LR.cfgFrom({ handoverDays: 1 }).handoverDays * 24 > 7 * 24);

console.log(`logcap: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
