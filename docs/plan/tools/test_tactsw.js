// TACTSW 2026-12-12 (owner "Yes" to Vykaax #swarmhive 2026-12-12 02:27): four rules become party switches in party_tactics.json
//   provoke     Warlord / Dreadnought Provoke            default OFF  (combat.md R17 PROVOKE)
//   aoeSafe     AOENOPULL: AoE only into monsters that fight us, spoil / sweep / AoE stuns exempt   default ON (combat.md R17)
//   runnerMeet  RUNNERCAP: a member meets the runner at the dungeon door; OFF = own supply trip      default ON (crafter.md RUNNERCAP)
//   soloNoPacks SOLOSAFE pull rule: a solo character never pulls a pack                             default ON (hunting.md SOLOCROWD)
//   node docs/plan/tools/test_tactsw.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// TACTSW-PURE-BEGIN'), j = S.indexOf('// TACTSW-PURE-END');
t('TACTSW-PURE block', i > 0 && j > i);
const P = new Function(S.slice(i, j) + '\nreturn { provokeOn, aoeSafeOn, aoeAlwaysOk, runnerMeetOn, runnerSkipsParty, soloNoPacksOn, soloPullCfg };')();
// defaults (no file entry = the death-rule default)
t('Provoke is OFF by default, ON only with provoke: true', !P.provokeOn(null) && !P.provokeOn({}) && !P.provokeOn({ provoke: 'yes' }) && P.provokeOn({ provoke: true }));
t('the AoE rule is ON by default, OFF only with aoeSafe: false', P.aoeSafeOn(null) && P.aoeSafeOn({}) && !P.aoeSafeOn({ aoeSafe: false }));
t('the runner meeting is ON by default', P.runnerMeetOn(null) && P.runnerMeetOn({}) && !P.runnerMeetOn({ runnerMeet: false }));
t('the solo pack rule is ON by default', P.soloNoPacksOn(null) && P.soloNoPacksOn({}) && !P.soloNoPacksOn({ soloNoPacks: false }));
// exemptions of the AoE rule (Vykaax: Spoil Bomb / Spoil Festival / Sweeper Festival, Warlord AoE stuns)
t('spoil / sweep skills are exempt', ['Spoil Festival', 'Spoil Bomb', 'Sweeper Festival', 'Spoil Crush'].every(n => P.aoeAlwaysOk(n, '')));
t('AoE stuns are exempt (by name or abnormal type)', P.aoeAlwaysOk('Thunder Storm', '') && P.aoeAlwaysOk('Shock Blast', '') && P.aoeAlwaysOk('Earthquake', '') && P.aoeAlwaysOk('Whatever', 'STUN'));
t('damage AoE is not exempt', !P.aoeAlwaysOk('Mass Gloom', 'DEBUFF') && !P.aoeAlwaysOk('Corpse Burst', '') && !P.aoeAlwaysOk('Hurricane', '') && !P.aoeAlwaysOk('Whirlwind', ''));
// runner
t('runner skips the party only when capped AND the switch is off', P.runnerSkipsParty(55, { runnerMeet: false }) && !P.runnerSkipsParty(55, {}) && !P.runnerSkipsParty(0, { runnerMeet: false }));
// solo pull config
const BASE = { pullOthers: 1, raidPullDist: 1500 };
t('switch on = the base config unchanged', P.soloPullCfg(BASE, {}) === BASE);
const off = P.soloPullCfg(BASE, { soloNoPacks: false });
t('switch off = packs allowed, the raid boss distance kept, the base not changed', off.pullOthers >= 99 && off.raidPullDist === 1500 && BASE.pullOthers === 1);
// wiring in swarm.js
t('crLive reads the party switches once per pass', /let tsw = null; try \{ tsw = partyTactics\(CONFIG\.leader\); \} catch \(e\) \{ \}   \/\/ TACTSW-2026-12-12\n  cands\.forEach/.test(S));
t('Provoke (when.noPull) needs the switch', /if \(s\.crOk && w\.noPull && !pvGate\.ok\) \{ s\.crOk = false;/.test(S) && /provokeGate\(\{ noPull: !!w\.noPull, switchOn: provokeOn\(tsw\)/.test(S));
t('the AoE check honours the switch and the exemptions (Provoke keeps its own no-pull check)', S.includes("(w.noPull || (aoeSafeOn(tsw) && !aoeAlwaysOk(s.name, s.ab)))"));
t('both solo pulls use the party switch', (S.match(/soloPullCfg\(SOLOSAFE, partyTactics\(CONFIG\.leader\)\)/g) || []).length === 2 && !/\{ raids: sRaids \}, SOLOSAFE\)/.test(S));
t('a skipped runner does not cover the party (its own supply trip is allowed)', /&& !runnerSkipsHere\(\)\); \} catch \(e\) \{ return false; \} \}/.test(S));
t('the supply watch does not call the runner there and says why', /if \(runnerSkipsHere\(\)\) \{[^\n]*our own supply run', true\); \} return false; \}/.test(S));
t('runnerSkipsHere uses the runner\'s level and the dungeon cap', /crunCapFor\(w\.d\.key, lp \? num\(lp\.lvl\) : 0\)/.test(S) && /return runnerSkipsParty\(cap, partyTactics\(CONFIG\.leader\)\);/.test(S));
// dashboard
const SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), PG = fs.readFileSync(path.join(ROOT, 'Dashboard', 'partysettings.js'), 'utf8');
t('the server stores the four switches (only the non-default value)', SV.includes("if (get('provoke') === true) t.provoke = true;") && SV.includes("if (get('aoeSafe') === false) t.aoeSafe = false;") && SV.includes("if (get('runnerMeet') === false) t.runnerMeet = false;") && SV.includes("if (get('soloNoPacks') === false) t.soloNoPacks = false;"));
t('the settings page keeps them (and nextRoom) in its defaults', /nextRoom: true, provoke: false, aoeSafe: true, runnerMeet: true, soloNoPacks: true[,}]/.test(PG));
t('the settings page shows the four checkboxes', ['tactics.provoke', 'tactics.aoeSafe', 'tactics.runnerMeet', 'tactics.soloNoPacks'].every(k => PG.includes(`data-pschk="${k}"`)));
console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
