// test_deathlog.js - requirement safety.md S1 DEATHCOST (owner 2026-12-07: "killing 1 toon takes away 14 days of grinding"; every death is a
// defect, so every death writes ONE cause line to Logs/deaths.log and the dashboard shows it).
//   A  swarm.js DEATHLOG-PURE: system-message parsing (damage taken / heals received), 15 s sums, the cause line
//   B  Dashboard/overview_api.js deathLogParse reads that same line back (round trip)
//   C  the wiring: OnDie writes the line for ME, OnSystemMessage feeds the ring, the overview reads deaths.log and shows the cause
//   node docs/plan/tools/test_deathlog.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
const api = fs.readFileSync(path.join(ROOT, 'Dashboard', 'overview_api.js'), 'utf8');
const ui = fs.readFileSync(path.join(ROOT, 'Dashboard', 'overview.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, x) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (x !== undefined ? ' -- got ' + JSON.stringify(x) : '')); } };
const blk = (b, e) => { const i = src.indexOf(b), j = src.indexOf(e, i + 1); if (i < 0 || j < i) { console.error(b + ' block not found'); process.exit(1); } return src.slice(i, j); };
const P = new Function(blk('// DEATHLOG-PURE-BEGIN', '// DEATHLOG-PURE-END') + '\nreturn { deathRingNew, deathRingPrune, deathParseSys, deathSum, deathLine, DEATHWIN };')();

// A1 parsing
let e = P.deathParseSys(2262, '#2262 6 Spoiler11 has received 512 damage from Ossiud. 1021037 512 Spoiler11', 'Spoiler11');
t('A hit on me: amount + monster', e && e.kind === 'hit' && e.amt === 512 && e.who === 'Ossiud', e);
t('A a teammate\'s hit is not mine', P.deathParseSys(2262, 'Healer3 has received 69 damage from Ossiud.', 'Spoiler11') === null);
e = P.deathParseSys(36, 'You received 1,204 damage from Lava Salamander.', 'X');
t('A "You received" + thousands separator', e && e.amt === 1204 && e.who === 'Lava Salamander', e);
e = P.deathParseSys(1066, '330 HP has been restored by Elvenwen.', 'X');
t('A heal received + healer name', e && e.kind === 'heal' && e.amt === 330 && e.who === 'Elvenwen', e);
e = P.deathParseSys(1066, '120 HP has been restored.', 'X');
t('A heal without a name = self', e && e.who === 'self', e);
t('A unrelated message = null', P.deathParseSys(612, 'The spoil condition has been activated.', 'X') === null);

// A2 sums in the 15 s window
const now = Date.parse('2026-12-10T12:00:00Z'), ring = P.deathRingNew();
ring.hits.push({ who: 'Ossiud', amt: 500, at: now - 2000 }, { who: 'Ossiud', amt: 400, at: now - 9000 }, { who: 'Archer of Malice', amt: 300, at: now - 5000 }, { who: 'Old', amt: 999, at: now - 20000 });
ring.heals.push({ who: 'Elvenwen', amt: 330, at: now - 4000 });
t('A sum: biggest first, old hits (>15 s) left out', P.deathSum(ring.hits, now) === 'Ossiud 900, Archer of Malice 300', P.deathSum(ring.hits, now));
t('A sum: none', P.deathSum([], now) === 'none');
P.deathRingPrune(ring, now + 60000);
t('A prune drops entries older than 30 s', ring.hits.length === 0 && ring.heals.length === 0);
ring.hits.push({ who: 'Ossiud', amt: 500, at: now - 2000 }); ring.heals.push({ who: 'Elvenwen', amt: 330, at: now - 4000 });

// A3 the line
const line = P.deathLine({ at: now, name: 'Spoiler11', lvl: 61, x: 112000.4, y: -170000, z: -1500, doing: 'hunting: Forge of the Gods room 3', mobs: ['Ossiud', 'Archer of Malice'],
  ring, leader: 'Destroyer3', iLead: false, healer: 'Elvenwen 820 away' });
t('A line has every field S1 asks for', /^\[2026-12-10T12:00:00\.000Z\] Spoiler11 \(lv 61\) DIED at 112000,-170000,-1500 — doing: hunting: Forge of the Gods room 3 — monsters on me: Ossiud, Archer of Malice — taken 15 s: Ossiud 500 — healed 15 s: Elvenwen 330 — leader Destroyer3: I follow — healer: Elvenwen 820 away$/.test(line), line);
const l2 = P.deathLine({ at: now, name: 'Solo', lvl: 0, x: 0, y: 0, z: 0, ring: P.deathRingNew(), leader: 'Solo', iLead: true });
t('A empty line still complete', /monsters on me: none seen — taken 15 s: none — healed 15 s: none — leader Solo: I lead — healer: none in the party$/.test(l2), l2);

// B round trip through the dashboard parser
const { deathLogParse } = require(path.join(ROOT, 'Dashboard', 'overview_api.js'));
const d = deathLogParse(line);
t('B parse: name, level, place, time', d && d.name === 'Spoiler11' && d.level === 61 && d.x === 112000 && d.y === -170000 && d.at === now, d);
t('B parse: doing + monsters', d && d.doing === 'hunting: Forge of the Gods room 3' && d.mobs.join('|') === 'Ossiud|Archer of Malice', d);
t('B parse: cause keeps the rest of the line', d && /taken 15 s: Ossiud 500/.test(d.cause) && /healer: Elvenwen 820 away/.test(d.cause), d && d.cause);
t('B parse: no monsters seen = empty list', deathLogParse(l2).mobs.length === 0);
t('B parse: junk = null', deathLogParse('hello') === null && deathLogParse('') === null);

// C wiring
t('C OnDie writes the line for ME first', /globalThis\.OnDie = \(objId\) => \{\s*\n\s*if \(IsMe\(objId\)\) \{ try \{ deathWrite\(\);/.test(src));
t('C deathWrite appends to Logs/deaths.log', /appendShared\(`\$\{SWARM_ROOT\}\\\\Logs\\\\deaths\.log`, line/.test(src));
t('C OnSystemMessage feeds the 15 s ring', /deathSysFeed\(Number\(id\), flat\(text, 0\)\)/.test(src));
t('C overview API reads deaths.log', /tailNew\(path\.join\(ctx\.LOGS, 'deaths\.log'\)/.test(api) && /cause: \(d\.src\.find\(x => x\.cause\)/.test(api));
t('C the deaths sheet shows the cause', /r\.cause \? `<br><small class="ovs-cause">\$\{h\(r\.cause\)\}/.test(ui));

// D the party card line (Dashboard/partydeaths.js)
const pd = fs.readFileSync(path.join(ROOT, 'Dashboard', 'partydeaths.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8');
const W = {}; new Function('window', 'document', 'location', 'fetch', 'setInterval', 'setTimeout', 'MutationObserver', pd)(W, { documentElement: {}, querySelectorAll: () => [] }, { search: '' }, () => Promise.reject(new Error('no')), () => 0, () => 0, function () { this.observe = () => { }; });
const rows = [{ name: 'Spoiler11', party: 'Destroyer3', at: 2 }, { name: 'Destroyer3', party: 'Destroyer3', at: 5 }, { name: 'Tank1', party: 'Tank1', at: 9 }];
const fp = W.PartyDeaths.forParty(rows, 'Destroyer3');
t('D forParty: only that party, newest first', fp.length === 2 && fp[0].name === 'Destroyer3', fp);
t('D line is empty before the first answer (no false "0 deaths")', /data-pdeaths="Destroyer3"[^>]*><\/div>/.test(W.PartyDeaths.line('Destroyer3')));
W.PartyDeaths._state.rows = [{ name: 'Spoiler11', party: 'Destroyer3', at: Date.now(), cause: 'doing: x — monsters on me: <b>' }];
const ln = W.PartyDeaths.line('Destroyer3');
t('D line: count + the cause, escaped', /1 death in 24 h/.test(ln) && /&lt;b&gt;/.test(ln) && !/<b>'/.test(ln), ln);
t('D party card + script tag wired', /PartyDeaths\.line\(leader\)/.test(html) && /<script src="\/partydeaths\.js"><\/script>/.test(html) && /'\/partydeaths\.js'/.test(api));

console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
