// SUBANY 2026-12-11 (owner "Build these"; LuckyStrikz Discord #34 "subclass"): !subclass works for every race - the Giran village master that
// teaches the WANTED class (L2J H5: a master offers only subclasses of its own race + teach type); was Kamael masters only.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8');
const tree = JSON.parse(fs.readFileSync(path.join(R, 'Scripts', 'data', 'class_tree.json'), 'utf8').replace(/^﻿/, ''));
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// SUBCLASS-PURE-BEGIN'), j = S.indexOf('// SUBCLASS-PURE-END');
const P = new Function(S.slice(i, j) + '\nreturn { subclassMasterIds, subclassClassId, SUBCLASS };')();
const id = (n) => P.subclassClassId(tree, n), M = (n, r) => P.subclassMasterIds(tree, n == null ? null : id(n), r);
t('Bishop (Human priest line) -> Maximilian 30120', JSON.stringify(M('Bishop')) === '[30120]', M('Bishop'));
t('Elven Elder (Elf priest line) -> Maximilian 30120', JSON.stringify(M('Elven Elder')) === '[30120]', M('Elven Elder'));
t('Sorcerer (Human mystic) -> Jurek 30115', JSON.stringify(M('Sorcerer')) === '[30115]', M('Sorcerer'));
t('Gladiator (Human fighter) -> Hannavalt 30109', JSON.stringify(M('Gladiator')) === '[30109]', M('Gladiator'));
t('Spellhowler (Dark Elf) -> Angus 30474', JSON.stringify(M('Spellhowler')) === '[30474]', M('Spellhowler'));
t('Destroyer (Orc) -> Penatus 30513', JSON.stringify(M('Destroyer')) === '[30513]', M('Destroyer'));
t('Bounty Hunter (Dwarf) -> Gesto / Kusto', JSON.stringify(M('Bounty Hunter')) === '[30511,30512]', M('Bounty Hunter'));
t('Soul Breaker (Kamael) -> Vitus / Meldina (the old masters stay)', JSON.stringify(M('Soul Breaker Male')) === '[32213,32214]', M('Soul Breaker Male'));
t('probe (no class): my race - Kamael -> its masters, Human -> the 3 Human / Elf masters', JSON.stringify(M(null, 'KAMAEL')) === '[32213,32214]' && M(null, 'HUMAN').length === 3);
t('unknown race -> none (the run stops with a reason)', M(null, '').length === 0);
t('subclassMaster uses it (every race), no Kamael-only lookup left', /const ids = subclassMasterIds\(classTree\(\), want, race\);   \/\/ SUBANY/.test(S) && !/const ids = SUBCLASS\.masters\[race\]/.test(S));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
