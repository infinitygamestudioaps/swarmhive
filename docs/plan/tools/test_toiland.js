// TOILAND-2026-12-01 (tester Vykaax: "ToI landing point is broken again. It runs up north around the tower to enter the north side instead of running
// straight in"): after "Aden -> ToI" lands at the REAL landing (gk_landing_live.json 119958,16088), the atlas walk must start at the route point nearest
// that landing, never walk to the datapack landing first (114649,11115 = the north door). Offline: lifts navAtlasPts + navAtlasLandWalk from swarm.js.
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', '..', '..');
const src = fs.readFileSync(process.env.SWARM_JS || path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const lift = (start, end) => { const a = src.indexOf(start); if (a < 0) throw new Error('not found: ' + start); const b = src.indexOf(end, a + start.length); return src.slice(a, b); };
const code = lift('function navAtlasPts(flat, me, stop, swimIdx, drops) {', '// TOILAND-2026-12-01') + lift('function navAtlasLandWalk(steps, i, me) {', '// a timed door');
const F = new Function(code + '\nreturn { navAtlasPts, navAtlasLandWalk };')();
const atlas = (k) => JSON.parse(fs.readFileSync(path.join(R, 'Scripts', 'data', 'nav_atlas', 't', k + '.json'), 'utf8').replace(/^﻿/, ''));
const landFile = path.join(R, 'Scripts', 'data', 'gk_landing_live.json');
const learned = fs.existsSync(landFile) ? JSON.parse(fs.readFileSync(landFile, 'utf8').replace(/^﻿/, ''))['Aden -> ToI'] : null;
const LAND = learned ? { x: learned.x, y: learned.y, z: learned.z } : { x: 119958, y: 16088, z: -5120 };
const NORTH = { x: 114649, y: 11115 };
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// replay navAtlasExec's walk branch from the step after the gk: -> the first point the team really walks to
function firstWalkTarget(steps, me) {
  const g = steps.findIndex(s => s.do === 'gk');
  for (let i = g + 1; i < steps.length; i++) {
    const s = steps[i]; if (s.do !== 'walk') return null;
    const lw = F.navAtlasLandWalk(steps, i, me);
    if (lw && lw.skip) continue;
    const pts = lw && lw.flat ? F.navAtlasPts(lw.flat, me, null) : F.navAtlasPts(s.points || [], me, null, s.swim, s.drops);
    return { i, p: pts[0], pts };
  }
  return null;
}
// 1) the tester's case: a ToI room route (gk -> 'adjacent' walk at the north door -> walk north door -> 1F entry -> room walk)
const room = atlas('room_toi-1-left-a'), rs = room.steps;
ok(rs[1].do === 'gk' && rs[1].desc === 'Aden -> ToI' && rs[2].do === 'walk' && rs[3].do === 'walk', 'room_toi-1-left-a has the gk + walk shape this test expects');
const ft = firstWalkTarget(rs, LAND);
ok(ft && d2(ft.p, NORTH) > 3000, `room route: the team does NOT walk to the north door first (first point ${ft && ft.p.x},${ft && ft.p.y})`);
ok(ft && d2(ft.p, { x: 115176, y: 15992 }) < 600, 'room route: the first point is the 1st floor entry (the short way in from the real landing)');
ok(ft && !ft.pts.some(p => d2(p, NORTH) < 3000), 'room route: no point of the walk goes back up to the north door');
ok(F.navAtlasLandWalk(rs, 2, LAND) && F.navAtlasLandWalk(rs, 2, LAND).skip === true, 'the 2-point walk at the planned landing is skipped after a real landing elsewhere');
// 2) the dungeon way in (gk -> walk at the north door -> arrive at the 1F entry): straight to the 1F entry
const dun = atlas('dungeon_toi'), ds = dun.steps, fd = firstWalkTarget(ds, LAND);
ok(fd && d2(fd.p, { x: ds[ds.length - 1].x, y: ds[ds.length - 1].y }) < 50, `dungeon route: walks straight to the 1st floor entry, not the north door (first point ${fd && fd.p.x},${fd && fd.p.y})`);
// 3) unchanged when the teleport landed at the planned spot (datapack landing = real landing)
ok(F.navAtlasLandWalk(rs, 2, { x: 114649, y: 11115, z: -5120 }) === null && F.navAtlasLandWalk(rs, 3, { x: 114649, y: 11115, z: -5120 }) === null, 'landed at the planned spot: the walks run as before');
// 4) unchanged when the nearest point is in this walk (a raid route that leads away from the tower)
const raid = atlas('raid_25044'), rr = raid.steps;
ok(F.navAtlasLandWalk(rr, 2, LAND) === null, 'raid_25044: the long walk away from the tower is walked as before (from its nearest point)');
// 5) not after a town / door step (only right after a gatekeeper step, walk steps in between)
ok(F.navAtlasLandWalk([{ do: 'town', town: 'Aden' }, { do: 'walk', points: [0, 0, 0] }, { do: 'walk', points: [10, 10, 0] }], 1, { x: 9, y: 9, z: 0 }) === null, 'after a town step: no skipping');
ok(F.navAtlasLandWalk([{ do: 'gk', landing: [0, 0, 0] }, { do: 'door', at: [5, 5] }, { do: 'walk', points: [10, 10, 0] }], 2, { x: 9000, y: 9000, z: 0 }) === null, 'after a door step: no skipping');
// 6) another floor (height > 600) is not "nearer"
ok(F.navAtlasLandWalk([{ do: 'gk', landing: [0, 0, 0] }, { do: 'walk', points: [8000, 0, 0] }, { do: 'walk', points: [9000, 100, 3000] }], 1, { x: 9000, y: 0, z: 0 }) === null, 'a later walk point on another floor does not win');
// 7) wired into navAtlasExec's walk branch
const wb = lift("  if (s.do === 'walk') {\n    const last = !steps.slice(i + 1).some(x => x.do === 'walk');", "  if (s.do === 'door'");
ok(wb.includes('const lw = navAtlasLandWalk(steps, i, navAtlasMe());') && /if \(lw && lw\.skip\) \{[^\n]*return \{ ok: true \}; \}/.test(wb) && wb.includes('lw && lw.flat ? navAtlasPts(lw.flat'), 'navAtlasExec walk: uses navAtlasLandWalk (skip / straight to the arrive point)');
console.log(`toiland: ${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
