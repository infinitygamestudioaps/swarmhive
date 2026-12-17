// AOENOPULL-2026-12-10 guard (combat.md R17): an AoE from anyone but the tank never hits a monster that is not fighting us yet.
// Vykaax #swarmhive 2026-12-10 21:34: "the Necro ... goes crazy and aggros everything and dies lol / Mass Gloom + Corpse Burst was too much,
// the tank and warlord couldn't protect him".
//   node docs/plan/tools/test_aoenopull.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

/** the source of `function <name>(...) { ... }` (brace matched) */
function fnSrc(name) {
  const i = SRC.indexOf('function ' + name + '('); if (i < 0) return null;
  let d = 0, j = SRC.indexOf('{', i);
  for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; }
  return SRC.slice(i, j + 1);
}

// ---- the real helpers in a sandbox: me (1), the tank (2), monsters around the necro's target
const ctx = {
  Me: { objId: 1, X: 0, Y: 0 }, mobs: [], posHits: {}, now: () => 1e6, num: (v) => Number(v) || 0,
  livePosByObj: (id) => id === 2 ? { name: 'Tank' } : null, ignoredMob: (m) => /Treasure Chest/.test(m.Name),
};
ctx.snapMobs = () => ctx.mobs;
vm.createContext(ctx);
vm.runInContext(fnSrc('castMobOnUs') + '\n' + fnSrc('aoeFreeMobs'), ctx);
const mob = (id, x, y, target, extra) => Object.assign({ objId: id, Name: 'Lavasaurus', X: x, Y: y, IsDead: false, TargetObjId: target }, extra || {});

// the replay: 3 monsters on the tank around the target + 4 idle ones in the blast radius (an aggressive kind that has not seen us)
ctx.mobs = [mob(10, 1000, 0, 2), mob(11, 1060, 20, 2), mob(12, 980, -40, 1), mob(20, 1100, 60, 0), mob(21, 900, 90, 0), mob(22, 1150, -80, 0), mob(23, 1040, 140, 0)];
t('necro replay: 4 idle monsters in the Mass Gloom radius are counted as free', ctx.aoeFreeMobs(1000, 0, 250) === 4);
ctx.mobs = ctx.mobs.slice(0, 3);
t('only monsters fighting us (on the tank or on me) -> 0 free, the AoE may go', ctx.aoeFreeMobs(1000, 0, 250) === 0);
ctx.mobs.push(mob(30, 1010, 10, 0, { IsDead: true }), mob(31, 1500, 0, 0), mob(32, 1020, 0, 0, { Name: 'Treasure Chest' }));
t('dead monsters, monsters outside the radius and ignored monsters (chests) do not block', ctx.aoeFreeMobs(1000, 0, 250) === 0);
ctx.posHits[40] = { at: 1e6 - 3000, target: 2 };
ctx.mobs.push(mob(40, 1030, 30, 0));
t('a monster that hit the tank 3 s ago (target not reported) counts as fighting us', ctx.aoeFreeMobs(1000, 0, 250) === 0);
ctx.posHits[40] = { at: 1e6 - 9000, target: 2 };
t('... but not 9 s after its last hit', ctx.aoeFreeMobs(1000, 0, 250) === 1);
ctx.mobs.push(mob(41, 1030, 30, 77));
t('a monster fighting another player (not one of us) is free: an AoE would pull it', ctx.aoeFreeMobs(1000, 0, 250) === 2);

// ---- the gate in crLive
const cr = fnSrc('crLive') || '';
t('crLive: every AoE row (aoe / aoe-self) of a non-tank asks aoeFreeMobs and is off when it finds one',
  /AOENOPULL[\s\S]*s\.cr\.a === 'aoe' \|\| s\.cr\.a === 'aoe-self'\) && (?:!aoeImTank\(\)|\(!aoeImTank\(\) \|\| w\.noPull\))(?: && !\(w\.noPull && !pvGate\.check\))?(?: && \(w\.noPull \|\| \(aoeSafeOn\(tsw\) && !aoeAlwaysOk\(s\.name, s\.ab\)\)\))?\) \{[\s\S]*aoeFreeMobs\([\s\S]*if \(s\.crFree > 0\) s\.crOk = false/.test(cr));
t('crLive: aoe-self is measured around me, aoe around the target, radius at least 150 + 50 margin',
  /cx = s\.cr\.a === 'aoe-self' \? Me\.X : T\.X/.test(cr) && /Math\.max\(150, num\(s\.cr\.radius\)\) \+ 50/.test(cr));
vm.runInContext(fnSrc('aoeImTank'), ctx);
t('aoeImTank: no role table (sandbox) = not the tank, never a throw', ctx.aoeImTank() === false);
ctx.ROLE_RE = { tank: /^(tank|sk|paladin|darkavenger|templeknight)$/ }; ctx.state = { role: 'sk' };
t('the tank is exempt (its AoE aggro is meant to pull)', ctx.aoeImTank() === true);
ctx.state.role = 'necromancer';
t('a necromancer is not the tank', ctx.aoeImTank() === false);
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
