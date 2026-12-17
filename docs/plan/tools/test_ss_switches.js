// GUARD TEST SSSEAL-UI-2026-12-16 (SSSEAL follow-up, WORKPLAN P7.5 / P8.4; docs/requirements/hunting.md SSSEAL + SSGATE): the Seven Signs dashboard page edits
//   * the GLOBAL seal split (seven_signs.json "seals", default 50/50 Avarice / Gnosis, owner 2026-12-16 B) and
//   * the side of each party (seven_signs.json "sides": { leader: "dusk" }, default Dawn, owner 2026-12-16 C).
// The API validates and keeps every other field, the page asks first (uiConfirm), and the values read back are exactly what swarm.js ssSealShares / ssSideOf read.
// Offline: a scratch settings file, no server, no game.   node docs/plan/tools/test_ss_switches.js   (exit 1 on a failure)
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const API = require(path.join(ROOT, 'Dashboard', 'sevensigns_api.js'));
const UI = fs.readFileSync(path.join(ROOT, 'Dashboard', 'sevensigns.js'), 'utf8'), SW = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const slice = (a, b) => { const i = SW.indexOf(a), j = SW.indexOf(b, i + 1); return SW.slice(i, j); };
// the bots' own readers (swarm.js)
const BOT = new Function(slice('const SS_SEALS = ', 'function ssHash(') + slice('/** the side a party signs up for', '/** the Dusk link texts') + '\nreturn { ssSealShares, ssSideOf };')();

console.log('API: validation');
const base = { parties: ['Tank'], chars: [], contributeStones: true };
let r = API.ssSanitize(Object.assign({}, base, { seals: { avarice: 70, gnosis: 30 } }), {});
ok(r.ok && r.cfg.seals.avarice === 70 && r.cfg.seals.gnosis === 30 && r.cfg.seals.strife === 0, 'seals 70 / 30 accepted (strife 0)');
ok(BOT.ssSealShares(r.cfg).avarice === 70 && BOT.ssSealShares(r.cfg).gnosis === 30, 'the bots read back exactly these shares');
ok(!API.ssSanitize(Object.assign({}, base, { seals: { avarice: 0, gnosis: 0 } }), {}).ok, 'all zero is refused');
ok(!API.ssSanitize(Object.assign({}, base, { seals: { avarice: -5, gnosis: 50 } }), {}).ok && !API.ssSanitize(Object.assign({}, base, { seals: { avarice: 500, gnosis: 5 } }), {}).ok && !API.ssSanitize(Object.assign({}, base, { seals: { avarice: 'abc' } }), {}).ok, 'negative / above 100 / not a number are refused');
ok(!API.ssSanitize(Object.assign({}, base, { seals: [1, 2] }), {}).ok, 'an array is refused');
ok(API.ssSanitize(base, { seals: { avarice: 20, gnosis: 80 } }).cfg.seals.gnosis === 80, 'a save that does not mention seals keeps the old shares');
ok(API.ssSanitize(base, {}).cfg.seals === undefined, 'nothing set = no key written (the bots default to 50 / 50)');
ok(BOT.ssSealShares({}).avarice === 50 && BOT.ssSealShares({}).gnosis === 50, 'default 50 / 50 (swarm.js)');
r = API.ssSanitize(Object.assign({}, base, { sides: { Tank: 'dusk', Healer: 'dawn', Mage: 'Dusk' } }), {});
ok(r.ok && r.cfg.sides.Tank === 'dusk' && r.cfg.sides.Mage === 'dusk' && r.cfg.sides.Healer === undefined, 'sides: only Dusk is stored, Dawn is the default');
ok(BOT.ssSideOf(r.cfg, 'tank') === 'dusk' && BOT.ssSideOf(r.cfg, 'Healer') === 'dawn' && BOT.ssSideOf(r.cfg, 'Nobody') === 'dawn', 'the bots read the side (any case, default Dawn)');
ok(!API.ssSanitize(Object.assign({}, base, { sides: { Tank: 'strife' } }), {}).ok && !API.ssSanitize(Object.assign({}, base, { sides: { 'bad name!': 'dusk' } }), {}).ok, 'an unknown side / a bad name is refused');
ok(API.ssSanitize(Object.assign({}, base, { sides: {} }), { sides: { Tank: 'dusk' } }).cfg.sides === undefined, 'all parties back to Dawn = the key is gone');
r = API.ssSanitize(Object.assign({}, base, { seals: { avarice: 50, gnosis: 50 } }), { duskLinks: ['a', 'b'], gate: { x: 1 }, notes: 'keep' });
ok(r.cfg.duskLinks && r.cfg.duskLinks.length === 2 && r.cfg.gate && r.cfg.notes === 'keep', 'the file\'s own fields (duskLinks, gate, notes) travel along untouched');

console.log('API: read + write through a scratch file');
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss_sw_')), f = path.join(dir, 'seven_signs.json');
  fs.writeFileSync(f, JSON.stringify({ parties: ['Tank'], chars: [], contributeStones: true, seals: { avarice: 40, gnosis: 60 }, sides: { Tank: 'dusk' }, duskLinks: [] }));
  process.env.SWARM_SEVENSIGNS_FILE = f;
  const ctx = { DATA: dir, LOGS: dir, ROOT, readJson: () => null, readStates: () => [] };
  const cfg = API.readCfg(ctx).data;
  ok(API.sealShares(cfg).avarice === 40 && API.sealShares(cfg).gnosis === 60, 'the page API reads the shares the way the bots do');
  ok(API.sealShares({}).avarice === 50 && API.sideOfParty(cfg, 'TANK') === 'dusk' && API.sideOfParty(cfg, 'Other') === 'dawn', 'sealShares / sideOfParty = swarm.js ssSealShares / ssSideOf');
  const rev = API.readCfg(ctx).rev;
  const res = API.post(ctx, { cfg: Object.assign({}, cfg, { seals: { avarice: 10, gnosis: 90 }, sides: {} }), rev, by: 'test' });
  ok(res.ok && res.cfg.seals.gnosis === 90 && res.cfg.sides === undefined, 'POST saves the new split and the cleared sides');
  ok(JSON.parse(fs.readFileSync(f, 'utf8')).seals.avarice === 10, 'the file on disk has it (the bots read it within 30 s)');
  delete process.env.SWARM_SEVENSIGNS_FILE; try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { }
}

console.log('Page (Dashboard/sevensigns.js)');
ok(/data-s7seal=/.test(UI) && /data-s7sealsave=/.test(UI) && /Save seal shares/.test(UI), 'seal share inputs + a save button');
ok(/data-s7side=/.test(UI) && /<option value="dawn"/.test(UI) && /<option value="dusk"/.test(UI), 'a Dawn / Dusk picker per party');
ok(/seals: Object\.assign\(\{\}, c\.seals \|\| \{\}\), sides: Object\.assign\(\{\}, c\.sides \|\| \{\}\)/.test(UI), 'every other save (enroll, stones) carries the shares and sides along');
ok(/uiConfirm\(\{ title: `Set party \$\{leader\} to Dusk\?`/.test(UI) && /uiConfirm\(\{ title: 'Change the seal shares\?'/.test(UI), 'both ask first and name who it concerns (uiConfirm, no browser dialogs)');
ok(!/\b(alert|confirm|prompt)\(/.test(UI.replace(/uiConfirm\(|uiAlert\(|uiPrompt\(/g, '')), 'no alert / confirm / prompt');
ok(/Dusk needs the probe first/.test(UI) && /min-height:44px/.test(UI), 'the Dusk probe warning + 44 px tap targets');
console.log('DAWNWALK (Priest of Dawn "no walkable way" = a 6 h pause, not the rest of the week) + SSGATE');
ok(/tries >= 3 && now\(\) - \(r\.at \|\| 0\) > 6 \* 3600000\) r\.tries/.test(SW.slice(SW.indexOf('function ssRead(n)'), SW.indexOf('function ssWrite(n, o)'))), 'swarm.js ssRead: 3 failed tries are forgotten 6 h after the last one');
ok(/t - \(r\.at \|\| 0\) > 6 \* 3600e3\) r\.tries = 1/.test(fs.readFileSync(path.join(ROOT, 'Dashboard', 'sevensigns_api.js'), 'utf8')), 'the dashboard page shows the same 6 h rule');
ok(/async function dawnWalk\(p\)/.test(SW) && /townWalkToNpc\(Object\.assign\(\{\}, a, \{ place: \{ town \} \}\), \{ solo: true, atlasFirst: true/.test(SW), 'the walk to the Priest goes by the town streets (the old plain walk did not move)');
ok(/SSGATE-PURE-BEGIN/.test(SW) && /function ssGateDecide\(cur, members, kind, o\)/.test(SW) && /function ssSealOwnerKind|SS_KIND_SEAL/.test(SW), 'the per-kind gate (catacomb = Gnosis, necropolis = Avarice) is in the pure SSGATE block');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
