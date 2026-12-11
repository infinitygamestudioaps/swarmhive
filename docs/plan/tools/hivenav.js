// HIVENAV-2026-12-10 (owner 2026-12-10: "take the GPS and navigation from the HIVE project when navigating inside town"; requirement
// docs/requirements/towns.md R6): a line-for-line port of Hive's crates/hive-core/src/nav.rs (NAVRULES / MIDLINE / CORRIDOR, Hive
// docs/requirements.md R0.8d + section 1a) onto geopath.js's geodata reader (Geodata/*.l2j or *.l2sg).
//   - A* over 16-unit cells, N/S/W/E steps only (cost 10), only the flag of the cell a step LEAVES decides, the entered cell blocks only with
//     NSWE 0 or a height change > MAX_STEP (48)
//   - a cell near a wall costs more: wallCost(room) = CLEAR_COST x (CLEAR_CELLS - room) + (SLANT_ROOM - room)^2, room = clearance in cells
//     (8 rays, up to 16 cells = 256 units): the cheapest line is the middle of a street / corridor / door
//   - weighted A* (Manhattan x 1.25), a search box of `margin` cells widened x4 twice, a goal that cannot be reached ends at the nearest
//     reached cell within 16 cells, a start in a pocket (< 48 reachable cells) steps off to the nearest good cell within 6
//   - smoothing keeps the searched route's wall room, follows the middle line within 2 cells off the open ground, a near-wall diagonal
//     becomes an L, jogs under 64 are snapped onto the roomiest line (a door's middle), slants closer than 128 to a wall become right angles,
//     the first / last leg is lined up with the exact start / goal
//   - results are cached 30 s (found) / 60 s (no way), 4096 entries
// Use:  require('./hivenav').findPath(a, b, opts) -> { ok, points: [{x,y,z}] (start excluded), cells, expanded, ms, lengthUnits, reason, nav: 'hive' }
//       nextStep(a, b) -> {x,y,z}   clearLine(a, b, need) -> bool   stepOff(a) -> {x,y,z} | null   flood(a, max) -> { n, box }
//       node hivenav.js x1 y1 z1 x2 y2 z2
'use strict';
const GP = require('./geopath');

const MAX_STEP = 48, CLEAR_CELLS = 16, CLEAR_COST = 2, SLANT_ROOM = 8, END_FREE = 3, MIN_LEG = 4, FOLLOW_DEV = 2, NEAR_CELLS = 16;
const POCKET_CELLS = 48, STEP_OFF_CELLS = 6, WALK_ROOM = 2, SNAP = MIN_LEG - 1;
const E = 1, W = 2, S = 4, N = 8;
const DIRS = [[1, 0, E], [-1, 0, W], [0, 1, S], [0, -1, N]];
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const flag = (dx, dy) => dx === 1 ? E : dx === -1 ? W : dy === 1 ? S : N;
const nkey = (n) => (n.x * 32768 + n.y) * 65536 + (n.h + 32768);
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const octile = (a, b) => 10 * (Math.abs(a.x - b.x) + Math.abs(a.y - b.y));   // Manhattan: cardinal steps only
const same = (a, b) => a.x === b.x && a.y === b.y && a.h === b.h;

/** the floor of (gx,gy) for someone at height z (Hive layer_near: a floor more than 32 above counts 4x) */
function layerNear(gx, gy, z) {
  const ls = GP.layers(gx, gy); if (!ls || !ls.length) return null;
  let best = null, bk = Infinity;
  for (const l of ls) { const d = l.h - z, k = d > 32 ? d * 4 : Math.abs(d); if (k < bk) { bk = k; best = l; } }
  return best;
}

// LAVAPATH-2026-12-10 (safety.md S5): Hive's movement plans with its avoid catalog by default (movement.rs Avoid::Catalog, AvoidCfg::default():
// water 20): avoid.rs cost_in adds `water` to every cell whose floor lies inside a water zone's box (minZ <= h <= maxZ), nav.rs adds that extra to
// the step cost and line_room refuses a straight line through a cell dearer than its dearer end. Ported as is (WATER_COST). On top, the deadly
// zones (water_zones.js DEADLY: the FoG lava under the lava stairs, the pool under the FoG bridge) are walls like Hive's owner-made blocked
// spots - unless the walk starts inside one (it must walk out; Hive exempts the spots at the ends the same way).
const WATER_COST = 20;
let WATER = null; function water() { if (!WATER) WATER = require('./water_zones'); return WATER; }
class Ctx {
  constructor(avoid, wet, from) {
    this.clear = new Map();
    // opts.avoid [{x,y,r}]: cells inside are walls (a spot a bot got stuck at); the ends' own spots are left out by the caller
    this.av = (avoid || []).map(o => ({ gx: GP.toGeoX(o.x), gy: GP.toGeoY(o.y), r: Math.max(1, Math.round((o.r || 150) / 16)) }));
    this.wet = wet > 0 ? wet : 0; this.ex = new Map(); this.exempt = new Set();
    if (this.wet && from && isFinite(from.z)) { const l = layerNear(GP.toGeoX(from.x), GP.toGeoY(from.y), from.z), z = water().deadlyAt(from.x, from.y, l ? l.h : from.z); if (z) this.exempt.add(z.name); }
  }
  /** Hive's extra cost of a node for the water zones (0 = dry), null = a deadly zone (never enter) */
  extra(n) {
    if (!this.wet) return 0;
    const k = nkey(n), c0 = this.ex.get(k); if (c0 !== undefined) return c0;
    const W = water(), x = GP.toWorldX(n.x), y = GP.toWorldY(n.y);
    let c = 0;
    for (const w of W.zonesAt(x, y)) {
      if (W.DEADLY[w.name] && !this.exempt.has(w.name) && n.h >= w.minZ - 64 && n.h < w.maxZ - 2) { c = null; break; }
      if (n.h >= w.minZ && n.h <= w.maxZ) c = this.wet;
    }
    this.ex.set(k, c); return c;
  }
  blocked(x, y) { for (const o of this.av) if (Math.hypot(x - o.gx, y - o.gy) <= o.r) return true; return false; }
  layer(gx, gy, z) { return layerNear(gx, gy, z); }
  /** cardinal step from a (its flags la): { n, f } or null */
  step(a, la, dx, dy) {
    if (!(la & flag(dx, dy))) return null;
    const l = layerNear(a.x + dx, a.y + dy, a.h);
    if (!l || Math.abs(l.h - a.h) > MAX_STEP || l.nswe === 0) return null;
    if (this.av.length && this.blocked(a.x + dx, a.y + dy)) return null;
    return { n: { x: a.x + dx, y: a.y + dy, h: l.h }, f: l.nswe };
  }
  neighbours(a, la) { const out = []; for (const [dx, dy] of DIRS) { const s = this.step(a, la, dx, dy); if (s) out.push(s); } return out; }
  dirStep(a, la, d) {
    const [dx, dy] = D8[d];
    if (d < 4) return this.step(a, la, dx, dy);
    const m1 = this.step(a, la, dx, 0), x = m1 && this.step(m1.n, m1.f, 0, dy);
    const m2 = this.step(a, la, 0, dy), y = m2 && this.step(m2.n, m2.f, dx, 0);
    return x && y ? x : null;
  }
  ray(n, la, d, cap) { let cur = n, f = la, k = 0; while (k < cap) { const s = this.dirStep(cur, f, d); if (!s) break; cur = s.n; f = s.f; k++; } return k; }
  /** cells (0..16) one can walk from n in every one of the 8 directions (a diagonal counts 1.4) */
  clearance(n, la) {
    const key = nkey(n), c0 = this.clear.get(key); if (c0 !== undefined) return c0;
    let best = CLEAR_CELLS * 10;
    for (let d = 0; d < 8; d++) {
      const w = d >= 4 ? 14 : 10; if (w > best) continue;
      best = Math.min(best, this.ray(n, la, d, Math.floor(best / w)) * w);
      if (best === 0) break;
    }
    const c = Math.floor(best / 10); this.clear.set(key, c); return c;
  }
  clearanceAt(n) { const c0 = this.clear.get(nkey(n)); if (c0 !== undefined) return c0; const l = this.layer(n.x, n.y, n.h); return l ? this.clearance(n, l.nswe) : 0; }
  /** the straight line a -> b cell by cell: the least clearance met (outside END_FREE of the ends; 16 when need is 0), or null = not walkable */
  lineRoom(a, b, need, ends) {
    let room = CLEAR_CELLS;
    const l0 = this.layer(a.x, a.y, a.h); if (!l0) return null;
    let limit = null;                                                   // Hive line_room: no cell dearer than the dearer end
    if (this.wet) { const ea = this.extra(a), eb = this.extra(b); if (ea === null || eb === null) return null; limit = Math.max(ea, eb); }
    let la = l0.nswe, cur = a;
    const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y), adx = Math.abs(b.x - a.x), ady = Math.abs(b.y - a.y);
    let err = adx - ady;
    while (cur.x !== b.x || cur.y !== b.y) {
      const e2 = 2 * err, sx = e2 > -ady ? dx : 0, sy = e2 < adx ? dy : 0;
      let nx;
      if (sx && sy) {
        const m1 = this.step(cur, la, sx, 0), a1 = m1 && this.step(m1.n, m1.f, 0, sy);
        const m2 = this.step(cur, la, 0, sy), a2 = m2 && this.step(m2.n, m2.f, sx, 0);
        nx = a1 && a2 ? a1 : null;
      } else nx = this.step(cur, la, sx, sy);
      if (!nx) return null;
      if (need > 0 && cheb(nx.n, ends[0]) > END_FREE && cheb(nx.n, ends[1]) > END_FREE) {
        room = Math.min(room, this.clearance(nx.n, nx.f));
        if (room < need) return null;
      }
      if (limit !== null) { const e = this.extra(nx.n); if (e === null || e > limit) return null; }
      if (sx) err -= ady;
      if (sy) err += adx;
      cur = nx.n; la = nx.f;
    }
    return Math.abs(cur.h - b.h) <= MAX_STEP ? room : null;
  }
  walkableClear(a, b, need, ends) { return this.lineRoom(a, b, need, ends) !== null; }
}

/** the search's extra cost of a cell with `room` cells to the nearest wall (a plain step is 10) */
function wallCost(room) { const near = Math.max(0, SLANT_ROOM - room); return CLEAR_COST * (CLEAR_CELLS - Math.min(room, CLEAR_CELLS)) + near * near; }
/** does the straight leg a -> last of run pass farther than FOLLOW_DEV from any cell of run? */
function strays(a, run) {
  const b = run[run.length - 1], lx = b.x - a.x, ly = b.y - a.y, len2 = lx * lx + ly * ly;
  if (!len2) return false;
  return run.some(c => { const cr = lx * (c.y - a.y) - ly * (c.x - a.x); return cr * cr > FOLLOW_DEV * FOLLOW_DEV * len2; });
}
/** the corner of an L from a to b whose legs keep `need` from walls; the roomier one */
function corner(cx, a, b, need, ends) {
  let best = null;
  for (const [x, y] of [[b.x, a.y], [a.x, b.y]]) {
    const l = cx.layer(x, y, a.h); if (!l) continue;
    const c = { x, y, h: l.h };
    if (l.nswe === 0 || !cx.walkableClear(a, c, need, ends) || !cx.walkableClear(c, b, need, ends)) continue;
    const room = cx.clearance(c, l.nswe);
    if (!best || room > best.room) best = { room, c };
  }
  return best ? best.c : null;
}
function legsRoom(cx, v, lo, hi, ends) {
  let room = CLEAR_CELLS;
  for (let k = lo; k < hi; k++) {
    const r = cx.lineRoom(v[k], v[k + 1], 1, ends); room = Math.min(room, r === null ? 0 : r);
    if (room === 0 && cx.lineRoom(v[k], v[k + 1], 0, ends) === null) return null;   // walkable with no room still counts; only a wall refuses
  }
  return room;
}
function snapLine(cx, v, ends, vertical) {
  const key = (n) => vertical ? n.x : n.y, last = v.length - 1;
  let s = 0;
  while (s < last) {
    let e = s;
    while (e < last && Math.abs(key(v[e + 1]) - key(v[s])) <= SNAP) e++;
    if (e > s && v.slice(s, e + 1).some(n => key(n) !== key(v[s]))) {
      const fixed = [0, last].filter(k => k >= s && k <= e).map(k => key(v[k]));
      let cands;
      if (!fixed.length) { let lo = Infinity, hi = -Infinity; for (let k = s; k <= e; k++) { lo = Math.min(lo, key(v[k])); hi = Math.max(hi, key(v[k])); } cands = []; for (let c = lo - SLANT_ROOM; c <= hi + SLANT_ROOM; c++) cands.push(c); }
      else cands = fixed.slice();
      cands = [...new Set(cands)].sort((p, q) => p - q);
      if (fixed.length < 2 || fixed[0] === fixed[1]) {
        const lo = Math.max(0, s - 1), hi = Math.min(e + 1, last);
        const b0 = legsRoom(cx, v, lo, hi, ends), before = b0 === null ? 0 : b0;
        let best = null;
        for (const c of cands) {
          const w = v.slice(lo, hi + 1).map(n => ({ ...n })); let ok = true;
          for (let i = 0; i < w.length; i++) {
            const k = lo + i, n = w[i];
            if (k < s || k > e || key(n) === c) continue;
            const x = vertical ? c : n.x, y = vertical ? n.y : c, l = cx.layer(x, y, n.h);
            if (l && l.nswe !== 0) w[i] = { x, y, h: l.h }; else ok = false;
          }
          if (!ok) continue;
          const r = legsRoom(cx, w, 0, w.length - 1, ends);
          if (r !== null && r >= before && (!best || r > best.r)) best = { r, w };
        }
        if (best) for (let i = 0; i < best.w.length; i++) v[lo + i] = best.w[i];
      }
    }
    s = Math.max(e, s + 1);
  }
}
function dropJogs(cx, v, ends) {
  let k = 1;
  while (k + 1 < v.length) {
    const a = v[k - 1], b = v[k], c = v[k + 1];
    const inline = (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y) || same(a, b);
    let drop = inline;
    if (!drop && (cheb(a, b) < MIN_LEG || cheb(b, c) < MIN_LEG)) {
      const room = (n) => cheb(n, ends[0]) <= END_FREE || cheb(n, ends[1]) <= END_FREE ? CLEAR_CELLS : cx.clearanceAt(n);
      let need = Math.min(room(a), room(b), room(c));
      if (Math.abs(a.x - c.x) >= MIN_LEG && Math.abs(a.y - c.y) >= MIN_LEG) need = Math.max(need, SLANT_ROOM);   // no slant cut close past a wall
      drop = cx.walkableClear(a, c, need, ends);
    }
    if (drop) { v.splice(k, 1); k = Math.max(1, k - 1); } else k++;
  }
}
function unslant(cx, v, ends) {
  let k = 0;
  while (k + 1 < v.length) {
    const a = v[k], b = v[k + 1];
    if (Math.abs(a.x - b.x) >= MIN_LEG && Math.abs(a.y - b.y) >= MIN_LEG && !cx.walkableClear(a, b, SLANT_ROOM, ends)) {
      const r = cx.lineRoom(a, b, 1, ends), c = corner(cx, a, b, r === null ? 0 : r, ends);
      if (c) v.splice(k + 1, 0, c);
    }
    k++;
  }
}
function tidy(cx, start, pts, ends) {
  const v = [start].concat(pts);
  dropJogs(cx, v, ends); snapLine(cx, v, ends, false); snapLine(cx, v, ends, true); dropJogs(cx, v, ends);
  unslant(cx, v, ends); dropJogs(cx, v, ends);
  v.shift(); return v;
}
/** MIDLINE smoothing: the waypoints after cells[0] */
function smooth(cx, cells) {
  const last = cells.length - 1, ends = [cells[0], cells[last]];
  const clear = cells.map(n => cheb(n, ends[0]) <= END_FREE || cheb(n, ends[1]) <= END_FREE ? CLEAR_CELLS : cx.clearanceAt(n));
  const out = []; let i = 0;
  while (i < last) {
    const need = []; let m = CLEAR_CELLS; for (let q = i; q <= last; q++) { m = Math.min(m, clear[q]); need.push(m); }
    const a = cells[i]; let j = last;
    while (j > i + 1 && !cx.walkableClear(a, cells[j], need[j - i], ends)) j--;
    if (!cx.walkableClear(a, cells[j], CLEAR_CELLS, ends)) while (j > i + 1 && strays(a, cells.slice(i, j + 1))) j--;
    const b = cells[j];
    if (Math.abs(a.x - b.x) >= MIN_LEG && Math.abs(a.y - b.y) >= MIN_LEG && !cx.walkableClear(a, b, CLEAR_CELLS, ends)) {
      const lo = Math.max(j - Math.floor((j - i) / 2), i + 1); let hit = null;
      for (let k = j; k >= lo && !hit; k--) {
        if (Math.abs(a.x - cells[k].x) < MIN_LEG || Math.abs(a.y - cells[k].y) < MIN_LEG) continue;
        const c = corner(cx, a, cells[k], need[k - i], ends); if (c) hit = { k, c };
      }
      if (hit) { out.push(hit.c); out.push(cells[hit.k]); i = hit.k; continue; }
    }
    out.push(b); i = j;
  }
  return tidy(cx, cells[0], out, ends);
}

// a min-heap of { f, g, n } ordered like Hive's BinaryHeap<Reverse<(f, g, Node{x, y, h})>>: f, then g, then x, y, h (the same route on ties)
const before = (a, b) => a.f !== b.f ? a.f < b.f : a.g !== b.g ? a.g < b.g : a.n.x !== b.n.x ? a.n.x < b.n.x : a.n.y !== b.n.y ? a.n.y < b.n.y : a.n.h < b.n.h;
class Heap {
  constructor() { this.a = []; }
  push(e) { const a = this.a; let i = a.length; a.push(e); while (i > 0) { const p = (i - 1) >> 1; if (!before(e, a[p])) break; a[i] = a[p]; i = p; } a[i] = e; }
  pop() { const a = this.a, top = a[0], last = a.pop(), n = a.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && before(a[c + 1], a[c])) c++; if (!before(a[c], last)) break; a[i] = a[c]; i = c; } a[i] = last; } return top; }
  get size() { return this.a.length; }
}

/** one boxed search -> { points, cells, expanded, reached } | null */
function searchInBox(cx, from, to, opt, allowNear, stat) {
  const sx = GP.toGeoX(from.x), sy = GP.toGeoY(from.y), gx = GP.toGeoX(to.x), gy = GP.toGeoY(to.y);
  const ls = cx.layer(sx, sy, from.z), lg = cx.layer(gx, gy, to.z == null ? from.z : to.z);
  if (!ls || !lg) return { points: [{ x: to.x, y: to.y, z: to.z == null ? from.z : to.z }], cells: 0, noGeo: true };   // no geodata: open ground
  const start = { x: sx, y: sy, h: ls.h }, goal = { x: gx, y: gy, h: lg.h };
  if (same(start, goal) || cx.walkableClear(start, goal, CLEAR_CELLS, [start, goal])) return { points: [{ x: to.x, y: to.y, z: lg.h }], cells: 1, straight: true };
  const minx = Math.min(sx, gx) - opt.margin, maxx = Math.max(sx, gx) + opt.margin, miny = Math.min(sy, gy) - opt.margin, maxy = Math.max(sy, gy) + opt.margin;
  const came = new Map(), open = new Heap();
  came.set(nkey(start), { p: null, g: 0, f: ls.nswe, n: start });
  open.push({ f: Math.floor(octile(start, goal) * 5 / 4), g: 0, n: start });   // weighted A* 1.25 in whole numbers, as Hive
  let found = null, expanded = 0, near = { h: octile(start, goal), n: start }, capped = false, clipped = false;
  while (open.size) {
    const top = open.pop(), a = top.n, ca = came.get(nkey(a));
    if (ca && ca.g < top.g) continue;                                  // superseded by a cheaper way to the same node
    if (a.x === goal.x && a.y === goal.y && Math.abs(a.h - goal.h) <= MAX_STEP) { found = a; break; }
    const h = octile(a, goal); if (h < near.h) near = { h, n: a };
    if (++expanded > opt.maxNodes) { capped = true; break; }
    for (const { n, f } of cx.neighbours(a, ca.f)) {
      if (n.x < minx || n.x > maxx || n.y < miny || n.y > maxy) { clipped = true; continue; }
      const extra = cx.extra(n); if (extra === null) continue;            // Hive nav.rs: `let Some(extra) = cx.extra(n) else { continue }`
      const ng = ca.g + 10 + extra + wallCost(cx.clearance(n, f)) + Math.floor(Math.abs(n.h - a.h) / 8);
      const k = nkey(n), o = came.get(k);
      if (!o || ng < o.g) { came.set(k, { p: a, g: ng, f, n }); open.push({ f: ng + Math.floor(octile(n, goal) * 5 / 4), g: ng, n }); }
    }
  }
  stat.expanded += expanded;
  const reached = !!found;
  // the whole box searched and the goal cell not in it (an NPC behind its counter, a spot in a rock): the closest cell now, when nothing was
  // cut off by the box, or the closest cell sees the goal
  const exhausted = !reached && !capped && !same(near.n, start) && (!clipped || GP.sight({ x: GP.toWorldX(near.n.x), y: GP.toWorldY(near.n.y), z: near.n.h }, to) !== false);
  let end = found;
  if (!end) { if ((allowNear || exhausted) && !same(near.n, start) && near.h <= NEAR_CELLS * 10) end = near.n; else return null; }
  const cells = [end]; let cur = end;
  while (!same(cur, start)) { cur = came.get(nkey(cur)).p; cells.push(cur); }
  cells.reverse();
  const pts = smooth(cx, cells);
  const out = pts.map(n => ({ x: GP.toWorldX(n.x), y: GP.toWorldY(n.y), z: n.h }));
  if (reached && out.length) out[out.length - 1] = { x: to.x, y: to.y, z: goal.h };
  const n = out.length;
  if (n >= 2) {   // NAVRULES: the first leg leaves exactly along where we stand, the last arrives exactly on the goal's line
    if (pts[0].x === start.x) out[0].x = from.x; else if (pts[0].y === start.y) out[0].y = from.y;
    if (reached) { if (pts[n - 2].x === goal.x) out[n - 2].x = to.x; else if (pts[n - 2].y === goal.y) out[n - 2].y = to.y; }
  }
  return { points: out, cells: cells.length, reached, near: !reached };
}
function findPathFrom(from, to, opt, stat) {
  const o = Object.assign({}, opt);
  for (let round = 0; round < 3; round++) {
    const r = searchInBox(new Ctx(opt.avoid, opt.water, from), from, to, o, round === 2, stat);
    if (r) return r;
    o.margin *= 4; o.maxNodes *= 2;
  }
  return null;
}
/** the nearest good cell when `from` stands in a bad one (no exit, or a pocket of < 48 reachable cells); null = fine / no geodata / none */
function stepOff(from) {
  const sx = GP.toGeoX(from.x), sy = GP.toGeoY(from.y), here = layerNear(sx, sy, from.z); if (!here) return null;
  const f0 = flood(from, POCKET_CELLS);
  if (here.nswe !== 0 && f0.n >= POCKET_CELLS) return null;
  const pk = f0.box;
  for (let r = 1; r <= STEP_OFF_CELLS; r++) {
    const ring = []; for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (Math.abs(dx) === r || Math.abs(dy) === r) ring.push([dx, dy]);
    ring.sort((p, q) => (p[0] * p[0] + p[1] * p[1]) - (q[0] * q[0] + q[1] * q[1]));
    for (const [dx, dy] of ring) {
      const cx = sx + dx, cy = sy + dy;
      if (cx >= pk[0] && cx <= pk[2] && cy >= pk[1] && cy <= pk[3]) continue;   // a cell of the pocket we stand in
      const l = layerNear(cx, cy, from.z); if (!l || l.nswe === 0 || Math.abs(l.h - from.z) > 4 * MAX_STEP) continue;
      const p = { x: GP.toWorldX(cx), y: GP.toWorldY(cy), z: l.h };
      if (flood(p, POCKET_CELLS).n >= POCKET_CELLS) return p;
    }
  }
  return null;
}
/** cells reachable from `from` (up to max) and their box [minx, miny, maxx, maxy] */
function flood(from, max) {
  const cx = new Ctx(), sx = GP.toGeoX(from.x), sy = GP.toGeoY(from.y), l = cx.layer(sx, sy, from.z);
  if (!l) return { n: 0, box: [0, 0, 0, 0] };
  const s = { x: sx, y: sy, h: l.h }, seen = new Set([nkey(s)]), q = [{ n: s, f: l.nswe }], box = [sx, sy, sx, sy];
  for (let qi = 0; qi < q.length && seen.size < max; qi++) {
    for (const { n, f } of cx.neighbours(q[qi].n, q[qi].f)) {
      const k = nkey(n); if (seen.has(k)) continue; seen.add(k);
      box[0] = Math.min(box[0], n.x); box[1] = Math.min(box[1], n.y); box[2] = Math.max(box[2], n.x); box[3] = Math.max(box[3], n.y);
      q.push({ n, f });
    }
  }
  return { n: seen.size, box };
}
// --- cache (party members plan the same legs; an unreachable goal is asked again and again) ---------------------------------------------
const CACHE = new Map(), CACHE_OK = 30000, CACHE_FAIL = 60000, CACHE_MAX = 4096;
function cacheKey(a, b, o) { return [GP.toGeoX(a.x) >> 1, GP.toGeoY(a.y) >> 1, Math.round(a.z) >> 5, GP.toGeoX(b.x), GP.toGeoY(b.y), b.z == null ? 'n' : Math.round(b.z) >> 5, o.maxNodes, o.margin, o.water, JSON.stringify(o.avoid || [])].join('|'); }
/**
 * a route a -> b ({x,y,z}; b.z may be null). opts: { maxNodes (400000), margin (cells, 160), avoid [{x,y,r}], water (extra cost per water cell,
 * default WATER_COST = Hive's AvoidCfg default 20; 0 / false = plain geodata like Hive's PathOptions::default(), deadly zones then not walls either), noCache }.
 * Returns { ok, points (start excluded, end included), cells, expanded, ms, lengthUnits, reason, nav: 'hive', near, stepOff }.
 */
function findPath(a, b, opts) {
  const t0 = Date.now(), o = { maxNodes: (opts && opts.maxNodes) || 400000, margin: (opts && opts.margin) || 160, avoid: (opts && opts.avoid) || [],
    water: opts && (opts.water === 0 || opts.water === false) ? 0 : (opts && opts.water > 0 ? Number(opts.water) : WATER_COST) };
  const k = cacheKey(a, b, o), hit = !(opts && opts.noCache) && CACHE.get(k);
  if (hit && Date.now() - hit.at < (hit.r.ok ? CACHE_OK : CACHE_FAIL)) return Object.assign({}, hit.r, { cached: true, ms: Date.now() - t0 });
  const stat = { expanded: 0 };
  let r = findPathFrom(a, b, o, stat), off = null;
  if (!r) { off = stepOff(a); if (off) { const r2 = findPathFrom(off, b, o, stat); if (r2) r = Object.assign(r2, { points: [off].concat(r2.points) }); } }
  let res;
  if (!r) res = { ok: false, nav: 'hive', points: [], reason: `no way (searched ${stat.expanded} cells)`, expanded: stat.expanded, ms: Date.now() - t0 };
  else {
    let len = 0, p = a; for (const q of r.points) { len += Math.hypot(q.x - p.x, q.y - p.y); p = q; }
    res = { ok: true, nav: 'hive', points: r.points, cells: r.cells, expanded: stat.expanded, ms: Date.now() - t0, lengthUnits: Math.round(len), near: !!r.near, stepOff: !!off };
  }
  if (CACHE.size >= CACHE_MAX) { const t = Date.now(); for (const [kk, v] of CACHE) if (t - v.at >= (v.r.ok ? CACHE_OK : CACHE_FAIL)) CACHE.delete(kk); if (CACHE.size >= CACHE_MAX) CACHE.clear(); }
  if (!(opts && opts.noCache)) CACHE.set(k, { at: Date.now(), r: res });
  return res;
}
/** CLEARLINE: may a straight walk a -> b be taken? the whole line keeps `need` cells from every wall (its first / last 3 cells excepted); no geodata = open */
function clearLine(a, b, need) {
  const cx = new Ctx(null, WATER_COST, a), sx = GP.toGeoX(a.x), sy = GP.toGeoY(a.y), gx = GP.toGeoX(b.x), gy = GP.toGeoY(b.y);
  const ls = cx.layer(sx, sy, a.z), lg = cx.layer(gx, gy, b.z == null ? a.z : b.z);
  if (!ls || !lg) return true;
  const s = { x: sx, y: sy, h: ls.h }, g = { x: gx, y: gy, h: lg.h };
  return same(s, g) || cx.walkableClear(s, g, need === undefined ? WALK_ROOM : need, [s, g]);
}
/** the first point to walk to on the way to b: b when the line keeps full room, else the first path point more than 40 away; b when no way */
function nextStep(a, b) {
  if (clearLine(a, b, CLEAR_CELLS)) return { x: b.x, y: b.y, z: b.z == null ? a.z : b.z };
  const r = findPath(a, b, { maxNodes: 60000, margin: 40 });
  const p = r.ok ? r.points.find(q => Math.hypot(q.x - a.x, q.y - a.y) > 40) : null;
  return p || { x: b.x, y: b.y, z: b.z == null ? a.z : b.z };
}
// --- line of sight (HIVESIGHT, walls.md R17) ---------------------------------------------------------------------------------------------
/** Hive targeting.rs line_of_sight, exactly: eye 40 at both ends, sampled per cell; a cell blocks when ALL its floors are more than 64 above
 *  the sight line (a wall / a ridge; a hill's crest or a slope's step does not). Missing regions are open. This is Hive's WALLTARGET gate. */
function lineOfSight(a, b) {
  const EYE = 40, BUMP = 64;
  const ax = GP.toGeoX(a.x), ay = GP.toGeoY(a.y), bx = GP.toGeoX(b.x), by = GP.toGeoY(b.y);
  // the ends stand on their floor (live the server's z IS the floor; a reported z off the floor - a stale / simulated height - must not
  // put the eye inside a hill): the floor nearest the given z, the given z where no geodata
  const fa = layerNear(ax, ay, a.z), bz0 = b.z == null ? a.z : b.z, fb = layerNear(bx, by, bz0);
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)), za = (fa ? fa.h : a.z) + EYE, zb = (fb ? fb.h : bz0) + EYE;
  for (let i = 1; i < n; i++) {
    const rnd = (v) => Math.sign(v) * Math.round(Math.abs(v));   // Rust f64::round: halves away from zero
    const t = i / n, gx = ax + rnd((bx - ax) * t), gy = ay + rnd((by - ay) * t), z = za + Math.trunc((zb - za) * t);
    const ls = GP.layers(gx, gy);
    if (ls && ls.length && ls.every(l => l.h > z + BUMP)) return false;
  }
  return true;
}
/** SwarmHive's sight (geopath.js: NSWE wall bits, a floor near the line) with Hive's eye-height rule where it is more correct: a cell with
 *  ONE floor that is not more than 64 above the eye line (eye 40) does not block (a caster shooting down a slope / over a crest); a thin
 *  NSWE wall, a wall cell and another floor (several layers far from the line) still block. Hive's line of sight refusing (a ridge / a roof
 *  over the eye line) = not seen, so canSee and the WALLTARGET gate always agree. null = no geodata. */
function sight(a, b) {
  // never "seen" where the brain host's wall gate (Hive's line of sight) would refuse the click: canSee and the gate always agree
  if (!lineOfSight(a, b)) return GP.sight(a, b) === null ? null : false;
  const old = GP.sight(a, b); if (old !== false) return old;          // what the old sight sees stays seen; only its refusals are looked at again
  const EYE = 40, BUMP = 64, DZ = 300;
  const sx = GP.toGeoX(a.x), sy = GP.toGeoY(a.y), gx2 = GP.toGeoX(b.x), gy2 = GP.toGeoY(b.y);
  const s = layerNear(sx, sy, a.z), g = layerNear(gx2, gy2, b.z == null ? a.z : b.z);
  if (!s || !g) return null;
  const step = (x, y, cur, dx, dy, zl) => {     // -> the floor entered, or null = blocked
    if (!(cur.nswe & flag(dx, dy))) return null;
    const nl = GP.layers(x + dx, y + dy); if (!nl || !nl.length) return null;
    let best = null, bd = Infinity; for (const l of nl) { const d = Math.abs(l.h - zl); if (d < bd) { bd = d; best = l; } }
    if (bd > DZ && !(nl.length === 1 && nl[0].h <= zl + EYE + BUMP)) return null;   // Hive: one floor, not a wall over the eye line = seen
    return best.nswe === 0 ? null : best;
  };
  const z0 = s.h, z1 = g.h, dx = Math.abs(gx2 - sx), dy = Math.abs(gy2 - sy), mx0 = sx < gx2 ? 1 : -1, my0 = sy < gy2 ? 1 : -1, n = Math.max(dx, dy) || 1;
  let x = sx, y = sy, cur = s, err = dx - dy, k = 0;
  while (x !== gx2 || y !== gy2) {
    const e2 = 2 * err; let mx = 0, my = 0;
    if (e2 > -dy) { err -= dy; mx = mx0; }
    if (e2 < dx) { err += dx; my = my0; }
    const zl = z0 + (z1 - z0) * Math.min(1, ++k / n);
    let nx;
    if (mx && my) { const p = step(x, y, cur, mx, 0, zl), q = p && step(x + mx, y, p, 0, my, zl); if (q) nx = q; else { const r = step(x, y, cur, 0, my, zl); nx = r && step(x, y + my, r, mx, 0, zl); } }
    else nx = step(x, y, cur, mx, my, zl);
    if (!nx) return false;
    x += mx; y += my; cur = nx;
  }
  return true;
}
module.exports = { findPath, nextStep, clearLine, stepOff, flood, lineOfSight, sight, wallCost, strays, MAX_STEP, CLEAR_CELLS, CLEAR_COST, SLANT_ROOM, MIN_LEG, WALK_ROOM, _cache: CACHE, _Ctx: Ctx };

if (require.main === module) {
  const v = process.argv.slice(2).map(Number);
  if (v.length < 6 || v.some(isNaN)) { console.log('usage: node hivenav.js x1 y1 z1 x2 y2 z2'); process.exit(1); }
  const r = findPath({ x: v[0], y: v[1], z: v[2] }, { x: v[3], y: v[4], z: v[5] });
  console.log(JSON.stringify(Object.assign({}, r, { points: r.points.length }), null, 0));
  if (r.ok) r.points.forEach(p => console.log(`  ${p.x},${p.y},${p.z}`));
}
