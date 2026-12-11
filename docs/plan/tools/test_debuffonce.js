// DEBUFFONCE-2026-12-10 guard (combat.md R16, WORKPLAN P1.3; Vykaax 2026-12-07 17:06: "Abyss Walker is casting Hex, 4 berserkers spamming Violent
// Temper ... over 800 casts", Grigory 2026-12-09: "still spamming on cooldown"). One debuff of a kind on a target, from one caster.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const t = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' - ' + JSON.stringify(x) : '')); } };
const i = SRC.indexOf('// DEBUFFONCE-PURE-BEGIN'), j = SRC.indexOf('// DEBUFFONCE-PURE-END');
t('DEBUFFONCE-PURE block present', i > 0 && j > i);
const P = new Function(SRC.slice(i, j) + '\nreturn { DEBONCE, debKindKey, debOrder, debMayCast };')();

console.log('A) the effect kind');
t('Hex and Violent Temper with the same AbnormalType are ONE kind', P.debKindKey('PD_DOWN', 122) === P.debKindKey('pd_down', 501) && P.debKindKey('pd_down', 501) === 'ab:pd_down');
t('no AbnormalType = the skill itself', P.debKindKey('', 501) === 'skill:501' && P.debKindKey('none', 7) === 'skill:7' && P.debKindKey(null, 9) === 'skill:9');

console.log('B) one caster per monster + kind (Vykaax replay: 4 berserkers + an Abyss Walker on one boss)');
const team = ['Bers1', 'Bers2', 'Bers3', 'Bers4', 'Walker'], kind = 'ab:pd_down', tid = 268436001;
const first = team.filter(me => P.debMayCast({ me, cands: team.filter(n => n !== me), tid, kind, marked: false, wantAgo: 0 }));
t('at the same second exactly ONE of the five casts', first.length === 1, first);
t('every window computes the same order (no messages needed)', JSON.stringify(P.debOrder(team, tid, kind)) === JSON.stringify(P.debOrder(team.slice().reverse(), tid, kind)));
const ord = P.debOrder(team, tid, kind);
t('the caster is the first of that order', first[0] === ord[0], { first, ord });
t('the next one steps in only after 8 s without the debuff landing (the first is dead / out of MP)', !P.debMayCast({ me: ord[1], cands: team.filter(n => n !== ord[1]), tid, kind, marked: false, wantAgo: 7000 })
  && P.debMayCast({ me: ord[1], cands: team.filter(n => n !== ord[1]), tid, kind, marked: false, wantAgo: 8000 }) && !P.debMayCast({ me: ord[2], cands: team.filter(n => n !== ord[2]), tid, kind, marked: false, wantAgo: 8000 }));
t('the kind on the target (anyone\'s cast, also the other skill) = nobody casts it, the first one neither', !team.some(me => P.debMayCast({ me, cands: team.filter(n => n !== me), tid, kind, marked: true, wantAgo: 60000 })));
t('alone (no teammate with the kind near) = I cast it', P.debMayCast({ me: 'Solo', cands: [], tid, kind, marked: false, wantAgo: 0 }));
const spread = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => P.debOrder(team, 268436000 + n, kind)[0]));
t('over several monsters the caster changes (the work is spread, not always the same berserker)', spread.size >= 2, [...spread]);

console.log('C) wired into the class-guide cast pick (hunting + raids both use crLive)');
t('crLive asks debOnceOk for every debuff row', /if \(s\.crOk && s\.cr\.a === 'debuff' && !debOnceOk\(s, tid\)\) s\.crOk = false;/.test(SRC));
t('the raid cast path runs crLive too', /if \(crOn\) \{ try \{ crLive\(cands, tgt, dT, worthT\); \} catch \(e\) \{ \} \}/.test(SRC));
t('a debuff mark carries its kind + the skill\'s real time (was 20 s for all)', /kind: debSkillKind\(info\.id\), dur: num\(info\.cr\.dur\) \|\| debSkillDur\(info\.id, 20\)/.test(SRC) && /if \(info\.cr\.kind\) m\[String\(info\.cr\.kind\)\] = until;/.test(SRC));
t('the team mark message carries the kind, the receiver stores it', /dur: num\(info\.cr\.dur\), kind: String\(info\.cr\.kind \|\| ''\) \}\);/.test(SRC) && /cr: \{ a: 'debuff', ab: d\.ab, dur: num\(d\.dur\), kind: String\(d\.kind \|\| ''\) \} \}, num\(d\.tid\)\);/.test(SRC));
t('every window tells the team its debuff kinds (swarm.debkinds) and keeps the teammates\'', /App\.emit\('swarm\.debkinds', \{ kinds: ks \}\)/.test(SRC) && /App\.on\('swarm\.debkinds'/.test(SRC));
t('a teammate counts only when alive, near (2500) and heard from in the last 3 min', /if \(!p \|\| p\.IsDead \|\| now\(\) - num\(p\.at\) > 15000 \|\| Math\.hypot\(num\(p\.X\) - num\(Me\.X\), num\(p\.Y\) - num\(Me\.Y\)\) > DEBONCE\.near\) return;/.test(SRC)
  && P.DEBONCE.near === 2500 && P.DEBONCE.freshMs === 180000);

// DEBUFFROWSOFF-2026-12-10 (owner, WORKPLAN P1.3: "switch both off"): no class runs Fallen Arrow / Abyssal Blaze automatically
// (owner install only: a public install has no class_rotations_user.json and keeps the guide's own rows)
{ const fs2 = require('fs'), p2 = require('path'), D2 = p2.join(__dirname, '..', '..', '..', 'Scripts', 'data'), uf = p2.join(D2, 'class_rotations_user.json');
  if (fs2.existsSync(uf)) {
    let on = [], off = 0;
    for (const f of fs2.readdirSync(p2.join(D2, 'class_rotation'))) { let j = null; try { j = JSON.parse(fs2.readFileSync(p2.join(D2, 'class_rotation', f), 'utf8')); } catch (e) { continue; }
      (j.rows || []).filter(r => r.id === 1431 || r.id === 1433).forEach(r => { if (r.auto) on.push(`${j.name} ${r.a}:${r.id}`); else off++; }); }
    t(`Fallen Arrow + Abyssal Blaze: every class row off (${off} off${on.length ? '; still on: ' + on.slice(0, 3).join(', ') : ''})`, !on.length && off > 0);
  } else t('Fallen Arrow + Abyssal Blaze: no owner ticks file here (public install) - guide rows unchanged', true);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
