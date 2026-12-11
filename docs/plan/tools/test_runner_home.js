// RUNNERHOME-2026-12-11 guard (crafter.md R9 RUNNERHOME): after a hand-over the runner ports home from next to the party it served:
// no fight, no walk "out of aggro range" alone. Replay of Vykaax's vRunner (2026-12-09/10, logs from the owner 2026-12-11): 5 deaths,
// 4 in Antharas' Lair, each 15-30 s after "handover OK", either "alone: fighting off the monsters on me first (before .giran)" or
// "moving out of aggro range inside Antharas' Lair: the hallway (no monsters) (387-731 away)".
//   node docs/plan/tools/test_runner_home.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
function fnSrc(name, kw) {
  const i = SRC.indexOf((kw || 'function ') + name + '('); if (i < 0) return null;
  let d = 0, j = SRC.indexOf('{', i);
  for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; }
  return SRC.slice(i, j + 1);
}

(async () => {
  // ---- waitCombatClear in no-fight mode, with a virtual clock
  let clock = 0;
  const ctx = { attacks: [], stops: 0, near: 0, combatFor: 6000, Me: { IsDead: false, IsAttacking: true, Level: 80 },
    now: () => clock, sleep: async (ms) => { clock += ms; }, num: (v) => Number(v) || 0, isHealerRole: () => false,
    srvAttack: (id) => ctx.attacks.push(id), stopCombatG: () => { ctx.stops++; ctx.Me.IsAttacking = false; }, note: () => { },
    Target: null, CRUNS: { trip: {} },
    escAttackers: () => [{ id: 77, n: 'Drakos Assassin', lvl: 79, hitMe: true, dist: 50 }], fightOffPick: (L) => L[0] || null };
  ctx.combatInfo = () => ({ in: clock < ctx.combatFor, why: ['hit by Drakos Assassin'] });
  vm.createContext(ctx);
  vm.runInContext(fnSrc('waitCombatClear', 'async function ') + '\nthis.wcc = waitCombatClear;', ctx);
  const r = await ctx.wcc(120000, 2000, { noFight: true, stayNear: () => { ctx.near++; } });
  t('no-fight mode: the runner never attacks the monster hitting it (vRunner "fighting off the monsters on me first")', ctx.attacks.length === 0);
  t('no-fight mode: a running auto-attack is stopped', ctx.stops >= 1 && ctx.Me.IsAttacking === false);
  t('no-fight mode: while in combat it keeps calling stayNear (next to the party that protects it)', ctx.near >= 10);
  t('no-fight mode: once the party has cleared the monsters (combat flag gone 2 s) the port may go', r.ok === true && /no fight/.test(r.why));
  clock = 0; ctx.attacks = []; ctx.combatFor = 1e9;
  const r2 = await ctx.wcc(10000, 2000, { noFight: true });
  t('no-fight mode: still in combat at the end = not sent (never a port mid-combat), and still no attack', r2.ok === false && ctx.attacks.length === 0);
  clock = 0; ctx.attacks = []; ctx.combatFor = 3000; ctx.CRUNS.trip = null;
  await ctx.wcc(20000, 2000);
  t('without the option (a normal character) the old fight-off is unchanged', ctx.attacks.length >= 1);

  // ---- the protector choice
  const c2 = { num: (v) => Number(v) || 0 }; vm.createContext(c2); vm.runInContext(fnSrc('crunProtector') + '\nthis.cp = crunProtector;', c2);
  const me = { x: 125016, y: 110968, z: -3136 }, T = 1e6;
  const mates = [{ name: 'GreenHeal', x: 125050, y: 110990, z: -3130, at: T, healer: true }, { name: 'GreenFour', x: 125300, y: 111100, z: -3140, at: T },
    { name: 'GreenDead', x: 125020, y: 110970, z: -3136, at: T, dead: true }, { name: 'GreenStale', x: 125020, y: 110970, z: -3136, at: T - 60000 },
    { name: 'GreenBelow', x: 125020, y: 110970, z: -3700, at: T }, { name: 'GreenFar', x: 130000, y: 110968, z: -3136, at: T }];
  const P = c2.cp(me, mates, T);
  t('protector: a living, fresh, same-floor non-healer of the served party first (GreenFour), not the healer, the dead, a stale or a far one', P && P.name === 'GreenFour');
  t('protector: only a healer near -> the healer', c2.cp(me, [mates[0]], T).name === 'GreenHeal');
  t('protector: nobody usable -> null (no walk anywhere)', c2.cp(me, mates.slice(2), T) === null);

  // ---- the wiring
  const tc = fnSrc('townCommand', 'async function ') || '';
  t('townCommand: the runner-home port skips the "before .town" regroup (no walk out of aggro range alone)', /!opts\.noHold && !opts\.runnerHome && [^\n]*teamRegroupBeforePort/.test(tc));
  t('townCommand: the runner-home port waits for the combat flag in no-fight mode next to the party', /waitCombatClear\(120000, 2000, opts\.runnerHome \? \{ noFight: true, stayNear: opts\.stayNear \} : null\)/.test(tc));
  const homes = SRC.match(/townCommand\('runner: back to the crafter', 'Giran', \{ only: true, runnerHome: true, stayNear: crunStayNear\(c\.party\) \}\)/g) || [];
  const plain = SRC.match(/townCommand\('runner: back to the crafter', 'Giran', \{ only: true \}\)/g) || [];
  t('crunServe: both "back to the crafter" ports use the runner-home mode with the served party (' + homes.length + ' / 2)', homes.length === 2 && plain.length === 0);
  // ---- RUNNERSNEAK (owner 2026-12-11): stealth on the whole trip + mana potions so it never runs dry
  const a = SRC.indexOf('// RUNNERSNEAK-PURE-BEGIN'), b = SRC.indexOf('// RUNNERSNEAK-PURE-END');
  const c3 = {}; vm.createContext(c3); vm.runInContext(SRC.slice(a, b) + '\nthis.R = { RUNNERSNEAK, runnerPotBuy, runnerDrinkDue, runnerSneakOverride };', c3);
  const R = c3.R;
  t('mana potions: 120 in the bag -> buy up to 500 (380); 300 or more -> nothing', R.runnerPotBuy(120) === 380 && R.runnerPotBuy(300) === 0 && R.runnerPotBuy(0) === 500);
  const base = { trip: true, town: false, dead: false, mpPct: 40, have: 200, lastAt: 0, now: 10000 };
  t('drink: on a trip in the field below 50 % MP -> a mana potion', R.runnerDrinkDue(base) === true);
  t('drink: not above 50 %, not in town, not dead, not off a trip, not without potions, not twice within 3 s',
    !R.runnerDrinkDue(Object.assign({}, base, { mpPct: 60 })) && !R.runnerDrinkDue(Object.assign({}, base, { town: true })) && !R.runnerDrinkDue(Object.assign({}, base, { dead: true }))
    && !R.runnerDrinkDue(Object.assign({}, base, { trip: false })) && !R.runnerDrinkDue(Object.assign({}, base, { have: 0 })) && !R.runnerDrinkDue(Object.assign({}, base, { lastAt: 8000 })));
  t('stealth: the runner on a trip overrides "Hive picks my skills" OFF; nobody else, never off a trip',
    R.runnerSneakOverride({ runner: true, trip: true }) && !R.runnerSneakOverride({ runner: false, trip: true }) && !R.runnerSneakOverride({ runner: true, trip: false }));
  t('stealth keeper: "Hive picks my skills" OFF returns only when the runner override is off (vRunner: no stealth cast in 2 days)',
    /if \(typeof hiveSkillsOn === 'function' && !hiveSkillsOn\(\) && !rsOver\) return;/.test(SRC) && !/if \(typeof hiveSkillsOn === 'function' && !hiveSkillsOn\(\)\) return;\s+\/\/ HIVESW: Hive picks my skills OFF = never touch my toggles \(also the solo sneak\)/.test(SRC));
  const serve = fnSrc('crunServe', 'async function ') || '';
  t('crunServe: mana potions + the no-stealth warning before the trip to the party', /await crunSneakPrep\(say\)[\s\S]*\/\/ 2\. to the party/.test(serve));
  t('crunSneakPrep: warns when the runner has no stealth skill, buys at the Giran grocer as essential',
    /!runnerHasStealth\(\)\) say\('WARNING: I have no stealth skill/.test(SRC) && /buyAt\(npc, \[\{ id: RUNNERSNEAK\.potId, name: 'Mana Potion', count: buy \}\], 'runner: mana potions for stealth', true\)/.test(SRC));
  console.log(`\n${n - bad}/${n} ok`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
