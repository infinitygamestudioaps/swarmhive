// SFMAGE 2026-12-11 (combat.md MAGEMELEE, Grigory 2026-12-03: "mages sometimes switch to fighter mode / melee"): in the Fight-with-L2Swarm phase a
// mage member gets NO L2Swarm Follow Attack (its weapon hit); Hive selects the leader's target for it (assist select only, never srvAttack).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = SRC.indexOf('// SFMAGE-PURE-BEGIN'), j = SRC.indexOf('// SFMAGE-PURE-END');
t('SFMAGE-PURE block', i > 0 && j > i);
const D = new Function(SRC.slice(i, j) + '\nreturn sfMageDecide;')();
const base = { sfMember: true, phase: true, healer: false, buffer: false, handsOff: false };
t('a MAGE-class member in the fight phase = mage rule', D(Object.assign({ classType: 'MAGE' }, base)) === true);
t('SUPPORT class (and the enum numbers 0 / 2) too', D(Object.assign({ classType: 'SUPPORT' }, base)) && D(Object.assign({ classType: '0' }, base)) && D(Object.assign({ classType: '2' }, base)));
t('a FIGHTER / TANK / DAGGER / ARCHER keeps Follow Attack', ['FIGHTER', 'TANK', 'DAGGER', 'ARCHER', '1', '3'].every(c => D(Object.assign({ classType: c }, base)) === false));
t('class unreadable: by role (necromancer / nuker yes, destroyer no)', D(Object.assign({ classType: '', role: 'necromancer' }, base)) && D(Object.assign({ classType: '', role: 'nuker' }, base)) && !D(Object.assign({ classType: '', role: 'destroyer' }, base)));
t('not outside the fight phase, not for the leader / non-members', !D(Object.assign({}, base, { classType: 'MAGE', phase: false })) && !D(Object.assign({}, base, { classType: 'MAGE', sfMember: false })));
t('never healers, buffers, or with hands off (the player plays it)', !D(Object.assign({}, base, { classType: 'MAGE', healer: true })) && !D(Object.assign({}, base, { classType: 'MAGE', buffer: true })) && !D(Object.assign({}, base, { classType: 'MAGE', handsOff: true })));
t('member fight-phase loop: a mage switches Follow Attack OFF (never on)', /if \(sfMageNow\(\)\) \{ if \(Options\.FollowAtk\) Options\.FollowAtk = false;[^\n]*SF\.atkSet = true; \}/.test(SRC) && SRC.indexOf('if (sfMageNow()) { if (Options.FollowAtk)') < SRC.indexOf("if (!SF.atkSet) { SF.atkSet = true; if (!isHealerRole() && !noMelee() && !Options.FollowAtk) Options.FollowAtk = true;"));
t('the 1.5 s caster guard holds Follow Attack off for such a mage too', /\}\) && !sfMageNow\(\)\) return;   \/\/ SFMAGE-2026-12-11/.test(SRC));
t('assist is not blocked by the Fight-with-L2Swarm rule for a mage', /swarmFightNow\(\) && !sfMageNow\(\)\) return 'Fight with L2Swarm: its Follow Attack picks'/.test(SRC));
t('assist for a mage is select only (never srvAttack = never melee)', /const selectOnly = !caster && \(noMelee\(\) \|\| CASTER_ROLES\.test\(state\.role \|\| ''\) \|\| sfMageNow\(\)\);/.test(SRC));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
