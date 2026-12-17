// GUARD TEST SSSEAL-2026-12-16 (owner decisions A-E after the 2026-12-16 Seven Signs analysis; docs/requirements/hunting.md SSSEAL):
//   A  Bishop2 signed up 2026-12-12 10:15 (Logs/dawn.log "#1273 You will participate ... Lords of Dawn"); on 2026-12-15 12:24 the validation page
//      "The Lords of Dawn have once again crushed ..." was read as "not a member" and wiped her record to status none -> one wiped member closed the
//      party's catacombs. Now: that page says nothing about me, 'none' never overwrites a signed record of the cycle, wiped files are repaired on
//      read, and a "not signed up" / "loser" refusal needs a priest read within the last hour (parity guard).
//   B  the seal vote: global shares (seven_signs.json "seals", default 50/50 Avarice / Gnosis), split per character so every party is mixed, stable.
//   C  Dusk = a party option (seven_signs.json "sides"); the Dusk sign-up is refused until the probe's link texts are recorded; !ssprobe dusk <name>.
//   D  2 silent Ziggurat attempts (no teleport, no refusal) in a validation week close that kind until the Monday change; the seal owners decide per
//      kind (necropolis = Avarice, catacomb = Gnosis): Dawn won but owns only Avarice = catacombs closed, necropolises open.
//   E  the seal stones link "Contributing seal stones" matches (stonesGiven was always 0).
// Offline: no game, no L2Swarm, no live files written.   node docs/plan/tools/test_ss_seals.js [--swarm <file>]   (exit 1 on a failure)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const ai = process.argv.indexOf('--swarm');
const SRC = fs.readFileSync(ai > 0 ? path.resolve(process.argv[ai + 1]) : path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
const HTML = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8'), SSL = require(path.join(ROOT, 'Dashboard', 'sslogic.js'));
const CMDS = fs.readFileSync(path.join(ROOT, 'Dashboard', 'commands.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const slice = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('not found: ' + a); return s.slice(i, j); };
const fnSrc = (head) => { const i = SRC.indexOf(head); if (i < 0) return ''; const j = SRC.indexOf('\n}\n', i); return SRC.slice(i, j + 2); };
const T = (iso) => Date.parse(iso), H = 18, EVERY = 6 * 3600e3;

const SEAL = slice(SRC, '// SSSEAL-PURE-BEGIN', '// SSSEAL-PURE-END'), GATE = slice(SRC, '// SSGATE-PURE-BEGIN', '// SSGATE-PURE-END');
const M = new Function(slice(SRC, '// ESCPURE-BEGIN', '// ESCPURE-END') + '\n' + SEAL + '\n' + GATE + '\n' +
  'const htmlText = (s) => String(s).replace(/<[^>]+>/g, "").replace(/\\s+/g, " ").trim();\n' + fnSrc('function ssParse(html) {') +
  '\nreturn { ssSealShares, ssSealPick, ssSealOf, ssSideOf, ssDuskLinks, ssMergeMine, ssRepairRec, ssParseSeals, ssZigSilentAdd, ssSilentWhy, ssCarry, ssInfoLink, SS_STONES_RE, SS_KIND_SEAL, ssParse, ssgNow, ssgOne, ssGateDecide, ssgReason, ssgNextChange };')();

// ---------------------------------------------------------------------------------------------------------------- A: the Bishop2 wipe
console.log('A) the Bishop2 wipe (2026-12-15 12:24) + repair + parity guard');
const CRUSHED = '<html> <body> Priest of Dawn: <br>All hail the eternal empire of twilight! The Lords of Dawn have once again crushed the vulgar Revolutionaries of Dusk!<br> This bright dawn brings an end to chaos and achieves a new world order!<br><font color="FF0000">[The seal validation period is underway.]</font><br> <font color="LEVEL">[Seven Signs Information]</font> <br> <a action="bypass -h 00">What is the Seven Signs?</a> </body></html>';
{
  const p = M.ssParse(CRUSHED);
  ok(p.period === 'validation' && p.winner === 'dawn' && p.mine === '', `"once again crushed" = validation, Dawn won, says nothing about me (mine "${p.mine}", was "none")`);
  // the real record of Bishop2 before the wipe (dawn.log 2026-12-12T10:15:53.565Z: #1273)
  const signed = { v: 2, cycle: '2026-12-07', side: 'dawn', status: 'signed', signedAt: T('2026-12-12T10:15:53.565Z'), classId: 97, tries: 0 };
  ok(M.ssMergeMine(signed, p.mine, '2026-12-07', T('2026-12-15T12:24:39Z')) === null, 'replay: the 12-15 page leaves her record alone');
  ok(M.ssMergeMine(signed, 'none', '2026-12-07', T('2026-12-15T12:24:39Z')) === null, "even an explicit 'none' never overwrites a record signed up this cycle");
  const mem = M.ssMergeMine({ cycle: '2026-12-07', status: 'member' }, 'none', '2026-12-07', 1);
  ok(mem === null, "'none' never overwrites a member of this cycle either");
  const old = M.ssMergeMine({ cycle: '2026-11-23', status: 'signed' }, 'none', '2026-12-07', 5);
  ok(old && old.status === 'none' && old.cycle === '2026-12-07', "'none' still writes over a record of an older cycle");
  const dawn = M.ssMergeMine({ cycle: '2026-12-07', status: 'signed' }, 'dawn', '2026-12-07', 5);
  ok(dawn && dawn.status === 'signed' && dawn.side === 'dawn', 'a "Lords of Dawn have defeated" page keeps signed');
  // the repair of the wiped file (Logs/sevensigns_Bishop2.json as it was on 2026-12-16)
  const wiped = { classId: 97, tries: 0, cycle: '2026-12-07', side: '', status: 'none', at: 1797337479517, v: 2, signedAt: 1797070553565 };
  ok(M.ssRepairRec(wiped) && wiped.status === 'signed' && wiped.side === 'dawn' && /none->signed/.test(wiped.repaired), `repair on read: status none + a sign-up inside cycle 2026-12-07 = signed (${wiped.status})`);
  ok(!M.ssRepairRec(wiped), 'a repaired record is not repaired twice');
  ok(!M.ssRepairRec({ cycle: '2026-12-07', status: 'none', signedAt: T('2026-11-26T10:00:00Z') }), 'a sign-up of the cycle before is not taken for this one');
  ok(!M.ssRepairRec({ cycle: '2026-12-07', status: 'none' }), 'status none without a sign-up time stays none');
  ok(!M.ssRepairRec({ cycle: '2026-12-07', status: 'failed', signedAt: T('2026-12-12T10:00:00Z') }), 'only status none is repaired');
  // the gate with the repaired record: validation, Dawn won, read 20 min ago -> enter
  const st = { period: 'validation', winner: 'dawn', checkedAt: T('2026-12-16T10:00:00Z') };
  const cur = M.ssgNow(st, T('2026-12-16T10:20:00Z'), H, EVERY);
  ok(cur.cycle === '2026-12-07' && cur.period === 'validation', `period math: validation of cycle ${cur.cycle}`);
  const g = M.ssGateDecide(cur, [{ name: 'Bishop2', rec: wiped }, { name: 'Alpha', rec: { cycle: '2026-12-07', status: 'signed' } }], 'necropolis', {});
  ok(g.ok && g.code === 'winner', `party with the repaired Bishop2: ${g.state} (${g.code})`);
  // parity guard
  const unsigned = [{ name: 'Bishop2', rec: { cycle: '2026-12-07', status: 'none' } }];
  const fresh = M.ssGateDecide(cur, unsigned, 'necropolis', {});
  ok(fresh.state === 'closed' && fresh.code === 'notsigned', 'not signed up, priest read 20 min ago: closed (notsigned)');
  const later = M.ssgNow(st, T('2026-12-16T11:30:00Z'), H, EVERY), gOld = M.ssGateDecide(later, unsigned, 'necropolis', {});
  ok(gOld.state === 'check' && gOld.code === 'parity', `not signed up, priest read 90 min ago: read him again first (${gOld.state}/${gOld.code})`);
  const lsr = M.ssGateDecide(later, [{ name: 'Aa', rec: { cycle: '2026-12-07', status: 'dusk' } }], 'catacomb', {});
  ok(lsr.state === 'check' && lsr.code === 'parity', 'loser (Dusk while Dawn won), read 90 min ago: read him again first');
  // owner 2026-12-16: a priest read made for the guard counts until the next Monday change (parityUntil); the old 6 h parityAt stays the fallback
  const until = M.ssgNextChange(T('2026-12-16T10:05:00Z'), H);
  const kept = M.ssgNow(Object.assign({}, st, { parityAt: T('2026-12-16T10:05:00Z'), parityUntil: until }), T('2026-12-18T20:00:00Z'), H, EVERY);
  ok(M.ssGateDecide(kept, unsigned, 'necropolis', {}).code === 'notsigned', 'a priest read made for the guard (parityUntil) decides until the Monday change: 2.5 days later still no trip');
  const gone = M.ssgNow(Object.assign({}, st, { parityAt: T('2026-12-16T10:05:00Z'), parityUntil: until }), until + 3600e3, H, EVERY);
  ok(M.ssGateDecide(gone, unsigned, 'necropolis', {}).code !== 'notsigned' || gone.cycle !== kept.cycle, '... and after the Monday change it is not trusted any more');
  const k6 = M.ssgNow(Object.assign({}, st, { parityAt: T('2026-12-16T10:05:00Z') }), T('2026-12-16T13:00:00Z'), H, EVERY);
  ok(M.ssGateDecide(k6, unsigned, 'necropolis', {}).code === 'notsigned', 'an old record without parityUntil: the 6 h fallback');
  ok(/Checking first/.test(M.ssgReason(gOld, later)), `the sentence: "${M.ssgReason(gOld, later)}"`);
  // the week a tester's carried-forward state got wrong (validation carried while the priest said competition): never a refusal without a fresh read
  const carried = M.ssgNow({ period: 'competition', checkedAt: T('2026-12-08T19:00:00Z') }, T('2026-12-16T10:00:00Z'), H, EVERY);
  const gc = M.ssGateDecide(carried, unsigned, 'catacomb', {});
  ok(carried.period === 'validation' && gc.state === 'check', `a period carried forward over the Monday change never refuses by itself (${carried.period} -> ${gc.state}/${gc.code})`);
  // host wiring
  ok(/ssRepairRec\(r\)/.test(fnSrc('function ssRead(n)')) && /File\.WriteAllText\(ssFile\(n\)/.test(fnSrc('function ssRead(n)')), 'ssRead repairs and writes the fixed record back');
  ok(/ssMergeMine\(ssRead\(Me\.Name\), r\.mine/.test(fnSrc('function ssSaveState(r)')) && !/status: 'none' \}\)/.test(fnSrc('function ssSaveState(r)')), 'ssSaveState writes my record only through ssMergeMine');
  ok(/ssCarry\(ssState\(\), s\)/.test(fnSrc('function ssSaveState(r)')), 'ssSaveState keeps the seal owners / silent attempts / closed kinds of the cycle');
  ok(/g\.code === 'parity'/.test(fnSrc('async function ssGateTrip(')) && /parityAt = now\(\)/.test(fnSrc('async function ssGateTrip(')), 'the gate trip stamps the parity read');
  ok(/a\.code !== 'parity'/.test(fnSrc('function ssSpotOk(s)')), 'the automatic spot pick never makes a trip only to re-read the priest');
}

// ---------------------------------------------------------------------------------------------------------------- B: the seal split
console.log('B) the seal vote: 50/50 Avarice / Gnosis, mixed in every party, stable');
{
  const sh = M.ssSealShares(null);
  ok(sh.avarice === 50 && sh.gnosis === 50 && sh.strife === 0, 'default shares 50/50 Avarice / Gnosis');
  ok(M.ssSealShares({ seals: { avarice: 70, gnosis: 30 } }).avarice === 70, 'shares from seven_signs.json "seals"');
  ok(M.ssSealShares({ seals: { avarice: 0, gnosis: 0 } }).avarice === 50, 'all zero = the default');
  const team = ['Alpha', 'Bishop1', 'Destroyer1', 'Destroyer2', 'Doombringer1', 'Necro1', 'Inspector1', 'Chanter1', 'Saint1'];
  const pick = (L) => L.map(n => M.ssSealPick(n, L, sh));
  const a = pick(team), b = pick(team.slice().reverse());
  ok(JSON.stringify(a) === JSON.stringify(team.map(n => M.ssSealPick(n, team.slice().reverse(), sh))), 'stable: the same roster in any order gives everyone the same seal');
  const nA = a.filter(x => x === 'avarice').length, nG = a.filter(x => x === 'gnosis').length;
  ok(nA >= 4 && nG >= 4 && nA + nG === 9, `a party of 9 is mixed: ${nA} Avarice / ${nG} Gnosis`);
  ok(M.ssSealPick('alpha', team, sh) === M.ssSealPick('Alpha', team, sh), 'names in any case');
  // many parties together: the global share is ~50/50
  let tA = 0, tN = 0;
  for (let p = 0; p < 60; p++) { const L = Array.from({ length: 1 + (p % 9) }, (_, i) => `P${p}m${i}x`); L.forEach(n => { tN++; if (M.ssSealPick(n, L, sh) === 'avarice') tA++; }); }
  ok(Math.abs(tA / tN - 0.5) < 0.06, `60 parties (sizes 1-9): ${tA}/${tN} Avarice = ${(100 * tA / tN).toFixed(1)} % (global 50/50)`);
  let wA = 0, wN = 0; const s73 = M.ssSealShares({ seals: { avarice: 70, gnosis: 30 } });
  for (let p = 0; p < 60; p++) { const L = Array.from({ length: 2 + (p % 8) }, (_, i) => `Q${p}n${i}`); L.forEach(n => { wN++; if (M.ssSealPick(n, L, s73) === 'avarice') wA++; }); }
  ok(Math.abs(wA / wN - 0.7) < 0.07, `shares 70/30: ${(100 * wA / wN).toFixed(1)} % Avarice`);
  ok(M.ssSealOf({ cycle: '2026-12-21', seal: 'gnosis' }, '2026-12-21', 'avarice') === 'gnosis', 'a character signed up this cycle keeps its recorded seal');
  ok(M.ssSealOf({ cycle: '2026-12-07', seal: 'gnosis' }, '2026-12-21', 'avarice') === 'avarice', 'the next cycle takes the new pick');
  const su = fnSrc('async function dawnSignUp()');
  ok(/const seal = ssMySeal\(cyc\), sealRe = new RegExp\('seal of ' \+ seal, 'i'\)/.test(su) && /sealRe, \//.test(su) && !/CONFIG\.sevenSigns\.seal/.test(su), 'dawnSignUp clicks MY seal (no fixed Avarice, no any-seal fallback)');
  ok(/r\.seal = seal/.test(su) && /r\.signedSide = 'dawn'/.test(su), 'the seal is recorded in sevensigns_<name>.json at the sign-up');
}

// ---------------------------------------------------------------------------------------------------------------- C: Dusk
console.log('C) Dusk per party: refused until probed');
{
  ok(M.ssSideOf(null, 'Alpha') === 'dawn' && M.ssSideOf({ sides: { alpha: 'Dusk' } }, 'Alpha') === 'dusk' && M.ssSideOf({ sides: { Other: 'dusk' } }, 'Alpha') === 'dawn', 'side per party (seven_signs.json "sides", default dawn, any case)');
  ok(M.ssDuskLinks(null).length === 0 && M.ssDuskLinks({ duskLinks: ['Participation in the Seven Signs', ' '] }).length === 1, 'duskLinks = the recorded texts');
  const su = fnSrc('async function dawnSignUp()'), iDusk = su.indexOf("ssMySide() === 'dusk'"), iWalk = su.indexOf('dawnPriestNear(400)');
  ok(iDusk > 0 && iDusk < iWalk && /Dusk sign-up needs the probe first: !ssprobe dusk \$\{Me\.Name\}/.test(su) && /'duskprobe'\)/.test(su), 'a Dusk party never walks to the Priest of Dawn: "Dusk sign-up needs the probe first: !ssprobe dusk <name>"');
  ok(/firstclass\|duskprobe\)\$\/\.test\(status\) \? 0 : 1/.test(su), 'the refusal is not a failed try');
  const cur = M.ssgNow({ period: 'competition', checkedAt: T('2026-12-21T19:00:00Z') }, T('2026-12-22T10:00:00Z'), H, EVERY);
  const g = M.ssGateDecide(cur, [{ name: 'Aa', rec: { cycle: '2026-12-21', status: 'duskprobe' } }], 'catacomb', {});
  ok(g.state === 'closed' && g.code === 'duskprobe' && /!ssprobe dusk Aa/.test(g.why), `the gate: ${g.code} — "${M.ssgReason(g, cur)}"`);
  ok(/r\.status === 'duskprobe'\) return ssSideOf/.test(fnSrc('function ssNeeds(n)')), 'no automatic retry loop while the party is set to Dusk');
  const pr = fnSrc('async function ssProbeDusk()');
  ok(/ssInfoLink\(l\.text\)/.test(pr) && /ssprobe_dusk\.json/.test(pr) && !/townCommand|leadGoGiran|dawnSignUp|teamTeleport/.test(pr), 'the probe clicks info links only, saves the pages, never travels / signs up');
  ok(['What is the Seven Signs?', 'Participation in the Seven Signs', 'Seal of Avarice', 'Seal Status', 'How do I participate in the Seven Signs?'].every(M.ssInfoLink), 'info links: what is / participation / seal pages / status');
  ok(!['"I wish to fight for the Seal of Avarice."', 'Purchase Record of the Seven Signs.', 'Contributing seal stones', '"I wish to participate in the Festival of Darkness."', 'Exchange seal stones for ancient adena.', 'Recieve bonuses for gathering seal stones.', 'Yes', 'Purchase consumable items.'].some(M.ssInfoLink), 'never: a seal vote, a purchase, seal stones, the festival, a yes');
  ok(/case '!ssprobe'/.test(SRC) && /ssProbeDusk\(\)/.test(slice(SRC, "case '!ssprobe'", 'break;')), 'order !ssprobe dusk <name> (only that character)');
  ok(/id: 'ssprobe'/.test(CMDS) && /!ssprobe dusk \{name\}/.test(CMDS), 'dashboard command catalog has it');
}

// ---------------------------------------------------------------------------------------------------------------- D: silent Ziggurat + seals
console.log('D) silent Ziggurat -> closed until Monday; seal owners per kind');
{
  const st0 = { period: 'validation', winner: 'dawn', checkedAt: T('2026-12-15T12:24:39Z') };
  const t1 = T('2026-12-15T12:31:00Z'), cur = M.ssgNow(st0, t1, H, EVERY);
  let a = M.ssZigSilentAdd(st0, 'catacomb', cur, t1);
  ok(a.n === 1 && !a.close, '1st silent attempt: not closed yet');
  a = M.ssZigSilentAdd(a.s, 'catacomb', cur, t1 + 40000);
  ok(a.n === 1 && !a.close, "a teammate's try 40 s later is the same attempt");
  a = M.ssZigSilentAdd(a.s, 'catacomb', cur, t1 + 15 * 60000);
  ok(a.n === 2 && a.close, '2nd attempt 15 min later: close the catacombs');
  const why = M.ssSilentWhy('catacomb', 'dawn');
  ok(why === 'Catacombs closed: Dawn does not hold the Seal of Gnosis (the Ziggurat does not answer)', `why: "${why}"`);
  const closed = Object.assign({}, a.s, { closedKinds: { catacomb: { cycle: cur.cycle, period: cur.period, until: cur.nextChange, why } } });
  const c2 = M.ssgNow(closed, t1 + 20 * 60000, H, EVERY), signed = [{ name: 'Alpha', rec: { cycle: cur.cycle, status: 'signed' } }];
  const gc = M.ssGateDecide(c2, signed, 'catacomb', {}), gn = M.ssGateDecide(c2, signed, 'necropolis', {});
  ok(gc.state === 'closed' && gc.code === 'silent' && gc.until === cur.nextChange, `catacomb closed until the Monday change: "${M.ssgReason(gc, c2)}"`);
  ok(gn.ok && gn.code === 'winner', 'necropolises stay open');
  const next = M.ssgNow(closed, T('2026-12-22T10:00:00Z'), H, EVERY);
  ok(M.ssGateDecide(next, [{ name: 'Alpha', rec: { cycle: next.cycle, status: 'signed' } }], 'catacomb', {}).ok, 'after the Monday change it opens again');
  const comp = M.ssgNow({ period: 'competition', checkedAt: T('2026-12-21T19:00:00Z') }, T('2026-12-22T10:00:00Z'), H, EVERY);
  ok(!M.ssZigSilentAdd({}, 'catacomb', comp, 1).close && !M.ssZigSilentAdd(M.ssZigSilentAdd({}, 'catacomb', comp, 1).s, 'catacomb', comp, 1e6).close, 'a silent Ziggurat in the competition week never closes a kind');
  // seal owners
  ok(JSON.stringify(M.ssParseSeals('[Seal Status][Seal of Avarice: Lords of Dawn][Seal of Gnosis: Lords of Dawn][Seal of Strife: Revolutionaries of Dusk]Go back.')) === JSON.stringify({ avarice: 'dawn', gnosis: 'dawn', strife: 'dusk' }), 'the L2Toggle Seal Status text (dawn.log 2026-10-13)');
  ok(M.ssParseSeals('Priest of Dawn: All hail') === null, 'another page: null');
  const sealsAv = Object.assign({}, st0, { seals: { cycle: cur.cycle, avarice: 'dawn', gnosis: 'none', strife: 'dusk' } });
  const cs = M.ssgNow(sealsAv, t1, H, EVERY);
  const sc = M.ssGateDecide(cs, signed, 'catacomb', {}), sn = M.ssGateDecide(cs, signed, 'necropolis', {});
  ok(sc.state === 'closed' && sc.code === 'seal' && /Seal of Gnosis/.test(sc.why), `Dawn won, owns only Avarice: catacomb closed ("${M.ssgReason(sc, cs)}")`);
  ok(sn.ok, 'Dawn won, owns Avarice: necropolis open');
  const oldSeals = M.ssgNow(Object.assign({}, st0, { seals: { cycle: '2026-11-23', gnosis: 'none' } }), t1, H, EVERY);
  ok(M.ssGateDecide(oldSeals, signed, 'catacomb', {}).ok, 'seal owners of another cycle are ignored');
  const carried = M.ssCarry({ seals: { cycle: cur.cycle, gnosis: 'dawn' }, closedKinds: { catacomb: { cycle: cur.cycle }, necropolis: { cycle: 'old' } }, zigSilent: { catacomb: { cycle: 'old' } } }, { cycle: cur.cycle });
  ok(carried.seals && carried.closedKinds.catacomb && !carried.closedKinds.necropolis && !carried.zigSilent, 'a new priest read keeps this cycle\'s seals / closed kinds and drops old ones');
  // the dashboard says the same
  for (const [nm, L] of [['sslogic.js', SSL]]) { const cc = L.ssgNow(closed, t1 + 20 * 60000, H, EVERY), g2 = L.ssGateDecide(cc, signed, 'catacomb', {}); ok(g2.code === 'silent' && L.ssgReason(g2, cc) === M.ssgReason(gc, c2), `dashboard ${nm}: the same closed chip sentence`); }
  { const ui = new Function(slice(HTML, '// SSGATE-UI-BEGIN', '// SSGATE-UI-END') + '\nreturn { ssgNow, ssGateDecide, ssgReason };')(), cu = ui.ssgNow(closed, t1 + 20 * 60000, H, EVERY), g3 = ui.ssGateDecide(cu, signed, 'catacomb', {});
    ok(g3.code === 'silent' && ui.ssgReason(g3, cu) === M.ssgReason(gc, c2), 'dashboard index.html picker: the same closed chip sentence'); }
  // host wiring
  const zg = fnSrc('async function zigguratEnter(d)');
  ok(/let silent = 0/.test(zg) && /if \(r !== 'tp' && !insideDungeon\(d\)\) silent\+\+/.test(zg) && /silent >= 2/.test(zg) && /ssZigSilent\(d, silent\)/.test(zg), 'zigguratEnter counts silent tries and reports 2+');
  const zs = fnSrc('function ssZigSilent(d, tries)');
  ok(/note\(`seven signs: \$\{why\}/.test(zs) && /, true\)/.test(zs) && /closedKinds/.test(zs) && /SSSEAL\.at = 0/.test(zs), 'ssZigSilent closes the kind in the shared state, says it in party chat once, asks for the seals');
  ok(/ssSealsMaybe\(npc\)/.test(fnSrc('async function dawnPeriod(walk)')), 'the next priest read in a validation week reads the seal status');
  const rs = fnSrc('async function ssReadSeals(npc)');
  ok(/ssInfoLink\(l\.text\)/.test(rs) && /ssParseSeals/.test(rs) && /clicks < 6/.test(rs), 'the seal status reader clicks info links only (max 6)');
  // a dashboard choice of the closed kind goes to the automatic spot (no loop): manualSpot asks ssTeamAllowed, which now says closed
  ok(/g && g\.state === 'closed'/.test(SRC) && /kind: 'blocked'/.test(SRC), 'a dashboard choice of a closed kind = blocked, the automatic spot meanwhile');
}

// ---------------------------------------------------------------------------------------------------------------- E: seal stones
console.log('E) the seal stones link');
{
  ok(M.SS_STONES_RE.test('Contributing seal stones') && M.SS_STONES_RE.test('I want to contribute Seal Stones.') && M.SS_STONES_RE.test('Contribute the seal stones'), 'matches "Contributing seal stones" (L2Toggle) and the datapack text');
  ok(!M.SS_STONES_RE.test('How do I collect seal stones?') && !M.SS_STONES_RE.test('Exchange seal stones for ancient adena.'), 'not the info / exchange links');
  ok(/\[SS_STONES_RE, \/all of my seal stones\/i\]/.test(fnSrc('async function dawnContribute()')), 'dawnContribute uses it');
}

console.log(`\nss_seals: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
