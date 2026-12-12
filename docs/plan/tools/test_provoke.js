// PROVOKE 2026-12-11 (combat.md R1 class guide; owner YES to Grigory's "Warlord never casts Provoke"): Provoke (286, aggro on every monster
// within 900) is an automatic aoe-self row for the Warlord and the Dreadnought: in a party, in a fight, 2+ monsters within its range already
// fighting us, and NEVER when an idle monster stands within its range (when.noPull: the free-monster check applies to the tank too).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const rd = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/^﻿/, ''));
const rows = []; const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (o.skill === 286) rows.push(o); Object.values(o).forEach(walk); } };
walk(rd('Scripts/data/class_rotations/human_fighters.json'));
t('the guide has the 2 Provoke rows (Warlord, Dreadnought)', rows.length === 2, rows.length);
rows.forEach((r, i) => t(`row ${i + 1}: aoe-self, automatic, party + fight, 2+ monsters, noPull`, r.aspect === 'aoe-self' && r.auto === true && r.when && r.when.partyOnly === true && r.when.fightOnly === true && r.when.mobsMin === 2 && r.when.noPull === true, r));
[3, 89].forEach(cid => { const c = rd(`Scripts/data/class_rotation/${cid}.json`), s = JSON.stringify(c); const m = s.match(/\{"a":"aoe-self","id":286,[^}]*\{[^}]*\}[^}]*\}/);
  t(`compiled class ${cid} (${c.name}): Provoke auto with noPull`, !!m && /"auto":true/.test(m[0]) && /"noPull":true/.test(m[0]), m && m[0].slice(0, 200)); });
t('engine: the free-monster check (no pull) also runs for the tank when the row says noPull', SRC.includes("if (s.crOk && (s.cr.a === 'aoe' || s.cr.a === 'aoe-self') && (!aoeImTank() || w.noPull) && (w.noPull || (aoeSafeOn(tsw) && !aoeAlwaysOk(s.name, s.ab)))) {"));   // TACTSW-2026-12-12: Provoke keeps the no-pull check whatever the AoE switch says
t('engine: an aoe-self row near a raid boss is never cast (RAIDNEVER: aoeMinNow 999)', /s\.crMobsMin = w\.mobsMin != null \? Math\.max\(num\(w\.mobsMin\), aoeMinNow\(\) >= 999 \? 999 : 1\)/.test(SRC));
t('the guide checker knows noPull', /'noPull'/.test(fs.readFileSync(path.join(__dirname, 'class_rotations_check.js'), 'utf8')));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
