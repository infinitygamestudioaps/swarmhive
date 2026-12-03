// Owner 2026-11-27 ("Tank1 team just got completely wiped on a raid boss, reason was that Bishop1 was NOT healing as he should ... Bishop1 should have
// thousands of spirit ores for Major healing and Chanter1 should have spirit ores for casting COV. Titans did NOT go down in health as they should"):
// Anakim's Nemesis Zakaron 11:37-11:40, wiped in 2 min. Causes: (1) the circuit knew at 11:28 that the team ran low and pulled anyway; Bishop1 had no
// Spirit Ore = no Major Heal / Major Group Heal (Greater Battle Heal 43x); (2) Chanter1 never got Spirit Ore (chants did not count); (3) party Tank1's
// "Destroyer drain" was off (switched on 2026-11-27 with the owner's word), so the Titans said "ready (HP 100 %)".
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const line = (name) => { const i = SRC.indexOf('function ' + name + '('); return SRC.slice(i, SRC.indexOf('\n', i)); };
const block = new Function(line('raidPullSupplyBlock') + '\nreturn raidPullSupplyBlock;')();
// SUPPLYPULL
const zak = { why: 'Tank1: Scroll of Escape 0, Scroll of Resurrection 0, Healing Potion 0, Mana Potion 0', at: 1 };
t('Zakaron replay: the circuit knows the team runs low = NO pull', block({ want: zak, circuit: true }));
t('nothing low = pull as before', !block({ want: null, circuit: true }));
t('a raid outside the circuit (your !raid order) is never blocked by it', !block({ want: zak, circuit: false }));
const cd = SRC.slice(SRC.indexOf('async function raidCountdown(b, runId) {'), SRC.indexOf('// the dead first (outside the fight a scroll is fine)'));
t('raidCountdown checks it before the countdown, says why, returns false', cd.includes('raidPullSupplyBlock({ want:') && cd.includes('NOT pulled — the team is running low') && cd.includes('return false;') && cd.includes('RC.supplyBlocked = b.id'));
const loop = SRC.slice(SRC.indexOf("RC.supplyBlocked = 0;\n      await leaderMission('raid'"), SRC.indexOf('RC.last = b.id;'));
t('the circuit does not count that as a failure (no skip / bench) and resupplies at the top of the round', loop.includes('if (RC.supplyBlocked === b.id) {') && loop.includes('continue;') && SRC.includes("if (RC.supplyWant && !inRaid()) { if (pautoGate('circuitResupply')) { await rcSupply("));
// CHANTORE
const used = new Function(line('oreSkillUsed') + '\nreturn oreSkillUsed;')();
t('Chanter1: Chant of Victory / War Chant / Earth Chant get Spirit Ore', used('Chant of Victory', false, false, true) && used('War Chant', false, false, true) && used('Earth Chant', false, false, true));
t('Bishop1: Major Heal / Major Group Heal get Spirit Ore (healer)', used('Major Heal', true, false, false) && used('Major Group Heal', true, false, false));
t('the ore want uses it (supply wants)', SRC.includes("if (oreUse.length && A.ore > 0) out.push({ id: 3031, name: 'Spirit Ore'") && SRC.includes('oreSkillUsed(sk.Name, healer, summoner, chanter)'));
// healer picks Major Heal over Greater Battle Heal when the ore is there (hsPick: the fastest strong heal = power / cast time)
t('HS table: Major Heal 946 > Greater Battle Heal 858 at the same cast time; Major Group Heal 1170 is a group heal', /1218: \['single', 858, 2000, 1000, 'Greater Battle Heal'\], 1401: \['single', 946, 5000, 1000, 'Major Heal'\]/.test(SRC) && /1402: \['group', 1170, 7000, 3000, 'Major Group Heal'\]/.test(SRC));
// DRAIN: the party switch decides; the dealer path drains when it is on
t('destroyer drain = the party tactics switch (party Tank1 switched on 2026-11-27)', SRC.includes('function destroyerDrainOn() { try { return partyTactics().destroyerDrain === true;') && SRC.includes("if (skillNamed('Frenzy') && hiveSkillsOn()) {"));
console.log(`raidprep: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
