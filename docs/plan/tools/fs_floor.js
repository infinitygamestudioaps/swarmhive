// FSFLOOR-2026-12-10 (pages.md DESIGN2026 D2 PHONEFIRST, critique F22 "11 px meta"): every hard-coded font size below 13 px in the
// dashboard's stylesheets / page modules becomes max(<size>, var(--fs-floor, 0px)). --fs-floor is 0 on a computer (nothing changes) and
// 13px on a phone (index.html PHONEFIRST block), so no text on a phone is smaller than 13 px. Idempotent: an already wrapped size is skipped.
//   node docs/plan/tools/fs_floor.js          (dry run: counts per file)
//   node docs/plan/tools/fs_floor.js --apply
'use strict';
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', '..', '..', 'Dashboard');
const apply = process.argv.includes('--apply');
// "font-size: 11px" / "font-size:10.5px" not already inside max( ... ); px values 1-12
const RE = /font-size:(\s*)((?:[1-9]|1[0-2])(?:\.\d+)?px)(?!\s*,\s*var\(--fs-floor)/g;
let total = 0;
for (const f of fs.readdirSync(DIR)) {
  if (!/\.(css|js|html)$/.test(f) || f === 'phonebar.css') continue;
  const p = path.join(DIR, f), src = fs.readFileSync(p, 'utf8');
  let n = 0;
  const out = src.replace(RE, (m, sp, v, off) => {
    const before = src.slice(Math.max(0, off - 12), off);
    if (/max\(\s*$/.test(before)) return m;   // already max(...)
    n++; return `font-size:${sp}max(${v}, var(--fs-floor, 0px))`;
  });
  if (!n) continue;
  total += n; console.log(`${String(n).padStart(4)}  ${f}`);
  if (apply) fs.writeFileSync(p, out);
}
console.log(`${total} font sizes ${apply ? 'wrapped' : 'would be wrapped (dry run; --apply writes)'}`);
