// NOBLE 2026-12-11 (owner "Build these"; LuckyStrikz Discord #34 "noble quest"): !noble <name> [party] runs Possessor of a Precious Soul 1-4
// (241 -> 242 -> 246 -> 247) with the quest engine, finished ones skipped, stops with the reason at the first one that does not end 'done'.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8');
const C = require(path.join(R, 'Dashboard', 'commands.js'));
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// NOBLE-PURE-BEGIN'), j = S.indexOf('// NOBLE-PURE-END');
t('NOBLE-PURE block', i > 0 && j > i);
const P = new Function(S.slice(i, j) + '\nreturn { nobleNext, NOBLE };')();
t('the chain is 241 -> 242 -> 246 -> 247', JSON.stringify(P.NOBLE.chain) === '[241,242,246,247]');
const d = (ids) => { const o = {}; ids.forEach(x => { o[x] = { status: 'done' }; }); return o; };
t('already Noblesse -> nothing to do', P.nobleNext({ noble: true, quests: {} }).done === true && P.nobleNext({ noble: true }).next === null);
t('fresh, subclass 52 -> 241', P.nobleNext({ quests: {}, sub: true, level: 52 }).next === 241);
t('no subclass -> stops: needs an active subclass', P.nobleNext({ quests: {}, sub: false, level: 80 }).next === null && /active subclass/.test(P.nobleNext({ quests: {}, sub: false, level: 80 }).why));
t('subclass below 50 -> stops with the level', /level 50\+ \(is 45\)/.test(P.nobleNext({ quests: {}, sub: true, level: 45 }).why));
t('241 done -> 242', P.nobleNext({ quests: d([241]), sub: true, level: 55 }).next === 242);
t('241 + 242 done -> 246 even on the main class (no subclass needed from 246)', P.nobleNext({ quests: d([241, 242]), sub: false, level: 80 }).next === 246);
t('a failed 242 is tried again (the next !noble goes on from it)', P.nobleNext({ quests: Object.assign(d([241]), { 242: { status: 'failed' } }), sub: true, level: 60 }).next === 242);
t('all 4 done -> done', P.nobleNext({ quests: d([241, 242, 246, 247]) }).done === true);
t('string ids in the state file work too', P.nobleNext({ quests: { '241': { status: 'done' } }, sub: true, level: 60 }).next === 242);
// wiring
t('!noble <name> [party] and !noble status <name>, only the named character', /case '!noble': \{/.test(S) && /String\(who\)\.toLowerCase\(\) !== String\(Me\.Name\)\.toLowerCase\(\)\) break;/.test(S));
t('the run waits for a running quest, starts the next one, checks its status, stops on not-done', /qeStart\(\{ id: n\.next, repeat: 1, mode: mode \|\| 'solo' \}\);/.test(S) && /if \(r\.status !== 'done'\) \{/.test(S));
t('one chain at a time', /if \(NOBLEST\.on\) \{ note\('\[noble\] '/.test(S) && /finally \{ NOBLEST\.on = false; \}/.test(S));
t('Noblesse read from the game (Me.IsNoble)', /noble: !!Me\.IsNoble/.test(S));
const ids = C.COMMANDS.map(x => x.id);
t('dashboard: "Noblesse: run the quest chain" (asks first) + the read-only status', ids.includes('noble') && ids.includes('nobleshow') && C.COMMANDS.find(x => x.id === 'noble').safety === 'confirm' && C.COMMANDS.find(x => x.id === 'nobleshow').safety === 'safe');
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
