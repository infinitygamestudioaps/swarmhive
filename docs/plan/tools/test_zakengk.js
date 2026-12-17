// GUARD TEST ZAKENGK-2026-12-03 (tester Vykaax 1 Dec 17:54-18:05, Zaken raid: "stuck at a ledge again ... stood in the water a few minutes ... stuck
// at a ramp ... ran through a wall onto the mountain"; the others: "Just tp from giran harbor?" + Gatekeeper Angelina next to Zaken Researcher
// Somulitan at Giran Harbor). Root cause: the atlas route raid:29022 (and the epic guide's npctrip to the Pathfinder Worker 32713, which has no
// atlas route of its own) = .giran -> Clarissa "Devil Isle" -> a 61k walk with a 6k swim. The datapack has a free NPC teleport at Giran Harbor:
// Somulitan (32712) "Teleport to the entry of the Pirate's Palace." -> 52241,218775,-3224, 424 from the Pathfinder Worker.
// Checks: the pure shortcut choice (ZAKENGK-PURE) on the REAL atlas route + npc atlas + live Giran gatekeeper menu, and the wiring (navAtlasTrip,
// navAtlasExec 'npctp', the name match in navAtlasNpc, the members' copy). Offline: no game.   node docs/plan/tools/test_zakengk.js [--swarm <file>]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const ai = process.argv.indexOf('--swarm');
const SRC = fs.readFileSync(ai > 0 ? path.resolve(process.argv[ai + 1]) : path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
const rd = (f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^﻿/, '')); } catch (e) { return null; } };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const slice = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('not found: ' + a); return SRC.slice(i, j); };

console.log('1) ZAKENGK-PURE');
const pc = { Math, JSON, Number, String, Object, Array, isFinite, RegExp };
vm.createContext(pc);
vm.runInContext(slice('// ZAKENGK-PURE-BEGIN', '// ZAKENGK-PURE-END') + '\n;globalThis.__M = { NPCTP_SHORTCUTS, npcTpFor, npcTpEnd, npcTpPick, npcTpRoute };', pc);
const M = pc.__M, SC = M.NPCTP_SHORTCUTS[0];
// the real atlas route (Scripts/data/nav_atlas/raid.json; a synthetic copy when the data is not on this PC)
let R = null; { const j = rd('Scripts/data/nav_atlas/raid.json'); R = j && j.routes && j.routes['raid:29022']; }
const realData = !!R;
if (!R) R = { key: 'raid:29022', name: 'Zaken', target: { x: 52106, y: 219171, z: -3224, id: 29022 }, flags: ['long-walk', 'swim'], steps: [{ do: 'town', town: 'Giran' }, { do: 'gk', from: 'Giran', link: 'Devil Isle', landing: [43408, 206881, -3752] }, { do: 'walk', points: [43408, 206881, -3752, 52104, 219176, -3224], swim: [1] }, { do: 'enter', how: 'instance', npc: { id: 32713, name: 'Pathfinder Worker', x: 52106, y: 219171, z: -3224 } }, { do: 'arrive', target: 'raid:29022' }] };
console.log(`   (${realData ? 'real' : 'synthetic'} atlas route raid:29022: ${R.steps.map(s => s.do + (s.link ? ':' + s.link : '')).join(' > ')})`);
ok(R.steps.some(s => s.do === 'gk' && /devil/i.test(s.link)) && R.steps.some(s => s.do === 'walk' && Array.isArray(s.swim) && s.swim.length), 'the old route: Clarissa "Devil Isle" + a walk with a swim (the reported ledge / water / ramp / wall trip)');
const inGiran = { x: 83473, y: 148554, z: -3400 };
const pk = M.npcTpPick(R, inGiran, M.NPCTP_SHORTCUTS);
ok(pk.use === 'shortcut' && pk.sc === SC, `from Giran: the shortcut (${pk.why})`);
const S = M.npcTpRoute(R, SC), st = S.steps;
ok(st[0].do === 'town' && st[0].town === 'Giran' && st[1].do === 'gk' && st[1].link === 'Giran Harbor' && st[1].from === 'Giran', 'steps: .giran -> Clarissa "Giran Harbor"');
ok(st[2].do === 'enter' && st[2].how === 'npctp' && st[2].npc.id === 32712 && st[2].npc.name === 'Somulitan' && /pirate's palace/i.test(st[2].link) && st[2].alt && st[2].alt.npc.id === 30878, '-> Somulitan "Teleport to the entry of the Pirate\'s Palace." (Angelina\'s list by name as the fallback)');
ok(st[3].do === 'walk' && st[3].how === 'straight' && st[3].points.length === 6 && st[3].len < 600 && !st[3].swim, `-> a short walk from the landing to the Pathfinder Worker (${st[3].len}, no swim)`);
ok(st.slice(4).map(s => s.do).join(',') === 'enter,arrive' && st[4].how === 'instance' && st[4].npc.id === 32713, "-> the route's own tail (enter the instance at the Pathfinder Worker, arrive)");
ok(S.key === 'raid:29022' && S.target === R.target && S.shortcut === 'zaken' && !S.flags.some(f => /swim|breath|long-walk/.test(f)) && R.steps[1].link !== 'Giran Harbor', 'same key / target, no swim flags; the atlas route object is not changed');
ok(M.npcTpPick(R, { x: 43408, y: 206881, z: -3752 }, M.NPCTP_SHORTCUTS).use === 'orig' && M.npcTpPick(R, { x: 50000, y: 215000, z: -3500 }, M.NPCTP_SHORTCUTS).use === 'orig', 'already on Devil\'s Isle (the Devil Isle landing / half way): the route from there, never back to Giran');
ok(M.npcTpPick({ key: 'raid:25001', target: { x: 0, y: 0, z: 0 }, steps: R.steps }, inGiran, M.NPCTP_SHORTCUTS).use === 'orig', 'any other boss: unchanged');
const npcT = { target: { x: 52106, y: 219171, z: -3224 } };
ok(M.npcTpFor(npcT, M.NPCTP_SHORTCUTS) === SC && M.npcTpFor({ target: { x: 55265, y: 219095, z: -2954 } }, M.NPCTP_SHORTCUTS) === null, 'the Pathfinder Worker (npctrip 32713) is matched by position; the boss rooms inside the instance are not');
ok(M.npcTpPick(Object.assign({}, R, { steps: R.steps.map(s => s.do === 'walk' ? Object.assign({}, s, { points: [43408, 206881, -3752, 40000, 200000, -3224] }) : s) }), inGiran, M.NPCTP_SHORTCUTS).use === 'orig', 'a route whose end is far from the teleporter landing is never shortened');

console.log('2) the data the shortcut stands on (datapack / live menu; skipped when the data is not on this PC)');
const A = rd('Scripts/data/npc_atlas.json');
if (A) {
  const N = (A.npcs || A), som = N.find(n => n.id === 32712), ang = N.find(n => n.id === 30878), pw = N.find(n => n.id === 32713), cla = N.find(n => n.id === 30080);
  const tp = som && (som.teleports || []).find(t => /pirate's palace/i.test(t.text));
  ok(!!tp && tp.text === SC.tp.link && tp.dest.x === SC.tp.landing[0] && tp.dest.y === SC.tp.landing[1] && tp.dest.z === SC.tp.landing[2], `npc_atlas: Somulitan's datapack teleport = the step's link + landing (${tp && tp.text})`);
  ok(som && som.x === SC.tp.npc.x && som.y === SC.tp.npc.y && ang && ang.x === SC.alt.npc.x && pw && pw.x === SC.near.x && pw.y === SC.near.y, 'npc_atlas: Somulitan / Angelina / the Pathfinder Worker positions');
  const gh = cla && (cla.teleports || []).find(t => /giran harbor/i.test(t.text));
  ok(!!gh && gh.dest.x === SC.gk.landing[0] && gh.dest.y === SC.gk.landing[1] && Math.hypot(gh.dest.x - som.x, gh.dest.y - som.y) < 400, 'npc_atlas: Clarissa "Giran Harbor" lands next to Somulitan (< 400)');
} else console.log('   (npc_atlas.json not here - skipped)');
const live = rd('Scripts/data/gk_live/Clarissa.json');
if (live) ok(Object.values(live.pages || {}).some(L => (L || []).some(t => /^Giran Harbor\b/.test(t))), 'gk_live/Clarissa.json: "Giran Harbor" is on the LIVE Giran gatekeeper menu');
else console.log('   (gk_live/Clarissa.json not here - skipped)');

console.log('3) wiring (Scripts_dev/swarm.js)');
const trip = slice('async function navAtlasTrip(target, o) {', '// ZAKENGK-2026-12-03 (tester Vykaax');
ok(/pk = npcTpPick\(r, navAtlasMe\(\), NPCTP_SHORTCUTS\); if \(pk\.use === 'shortcut'\) \{ orig = r; r = npcTpRoute\(orig, pk\.sc\);/.test(trip), 'navAtlasTrip: the shortcut replaces the long route when it applies');
ok(/const q = await navAtlasRun\(r, o\);[\s\S]{0,200}return q;[\s\S]{0,1500}return await navAtlasRun\(orig, o\);/.test(trip), 'navAtlasTrip: a shortcut that did not get us there -> the long route from where we stand (not when stopped / dead)');
ok(/if \(!r\) \{ try \{ const sc0 = npcTpFor\(/.test(trip) && /r = navAtlasRoute\(sc0\.targets\[0\]\)/.test(trip), 'navAtlasTrip: the Pathfinder Worker (no atlas route of its own: the epic guide) uses the boss route + the shortcut');
ok(/if \(s\.how === 'npctp'\) return await navAtlasNpcTp\(s, abort, o\);/.test(SRC), "navAtlasExec: the 'npctp' step");
const tpf = slice('async function navAtlasNpcTp(s, abort, o) {', '// a door step:');
ok(/navAtlasNpc\(s\.npc, s\.link, L, abort, o, \{ how: 'npctp', match: s\.match \}\)/.test(tpf) && /navAtlasNpc\(s\.alt\.npc, null, L, abort, o, \{ how: 'npctp', links: \(s\.alt\.links \|\| \[\]\)\.concat\(\[null\]\), match: s\.alt\.match \}\)/.test(tpf), 'navAtlasNpcTp: Somulitan by text / name, else Angelina "Teleport" -> the option by name');
ok(/if \(!q\.ok\) return \{ ok: false, why: q\.why, blocked: true \};/.test(tpf) && /if \(!landed\(\)\) return \{ ok: false, why: `[^`]*`, blocked: true \};/.test(tpf), 'navAtlasNpcTp: no teleport / landed elsewhere = BLOCKED (no retry loop; the long route takes over)');
const npcF = slice('async function navAtlasNpc(npc, link, landing, abort, o, st) {', '/** ZAKENGK-2026-12-03: an NPC-teleporter shortcut step');
ok(/else if \(L\.length === 1 && !st\.match\) l = L\[0\];/.test(npcF) && /if \(!l && st\.match\) \{ let re = null; try \{ re = new RegExp\(st\.match, 'i'\); \} catch \(e\) \{ \} if \(re\) l = L\.find\(x => re\.test\(x\.text\)\) \|\| null; \}/.test(npcF), 'navAtlasNpc: a link by a name match when the text is not known (a live-only teleport option)');
ok(/match: st\.match \|\| undefined \}\); \};/.test(npcF) && /\{ links: d\.links, wait: d\.wait, landingR: d\.landingR, match: d\.match \}\);/.test(SRC), 'the members get the name match too (swarm.navatlas.npc)');
// the name match picks the right option on a teleport page and never a wrong one
const re = new RegExp(SC.alt.match, 'i'), re2 = new RegExp(SC.tp.match, 'i');
ok(re.test("Devil's Isle - 5000 Adena") && re.test('Zaken (Pirate Ship)') && !re.test('The Town of Giran - 6300 Adena') && !re.test('Heine - 8500 Adena') && !re.test('Teleport'), "Angelina's list: /zaken|devil|pirate/ picks a Zaken / Devil's Isle option, never a town");
ok(re2.test("Teleport to the entry of the Pirate's Palace.") && !re2.test('Quest'), 'Somulitan: the name match also finds his link if the text differs a little');
ok(SRC.split('ZAKENGK-PURE-BEGIN').length === 2 && SRC.split('ZAKENGK-2026-12-03').length > 6, 'marker ZAKENGK-2026-12-03 present');

console.log(`\nzakengk: ${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
