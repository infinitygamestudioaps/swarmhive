// SEVENWHY-2026-12-10 guard (hunting.md, WORKPLAN P4.1; Vykaax 2026-12-07 19:05: "leaving its farming zone to sign up for Seven Signs but it's
// not even enabled ... why are there 2 different settings ... toggle doesn't stick"). The party switch showed only the party list of
// seven_signs.json; the bot follows the owner's DAWNALL rule (no "everyone": false = every character signs up). Browser check of the same:
// docs/plan/tools/test_partysettings_ui.js (A + B, Seven Signs lines).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (m, c) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };

const PSJ = rd('Dashboard/partysettings.js'), API = rd('Dashboard/sevensigns_api.js'), SW = rd('Scripts_dev/swarm.js');
t('the bot: everyone signs up unless seven_signs.json says "everyone": false (DAWNALL)', /everyone: !\(ok && j\.everyone === false\)/.test(SW) && /if \(!cfg \|\| cfg\.everyone !== false\) return true;/.test(SW));
t('the API hands the same rule to the page (cfg.everyone)', /cfg: \{[^\n]*everyone: cfg\.everyone !== false/.test(API));
t('the popup reads it (ssEveryone = /api/sevensigns cfg.everyone)', /const ssEveryone = \(\) => !!\(PS\.D && PS\.D\.ss && obj\(PS\.D\.ss\.cfg\)\.everyone === true\)/.test(PSJ));
const blk = PSJ.slice(PSJ.indexOf('if (ssEveryone()) parts.push('), PSJ.indexOf('if (ssEveryone()) parts.push(') + 1400);
t('everyone rule on -> the switch shows On and is locked', /sw\('ss\.enrolled', true, [^\n]*\{ disabled: true \}\)/.test(blk));
t('... and names the rule and where it lives (seven_signs.json "everyone": false, 7 Signs page)', /the "everyone signs up" rule/.test(blk) && /"everyone": false \(7 Signs page\)/.test(blk));
t('everyone rule off -> the normal party switch (party list)', /else parts\.push\(item\(sw\('ss\.enrolled', PS\.W\.ss\.enrolled,/.test(blk));
t('the section summary counts Seven Signs as on under the everyone rule', /PS\.W\.ss && \(PS\.W\.ss\.enrolled \|\| ssEveryone\(\)\) && 'Seven Signs'/.test(PSJ));
t('a save never rewrites the party list because of the locked switch (W.ss.enrolled stays the list value)', /if \(ok\(D\.ss\)\) W\.ss = \{ enrolled: SLICE\.ss\(D\.ss, L\) \};/.test(PSJ));

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
