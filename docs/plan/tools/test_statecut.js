// STATECUT 2026-12-11 (engine.md): the swarm_state write is one long object line. GEARWHY (2026-12-10) put a // comment in the middle of it,
// and everything after the comment on that line was gone: routeFixWarn, roomFail and `updated`. Without `updated` the leader's state looked
// stale and members joined the leader's monster ~11 s late (test_member_assist), and the party card lost its route-fix / room warnings.
// Every state field below must be in CODE, never behind a // on its line.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const lines = SRC.split('\n');
const codeOf = (l) => { // the line without its // comment (strings and regex literals with // are rare on these lines; /* */ is kept)
  let q = null; for (let i = 0; i < l.length - 1; i++) { const c = l[i]; if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; } if (c === "'" || c === '"' || c === '`') { q = c; continue; } if (c === '/' && l[i + 1] === '/' && l[i - 1] !== ':') return l.slice(0, i); } return l; };
const i = lines.findIndex(l => l.includes('notes: state.notes || [], raidWhy: state.raidWhy || null'));
t('the swarm_state write line is found', i >= 0);
const code = i >= 0 ? codeOf(lines[i]) : '';
['shotWarn: state.shotWarn', 'gearLast: state.gearLast', 'routeFixWarn: state.routeFixWarn', 'roomFail: state.roomFail', 'updated: new Date().toISOString()'].forEach(f => t(`state field in code (not behind a //): ${f.split(':')[0]}`, code.includes(f)));
// generic: no line puts a // comment between object fields (a // followed on the same line by ", <name>: " code)
const cut = [];
lines.forEach((l, k) => { const c = codeOf(l); if (c.length === l.length) return; const rest = l.slice(c.length); if (/^\/\/[^\n]*\)\s*,\s+[a-zA-Z_$][\w$]*:\s+(state|now|Date|\(\(\)|Number|num|Math)\b/.test(rest) && /,\s*$/.test(c.trimEnd() + ' ')) cut.push(k + 1); });
t('no other object line is cut by a // comment' + (cut.length ? ' (lines ' + cut.slice(0, 8).join(', ') + ')' : ''), cut.length === 0);
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
