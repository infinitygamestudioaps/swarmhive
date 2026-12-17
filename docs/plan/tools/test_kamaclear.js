// KAMACLEAR (hunting.md, WORKPLAN P7.19, owner 2026-12-16: "You just dont know how to clear them ... the halls with multiple rooms is not cleared correctly ... research the strategy for both and implement")
//   node docs/plan/tools/test_kamaclear.js
// Replays the failing runs of Logs/raid_reports (Labyrinth 39/49/59: "<tank> goes in first: Lost Watcher + 8 more" -> DIED within 15-60 s; "room quiet - moving on" x15 -> timeout)
// against the datapack layout (Dashboard/data/kamaloka_layout.json = Kamaloka.java) and checks the new stage logic.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0; const t = (m, c, d) => { n++; if (!c) { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } else console.log('ok   ' + m); };
const block = (name) => { const a = SRC.indexOf(`// ${name}-PURE-BEGIN`), b = SRC.indexOf(`// ${name}-PURE-END`); return SRC.slice(a, b); };
const ctx = { Math, Number, isFinite }; vm.createContext(ctx);
vm.runInContext(block('KAMATOGETHER') + '\n' + block('KAMACLEAR') + '\nthis.K = KAMACLEAR; this.stages = kamaStages; this.groups = kamaGroups; this.done = kamaStageDone; this.left = kamaRespawnLeft; this.pull = kamaPullPoint; this.cnt = kamaAggroCount; this.pt = kamaStagePoint; this.step = kamaStep; this.many = kamaManyRooms; this.dist = kamaDist;', ctx);
const LAY = JSON.parse(fs.readFileSync(path.join(ROOT, 'Dashboard', 'data', 'kamaloka_layout.json'), 'utf8').replace(/^﻿/, '')).kamaloka;

// ---- Labyrinth stages from the datapack
const L39 = LAY['kamaloka-39'], st = ctx.stages(L39, null);
t('Labyrinth 39 = 4 stages in walking order: room1, room2, miniboss, boss', st.map(s => s.key).join() === 'room1,room2,miniboss,boss', st.map(s => s.key));
t('the stages lie further from the entry one after the other', st.every((s, i) => i === 0 || ctx.dist(L39.entry, s) > ctx.dist(L39.entry, st[i - 1])));
t('only room 1 respawns (25 s until its hidden shaman dies)', st[0].respawn === true && !st[1].respawn && !st[2].respawn);
const L83 = LAY['kamaloka-83'], st83 = ctx.stages(L83, null);
t('Labyrinth 83 (other end of the instance) has the same 4 stages and walks the other way round', st83.length === 4 && st83[3].x < st83[0].x && st[3].x < st[0].x);
t('every Labyrinth in the layout has 4 stages, every datapack Hall 1', Object.values(LAY).every(l => ctx.stages(l, null).length === (l.kind === 'labyrinth' ? 4 : 1)));

// ---- the failing replay: "Destroyer3 goes in first: Lost Watcher + 8 more" -> DIED 15 s later (kamaloka-39 2026-10-10 11:43, 49 12-11/12, 59 10-11)
const mobs1 = L39.rooms[0].spawns.map(s => ({ x: s.x, y: s.y }));
const nearest = mobs1.slice().sort((a, b) => ctx.dist(L39.entry, a) - ctx.dist(L39.entry, b))[0];
const old = { x: nearest.x + 120, y: nearest.y };                         // instTankGoesIn walks to within 120 of the head monster
t('replay: the old go-in (120 from the nearest) wakes the whole room (aggro range 300, the 9 stand within ~250)', ctx.cnt(old, mobs1, ctx.K.aggro) >= 5, ctx.cnt(old, mobs1, ctx.K.aggro));
const pp = ctx.pull(L39.entry, nearest, ctx.K.aggro, ctx.K.pullMargin);
t('new: the pull point is outside every monster\'s aggro range (nobody wakes by walking there)', ctx.cnt(pp, mobs1, ctx.K.aggro) === 0, ctx.cnt(pp, mobs1, ctx.K.aggro));
t('new: the pull point is on the line toward the mob, aggro+margin short of it', Math.abs(ctx.dist(pp, nearest) - (ctx.K.aggro + ctx.K.pullMargin)) < 1);
t('a tank already closer than that is not moved closer', ctx.pull({ x: nearest.x + 100, y: nearest.y }, nearest, 300, 70).x === nearest.x + 100);

// ---- room 1 respawn window: a room is NOT clear the moment its last visible monster dies (respawn every 25 s until the shaman dies)
const r1 = st[0];
t('room 1 with a monster alive is not done', ctx.done(r1, { alive: 1, seenAt: 1000, nowMs: 90000 }) === false);
t('room 1 empty for 8 s is NOT done (the old "room quiet" 8 s)', ctx.done(r1, { alive: 0, seenAt: 1000, nowMs: 9000 }) === false);
t('room 1 empty for 33 s is done', ctx.done(r1, { alive: 0, seenAt: 1000, nowMs: 34000 }) === true);
t('the team waits the rest of the window (left > 0 at 8 s, 0 at 33 s)', ctx.left(r1, { alive: 0, seenAt: 1000, nowMs: 9000 }) === 24000 && ctx.left(r1, { alive: 0, seenAt: 1000, nowMs: 34000 }) === 0);
t('room 2 (no respawn) is done after 8 s quiet, never before it was seen', ctx.done(st[1], { alive: 0, seenAt: 1000, nowMs: 9500 }) === true && ctx.done(st[1], { alive: 0, nowMs: 99999 }) === false);
t('a room the team stood in and found empty is done at once', ctx.done(st[1], { alive: 0, visited: true, nowMs: 5 }) === true);
t('the boss stage is done only when the boss is dead', ctx.done(st[3], { bossDead: false }) === false && ctx.done(st[3], { bossDead: true }) === true);

// ---- moving on: staged short of the stage, never a blind 1200 step x15 (2026-10-10 "room quiet - moving on" x15 -> timeout)
const p1 = ctx.pt(st, 0, L39.entry, ctx.K.stageShort), p2 = ctx.pt(st, 1, L39.entry, ctx.K.stageShort);
t('staging point of room 2 lies on the line room1 -> room2, 1500 short of room 2', Math.abs(ctx.dist(p2, st[1]) - 1500) < 3 && Math.abs(p2.y - st[1].y) < 5);
t('room 1 is only 1.6k from the entry: the team stays at the entrance (no step into the room)', ctx.dist(L39.entry, p1) < 150, p1);
t('a step is at most maxStep and ends exactly on the target when closer', ctx.dist(ctx.step({ x: 0, y: 0 }, { x: 5000, y: 0 }, 1800), { x: 0, y: 0 }) === 1800 && ctx.step({ x: 0, y: 0 }, { x: 500, y: 0 }, 1800).x === 500);
let cur = { x: L39.entry.x, y: L39.entry.y }, moves = 0; const target = ctx.pt(st, 3, L39.entry, ctx.K.stageShort);
while (ctx.dist(cur, target) > 1 && moves < 30) { cur = ctx.step(cur, st.map((s, i) => ctx.pt(st, i, L39.entry, ctx.K.stageShort))[3], ctx.K.maxStep); moves++; }
t('the boss room is reached in a few steps along the datapack stages (the old blind walk needed 15+ and timed out)', moves <= 6, moves);

// ---- Halls: one stage unless earlier runs saw several groups
const H36 = LAY['kamaloka-36'];
t('a datapack Hall with no learned groups = one stage (the boss room, the old way)', ctx.stages(H36, null).length === 1 && ctx.stages(H36, []).length === 1);
const bossG = [{ n: 'Follower of X', x: 100, y: 0 }, { n: 'Follower of X', x: 150, y: 80 }, { n: 'Follower of X', x: 60, y: -40 }, { n: 'Boss X', x: 120, y: 10 }];
const roomG = [{ n: 'Guard', x: -2600, y: 0 }, { n: 'Guard', x: -2650, y: 60 }, { n: 'Guard', x: -2550, y: -80 }, { n: 'Guard', x: -2500, y: 10 }];
const farG = [{ n: 'Catherok', x: 14952, y: 111336 }];
const gs = ctx.groups(bossG.concat(roomG, farG), 'Boss X');
t('learned groups: the room group first, the boss group LAST, the far outlier dropped', gs.length === 2 && gs[1].boss === true && gs[0].x < -2000, gs);
const hs = ctx.stages(H36, gs);
t('a Hall that earlier runs showed with 2 groups = 2 stages (room, boss at the learned spot)', hs.length === 2 && hs[0].kind === 'room' && hs[1].kind === 'boss' && Math.abs(hs[1].x - 100) < 100, hs);
t('groups of fewer than 3 monsters are noise, not a room', ctx.groups(bossG.concat([{ n: 'Guard', x: -2600, y: 0 }]), 'Boss X').length === 1);
const MAPF = path.join(ROOT, 'Logs', 'kamaloka_map.json');
if (fs.existsSync(MAPF)) {
  const MAP = JSON.parse(fs.readFileSync(MAPF, 'utf8').replace(/^﻿/, ''));
  const halls = Object.keys(LAY).filter(k => LAY[k].kind === 'hall' && MAP[k]);
  const multi = halls.filter(k => ctx.groups(MAP[k].mobs, LAY[k].boss.name).length >= 2);
  t('REAL DATA: every Hall we ever ran (' + halls.length + ') is ONE room - boss + followers (no Hall shows a second group), so the multi-room problem is the Labyrinth', multi.length === 0, multi);
}

// ---- the 3-room skip is only a party switch, OFF by default (owner: "do NOT skip multi-room Halls")
const hall = { id: 'kamaloka-36', name: 'Kamaloka, Hall of the Abyss (level 36)', rooms: 3 }, lab = { id: 'kamaloka-39', name: 'Kamaloka, Labyrinth of the Abyss (level 39)', rooms: 4 };
t('default (switch off / missing): a 3-room Hall is NOT skipped', ctx.many(hall, {}) === false && ctx.many(hall, { 'kamaloka-36': 5 }, undefined) === false && ctx.many(hall, {}, false) === false);
t('switch ON: the old skip is back for Halls with 3+ rooms, never for a Labyrinth', ctx.many(hall, {}, true) === true && ctx.many(lab, {}, true) === false);
t('host: dailyDue passes the party switch, default OFF', /!kamaManyRooms\(k, roomsL, kamaSkipManyRooms\(\)\)/.test(SRC) && /function kamaSkipManyRooms\(\)/.test(SRC) && /skipManyRooms/.test(SRC));

// ---- host wiring
t('host: the plan is built for the leader (never in a Rift) and tracked every tick', /inst\.plan = o\.stay \? null : kamaPlanFor\(bossName\)/.test(SRC) && /kamaTrackStages\(mobs\)/.test(SRC));
t('host: more than one stage = instGentlePull (pull from outside the aggro range, back to the team), one stage = the old go-in', /if \(inst\.plan && inst\.plan\.multi\) await instGentlePull\(p, A, bossName\); else await instTankGoesIn\(p, A, bossName\)/.test(SRC));
t('host: the gentle pull waits for the team first (we pull together), stops at aggro+margin and returns to the spot', /instStragglers\(A, INST_TIGHT\)[\s\S]{0,200}we pull together/.test(SRC) && /kamaPullPoint\(me, mob, KAMACLEAR\.aggro, KAMACLEAR\.pullMargin\)/.test(SRC) && /pulled - back to the team/.test(SRC));
t('host: room 1 waits out the respawn window before the team rests / moves on', /kamaRespawnWait\(\)/.test(SRC) && /respawns every 25 s until its shaman dies/.test(SRC));
t('host: "nothing in sight" walks the stages (kamaAdvancePlan) before the blind 1200 step', /kamaAdvancePlan\(\); await sleep\(1000\); continue;/.test(SRC));
t('host: the healer is untouched - it still keeps away and only heals while the tank pulls (members never attack before the tank has aggro)', /instMove\(Me\.X \+ Math\.cos\(ang\) \* go/.test(SRC) && /KAMATOG\.closeR/.test(SRC));
t('host: KAMATOGETHER tank-waits-for-the-group part is kept', /kamaTankMayStep\(\{ stragglers: far\.length/.test(SRC));
console.log(`\n${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
