// CLAIMBORDER (hunting.md, WORKPLAN P7.11, LuckyStrikz DM 12-13: Keith + Ralf on neighbouring Primeval Isle areas)
//   node docs/plan/tools/test_claim_border.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0; const t = (m, c, d) => { n++; if (!c) { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } else console.log('ok   ' + m); };
const block = (name) => { const a = SRC.indexOf(`// ${name}-PURE-BEGIN`), b = SRC.indexOf(`// ${name}-PURE-END`); return SRC.slice(a, b); };
const fnSrc = (name) => { const i = SRC.indexOf('function ' + name + '('); let d = 0, j = SRC.indexOf('{', i); for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; } return SRC.slice(i, j + 1); };
// the real field areas: which pairs touch
const fa = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'field_areas.json'), 'utf8').replace(/^﻿/, ''));
const touch = {}; fa.regions.forEach(R => (R.areas || []).forEach(a => (a.neighbours || []).forEach(nb => { if (nb.touching) { (touch[a.id] = touch[a.id] || {})[nb.id] = 1; (touch[nb.id] = touch[nb.id] || {})[a.id] = 1; } })));
const pi = fa.regions.filter(R => /primeval/i.test(R.id + R.name));
t('field_areas.json has Primeval Isle', pi.length > 0, fa.regions.map(r => r.id).filter(x => /prim/i.test(x)));
let pair = null; pi.forEach(R => (R.areas || []).forEach(a => { if (!pair && (a.neighbours || []).some(x => x.touching)) pair = [a.id, a.neighbours.find(x => x.touching).id]; }));
t('Primeval Isle has two areas that touch', !!pair, pair);
const ctx = {}; vm.createContext(ctx);
vm.runInContext(block('CLAIMBORDER') + '\nthis.B = claimBorderOverlap; this.N = claimedName;', ctx);
const nb = (a, b) => !!(touch[a] && touch[a][b]);
t('replay: two touching Primeval Isle areas overlap (Keith + Ralf fought over the border mobs)', ctx.B('area:' + pair[0], 'area:' + pair[1], nb) === true);
t('the same area is the same key, not a border case', ctx.B('area:' + pair[0], 'area:' + pair[0], nb) === false);
t('two areas that do not touch do not overlap', ctx.B('area:' + pair[0], 'area:no-such-area', nb) === false);
t('rooms never overlap through this rule (ROOMCLAIM kept)', ctx.B('room:cruma-2-left-d', 'room:cruma-2-left-c', () => true) === false);
t('an area never overlaps a room through this rule', ctx.B('area:' + pair[0], 'room:cruma-2-left-d', () => true) === false);
t('a failing lookup is "no overlap", never a crash', ctx.B('area:a', 'area:b', () => { throw new Error('x'); }) === false);
t('spotClaim.claimed: my spot while I lead a hunt even when the file write is not done yet', ctx.N({ had: false, active: true, spotName: 'Primeval Isle: area 3', fileName: '' }) === 'Primeval Isle: area 3');
t('spotClaim.claimed: assist spots are not claims; the claim in the file shows then', ctx.N({ active: true, spotName: 'x', assist: true, fileName: 'My claim' }) === 'My claim');
t('spotClaim.claimed: nothing hunted, nothing in the file = empty', ctx.N({}) === '');
t('host: claimOverlaps asks claimBorderOverlap for two areas (faTouching)', /isAR\(key\) && isAR\(c\.key\)\) return claimBorderOverlap\(key, c\.key, faTouching\)/.test(SRC));
t('host: the state field uses claimedName', /claimed: claimedName\(\{ had: claimState\.had/.test(SRC));
t('host: faTouching reads neighbours[].touching of field_areas.json', /n && n\.touching/.test(SRC));
console.log(`\n${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
