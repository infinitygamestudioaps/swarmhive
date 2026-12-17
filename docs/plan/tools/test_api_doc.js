// API1 guard (api.md, owner 2026-12-16: "put it down under the requirements so we know which function to call; it updates regularly"):
// api.md names the installed L2Swarm version, its generated reference files exist, and every Send.* / global it lists as used really
// exists in that version's method index.
//   node docs/plan/tools/test_api_doc.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
if (!fs.existsSync(path.join(ROOT, 'docs', 'requirements', 'api.md'))) { console.log('skipped: owner-only (docs/requirements is not in the public package)'); console.log('\n0/0 ok'); process.exit(0); }   // PKGSKIP-2026-12-17
const A = fs.readFileSync(path.join(ROOT, 'docs', 'requirements', 'api.md'), 'utf8');
const m = A.match(/\*\*Version: L2Swarm (\d+\.\d+\.\d+)\*\*/), ver = m && m[1];
t('api.md names the L2Swarm version', !!ver);
const JS = path.join(ROOT, 'docs', 'js-api');
const hm = path.join(JS, `host-methods_${ver}.txt`);
t(`the method index for ${ver} exists`, fs.existsSync(hm));
t(`the global script API + type dump for ${ver} exist`, fs.existsSync(path.join(JS, `globalscript-api_${ver}.txt`)) && fs.existsSync(path.join(JS, `types_${ver}.txt`)));
t('the regeneration tool exists', fs.existsSync(path.join(ROOT, 'docs', 'plan', 'tools', 'api_regen.ps1')));
t('api.md has the task sections (move, NPC, shops, party, skills, items, events, raw packets, not available)',
  ['## 2. Move', '## 3. Talk to an NPC', '## 4. Buy', '## 5. Party', '## 6. Skills', '## 7. Items', '## 9. Events', '## 13. Raw packets', '## 19. Not available'].every(h => A.includes(h)));
if (fs.existsSync(hm)) {
  const H = fs.readFileSync(hm, 'utf8');
  // every `Send.Xxx(` named in api.md must be in the index (catches a stale doc after an L2Swarm update)
  const sends = [...new Set([...A.matchAll(/`Send\.([A-Za-z0-9_]+)\(/g)].map(x => x[1]))];
  const missing = sends.filter(s => !new RegExp('\\b' + s + '\\b').test(H));
  t(`every Send.* call api.md names (${sends.length}) is in the ${ver} index` + (missing.length ? ' - missing: ' + missing.join(', ') : ''), sends.length > 10 && missing.length === 0);
  for (const s of ['SendHex', 'RequestRestartPoint', 'ReqBypassToServer']) t(`the calls SwarmHive relies on exist: Send.${s}`, new RegExp('\\b' + s + '\\b').test(H));
}
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
