// DUNGEONALONE 2026-12-17 (safety.md S1, owner: "a death = 14 days of work"). Replay of Spoiler16 (lv 61, leader) + healer Healer16, Disciple's Necropolis (lv 70-80):
//   08:54:56 "Healer16 did not get inside - they try once more"; 08:55:11 "inside" (leader went on alone, fragment quest, 497 walked);
//   08:56:10 alone in a fight inside: CC, then "running to safe spot 'corridor next to left-b' (3345 away)", "stuck", dead in 23 s, no Scroll of Escape.
// Guards:
//  1) zigTeamGate: a Ziggurat is entered / a quest started only when every living member is near; zigInsideVerdict: still missing after the retry = leave together
//  2) escape inside a dungeon: Scroll of Escape right after the crowd control; a far safe spot is not run to; stuck while hit = scroll at once
//  3) the level-gap rule (chosenGapGate) fires for lvl 61 vs the lvl 70-80 Necropolis, with the owner's Yes it goes
//  4) wiring in swarm.js: enterDungeon checks gap + team before the Ziggurat and leaves when the healer is missing; fragTeamAccept waits for the party
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };
const cut = (b, e) => { const a = SRC.indexOf(b), z = SRC.indexOf(e); if (a < 0 || z < a) { console.error('block not found: ' + b); process.exit(1); } return SRC.slice(a, z); };

// ---- 1) the party goes in together ----------------------------------------------------------------------------------------
const Z = new Function(cut('// ZIGTEAM-PURE-BEGIN', '// ZIGTEAM-PURE-END') + '\nreturn { zigTeamGate, zigInsideVerdict, zigGapRange };')();
let g = Z.zigTeamGate([{ name: 'Healer16', dead: false, d: 8138 }], 1500);
check(!g.ok && g.missing.join() === 'Healer16', 'healer 8,138 away: the Ziggurat is not entered, Healer16 named');
g = Z.zigTeamGate([{ name: 'Healer16', dead: false, d: null }], 1500);
check(!g.ok, 'healer position unknown = not with me');
check(Z.zigTeamGate([{ name: 'Healer16', dead: false, d: 300 }], 1500).ok, 'healer 300 away: go');
check(Z.zigTeamGate([{ name: 'Healer16', dead: true, d: 9000 }], 1500).ok, 'a dead member does not hold the party');
check(Z.zigTeamGate([], 600).ok, 'a solo character: nothing to wait for');
check(!Z.zigTeamGate([{ name: 'Healer16', dead: false, d: 3650 }], 600).ok, 'fragment quest: healer 3,650 away = quest not started');
check(Z.zigInsideVerdict(['Healer16']) === 'leave' && Z.zigInsideVerdict([]) === 'go', 'after the retry: missing = leave together, nobody missing = go');

// ---- 2) the escape inside a dungeon ----------------------------------------------------------------------------------------
const M = new Function(cut('// ESCPURE-BEGIN', '// ESCPURE-END') + '\nreturn { escapeRun, classifyCC, escDungeonFirst, escRunTooFar, escRunStuck, escScrollNow, aloneDzMax, aloneFightPlan };')();
check(M.escDungeonFirst({ inDungeon: true, soe: 3, test: false, tried: false }) && !M.escDungeonFirst({ inDungeon: false, soe: 3 }) && !M.escDungeonFirst({ inDungeon: true, soe: 0 }) && !M.escDungeonFirst({ inDungeon: true, soe: 3, tried: true }),
  'escDungeonFirst: in a dungeon with a scroll, once');
check(M.escRunTooFar(3345, true, 1500) && !M.escRunTooFar(3345, false, 1500) && !M.escRunTooFar(900, true, 1500), 'escRunTooFar: 3,345 inside a dungeon is too far, open field / 900 is fine');
check(M.escRunStuck(256, 3345, true, true) && !M.escRunStuck(256, 3345, true, false) && !M.escRunStuck(256, 3345, false, true), 'escRunStuck: moved 256 of 3,345 while hit inside = stuck');
const sk = (Id, Name, o) => Object.assign({ Id, Name, IsActive: true, IsToggle: false, TargetType: 'ENEMY', AbnormalType: '', AbnormalTime: 0, CastRange: 600, HitTime: 1500, MP: 20, AffectScope: 'SINGLE' }, o || {});
function replay(o) {
  const W = Object.assign({ t: 0, hitAt: 0, soe: 2, log: [], moved: 256, dist: 3345 }, o), E = { cc: {}, steps: [] };
  const io = {
    now: () => W.t, sleep: async (ms) => { W.t += ms; if (!W.done) W.hitAt = W.t; }, dead: () => W.t > 200000, mp: () => 500,
    attackers: () => [{ id: 7, n: 'Lilim Knight Commander', dist: 66, targetsMe: true, hitMe: true, cc: null }],
    lastHitAgo: () => W.t - W.hitAt, ccList: () => M.classifyCC([sk(92, 'Stun Attack', { AbnormalType: 'STUN', AbnormalTime: 9 })]), ready: () => true,
    castCC: async () => { W.t += 1500; W.log.push('cc'); return 'resisted'; },
    fleePlan: async () => ({ label: 'corridor next to left-b', dist: W.dist, points: [{ x: 1, y: 1 }] }),
    walkPlan: async () => { W.t += 9000; W.log.push('run'); return W.moved; },
    inTown: () => !!W.done, town: async () => { W.log.push('town'); return false; }, soeCount: () => W.soe, inDungeon: () => true,
    castSoe: async () => { W.t += 5000; W.log.push('soe'); W.soe--; W.done = true; return 'ok'; },
    selfHeal: async () => { }, leaderNear: () => false, report: (p, t) => E.steps.push(p + ': ' + t), rescue: () => { },
  };
  return { W, E, io };
}
(async () => {
  let w = replay();
  let r = await M.escapeRun(w.io, w.E);
  check(r === 'soe' && !w.W.log.includes('run'), `Spoiler16 replay: alone in the Necropolis = CC then Scroll of Escape, no run (got ${r}: ${w.W.log.join(',')})`);
  w = replay({ soe: 2 }); w.io.castSoe = async () => { w.W.log.push('soe-int'); w.W.t += 5000; return 'interrupted'; };
  r = await M.escapeRun(w.io, w.E, { rounds: 1 });
  check(!w.W.log.includes('run') || w.E.steps.some(s => /not running there/.test(s)), 'interrupted scroll + a 3,345 safe spot: the far run is refused (' + w.W.log.join(',') + ')');
  check(w.E.steps.some(s => /3345 away through the dungeon/.test(s)), 'the refusal is told in plain words');
  w = replay({ dist: 900, moved: 200 }); w.io.castSoe = async () => { w.W.log.push('soe'); w.W.t += 5000; w.W.soe--; if (w.W.log.filter(x => x === 'soe').length === 2) w.W.done = true; return w.W.log.filter(x => x === 'soe').length === 2 ? 'ok' : 'interrupted'; };
  r = await M.escapeRun(w.io, w.E);
  check(w.E.steps.some(s => /stuck in the dungeon while being hit/.test(s)) && r === 'soe', 'a short run that gets stuck while hit = Scroll of Escape at once (' + r + ')');

  // second death 09:50: outdoors, 46 s of crowd control (stun resisted), potions, no scroll
  check(M.escScrollNow({ soe: 2, hp: 38, hit: true, ccMs: 0 }) && M.escScrollNow({ soe: 2, hp: 90, hit: true, ccMs: 11000 }) && !M.escScrollNow({ soe: 2, hp: 90, hit: true, ccMs: 3000 }) && !M.escScrollNow({ soe: 0, hp: 20, hit: true, ccMs: 50000 }) && !M.escScrollNow({ soe: 2, hp: 20, hit: false, ccMs: 50000 }), 'escScrollNow: HP < 60 or 10 s of CC while still hit');
  { const w2 = replay({ dist: 900, moved: 1135 }); w2.io.inDungeon = () => false; w2.W.hpv = 38; w2.io.hp = () => 38;
    w2.io.castSoe = async () => { w2.W.log.push('soe'); w2.W.t += 5000; w2.W.done = true; return 'ok'; };
    const r2 = await M.escapeRun(w2.io, w2.E);
    check(r2 === 'soe' && w2.W.log.includes('soe') && w2.E.steps.some(s => /Scroll of Escape now/.test(s)), 'Spoiler16 outdoors replay (HP 38 %, still hit): the scroll goes at once, not 46 s of CC (' + r2 + ': ' + w2.W.log.join(',') + ')'); }
  // the duo split: 1,024 apart outdoors is the same ground, in a dungeon it is another floor
  check(M.aloneDzMax(false) === 2500 && M.aloneDzMax(true) === 800, 'aloneDzMax: open ground 2500, dungeon 800');
  const ap1 = M.aloneFightPlan({ x: 0, y: 0, z: 0, healer: true, dzMax: M.aloneDzMax(false) }, [{ n: 'Spoiler16', x: 1600, y: 0, z: 1024, dead: false, healer: false }], 0);
  const ap2 = M.aloneFightPlan({ x: 0, y: 0, z: 0, healer: true }, [{ n: 'Spoiler16', x: 1600, y: 0, z: 1024, dead: false, healer: false }], 0);
  check(ap1.act === 'back' && ap2.act === 'escape', 'Healer16 (1,668 away, 1,024 below) runs back to the leader outdoors instead of escaping alone');
  // ---- 3) level gap --------------------------------------------------------------------------------------------------------
  const G = new Function(cut('function chosenGapGate(', '/** a failed trip: true = take the next spot now') + '\nreturn { chosenGapGate };')();
  const cata = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'catacombs.json'), 'utf8').replace(/^﻿/, ''));
  const nec = (cata.catacombs || cata).find(x => /Disciple/.test(x.name));
  check(nec && nec.lvl[0] === 70, 'catacombs.json: Disciple\'s Necropolis is lvl 70-80');
  check(G.chosenGapGate(nec.lvl[0], nec.lvl[1], 61, false, 3).needOk, 'lvl 61 party into the lvl 70-80 Necropolis: needs the owner\'s Yes');
  check(G.chosenGapGate(nec.lvl[0], nec.lvl[1], 61, true, 3).ok, 'with the owner\'s Yes (spot override) it goes');
  check(G.chosenGapGate(70, 80, 68, false, 3).ok, 'a lvl 68 party is within 3');

  // plan / autolevel entries: the chosen spot's own range counts, only a real gap needs the Yes
  const Z2 = new Function(cut('// ZIGTEAM-PURE-BEGIN', '// ZIGTEAM-PURE-END') + '\nreturn { zigGapRange };')();
  const rG = Z2.zigGapRange(nec, { dungeon: nec.name, levelMin: 60, levelMax: 64 });
  check(rG[0] === 60 && G.chosenGapGate(rG[0], rG[1], 61, false, 3).ok, 'a fitting plan / autolevel room (lvl 60-64) of the dungeon passes for a lvl 61 party');
  const rH = Z2.zigGapRange(nec, { room: { dungeon: nec.name }, levelMin: 72, levelMax: 76 });
  check(G.chosenGapGate(rH[0], rH[1], 61, false, 3).needOk && G.chosenGapGate(rH[0], rH[1], 61, true, 3).ok, 'a spot 11 levels above needs the Yes; with the Yes it goes');
  check(Z2.zigGapRange(nec, { dungeon: 'Other', levelMin: 10 })[0] === 70 && Z2.zigGapRange(nec, null)[0] === 70, 'a spot of another dungeon / no spot: the dungeon\'s own range');

  // ---- 4) wiring -----------------------------------------------------------------------------------------------------------
  const ed = SRC.slice(SRC.indexOf('async function enterDungeon(name)'), SRC.indexOf('\n// PAIRSGATE (2026-10-09 17:55): a leveling trip'));
  check(/chosenGapGate\(/.test(ed) && ed.indexOf('chosenGapGate(') < ed.indexOf("App.emit('swarm.zig'"), 'enterDungeon: the level-gap rule before any Ziggurat');
  check(/zigTeamGate\(zigMates\(\), 1500\)/.test(ed) && ed.indexOf('zigTeamGate(') < ed.indexOf("App.emit('swarm.zig'"), 'enterDungeon: the whole party at the Ziggurat before anybody clicks');
  check(/zigInsideVerdict\(missing\) === 'leave'/.test(ed) && /leadGoGiran\('dungeon: '/.test(ed) && /return false;\s*\}\s*\}\s*\}/.test(ed), 'enterDungeon: healer still missing after the retry = the party leaves, returns false');
  check(/zigTeamGate\(zigMates\(\), 600\)/.test(SRC.slice(SRC.indexOf('async function fragTeamAccept'), SRC.indexOf('// the leader\'s \'!riftfrag\' farm'))), 'fragTeamAccept: no quest before the party is within 600');
  check(/inDungeon: escInDungeon/.test(SRC) && /function escInDungeon\(\)/.test(SRC), 'escape IO knows "inside a dungeon"');
  console.log(fails ? `\n${fails} FAILED` : '\nALL OK'); process.exit(fails ? 1 : 0);
})();
