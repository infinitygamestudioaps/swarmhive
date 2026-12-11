// ONESKIN-2026-12-10 guard (pages.md DESIGN2026 D5): one token set, muted contrast, offline = dim values only, reduced motion, no side stripes.
//   node docs/plan/tools/test_oneskin.js        (live: mobile_check/oneskin_cdp.mjs)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..'), D = path.join(ROOT, 'Dashboard');
const rd = (f) => fs.readFileSync(path.join(D, f), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
const html = rd('index.html');
const L = (h) => { const c = h.replace('#', '').match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

// ---- tokens
const root = /:root \{[^}]*--muted: (#[0-9a-f]{6})[^}]*\}/i.exec(html);
t('one palette in index.html :root (ink, muted, gold, line, ok, warn, bad, run) + radius tokens --r-s / --r-m', !!root && /--r-s: 3px; --r-m: 6px;/.test(html) && ['--ink', '--gold', '--line2', '--ok', '--warn', '--bad', '--run'].every(k => html.includes(k + ': #')));
const muted = root ? root[1] : '#000000';
// surfaces muted text sits on: window, box, button face, lit tab, warning bar
const surfaces = { window: '#101718', box: '#0a0f10', button: '#2b271f', litTab: '#3a3428', warnBar: '#2a2312' };
const worst = Math.min(...Object.values(surfaces).map(s => cr(muted, s)));
t(`muted ${muted} >= 4.5:1 on every surface (worst ${worst.toFixed(2)})`, worst >= 4.5);
t('the old muted #8e8879 is gone everywhere', fs.readdirSync(D).filter(f => /\.(css|js|html)$/.test(f)).every(f => !rd(f).includes('#8e8879')));
const ST = require(path.join(__dirname, 'skin_tokens.js'));
let leftC = 0, leftR = 0; ST.FILES().forEach(f => { const r = f === 'index.html' ? ST.mapStyles(rd(f)) : ST.map(rd(f)); leftC += r.colors; leftR += r.radii; });
t('no module writes a palette colour by hand (skin_tokens.js finds 0 to map)', leftC === 0);
t('every 2-10 px corner uses --r-s / --r-m (skin_tokens.js finds 0 radii)', leftR === 0);
t('skin_tokens.js: a token colour maps, a var() fallback and a canvas colour in a script stay', ST.map('.a{color:#d9cfb6;border:1px solid var(--x, #d9cfb6)}').text === '.a{color:var(--ink, #d9cfb6);border:1px solid var(--x, #d9cfb6)}' && ST.mapStyles('<script>c.fill = { fill: "#e3c27a" }</script>').colors === 0);

// ---- contrast spots from the critique
t('placeholders in the muted token, full opacity', /::placeholder \{ color: var\(--muted\); opacity: 1; \}/.test(html));
t('empty gear slot label in the muted token (was #5b5546, 2.5:1)', /\.cp-slot \.lbl \{[^}]*color: var\(--muted\)/.test(rd('charpage.css')));

// ---- offline dims values only
t('offline member row: only bars / exp / adena / ETA dim, never the whole row', /\.mem2\.stale :is\(\.bars, \.xp, \.ad, \.eta\) \{ opacity: \.45/.test(html) && !/\.mem2\.stale \{ opacity/.test(html) && !/\.mem\.stale \{ opacity/.test(html));
t('offline party chip on the character page: muted + dashed, not faded', /\.cp-peer\.stale \{ color: var\(--muted\); border-style: dashed; \}/.test(rd('charpage.css')) && !/\.cp-peer\.stale \{ opacity/.test(rd('charpage.css')));

// ---- motion
t('reduce motion stops every animation and transition on every page (global rule, events still fire)', /@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation-duration: \.01ms !important; animation-iteration-count: 1 !important;[^}]*transition-duration: \.01ms !important/.test(html));

// ---- stripes
const NS = require(path.join(__dirname, 'no_stripes.js'));
const left = NS.FILES().flatMap(f => NS.stripes(rd(f)).map(s => f + ': ' + s));
t('no coloured side-stripe borders anywhere (' + left.length + ' left' + (left.length ? ': ' + left.slice(0, 3).join(' | ') : '') + ')', left.length === 0);
t('no_stripes.js keeps the colour on a full border / ring', NS.fix('.a{border-left: 3px solid var(--bad); box-shadow: inset 3px 0 0 #fff}').text === '.a{border: 1px solid var(--bad); box-shadow: inset 0 0 0 1px #fff}');
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
