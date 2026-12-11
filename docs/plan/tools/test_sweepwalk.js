// SWEEPWALK 2026-12-11 (combat.md SPOIL; Vykaax / Grigory: Sweeper Festival almost never used): the spoiler steps (max 450) to where the
// Sweeper Festival reaches more spoiled corpses - never through a wall, into a deadly zone, with hands off, in Swarm Combat or below 50 % HP.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
const a = SRC.indexOf('// SPOIL-PURE-BEGIN'), b = SRC.indexOf('// SPOIL-PURE-END');
const P = new Function(SRC.slice(a, b) + '\nreturn { sweepClusterPick, SPOIL_DEF };')();
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const C = P.SPOIL_DEF, me = { x: 0, y: 0 };
const two = [{ id: 1, x: 300, y: 0 }, { id: 2, x: 420, y: 0 }];
const r1 = P.sweepClusterPick(two, me, C, 450);
t('two corpses 300 / 420 away (none in reach): a step to reach both', r1 && r1.n === 2 && r1.d <= 450, r1);
t('the step point reaches both within the cast radius', r1 && two.every(c => Math.hypot(c.x - r1.x, c.y - r1.y) <= 170));
t('both already in reach where I stand: no step', P.sweepClusterPick([{ id: 1, x: 50, y: 0 }, { id: 2, x: -60, y: 0 }], me, C, 450) === null);
t('one corpse only: no step (the plain Sweeper takes it)', P.sweepClusterPick([{ id: 1, x: 300, y: 0 }], me, C, 450) === null);
t('a group too far (900): no step', P.sweepClusterPick([{ id: 1, x: 900, y: 0 }, { id: 2, x: 950, y: 0 }], me, C, 450) === null);
t('corpses with 3 failed sweeps do not count', P.sweepClusterPick([{ id: 1, x: 300, y: 0, tries: 3 }, { id: 2, x: 420, y: 0, tries: 3 }], me, C, 450) === null);
const r3 = P.sweepClusterPick([{ id: 1, x: 100, y: 0 }, { id: 2, x: 330, y: 0 }, { id: 3, x: 350, y: 60 }, { id: 4, x: 380, y: -40 }], me, C, 450);
t('a group of 3 beats the 1 in reach where I stand', r3 && r3.n >= 3, r3);
const s = SRC.slice(SRC.indexOf('// SWEEPWALK-2026-12-11: a short step'), SRC.indexOf('const sp = sweepPick('));
t('host: only with the festival ready + MP, at most every 4 s', /sf && sf\.ready && mp >= num\(sf\.mp\) && now\(\) - \(spoilState\.sweepWalkAt \|\| 0\) > 4000/.test(s));
t('host: never below 50 % HP, with hands off or in Swarm Combat', s.includes('num(Me.HpPercent) >= 50 && !handsOffMe() && !aoeStack && !(typeof swarmFightNow === \'function\' && swarmFightNow())'));
t('host: never through a wall or across a deadly zone', s.includes('canSee({ x: P.x, y: P.y, z: Me.Z })') && s.includes('!deadlyLine({ x: meX, y: meY, z: Me.Z }, { x: P.x, y: P.y, z: Me.Z })'));
t('host: Follow Attack paused for the step and given back', s.includes('Options.FollowAtk = false') && /finally \{ try \{ if \(faW && !Me\.IsDead\) Options\.FollowAtk = true;/.test(s));
// AOESTACK (owner 2026-12-11: "account for the stack on one spot rule for AOE parties ... Sweeper Festival can still be used in AOE groups")
const st = SRC.slice(SRC.indexOf('async function spoilerStep('), SRC.indexOf('// 2) spoil the target', SRC.indexOf('async function spoilerStep(')));
t('AOESTACK: an AOE party = a team in aoe_teams.json (on or off) or the AOE team running', /function aoeStackMine\(\)[\s\S]{0,700}v = !!\(\(j\.teams \|\| \{\}\)\[CONFIG\.leader\]\);[\s\S]{0,120}aoeActive\(aoeCfg\(\)\)/.test(SRC));
t('AOESTACK: no Sweeper step in an AOE party', st.includes('!handsOffMe() && !aoeStack &&'));
t('AOESTACK: the festival is still cast there, from the spot (corpses within its radius of me)', st.includes('corpses: aoeStack ? corpses.filter(c => c.d <= C.sweepRadius) : corpses'));
t('AOESTACK: a plain Sweeper only on a corpse at the stack (80), else the festival from the spot, else nothing', st.includes("if (aoeStack && sp && sp.do === 'sweep') { const c0 = corpses.find(c => c.id === sp.id); if (c0 && c0.d > 80) sp = (sf && sf.ready && mp >= num(sf.mp)) ? { do: 'festival'"));
t('AOESTACK: the next monster to spoil is picked within 150 only in an AOE party (600 otherwise)', SRC.includes('if (d > (spAoe ? 150 : 600) ||'));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
