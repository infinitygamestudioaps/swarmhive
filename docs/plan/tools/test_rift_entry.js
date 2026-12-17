// RIFTENTRY 2026-12-16 (live test 19:35-19:38Z, Tank1's party, `!mission rift capture`, 0 fragments). Replays that run:
//  - the outer Gatekeeper Ziggurat ("Enter the Dimensional Rift") answered with the refusal page -> the trip ENDS there (page saved)
//  - the old code then went on to the inner Dimensional Gate Keeper behind the wall, walked through the whole dungeon entry (8 characters inside the
//    Necropolis of Worship), every member ran its own fragment quest + its own waiting-room trip
//  - now: Ziggurat near = only the Ziggurat; no walk to a far inner keeper; the leader goes first, only left-behind members click; no fragment quest while a rift order runs
//  node docs/plan/tools/test_rift_entry.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i = S.indexOf('// RIFT-PURE-BEGIN'), j = S.indexOf('// RIFT-PURE-END');
t('RIFT-PURE block', i > 0 && j > i);
const P = new Function(S.slice(i, j) + '\nreturn { riftLinkPick, riftRefusal, riftWaitingKinds, riftWaitingNpcOrder, riftLeftBehind, riftConfirmPick, riftContractPrice };')();
const LC = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'rift_links.json'), 'utf8').replace(/^﻿/, ''));
const L = (...x) => x.map(text => ({ text }));

// --- the live pages (Logs/rift_page_waiting_after_Tank1.html, rift_page_waiting_Tank1.html) ---
const REFUSAL = '<html><body>Your sense of justice and fair play are commendable, but the dimension gap is no place for the unprepared! Because the place has time and space twisted, I cannot let you in without the dimension fragment .</body></html>';
const KEEPERPAGE = '<html><body>Dimension Keeper: I exist to guard this world. Will you join our fight against this ghastly threat? "I\'ll join the fight!" "What is a dimension gap?" Quest</body></html>';
t('the live refusal page is recognised', P.riftRefusal(REFUSAL) === true);
t('the inner keeper page is not a refusal', P.riftRefusal(KEEPERPAGE) === false && P.riftRefusal('') === false);
t('rift_links.json: the Ziggurat page (Teleport | Enter the Dimensional Rift | Quest) gives exactly "Enter the Dimensional Rift"', (P.riftLinkPick(L('Teleport', 'Enter the Dimensional Rift', 'Quest'), 'waiting', '', LC, false) || {}).text === 'Enter the Dimensional Rift');
t('rift_links.json: marked seen live 2026-12-16', /2026-12-16/.test(String((LC._seen || {}).waiting)));
t('rift_links.json: jump / exit still empty (owner: capture live, never guess)', (LC.jump || []).length === 0 && (LC.exit || []).length === 0 && LC._wordMatch === false);
t('the inner keeper page alone (the log case "Where can I find a dimension fragment?") picks nothing', P.riftLinkPick(L('Where can I find a dimension fragment?'), 'waiting', '', LC, false) === null);

// --- which NPC: Ziggurat first, and ONLY the Ziggurat when one stands near ---
const near = ['Gatekeeper Ziggurat', 'Dimensional Gate Keeper', 'Gatekeeper Ziggurat'];   // the entry hall + the inner landing as in the log
t('Ziggurat near (inner keeper too): only the Ziggurat is tried', JSON.stringify(P.riftWaitingKinds(P.riftWaitingNpcOrder(near))) === '["z"]');
t('only the inner keeper near: it is the fallback', JSON.stringify(P.riftWaitingKinds(P.riftWaitingNpcOrder(['Dimensional Gate Keeper']))) === '["g"]');
t('nothing near: nothing tried', P.riftWaitingKinds(P.riftWaitingNpcOrder(['Rift Post Private'])).length === 0);

// --- one leader-led trip: only the members left behind click ---
const team = [{ name: 'Bishop1', inWaiting: true }, { name: 'Necro1', inWaiting: false }, { name: 'Doombringer1', inWaiting: true }];
t('left behind = only the members outside the waiting room', JSON.stringify(P.riftLeftBehind(team)) === '["Necro1"]');
t('everyone taken along = nobody clicks', P.riftLeftBehind(team.map(m => Object.assign({}, m, { inWaiting: true }))).length === 0);

// --- the code ---
const rt = S.slice(S.indexOf('async function riftToWaiting()'), S.indexOf("App.on('swarm.riftwait'"));
t('riftToWaiting: kinds from riftWaitingKinds, a refusal ends the trip (no second try)', /riftWaitingKinds\(order\)/.test(rt) && /r\.ok \|\| r\.refused/.test(rt) && /if \(r\.refused\)[^\n]*break;/.test(rt));
const rc = S.slice(S.indexOf('async function riftClick('), S.indexOf('/** member side (and the leader)'));
t('riftClick: the refusal page returns refused (nothing walked on)', /riftRefusal\(lastNpcHtml\)/.test(rc) && /refused: true/.test(rc));
t('riftClick: the inner Gate Keeper behind the wall is never walked to (> 400)', /kind === 'waiting' && \/Dimensional Gate Keeper\/i\.test\(String\(npc\.Name\)\) && Distance\(npc\) > 400\) return \{ ok: false/.test(rc));
const rr = S.slice(S.indexOf('async function riftRun('), S.indexOf('/** the travel half of enterDungeon'));
const iLead = rr.indexOf('await riftToWaiting()'), iEmit = rr.indexOf("App.emit('swarm.riftwait'");
t('riftRun: the leader goes first (riftToWaiting before the riftwait event)', iLead > 0 && iEmit > iLead);
t('riftRun: the event goes only to the members left behind (only: left)', /riftLeftBehind\(/.test(rr) && /only: left/.test(rr));
t('riftRun: capture with the refusal ends clean, page saved, no dungeon walk', /capture: \$\{RIFTS\.refused\}/.test(rr) && !/enterDungeon|dungeonToZiggurat\(d\)\s*;\s*await enter/.test(rt));
t('swarm.riftwait: members outside the "only" list do nothing, members already inside do nothing', /e\.data\.only\.includes\(Me\.Name\)/.test(S) && /if \(riftHere\(\)\) return;\s*\n\s*const ok = await riftToWaiting/.test(S));
t('no fragment quest while a rift order runs (fragAccept + fragTeamAccept), capture included', /RIFTS\.run = true/.test(rr) && /if \(RIFTS\.run\) return 'had'/.test(S) && /!d\.name \|\| RIFTS\.run\) return/.test(S) && /RIFTS\.run = false/.test(S));
// --- RIFTENTRY step 2 (live 2026-12-16 20:36, Tank1's party, 8 x lvl 78, 33 fragments): the contract page is NO refusal; "I'll do it!" is clicked ---
const CONTRACT = '<html><body>You have a dimension fragment, don\'t you? Well, that\'s not the only thing you\'re going to need! The space warp is completely unpredictable! If you expect to defeat the devils, you\'ll have to release your preconceptions of what time and space are!<br>I\'ll try to make this as simple as I can... Will you fight as hard as you can against those damn invading devils that are slipping through the dimension gap? If you are truly resolved to this battle, I\'ll let you enter immediately! But remember! If you break the Contract without my prior consent, I can keep you from ever leaving the dimension gap! If you intend to quit, you\'d better speak up now! Got it?<br>Now, tell me! Will you help?<br>20-29: <font color="LEVEL">2000 aden</font><br>30-39: <font color="LEVEL">4500 aden</font><br>40-49: <font color="LEVEL">8000 aden</font><br>50-59: <font color="LEVEL">12500 aden</font><br>60-69: <font color="LEVEL">18000 aden</font><br>70+: <font color="LEVEL">24500 aden</font><br><a action="bypass -h 00">"I\'ll do it!"</a></body></html>';
const fx = path.join(ROOT, 'Logs', 'rift_page_waiting_after_Tank1.html');
const CONTRACT2 = fs.existsSync(fx) ? fs.readFileSync(fx, 'utf8') : CONTRACT;   // the real saved file when present
for (const [nm, h] of [['embedded real page', CONTRACT], ['saved log file', CONTRACT2]]) {
  t(`contract page (${nm}) is NOT a refusal`, P.riftRefusal(h) === false);
  t(`contract page (${nm}): price for level 78 = 24500, 25 = 2000, 45 = 8000`, P.riftContractPrice(h, 78) === 24500 && P.riftContractPrice(h, 25) === 2000 && P.riftContractPrice(h, 45) === 8000);
}
t('contract page: the one link "I\'ll do it!" is picked (quotes + HTML-encoded apostrophe)', (P.riftConfirmPick(L('"I\'ll do it!"'), LC) || {}).text === '"I\'ll do it!"' && !!P.riftConfirmPick(L('"I&#39;ll do it!"'), LC));
t('two links, or an unrelated link, pick nothing', P.riftConfirmPick(L('"I\'ll do it!"', 'Quest'), LC) === null && P.riftConfirmPick(L('Quest'), LC) === null && P.riftContractPrice('no prices here', 78) === null);
t('rift_links.json: waitingConfirm "I\'ll do it!" marked LIVE-CONFIRMED 2026-12-16', (LC.waitingConfirm || []).includes("I'll do it!") && /2026-12-16/.test(String((LC._seen || {}).waitingConfirm)));
const rcs = S.slice(S.indexOf('async function riftClick('), S.indexOf('/** member side (and the leader)'));
t('riftClick: the contract page is clicked as a sub-step, price logged, adena checked, no 2nd click of the action', /riftConfirmPick\(/.test(rcs) && /riftContractPrice\(/.test(rcs) && /itemCount\(57\)/.test(rcs) && /have < price/.test(rcs) && /\{ reclick: false \}/.test(rcs));
t('riftClick: success only on a real teleport (state.portAt moved + in the waiting room)', /riftHere\(\) && \(Number\(state\.portAt\) \|\| 0\) > portBefore/.test(rcs));
t('riftClick: a slow Ziggurat answer waits for the page (25 s + late-page wait) instead of failing', /kind === 'waiting' \? 25000/.test(rcs) && /answered late/.test(rcs));

// --- RIFTSILENT (live 2026-12-16 22:03-22:05Z, Tank1's party): after "room 3 boss=false -> fight" rift.log stayed silent for 106 s (the whole fight + the quiet hold) ---
const P2 = new Function(S.slice(i, j) + '\nreturn { riftBeatDue, riftBeatText, riftTeleportText, riftCaptureOk };')();
t('RIFTSILENT: a heartbeat is due after 30 s, never earlier, and never later than 60 s', P2.riftBeatDue(0, 30000, 30000) === true && P2.riftBeatDue(1000, 20000, 30000) === false && P2.riftBeatDue(1000, 61000, 30000) === true && P2.riftBeatDue(5, 40000) === true);
t('RIFTSILENT: the heartbeat line names room, seconds, monsters, team alive, place', /room 3 106 s \| monsters near 0 \| team alive 8\/8 \| inside the rift \| at 1,2,3/.test(P2.riftBeatText({ phase: 'fight', room: 3, roomSecs: 106, mobs: 0, alive: 8, total: 8, inWaiting: false, x: 1, y: 2, z: 3 })));
t('RIFTSILENT: a teleport into the waiting room is called the end / send-back, inside the rift a room change', /waiting room \(the rift ended/.test(P2.riftTeleportText(1, 2, 3, true)) && /room change/.test(P2.riftTeleportText(1, 2, 3, false)));
const rr2 = S.slice(S.indexOf('async function riftRun('), S.indexOf('/** the travel half of enterDungeon'));
t('RIFTSILENT: riftRun starts a self-clearing heartbeat timer (30 s) while RIFTS.run', /RIFTS\.beatTimer = setInterval/.test(rr2) && /if \(!RIFTS\.run\) \{ clearInterval\(RIFTS\.beatTimer\)/.test(rr2) && /riftBeatDue\(RIFTS\.beatAt, now\(\), 30000\)/.test(rr2));
t('RIFTSILENT: every server teleport during a run is logged (OnTeleportToLocation)', /RIFTS\.run\) \{ const Rw = riftData\(\); riftLog\(riftTeleportText\(/.test(S));
t('RIFTSILENT: the quiet hold logs "room clear" once', /riftLog\('room clear: no monster left/.test(S));
t('RIFTSILENT: in-room NPC page only when the room is clear and everyone >= 70 % HP (never at room start, never with monsters hitting)', P2.riftCaptureOk({ clear: true, hps: [100, 70, 95] }) === true && P2.riftCaptureOk({ clear: false, hps: [100] }) === false && P2.riftCaptureOk({ clear: true, hps: [100, 69] }) === false && P2.riftCaptureOk({ clear: true, hps: [100, -1] }) === false && P2.riftCaptureOk({ clear: true, done: true, hps: [100] }) === false && P2.riftCaptureOk({ clear: true, hps: [] }) === false);
t('RIFTSILENT: the capture lives in the quiet hold (riftCaptureOk) and not in the room-start code of riftRun', /riftCaptureOk\(\{ clear: !!inst\.rq/.test(S) && !/riftSavePage\('inroom'/.test(rr2));
t('RIFTSILENT: the end of the rift (time-up send-back to the waiting room) is logged', /riftLog\(`rift ended:/.test(rr2));
t('RIFTSILENT: jump / exit link texts still empty (not seen live yet, nothing guessed)', (LC.jump || []).length === 0 && (LC.exit || []).length === 0);
// --- RIFTDONE (live run 2 2026-12-16): after Anakazel nobody is sent out; the run ends itself with the leader's town return ---
const P3 = new Function(S.slice(i, j) + '\nreturn { riftBossDone };')();
t('RIFTDONE: boss room + all alive + 30 s without a monster = done (quiet)', P3.riftBossDone({ boss: true, allAlive: true, quietMs: 30000, waitedMs: 30000 }) === 'quiet' && P3.riftBossDone({ boss: true, allAlive: true, quietMs: 29000, waitedMs: 29000 }) === '');
t('RIFTDONE: waited more than 3 min in the cleared room = done (waited), not at exactly 3 min', P3.riftBossDone({ boss: true, allAlive: true, quietMs: 1000, waitedMs: 180001 }) === 'waited' && P3.riftBossDone({ boss: true, allAlive: true, quietMs: 1000, waitedMs: 180000 }) === '');
t('RIFTDONE: never in an ordinary room, never with a dead / unknown member (the team waits for the resurrection)', P3.riftBossDone({ boss: false, allAlive: true, quietMs: 99999, waitedMs: 999999 }) === '' && P3.riftBossDone({ boss: true, allAlive: false, quietMs: 99999, waitedMs: 999999 }) === '' && P3.riftBossDone({}) === '');
t('RIFTDONE: the hold returns bossdone only in stay mode with a bossDone callback; the action passes it for boss rooms only', /if \(o\.stay && o\.bossDone\) \{ const bd = o\.bossDone\(inst\.rq \? now\(\) - inst\.rq : 0\); if \(bd\) return 'bossdone'; \}/.test(S) && /data\.bossRoom === true \? \(quietMs\)/.test(S) && /bossRoom: boss \}/.test(rr2));
t('RIFTDONE: riftRun logs "rift: done - boss room cleared, back to town", uses the leader\'s townCommand to Giran and ends the run (previous activity returns via the mission code)', /rift: done - boss room cleared, back to town/.test(rr2) && /townCommand\('rift: done - boss room cleared', 'Giran'\)/.test(rr2) && /if \(riftDone\) break;/.test(rr2) && /RIFTORDER: back to the previous activity afterwards/.test(S));
t('RIFTDONE: rift_links.json _seen says jump = server timer, exit = town return; link lists still empty', /SERVER TIMER/.test(String((LC._seen || {}).jumpExitLive2)) && /town return/.test(String((LC._seen || {}).jumpExitLive2)) && (LC.jump || []).length === 0 && (LC.exit || []).length === 0);
console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
