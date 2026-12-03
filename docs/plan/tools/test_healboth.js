// HEALBOTH-2026-11-27 (owner: "why is bishop1 not healing Tank1? He is way under 50%"): raid Eilhalder von Hellmann 12:53 - Saint1 healed Tank1 with
// Battle Heal (301) every 3 s, each cast "claims" him, and Bishop1 (Major Heal 946 / Greater Battle Heal 858) kept off him until 25 % (2 casts in 30 s).
// Now a claim keeps the other healer off only above 50 %, and in a raid the tank below 75 % gets both healers.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const i0 = SRC.indexOf('const HEALCLAIM = {'), i1 = SRC.indexOf('function claimedByOther(', i0);
const F = new Function(SRC.slice(i0, i1) + '\nreturn { HEALCLAIM, healClaimBlocks };')();
const B = F.healClaimBlocks;
t('owner replay: Tank1 (tank) 55 % in a raid, Saint1 claimed him -> Bishop1 heals him too', !B({ claimed: true, hp: 55, raid: true, tank: true }));
t('anyone below 50 % gets both healers (raid or not)', !B({ claimed: true, hp: 45, raid: false, tank: false }) && !B({ claimed: true, hp: 49, raid: true, tank: false }));
t('a claimed DD at 70 % in a raid: one healer is enough (no double heal)', B({ claimed: true, hp: 70, raid: true, tank: false }));
t('the tank at 80 % in a raid: one healer is enough', B({ claimed: true, hp: 80, raid: true, tank: true }));
t('the tank at 60 % outside a raid: one healer (normal hunting)', B({ claimed: true, hp: 60, raid: false, tank: true }));
t('no claim = never blocked', !B({ claimed: false, hp: 90, raid: true, tank: true }));
t('claimedByOther uses it with the raid tank (raidCtl.tank, else the leader)', /function claimedByOther\(name, hp\) \{[^\n]*raidCtl\.tank\) \|\| CONFIG\.leader[^\n]*healClaimBlocks\(\{ claimed:/.test(SRC));
console.log(`healboth: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
