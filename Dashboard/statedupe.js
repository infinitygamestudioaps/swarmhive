// PARTIESPERF2-2026-12-16 (WORKPLAN P7.13; LuckyStrikz / Grigory: "the Parties page freezes", /api/state = 280 KB on every call, event loop > 1 s in
// 531 of 1279 minutes): the characters of one clan all carry the SAME big sub-objects (clanInfo with the whole member list, the priority table,
// the skill lists ...) - 37 % of the bytes of /api/state were exact repeats. dedupe() sends every repeated value ONCE: each copy becomes
// { _dup: n } and `dups[n]` holds the shared value. hydrate() (a 1:1 copy lives in Dashboard/index.html, STATEDUPE-UI) puts the shared object back,
// so every page reads exactly the same fields as before: NOTHING is dropped (owner rule: redesigns keep all data).
// Only /api/state?dedupe=1 (the main page) gets the short form; every other reader (tools, tests, small pages) still gets the full copy.
// Pure: no host calls (docs/plan/tools/test_parties_perf.js).
'use strict';
const MIN = 600;   // a value shorter than this (as JSON) is not worth a reference
const big = (v) => v && typeof v === 'object';

/** chars [] -> { chars: [...copies with { _dup } references], dups: [shared values], saved: bytes } (the input is never changed) */
function dedupe(chars) {
  const list = Array.isArray(chars) ? chars : [];
  const str = new Map();                                            // value -> its JSON (computed once)
  const js = (v) => { let s = str.get(v); if (s === undefined) { s = JSON.stringify(v); str.set(v, s); } return s; };
  const count = new Map();                                          // JSON -> how many times it occurs (whole values and children)
  const bump = (v) => { if (!big(v)) return ''; const s = js(v); if (s.length >= MIN) count.set(s, (count.get(s) || 0) + 1); return s; };
  list.forEach(c => { if (!big(c)) return; Object.keys(c).forEach(k => { const s = bump(c[k]); if (s.length >= MIN && !Array.isArray(c[k])) Object.keys(c[k]).forEach(k2 => bump(c[k][k2])); }); });
  const idx = new Map(), dups = []; let saved = 0;
  const ref = (v) => {                                              // a repeated value -> its reference (registered on first use)
    if (!big(v)) return v;
    const s = js(v); if (s.length < MIN || (count.get(s) || 0) < 2) return v;
    let n = idx.get(s); if (n === undefined) { n = dups.length; dups.push(v); idx.set(s, n); } else saved += s.length;
    return { _dup: n };
  };
  const out = list.map(c => {
    if (!big(c)) return c;
    const o = {};
    Object.keys(c).forEach(k => {
      const v = c[k], r = ref(v);
      if (r !== v) { o[k] = r; return; }
      if (big(v) && !Array.isArray(v) && js(v).length >= MIN) { const w = {}; Object.keys(v).forEach(k2 => { w[k2] = ref(v[k2]); }); o[k] = w; }   // not a whole repeat: its big children may be
      else o[k] = v;
    });
    return o;
  });
  return { chars: out, dups, saved };
}
/** the reverse: S = { chars, dups } -> S with every { _dup: n } replaced by dups[n] (in place, shared objects) */
function hydrate(S) {
  if (!S || !Array.isArray(S.dups)) return S;
  const D = S.dups, isRef = (v) => v && typeof v === 'object' && !Array.isArray(v) && typeof v._dup === 'number' && Object.keys(v).length === 1;
  (S.chars || []).forEach(c => {
    if (!c || typeof c !== 'object') return;
    Object.keys(c).forEach(k => {
      const v = c[k];
      if (isRef(v)) { c[k] = D[v._dup]; return; }
      if (v && typeof v === 'object' && !Array.isArray(v)) Object.keys(v).forEach(k2 => { if (isRef(v[k2])) v[k2] = D[v[k2]._dup]; });
    });
  });
  delete S.dups;
  return S;
}
module.exports = { dedupe, hydrate, MIN };
