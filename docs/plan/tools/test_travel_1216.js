// GUARD TEST TRAVEL-2026-12-16 (WORKPLAN P7.1 GKMENU, P7.2 GKONLY, P7.6 QUICKACT, P7.15 RESUMEFIRST2, P7.16 DEVILFLOOR / ZAKENGK2).
// Testers: Grigory 12-15 ("any zone" gatekeeper teleports fail, loops .town oren, order queue slow, followers copy "I'll do it!"), Vykaax 12-12 / 12-15
// (Devil's Isle room 1000 above, Zaken back to Giran from the Harbor), LuckyStrikz 12-15 + Vykaax 12-15 (parties idle after the L2Swarm update).
// Offline: runs the PURE blocks of Scripts_dev/swarm.js in node.   node docs/plan/tools/test_travel_1216.js [--swarm <file>]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const ai = process.argv.indexOf('--swarm');
const SRC = fs.readFileSync(ai > 0 ? path.resolve(process.argv[ai + 1]) : path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const slice = (a, b) => { const i = SRC.indexOf(a); if (i < 0) throw new Error('not found: ' + a); const j = SRC.indexOf(b, i + 1); if (j < 0) throw new Error('not found: ' + b); return SRC.slice(i, j); };
const mk = (code, exp, extra) => { const c = Object.assign({ Math, JSON, Number, String, Object, Array, isFinite, RegExp, Date }, extra || {}); vm.createContext(c); vm.runInContext(code + `\n;globalThis.__M = { ${exp} };`, c); return c.__M; };

console.log('1) GKMENU-PURE: the menu parser (P7.1)');
const G = mk(slice('// GKMENU-PURE-BEGIN', '// GKMENU-PURE-END'), 'parseBypassLinks, gkLinkIsTeleport, gkMissDecide');
const t1 = G.parseBypassLinks('<html><body><a action="bypass -h 00" msg="811;F;1010005">Sea of Spores - 4200 &#57;</a><br><a action="bypass -h 01">Seal of Shilen</a></body></html>');
ok(t1.length === 2 && t1[0].cmd === '00' && /^Sea of Spores/.test(t1[0].text) && t1[1].text === 'Seal of Shilen', 'old <a action="bypass -h 00"> markup still read');
const t2 = G.parseBypassLinks("<a action='bypass -h 05'>Ancient Battleground</a>");
ok(t2.length === 1 && t2[0].cmd === '05' && t2[0].text === 'Ancient Battleground', "single-quoted action='bypass ...'");
const t3 = G.parseBypassLinks('<button value="Seal of Shilen" action="bypass -h 7" width=200 height=20><button value="Sea of Spores" action="bypass -h 8" />');
ok(t3.length === 2 && t3[0].text === 'Seal of Shilen' && t3[1].text === 'Sea of Spores' && t3[1].cmd === '8', '<button value=... action="bypass ..."> (also self-closing): the value is the text');
const t4 = G.parseBypassLinks('<a action="link whatever">x</a><a>no action</a>');
ok(t4.length === 0, 'links without a bypass action are no menu links');
ok(G.parseBypassLinks('').length === 0 && G.parseBypassLinks(null).length === 0, 'empty / null page = no links (the caller says "unreadable menu", never "no link to X")');
ok(/!fr\.ok && fr\.links && !fr\.links\.length/.test(SRC) && /unreadable menu at/.test(SRC), 'gkTeleportInner: a page with no readable link = "unreadable menu" (no "no link" -> no .town loop), page saved');
ok(/return parseBypassLinks\(html, htmlText\)/.test(SRC), 'npcLinks reads through parseBypassLinks');

console.log('2) a missing link never loops .town (P7.1)');
const store = {};
const d1 = G.gkMissDecide(store, 'Oren|sea of spore', 1000), d2 = G.gkMissDecide(store, 'Oren|sea of spore', 61000), d3 = G.gkMissDecide(store, 'Oren|sea of spore', 1000 + 1900000), d4 = G.gkMissDecide(store, 'Giran|seal of shilen', 61000);
ok(d1.allow && !d2.allow && /not looping/.test(d2.why) && d3.allow && d4.allow, 'ONE .town escape per (town, link) per 30 min; another link / town / 30 min later may');
let n = 0; const s2 = {}; for (let i = 0; i < 50; i++) if (G.gkMissDecide(s2, 'Oren|x', 1000 + i * 5000).allow) n++;
ok(n === 1, 'the Grigory loop (a retry every few seconds): 50 tries = 1 .town');
ok(/gkMissDecide\(gkMiss,/.test(SRC) && /if \(!md\.allow\)/.test(SRC), 'wired into the "not on this gatekeeper\'s menu" branch of gkTeleport');
ok(/!\(function \(\) \{ try \{ return !!nearestGatekeeper\(\)/.test(SRC), 'the recorded-menu pre-check never blocks a click while a gatekeeper is in reach');

console.log('3) GKONLY: only gatekeeper teleports are copied (P7.2)');
ok(!G.gkLinkIsTeleport('"I\'ll do it!"') && !G.gkLinkIsTeleport('"ill do it!"') && !G.gkLinkIsTeleport("I'll join the fight!") && !G.gkLinkIsTeleport('Enter the Dimensional Rift') && !G.gkLinkIsTeleport('Chamber of Delusion') && !G.gkLinkIsTeleport('Quest'), 'quest / Rift / fight buttons are not teleports');
ok(G.gkLinkIsTeleport('Sea of Spores - 4200 a') && G.gkLinkIsTeleport('Giran Harbor') && G.gkLinkIsTeleport('Seal of Shilen') && G.gkLinkIsTeleport('Necropolis of Worship') && !G.gkLinkIsTeleport(''), 'real gatekeeper destinations are');
ok(/if \(!gkLinkIsTeleport\(l\.text\)\) \{ try \{ dungeonLog\(`gk follow: NOT copying/.test(SRC), 'leaderTeleported (the leader\'s side) drops them');
ok(/async function followTeleport\(whom, wanted\) \{\s*\n\s*if \(!gkLinkIsTeleport\(wanted && wanted\.text\)\)/.test(SRC), 'followTeleport (the follower\'s side) refuses them too: no gkTeleport, no .town');

console.log('4) QUICKACT: a spot change is taken in seconds (P7.6)');
const M = mk(slice('const HOLD_PULLBACK', '// MANUALSPOT-PURE-END'), 'manualSpotTick, manualSwSync, KICK_REPEAT_MS');
const st = {}; let applied = 'A', kicks = 0, T = 0;
const io = { now: () => T, entry: () => ({ mode: 'manual', kind: 'field', spot: 'X', at: new Date(0).toISOString() }), sig: () => 'B', label: () => 'X', applied: () => applied, ctx: () => ({ me: {}, team: [] }), log: () => { }, kick: () => { kicks++; } };
T = 1000; let r = M.manualSpotTick(st, io);
ok(r === 'kick' && kicks === 1, 'the first tick after the choice kicks');
T = 4000; r = M.manualSpotTick(st, io); ok(r === '' && kicks === 1, '3 s later: not again yet');
T = 17000; r = M.manualSpotTick(st, io); ok(r === 'kick' && kicks === 2, 'still not in effect after 15 s (the running walk did not honour the kick): it kicks AGAIN');
applied = 'B'; T = 40000; r = M.manualSpotTick(st, io); ok(r === '' && kicks === 2, 'in effect (applied = sig): no more kicks');
ok(/s\.travel && 'a route trip'/.test(SRC) && /travel: !!\(typeof NAVATLAS !== 'undefined' && NAVATLAS\.busy/.test(SRC), 'Stop / switch OFF also ends a running route trip (nav atlas), unless your own order owns it');

console.log('5) RESUMEFIRST2: a teammate who is still logging in does not send the party to town (P7.15)');
const R = mk(slice('const RESUME_LOGIN_GRACE_MS', '// SPOTRESUME-PURE-END'), 'spreadWithoutLoggingIn, nearStartTogether, RESUME_LOGIN_GRACE_MS');
const sp = [{ name: 'a', d: 500, dead: false, fresh: true }, { name: 'b', d: 1e9, dead: false, fresh: false }, { name: 'c', d: 20000, dead: false, fresh: true }, { name: 'd', d: 1e9, dead: true, fresh: false }];
ok(R.spreadWithoutLoggingIn(sp, 60000).map(m => m.name).join() === 'a,c,d', 'first 45 min after the script start: the never-seen teammate b is skipped; a far one (c) and a dead one (d) still count');
ok(R.spreadWithoutLoggingIn(sp, 3000000).length === 4, 'after the grace nothing is skipped');
const now = 1e6;
ok(R.nearStartTogether([{ seen: now - 1000, d: 100 }, null, { seen: now - 5000, d: 3000 }], now, 60000) === true, 'together: one member not logged in yet is no reason for a Giran regroup (during the grace)');
ok(R.nearStartTogether([{ seen: now - 1000, d: 100 }, null], now, 3000000) === false, 'after the grace a missing member breaks "together" as before');
ok(R.nearStartTogether([{ seen: now - 1000, d: 20000 }], now, 60000) === false && R.nearStartTogether([{ seen: now - 90000, d: 10 }], now, 60000) === false && R.nearStartTogether([{ seen: now - 1000, d: 10, dead: true }], now, 60000) === false, 'far / stale / dead teammates still break it');
ok(/spread: spreadWithoutLoggingIn\(teamSpread\(\), now\(\) - scriptStartAt\)/.test(SRC) && /nearStartTogether\(teamNames\(\)\.map/.test(SRC), 'huntOnHere and nearStartOk use them');

console.log('6) DEVILFLOOR: a room on another floor is never "arrived" (P7.16)');
const W = mk(slice('function wpArrived(p, spot) {', '// WPEDGE-PURE-END'), 'wpArrived', { inPolygon: () => false, nearPolygon: () => false });
const upper = { center: { x: 50000, y: 210000, z: -2700 }, radius: 800, floor: { zMin: -2900, zMax: -2500 } };
ok(W.wpArrived({ x: 50100, y: 210100, z: -3700 }, upper) === false, 'standing 1000 below the upper-cave room (same x/y): not arrived');
ok(W.wpArrived({ x: 50100, y: 210100, z: -2700 }, upper) === true && W.wpArrived({ x: 50100, y: 210100 }, upper) === true, 'on its floor (or no height given, as before): arrived');
ok(W.wpArrived({ x: 50100, y: 210100, z: -3700 }, { center: upper.center, radius: 800 }) === true, 'a spot without a floor band is judged flat as before');

console.log('7) ZAKENGK2: at Giran Harbor the route goes on at the teleporter, never back to Giran (P7.16)');
const SI = mk(slice('function navAtlasStartIdx(steps, me) {', '// walk points [x,y,z,...]'), 'navAtlasStartIdx', { num: (v) => { const x = Number(v); return isFinite(x) ? x : 0; } });
const steps = [{ do: 'town', town: 'Giran', cmd: '.giran', at: [83473, 148554, -3400] }, { do: 'gk', from: 'Giran', link: 'Giran Harbor', landing: [47938, 186864, -3480] },
  { do: 'enter', how: 'npctp', npc: { id: 32712, name: 'Somulitan', x: 48158, y: 186843, z: -3480 }, landing: [52241, 218775, -3224] },
  { do: 'walk', points: [52241, 218775, -3224, 52104, 219176, -3224] }, { do: 'enter', how: 'instance' }, { do: 'arrive' }];
const at = (x, y, z) => ({ x, y, z, town: 'Giran', townKey: (f) => f, hasSkill: () => false });
ok(SI.navAtlasStartIdx(steps, at(47938, 186864, -3480)) === 2, 'at the Harbor landing (the Harbor counts as Giran): step 3 = Somulitan (was step 2 = Clarissa in Giran = back to Giran)');
ok(SI.navAtlasStartIdx(steps, at(52241, 218775, -3224)) === 3, 'after the teleport: the walk');
ok(SI.navAtlasStartIdx(steps, at(83400, 147950, -3400)) === 1, 'in Giran itself: the Clarissa step as before');
ok(/the Harbor teleporter did not work/.test(SRC) && /staying at the Harbor, NOT going back to Giran/.test(SRC), 'navAtlasTrip: a failed Harbor teleport is reported, the old route (which starts at Clarissa) is not run from there');

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
