// GUARD TEST SUPPLAIN + DASHAUTOSTART 2026-12-16 (WORKPLAN P7.18 + P7.20; docs/requirements/engine.md).
//  SUPPLAIN: Grigory's supervisor.log had ~200x per character "restart failed: No account ... is not valid JSON": L2Swarm answers get_account_status in
//            plain text when the account is closed / hooked and the supervisor JSON.parse'd it. The reply is read as text first now.
//  DASHAUTOSTART: SETUP registers the dashboard keep-alive task ("L2Swarm Dashboard", dashboard_keepalive.ps1 at logon + every 3 min, as the user) on
//            every install (LuckyStrikz / Vykaax: "start the dashboard after a PC restart").
// Offline.   node docs/plan/tools/test_supervisor_plain.js   (exit 1 on a failure)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), SET = fs.readFileSync(path.join(ROOT, 'SETUP.ps1'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const i = SRV.indexOf('// SUPPLAIN-PURE-BEGIN'), j = SRV.indexOf('// SUPPLAIN-PURE-END');
const M = new Function(SRV.slice(i, j) + '\nreturn { supParseStatus, supSayOnce };')();

console.log('SUPPLAIN');
const plain = "No account matches 'Warlordx'. Use get_accounts_status to see the open accounts.";
ok(M.supParseStatus(plain).gone === true && !M.supParseStatus(plain).st, 'the Grigory text ("No account ...") = gone, never a thrown JSON error');
ok(M.supParseStatus('{"is_logged_in":true,"name":"X"}').st.is_logged_in === true, 'JSON = the status as before');
ok(M.supParseStatus('\uFEFF{"is_logged_in":false}').st.is_logged_in === false, 'a BOM in front is fine');
ok(M.supParseStatus('Internal error 7').odd === true && M.supParseStatus('').odd === true && M.supParseStatus(null).odd === true, 'any other text / nothing = odd, no throw');
ok(M.supParseStatus('{broken').odd === true, 'half a JSON = odd, no throw');
{ const memo = {}; let said = 0; for (let t = 1.7e12; t < 1.7e12 + 7 * 3600e3; t += 30000) if (M.supSayOnce(memo, 'Warlordx|gone', t)) said++; ok(said <= 42, `7 h of 30-second ticks: said ${said} times (was ~200 "restart failed" lines per character)`); ok(M.supSayOnce({}, 'a', 1.7e12) === true, 'the first time it is said'); }
ok(/supParseStatus\(await mcpCallChar\('get_account_status', c\.name\)\)/.test(SRV) && !/JSON\.parse\(await mcpCall\('get_account_status', \{ account_name: c\.name \}\)\)/.test(SRV), 'the supervisor loop uses it (and finds a hooked character by its config path)');
ok(/if \(sp\.gone \|\| sp\.odd\)[^]*continue;/.test(SRV), 'plain text = nothing to restart: it moves on to the next character');

console.log('DASHAUTOSTART');
ok(/'L2Swarm Dashboard'/.test(SET) && /dashboard_keepalive\.ps1/.test(SET) && /run_hidden_ps\.vbs/.test(SET), 'SETUP.ps1 knows the task, its script and its launcher');
ok(/-RunLevel Limited/.test(SET.slice(SET.indexOf('function Register-DashTask'))) && /-AtLogOn/.test(SET) && /RepetitionInterval \(New-TimeSpan -Minutes 3\)/.test(SET.slice(SET.indexOf('function Register-DashTask'))), 'registered as the user (not elevated), at logon + every 3 min');
ok(/'dashtask'\s+\{ Register-DashTask/.test(SET) && /\$c\.Kind -eq 'dashtask'/.test(SET), 'applied by -Apply (and listed in the dry run)');
ok(fs.existsSync(path.join(ROOT, 'docs', 'plan', 'tools', 'dashboard_keepalive.ps1')) && fs.existsSync(path.join(ROOT, 'docs', 'plan', 'tools', 'run_hidden_ps.vbs')), 'both files exist in docs/plan/tools (shipped with the package)');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
