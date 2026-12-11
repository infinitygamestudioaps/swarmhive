// RESTARTQUIET-2026-12-10 (engine.md R12, Vykaax 2026-12-05: "Restart Dashboard always ends up with node.js console windows floating").
// The restart successor is spawned detached (DETACHED_PROCESS = no console); every node / powershell child it then starts without
// windowsHide got a console window of its own. Guard: every child process started by the dashboard code carries windowsHide: true.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..'), DASH = path.join(ROOT, 'Dashboard');
let pass = 0, fail = 0;
const t = (m, c) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };

const files = [];
for (const d of [DASH, path.join(DASH, 'brain_host')]) for (const f of fs.readdirSync(d)) if (/\.js$/.test(f)) files.push(path.join(d, f));
files.push(path.join(ROOT, 'docs', 'plan', 'tools', 'geopath_service.js'));
const CALL = /\b(?:cp|child_process|require\('child_process'\))\s*\.\s*(spawn|fork|execFile|exec|spawnSync|execFileSync|execSync)\s*\(|\b(?<![.\w])(spawn|fork|execFile)\s*\(/g;
let calls = 0;
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8'); let m;
  if (!/require\(['"]child_process['"]\)/.test(src)) continue;   // browser pages never start processes
  CALL.lastIndex = 0;
  while ((m = CALL.exec(src))) {
    // skip comments and function definitions
    const lineStart = src.lastIndexOf('\n', m.index) + 1, line = src.slice(lineStart, src.indexOf('\n', m.index));
    if (/^\s*(\/\/|\*)/.test(line) || /function\s+(spawn|fork|execFile)\s*\(/.test(line)) continue;
    // the call's own text up to its closing parenthesis (max 1500 chars)
    let depth = 0, i = m.index + m[0].length - 1, end = i;
    for (; end < src.length && end < i + 1500; end++) { const ch = src[end]; if (ch === '(') depth++; else if (ch === ')') { depth--; if (depth === 0) break; } }
    const call = src.slice(m.index, end + 1); calls++;
    const rel = path.relative(ROOT, f).replace(/\\/g, '/'), ln = src.slice(0, m.index).split('\n').length;
    t(`${rel}:${ln} ${m[1] || m[2]} hides its window`, /windowsHide:\s*true/.test(call));
  }
}
t(`found the dashboard's child process starts (${calls})`, calls >= 8);
// the restart successor itself: detached + hidden, and the restart script starts node hidden
const SV = fs.readFileSync(path.join(DASH, 'server.js'), 'utf8');
t('restart successor: detached + windowsHide', /spawn\(process\.execPath, \['-e', dashSuccessorSrc\(port, script\)\], \{[^}]*detached: true[^}]*windowsHide: true/.test(SV));
const DR = fs.readFileSync(path.join(ROOT, 'docs', 'plan', 'tools', 'dashrestart.ps1'), 'utf8'), KA = fs.readFileSync(path.join(ROOT, 'docs', 'plan', 'tools', 'dashboard_keepalive.ps1'), 'utf8');
t('dashrestart.ps1 starts the dashboard through the keep-alive task, which starts node hidden',
  /schtasks \/run \/tn "L2Swarm Dashboard"/.test(DR) && /Start-Process node[^\n]*-WindowStyle Hidden/.test(KA));
console.log(`\nrestartquiet: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
