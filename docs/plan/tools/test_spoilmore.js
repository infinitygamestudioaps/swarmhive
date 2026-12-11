// SPOILMORE 2026-12-11 (combat.md SPOIL; Vykaax / Grigory 2026-12-03..12-10: with "Hive picks my skills" the spoiler spoiled far less than
// L2Swarm's own settings, monsters like Perum were killed unspoiled, no re-spoil). Guards on the four gaps found in spoilerStep / spoilOnDie:
//  1. Follow Attack pauses for the Spoil cast (as for Sweeper): 1,046 Spoils "cut short", 109 "target switched" in the owner's spoil.log
//  2. the opener (before the first hit) is retried up to maxTries, not once
//  3. a done target -> the nearest wanted, unspoiled monster within 600 that already fights us gets its Spoil (never a new pull, never in the
//     Fight-with-L2Swarm phase)
//  4. a corpse the client marks IsSpoiled is swept even when the #612 answer was missed
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const st = SRC.slice(SRC.indexOf('async function spoilerStep() {'), SRC.indexOf('async function spoilerStep() {') + 16000);
t('1: Follow Attack is paused for the Spoil cast and given back in a finally', /let faWasS = false; try \{ if \(!handsOffMe\(\) && !\(typeof swarmFightNow === 'function' && swarmFightNow\(\)\) && Options\.FollowAtk\) \{ faWasS = true; Options\.FollowAtk = false; \} \}/.test(st)
  && /finally \{ try \{ if \(faWasS && !Me\.IsDead\) Options\.FollowAtk = true; \} catch \(e\) \{ \} \}/.test(st));
t('1: the pause wraps the Spoil castNow', st.indexOf('let faWasS') < st.indexOf("name: pk.do === 'festival' ? 'Spoil Festival' : 'Spoil'") && st.indexOf("name: pk.do === 'festival' ? 'Spoil Festival' : 'Spoil'") < st.indexOf('if (faWasS && !Me.IsDead)'));
t('2: the opener retries while tries < maxTries (was: only the first try)', st.includes('num(spoilState.tries[tid] && spoilState.tries[tid].n) < C.maxTries') && !st.includes('!num(spoilState.tries[tid] && spoilState.tries[tid].n)\n'));
const more = st.slice(st.indexOf('if (!pk.do) {'), st.indexOf('return pk.hold ? { next: 300 } : null;'));
t('3: next wanted monster: only when my target is done, Spoil ready, not in the Fight-with-L2Swarm phase', /target\.ok \|\| !target\.wanted \|\| target\.gaveUp \|\| target\.tries >= C\.maxTries\) && sk && sk\.ready && !\(typeof swarmFightNow === 'function' && swarmFightNow\(\)\)/.test(more));
t('3: only a monster that already fights us, within 600 and 300 height, wanted, not spoiled / given up', more.includes('d > (spAoe ? 150 : 600)') /* AOESTACK: 150 in an AOE party */ && more.includes('> 300') && more.includes('!castMobOnUs(m)') && more.includes('!spoilWantedMob(m)') && more.includes('m.IsSpoiled') && more.includes('spoilState.gaveUp[id]'));
t('3: selected with one Send.Action, the assist held meanwhile', more.includes('spoilState.busyUntil = now() + 2500; try { Send.Action(best.id); }'));
const od = SRC.slice(SRC.indexOf('function spoilOnDie(objId) {'), SRC.indexOf('function spoilPrune() {'));
t('4: a corpse marked IsSpoiled by the client is queued for Sweeper', od.includes('cs = !!(m && m.IsSpoiled)') && od.includes('|| cs) spoilState.corpses[k]'));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
