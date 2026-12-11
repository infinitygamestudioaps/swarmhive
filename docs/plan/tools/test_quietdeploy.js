// QUIETDEPLOY-2026-12-10 guard (safety.md S6; WORKPLAN P0.6; memory 2026-11-25: Spoiler11 died 17 s after a deploy reloaded his script in a fight).
// Every deploy, L2Swarm restart (tester updater) and dashboard restart waits for a quiet moment: nobody in combat (any HP), escaping, in a raid /
// mission, or walking a dungeon room by room; raid / Kamaloka live files count too. A PC really out of memory goes on (memwatch.md R1).
// Runs quiet_gate.ps1's functions through PowerShell on made-up state files in a temp folder (never the real Logs, never the game).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const T = __dirname, ROOT = path.resolve(T, '..', '..', '..');
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== undefined ? ' — ' + x : '')); } };
const rd = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const ps = (cmd) => { const p = cp.spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd], { encoding: 'utf8', timeout: 90000, windowsHide: true }); return String(p.stdout || '').trim() + (p.stderr && p.stderr.trim() ? ' ERR ' + p.stderr.trim() : ''); };
const G = path.join(T, 'quiet_gate.ps1');

console.log('A) QuietWhy: what counts as busy');
const iso = (agoS) => new Date(Date.now() - agoS * 1000).toISOString();
const cases = [
  ['Fight100', { hp: 100, combat: true }, 'fighting at 100 % HP'],
  ['Fight30', { hp: 30, combat: true }, 'fighting at 30 % HP'],
  ['Idle', { hp: 100, combat: false, mode: 'autolevel' }, ''],
  ['Dead', { hp: 0, combat: true, dead: true }, ''],
  ['Escape', { hp: 60, combat: false, escape: { on: true, phase: 'run' } }, 'escaping from a fight'],
  ['EscapeOver', { hp: 90, combat: false, escape: { on: false, phase: 'done' } }, ''],
  ['Raid', { hp: 100, combat: false, mode: 'raid' }, 'in a raid'],
  ['Mission', { hp: 100, combat: false, mode: 'mission' }, 'in a mission'],
  ['DunWalk', { hp: 100, combat: false, route: { dungeon: 'Forge of the Gods', at: iso(20) } }, 'walking Forge of the Gods room by room'],
  ['DunOld', { hp: 100, combat: false, route: { dungeon: 'Forge of the Gods', at: iso(600) } }, ''],
  ['TownRoute', { hp: 100, combat: false, route: { kind: 'follow', at: iso(5) } }, ''],
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quietgate_')), cf = path.join(tmp, 'c.json');
fs.writeFileSync(cf, JSON.stringify(cases.map(c => Object.assign({ name: c[0] }, c[1]))));
const out = ps(`. '${G}'; $c = Get-Content '${cf}' -Raw | ConvertFrom-Json; ($c | ForEach-Object { $_.name + '=' + (QuietWhy $_) }) -join ';'`);
const got = {}; out.split(';').forEach(s => { const i = s.indexOf('='); if (i > 0) got[s.slice(0, i)] = s.slice(i + 1); });
for (const [n, , want] of cases) ok(got[n] === want, `${n}: ${want || 'quiet'}`, got[n] === undefined ? out : got[n]);

console.log('B) QuietBusy over a Logs folder: fresh states count, old states and finished raids do not');
const L = path.join(tmp, 'Logs'); fs.mkdirSync(L);
const wr = (f, o, ageMin) => { const p = path.join(L, f); fs.writeFileSync(p, JSON.stringify(o)); if (ageMin) { const t = new Date(Date.now() - ageMin * 60000); fs.utimesSync(p, t, t); } };
wr('swarm_state_Quiet.json', { name: 'Quiet', hp: 100, combat: false });
wr('swarm_state_OldFight.json', { name: 'OldFight', hp: 50, combat: true }, 10);      // not written for 10 min: logged out / stale
const busy0 = ps(`. '${G}'; (QuietBusy '${tmp}').Count`);
ok(busy0 === '0', 'only a quiet character and a 10-min-old state: quiet', busy0);
wr('raid_live_Destroyer3.json', { phase: 'done', updatedAt: new Date().toISOString() });
ok(ps(`. '${G}'; (QuietBusy '${tmp}').Count`) === '0', 'a finished raid live file: quiet');
wr('raid_live_Destroyer3.json', { phase: 'fight', updatedAt: new Date().toISOString() });
const b1 = ps(`. '${G}'; (QuietBusy '${tmp}') -join '|'`);
ok(/raid_live_Destroyer3 live/.test(b1), 'a raid in progress: busy', b1);
wr('raid_live_Destroyer3.json', { phase: 'done', updatedAt: new Date().toISOString() });
wr('swarm_state_Spoiler11.json', { name: 'Spoiler11', hp: 65, combat: true });
const b2 = ps(`. '${G}'; (QuietBusy '${tmp}') -join '|'`);
ok(b2 === 'Spoiler11: fighting at 65 % HP', 'Spoiler11 in a fight: busy, named', b2);
const w = ps(`. '${G}'; WaitQuiet '${tmp}' 0 $null`);
ok(w === 'timeout', 'WaitQuiet with 0 min while Spoiler11 fights: timeout (nothing deployed)', w);
const wm = ps(`. '${G}'; $QuietMinFreeMB = 99999999; WaitQuiet '${tmp}' 5 $null`);
ok(wm === 'memory', 'the PC out of memory: goes on at once (memwatch.md R1)', wm);
fs.unlinkSync(path.join(L, 'swarm_state_Spoiler11.json'));
ok(ps(`. '${G}'; WaitQuiet '${tmp}' 5 $null`) === 'quiet', 'nobody busy: quiet at once');
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { }

console.log('C) every restart path uses the gate');
const DS = rd('docs', 'plan', 'tools', 'deploy_swarm.ps1'), DF = rd('docs', 'plan', 'tools', 'deploy_fight.ps1');
ok(/function DeployFightWhy\(\$s\) \{ return \(QuietWhy \$s\) \}/.test(DF) && /\. "\$PSScriptRoot\\quiet_gate\.ps1"/.test(DF), 'deploy (owner install): its busy list uses QuietWhy for every live state');
ok(/\$q = WaitQuiet \$root 30 /.test(DS) && DS.indexOf('$q = WaitQuiet $root 30') < DS.indexOf('clean_update.ps1" -Action stop') && /if \(\$q -eq 'timeout'\) \{ Log 'ABORT: no quiet moment in 30 min/.test(DS),
  'deploy (package install): waits for a quiet moment BEFORE closing L2Swarm; none in 30 min = nothing deployed');
// PKGPATH-2026-12-11: the owner tree keeps the updater in release/src; the package ships the same file at its root (release_build 'src:' tree)
const UP = fs.existsSync(path.join(ROOT, 'release', 'src', 'update.ps1')) ? rd('release', 'src', 'update.ps1') : rd('update.ps1');
ok(/\[switch\]\$NoWait\)/.test(UP) && /\$q = WaitQuiet \$root 30 /.test(UP) && UP.indexOf('$q = WaitQuiet $root 30') < UP.indexOf("Say 'closing L2Swarm so every file can be replaced"),
  'tester updater: waits for a quiet moment before it closes L2Swarm (-NoWait skips)');
const DR = rd('docs', 'plan', 'tools', 'dashrestart.ps1');
ok(/foreach \(\$b in \(QuietBusy \$root\)\) \{ if \("\$b"\)/.test(DR) && !/Set-Location C:\\L2Swarm/.test(DR), 'dashboard restart: waits for QuietBusy too (and runs in its own install folder, not the old C:\\L2Swarm)');
// QUIETEMPTY-2026-12-10: QuietBusy returns ONE object (return ,$busy); wrapping it in @(...) made an empty list a nameless busy entry and the
// restart waited forever ("waiting, live: " with nothing running, 17:17)
ok(/return ,\$busy/.test(rd('docs', 'plan', 'tools', 'quiet_gate.ps1')) && !/@\(QuietBusy/.test(DR), 'dashboard restart: an empty QuietBusy list is NOT a busy entry (no @(QuietBusy ...) wrapper)');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
