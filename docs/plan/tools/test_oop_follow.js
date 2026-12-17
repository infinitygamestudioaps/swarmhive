// OOPFOLLOW 2026-12-16 (team.md R14, Hive oop.rs follow_distance + HEALERNEAR / GATHER): an out-of-party healer follows at its own distance
// (party_auto.json chars.<name>.oop.follow, default 700) and the leader waits for it before a trip / the next fight like for a party member.
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', '..', '..');
const SW = fs.readFileSync(path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0;
const t = (name, c, d) => { if (c) ok++; else { bad++; console.log('FAIL', name, d === undefined ? '' : JSON.stringify(d)); } };
const i = SW.indexOf('// OOPMEMBER-PURE-BEGIN'), j = SW.indexOf('// OOPMEMBER-PURE-END');
const P = new Function(SW.slice(i, j) + '\nreturn { oopFollowDist, oopHealerWaitNames, OOPM };')();
t('follow distance default is 700 (Hive)', P.oopFollowDist(undefined) === 700 && P.oopFollowDist('x') === 700 && P.OOPM.follow === 700);
t('follow distance is 100-2000, rounded', P.oopFollowDist(50) === 700 && P.oopFollowDist(450.4) === 450 && P.oopFollowDist(9000) === 2000 && P.oopFollowDist(100) === 100);
const N = 1000000, M = (o) => Object.assign({ at: N - 1000, healer: true, type: 'oop' }, o);
const w = (mates) => P.oopHealerWaitNames({ me: 'Inspector1', mates, now: N });
t('the leader waits for a fresh out-of-party healer', JSON.stringify(w([M({ name: 'Healer1' })])) === '["Healer1"]');
t('an offline / silent healer never holds the hunt (stale report)', w([M({ name: 'Healer1', at: N - 20000 })]).length === 0);
t('a party healer is not waited for here (teamNames does it)', w([M({ name: 'Bob', type: 'party' })]).length === 0);
t('a non-healer out-of-party member and a buffer are not waited for', w([M({ name: 'Dps', healer: false }), M({ name: 'Dancer', type: 'buffer' })]).length === 0);
t('I am never my own wait', w([M({ name: 'Inspector1' })]).length === 0);
// wiring
t('teamSpread adds the out-of-party healers (checkpoints, gatherTeam, hunt gather, regroup wait for them)', /const oopW = oopWaitNames\(\);\s+return teamNames\(\)\.concat\(oopW\.filter/.test(SW));
t('gatherTeam does not skip a duo with an out-of-party healer', /if \(!isLeader\(\) \|\| !\(teamNames\(\)\.length \|\| oopWaitNames\(\)\.length\)\) return true;/.test(SW));
t('oopWaitNames is leader-only and empty without any membership (no change for existing setups)', /function oopWaitNames\(\) \{ try \{ if \(!CONFIG\.membership \|\| !isLeader\(\) \|\| oopMember\(Me\.Name\)\) return \[\];/.test(SW));
t('the member sets L2Swarm Options.FollowDistance to its own distance (out of party only, never the leader / a buffer)', /function oopFollowTick\(\) \{\s+if \(!CONFIG\.membership \|\| isLeader\(\) \|\| memberType\(Me\.Name\) !== 'oop'\) return;\s+const want = oopFollowDist\(oopCfg\(Me\.Name\)\.follow\);[\s\S]{0,200}Options\.FollowDistance = want;/.test(SW));
t('the follow tick runs in the OOP interval', /try \{ oopFollowTick\(\); \} catch \(e\) \{ logError\('oop follow tick', e\); \}/.test(SW));
// dashboard
const API = require(path.join(R, 'Dashboard', 'partymembers_api.js'));
const cfg = { accounts: [{ character: 'Inspector1', role: 'tank' }, { character: 'Healer1', role: 'healer', party: 'Inspector1', membership: 'oop' }] };
const r = API.planMembers(cfg, {}, 'Inspector1', { members: { Healer1: { follow: 450 } } });
t('API: follow 450 is saved as party_auto.json chars.Healer1.oop.follow and named in the confirm', r.ok && r.pa.chars.Healer1.oop.follow === 450 && r.changes.some(x => /follows the leader at 450/.test(x)), r);
t('API: follow outside 100-2000 refused', !API.planMembers(cfg, {}, 'Inspector1', { members: { Healer1: { follow: 50 } } }).ok && !API.planMembers(cfg, {}, 'Inspector1', { members: { Healer1: { follow: 5000 } } }).ok);
const UI = fs.readFileSync(path.join(R, 'Dashboard', 'partymembers.js'), 'utf8');
t('sheet: a 44 px follow-distance field for an out-of-party member, default 700, saved through the diff', /data-pmb-follow="\$\{E\(m\.name\)\}" value="\$\{E\(e\.follow\)\}"/.test(UI) && /follow: \(m\.oop && m\.oop\.follow\) \|\| 700/.test(UI) && /o\.follow = Number\(e\.follow\)/.test(UI) && /pmbFollow\)/.test(UI));
console.log(`${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
