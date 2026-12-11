// SPOILWHY 2026-12-11 (Vykaax: "some spoilers never spoil" with identical settings; our stats of 2026-11-27: 5 spoilers 0 Spoil casts in 2 days,
// nothing logged): every reason a Spoil did not happen is counted (stats.why) and a spoiler fighting for 10 min without one Spoil cast says the
// top reasons; with "Hive picks my skills" OFF and no Spoil in its L2Swarm combat skills it says it never spoils.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = SRC.indexOf('// SPOILWHY-PURE-BEGIN'), j = SRC.indexOf('// SPOILWHY-PURE-END');
t('SPOILWHY-PURE block', i > 0 && j > i);
const P = new Function(SRC.slice(i, j) + '\nreturn { spoilQuietSay, SPOILWHY };')();
const M = 60000, T0 = 1e9;
const base = { startAt: T0, lastCastAt: 0, fightAt: T0 + 11 * M, saidAt: 0, now: T0 + 11 * M, why: { 'not on the spoil list': 40, 'no target': 5, 'Spoil reuse': 9, 'no MP for Spoil': 2 } };
const s1 = P.spoilQuietSay(base);
t('10+ min fighting, no Spoil cast -> says the top 3 reasons, most first', s1 === 'not on the spoil list (40), Spoil reuse (9), no target (5)', s1);
t('a Spoil cast in the last 10 min -> quiet', P.spoilQuietSay(Object.assign({}, base, { lastCastAt: T0 + 5 * M })) === null);
t('less than 10 min since the start -> quiet', P.spoilQuietSay(Object.assign({}, base, { now: T0 + 9 * M, fightAt: T0 + 9 * M })) === null);
t('not fighting in the last minute (resting / travelling) -> quiet', P.spoilQuietSay(Object.assign({}, base, { fightAt: T0 + 5 * M })) === null);
t('said less than 30 min ago -> quiet', P.spoilQuietSay(Object.assign({}, base, { saidAt: T0 + 1 * M })) === null);
t('no reason counted at all -> "no Spoil chance seen"', P.spoilQuietSay(Object.assign({}, base, { why: {} })) === 'no Spoil chance seen');
t('reasons counted where a Spoil does not happen: no target / not on the list / not fighting yet / spoilPick refusals', /spoilWhy\(T \? 'my target is not a monster I see' : 'no target'\)/.test(SRC) && /spoilWhy\(!spoilWantedMob\(tm\) \? 'not on the spoil list'/.test(SRC) && /spoilWhy\(pk\.why === 'no Spoil skill' \? 'no Spoil skill \(254\) in my skill list' : pk\.why\)/.test(SRC));
t('a started Spoil / Spoil Festival stamps the last cast', /SPW\.lastCastAt = now\(\);/.test(SRC));
t('Hive skills OFF: a 10 s timer checks it (the spoil step does not run then)', /if \(state\.role === 'spoiler' && IsCharacterReady\(\) && !Me\.IsDead && !hiveSkillsOn\(\)\) spoilQuietTick\(\);/.test(SRC));
t('Hive skills OFF + no enabled Spoil (254) in the L2Swarm combat skills -> "I never spoil", never with hands off', /l2sEntries\(\)\.some\(e => e\.id === SPOIL_ID\.spoil && e\.en\)/.test(SRC) && /I never spoil - \\'Hive picks my skills\\' is OFF/.test(SRC) && /if \(handsOffMe\(\) \|\| !\(now\(\) - SPW\.fightAt < SPOILWHY\.fightMs\)/.test(SRC));
t('told in the log, spoil.log and the task line', /note\(msg, true\); spoilLog\(msg\); try \{ intent\('spoil', msg\); \}/.test(SRC));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
