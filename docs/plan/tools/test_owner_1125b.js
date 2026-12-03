// OFFLINE TEST: owner 2026-11-25 "Fix 1-4" (after v1.14.8) - the root causes found in today's deaths / wall refusals:
//   NNWALL       nnFight (dungeon guard script fight) never takes a set-aside target (selection or last attacker) - Spoiler11 / Spoiler7
//                attacked the same ledge archer ~1/s for 6-14 min; a set-aside selection is cancelled once
//   PLCOVER      a power-level leveler keeps "my healer covers me" (no solo limits / no early flee / no level cap) only while the healer is
//                fresh, alive and within 2500 - Inspector1 died twice alone while Healer1 sat in Giran 89k away
//   BALLDUNGEON  the caster group's ball pull-back follows the hold's CRUMAHOLD rules: in a dungeon only a short way (2500) or fight it out,
//                max 3 per 3 min, stuck twice = no more - academy group 3 died 6 times walking into the walls of Cruma floor 1
//   SIMROSTER    the brain-host simulators pin their own party (the live roster changed: Crafter1 crafter / collector / Hands off)
// Never touches the game, MCP or live data.   node docs/plan/tools/test_owner_1125b.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fails = 0;
const t = (m, c) => { if (c) { pass++; console.log('ok   ' + m); } else { fails++; console.log('FAIL ' + m); } };
const grab = (name) => { const i = SRC.indexOf('\nfunction ' + name + '('); if (i < 0) return null; let d = 0, j = SRC.indexOf('{', i); for (let k = j; k < SRC.length; k++) { if (SRC[k] === '{') d++; else if (SRC[k] === '}' && --d === 0) return SRC.slice(i + 1, k + 1); } return null; };

// ---- NNWALL: nnFight in a sandbox
{
  const src = grab('nnFight'); t('NNWALL: nnFight found', !!src);
  const run = (o) => {
    const T = { t: 100000 }, calls = { atk: [], cancel: 0, sel: [] };
    const mob = { objId: 77, X: 300, Y: 0, Z: 0, IsDead: false, HpPercent: 100, Name: 'Fiend Archer' };
    const black = {}; if (o.black) black[77] = T.t + 120000;   // the 2nd set-aside (2 min) outlasts the 10 s of the run
    const sb = {
      NNAV: { wantCombat: true, on: true, lastAtk: 0, n: 0, zone: null }, Me: { IsDead: false, X: 0, Y: 0, Z: 0, IsAttacking: false, IsSitting: false, Level: 60 },
      isHealerRole: () => false, IsCharacterReady: () => true, inRaid: () => false, state: { mode: 'autolevel' }, inst: { on: false }, isLeader: () => true,
      noMelee: () => false, raidOwnsTargeting: () => false, raidSeq: null, zState: { layered: false }, ignoredMob: () => false, meSnap: () => ({ X: 0, Y: 0, Z: 0 }),
      Target: o.selected ? { objId: 77 } : null, mobById: (id) => (Number(id) === 77 ? mob : null), huntBlacklisted: (id) => !!(black[id] && black[id] > T.t),
      lastAttackerOnMe: o.attacker ? { id: 77, at: T.t - 1000 } : { id: 0, at: 0 }, now: () => T.t, num: (v) => Number(v) || 0,
      Send: { RequestTargetCancel: () => { calls.cancel++; }, Action: (id) => { calls.sel.push(id); } },
      snapMobs: () => [Object.assign({}, mob, { ref: mob })], autoLvl: { zone: null }, soloChar: () => false, soloMobList: () => [], soloRaidSpots: () => [],
      inHuntRoom: () => true, foreignTagged: () => false, npcLevel: () => 60, soloPullOk: () => ({ ok: true }), SOLOSAFE: { levelAbove: 3 },
      rest: { sitting: false }, standUp: () => { }, casterOwnsAttacks: () => false, srvAttack: (id) => { calls.atk.push(id); }, memberRoute: { id: 0 },
      DropList: [], Options: {}, partyMember: () => null, CONFIG: { leader: 'Me' }, cursedAllowed: () => false, cursedDrop: () => false,
    };
    vm.createContext(sb); vm.runInContext(src, sb);
    for (let i = 0; i < 10; i++) { T.t += 1000; sb.nnFight(true); sb.nnFight(false); }
    return { calls, n: sb.NNAV.n };
  };
  let r = run({ selected: true, black: true });
  t('NNWALL: a set-aside SELECTED target -> 0 attacks in 10 s (was ~1/s), NNAV.n unchanged', r.calls.atk.length === 0 && r.n === 0);
  t('NNWALL: the set-aside selection is cancelled ONCE (not every tick)', r.calls.cancel === 1);
  r = run({ attacker: true, black: true });
  t('NNWALL: a set-aside LAST ATTACKER -> 0 attacks', r.calls.atk.length === 0);
  r = run({ selected: true, black: false });
  t('NNWALL control: the same target NOT set aside is still attacked (normal fights untouched)', r.calls.atk.length > 0 && r.calls.cancel === 0);
  r = run({ attacker: true, black: false });
  t('NNWALL control: a last attacker not set aside is still fought', r.calls.atk.length > 0);
  t('NNWALL: both early branches of nnFight ask huntBlacklisted', /huntBlacklisted\(num\(tid\)\)/.test(src) && /lastAttackerOnMe\.at < 6000 && !huntBlacklisted\(num\(lastAttackerOnMe\.id\)\)/.test(src));
}

// ---- PLCOVER
{
  const P = new Function('var PLX = { healerGone: 2500 };\n' + grab('plCoveredDecide') + '\nreturn plCoveredDecide;')();
  t('PLCOVER: healer alive within 2500 = covered', P({ healerAlive: true, healerDist: 600 }) === true && P({ healerAlive: true, healerDist: 2500 }) === true);
  t('PLCOVER: healer 89k away (Healer1 in Giran) = NOT covered', P({ healerAlive: true, healerDist: 89000 }) === false);
  t('PLCOVER: healer dead / stale / unknown = NOT covered', P({ healerAlive: false, healerDist: 300 }) === false && P({ healerAlive: true }) === false && P(null) === false);
  t('PLCOVER: plCovered reads the healer\'s live state (fresh + alive + distance)', /function plCovered\(\) \{[^\n]*plLive\(m\.pair\.healer\)[^\n]*hv\.fresh && !hv\.dead/.test(SRC));
  t('PLCOVER: soloChar gives the "no solo limits" exemption only when covered', /if \(plLevelerOn\(\) && plCovered\(\)\) return false;/.test(grab('soloChar') || ''));
  t('PLCOVER: the alone-in-a-fight watch is skipped only when covered', SRC.includes('if (plLevelerOn() && plCovered() && !plFleeNow()) { aloneFight.since = 0; return; }'));
  t('PLCOVER: the level cap of hunt targets is lifted only when covered', SRC.includes('!(plLevelerOn() && plCovered()) /* PLCOVER */'));
  t('PLCOVER: no other exemption still uses plLevelerOn alone (only the start switch + the pair logic)', !/!plLevelerOn\(\) && !userRoom/.test(SRC) && !/if \(plLevelerOn\(\) && !plFleeNow\(\)\)/.test(SRC) && !/if \(plLevelerOn\(\)\) return false;/.test(SRC));
}

// ---- BALLDUNGEON
{
  const i = SRC.indexOf('// BALLDUNGEON-2026-11-25'), blk = i > 0 ? SRC.slice(i, SRC.indexOf('}, 3000);', i)) : '';
  t('BALLDUNGEON: block found in the ball watch', blk.length > 0 && SRC.lastIndexOf('const r = tightRetreat(', i) > i - 600);
  t('BALLDUNGEON: max pull-backs per 3 min (holdPullBackStep) before any walk', /holdPullBackStep\(pb, now\(\)\)[\s\S]*if \(!step\.go\)[\s\S]*escFleePlan/.test(blk));
  t('BALLDUNGEON: inside a dungeon only a short way (maxSafeWalk 2500 + holdDungeonPlanOk), none = fight it out (no random walk)', /escFleePlan\(dun \? \{ maxSafeWalk: 2500 \} : undefined\)/.test(blk) && /if \(dun && !holdDungeonPlanOk\(plan, \{ x: Me\.X, y: Me\.Y \}, 2500\)\) \{ pb\.n = HOLD_PULLBACK\.max;[^\n]{0,250}return; \}/.test(blk));
  t('BALLDUNGEON: the dungeon check comes BEFORE stopCombatG (no stop when we stay)', blk.indexOf('holdDungeonPlanOk') < blk.indexOf('stopCombatG()'));
  t('BALLDUNGEON: a pull-back that does not move us twice = no more pull-backs, the fight resumes', /holdPullBackStuck\(pb, Math\.hypot\(Me\.X - from\.x, Me\.Y - from\.y\)\)\) \{ state\.disengageUntil = 0;/.test(blk));
  // the shared helpers behave as the hold uses them
  const H = new Function(grab('holdDungeonPlanOk') + '\nconst HOLD_PULLBACK = { max: 3, resetMs: 180000 };\n' + grab('holdPullBackStep') + '\n' + grab('holdPullBackStuck') + '\nreturn { holdDungeonPlanOk, holdPullBackStep, holdPullBackStuck };')();
  const far = { src: 'path', points: [{ x: 3000, y: 0 }, { x: 8700, y: 0 }] }, near = { src: 'path', points: [{ x: 900, y: 0 }, { x: 1800, y: 0 }] };
  t('BALLDUNGEON: the 8.7k hallway ("corridor between right-a and behind-a") is refused, a 1.8k way is ok', !H.holdDungeonPlanOk(far, { x: 0, y: 0 }, 2500) && H.holdDungeonPlanOk(near, { x: 0, y: 0 }, 2500));
  const pb = {}; const s = [1, 2, 3, 4].map(k => H.holdPullBackStep(pb, 1000 * k).go);
  t('BALLDUNGEON: 3 pull-backs, the 4th within 3 min is refused', s.join() === 'true,true,true,false');
  const pb2 = {}; H.holdPullBackStuck(pb2, 50); const st = H.holdPullBackStuck(pb2, 80);
  t('BALLDUNGEON: moved < 200 twice = stuck (no more pull-backs)', st === true && pb2.n === 3);
}

// ---- SIMROSTER
{
  const B = require('./test_brain_host.js');
  t('SIMROSTER: test_brain_host exports seedRoster', typeof B.seedRoster === 'function');
  const ov = fs.mkdtempSync(path.join(os.tmpdir(), 'simroster_')); B.seedRoster(ov);
  const cfg = JSON.parse(fs.readFileSync(path.join(ov, 'swarm.config.json'), 'utf8'));
  const acc = (n) => cfg.accounts.find(a => a.character === n) || {};
  t('SIMROSTER: Crafter1 leads Spoiler1 + Healer1 in the overlay roster', ['Crafter1', 'Spoiler1', 'Healer1'].every(n => acc(n).party === 'Crafter1') && acc('Healer1').role === 'healer');
  t('SIMROSTER: no password field in the temp roster copy', !cfg.accounts.some(a => Object.keys(a).some(k => /pass/i.test(k))));
  const rd = (f) => JSON.parse(fs.readFileSync(path.join(ov, 'Scripts', 'data', f), 'utf8'));
  t('SIMROSTER: no crafter / town role / Hands off / crafter rule / collector for the scenario party', !(rd('crafter.json').townRole || []).includes('Crafter1') && rd('crafter.json').crafter !== 'Crafter1' && !(rd('run_state.json').handsOff || {}).Crafter1 && !(rd('crafter_rules.json').crafters || {}).Crafter1 && !((rd('stash_rules.json').collector || {}).on));
  t('SIMROSTER: test_brain_host2 seeds the same roster in every scenario', /const seedStrings = \(overlay\) => \{ T1\.seedRoster\(overlay\);/.test(fs.readFileSync(path.join(__dirname, 'test_brain_host2.js'), 'utf8')));
  try { fs.rmSync(ov, { recursive: true, force: true }); } catch (e) { }
}

console.log(`\nowner 2026-11-25b: ${pass} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
