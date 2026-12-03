// ESCDRY2-2026-11-25 (owner "Yes"): Spoiler7 drowned all the time in his flooded Devil's Isle room and filled the shared drown list (194 of 200
// spots in 33 min); 9 discs covered the room, so every straight escape line from inside it failed. Replay with the recorded spots + the rules.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i0 = SRC.indexOf('// ESCDRY-PURE-BEGIN'), i1 = SRC.indexOf('// ESCDRY-PURE-END');
const F = new Function(SRC.slice(i0, i1) + '\nreturn { ESCDRY, ESCDRY2, lineNearSpot, escDryPoint, drownSpotMerge, drySpotsFor };')();

// the room (devils_isle_caves-1-2, centre 44120,215320, radius ~1216): one #297 every 6 s while he swims around in it for 33 min
const room = { x: 43815, y: 215091 };
let L = [], t0 = 1764100000000;
for (let i = 0; i < 330; i++) { const a = i * 2.39996, rr = 755 * Math.sqrt((i % 97) / 97); L = F.drownSpotMerge(L, { x: room.x + Math.cos(a) * rr, y: room.y + Math.sin(a) * rr, z: -3880, at: t0 + i * 6000, by: 'Spoiler7' }); }
t('Spoiler7 replay: 330 drowning hits in one room = at most 10 spots (was 194)', L.length <= 10 && L.every(s => s.by === 'Spoiler7'), L.length);
const sea = { x: 120000, y: 200000, z: -3700, at: t0, by: 'Spoiler11' };
let L2 = F.drownSpotMerge([], sea); for (let i = 0; i < 330; i++) L2 = F.drownSpotMerge(L2, { x: room.x + (i % 30) * 40, y: room.y + Math.floor(i / 30) * 60, z: -3880, at: t0 + 1000 + i * 6000, by: 'Spoiler7' });
t("another character's sea spot is never pushed out by one flooded room", L2.some(s => s.by === 'Spoiler11'), L2.length);
const m = F.drownSpotMerge([{ x: 100, y: 100, z: 0, at: 1, by: 'A' }], { x: 300, y: 100, z: 0, at: 99, by: 'B' });
t('a spot within 350 of a live one only refreshes it (no new spot)', m.length === 1 && m[0].at === 99);
t('no spot without real coordinates (null / NaN / 0,0)', F.drownSpotMerge([], { x: undefined, y: 5, at: 1 }).length === 0 && F.drownSpotMerge([], { x: null, y: null, at: 1 }).length === 0 && F.drownSpotMerge([], { x: 0, y: 0, at: 1 }).length === 0 && F.drownSpotMerge([{ x: null, y: null }], { x: 5000, y: 5000, at: 1, by: 'A' }).length === 1);

// escape from inside the flooded room: the old rule found no direction, the new one does - water further away still counts
const me = { x: room.x + 100, y: room.y - 80 };
const oldWay = F.escDryPoint(me, 0, 2000, L, F.ESCDRY.r);
const dry = F.drySpotsFor(me, L, F.ESCDRY.r), newWay = F.escDryPoint(me, 0, 2000, dry, F.ESCDRY.r);
t('inside the flooded room: the old rule blocked all 8 directions, now the way out is open', oldWay === null && newWay !== null, { oldWay, n: L.length, dry: dry.length });
const pond = [{ x: 3000, y: 0 }], dryP = F.drySpotsFor({ x: 0, y: 0 }, pond, 350);
t('dry land: a pond further on still blocks the straight line through it (ESCDRY unchanged)', dryP.length === 1 && F.lineNearSpot({ x: 0, y: 0 }, { x: 5000, y: 0 }, dryP, 350) && F.escDryPoint({ x: 0, y: 0 }, 0, 5000, dryP, 350) !== null);
t('the water body I stand in = my disc + the discs chained to it; separate water stays', F.drySpotsFor({ x: 0, y: 0 }, [{ x: 100, y: 0 }, { x: 650, y: 0 }, { x: 1200, y: 0 }, { x: 4000, y: 0 }], 350).map(s => s.x).join() === '4000');

t('source: drownSpotAdd skips bad coordinates and writes through drownSpotMerge', /if \(!isFinite\(x\) \|\| !isFinite\(y\)\) return;/.test(SRC) && SRC.includes('drownSpotMerge((Array.isArray(doc) ? doc : []).filter(s => now() - num(s.at) < ESCDRY.keepMs), { x, y, z, at: now(), by: Me.Name })'));
t('source: escFleePlan leaves out the water body I stand in', SRC.includes('const dry = drySpotsFor({ x: me.X, y: me.Y }, drownSpots().filter('));
console.log(`escdry2: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
