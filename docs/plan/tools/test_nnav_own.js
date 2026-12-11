// NNAVOWN-2026-10-15: with "Hive picks my skills" OFF the dungeon guard never switches off the player's assist (FollowAtk) or L2Swarm combat
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(process.env.SWARM_JS || path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
// SWARMKEEP-2026-11-03: hands off / Fight with L2Swarm also count as the player's fight (extra || terms after !hiveSkillsOn())
// SFDUNGEON-2026-12-10 (combat.md R7/R8): the terms moved into the pure sfGuardOwn(o) (+ a Fight-with-L2Swarm member in the fight phase)
ok(/const ownFight = \(\(\) => \{ try \{ return sfGuardOwn\(\{ skillsOff: !hiveSkillsOn\(\), handsOff: handsOffMe\(\), sfLeader: sfOwnsCombat\(\), sfMemberPhase: sfMem \}\); \} catch \(e\) \{ return false; \} \}\)\(\);/.test(src), 'the guard knows when the player owns the fight');
{ const i = src.indexOf('// SFDUNGEON-PURE-BEGIN'), j = src.indexOf('// SFDUNGEON-PURE-END', i + 1);
  const G = i >= 0 && j > i ? new Function(src.slice(i, j) + '\nreturn sfGuardOwn;')() : null;
  ok(!!G && G({ skillsOff: true }) && G({ handsOff: true }) && G({ sfLeader: true }) && G({ sfMemberPhase: true }) && !G({ skillsOff: false, handsOff: false, sfLeader: false, sfMemberPhase: false }) && !G(),
    'sfGuardOwn: skills OFF / hands off / Fight with L2Swarm (leader or member fight phase) = the player owns the fight; none of them = Hive'); }
ok(src.includes("if (!ownFight) { try { NNAV.atkSaved = !!(NNAV.atkSaved || Options.FollowAtk); if (Options.FollowAtk) Options.FollowAtk = false; } catch (e) { } }"), 'entering the guard: FollowAtk untouched when skills are off');
ok(src.includes("try { if (Options.FollowAtk && !ownFight) { NNAV.atkSaved = true; Options.FollowAtk = false; } } catch (e) { }"), 'holding the guard: FollowAtk untouched when skills are off');
ok((src.match(/IsInCombat && !ownFight/g) || []).length === 2, 'L2Swarm combat is not stopped when skills are off (enter + hold)');
console.log(`nnav own: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
