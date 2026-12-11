// EPICPUBLIC 2026-12-11 (owner 2026-12-11: "2, yes" = the Zaken boss guides go public for LuckyStrikz, Discord #34; requirement
// docs/requirements/hunting.md EPICPUBLIC): only bosses with "public": true in Scripts/data/epic_tactics.json leave the PC (the data file
// and the raid page copy); the epic guide engine ships with them; every other guide and every other PRIVATE block stays owner only.
//   node docs/plan/tools/test_epicpublic.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const RBF = path.join(__dirname, 'release_build.js');
if (!fs.existsSync(RBF)) { console.log('skip: release_build.js is owner only (not in this install)'); console.log('\n0/0 ok'); process.exit(0); }   // PKGSKIP-2026-12-11
const RB = fs.readFileSync(RBF, 'utf8');
// the filter, run on its own
const a = RB.indexOf('function epicPublicOnly(J) {'), b = RB.indexOf('\n}\n', a);
t('epicPublicOnly is in release_build.js', a > 0 && b > a);
const epicPublicOnly = new Function(RB.slice(a, b + 2) + '\nreturn epicPublicOnly;')();
const J = { bosses: { 1: { name: 'A', public: true }, 2: { name: 'B' }, 3: { name: 'C', public: 'yes' }, 4: { name: 'D', public: false } } };
t('only "public": true leaves the PC (not "yes", not false, not missing)', JSON.stringify(Object.keys(epicPublicOnly(J))) === '["1"]');
// the wiring
t('epic_tactics.json is no longer excluded, it ships through the epicpublic transform', !/'epic_tactics\.json'(?=[^\n]*\n[^\n]*'class_rotations_user)/.test(RB) && /transformFor: \(r\) => r === 'epic_tactics\.json' \? 'epicpublic' : undefined/.test(RB));
t('the shipped file: enabledInRaidhunt false + only the public bosses', /const out = Object\.assign\(\{\}, J, \{ enabledInRaidhunt: false, bosses \}\);/.test(RB));
t('the raid page copy keeps the same public bosses', /const pub = epicPublicOnly\(J\);[\s\S]{0,200}bosses: pub \}/.test(RB));
t('only the EPIC-GUIDES private blocks are kept; every other PRIVATE block is still cut', /if \(\/\^\[ \\t\]\*\\\/\\\/ PRIVATE-START \\\(EPIC-GUIDES\/\.test\(blk\)\)/.test(RB) && /note\('private block cut', dstRel\); return ''; \}\);/.test(RB));
// the owner's choice in the data: exactly the three Zaken guides
const EF = path.join(ROOT, 'Scripts', 'data', 'epic_tactics.json');
if (fs.existsSync(EF)) {
  const E = JSON.parse(fs.readFileSync(EF, 'utf8').replace(/^\uFEFF/, ''));
  const pub = Object.keys(E.bosses || {}).filter(k => E.bosses[k].public === true).sort();
  t('public = exactly Zaken night 29022, Day Zaken 60 29176 and Day Zaken 83+ 29181 (the owner\'s yes)', JSON.stringify(pub) === '["29022","29176","29181"]', pub);
  t('every public guide is a Zaken', pub.every(k => /zaken/i.test(E.bosses[k].name)));
}
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
