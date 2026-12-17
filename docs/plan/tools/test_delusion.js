// DELUSION 2026-12-16 (hunting.md DELUSION; owner "build ALL" 2026-12-16; LuckyStrikz DM 12-12 20:32 "daily Great Seal (Square) + Tower of Seal"):
//  - Scripts/data/delusion.json holds ONLY datapack facts (level 80, hall, Pathfinder towns, Guardians 32662 / 32663, bosses 25694 / 25695, link texts)
//  - which chamber is due (pure): per-chamber switch default OFF, level 80+, party of 2+, once a day (done / 2 tries), 'open' while the texts are unconfirmed
//  - the click-through stays OPEN: nothing is clicked while live.confirmed is false; the read-only probe only opens "Ask about" pages
//  - wiring: daily switches (Logs/daily_enabled.json kinds), the mission, the probe order, the command catalog, the party settings
//  node docs/plan/tools/test_delusion.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const rd = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/^﻿/, ''));
const D = rd('Scripts/data/delusion.json');
const a = S.indexOf('// DELUSION-PURE-BEGIN'), b = S.indexOf('// DELUSION-PURE-END');
t('DELUSION-PURE block', a > 0 && b > a);
const blk = S.slice(a, b);
t('the pure block has no host calls', !/\b(Me|Send|File|App|Inventory|snapMobs|snapNpcs|now|UseItem)\b\s*[.(]/.test(blk.replace(/\/\/.*$/gm, '')));
const P = new Function(blk + '\nreturn { delusionDue, delusionInfoLink, delusionInHall, delusionVerdict };')();

// --- the data = the datapack ---
const dp = (f) => fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'dp', 'instances', f), 'utf8');
// PKGSKIP-2026-12-17: the L2J datapack (Scripts/data/dp/instances, ai_teleports) is not in the public package -> only those checks are skipped there
const HAVE_DP = fs.existsSync(path.join(ROOT, 'Scripts', 'data', 'dp', 'instances', 'ChamberOfDelusionSquare.java'));
if (!HAVE_DP) console.log('  skipped: datapack checks (the L2J datapack is not in the public package)');
if (HAVE_DP) {
const sq = dp('ChamberOfDelusionSquare.java'), tw = dp('ChamberOfDelusionTower.java'), ch = dp('Chamber.java');
t('level 80 = Chamber.java checkConditions (getLevel() < 80)', D.minLevel === 80 && /getLevel\(\) < 80/.test(ch));
t('Square: guardian 32662, boss 25694, instance 131', D.chambers.square.guardian.id === 32662 && /ENTRANCE_GATEKEEPER = 32662/.test(sq) && D.chambers.square.boss.id === 25694 && /AENKINEL = 25694/.test(sq) && D.chambers.square.instanceId === 131 && /INSTANCEID = 131/.test(sq));
t('Tower: guardian 32663, boss 25695, instance 132', D.chambers.tower.guardian.id === 32663 && /ENTRANCE_GATEKEEPER = 32663/.test(tw) && D.chambers.tower.boss.id === 25695 && /AENKINEL = 25695/.test(tw) && D.chambers.tower.instanceId === 132 && /INSTANCEID = 132/.test(tw));
t('only the two big chambers have a daily lock (131 / 132 = isBigChamber)', /INSTANCEID == 131\) \|\| \(INSTANCEID == 132/.test(ch) && D.chambers.square.dailyLock && D.chambers.tower.dailyLock && !D.chambers.east && !D.chambers.north);
t('hall = DelusionTeleport HALL_LOCATIONS', /-114597, -152501, -6750/.test(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'dp', 'ai_teleports', 'DelusionTeleport__DelusionTeleport.java'), 'utf8')) && D.hall.x === -114597 && D.hall.y === -152501);
}
const sp = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'spawns_h5.json'), 'utf8').replace(/^﻿/, ''));
t('the 6 Pathfinder Worker towns + the 2 Guardians sit where spawns_h5.json says', D.pathfinders.length === 6 && D.pathfinders.every(p => sp.some(x => x.id === 32484 && x.x === p.x && x.y === p.y && x.z === p.z)) && [D.chambers.square.guardian, D.chambers.tower.guardian].every(g => sp.some(x => x.id === g.id && x.x === g.x && x.y === g.y)));
const dlg = (id) => rd('Scripts/data/npc_dialogs/' + id + '.json');
const texts = (id) => Object.values(dlg(id).pages).flatMap(p => (p.links || []).map(l => l.text));
t('link texts = the datapack dialogs (Pathfinder, both Guardians)', texts(32484).includes(D.links.pathfinderSteps[0][0]) && texts(32484).includes(D.links.pathfinderSteps[1][0]) && texts(32662).includes(D.chambers.square.enter[0]) && texts(32663).includes(D.chambers.tower.enter[0]) && texts(32663).includes(D.links.wake[0]));
t('NOT confirmed live: live.confirmed is false (owner sets it after the probe)', D.live && D.live.confirmed === false);

// --- which chamber is due ---
const lv = [80, 81, 85], on = { square: true, tower: true };
const due = (o) => P.delusionDue(Object.assign({ cfg: D, on, levels: lv, done: {}, tries: {} }, o));
t('both switches OFF (the default) = nothing, never due', due({ on: {} }).pick === null && due({ on: { square: false, tower: false } }).status === 'none');
t('a lowest level of 79 = nothing (says why)', due({ levels: [79, 85] }).pick === null && /80/.test(due({ levels: [79, 85] }).why));
t('a party of 1 = nothing', due({ levels: [90] }).pick === null);
t('Square first, then Tower once Square is done today', due().pick.key === 'square' && due({ done: { 'delusion-square': 'x' } }).pick.key === 'tower');
t('only the switched-on chamber', due({ on: { tower: true } }).pick.key === 'tower' && due({ on: { square: true } }).pick.key === 'square');
t('both done = nothing for today', due({ done: { 'delusion-square': 'x', 'delusion-tower': 'y' } }).pick === null);
t('2 tries without success = no third (no stop-and-go loop)', due({ tries: { 'delusion-square': 2 }, on: { square: true } }).pick === null);
t('unconfirmed link texts = status "open": due, but nothing is run', due().status === 'open' && /not confirmed/.test(due().why));
const conf = JSON.parse(JSON.stringify(D)); conf.live.confirmed = true;
t('confirmed link texts = status "ok"', P.delusionDue({ cfg: conf, on, levels: lv, done: {}, tries: {} }).status === 'ok');

// --- the read-only probe ---
t('the probe opens only "Ask about ..." pages', P.delusionInfoLink('Ask about the Chamber of Delusion.') && P.delusionInfoLink('Ask about missions in the Chamber of Delusion.'));
t('the probe never clicks Challenge / Enter / Wake up / the tea multisell', !P.delusionInfoLink('Challenge the Chamber of Delusion.') && !P.delusionInfoLink('Enter the Great Seal.') && !P.delusionInfoLink('Enter the Tower Seal.') && !P.delusionInfoLink('Wake up from the Chamber of Delusion.') && !P.delusionInfoLink('Use Guiding Tea Leaves.'));
t('hall box', P.delusionInHall(-114600, -152500, -6750, D.hall) && !P.delusionInHall(-121440, -153388, -6688, D.hall) && !P.delusionInHall(-114600, -152500, -3000, D.hall));
t('verdict: boss dead / may not re-enter = done; wiped / not started = failed', P.delusionVerdict('cleared: the boss is dead after 5 rooms') === 'done' && P.delusionVerdict('C1 may not re-enter yet (#2100)') === 'done' && P.delusionVerdict('wiped in room 3') === 'failed' && P.delusionVerdict('not started: the lowest level is 79') === 'failed');

// --- wiring ---
t('the mission refuses while the texts are unconfirmed (nothing clicked)', /if \(due\.status === 'open'\) return `not started: \$\{due\.why\}`;/.test(S));
t('the daily tick only reports "due" while unconfirmed (no run) and is OFF unless a switch is on', /if \(d\.status === 'open'\) \{/.test(S) && /const on = \{ square: dailyEnabled\('delusionSquare'\), tower: dailyEnabled\('delusionTower'\) \};\s*\n\s*if \(!on\.square && !on\.tower\) return;/.test(S));
t('the daily follows the same guards as the Kamaloka daily (run switch, orders, raid, circuit, timed hunt)', /runAuto\('daily Delusion'\)/.test(S) && /htHolds\('daily Delusion'\)/.test(S) && /rcAuto\('delusion'\)/.test(S) && /leadPaused\(\) \|\| inRaid\(\)/.test(S));
t('leaderMission has the delusion kind', /\} else if \(kind === 'delusion'\) \{[\s\S]{0,700}delusionRun\(runId,/.test(S));
t('only the leader enters; every member clicks the Pathfinder itself (it teleports only the clicker)', /App\.emit\('swarm\.delhall'/.test(S) && /App\.on\('swarm\.delhall'/.test(S));
t('the probe order exists, only for the named character', /case '!delusionprobe'/.test(S) && /toLowerCase\(\) === String\(Me\.Name\)\.toLowerCase\(\)\) delusionProbe/.test(S));
const CM = fs.readFileSync(path.join(ROOT, 'Dashboard', 'commands.js'), 'utf8'), SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8'), PG = fs.readFileSync(path.join(ROOT, 'Dashboard', 'partysettings.js'), 'utf8');
t('command catalog: !mission delusion + the read-only probe', /tpl: '!mission delusion \{which\}'/.test(CM) && /tpl: '!delusionprobe \{name\}'[^\n]*safety: 'safe'/.test(CM));
t('server: the two daily kinds can be stored', /DAILY_KINDS = \['kamaloka', 'pailaka', 'rift', 'delusionSquare', 'delusionTower'\]/.test(SV));
t('party settings (Daily): both switches, default OFF, saved per changed kind', PG.includes("sw('daily.delusionSquare'") && PG.includes("sw('daily.delusionTower'") && /delusionSquare: !!obj\(obj\(D\.daily\.enabled\)\[L\]\)\.delusionSquare/.test(PG) && /for \(const kind of \['kamaloka', 'delusionSquare', 'delusionTower'\]\)/.test(PG));
console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
