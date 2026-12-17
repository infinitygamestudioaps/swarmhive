// LOGINRUN (engine.md R15, WORKPLAN P7.21): a self-restart of L2Swarm never ends the login run (found 2026-12-16).
// Evidence: Logs/l2swarm_ctl.log 2026-12-16 15:56:13-16:02:28 - "pid 12092 is gone (crash/restart) - this login run stops", then "start: already running".
//   A  LoginRunDecide / LoginRunStartDecide (docs/plan/tools/loginrun_decide.ps1, the REAL PowerShell code) on fixed cases
//   B  wiring in l2swarm_ctl.ps1: the follow function, both pid checks, the "already running" login run, the real-crash stop
// Offline: never runs l2swarm_ctl.ps1, starts no L2Swarm, no task; only a pure-function driver in a temp folder.   Usage: node docs/plan/tools/test_loginrun.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const T = __dirname;
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else fail++; };

// ---------------------------------------------------------------- A. decisions (real PowerShell)
// LoginRunDecide(myPid, alivePids, mcpUp, goneSec)
const run = [
  { n: 'same process', a: [12092, [12092], true, 0], w: 'continue' },
  { n: 'same process, MCP not up yet', a: [12092, [12092], false, 0], w: 'continue' },
  { n: 'pid not remembered, any L2Swarm is mine', a: [0, [8936], true, 0], w: 'continue' },
  { n: 'the 15:56 case: 12092 gone, 8936 running, MCP up', a: [12092, [8936], true, 3], w: 'follow' },
  { n: 'new process, MCP not up yet: wait', a: [12092, [8936], false, 10], w: 'wait' },
  { n: 'new process, MCP never comes up: stop', a: [12092, [8936], false, 120], w: 'stop' },
  { n: 'nothing running 5 s: wait (relaunch gap)', a: [12092, [], false, 5], w: 'wait' },
  { n: 'nothing running 29 s: wait', a: [12092, [], false, 29], w: 'wait' },
  { n: 'nothing running 30 s: a real crash stops the run', a: [12092, [], false, 30], w: 'stop' },
  { n: 'nothing running 60 s: stop', a: [12092, [], false, 60], w: 'stop' },
];
// LoginRunStartDecide(running, mcpUp, openCount, configCount)
const start = [
  { n: 'nothing runs: launch', a: [false, false, 0, 89], w: 'launch' },
  { n: 'the 16:02 case: running, 0 accounts open, 89 switched on: login run', a: [true, true, 0, 89], w: 'login-run' },
  { n: 'running, MCP not up yet', a: [true, false, 0, 89], w: 'wait-mcp' },
  { n: 'running with accounts open: skip', a: [true, true, 12, 89], w: 'skip' },
  { n: 'running, 0 open, nothing switched on / all held back: skip', a: [true, true, 0, 0], w: 'skip' },
];
const ps = v => typeof v === 'boolean' ? (v ? '$true' : '$false') : Array.isArray(v) ? '@(' + v.join(',') + ')' : String(v);
const lines = ['. "' + path.join(T, 'loginrun_decide.ps1') + '"'];
run.forEach((c, i) => lines.push(`Write-Output ("R${i}=" + (LoginRunDecide ${ps(c.a[0])} ${ps(c.a[1])} ${ps(c.a[2])} ${ps(c.a[3])}))`));
start.forEach((c, i) => lines.push(`Write-Output ("S${i}=" + (LoginRunStartDecide ${ps(c.a[0])} ${ps(c.a[1])} ${ps(c.a[2])} ${ps(c.a[3])}))`));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loginrun_'));
const drv = path.join(tmp, 'drv.ps1');
fs.writeFileSync(drv, lines.join('\r\n'));
const p = cp.spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', drv], { encoding: 'utf8', timeout: 60000, windowsHide: true });
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { }
const out = {}; String(p.stdout || '').split(/\r?\n/).forEach(l => { const m = /^([RS]\d+)=(.*)$/.exec(l.trim()); if (m) out[m[1]] = m[2]; });
if (!Object.keys(out).length) ok(false, 'driver printed nothing: ' + (p.stdout || '') + (p.stderr || ''));
console.log('A. LoginRunDecide / LoginRunStartDecide');
run.forEach((c, i) => ok(out['R' + i] === c.w, `${c.n} -> ${out['R' + i]} (want ${c.w})`));
start.forEach((c, i) => ok(out['S' + i] === c.w, `${c.n} -> ${out['S' + i]} (want ${c.w})`));

// ---------------------------------------------------------------- B. wiring
console.log('B. l2swarm_ctl.ps1 wiring');
const ctl = fs.readFileSync(path.join(T, 'l2swarm_ctl.ps1'), 'utf8');
ok(/\.\s+"\$PSScriptRoot\\loginrun_decide\.ps1"/.test(ctl), 'l2swarm_ctl.ps1 dot-sources loginrun_decide.ps1');
const fn = (ctl.match(/function Follow-L2 \{[\s\S]*?\n\}\n/) || [''])[0];
ok(fn && /LoginRunDecide \$script:myL2/.test(fn) && /McpPortBusy/.test(fn), 'Follow-L2 decides with LoginRunDecide and looks at the MCP port');
ok(/\$script:myL2 = \$p\.Id/.test(fn) && /follows the new process/.test(fn), 'Follow-L2 adopts the new pid and logs it');
ok(/'stop'\) \{ return \$false \}/.test(fn), 'Follow-L2: stop (no L2Swarm for the grace time) ends the run');
ok(!/if \(-not \(My-L2Alive\)\) \{ Log \$ctlLog "start: L2Swarm pid \$\(\$script:myL2\) is gone/.test(ctl), 'the old "pid is gone - this login run stops" check is gone from the login loop and the check rounds');
ok((ctl.match(/if \(-not \(Follow-L2\)\)/g) || []).length === 2, 'login loop and login-check rounds both follow a relaunched L2Swarm');
ok(/\$openLeaves = @\(\); try \{ \$openLeaves = @\(@\(McpJson 'get_accounts_status'/.test(ctl) && /\$script:l2Followed/.test(ctl), 'after following, the open-account list is read again from the NEW process');
ok(!/if \(Proc\) \{ Log \$ctlLog 'start: already running'; return \}/.test(ctl), 'a start that finds L2Swarm running no longer just logs "already running" and returns');
ok(/LoginRunStartDecide \$true \$mcpUp \$openNow @\(\$configs\)\.Count/.test(ctl) && /'login-run'/.test(ctl), 'already running + 0 accounts open + accounts wanted = login run on the running process');
const iAlready = ctl.indexOf('if ($already) {'), iHold = ctl.indexOf('start_hold.txt"'), iStagger = ctl.indexOf("$off = [regex]::Replace($xml, '(AutoStartEntry");
ok(iHold > 0 && iAlready > iHold && iStagger > iAlready, 'the already-running branch sits after the hold-back filter and before settings.xml / Start-Process (nothing is rewritten or launched)');
ok(/\(-not \$already\) -and \(-not \(AutoStartOk\)\)/.test(ctl), 'an already running L2Swarm skips the AutoStart check (it may rewrite settings.xml itself)');

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
