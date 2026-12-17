// FOGRAMP 2026-12-16 (safety.md S5 FOGRAMP, WORKPLAN P0.10): the OTHER straight moves in the Forge of the Gods (stuck-follow, wiggle free,
// attack chase, back-to-the-middle, walkDirect hops) keep >= 48 from the open ramp edge of the pool / lava bowls and never cross a bowl.
//  - FOGRAMP-PURE fogRampLine against Scripts/data/fog_ramp_guard.json (made from the geodata by docs/plan/tools/geoheight/fogramp_gen.js)
//  - replay: Rusty0ldtank 2026-12-13, straight legs 173352,-115928,-3664 -> 169624,-115688 (the walk that dropped the party in the pool)
//  - the room-graph centrelines of Forge of the Gods (what rgWalk walks) are never refused
//  - wiring: the Send wrapper, walkDirect and freeFromTerrain go through fogRampGate
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const a = SRC.indexOf('// FOGRAMP-PURE-BEGIN'), b = SRC.indexOf('// FOGRAMP-PURE-END');
t('the FOGRAMP pure block exists', a > 0 && b > a);
const F = new Function(SRC.slice(a, b) + '\nreturn { fogRampPrep, fogRampAt, fogRampLine };')();
const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'fog_ramp_guard.json'), 'utf8'));
const tab = F.fogRampPrep(doc);
t('the guard table has the pool bowl with dry ramp cells and an edge band', tab.zones.some(z => z.name === '25_14_water1' && z.walk.size > 500 && z.danger.size > 200), tab.zones.map(z => [z.name, z.walk.size, z.danger.size]));
// replay
const A = { x: 173352, y: -115928, z: -3664 }, B = { x: 169624, y: -115688, z: -3664 };
const r = F.fogRampLine(tab, A, B);
console.log('replay result', JSON.stringify(r));
t('replay 2026-12-13: the straight leg toward 169624,-115688 is NOT sent whole (cut short or refused)', r.ok === false, r);
t('... and what is left of it keeps clear of the bowl (a cut end is still a safe point)', !r.to || F.fogRampLine(tab, A, r.to).ok === true, r);
// a straight line across the middle of the pool bowl from ramp to ramp
t('a leg straight across the pool bowl is refused', F.fogRampLine(tab, { x: 172408, y: -114584, z: -4312 }, { x: 171544, y: -115900, z: -4616 + 700 }).ok === false);
t('the pool floor (already down there) is never judged: LAVAOUT walks out', F.fogRampLine(tab, { x: 172760, y: -116200, z: -4616 }, { x: 171544, y: -116104, z: -4616 }).ok === true);
t('far away from the bowls nothing is judged', F.fogRampLine(tab, { x: 150000, y: -100000, z: -2000 }, { x: 150800, y: -100000, z: -2000 }).ok === true);
t('no table = nothing judged (the host falls back to deadlyLine)', F.fogRampLine(null, A, B).ok === true);
// the LAVAWALKOUT exit points of the pool are the owner-agreed way out; moves along them from the dry end back are fine
// centrelines of the room graphs (what rgWalk walks) must never be blocked
const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'dungeon_graph', 'forge.json'), 'utf8'));
let legs = 0, blocked = [];
G.floors.forEach((fl, fi) => (fl.graph.e || []).forEach(e => {
  const p = e[4]; if (!Array.isArray(p)) return;
  for (let i = 0; i + 5 < p.length; i += 3) { legs++; const rr = F.fogRampLine(tab, { x: p[i], y: p[i + 1], z: p[i + 2] }, { x: p[i + 3], y: p[i + 4], z: p[i + 5] }); if (!rr.ok) blocked.push([fi, p.slice(i, i + 6), rr.why]); }
}));
console.log('centreline legs', legs, 'blocked', blocked.length);
t('the room-graph centreline legs of Forge of the Gods are never refused', legs > 50 && blocked.length === 0, blocked.slice(0, 5));
const route = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'routes', 'dungeons', 'forge.json'), 'utf8')).points;
let rb = [];
for (let i = 0; i + 1 < route.length; i++) { const rr = F.fogRampLine(tab, route[i], route[i + 1]); if (!rr.ok) rb.push([i, route[i], route[i + 1], rr.why]); }
console.log('locked FoG route legs', route.length - 1, 'blocked', rb.length);
t('the locked FoG route (forge.json) is never refused', rb.length === 0, rb.slice(0, 3));
// wiring
t('Send.MoveBackwardToLocation is wrapped once at start', /try \{ fogRampInstall\(\); \} catch \(e\) \{ \}\n/.test(SRC) && /raw\.__fogramp/.test(SRC) && /Send\.MoveBackwardToLocation = w/.test(SRC));
const iw = SRC.indexOf('async function walkDirectRun('), bw = SRC.slice(iw, iw + 1500);
t('walkDirectRun makes sure the wrapper is installed before its straight hops', /fogRampInstall\(\)/.test(bw));
const iF = SRC.indexOf('async function freeFromTerrain('), bF = SRC.slice(iF, SRC.indexOf('\n}\n', iF));
t('freeFromTerrain asks fogRampGate before every wiggle click and sends the gated point', /const fg = fogRampGate\(x, y, Math\.round\(Me\.Z \+ dz\)\); if \(!fg\) continue;/.test(bF) && /Send\.MoveBackwardToLocation\(fg\.x, fg\.y, fg\.z\)/.test(bF));
t('the gate falls back to deadlyLine when the table is missing', /deadlyLine\(a, b\) \? \{ ok: false/.test(SRC));
console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
