// GUARD TEST SSIGNUP-2026-12-03 (tester Vykaax 1 Dec 17:30 + 2 Dec 17:39, owner Niclas "mine did the same"): "Very often, the whole party does not
// get signed up for Seven Signs. Locked out of cata for the week now" / "raid parties forgot to sign up for cata".
// Root causes (Scripts_dev/swarm.js, SSIGNUP-PURE + wiring):
//   1. raid circuit parties never signed up: ssBusyWhy() = "the raid circuit owns the party" stopped every automatic path and the circuit had no
//      Seven Signs step -> rcDawnDue / rcDawn between two bosses
//   2. members asked by the leader's own step (catacomb gate / circuit) refused on ssBusyWhy -> swarm.dawn step: true + ssMemberBusy
//   3. #1275 "You've chosen to fight for the Seal of Avarice" overwritten in lastSysMsg by "#304 Clan member ... logged in" / "#1983 You have left the
//      Buff Store Only Zone" -> a sign-up that worked was written 'failed' (Logs/dawn.log 2026-11-10 Healer15, 2026-11-27 Nuker31 / Nuker32)
//   4. period never read (fresh install) -> nobody went to the priest -> ssAutoDue: unknown = go (every 6 h)
//   + dashboard: the 7 Signs page lists every character not signed up this cycle with the reason (sevensigns_api.js notSignedList).
// Offline: no game, no L2Swarm, no live files.   node docs/plan/tools/test_ssignup.js [--swarm <file>]   (exit 1 on a failure)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const ai = process.argv.indexOf('--swarm');
const SRC = fs.readFileSync(ai > 0 ? path.resolve(process.argv[ai + 1]) : path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const slice = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i + 1); if (i < 0 || j < 0) throw new Error('not found: ' + a); return SRC.slice(i, j); };
const fnBody = (head, n) => { const i = SRC.indexOf(head); return i < 0 ? '' : SRC.slice(i, i + (n || 2000)); };

console.log('1) SSIGNUP-PURE');
const pc = { Math, JSON, Number, String, Object, Array, isFinite };
vm.createContext(pc);
vm.runInContext(slice('// SSIGNUP-PURE-BEGIN', '// SSIGNUP-PURE-END') + '\n;globalThis.__M = { ssSignedMsg, ssAutoDue, ssMemberBusy, SS_SIGNED_RE };', pc);
const M = pc.__M;
// #3: the real server lines of Logs/dawn.log (2026-11-10 Healer15, 2026-11-27 Nuker31)
const t0 = 1000;
const ring = [{ at: 900, id: 1275, text: "#1275 You've chosen to fight for the Seal of Avarice during this quest event period." },   // an older one (another try)
  { at: 1500, id: 1275, text: "#1275 You've chosen to fight for the Seal of Avarice during this quest event period." },
  { at: 1700, id: 304, text: '#304 Clan member Rhaeis50 has logged into game.' }];
ok(/chosen to fight/.test(M.ssSignedMsg(ring, t0)), 'the #1275 success is found although "#304 Clan member ... logged in" came after it (was: lastSysMsg only -> "failed")');
ok(/chosen to fight/.test(M.ssSignedMsg([ring[1], { at: 1600, id: 1983, text: '#1983 You have left the Buff Store Only Zone' }], t0)), '... and after "#1983 You have left the Buff Store Only Zone"');
ok(M.ssSignedMsg([ring[0], ring[2]], t0) === '', 'a success line from BEFORE this click does not count');
ok(M.ssSignedMsg([{ at: 1200, text: '#1273 You will participate in the Seven Signs as a member of the Lords of Dawn.' }], t0) !== '', 'the L2J "as a member of the Lords of Dawn" line counts');
ok(M.ssSignedMsg([{ at: 1200, text: '#1278 You are a member of the Revolutionaries of Dusk' }], t0) === '' && M.ssSignedMsg(null, t0) === '', 'Dusk / nothing = not signed');
// #4 + the throttle
const D = (o) => M.ssAutoDue(Object.assign({ nowMs: 10 * 3600e3, everyMs: 30 * 60000, unknownEveryMs: 6 * 3600e3 }, o));
ok(D({ period: 'unknown', lastAt: 0 }).go, 'period never read (fresh install): go and read the Priest of Dawn (was: nothing ever happened)');
ok(!D({ period: 'unknown', lastAt: 9 * 3600e3 }).go, '... at most every 6 h');
ok(D({ period: 'competition', need: 3, lastAt: 0 }).go && !D({ period: 'competition', need: 3, lastAt: 10 * 3600e3 - 60000 }).go, 'competition + 3 not signed: go, again only after the wait');
ok(!D({ period: 'competition', need: 0, lastAt: 0 }).go, 'competition, everyone signed: no trip');
ok(!D({ period: 'validation', need: 5, lastAt: 0 }).go, 'validation: nobody can sign up - no trip');
// #2: members asked by the leader's own step
const B = M.ssMemberBusy;
ok(B({ step: true }, { auto: 'the raid circuit owns the party (24/7)' }) === '', "the leader's own step (gate / circuit): the circuit owner never blocks the member");
ok(B({}, { auto: 'the raid circuit owns the party (24/7)' }) !== '', 'a plain automatic ask still steps aside for the circuit / a control owner');
ok(B({ step: true }, { quest: true }) !== '' && B({ step: true }, { order: '!supply' }) !== '' && B({ step: true }, { order: '!dawn' }) === '', 'a quest or your own order still wins (a !dawn order does not block)');
ok(B({ manual: true }, { auto: 'x' }) === '' && B({ manual: true }, { quest: true }) === 'my quest runs', '!dawn (manual) unchanged: only a quest / another order');

console.log('2) wiring (Scripts_dev/swarm.js)');
const su = slice('async function dawnSignUp() {', 'async function dawnContribute() {');
ok(/const smx = ssSignedMsg\(sysMsgRing, t0\); if \(smx\) return fin\(/.test(su) && /const smOk = ssSignedMsg\(sysMsgRing, t0\);[\s\S]{0,200}if \(smOk\) return fin\(`server: \$\{smOk\.slice\(0, 140\)\}`, 'signed'\);/.test(su), 'dawnSignUp reads the whole ring of server messages since the first click (page loop + end)');
ok(/const sysMsgRing = \[\];/.test(SRC) && /sysMsgRing\.push\(lastSysMsg\); if \(sysMsgRing\.length > 40\) sysMsgRing\.shift\(\);/.test(SRC), 'the ring keeps the last 40 server messages');
const ans = fnBody("App.on('swarm.dawn'", 1600);
ok(/const busy = ssMemberBusy\(e\.data, \{ quest: [^}]*order: userOrder\.name \|\| '', auto: \(e\.data\.manual \|\| e\.data\.step\) \? '' : ssBusyWhy\(\) \}\);/.test(ans) && ans.indexOf('ssSkipNote') < ans.indexOf('await sleep((e.data.order'), 'members: ssMemberBusy (the leader\'s step is not refused for the circuit), a refusal still tells the leader before walking');
const sts = fnBody('async function ssTeamSignup(why, force, opt) {', 3800);
ok(/App\.emit\('swarm\.dawn', \{ order, manual, step: !!\(opt\.gate \|\| opt\.step\) \}\)/.test(sts) && /opt\.gate \? .*questRun\.active.* : !!ssBusyWhy\(\)/.test(sts), 'ssTeamSignup: a gate / circuit step says step: true; it steps aside only for a quest');
const loop = fnBody('async function raidCircuitLoop(why) {', 9000);
ok(/if \(!inRaid\(\)\) \{ const sd = rcDawnDue\(\); if \(sd\.go\) \{ RC\.dawnAt = now\(\); await rcDawn\(sd\.why\); if \(raidHunt\.stop\) break; \} \}[\s\S]{0,1200}rcPhase\('choosing'/.test(loop) && loop.indexOf('rcDawnDue()') < loop.indexOf("rcPhase('choosing'"), 'the raid circuit has its own Seven Signs step at the top of a round, before choosing the next boss (never while a boss is pulled)');
const due = fnBody('function rcDawnDue() {', 700), rd = fnBody('async function rcDawn(why) {', 1400);
ok(/ssoPick\(\[Me\.Name\]\.concat\(teamNames\(\)\)\.filter\(ssNeeds\), ssEnrolled, false, null\)/.test(due) && /ssAutoDue\(\{ period: cur\.period, need: need\.length, lastAt: RC\.dawnAt \|\| 0, nowMs: now\(\), everyMs: 30 \* 60000, unknownEveryMs: 6 \* 3600000 \}\)/.test(due), 'rcDawnDue: the whole team (ssNeeds: tries / 1st class rules), every 30 min, unknown period every 6 h');
ok(/RC\.ownStep = true;/.test(rd) && /leadGoGiran\('raid circuit: Seven Signs sign-up'\)/.test(rd) && /await ssTeamSignup\('raid circuit', c0\.stale \|\| c0\.period === 'unknown', \{ gate: true, step: true \}\);/.test(rd) && /finally \{ RC\.ownStep = false; \}/.test(rd) && /rcEvent\(/.test(rd), 'rcDawn: the circuit\'s own step: to Giran, the team sign-up (members come), an event line on the Circuit page');
const auto = fnBody('let ssAutoAt = 0;', 1800);
ok(/const due = ssAutoDue\(\{ period: cur\.period, need: need\.length, lastAt: ssAutoAt, nowMs: now\(\), everyMs: 2 \* 3600000, unknownEveryMs: 6 \* 3600000 \}\);/.test(auto) && !/if \(cur\.period !== 'competition'\) return;/.test(auto) && /leadDawn\(\{ auto: true \}\)/.test(auto), 'the 5-min leader run: an unknown period goes to the priest too (was: competition only)');
ok(/if \(!c0\.stale && c0\.period === 'validation'\)/.test(fnBody('async function leadDawn(opt) {', 1600)), 'leadDawn: a known validation period still means no trip');
ok(SRC.split('SSIGNUP-PURE-BEGIN').length === 2 && SRC.split('SSIGNUP-2026-12-03').length > 6, 'marker SSIGNUP-2026-12-03 present');

console.log('3) dashboard: who is not signed up');
const A = require(path.join(ROOT, 'Dashboard', 'sevensigns_api.js'));
const P = [{ leader: 'vRaidA01', members: [
  { name: 'vRaidA01', registered: 'dawn', online: true },
  { name: 'vRaidA02', registered: '', status: '', online: true },
  { name: 'vRaidA03', registered: '', status: 'failed', tries: 3, online: true },
  { name: 'vRaidA04', registered: '', status: '', online: false },
  { name: 'vRaidA05', registered: '', classId: 10, online: true },
  { name: 'vRaidA06', registered: 'dusk', online: true }] }];
const ns = A.notSignedList(P, { period: 'competition' }), by = (n) => ns.find(x => x.name === n) || {};
ok(ns.length === 5 && !ns.some(x => x.name === 'vRaidA01'), `competition: every character not signed with Dawn is listed (${ns.map(x => x.name).join(', ')})`);
ok(/no try yet/.test(by('vRaidA02').why) && /failed \(3\/3\)/.test(by('vRaidA03').why) && /offline/.test(by('vRaidA04').why) && /1st class/.test(by('vRaidA05').why) && /Dusk/.test(by('vRaidA06').why), 'each with its reason (no try yet / failed 3/3 / offline / no 1st class / Dusk)');
ok(by('vRaidA02').leader === 'vRaidA01', 'with its party');
ok(A.notSignedList(P, { period: 'validation' }).length === 0 && A.notSignedList(P, { period: 'unknown' }).length === 5, 'validation: no list (nobody can sign up); unknown period: listed');
const page = fs.readFileSync(path.join(ROOT, 'Dashboard', 'sevensigns.js'), 'utf8');
ok(/\$\{notSignedHtml\(d\.notSigned, period\)\}/.test(page) && /function notSignedHtml\(list, period\)/.test(page) && /Not signed up with Dawn this cycle: \$\{list\.length\}/.test(page) && /h\(m\.why\)/.test(page), 'the 7 Signs page shows the list at the top (escaped)');
const api = fs.readFileSync(path.join(ROOT, 'Dashboard', 'sevensigns_api.js'), 'utf8');
ok(/notSigned: notSignedList\(P, cur\)/.test(api), 'GET /api/sevensigns carries notSigned');

console.log(`\nssignup: ${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
