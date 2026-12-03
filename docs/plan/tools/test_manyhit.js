// MANYHIT-2026-11-25 (owner "Yes" to Nuker19's 18 deaths): a monster has no TargetObjId, so the engine saw at most ONE monster on her (all 1191
// escapes in escape.log: "with 1 attacker"); the hunting loop re-targeted on every hit; every fatal escape began with 11-13 s of crowd control
// while 2-3 monsters hit her; the potion came only when no heal skill was ready.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const cut = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing ' + a); return SRC.slice(i, j); };

const H = new Function(cut('const MANYHIT = {', '/** Monsters within 1500 on my floor') + '\nreturn { MANYHIT, escHitRecent };')();
const T = 1764100000000, hits = { 101: T - 1000, 102: T - 3000, 103: T - 9000 };
t('replay 08:05: Taik Orc + Grave Guard hit her 1 s / 3 s ago = both count as hitting me; one 9 s ago does not', H.escHitRecent(hits, 101, T) && H.escHitRecent(hits, '102', T) && !H.escHitRecent(hits, 103, T) && !H.escHitRecent(hits, 999, T));
t('source: escAttackers counts every monster that hit me (HITME), not only the last one', SRC.includes('hitMe: hitId === id || escHitRecent(HITME, id, now())'));

const AF = new Function(cut('var ATTACKFIRST = {', '// ATTACKFIRST-PURE-END') + '\nreturn attackFirstPick;')();
const me = 'Nuker19', now = T;
const oldHits = [{ id: 2, on: me, at: now - 300, d: 200 }];                                   // before: only the last hitter
const newHits = [{ id: 2, on: me, at: now - 300, d: 200 }, { id: 1, on: me, at: now - 900, d: 150 }];   // now: every hitter of the last 5 s
t('target thrash: before, her target (Taik Orc, hit her 0.9 s ago) was dropped for the last hitter', AF({ cur: 1, me, team: [], healers: [], hits: oldHits, now }) !== null);
t('target thrash: now her target that hits her is kept (finish it)', AF({ cur: 1, me, team: [], healers: [], hits: newHits, now }) === null);
t('source: attackFirstNow adds every HITME hitter of the last 5 s', SRC.includes("Object.keys(HITME).forEach(id => { if (now() - num(HITME[id]) <= ATTACKFIRST.freshMs) add(id, Me.Name, num(HITME[id])); })"));

const C = new Function(cut('function escCcFirst(', '/**\n * The escape state machine') + '\nreturn escCcFirst;')();
t('escape: 2+ monsters on me below 40 % = run first (no 11 s of crowd control)', !C(3, 28, false) && !C(2, 39, false));
t('escape: one monster, or HP >= 40 %, or a test = crowd control first as before', C(1, 20, false) && C(3, 45, false) && C(3, 20, true) && C(0, 10, false));
t('source: escapeRun asks escCcFirst before the crowd control; a stuck run still casts CC', SRC.includes('ccNow = escCcFirst(ct.length, hp(), o.test)') && SRC.includes("if (tryN === 0) { step('cc', 'stuck while being hit — crowd control again before the next direction'); await ccRound(2); }"));
const sh = cut('async function escSelfHeal() {', '/** Scroll of Escape standing still.');
t('self heal: the potion goes in BEFORE the heal skill (not only when no heal is ready)', sh.indexOf('potion first (HP') > 0 && sh.indexOf('potion first (HP') < sh.indexOf('const k = !hiveHealsOn()'));
console.log(`manyhit: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
