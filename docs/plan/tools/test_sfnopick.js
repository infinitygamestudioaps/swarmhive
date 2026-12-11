// SFNOPICK 2026-12-11 (combat.md R7/R8; Vykaax 2026-12-10 20:29: "Hive picks targets even with Use Swarm Combat on"). SFDUNGEON (2026-12-10)
// kept L2Swarm combat in dungeons, but two member paths still picked monsters in the Fight-with-L2Swarm phase while "Hive picks my skills" is on:
// the member assist (assistBlocked had no Swarm-Combat check -> srvAttack / Send.Action of its own pick) and the caster cast loop (casterTarget
// chose the leader's / an attacker's / an in-range monster). Now both leave the pick to L2Swarm's Follow Attack.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const ab = SRC.slice(SRC.indexOf('function assistBlocked() {'), SRC.indexOf('function assistFollowHold('));
t('assistBlocked: a member in the Fight-with-L2Swarm phase does not assist on its own', /if \(typeof swarmFightNow === 'function' && !isLeader\(\) && swarmFightNow\(\)(?: && !sfMageNow\(\))?\) return 'Fight with L2Swarm/.test(ab));
// SFMAGE-2026-12-11 (owner: fix the mage melee): the one exception, a mage member, still picks nothing of its own: it only selects the leader's
// own announced target (what Follow Attack would give it), never a monster on a teammate
t('SFMAGE exception: a Fight-with-L2Swarm mage gets no teammate-attacker pick (leader target only, select only)', /mates: \(ltFresh && assistSt\.lt\.id\) \|\| sfMageNow\(\) \? \[\] : assistMateAttackers\(\),/.test(SRC) && /\|\| sfMageNow\(\)\);   \/\/ SFMAGE: a Fight-with-L2Swarm mage selects, never melee/.test(SRC));
const ct = SRC.slice(SRC.indexOf('function casterTarget() {'), SRC.indexOf('// CAST REACH host side'));
const iSf = ct.indexOf('if (swarmFightNow()) return assistChoose({ cur, attacker: null, leader: null, assist: false, keep: null');
t('casterTarget: in the Fight-with-L2Swarm phase only the current (L2Swarm-selected) target, nothing else', iSf > 0);
t('casterTarget: that return comes before any attacker / leader / in-range pick', iSf > 0 && iSf < ct.indexOf('let attacker = null;') && iSf < ct.indexOf('leaderFightTarget()'));
// behaviour of the pick with those inputs
const a0 = SRC.indexOf('function assistChoose(o) {'), a1 = SRC.indexOf('\n}\n', a0) + 2;
const choose = new Function('CASTLOOP', SRC.slice(a0, a1) + '\nreturn assistChoose;')({ chaseMax: 1500 });
const o = (cur) => ({ cur, attacker: null, leader: null, assist: false, keep: null, chaseMax: 1500, zLimit: 500 });
const r1 = choose(o({ id: 7, alive: true, mob: true, onUs: false }));
t('L2Swarm selected a monster: the member casts at it', r1 && r1.id === 7, r1);
t('no live selected monster: no pick at all (Hive selects nothing)', !choose(o(null)) && !choose(o({ id: 8, alive: false, mob: true })));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
