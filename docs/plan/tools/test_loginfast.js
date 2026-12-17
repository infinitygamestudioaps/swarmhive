// LOGINFAST (engine.md R18, WORKPLAN P7.22; owner 2026-12-16 "Don't wait + 5 s gap"): open_account is SENT every 5 s, never after the previous reply.
// Evidence: Logs/l2swarm_ctl.log 2026-12-16 18:17-18:33: 89 logins = 941 s = 88 x 5 s + 468 s of slow replies (up to 76 s).
//   A  LoginFastDecide (REAL PowerShell, loginrun_decide.ps1) on fixed cases, and a simulated run with mocked reply delays
//   B  wiring in l2swarm_ctl.ps1 (async send, reap, 120 s timeout, 4 outstanding, first-account case, floor 5)
// Offline: never runs l2swarm_ctl.ps1, no task, no L2Swarm.   Usage: node docs/plan/tools/test_loginfast.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const T = __dirname;
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else fail++; };

// ---------------------------------------------------------------- A. decisions + simulation (real PowerShell)
const cases = [
  { n: 'first send', a: ['0', '$null', 5, 0], w: 'send' },
  { n: '3 s after the last send', a: [13, 10, 5, 0], w: 'wait-gap' },
  { n: '5 s after the last send', a: [15, 10, 5, 0], w: 'send' },
  { n: '5 s passed, 3 replies out', a: [15, 10, 5, 3], w: 'send' },
  { n: '5 s passed, 4 replies out: wait for one', a: [15, 10, 5, 4], w: 'wait-reply' },
  { n: '60 s passed, 4 out: still wait for a reply', a: [70, 10, 5, 4], w: 'wait-reply' },
  { n: 'gap 8 honoured', a: [16, 10, 8, 0], w: 'wait-gap' },
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loginfast_'));
const drv = path.join(tmp, 'drv.ps1');
const L = ['. "' + path.join(T, 'loginrun_decide.ps1') + '"'];
cases.forEach((c, i) => L.push('Write-Output ("C' + i + '=" + (LoginFastDecide ' + c.a.join(' ') + '))'));
// simulation: N accounts, reply delay per account (mock), 0.25 s polling like the real loop; prints last send time and last reply time
L.push(`function Sim($n, $delays, $gap) {
  $t = 0.0; $last = $null; $out = New-Object System.Collections.ArrayList; $sends = @(); $maxOut = 0
  for ($i = 0; $i -lt $n; $i++) {
    while ($true) {
      foreach ($d in @($out)) { if ($d -le $t) { $out.Remove($d) } }
      $r = LoginFastDecide $t $last $gap $out.Count
      if ($r -eq 'send') { break }
      $t += 0.25
    }
    $last = $t; $sends += $t; [void]$out.Add($t + $delays[$i]); if ($out.Count -gt $maxOut) { $maxOut = $out.Count }
  }
  return @($sends[$n-1], $maxOut)
}
$slow = @(); for ($i = 0; $i -lt 89; $i++) { $slow += $(if ($i % 3 -eq 0) { 30.0 } else { 6.0 }) }   # about 468 s of replies lost in the old run
$fast = @(); for ($i = 0; $i -lt 89; $i++) { $fast += 1.0 }
$a = Sim 89 $slow 5; Write-Output ("SIMSLOW=" + $a[0] + "," + $a[1])
$b = Sim 89 $fast 5; Write-Output ("SIMFAST=" + $b[0] + "," + $b[1])
$huge = @(); for ($i = 0; $i -lt 20; $i++) { $huge += 1000.0 }
$c = Sim 20 $huge 5; Write-Output ("SIMSTUCK=" + $c[0] + "," + $c[1])`);
fs.writeFileSync(drv, L.join('\r\n'));
const p = cp.spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', drv], { encoding: 'utf8', timeout: 120000, windowsHide: true });
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { }
const out = {}; String(p.stdout || '').split(/\r?\n/).forEach(l => { const m = /^([A-Z]+\d*)=(.*)$/.exec(l.trim()); if (m) out[m[1]] = m[2]; });
if (!Object.keys(out).length) ok(false, 'driver printed nothing: ' + (p.stdout || '') + (p.stderr || ''));
console.log('A. LoginFastDecide + simulated login run');
cases.forEach((c, i) => ok(out['C' + i] === c.w, `${c.n} -> ${out['C' + i]} (want ${c.w})`));
const sl = (out.SIMSLOW || '').split(',').map(Number), sf = (out.SIMFAST || '').split(',').map(Number), ss = (out.SIMSTUCK || '').split(',').map(Number);
ok(Math.abs(sl[0] - 88 * 5) <= 1, `89 accounts with slow replies (6-30 s): last send at ${sl[0]} s = 5 s x 88 = 440 s, not the sum of the reply times`);
ok(sl[1] <= 4, `never more than 4 unanswered requests at once (max ${sl[1]})`);
ok(Math.abs(sf[0] - 440) <= 1, `89 accounts with fast replies: last send at ${sf[0]} s`);
ok(ss[1] <= 4 && ss[0] > 88 * 0, `20 accounts that never answer: stops at 4 outstanding (max ${ss[1]}), the 5th waits for a reply`);

// ---------------------------------------------------------------- B. wiring
console.log('B. l2swarm_ctl.ps1 wiring');
const ctl = fs.readFileSync(path.join(T, 'l2swarm_ctl.ps1'), 'utf8');
const oc = (ctl.match(/function Open-Configs\(\$configs\) \{[\s\S]*?\n\}\n/) || [''])[0];
ok(oc.length > 500, 'found Open-Configs');
const loop = oc.slice(0, oc.indexOf('& $closeEmpty\n    Log'));
ok(!/Mcp 'open_account'/.test(loop) && !/Start-Sleep $loginGapSec/.test(loop), 'the login loop no longer calls Mcp open_account nor sleeps the gap after it (the check rounds keep their own synchronous reopen)');
ok(/Send-OpenAsync \$c/.test(oc) && /\$lastSend = \$script:loginClock/.test(oc), 'the login loop sends through Send-OpenAsync and stamps the SEND time');
ok(/LoginFastDecide \$script:loginClock\.Elapsed\.TotalSeconds \$lastSend \$loginGapSec \$script:pend\.Count/.test(oc), 'the wait before each send is LoginFastDecide (gap from the last send, pending count)');
ok(/while \(\$script:pend\.Count -gt 0\) \{ Reap-Opens/.test(oc), 'the replies still open at the end are collected before the check rounds');
ok(/if \(\$first\) \{ \$first = \$false; Start-Sleep 3; & \$closeEmpty \}/.test(oc), 'first account: sleep 3 + closeEmpty kept');
ok((oc.match(/if \(-not \(Follow-L2\)\)/g) || []).length === 2, 'Follow-L2 still runs in the login loop and the check rounds');
ok(/function Send-OpenAsync/.test(ctl) && /BeginInvoke\(\)/.test(ctl) && /'open_account'/.test(ctl.match(/function Send-OpenAsync[\s\S]*?\n\}\n/)[0]), 'Send-OpenAsync sends open_account from a background runspace (BeginInvoke)');
const reap = (ctl.match(/function Reap-Opens[\s\S]*?\n\}\n/) || [''])[0];
ok(/open \$leaf failed: /.test(reap) && /timed out/.test(reap) && /\$script:openReplySec/.test(reap), 'Reap-Opens logs "open X failed: ..." and a timeout');
ok(/\$script:openReplySec = 120/.test(ctl), 'a missing reply is a timeout after 120 s');
ok(/\$loginGapSec = 8/.test(ctl) && /\$g -ge 5\) \{ \$loginGapSec = \$g \}/.test(ctl) && /\$SwarmLoginGap -ge 5/.test(ctl), 'the floor of 5 s and Settings\\login_gap.txt are unchanged');
const dec = fs.readFileSync(path.join(T, 'loginrun_decide.ps1'), 'utf8');
ok(/function LoginFastDecide\(.*\$maxOut = 4\)/.test(dec), 'default maximum is 4 unanswered requests');
const engF = path.join(T, '..', '..', 'requirements', 'engine.md');   // PKGSKIP-2026-12-17: docs/requirements is owner-only
if (!fs.existsSync(engF)) console.log('  skipped: owner-only (engine.md is not in the public package)');
else { const eng = fs.readFileSync(engF, 'utf8');
ok(/R18\. LOGINFAST/.test(eng) && /Don't wait \+ 5 s gap/.test(eng), 'engine.md R18 LOGINFAST carries the owner words'); }

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
