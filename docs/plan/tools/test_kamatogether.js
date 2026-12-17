// KAMATOGETHER (hunting.md, WORKPLAN P7.19, Vykaax + Grigory 2026-12-15: "the tank runs into the room alone and dies, DDs follow 10-15 s later")
// 2026-12-16 KAMACLEAR: the 3-room skip is now a party switch (default OFF); the skip tests run with the switch ON
//   node docs/plan/tools/test_kamatogether.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0; const t = (m, c, d) => { n++; if (!c) { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } else console.log('ok   ' + m); };
const block = (name) => { const a = SRC.indexOf(`// ${name}-PURE-BEGIN`), b = SRC.indexOf(`// ${name}-PURE-END`); return SRC.slice(a, b); };
const ctx = {}; vm.createContext(ctx);
vm.runInContext(block('KAMATOGETHER') + '\nthis.S = kamaTankMayStep; this.M = kamaManyRooms; this.R = kamaRoomsSeen; this.K = KAMATOG;', ctx);
// the go-in: the tank 2000 from the group, the DDs 1200 behind (10-15 s late), the healer further
t('replay: the tank 2000 from the group with 2 members far behind = it waits', ctx.S({ stragglers: 2, distToGroup: 2000, waited: 0 }) === false);
t('everyone close = it goes', ctx.S({ stragglers: 0, distToGroup: 2000, waited: 0 }) === true);
t('next to the group already (<= 1000) = the pull happens, the team is on its way', ctx.S({ stragglers: 2, distToGroup: 900, waited: 0 }) === true);
t('it never waits for ever: after 20 s it goes', ctx.S({ stragglers: 1, distToGroup: 2000, waited: 20000 }) === true && ctx.S({ stragglers: 1, distToGroup: 2000, waited: 19500 }) === false);
t('host: instTankGoesIn asks instStragglers + kamaTankMayStep before each step', /kamaTankMayStep\(\{ stragglers: far\.length, distToGroup: dg, waited: waitedMs \}\)/.test(SRC) && /instStragglers\(\{ x: Me\.X, y: Me\.Y \}, KAMATOG\.closeR\)/.test(SRC));
// halls with 3 rooms
const hall = { id: 'kamaloka-36', name: 'Kamaloka, Hall of the Abyss (level 36)' }, lab = { id: 'kamaloka-39', name: 'Kamaloka, Labyrinth of the Abyss (level 39)' };
t('KAMACLEAR: the skip is a party switch, OFF by default (owner 2026-12-16: clear them, do not skip)', ctx.M(Object.assign({ rooms: 3 }, hall), {}) === false);
t('switch ON: a Hall with rooms: 3 in the data is skipped', ctx.M(Object.assign({ rooms: 3 }, hall), {}, true) === true);
t('switch ON: a Hall that a run taught as 3 rooms is skipped', ctx.M(hall, { 'kamaloka-36': 3 }, true) === true);
t('a single-room Hall (Niclas: "single room works") is not skipped', ctx.M(hall, { 'kamaloka-36': 1 }) === false && ctx.M(hall, {}) === false);
t('a Labyrinth (4 rooms by design) is never skipped by this rule', ctx.M(Object.assign({ rooms: 4 }, lab), { 'kamaloka-39': 4 }) === false);
t('rooms seen: the team moved on twice before the boss died = 3 rooms; a failed run teaches nothing', ctx.R(2, true) === 3 && ctx.R(5, false) === 0 && ctx.R(0, true) === 1);
t('host: the daily free() skips many-room halls (Logs/kamaloka_rooms.json)', /!kamaManyRooms\(k, roomsL, kamaSkipManyRooms\(\)\)/.test(SRC) && /kamaloka_rooms\.json/.test(SRC));
t('host: the leader teaches the room count when the boss is dead', /kamaRoomsLearn\(bossName, kamaRoomsSeen\(Math\.max\(advanced, /.test(SRC));
t('the owner\'s own !mission order is not filtered (only dailyDue uses free)', !/pickKamaloka[^\n]*kamaManyRooms/.test(SRC));
console.log(`\n${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
