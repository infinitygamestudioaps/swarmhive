// REQUIREMENTS COVERAGE (owner 2026-12-10: "make sure you have created the kravspecification for the entire application and always follow this").
// Checks the specification itself, not the bots:
//   1. every docs/requirements/*.md is listed in docs/requirements/README.md (the way in)
//   2. every dashboard page route in Dashboard/index.html has a section in pages.md
//   3. every "Status: OPEN (WORKPLAN <id>)" rule names a work-plan id that docs/plan/WORKPLAN.md has
//   4. every "Status: DONE [T: file]" names test files that exist
//   5. every Status line is OPEN, DONE or PROCESS
//   node docs/plan/tools/test_requirements_coverage.js     (exit 0 = ok)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const DIR = path.join(ROOT, 'docs', 'requirements');
let fails = 0;
const fail = m => { fails++; console.log('FAIL ' + m); };
const ok = m => console.log('ok   ' + m);
// PKGSKIP-2026-12-11: the public package ships without docs/requirements (the owner's specification, like test_pages_req.js) and without
// docs/plan/WORKPLAN.md -> skipped there. Only a MISSING folder skips: a folder without README.md still fails below.
if (!fs.existsSync(DIR)) { console.log('skipped: needs docs/requirements (the public package ships without the owner specification)'); process.exit(0); }

const readme = fs.readFileSync(path.join(DIR, 'README.md'), 'utf8');
const mds = fs.readdirSync(DIR).filter(f => /\.md$/i.test(f) && !/^readme\.md$/i.test(f));
const unlisted = mds.filter(f => !readme.includes('`' + f + '`'));
unlisted.length ? unlisted.forEach(f => fail(`${f} is not listed in README.md`)) : ok(`all ${mds.length} area files are listed in README.md`);

const pages = fs.readFileSync(path.join(DIR, 'pages.md'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8');
const routes = [...new Set([...html.matchAll(/href="(#\/[a-z0-9]+)/g)].map(m => m[1]))];
const noSection = routes.filter(r => !new RegExp(r.replace(/[#/]/g, c => '\\' + c) + '\\b').test(pages));
noSection.length ? noSection.forEach(r => fail(`dashboard route ${r} has no section in pages.md`)) : ok(`all ${routes.length} dashboard routes have a pages.md section`);

const wpFile = path.join(ROOT, 'docs', 'plan', 'WORKPLAN.md');
const workplan = fs.existsSync(wpFile) ? fs.readFileSync(wpFile, 'utf8') : '';
if (!workplan) fail('docs/plan/WORKPLAN.md is missing');
let open = 0, done = 0, proc = 0;
for (const f of mds) {
  const lines = fs.readFileSync(path.join(DIR, f), 'utf8').split(/\r?\n/);
  lines.forEach((l, i) => {
    const m = l.match(/^\s*-\s*Status:\s*(\w+)(.*)$/);
    if (!m) return;
    const where = `${f}:${i + 1}`;
    if (m[1] === 'OPEN') {
      open++;
      const id = (m[2].match(/WORKPLAN\s+(P\d+\.\d+)/) || [])[1];
      if (!id) fail(`${where} OPEN without a WORKPLAN id`);
      else if (!new RegExp('\\b' + id.replace('.', '\\.') + '\\b').test(workplan)) fail(`${where} names ${id}, which WORKPLAN.md does not have`);
    } else if (m[1] === 'DONE') {
      done++;
      const t = (m[2].match(/\[T:\s*([^\]]+)\]/) || [])[1];
      if (!t) fail(`${where} DONE without [T: test file]`);
      else t.split(',').map(s => s.trim()).filter(Boolean).forEach(tf => { if (!fs.existsSync(path.join(ROOT, tf))) fail(`${where} test ${tf} does not exist`); });
    } else if (m[1] === 'PROCESS') proc++;
    else fail(`${where} unknown status ${m[1]} (OPEN, DONE or PROCESS)`);
  });
}
ok(`status lines: ${open} open, ${done} done, ${proc} process`);
console.log(fails ? `\n${fails} problem(s)` : '\nREQUIREMENTS COVERAGE OK');
process.exit(fails ? 1 : 0);
