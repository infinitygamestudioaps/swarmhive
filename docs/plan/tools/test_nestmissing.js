// NESTMISSING-2026-12-10 (hunting.md, Vykaax 2026-12-07: "no Stakato Nest dungeon? Seems to be totally missing"):
// every High Five hunting dungeon is pickable under "Dungeons" in the spot picker: the room-mapped ones from dungeon_rooms.json and the
// caves that are hunted as geodata areas (field_areas.json regions flagged cave by server.js CAVE_REGIONS).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
let pass = 0, fail = 0;
const t = (m, c) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), IX = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8');
const m = /const CAVE_REGIONS = new Set\(\[([^\]]*)\]\)/.exec(SV);
const caves = m ? m[1].split(',').map(s => s.trim().replace(/^'|'$/g, '')).filter(Boolean) : [];
t('server.js names the cave regions', caves.length >= 2);
t('Stakato Nest is one of them', caves.includes('stakato-nest'));
const fa = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'field_areas.json'), 'utf8').replace(/^﻿/, ''));
const regs = fa.regions || [];
for (const id of caves) {
  const r = regs.find(x => x.id === id);
  t(`${id}: a field region with areas, a level range and a way in`, !!(r && (r.areas || []).length && Array.isArray(r.levelRange) && (r.areas || []).some(a => a.reachable)));
}
t('/api/partyspot marks them (cave flag)', /cave: CAVE_REGIONS\.has\(R\.id\)/.test(SV));
t('the picker lists cave regions under Dungeons (tap = the area map)', /const cave = \(d\.options\.regions \|\| \[\]\)\.filter\(x => x\.cave/.test(IX) && /\$\{dun \|\| cave \? '<div class="sg">Dungeons/.test(IX) && /data-spkreg="\$\{esc\(x\.id\)\}"`, x\.levelRange\.join\('–'\), x\.name, `<span class="muted">cave ·/.test(IX));
// every room-mapped dungeon still listed (the old list stays complete)
const dr = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'dungeon_rooms.json'), 'utf8').replace(/^﻿/, ''));
t(`dungeon_rooms.json still lists the room-mapped dungeons (${(Array.isArray(dr) ? dr : Object.values(dr)).length})`, (Array.isArray(dr) ? dr : Object.values(dr)).length >= 30);
console.log(`\nnestmissing: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
