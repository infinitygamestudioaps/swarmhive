// PAGEHELP-2026-12-10 (pages.md DESIGN2026 D4 NAVWORDS, critique F20: "hover-only tooltips, no help on touch"): GET /api/pagehelp ->
// { pages: { <route word>: { title, purpose } } } read from docs/requirements/pages.md: every "## #/<route> ... — <title>" section and its
// **Purpose:** paragraph. The page's "?" button (Dashboard/pagehelp.js) shows it. Read-only; re-read when pages.md changes.
'use strict';
const fs = require('fs'), path = require('path');

// PAGEHELP-PURE-BEGIN
/** pages.md text -> { route: { title, purpose } }; route = the first word after "#/" ("parties", "char", "overview" ...) */
function parsePages(md) {
  const out = {}, lines = String(md || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const h = /^## (#\/.*)$/.exec(lines[i]); if (!h) continue;
    const head = h[1], title = (head.split(/\s+—\s+/)[1] || '').replace(/\s*\(file:.*$/, '').trim();
    let purpose = '';
    for (let j = i + 1; j < lines.length && !/^## /.test(lines[j]); j++) {
      const m = /^\*\*Purpose:\*\*\s*(.*)$/.exec(lines[j]); if (!m) continue;
      purpose = m[1];
      for (let k = j + 1; k < lines.length && lines[k].trim() && !/^\*\*|^#|^- /.test(lines[k]); k++) purpose += ' ' + lines[k].trim();
      break;
    }
    if (!purpose) continue;
    purpose = purpose.replace(/`([^`]*)`/g, '$1').replace(/\s*\((?:owner|user|tester|testers)\b[^()]*?(?:"[^"]*"[^()]*?)*\)/gi, '').replace(/\s+/g, ' ').replace(/\s+([.,;])/g, '$1').trim();
    // plain words only: parentheses / sentences with file names, APIs or internal names are left out (they stay in pages.md)
    const TECH = /\b(?!swarm\.js\b)\w+\.js\b|\.json\b|->|\/api\/|_api\b|CLAUDE\.md|swarm_state|same quote/i;
    if (/^(owner|user|tester|testers)\b[^:]*:\s*"/i.test(purpose)) continue;   // a quote, not a description: the page's tab tooltip is used instead
    purpose = purpose.replace(/\s*\([^()]*\)/g, (m) => TECH.test(m) ? '' : m);
    const sent = purpose.split(/(?<=[.!?])\s+(?=[A-Z#"])/).filter(s => !TECH.test(s) && !/^API\b/.test(s));
    purpose = sent.join(' ').replace(/#\/[a-z0-9]+(?:\/<[^>]+>)?/gi, 'this page').trim(); if (!purpose) continue;
    purpose = purpose.charAt(0).toUpperCase() + purpose.slice(1);
    const routes = (head.split(/\s+—\s+/)[0].match(/#\/([a-z0-9]+)/gi) || []).map(r => r.slice(2).toLowerCase());
    routes.forEach(r => { if (!out[r]) out[r] = { title, purpose }; });
  }
  return out;
}
// PAGEHELP-PURE-END

let cache = null, cacheMtime = 0;
async function handle(req, res, url, ctx) {
  if (url.pathname !== '/api/pagehelp' || req.method !== 'GET') return false;
  const f = path.join(ctx.ROOT, 'docs', 'requirements', 'pages.md');
  try {
    const st = fs.statSync(f);
    if (!cache || st.mtimeMs !== cacheMtime) { cache = parsePages(fs.readFileSync(f, 'utf8')); cacheMtime = st.mtimeMs; }
    ctx.json(res, 200, { pages: cache });
  } catch (e) { ctx.json(res, 200, { pages: {}, error: 'pages.md not readable' }); }
  return true;
}
module.exports = { handle, parsePages };
