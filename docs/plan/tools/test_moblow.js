// MOBLOW 2026-12-11 (Grigory #27 "!level auto kills mobs 4 levels below at lvl 20 - where do I set the minimum mob level?"; owner: build it):
// a per-party "lowest monster level when leveling" (levels below me, 1-20; not set = the built-in 8), party settings -> Combat.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8');
const PS = fs.readFileSync(path.join(R, 'Dashboard', 'partysettings.js'), 'utf8');
const api = require(path.join(R, 'Dashboard', 'partyauto_api.js'));
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// MOBLOW-PURE-BEGIN'), j = S.indexOf('// MOBLOW-PURE-END');
t('MOBLOW-PURE block', i > 0 && j > i);
const P = new Function(S.slice(i, j) + '\nreturn { mobLowPick, mobTooLow, MOBLOW };')();
t('not set -> the built-in 8', P.mobLowPick({}, 'Lead') === 8 && P.mobLowPick(null, 'Lead') === 8);
t('the party\'s own number', P.mobLowPick({ parties: { Lead: { mobLevelBelow: 3 } } }, 'Lead') === 3);
t('the all-parties number when the party has none', P.mobLowPick({ parties: {}, default: { mobLevelBelow: 4 } }, 'Lead') === 4);
t('the party wins over all parties', P.mobLowPick({ parties: { Lead: { mobLevelBelow: 2 } }, default: { mobLevelBelow: 5 } }, 'Lead') === 2);
t('out of range / broken -> 8', P.mobLowPick({ parties: { Lead: { mobLevelBelow: 0 } } }, 'Lead') === 8 && P.mobLowPick({ parties: { Lead: { mobLevelBelow: 'x' } } }, 'Lead') === 8 && P.mobLowPick({ parties: { Lead: { mobLevelBelow: 25 } } }, 'Lead') === 8);
t('Grigory\'s case: level 20, setting 3 -> a level 16 monster is too low, 17 is fine', P.mobTooLow(16, 20, 3) && !P.mobTooLow(17, 20, 3));
t('unknown monster level (0) is never "too low"', !P.mobTooLow(0, 20, 3));
t('the leveling target pick uses it (no fixed L - 8 left)', /mobTooLow\(lvl, L, mobLowBelow\(\)\) \/\* MOBLOW \*\/\)\) \{ if \(lvl > L\)/.test(S) && !/lvl < L - 8/.test(S));
t('the hunting-pairs pick uses it too', /if \(lvl && \(lvl > L \+ 3 \|\| mobTooLow\(lvl, L, mobLowBelow\(\)\) \/\* MOBLOW \*\/\)\) return;/.test(S));
t('read live from party_auto.json (5 s cache, party leader)', /function mobLowBelow\(\) \{ if \(now\(\) - MOBLOWC\.at < 5000\) return MOBLOWC\.v;[^\n]*mobLowPick\(pautoData\(\), CONFIG\.leader \|\| Me\.Name\)/.test(S));
// API
const ch = (b) => api.applyChange({ parties: {} }, Object.assign({ party: 'Lead' }, b));
{ const r = ch({ mobLevelBelow: 3 }); t('API saves 3', r.ok && r.data.parties.Lead.mobLevelBelow === 3, r); }
{ const r = api.applyChange({ parties: { Lead: { mobLevelBelow: 3, sell: true } } }, { party: 'Lead', mobLevelBelow: null }); t('API null removes it (other settings kept)', r.ok && r.data.parties.Lead.mobLevelBelow === undefined && r.data.parties.Lead.sell === true, r); }
{ const r1 = ch({ mobLevelBelow: 0 }), r2 = ch({ mobLevelBelow: 21 }), r3 = ch({ mobLevelBelow: 2.5 }), r4 = ch({ mobLevelBelow: '3' }); t('API refuses 0, 21, 2.5, "3"', !r1.ok && !r2.ok && !r3.ok && !r4.ok); }
// popup
t('popup: the Combat section has the field (combat.mobBelow), placeholder 8', /inp\('combat\.mobBelow', c\.mobBelow, 'Lowest monster level when leveling/.test(PS) && /\{ ph: '8'/.test(PS));
t('popup: checks 1-20', /path === 'combat\.mobBelow'\) \{ if \(raw !== '' && !\(\/\^\\d\{1,2\}\$\/\.test\(raw\) && Number\(raw\) >= 1 && Number\(raw\) <= 20\)\)/.test(PS));
t('popup: saves mobLevelBelow (empty = null)', /cbody\.mobLevelBelow = m === '' \? null : Number\(m\);/.test(PS));
t('popup: loads the party\'s number', /mobBelow: isSet\(P\.mobLevelBelow\) \? String\(P\.mobLevelBelow\) : ''/.test(PS));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
