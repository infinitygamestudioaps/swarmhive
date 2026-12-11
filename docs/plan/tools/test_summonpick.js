// SUMMONPICK 2026-12-11 (Grigory #29 "Summoner uses the wrong cat for farming - can the rotation be changed?"; owner: build it): the Buffs page
// "Servitor..." button picks which servitor a summoner keeps out (buff_plans.json chars.<name>.summon); a different one that is out is sent back
// (servitor action 52) outside a fight and the chosen one is summoned.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8');
const BPJ = fs.readFileSync(path.join(R, 'Dashboard', 'buffpage.js'), 'utf8'), API = fs.readFileSync(path.join(R, 'Dashboard', 'buffpage_api.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// SUMMONPICK-PURE-BEGIN'), j = S.indexOf('// SUMMONPICK-PURE-END');
t('SUMMONPICK-PURE block', i > 0 && j > i);
const P = new Function(S.slice(i, j) + '\nreturn { summonSwapDue };')();
t('Mew is out, Kat chosen + Summon Kat the Cat known -> swap', P.summonSwapDue('Kat the Cat', 'Mew the Cat', 'Summon Kat the Cat') === true);
t('Kat is out, Kat chosen -> no swap', P.summonSwapDue('Kat the Cat', 'Kat the Cat', 'Summon Kat the Cat') === false);
t('short choice "Kat" also matches the pet', P.summonSwapDue('Kat', 'Kat the Cat', 'Summon Kat the Cat') === false && P.summonSwapDue('Kat', 'Mew the Cat', 'Summon Kat the Cat') === true);
t('nothing chosen -> never a swap', P.summonSwapDue('', 'Mew the Cat', 'Summon Kat the Cat') === false);
t('chosen one not learned / not affordable (the pick fell back to another skill) -> no swap', P.summonSwapDue('Kat the Cat', 'Mew the Cat', 'Summon Mew the Cat') === false && P.summonSwapDue('Kat the Cat', 'Mew the Cat', null) === false);
t('no pet name read -> no swap', P.summonSwapDue('Kat the Cat', '', 'Summon Kat the Cat') === false);
// swarm.js wiring
t('swap only outside town / fights / casting, MP ok, at most once a minute', /if \(pet && !pet\.dead && !town && now\(\) - \(SUMM\.swapAt \|\| 0\) > 60000 && !IsInCombat && !Me\.IsInCombat && !Me\.IsCasting && num\(Me\.MpPercent\) >= ROLEKIND\.summon\.minMpPct\) \{   \/\/ SUMMONPICK/.test(S));
t('swap = servitor action 52 (Unsummon), said in the log', /summonSwapDue\(want, pet\.name, ps && ps\.name\)\) \{ SUMM\.swapAt = now\(\); note\(/.test(S) && /Send\.RequestActionUse\(52, false, false\); \} catch \(e\) \{ \} return; \}/.test(S));
t('the summon itself takes the chosen one (rkPlanSummon)', /const s = rkSummonPick\(list, \(id\) => itemCount\(id\), rkPlanSummon\(\)\);/.test(S));
t('the report carries summons + the choice', /self, summons, summon, at: now\(\) \};/.test(S) && /summons = rkSummonSkills\(rkSkillList\(\)\)/.test(S));
// API + page
t('API action summon: validated name or empty, written to chars.<name>.summon', /if \(a === 'summon'\) \{/.test(API) && /if \(v\) C\[name\]\.summon = v; else delete C\[name\]\.summon;/.test(API) && /\^\[A-Za-z\]\[A-Za-z' -\]\{1,39\}\$/.test(API));
t('API keeps summon when a plan is saved (set)', /\['remove', 'noSongs', 'noBuffs', 'summon', 'attackSkills', 'selfOff'\]/.test(API));
t('API sends summons + summon per member', /summons: \(\(m\.report && m\.report\.summons\) \|\| \[\]\)/.test(API) && /summon: entry && typeof entry\.summon === 'string' \? entry\.summon : ''/.test(API));
t('page: "Servitor..." button only for summoners', /function summonBtn\(m\) \{ if \(!\(m\.summons \|\| \[\]\)\.length && !m\.summon\) return '';/.test(BPJ) && /\$\{selfBtn\(m\)\}\$\{summonBtn\(m\)\}/.test(BPJ));
t('page: default choice + every known servitor, saves with action summon', /The best one I know \(default\)/.test(BPJ) && /post\(\{ action: 'summon', leader: E\.leader, name: E\.name, summon: v \|\| null \}/.test(BPJ));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
