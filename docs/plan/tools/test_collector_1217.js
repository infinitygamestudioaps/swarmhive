// P7.9 open part (testers #28-#30, 2026-12-17): STASHREFUSE, MARKCOLL, CLEANHINT. Guard test (source + pure blocks, no game).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); return SRC.slice(i, j); };
// 1. STASHREFUSE
const P = new Function(cut('// STASHREFUSE-PURE-BEGIN', '// STASHREFUSE-PURE-END') + '\nreturn { stashRefuseMark, stashRefuseBanned };')();
const rec = {}, T = 1e12;
P.stashRefuseMark(rec, 8723, T);
ok(P.stashRefuseBanned(rec, [{ id: 8723 }, { id: 5 }], T + 60000).join() === '8723', 'a kind refused with #347 is not offered again for 6 h');
ok(P.stashRefuseBanned(rec, [{ id: 8723 }], T + 7 * 3600000).length === 0, 'after 6 h it is offered again');
ok(/stashRefuseBanned\(rec, todo, Date\.now\(\)\)/.test(SRC) && /verdict === 'bad'\) stashRefuseMark/.test(SRC), 'the deposit loop uses both');
// 2. MARKCOLL
const H = new Function(cut('const CRUN_KEEP_RE', '// KITKEEP-2026-11-27') + cut('function lootEntry', '// LOOTRULE-PURE-END').replace(/function lootNorm[\s\S]*?\n\}\n/, '') + cut('function crunKeepFilter', '// RUNNERMODE-2026-11-03').replace(/function crunMarkedList[\s\S]*$/, '') + '\nreturn crunHandRows;')();
const bag = [{ id: 1, name: 'Scroll of Escape', count: 5 }, { id: 3031, name: 'Spirit Ore', count: 9 }, { id: 2, name: 'Animal Bone', count: 3 }, { id: 3, name: 'Scroll of Escape', count: 1, enchant: 1 }];
ok(H(bag).map(b => b.id).join() === '2', 'without a mark the consumables stay (unchanged)');
ok(H(bag, [1]).map(b => b.id).join() === '1,2', 'a "give to collector" mark makes the runner take that item');
ok(!H(bag, [3]).some(b => b.id === 3), 'a plused piece is never taken, marked or not');
ok(/function crunMarkedList\(\)[\s\S]{0,200}lootRuleRaw/.test(SRC) && (SRC.match(/crunHandRows\(hovBag\(\), crunMarkedList\(\)\)/g) || []).length === 4, 'all 4 runner hand-over call sites pass the marks');
const SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8');
ok(/P\.on === undefined && P\.mode === undefined\) \{ P\.on = true; P\.mode = 'list'/.test(SV), 'marking an item creates a "list" loot entry, not ON + mode all');
// 3. CLEANHINT
const W = require(path.join(ROOT, 'Dashboard', 'whauto_api.js'));
const wh = { items: [{ id: 1, count: 5 }, { id: 2, count: 1 }, { id: 2, count: 1 }, { id: 3, count: 1 }] };
const t = W.cleanupNothingHint(wh, id => ({ type: id === 3 ? 'Armor' : 'Etc' }));
ok(/2 of 3 kinds are materials/.test(t) && /1 are gear/.test(t) && /never sold unasked/.test(t), 'a full warehouse with nothing sellable says what fills it');
const SP = fs.readFileSync(path.join(ROOT, 'Dashboard', 'storagepage.js'), 'utf8');
ok(SP.includes('st.clean.hint'), 'the Storage page shows the hint');
ok(W.cleanupPick({ items: [{ id: 1, name: 'Scroll: Enchant Weapon (C-Grade)', count: 9 }] }, { info: () => ({ type: 'Etc' }), sellIds: new Set(), keepIds: new Set(), cryIds: new Set(), neededIds: new Set(), max: 9 }).length === 0, 'owner rule kept: unmarked Etc items are never picked to sell');
console.log(fail ? 'FAILED ' + fail : 'collector 1217: all ok'); process.exit(fail ? 1 : 0);
