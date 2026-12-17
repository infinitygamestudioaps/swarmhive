// GUARD TEST PARTIESPERF2-2026-12-16 (WORKPLAN P7.13; testers LuckyStrikz / Grigory / SpoonFeed: "the Parties page freezes", /api/state 280 KB every call, event loop
// > 1 s in 531 of 1279 minutes; docs/requirements/pages.md PARTIESPERF2). Dashboard/statedupe.js: every repeated big sub-object of /api/state is sent ONCE,
// the page puts it back (index.html STATEDUPE-UI): NOTHING is dropped. Offline: no server, no game.   node docs/plan/tools/test_parties_perf.js
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const D = require(path.join(ROOT, 'Dashboard', 'statedupe.js'));
const HTML = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8'), SRV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const clone = (x) => JSON.parse(JSON.stringify(x));

// a clan of 40 characters: the same clanInfo (members list), priorities, skill lists on everybody; the leader's clanInfo differs in isLeader
const members = []; for (let i = 0; i < 80; i++) members.push({ name: 'Mem' + i, level: 40 + (i % 30), classId: i % 90, online: !!(i % 2), unit: i % 5 ? 0 : -1, grade: 9, privs: 0, title: '', sponsor: '' });
const pri = Array.from({ length: 30 }, (_, i) => ({ id: 'p' + i, label: 'priority number ' + i, held: false }));
const mkChar = (i) => ({ name: 'Char' + i, party: 'P' + (i % 4), level: 50, hp: 90, x: i, y: -i, notes: ['note ' + i], priorities: pri,
  clanInfo: { id: 7, name: 'Imperium', level: 7, leader: 'Boss', isLeader: i === 0, members, units: [{ type: 0, n: 80 }], seenAt: '2026-12-16T10:00:00Z' },
  ov: { skills: Array.from({ length: 40 }, (_, k) => ({ id: k, lvl: 3, name: 'Skill ' + k })), inv: [{ id: i, n: i }] }, buffList: [], small: { a: 1 } });
const chars = Array.from({ length: 40 }, (_, i) => mkChar(i));
const full = JSON.stringify({ chars });
const r = D.dedupe(chars);
const slim = JSON.stringify({ chars: r.chars, dups: r.dups });
console.log(`payload ${full.length} -> ${slim.length} bytes (gzip ${zlib.gzipSync(full).length} -> ${zlib.gzipSync(slim).length})`);
ok(slim.length < full.length * 0.25, 'a 40-character clan: the dedupe payload is under a quarter of the full one');
ok(JSON.stringify({ chars }) === full, 'dedupe never changes its input');
const S = D.hydrate({ chars: clone(r.chars), dups: clone(r.dups) });
ok(JSON.stringify(S.chars) === JSON.stringify(chars), 'hydrate gives back EXACTLY the full characters (every field)');
ok(S.dups === undefined, 'the helper table is gone after hydrate');
ok(r.chars[1].name === 'Char1' && r.chars[1].party === 'P1' && r.chars[1].small.a === 1, 'small fields stay in place');
ok(r.chars[0].clanInfo.isLeader === true && r.chars[0].clanInfo.members && r.chars[0].clanInfo.members._dup !== undefined, 'the leader differs (isLeader): only his big children are shared');
ok(D.hydrate(null) === null && D.hydrate({ chars: [{ a: 1 }] }).chars[0].a === 1, 'no dups table / no data: untouched');
{ const one = D.dedupe([mkChar(1)]); ok(JSON.stringify(D.hydrate({ chars: one.chars, dups: one.dups }).chars) === JSON.stringify([mkChar(1)]), 'a single character (nothing repeated): identical after the round trip'); }
{ const mixed = chars.slice(0, 5).map((c, i) => i === 3 ? Object.assign({}, c, { priorities: pri.slice(0, 20) }) : c); const m = D.dedupe(mixed); ok(JSON.stringify(D.hydrate({ chars: clone(m.chars), dups: clone(m.dups) }).chars) === JSON.stringify(mixed), 'a character with a different value keeps its own'); }

// the browser copy is the same function
{
  const blk = HTML.slice(HTML.indexOf('// STATEDUPE-UI-BEGIN'), HTML.indexOf('// STATEDUPE-UI-END'));
  ok(blk.length > 100, 'index.html has the STATEDUPE-UI block');
  const ui = new Function(blk + '\nreturn stateHydrate;')();
  const S2 = ui({ chars: clone(r.chars), dups: clone(r.dups) });
  ok(JSON.stringify(S2.chars) === JSON.stringify(chars), 'the page\'s stateHydrate gives the same full characters');
  const strip = (f) => f.toString().replace(/\s+/g, ' ').replace(/function \w+\(/, 'function (');
  ok(strip(ui) === strip(D.hydrate).replace(/\bhydrate\b/g, 'stateHydrate') || strip(ui).replace(/stateHydrate/g, 'hydrate') === strip(D.hydrate), 'index.html hydrate is a 1:1 copy of statedupe.js hydrate');
}
ok(/STATE = stateHydrate\(await api\('\/api\/state\?dedupe=1'\)\)/.test(HTML), 'the main refresh asks for the short form and hydrates it');
ok(/wantD = url\.searchParams\.get\('dedupe'\) === '1'/.test(SRV) && /chars: SD \? SD\.chars : chars, dups: SD \? SD\.dups : undefined/.test(SRV), 'server: only ?dedupe=1 gets the short form; every other reader the full copy');
ok(/STATE_CACHE\[wantD \? 'bodyD' : 'body'\]/.test(SRV), 'server: both forms are cached 1.5 s (one build shared by every open page)');
ok(/mobDrawn > 400/.test(HTML), 'party map: at most 400 monster dots per map (raid bosses always) - the Tower of Insolence floor 5 freeze');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
