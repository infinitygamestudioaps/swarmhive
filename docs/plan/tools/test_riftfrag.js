// RIFTFRAG 2026-12-12 (hunting.md RIFTFRAG; owner: "Dimensional fragments are gained from questing inside catacombs or necropolises").
// Guards:
//  - the dungeon pick: has a Dimensional Gate Keeper, starts at or below the lowest member, highest range first (78 / 82 -> a 70-80 one)
//  - the target = tier cost x Rift entries; done only when EVERY member carries it
//  - the quest pages: one clear link per step (Quest -> In Search of Fragments of Dimension -> I'll do it!), never a guess between two
//  - wiring: enterDungeon asks the team on the inner landing, the setting (default ON) can switch it off, the order + the 30 s farm check,
//    dashboard setting / server key / command entries
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const a = SRC.indexOf('// RIFTFRAG-PURE-BEGIN'), b = SRC.indexOf('// RIFTFRAG-PURE-END');
t('the RIFTFRAG pure block exists', a > 0 && b > a);
const blk = SRC.slice(a, b);
t('the pure block has no host calls', !/\b(Me|Send|File|App|Inventory|snapMobs|now|UseItem)\b\s*[.(]/.test(blk.replace(/\/\/.*$/gm, '')));
const F = new Function(blk + '\nreturn { FRAGQ, fragLinkPick, fragPickDungeon, fragTarget, fragDone };')();

const cata = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'catacombs.json'), 'utf8').replace(/^﻿/, ''));
const rift = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'rift.json'), 'utf8').replace(/^﻿/, ''));
const gkd = rift.gateKeepers.map(g => g.dungeon).filter(Boolean);
t('rift.json knows the Gate Keeper of at least 10 catacombs / necropolises', gkd.length >= 10, gkd.length);
const p78 = F.fragPickDungeon(cata, gkd, 78), p82 = F.fragPickDungeon(cata, gkd, 82), p35 = F.fragPickDungeon(cata, gkd, 35), p20 = F.fragPickDungeon(cata, gkd, 20);
t('Tank1\'s team (lowest 78) gets a level 70-80 dungeon with a Gate Keeper', p78 && p78.lvl[0] === 70 && gkd.includes(p78.name), p78 && p78.name);
t('Destroyer3\'s team (82) too', p82 && p82.lvl[0] === 70, p82 && p82.name);
t('a level 35 team gets a 30-40 one, never above its level', p35 && p35.lvl[0] === 30, p35 && p35.name);
t('level 20 = the Necropolis of Sacrifice (20-30)', p20 && p20.name === 'Necropolis of Sacrifice', p20 && p20.name);
t('below 20 nothing fits', F.fragPickDungeon(cata, gkd, 15) === null);
t('a dungeon without a known Gate Keeper is never picked', F.fragPickDungeon([{ name: 'X', lvl: [70, 80] }], gkd, 78) === null);

t('target = tier cost x entries (Hero 33 x 1 = 33, x 3 = 99)', F.fragTarget(33, 1) === 33 && F.fragTarget(33, 3) === 99);
t('entries are capped at 20 and at least 1', F.fragTarget(18, 50) === 360 && F.fragTarget(18, 0) === 18);
const d1 = F.fragDone([{ name: 'Tank1', frags: 40 }, { name: 'Bishop1', frags: 12 }], 33);
t('not done while one member is short (says who)', !d1.done && d1.short.join() === 'Bishop1 12/33', d1);
t('done when every member carries the target', F.fragDone([{ name: 'A', frags: 33 }, { name: 'B', frags: 50 }], 33).done);
t('an empty team is never "done"', !F.fragDone([], 33).done);

const L = (...x) => x.map(text => ({ text }));
t('step 1 = the "Quest" link of the Gate Keeper page', F.fragLinkPick(L('Teleport', 'Enter the Dimensional Rift', 'Quest'), 0).text === 'Quest');
t('step 2 = the quest in the list', F.fragLinkPick(L('[In Search of Fragments of Dimension]', '[Another quest]'), 1).text === '[In Search of Fragments of Dimension]');
t('step 3 = "I\'ll do it!" (also with an HTML apostrophe)', F.fragLinkPick(L('"I&#39;ll do it!"', 'Never mind'), 2) !== null);
t('two matching links = no click (never a guess)', F.fragLinkPick(L('Quest', 'Quest'), 0) === null);

t('enterDungeon asks the team on the inner landing', /note\(`dungeon: inside \$\{d\.name\}`, true\); dungeonLog\('inside'\);\n  try \{ await fragTeamAccept\(d\);/.test(SRC));
t('the team step only runs with the setting on (default ON) and a known Gate Keeper', /function fragQuestOn\(leader\) \{[^\n]*t\.riftFragQuest !== false/.test(SRC) && /if \(!fragQuestOn\(\) \|\| !d \|\| !d\.name( \|\| RIFTS\.run)?\) return;/.test(SRC) && /gateKeepers \|\| \[\]\)\.some\(g => g\.dungeon === d\.name\)/.test(SRC));
t('the Gate Keeper is found by its client name too (live 12-12: "Gatekeeper Ziggurat")', /riftNpcNear\(\/Dimensional Gate Keeper\/i, 2500\) \|\| riftNpcNear\(\/Gatekeeper Ziggurat\/i, 2500\)/.test(SRC));
t('the live Ziggurat page (Teleport | Enter the Dimensional Rift | Quest) gives the Quest link', F.fragLinkPick(L('Teleport', 'Enter the Dimensional Rift', 'Quest'), 0).text === 'Quest');
t('members answer swarm.fragaccept only from their leader', /App\.on\('swarm\.fragaccept'[^\n]*\n\s*try \{ if \(e\.source\.characterName !== CONFIG\.leader \|\| isLeader\(\)\) return;/.test(SRC));
t('the order !riftfrag exists (leader) with off / stop', /if \(cmd === '!riftfrag'\) \{/.test(SRC) && /\^\(off\|stop\)\$/.test(SRC));
t('the farm checks every 30 s and ends at the target (dungeon off, Giran)', /fragStop\('everyone has ' \+ FRAG\.target\)/.test(SRC) && /fragCmd\('!dungeon off'\); autoLvl\.stop = true;/.test(SRC));
t('the farm survives a restart (Logs/riftfrag_<leader>.json)', /riftfrag_\$\{Me\.Name\}\.json/.test(SRC));

const PS = fs.readFileSync(path.join(ROOT, 'Dashboard', 'partysettings.js'), 'utf8'), SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), CM = fs.readFileSync(path.join(ROOT, 'Dashboard', 'commands.js'), 'utf8');
t('party settings: the switch, default ON', /riftFragQuest: true \}/.test(PS) && /data-pschk="tactics\.riftFragQuest"/.test(PS));
t('server stores only the OFF choice', /if \(get\('riftFragQuest'\) === false\) t\.riftFragQuest = false;/.test(SV));
t('commands: Farm Dimensional Fragments + Stop', /id: 'riftfrag', [^\n]*tpl: '!riftfrag\[ \{dungeon\}\]'/.test(CM) && /id: 'riftfragoff'[^\n]*tpl: '!riftfrag off'/.test(CM));

console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
