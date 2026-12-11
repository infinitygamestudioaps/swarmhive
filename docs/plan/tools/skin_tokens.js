// ONESKIN-2026-12-10 (pages.md DESIGN2026 D5, critique F16 "three visual languages"): ONE token set from the L2 skin.
// The palette lives in index.html :root (--bg --ink --muted --gold --line --line2 --ok --warn --bad --run --win --box) plus the radius tokens
// --r-s / --r-m (added for D5). This tool maps BARE colours that equal (or nearly equal) a token to var(--token) and bare radii to the
// radius tokens, so the modules stop carrying their own palette. Colours inside var(--x, #fallback) are left alone.
//   node docs/plan/tools/skin_tokens.js            dry run: per file, how many bare colours / radii would map
//   node docs/plan/tools/skin_tokens.js --apply    writes
//   node docs/plan/tools/skin_tokens.js --report   bare colours left per file (the guard test's number)
'use strict';
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', '..', '..', 'Dashboard');
// PURE-BEGIN
const TOKENS = { ink: 'd9cfb6', muted: 'a39d8c', gold: 'e3c27a', line: '3b382f', line2: '575141', ok: '86cf6e', warn: 'e9b949', bad: 'ec6a55', run: '7fb6e8' };
const rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2); };
/** a bare hex -> the token it stands for (distance <= 10 = the same colour to the eye), else null */
function tokenFor(hex) {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null;
  let best = null, bd = 1e9; for (const [k, v] of Object.entries(TOKENS)) { const d = dist(hex, v); if (d < bd) { bd = d; best = k; } }
  return bd <= 10 ? best : null;
}
/** CSS text -> { text, colors, radii }: bare token colours -> var(--token, #hex); border-radius 2-4px -> var(--r-s), 5-10px -> var(--r-m) */
function map(css) {
  let colors = 0, radii = 0;
  // skip var(...) fallbacks: walk the text, leave anything inside var( ) as is
  let out = '', i = 0;
  while (i < css.length) {
    const v = css.indexOf('var(', i);
    const chunk = v < 0 ? css.slice(i) : css.slice(i, v);
    out += chunk.replace(/(color|background|background-color|border(?:-[a-z]+)?|fill|stroke|outline(?:-color)?)(\s*:\s*[^;{}]*?)(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b)/g, (m, prop, mid, hex) => {
      const t = tokenFor(hex); if (!t) return m; colors++; return prop + mid + 'var(--' + t + ', ' + hex + ')';
    }).replace(/border-radius:\s*([2-9]|10)px(\s*[;}])/g, (m, n, end) => { radii++; return 'border-radius: var(' + (+n <= 4 ? '--r-s' : '--r-m') + ')' + end; });
    if (v < 0) break;
    let depth = 0, j = v;   // copy the whole var(...) untouched
    for (; j < css.length; j++) { if (css[j] === '(') depth++; else if (css[j] === ')') { depth--; if (!depth) { j++; break; } } }
    out += css.slice(v, j); i = j;
  }
  return { text: out, colors, radii };
}
/** bare hex colours left outside var() fallbacks */
function bare(css) { return (css.replace(/var\((?:[^()]|\([^()]*\))*\)/g, '').match(/#[0-9a-fA-F]{6}\b/g) || []).length; }
/** index.html: only inside its <style> blocks (its scripts hold canvas / SVG colours that must stay plain hex) */
function mapStyles(html) {
  let colors = 0, radii = 0;
  const text = html.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, a, css, b) => { const r = map(css); colors += r.colors; radii += r.radii; return a + r.text + b; });
  return { text, colors, radii };
}
// PURE-END
const FILES = () => fs.readdirSync(D).filter(f => /\.css$/.test(f)).concat(['index.html']);
if (require.main === module) {
  const apply = process.argv.includes('--apply'), report = process.argv.includes('--report'); let C = 0, R = 0;
  for (const f of FILES()) {
    const p = path.join(D, f), src = fs.readFileSync(p, 'utf8');
    if (report) { const b = bare(src); if (b) console.log(String(b).padStart(4) + '  ' + f); C += b; continue; }
    const r = f === 'index.html' ? mapStyles(src) : map(src); if (!r.colors && !r.radii) continue; C += r.colors; R += r.radii;
    console.log(String(r.colors).padStart(4) + ' colours ' + String(r.radii).padStart(3) + ' radii  ' + f);
    if (apply) fs.writeFileSync(p, r.text);
  }
  console.log(report ? C + ' bare colours left' : (apply ? 'mapped ' : 'would map ') + C + ' colours, ' + R + ' radii');
}
module.exports = { TOKENS, tokenFor, map, mapStyles, bare, FILES, D };
