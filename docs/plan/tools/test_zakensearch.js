// ZAKENSEARCH / ZAKENANCHOR / ZAKEN83RANGE / ZAKENRUNLOG 2026-12-12 (hunting.md; owner's "Zaken farming guide (Day 60, Night 60, Day 83)").
// Guards: the map matches the datapack; the search finds Zaken in EVERY one of the 15 rooms, never lights a candle twice, the 4th blue is
// always the 'last' step (the tank), the middle room costs 0 reds, few reds overall; ported members walk back, Day 83 kill range; wiring.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const a = SRC.indexOf('// ZKSEARCH-PURE-BEGIN'), b = SRC.indexOf('// ZKSEARCH-PURE-END');
t('the ZKSEARCH pure block exists', a > 0 && b > a);
const blk = SRC.slice(a, b);
t('the pure block has no host calls', !/\b(Me|Send|File|App|now|snapMobs|SayToParty)\s*[.(]/.test(blk.replace(/\/\/.*$/gm, '').replace(/\/\*\*[\s\S]*?\*\//g, '')));
const Z = new Function(blk + '\nreturn { zkCandidates, zkNext, zkBackDecide };')();

// the data = the datapack
const GEN = require('./zaken_cavern.js');
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'zaken_cavern.json'), 'utf8'));
// PKGSKIP-2026-12-12: the public package has no L2J datapack (Scripts/data/dp) -> the 'built from the datapack' compare runs on the dev install only
const DPJ = path.join(ROOT, 'Scripts', 'data', 'dp', 'instances', 'CavernOfThePirateCaptain.java');
if (!fs.existsSync(DPJ)) { console.log('  skipped: the datapack compare needs Scripts/data/dp (dev install only)'); t('zaken_cavern.json shape (36 candles, 15 rooms, 3 floors)', D.candles.length === 36 && D.rooms.length === 15 && D.floors.length === 3); }
else { const fresh = GEN.build(fs.readFileSync(DPJ, 'utf8'));
t('zaken_cavern.json = the datapack script (36 candles, 15 rooms, 3 floors)', JSON.stringify(fresh) === JSON.stringify(D) && D.candles.length === 36 && D.rooms.length === 15 && D.floors.length === 3); }
t('room 3 = the middle room of floor 1 with candles 4 6 7 9', D.rooms[2].middle && D.rooms[2].candles.join() === '4,6,7,9');

// simulate every room: the server's answer = blue when the candle is one of Zaken's room's 4
const ENTER = { x: 52684, y: 219989 };
function run(zr, skip) {
  const room = D.rooms[zr - 1], obs = {}, lit = []; let at = ENTER, floor = 1, reds = 0, last = null;
  for (let n = 0; n < 40; n++) {
    const nx = Z.zkNext(D, obs, { floor, at, skip: skip || [] });
    if (nx.kind === 'none') return { ok: false, why: nx.why, lit };
    if (lit.includes(nx.candle.id)) return { ok: false, why: 'lit twice ' + nx.candle.id, lit };
    lit.push(nx.candle.id); at = nx.candle; floor = nx.candle.floor;
    const blue = room.candles.includes(nx.candle.id); obs[nx.candle.id] = blue ? 'blue' : 'red'; if (!blue) reds++;
    if (nx.kind === 'last') { last = nx; break; }
  }
  const blues = Object.keys(obs).filter(k => obs[k] === 'blue').length;
  return { ok: !!last && last.room === zr && blues === 4 && room.candles.includes(last.candle.id), reds, lit, last };
}
const R = []; for (let zr = 1; zr <= 15; zr++) R.push(run(zr));
t('Zaken is found in every one of the 15 rooms; the 4th blue is always the "last" step (the tank lights it)', R.every(r => r.ok), R.map((r, i) => r.ok ? '' : `room ${i + 1}: ${r.why || JSON.stringify(r.lit)}`).filter(Boolean));
t('the middle room of floor 1 costs 0 reds and 4 candles (the old probe order: 4 first)', R[2].reds === 0 && R[2].lit.length === 4 && R[2].lit[0] === 4, R[2]);
t('every middle room costs at most 2 reds per floor below it (2 per floor ruled out, 0 on its own)', [3, 8, 13].every(zr => R[zr - 1].reds <= 2 * D.rooms[zr - 1].floor - 2), [3, 8, 13].map(z => R[z - 1].reds));
t('floor 1 side rooms: at most 2 reds', [1, 2, 4, 5].every(zr => R[zr - 1].reds <= 2), [1, 2, 4, 5].map(z => R[z - 1].reds));
t('the worst room costs at most 6 reds (the guide\'s max_reds_before_regroup)', Math.max(...R.map(r => r.reds)) <= 6, R.map(r => r.reds));
t('a floor is left only when no room on it is possible (never back down a floor)', R.every(r => { const fl = r.lit.map(id => D.candles[id - 1].floor); return fl.every((f, i) => i === 0 || f >= fl[i - 1]); }));
t('the first candle is the one touching the most rooms (3) - the guide', D.rooms.filter(r => r.candles.includes(R[0].lit[0])).length === 3);
// the old probe failure: blue on candle 4 but Zaken in side room 1 -> it must stay on floor 1
t('blue on 4 with Zaken in side room 1: found on floor 1 (the old probe gave up the floor)', R[0].ok && R[0].lit.every(id => D.candles[id - 1].floor === 1), R[0].lit);
// a candle not in sight
const rs = run(5, [4]);
t('a candle not in sight is skipped and another one found (Zaken in room 5, candle 4 missing)', rs.ok && !rs.lit.includes(4), rs);
t('the last candle of his room not in sight -> none (no guess, the run says why)', Z.zkNext(D, { 6: 'blue', 7: 'blue', 9: 'blue' }, { floor: 1, skip: [4] }).kind === 'none');
t('no room fits -> kind none', Z.zkNext(D, { 1: 'blue', 12: 'blue' }, { floor: 1 }).kind === 'none');
t('candidates: red removes every room with that candle', Z.zkCandidates(D.rooms, { 4: 'red' }).length === 12);

// ZAKENANCHOR + ZAKEN83RANGE
const back = { x: 55265, y: 219095, z: -3498, far: 1000, keepIn: 1500, keepHp: 25 };
t('ported 2000 away -> walk back', Z.zkBackDecide({ me: { x: 57265, y: 219095, z: -3498 }, back }).why === 'ported');
t('ported to another floor (same x/y) -> walk back', Z.zkBackDecide({ me: { x: 55265, y: 219095, z: -3226 }, back }).why === 'ported');
t('in the fight -> stay', Z.zkBackDecide({ me: { x: 55600, y: 219095, z: -3498 }, back, bossHp: 80 }) === null);
t('Day 83, Zaken at 20 %, a healer 1300 away -> into the kill range', (Z.zkBackDecide({ me: { x: 55265, y: 220395, z: -3498 }, back: Object.assign({}, back, { far: 1500 }), bossHp: 20 }) || {}).why === 'kill range');
t('Day 83, Zaken at 60 % -> no kill-range walk yet', Z.zkBackDecide({ me: { x: 55265, y: 220395, z: -3498 }, back: Object.assign({}, back, { far: 1500 }), bossHp: 60 }) === null);
t('dead -> nothing', Z.zkBackDecide({ me: { x: 0, y: 0, z: 0 }, back, dead: true }) === null);

// wiring
const J = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'epic_tactics.json'), 'utf8').replace(/^﻿/, '')).bosses;
t('Day 60 + Day 83 guides use the candle search; all three Zakens have portBack 1000; Day 83 kill range 1500 below 25 %', ['29176', '29181'].every(id => J[id].route.steps.some(s => s.do === 'candles' && s.data === 'zaken_cavern.json')) && ['29176', '29181', '29022'].every(id => J[id].portBack === 1000) && J['29181'].killRange.range === 1500 && J['29181'].killRange.hpBelow === 25);
t('the route runner and the guide step know "candles"', /s\.do === 'candles'\) \{   \/\/ ZAKEN60/.test(SRC) && /if \(s\.do === 'candles'\) return await epicCandlesStep\(s, t, b, runId\);/.test(SRC) && /'rebuff', 'candles'\]/.test(SRC));
t('the last candle: the team gathers first (INSTLIVE: the owner may go on / wait longer / stop; nobody answers in 90 s = go on), then the TANK lights it (fallback: the leader)', /PREPARE_PULL[^]*?let w = wholeTeamHere\(700\);[^]*?def: 'Go on without them', waitMs: 90000/.test(SRC) && /const tank = epicTankName\(\); zk\.room = nx\.room;/.test(SRC) && /App\.emit\('swarm\.zkcandle', \{ only: tank/.test(SRC) && /- I light it`\); gkFail = ''; ok = await epicDialogChain/.test(SRC));
t('the member side answers only its leader and only when named', /App\.on\('swarm\.zkcandle'[^\n]*\n\s*try \{\n\s*if \(e\.source\.characterName !== CONFIG\.leader \|\| isLeader\(\) \|\| Me\.IsDead\) return;\n\s*const d = e\.data \|\| \{\}; if \(d\.only !== Me\.Name\) return;/.test(SRC));
t('red = new monsters of the tactic (by objId, not a count) within the quiet time', /Object\.keys\(ids\)\.some\(id => !before\[id\]\)/.test(SRC));
t('the leader broadcasts back / kill range only for tactics that ask for it', /if \(num\(t\.portBack\) > 0 \|\| \(t\.killRange && num\(t\.killRange\.range\) > 0\)\) \{/.test(SRC));
t('members walk back with a real walk (walkTo), not a straight move', /walkTo\(num\(g\.x\), num\(g\.y\), num\(g\.z\), stop, 120000/.test(SRC));
t('ZAKENRUNLOG: Logs/zaken_runs.log after every Zaken run with a candle step', /zaken_runs\.log/.test(SRC) && /some\(x => x\.do === 'candles'\)\) zkRunLog\(t, outcome\)/.test(SRC) && /EPICG\.enteredAt = now\(\)/.test(SRC));
console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
