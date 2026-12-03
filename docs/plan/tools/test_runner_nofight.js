// test_runner_nofight.js - requirement crafter.md (runner) + hold.md (stop means stop) (RUNNERNOFIGHT-2026-12-03, tester #17 Vykaax 2026-12-02:
// "Why is my runner just out having a good time fighting in DV?" - vRunner, its own party, in Dragon Valley fighting Drakos).
// Root cause: the runner's party is ON, so the stop guard treated it as a hunting party and its self-defence opened L2Swarm's own combat in a
// 1200 square (defendHow 'square') - L2Swarm then picks every monster in that square and pulls the next aggressive one, for ever in DV, and the
// runner tick waits while "fighting". A stale 'autolevel' mode made "the hunt's combat owns the fight". Now the runner fights back only the
// monster that hits it (script attack), the stop guard switches L2Swarm's combat off on it, and only owner-started fights keep theirs.
// Pure functions + source checks (no game, no live files). Exit 1 on a failure.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(process.env.SWARM_JS || path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const grab = (name) => { const i = SRC.indexOf('function ' + name + '('); if (i < 0) return ''; let d = 0; for (let k = SRC.indexOf('{', i); k < SRC.length; k++) { if (SRC[k] === '{') d++; else if (SRC[k] === '}' && --d === 0) return SRC.slice(i, k + 1); } return ''; };
const blk = (b, e) => { const i = SRC.indexOf(b), j = SRC.indexOf(e, i); return i >= 0 && j > i ? SRC.slice(i, j) : ''; };
const RB = blk('// RUNNERNOFIGHT-PURE-BEGIN', '// RUNNERNOFIGHT-PURE-END'), SB = blk('// STOPCALM-PURE-BEGIN', '// STOPCALM-PURE-END');
t('RUNNERNOFIGHT-PURE + STOPCALM-PURE blocks present', !!RB && !!SB);
const P = new Function(SB + '\n' + RB + '\nreturn { runnerDefendHow, runnerCalmView, runnerHunting, stopCalmDecide, defendHow };')();

// ---- pure ----
t('runner: self-defence is ALWAYS a script hit on the monster on it (never the 1200 square / tight square = L2Swarm combat)', ['square', 'tight', 'script'].every(h => P.runnerDefendHow(true, h) === 'script'));
t('everyone else keeps their decided way (a hunting party near its monster: the 1200 square)', P.runnerDefendHow(false, 'square') === 'square' && P.runnerDefendHow(false, 'tight') === 'tight');
{ const v = P.runnerCalmView(true, false, true, false);
  t('stop guard: the runner counts as stopped even though its party is ON; a stale hunting mode is no "busy"', v.stopped === true && v.busy === false);
  const d1 = P.stopCalmDecide({ stopped: v.stopped, busy: v.busy, inCombat: true, ownCombat: false, targetId: 0, attackerId: 0, attackerFresh: false });
  t('stop guard on the runner: L2Swarm combat on with nothing hitting it = switched OFF (no new Drakos pulled)', d1 === 'stop');
  const d2 = P.stopCalmDecide({ stopped: v.stopped, busy: v.busy, inCombat: true, ownCombat: false, targetId: 5, attackerId: 9, attackerFresh: true });
  t('stop guard on the runner: something hitting it = combat off + hit THAT monster (it still survives)', d2 === 'retarget'); }
{ const v = P.runnerCalmView(true, false, false, true);
  t('a fight the owner started on purpose (raid / instance / quest / order) stays the runner\'s fight', v.busy === true && P.stopCalmDecide({ stopped: v.stopped, busy: v.busy, inCombat: true }) === 'none'); }
{ const v = P.runnerCalmView(false, false, true, false);
  t('a hunting party is unchanged (not stopped, its busy as before)', v.stopped === false && v.busy === true && P.stopCalmDecide({ stopped: v.stopped, busy: v.busy, inCombat: true }) === 'none'); }
t('runner with a stale autolevel mode: not "hunting" (self-defence acts itself instead of leaving it to a hunt combat)', P.runnerHunting(true, true, false) === false);
t('runner in a raid / instance the owner put it in: the raid rules still own it', P.runnerHunting(true, true, true) === true);
t('others: hunting as before', P.runnerHunting(false, true, false) === true && P.runnerHunting(false, false, false) === false);

// ---- source ----
const nf = grab('runnerNoFightMe'), of = grab('runnerOwnerFight');
t('runnerNoFightMe = runner mode ON for me and not hands off', /runnerModeMe\(\) && !handsOffMe\(\)/.test(nf));
t('runnerOwnerFight = raid / instance / quest / escape / recorder / an order only (no leveling / farm mode)', /inRaid\(\) \|\| inst\.on/.test(of) && /questRun\.active/.test(of) && /recHold\(\)/.test(of) && /userOrder\.name/.test(of) && !/autolevel|farm/.test(of));
t('stop guard uses the runner view', /const rv = runnerCalmView\(runnerNoFightMe\(\), stopCalmStopped\(\), stopCalmBusy\(\), runnerOwnerFight\(\)\);[^\n]*\n\s*const d = stopCalmDecide\(\{ stopped: rv\.stopped, busy: rv\.busy,/.test(SRC));
t('self-defence: the runner is never "hunting" by a stale mode', /const runnerMe = runnerNoFightMe\(\);[^\n]*\n\s*const hunting = runnerHunting\(runnerMe, !walkDef && \(inRaid\(\) \|\| state\.mode === 'autolevel' \|\| state\.mode === 'raidclear'\), inRaid\(\) \|\| inst\.on\);/.test(SRC));
t('self-defence: the runner takes the script way (no combatSquare / startCombatG for it)', /const how = runnerDefendHow\(runnerMe && !runnerOwnerFight\(\), memberDefendHow\(/.test(SRC) && /if \(how === 'script'\) \{\s*if \(IsInCombat\) stopCombatG\(\);/.test(SRC));
t('the runner still fights off what hits it on a trip / before a port (FIGHTOFF waitCombatClear unchanged, level + 5 rule kept)', /if \(foe && onTrip && num\(foe\.lvl\) > num\(Me\.Level\) \+ 5\)/.test(grab('waitCombatClear')) && /if \(!isHealerRole\(\)\) \{ try \{ if \(num\(Target && Target\.objId\) !== foe\.id \|\| !Me\.IsAttacking\) \{ srvAttack\(foe\.id\); fought\+\+; \} \} catch \(e\) \{ \} \}/.test(grab('waitCombatClear')));
t('the runner never levels (RUNNERMODE kept)', /if \(runnerModeMe\(\)\) \{ note\('leveling: not for me - I am the runner/.test(SRC));
t('marker RUNNERNOFIGHT-2026-12-03 in swarm.js', (SRC.match(/RUNNERNOFIGHT-2026-12-03/g) || []).length >= 3);

console.log(`runner no fight: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
