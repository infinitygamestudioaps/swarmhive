// test_tester_1203.js - testers 2026-12-03 (hunting.md): ASSASSINBUFF (#19 Vykaax: "Dark Elf Assassin is taking mage buffs"), HERBPICK (#21 Grigory:
// "how to make bots pick up herbs when they need it? with hive" - "Nope he dont pick up herbs"), RBNOHIT (#18 Grigory: "how to ignore rb" - "nope he
// start hit him"). Pure decisions + source checks (no game, no live files; Scripts/data/class_tree.json is read as the class data the bots use).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const grab = (name) => { const i = SRC.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0; for (let k = SRC.indexOf('{', i); k < SRC.length; k++) { if (SRC[k] === '{') d++; else if (SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };
const blk = (name) => { const a = SRC.indexOf('// ' + name + '-BEGIN'), b = SRC.indexOf('// ' + name + '-END'); return a >= 0 && b > a ? SRC.slice(a, b) : ''; };

// ---------------- ASSASSINBUFF (#19) ----------------
const TREE = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'class_tree.json'), 'utf8').replace(/^﻿/, ''));
const B = new Function(blk('ROLEKIND-PURE') + '\n' + blk('BUFFPLAN-PURE') + '\n' + grab('rkCasterClass') + '\n' + grab('rkMemberCaster') + '\n' + grab('rkBuffFits') +
  '\nreturn { rkCasterClass, rkMemberCaster, rkBuffFits, bpTargets, bpBenefit, ROLE_RE };')();
// the real L2 mystic classes (base / 1st / 2nd / 3rd, Human, Elf, Dark Elf, Orc; Dwarf and Kamael have none)
const MYSTIC = [10, 11, 12, 13, 14, 15, 16, 17, 25, 26, 27, 28, 29, 30, 38, 39, 40, 41, 42, 43, 49, 50, 51, 52, 94, 95, 96, 97, 98, 103, 104, 105, 110, 111, 112, 115, 116];
const ALL = []; for (let i = 0; i <= 57; i++) ALL.push(i); for (let i = 88; i <= 118; i++) ALL.push(i); for (let i = 123; i <= 136; i++) ALL.push(i);
{ const wrong = ALL.filter(id => { const c = B.rkCasterClass(TREE, id); return c === null ? true : c !== MYSTIC.includes(id); });
  t('ASSASSINBUFF: every class id 0-57, 88-118, 123-136 is in class_tree.json and fighter / mystic is right (wrong: ' + (wrong.join(', ') || 'none') + ')', wrong.length === 0); }
t('ASSASSINBUFF: Dark Elf fighters 31-37 (Dark Fighter, Palus Knight, Shillien Knight, Bladedancer, Assassin, Abyss Walker, Phantom Ranger) are fighters', [31, 32, 33, 34, 35, 36, 37].every(id => B.rkCasterClass(TREE, id) === false));
t('ASSASSINBUFF: Dark Elf mystics 38-43 are mystics', [38, 39, 40, 41, 42, 43].every(id => B.rkCasterClass(TREE, id) === true));
t('ASSASSINBUFF: Dark Elf 3rd classes: Shillien Templar 106 / Spectral Dancer 107 / Ghost Hunter 108 / Ghost Sentinel 109 fighters, Storm Screamer 110 / Spectral Master 111 / Shillien Saint 112 mystics',
  [106, 107, 108, 109].every(id => B.rkCasterClass(TREE, id) === false) && [110, 111, 112].every(id => B.rkCasterClass(TREE, id) === true));
t('ASSASSINBUFF: Orc (Raider / Monk lines fighters, Shaman line mystic) and Dwarf (all fighters)', [44, 45, 46, 47, 48, 113, 114, 53, 54, 55, 56, 57, 117, 118].every(id => B.rkCasterClass(TREE, id) === false) && [49, 50, 51, 52, 115, 116].every(id => B.rkCasterClass(TREE, id) === true));
t('ASSASSINBUFF: the class beats the role word (an Assassin with a caster role is a fighter; a Dark Wizard with role dagger is a mage)', B.rkMemberCaster('nuker', 35, TREE) === false && B.rkMemberCaster('healer', 36, TREE) === false && B.rkMemberCaster('dagger', 39, TREE) === true);
t('ASSASSINBUFF: an unknown class falls back to the role word', B.rkMemberCaster('nuker', null, TREE) === true && B.rkMemberCaster('dagger', null, TREE) === false && B.rkMemberCaster('', 999, TREE) === false && B.rkMemberCaster('bishop', undefined, TREE) === true);
t('ASSASSINBUFF: class 0 (Human Fighter) is a real class, not "unknown"', B.rkCasterClass(TREE, 0) === false && B.rkCasterClass(TREE, 10) === true);
t('ASSASSINBUFF: mage buffs (Empower MA_UP, Acumen CASTING_TIME_DOWN, Concentration CANCEL_PROB_DOWN, Wild Magic, Bless the Soul, Mana Regeneration) never on a fighter',
  ['MA_UP', 'CASTING_TIME_DOWN', 'CANCEL_PROB_DOWN', 'MAGIC_CRITICAL_UP', 'MAX_MP_UP', 'MP_REGEN_UP'].every(ab => !B.rkBuffFits(ab, false) && B.rkBuffFits(ab, true)));
t('ASSASSINBUFF: fighter buffs (Might, Haste, Focus, Death Whisper, Guidance, Berserker, Vampiric Rage) never on a mage; shared buffs (Shield, Wind Walk) on both',
  ['PA_UP', 'ATTACK_TIME_DOWN', 'CRITICAL_PROB_UP', 'CRITICAL_DMG_UP', 'HIT_UP', 'BERSERKER', 'VAMPIRIC_ATTACK'].every(ab => B.rkBuffFits(ab, false) && !B.rkBuffFits(ab, true)) && B.rkBuffFits('PD_UP', true) && B.rkBuffFits('PD_UP', false) && B.rkBuffFits('SPEED_UP', false));
{ const members = [{ name: 'Assassin', caster: B.rkMemberCaster('nuker', 35, TREE) }, { name: 'Elder', caster: B.rkMemberCaster('', 43, TREE) }, { name: 'Tank', caster: B.rkMemberCaster('sk', 33, TREE), tank: true }];
  t('ASSASSINBUFF: plan targets "mages" = the Shillien Elder only, "fighters" = Assassin + Shillien Knight', B.bpTargets(['mages'], members, 'Elder').join() === 'Elder' && B.bpTargets(['fighters'], members, 'Elder').join() === 'Assassin,Tank'); }
t('ASSASSINBUFF: the buffer\'s member list (rkMembers) decides caster by class (party list ClassId, else the swarm.pos cls), not by the role word',
  /function rkMembers\(\) \{[\s\S]{0,200}classTree\(\)[\s\S]{0,600}caster: rkMemberCaster\(role, cls, tree\)/.test(SRC) && /livePos\[n\]\.cls/.test(grab('rkMembers')) && /clsOf\(m\.Name, m\)/.test(grab('rkMembers')) && !/caster: ROLE_RE\.caster\.test\(role\) \|\| ROLE_RE\.healer\.test\(role\)/.test(grab('rkMembers')));
t('ASSASSINBUFF: swarm.pos carries my class id (cls) for the other buffers', /cls: num\(Me\.ClassId\), sur: mySurrenders\(\)/.test(SRC));
t('ASSASSINBUFF: the buffer station casts only the buffs that fit the guest\'s class (guest sends guestClassId + role)',
  /App\.emit\('swarm\.station\.req', \{ to: b, guest: Me\.Name, guestObjId: num\(Me\.objId\), guestClassId: num\(Me\.ClassId\), guestRole: String\(state\.role \|\| ''\), tok \}\)/.test(SRC) &&
  /gCaster = rkMemberCaster\(d\.guestRole, [^\n]*\n\s*sk\.target = sk\.target\.filter\(s => rkBuffFits\(s\.ab, gCaster\)\);\s*\n\s*for \(const s of sk\.target\)/.test(SRC));
{ const N = new Function(blk('SRVOPT-PURE') + '\n' + SRC.slice(SRC.indexOf('const NB_FIGHTER_RE'), SRC.indexOf('\n', SRC.indexOf('const NB_FIGHTER_RE'))) + '\n' + grab('soNewbieClassLinks') + '\nreturn { soPickLink, soNewbieClassLinks, SRVOPT };')();
  const L = [{ cmd: 'm', text: 'Mage Buffs' }, { cmd: 'f', text: 'Fighter Buffs' }, { cmd: 'q', text: 'Quest' }];
  const pick = (caster) => { const x = N.soPickLink(N.soNewbieClassLinks(L, caster), N.SRVOPT.newbieWant, N.SRVOPT.newbieAvoid); return x ? x.cmd : ''; };
  t('ASSASSINBUFF: Newbie Helper "Mage Buffs" + "Fighter Buffs": the shortest text no longer wins - a fighter takes Fighter Buffs, a mage Mage Buffs', pick(false) === 'f' && pick(true) === 'm');
  const L2 = [{ cmd: 'w', text: 'Support for Warriors' }, { cmd: 'y', text: 'Support for Mystics' }];
  t('ASSASSINBUFF: Warriors / Mystics wording works the same way', N.soPickLink(N.soNewbieClassLinks(L2, false), N.SRVOPT.newbieWant, N.SRVOPT.newbieAvoid).cmd === 'w' && N.soPickLink(N.soNewbieClassLinks(L2, true), N.SRVOPT.newbieWant, N.SRVOPT.newbieAvoid).cmd === 'y');
  const L3 = [{ cmd: 'g', text: 'Receive support magic' }];
  t('ASSASSINBUFF: a page with one generic buff link (the server picks the set) is untouched', N.soPickLink(N.soNewbieClassLinks(L3, false), N.SRVOPT.newbieWant, N.SRVOPT.newbieAvoid).cmd === 'g' && N.soPickLink(N.soNewbieClassLinks(L3, true), N.SRVOPT.newbieWant, N.SRVOPT.newbieAvoid).cmd === 'g'); }
t('ASSASSINBUFF: soNewbieBuff filters the links by my class before the pick', /const L = soNewbieClassLinks\(L0, nbCaster\);/.test(SRC) && /nbCaster = rkMemberCaster\(state\.role, num\(Me\.ClassId\), classTree\(\)\)/.test(SRC));
{ const D = fs.readFileSync(path.join(ROOT, 'Dashboard', 'buffpage_api.js'), 'utf8');
  t('ASSASSINBUFF: the dashboard Buffs page decides caster by class type first (the same rule as the bots)', /const caster = clsType === 'mystic' \? true : clsType === 'fighter' \? false : \(/.test(D)); }
{ const ac = /const AC_MYSTIC = \[([^\]]*)\]/.exec(SRC), bg = /const MYSTIC = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(ROOT, 'Dashboard', 'beginnergear_logic.js'), 'utf8'));
  const norm = (m) => m ? m[1].split(',').map(Number).sort((a, b) => a - b).join() : '';
  t('ASSASSINBUFF: the other class-id mystic lists (academy AC_MYSTIC, beginner gear MYSTIC) match class_tree.json', norm(ac) === MYSTIC.slice().sort((a, b) => a - b).join() && norm(bg) === norm(ac)); }

// ---------------- HERBPICK (#21) ----------------
const H = new Function(blk('HERBPICK-PURE') + '\nreturn { HERBPICK, herbKind, herbWanted, herbPickAllowed };')();
t('HERBPICK: herb kinds by name', H.herbKind('Herb of Life') === 'hp' && H.herbKind('Greater Herb of Life') === 'hp' && H.herbKind('Superior Herb of Mana') === 'mp' && H.herbKind('Herb of Recovery') === 'hpmp' &&
  H.herbKind('Herb of Power') === 'buff' && H.herbKind('Herb of Atk. Spd.') === 'buff' && H.herbKind('Herb of Casting Spd.') === 'buff' && H.herbKind('Herb of Critical Attack') === 'buff' && H.herbKind('Herb of Speed') === 'buff' &&
  H.herbKind('Adena') === '' && H.herbKind('Soulshot: D-grade') === '' && H.herbKind('Herbivorous Spore') === '');
const W = (o) => H.herbWanted(Object.assign({ name: 'Herb of Life', dist: 100, dz: 0, hp: 60, mp: 60, pattern: '', tries: 0 }, o));
t('HERBPICK: an HP herb only while HP is not full, an MP herb only while MP is not full', W({}) && !W({ hp: 100 }) && W({ name: 'Herb of Mana', hp: 100, mp: 50 }) && !W({ name: 'Herb of Mana', mp: 100 }));
t('HERBPICK: a buff herb always (full HP / MP too)', W({ name: 'Herb of Power', hp: 100, mp: 100 }) && W({ name: 'Herb of Magic', hp: 100, mp: 100 }));
t('HERBPICK: never far from me (> range or another floor) and at most 2 tries per herb', !W({ dist: H.HERBPICK.range + 1 }) && !W({ dz: 400 }) && !W({ tries: 2 }) && W({ dist: H.HERBPICK.range }));
t('HERBPICK: a PickUpPattern that names herbs decides; a pattern about other items does not block herbs', !W({ name: 'Herb of Power', pattern: 'Herb of Life$' }) && W({ name: 'Greater Herb of Life', pattern: 'Herb of Life$' }) && W({ name: 'Herb of Power', pattern: '^Adena$' }));
const A = (o) => H.herbPickAllowed(Object.assign({}, o));
t('HERBPICK: allowed in a normal fight; never off / dead / casting / town / raid / instance / escape / busy / hands off / route walk / while L2Swarm picks itself',
  A({}) && ['off', 'dead', 'casting', 'town', 'raid', 'inst', 'escaping', 'busy', 'handsOff', 'route', 'swarmPicks'].every(k => !A({ [k]: true })));
t('HERBPICK: the herb loop clicks the nearest wanted herb and holds the script fight while walking onto it', /DropList\.forEach\(it => \{\s*const name = [^\n]*if \(!herbKind\(name\)\) return;[\s\S]{0,400}herbWanted\(\{ name, dist: d,[\s\S]{0,500}HERB\.holdUntil = now\(\) \+ HERBPICK\.holdMs;[\s\S]{0,300}Send\.Action\(best\.id\);/.test(SRC) &&
  /if \(!force && now\(\) - NNAV\.lastAtk < 1000\) return;\s*\n\s*if \(typeof HERB !== 'undefined' && now\(\) < HERB\.holdUntil\) return;/.test(SRC));
t('HERBPICK: L2Swarm\'s own pickup running (its combat + PickUp, outside the guard) leaves herbs to it; pickup_rules.json herbs:false = off',
  SRC.includes('swarmPicks = !!(IsInCombat && Options.PickUp && !(NNAV && NNAV.on))') && /HERB\.off = !!\(j && j\.herbs === false\)/.test(SRC));

// ---------------- RBNOHIT (#18) ----------------
const R = new Function(blk('RBNOHIT-PURE') + '\nreturn { RBNEAR, rbNearHold };')();
t('RBNOHIT: a living raid boss near while Hive fights = the script-fight guard (no L2Swarm combat box)', R.rbNearHold({ hiveFights: true, bosses: [{ dist: 1800, dz: 50 }], lastSeenAgo: 0 }));
t('RBNOHIT: far / another floor = no guard; the guard holds 20 s after the boss was last near, then ends', !R.rbNearHold({ hiveFights: true, bosses: [{ dist: R.RBNEAR.r + 10, dz: 0 }], lastSeenAgo: -1 }) && !R.rbNearHold({ hiveFights: true, bosses: [{ dist: 500, dz: 900 }], lastSeenAgo: -1 }) &&
  R.rbNearHold({ hiveFights: true, bosses: [], lastSeenAgo: 5000 }) && !R.rbNearHold({ hiveFights: true, bosses: [], lastSeenAgo: R.RBNEAR.holdMs + 1 }));
t('RBNOHIT: hands off / Fight with L2Swarm / Hive skills off (the player\'s own combat) = untouched', !R.rbNearHold({ hiveFights: false, bosses: [{ dist: 100, dz: 0 }], lastSeenAgo: 0 }));
t('RBNOHIT: noNativeNav switches the guard on for a raid boss near (outside towns)', /else v = catacombs\(\)\.some\([^\n]*\n\s*if \(!v && rbNearGuard\(\)\) v = true;/.test(SRC));
t('RBNOHIT: only a window that would run L2Swarm combat and lets Hive fight (leader / solo, not hands off, Hive skills on, not Fight with L2Swarm)',
  /hive = \(isLeader\(\) \|\| \(typeof soloChar === 'function' && soloChar\(\)\)\) && !handsOffMe\(\) && hiveSkillsOn\(\) && !sfOwnsCombat\(\) && !recHold\(\);/.test(grab('rbNearGuard')) && /raidHardOutside\(m\)/.test(grab('rbNearGuard')));
t('RBNOHIT: the last-line refusals (srvAttack, skills at a creature, area skills) know the bosses by name + level too',
  /const raidHardOutside = \(m\) => !!m && \(raidTitledOutsideRaid\(m\) \|\| \(raidBossOutsideRaid\(m\) && /.test(SRC) && /function raidNeverRefuse\(m, what\) \{\s*if \(!m \|\| !raidHardOutside\(m\)\) return false;/.test(SRC) && /&& raidHardOutside\(m\)\); \} catch \(e\) \{ return false; \} \}/.test(grab('raidNearNow')) &&
  /function srvAttack\(id\) \{[^\n]*raidNeverRefuse\(m, 'attack'\)/.test(SRC));
t('RBNOHIT: a raid boss stays never-fought (ignoredMobHard) and one that hits me is fled from (bossFlee) - also outside lead mode',
  /const ignoredMobHard = \(m\) => [^\n]*raidBossOutsideRaid\(m\)/.test(SRC) && /setInterval\(\(\) => \{\s*if \(!state\.role \|\| !IsCharacterReady\(\) \|\| Me\.IsDead\) return;[^\n]*RBNOHIT[\s\S]{0,900}if \(a && raidBossOutsideRaid\(a\)[^\n]*\{\s*lastIgnoreStep = now\(\);\s*bossFlee\(a, true\);/.test(SRC));
t('RBNOHIT: self-defence never fights an ignored (hard) monster back', /if \(ignoredMobHard\(mob\)\) return;/.test(SRC));

console.log(`testers 2026-12-03: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
