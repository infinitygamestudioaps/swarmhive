// NOSHOTSBAG-2026-12-10 guard (crafter.md R23, WORKPLAN P3.4; Grigory 2026-12-09 22:41: "NO SHOTS ... but he has soulshots in inventory").
// "Out of shots" counts every soulshot / spiritshot of the weapon's grade in the bag (cash / event ids with the same name, blessed + plain).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const t = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' - ' + JSON.stringify(x) : '')); } };
const i = SRC.indexOf('// NOSHOTSBAG-PURE-BEGIN'), j = SRC.indexOf('// NOSHOTSBAG-PURE-END');
t('NOSHOTSBAG-PURE block present', i > 0 && j > i);
const P = new Function(SRC.slice(i, j) + '\nreturn { shotKindGradeOf, shotsOfGrade };')();

console.log('A) item names');
t('Soulshot (C-Grade) = fighter C', JSON.stringify(P.shotKindGradeOf('Soulshot (C-Grade)')) === '{"k":"fighter","g":"C"}');
t('Soulshot: No Grade = fighter NONE', P.shotKindGradeOf('Soulshot: No Grade').g === 'NONE');
t('Blessed Spiritshot (B-Grade) = mage B', JSON.stringify(P.shotKindGradeOf('Blessed Spiritshot (B-Grade)')) === '{"k":"mage","g":"B"}');
t('Spiritshot (D-Grade) = mage D', P.shotKindGradeOf('Spiritshot (D-Grade)').k === 'mage');
t('beast shots / other items are not shots', !P.shotKindGradeOf('Beast Soulshot') && !P.shotKindGradeOf('Blessed Beast Spiritshot') && !P.shotKindGradeOf('Soulshot Compressed Package') && !P.shotKindGradeOf(null));

console.log('B) Grigory replay: cash Soulshot (C-Grade) 22083 x 3000 in the bag, standard 1464 x 0');
const bag = [{ name: 'Soulshot (C-Grade)', count: 0 }, { name: 'Soulshot (C-Grade)', count: 3000 }, { name: 'Soulshot (D-Grade)', count: 500 }, { name: 'Beast Soulshot', count: 900 }];
t('3000 C-grade shots counted (not 0)', P.shotsOfGrade(bag, 'fighter', 'C') === 3000, P.shotsOfGrade(bag, 'fighter', 'C'));
t('other grades / beast shots never count', P.shotsOfGrade(bag, 'fighter', 'B') === 0 && P.shotsOfGrade(bag, 'mage', 'C') === 0);
t('blessed + plain spiritshots of the grade count together', P.shotsOfGrade([{ name: 'Blessed Spiritshot (A-Grade)', count: 100 }, { name: 'Spiritshot (A-Grade)', count: 50 }], 'mage', 'A') === 150);
t('S80 / S84 weapons count S-grade shots', P.shotsOfGrade([{ name: 'Soulshot (S-Grade)', count: 70 }], 'fighter', 'S84') === 70);

console.log('C) the supply watch and the restock use it');
const sn = SRC.slice(SRC.indexOf('function supplyNeeds()'), SRC.indexOf('function supplyNeeds()') + 600);
t('supplyNeeds: the shot row has max(standard ids, shotsInBag())', /w\.id === sidNow \? Math\.max\(base, shotsInBag\(\)\)/.test(sn));
const sh = SRC.slice(SRC.indexOf('function shotNeed()'), SRC.indexOf('function shotNeed()') + 300);
t('shotNeed: have = max(itemCount(id), shotsInBag())', /Math\.max\(itemCount\(id\), shotsInBag\(\)\)/.test(sh));

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
