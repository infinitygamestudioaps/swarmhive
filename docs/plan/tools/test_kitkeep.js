// KITKEEP-2026-11-27 (owner: "make sure BOTH titans have what they need"): at 14:31 the runner's bag hand-over (crun_destroyer1_mwz0srof) gave the bank
// Destroyer1's whole Frenzy kit (Tallum set incl. the Helm + Gloves bought 40 min earlier, both S.A. swords, Doom Boots) and her Majestic Plate / Circlet /
// Gauntlets that the HP swap had just taken off her; Destroyer2's Tallum Plate went the same way. Replay with the real 16 rows and frenzy_kit.json.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
const KIT = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../Scripts/data/frenzy_kit.json'), 'utf8').replace(/^﻿/, ''));
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const line = (n) => { const i = SRC.indexOf('function ' + n + '('); return SRC.slice(i, SRC.indexOf('\n', i)); };
const keepF = new Function(line('crunKeepFilter') + '\nreturn crunKeepFilter;')();
const kitIds = new Set(); (KIT.slots || []).forEach(s => (s.ids || []).forEach(x => kitIds.add(Number(x.id))));
const R = (id, name, objId) => ({ id, name, objId, count: 1 });
const rows = [R(4042, 'Enria', 1), R(9551, 'Divine Stone', 2), R(15690, 'Secret Key', 3), R(1895, 'Metallic Fiber', 4), R(4040, 'Mold Lubricant', 5), R(2419, 'Majestic Circlet', 275909019),
  R(8681, "Behemoth's Tuning Fork", 7), R(2383, 'Majestic Plate Armor', 279876560), R(5774, 'Majestic Gauntlets', 280306103), R(6314, "Homunkulus's Sword", 275672168), R(2382, 'Tallum Plate Armor', 279860815),
  R(4700, 'Sword of Delusion', 275712800), R(5738, 'Doom Boots', 275285612), R(5780, 'Tallum Boots', 284283749), R(547, 'Tallum Helm', 284954532), R(5768, 'Tallum Gloves', 284960820)];
const worn = new Set([275909019, 279876560, 280306103]);   // the Majestic pieces she wore until the HP swap took them off
const left = keepF(rows, { ids: kitIds, objs: worn }).map(r => r.name);
t('Destroyer1 replay: only the real loot goes (Enria, Divine Stone, Secret Key, Metallic Fiber, Mold Lubricant, Behemoth\'s Tuning Fork)', JSON.stringify(left) === JSON.stringify(['Enria', 'Divine Stone', 'Secret Key', 'Metallic Fiber', 'Mold Lubricant', "Behemoth's Tuning Fork"]), left);
t('every Frenzy kit piece of the 16 stays (Tallum set, both S.A. swords, Doom Boots)', [6314, 2382, 4700, 5738, 5780, 547, 5768].every(id => kitIds.has(id)));
t('Destroyer2 replay: his Tallum Plate stays', keepF([R(1895, 'Metallic Fiber', 1), R(9628, 'Leonard', 2), R(2382, 'Tallum Plate Armor', 279860925)], { ids: kitIds, objs: new Set() }).map(r => r.name).join(',') === 'Metallic Fiber,Leonard');
t('a non-destroyer keeps only what it wore (no kit ids)', keepF(rows.slice(0, 6), { ids: new Set(), objs: new Set([275909019]) }).length === 5);
t('crunHandRows applies it; kit ids only for destroyer kinds; gear worn in the last hour', line('crunHandRows').includes('bag = crunKeepFilter(bag, crunKeepNow())') && SRC.includes('if (iAmDestroyerKind()) ids = frenzyKitIds();') && /const KITKEEP = \{ wornMs: 3600000 \};/.test(SRC) && SRC.includes('if (i.IsEquiped) WORNAT[num(i.objId)] = t;'));
console.log(`kitkeep: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
