// ONESKIN-2026-12-10 (pages.md DESIGN2026 D5, impeccable craft floor: no coloured side-stripe borders): turns every side stripe in the dashboard
// styles into a full 1 px border / ring in the same colour, so the status colour stays but frames the whole box.
//   border-left: 3px solid C        -> border: 1px solid C
//   border-left-width: 4px          -> border-left-width: 1px
//   box-shadow: inset 3px 0 0 C     -> box-shadow: inset 0 0 0 1px C
//   border-left-color: C            -> border-color: C      (the variants of a stripe)
//   node docs/plan/tools/no_stripes.js            dry run (counts per file)
//   node docs/plan/tools/no_stripes.js --apply    writes the files
'use strict';
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', '..', '..', 'Dashboard');
const COLOR = '((?:var|rgba?|hsla?)\\((?:[^()]|\\([^()]*\\))*\\)|#[0-9a-fA-F]{3,8}|transparent|currentColor|[a-z]+)';
const RULES = [
  { re: new RegExp('border-left:\\s*[2-9]px\\s+solid\\s+' + COLOR, 'g'), to: 'border: 1px solid $1' },
  { re: /border-left-width:\s*[2-9]px/g, to: 'border-left-width: 1px' },
  { re: new RegExp('box-shadow:\\s*inset\\s+[2-9]px\\s+0\\s+0\\s+' + COLOR, 'g'), to: 'box-shadow: inset 0 0 0 1px $1' },
  { re: /border-left-color:/g, to: 'border-color:' },
];
/** css/js/html text -> { text, n } with every stripe rewritten */
function fix(text) { let n = 0; for (const r of RULES) text = text.replace(r.re, (...m) => { n++; return r.to.replace('$1', m[1]); }); return { text, n }; }
/** the stripes still in a text (for the guard test) */
function stripes(text) {
  return (text.match(/border-left:\s*[2-9]px\s+solid|border-left-width:\s*[2-9]px|box-shadow:\s*inset\s+[2-9]px\s+0\s+0\s|border-left-color:/g) || []);
}
const FILES = () => fs.readdirSync(D).filter(f => /\.css$/.test(f)).concat(['index.html', 'orders.js', 'respanel.js']);
if (require.main === module) {
  const apply = process.argv.includes('--apply'); let all = 0;
  for (const f of FILES()) {
    const p = path.join(D, f), src = fs.readFileSync(p, 'utf8'), r = fix(src);
    if (!r.n) continue; all += r.n; console.log(String(r.n).padStart(3) + '  ' + f);
    if (apply) fs.writeFileSync(p, r.text);
  }
  console.log((apply ? 'rewrote ' : 'would rewrite ') + all + ' stripe declarations');
}
module.exports = { fix, stripes, FILES, D };
