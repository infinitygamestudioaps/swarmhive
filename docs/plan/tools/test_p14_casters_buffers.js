// WORKPLAN P1.4 guard (combat.md R13 note, 2026-12-10): MAGEMELEE + BUFFLATE.
//  - Grigory 2026-12-03: "mages sometimes switch to fighter mode / melee"
//  - Grigory 2026-12-04 19:13: "rebuff FAILED after 3 attempts" loop, buffers 5-10 min late
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const t = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' - ' + JSON.stringify(x) : '')); } };
const blk = (n) => { const a = SRC.indexOf(`// ${n}-BEGIN`), b = SRC.indexOf(`// ${n}-END`); if (a < 0 || b < a) throw new Error(n + ' missing'); return SRC.slice(a, b); };

console.log('A) MAGEMELEE: a caster whose attacks the cast loop owns never gets L2Swarm Follow Attack');
const M = new Function(blk('MAGEMELEE-PURE') + '\nreturn casterAssistOff;')();
t('cast loop owns my attacks -> Follow Attack off (its skills are switched off: the assist would only melee)', M({ own: true }));
t('hands off -> the player decides, untouched', !M({ own: true, handsOff: true }));
t('Fight with L2Swarm phase -> untouched (Follow Attack is how a member gets the leader\'s target there)', !M({ own: true, sfPhase: true }));
t('a fighter / a caster the cast loop does not own -> untouched', !M({ own: false }));
t('the keeper runs for members every 1.5 s with these inputs', /if \(!casterAssistOff\(\{ own: casterOwnsAttacks\(\), handsOff: handsOffMe\(\), sfPhase: /.test(SRC) && /if \(Options\.FollowAtk\) \{ Options\.FollowAtk = false;/.test(SRC));

console.log('B) BUFFLATE: no board rebuff turns for a party whose buffs come from its own buffers');
const B = new Function(blk('BUFFLATE-PURE') + '\nreturn rebuffTurnUseful;')();
t('buff source party -> no turn (buffSelf has nothing to click: 3 instant fails + 5-40 min back-off)', !B('party'));
t('board / store / station / newbie -> turns as before', B('board') && B('store') && B('station') && B('newbie') && B(''));
t('the rebuff watch and runBuffTurn both ask it (no FAILED count, no back-off)', /if \(!rebuffTurnNow\(\)\) \{ state\.buffNeedSince = 0; return; \}/.test(SRC) && /if \(!rebuffTurnNow\(\)\) \{ state\.buffNeedSince = 0; log\("rebuff turn skipped: this party's buffs come from its own buffers"\); return true; \}/.test(SRC));

console.log('C) BUFFLATE: a party buff that missed a member who was only out of reach / dead rests 30 s, not 10 min');
const R = new Function(blk('ROLEKIND-PURE') + '\nreturn { ROLEKIND, rkMissRestMs, rkBufferVerify };')();
const c = R.ROLEKIND.buff;
t('out of reach -> 30 s', R.rkMissRestMs(Object.assign({}, c, { reach: { Bob: false } }), 'Bob') === 30000);
t('in reach and still not landed (blocked / slots full) -> the 10 min rest stays', R.rkMissRestMs(Object.assign({}, c, { reach: { Bob: true } }), 'Bob') === c.skipMs && c.skipMs === 600000);
t('no reach info (old callers) -> 10 min as before', R.rkMissRestMs(c, 'Bob') === 600000);
{ const f = {}, pend = { at: 0, names: ['Far', 'Near'], ab: 'PA_UP', skillId: 1068, key: '1068@party', before: {} };
  R.rkBufferVerify(pend, () => ({}), 9000, f, { reach: { Far: false, Near: true } });
  t('rkBufferVerify: Far rests 30 s ("out of reach"), Near 10 min ("did not land")', f['1068@Far'].until === 9000 + 30000 && f['1068@Far'].why === 'out of reach' && f['1068@Near'].until === 9000 + 600000 && f['1068@Near'].why === 'did not land', f); }
t('the buffer upkeep passes who was in reach (dead or beyond max(900, cast range + 100) = out)', /const reach = \{\}; members\.forEach\(m => \{ reach\[m\.name\] = !\(m\.dead \|\| num\(m\.dist\) > reachMax\); \}\);/.test(SRC) && /return Math\.max\(900, r \+ 100\);/.test(SRC));
const BL = fs.readFileSync(path.join(ROOT, 'Dashboard', 'bufflogic.js'), 'utf8');
t('Dashboard/bufflogic.js carries the same ROLEKIND block (buff_logic_sync.js)', BL.includes('function rkMissRestMs(c, n)'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
