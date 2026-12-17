// LVLGAP + WIPESTOP guard (safety.md S1, owner 2026-12-16: "Ask first" + "Wipe stops + spot banned").
// Replay: Grigory's party III (lvl 36-39) chosen on the dashboard into Necropolis of Worship worship-1-straight-f (42-45):
// 8 full wipes / 74 deaths; manualLevelGate (team MAX + 6) said nothing, the death stop needed 3 LEADER deaths and Resolve sent them back.
//   node docs/plan/tools/test_wipestop.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
function fnSrc(name) {
  const i = SRC.indexOf('function ' + name + '('); if (i < 0) return '';
  let d = 0, j = SRC.indexOf('{', i);
  for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; }
  return SRC.slice(i, j + 1);
}
const ctx = {}; vm.createContext(ctx);
vm.runInContext(['chosenGapGate', 'manualLevelGate', 'wipeNow', 'spotBanUntil', 'spotBanAdd'].map(fnSrc).join('\n') +
  '\nthis.G = chosenGapGate; this.M = manualLevelGate; this.W = wipeNow; this.BU = spotBanUntil; this.BA = spotBanAdd;', ctx);

// 1. LVLGAP
const old = ctx.M(42, 45, 0, 39, 6, false, false);
t('replay: the old gate (team max 39 + 6) let 42-45 through without a word', old.ok && !old.above);
const g = ctx.G(42, 45, 36, false, 3);
t('replay: party lowest 36, room 42-45 = needs your Yes', !g.ok && g.needOk && /party lvl 36/.test(g.why) && /42-45/.test(g.why));
t('with the owner\'s Yes (override) it goes', ctx.G(42, 45, 36, true, 3).ok === true);
t('exactly lowest + 3 = no question (39 for a 36 party)', ctx.G(39, 42, 36, false, 3).ok === true);
t('lowest + 4 = question', ctx.G(40, 42, 36, false, 3).needOk === true);
t('unknown monster level / party level = no question', ctx.G(0, 0, 36, false, 3).ok && ctx.G(42, 45, 0, false, 3).ok);
t('host: manualSpot asks chosenGapGate with teamMinLevel and the override, gap 3',
  /chosenGapGate\(num\(s\.levelMin\), num\(s\.levelMax\), tmin, !!e\.override, 3\)/.test(SRC) && /tmin = num\(teamMinLevel\(\)\)/.test(SRC));
t('host: a needed Yes = status needs-ok + the automatic spot (return null), also with spotLevelCheck off',
  /if \(gg\.needOk\) \{\s*manualSw\.nullWhy = \{ kind: 'needs-ok'/.test(SRC));

// 2. WIPESTOP
const T = 1e12;
t('3 members dead within 60 s = wipe stop', ctx.W({ a: T - 50000, b: T - 20000, c: T }, T, 6) === true);
t('2 dead = no stop (the leader-death count still runs)', ctx.W({ a: T - 5000, b: T }, T, 6) === false);
t('3 dead but spread over 2 min = no wipe stop', ctx.W({ a: T - 120000, b: T - 70000, c: T }, T, 6) === false);
t('a duo with both dead = wipe', ctx.W({ a: T - 3000, b: T }, T, 2) === true);
const B = ctx.BA({ old: T - 1 }, 'sig1', T);
t('ban: 24 h for the chosen spot, expired bans dropped', B.sig1 === T + 24 * 3600000 && !('old' in B));
t('ban: active until the 24 h are over', ctx.BU(B, 'sig1', T + 3600000) === B.sig1 && ctx.BU(B, 'sig1', T + 25 * 3600000) === 0 && ctx.BU(B, 'other', T) === 0);
t('host: a death stop bans the chosen spot (spotBanAdd in deathStopStart)', /function deathStopStart[\s\S]{0,600}spotBanWrite\(spotBanAdd\(spotBanRead\(\), sig, now\(\)\)\)/.test(SRC));
t('host: manualSpot skips a banned chosen spot -> the automatic spot (kind blocked)', /spotBanUntil\(spotBanRead\(\), sg, now\(\)\)[\s\S]{0,200}kind: 'blocked'/.test(SRC));
t('host: the leader\'s wipe watch calls deathStopStart for a chosen spot and skips a Hive-picked one 24 h',
  /wipeNow\(WIPEW\.first, t, names\.length\)/.test(SRC) && /if \(sp\.manual\) deathStopStart\(sp,/.test(SRC) && /autoLvl\.bad\[k\] = until;/.test(SRC));
t('host: the old 3-leader-deaths rule still starts the stop', /if \(spotDeathsTooMany\(D\[k\], now\(\)\)\) deathStopStart\(sp, D\[k\], solo, '3 deaths within an hour'\)/.test(SRC));

// 3. Dashboard: banner shows the cause + Unban, the API unbans
const api = require(path.join(ROOT, 'Dashboard', 'deathstop_api.js'));
const os = require('os'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wipestop-'));
const now = Date.now(), hold = { at: now - 60000, until: now + 3600000, sig: 'S1', name: 'Necropolis of Worship', cause: '4 of us died within 60 s' };
fs.writeFileSync(path.join(tmp, 'deathstop_Imp.json'), JSON.stringify({ leader: 'Imp', hold, deaths: [now - 60000], ended: null }));
fs.writeFileSync(path.join(tmp, 'spot_ban_Imp.json'), JSON.stringify({ S1: now + 24 * 3600000 }));
let rows = api.rows(tmp, now);
t('API: the row carries the cause and the ban', rows.length === 1 && rows[0].cause === hold.cause && rows[0].banUntil > now && rows[0].waiting);
api.resolve(tmp, 'Imp', now);
rows = api.rows(tmp, now);
t('API: after Resolve the row stays while the spot is banned (Unban), not waiting', rows.length === 1 && rows[0].resolved && !rows[0].waiting);
const u = api.unban(tmp, 'Imp', now);
t('API: Unban removes the ban and the row goes', u.ok && !('S1' in JSON.parse(fs.readFileSync(path.join(tmp, 'spot_ban_Imp.json'), 'utf8'))) && u.rows.length === 0);
t('API: Unban without a ban = 404', api.unban(tmp, 'Imp', now).code === 404);
fs.rmSync(tmp, { recursive: true, force: true });
const UI = fs.readFileSync(path.join(ROOT, 'Dashboard', 'deathstop.js'), 'utf8');
t('page: Unban button asks first (uiConfirm, G1/G4) and names the party', /data-dsunban/.test(UI) && /uiConfirm\(\{ title: `Unban/.test(UI) && /For \$\{party\}'s party/.test(UI) && !/\balert\(|\bconfirm\(/.test(UI.replace(/uiConfirm\(/g, '')));
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
