// FOGSOE 2026-12-16 (safety.md S9; owner 2026-12-16 "Warn only"): a live member in Forge of the Gods with fewer than 2 Scrolls of Escape gets a
// red line on the party card (problems()); no supply run is started against the party's supply switch (ONESWITCH 2026-10-27 stays).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const H = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const a = H.indexOf('// FOGSOE-PURE-BEGIN'), b = H.indexOf('// FOGSOE-PURE-END');
t('the FOGSOE pure block exists in index.html', a > 0 && b > a);
const F = new Function(H.slice(a, b) + '\nreturn { fogSoeWarn, FOGBOX };')();
const W = F.fogSoeWarn;
t('Warlordx replay (172760,-116200, 0 SoE): red line naming him', /Warlordx is in Forge of the Gods with no Scrolls of Escape/.test(W({ name: 'Warlordx', x: 172760, y: -116200, soe: 0 })));
t('the Top level (180984,-120728) with 1 SoE: warned ("only 1 Scroll")', /only 1 Scroll of Escape/.test(W({ name: 'X', x: 180984, y: -120728, soe: 1 })));
t('2 SoE in FoG: no warning', W({ name: 'X', x: 172760, y: -116200, soe: 2 }) === '');
t('0 SoE in Giran: no warning (only FoG)', W({ name: 'X', x: 83473, y: 148554, soe: 0 }) === '');
t('a dead member: no warning (the dead line says it)', W({ name: 'X', x: 172760, y: -116200, soe: 0, dead: true }) === '');
t('unknown SoE count: no warning (never guessed)', W({ name: 'X', x: 172760, y: -116200 }) === '');
t('problems() pushes it as a bad row', /const fs = fogSoeWarn\(c\); if \(fs\) out\.push\(\['bad', fs\]\)/.test(H));
t('no alert / confirm / prompt in the block (G4)', !/\b(alert|confirm|prompt)\(/.test(H.slice(a, b)));
console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
