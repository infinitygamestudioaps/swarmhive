// PHONEFIRST-2026-12-10 guard (pages.md DESIGN2026 D2): the phone-first rules stay in the code.
// Static checks on the files + the font floor tool (no browser; the live 390 px check is mobile_check/phonefirst_cdp.mjs).
//   node docs/plan/tools/test_phonefirst.js
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const D = path.join(__dirname, '..', '..', '..', 'Dashboard');
const rd = (f) => fs.readFileSync(path.join(D, f), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const html = rd('index.html'), css = rd('phonebar.css'), js = rd('phonebar.js'), ps = rd('partysettings.js'), kit = rd('ui_kit.css'),
  cpc = rd('charpage.css'), gear = rd('gearpage.css'), srv = rd('server.js');

// ---- banner: one line, names + why behind one fold
const rb = html.slice(html.indexOf('function renderBrake('), html.indexOf('function renderFull('));
t('banner: names inline only up to 3', /inline = names\.length <= 3/.test(rb));
t('banner: names / why / history behind ONE "Who and why" fold', /details class="bk-more"/.test(rb) && /Who and why/.test(rb) && !/<details class="bk-h">/.test(rb));
t('banner: the fold stays open across refreshes', /wasOpen/.test(rb));
t('banner: no thick side stripe on .brakebar', !/\.brakebar \{[^}]*border-left-width/.test(html));

// ---- bottom bar
t('server serves /phonebar.js and /phonebar.css without the key', /'\/phonebar\.js'/.test(srv) && /'\/phonebar\.css'/.test(srv));
t('index.html loads phonebar.css + phonebar.js', /href="\/phonebar\.css"/.test(html) && /src="\/phonebar\.js"/.test(html));
const items = (js.match(/key: '(\w+)'/g) || []).map(s => s.slice(6, -1));
t('bottom bar = Overview · Parties · Find · Commands · More (in that order)', items.join(',') === 'overview,parties,find,cmd,more');
t('Find opens the character finder, Commands the command center', /CharFind\.open\(\)/.test(js) && /CmdCenter\.open\(\)/.test(js));
t('More sheet = every tab-grid button (copied from #tabs)', /querySelectorAll\('button\[data-tab\]'\)/.test(js));
t('More sheet closes on Esc / Back / page change', /key === 'Escape'/.test(js) && /popstate/.test(js) && /hashchange/.test(js) && /pushState\(\{ pmSheet/.test(js));
t('a character page lights Find', /t === 'char' \? 'find'/.test(js));
t('bar shown only at <= 760 px; tab grid hidden there', /@media \(max-width: 760px\)[\s\S]*#tabs \{ display: none !important/.test(css) && /^#phoneBar, #phoneMore \{ display: none; \}/m.test(css));
t('bar buttons >= 44 px (52) and the sheet buttons >= 44 px', /#phoneBar button \{[^}]*min-height: 52px/.test(css) && /\.pm-grid button \{[^}]*min-height: 48px/.test(css));
t('bar uses the game skin (Windows_DF_Large_Bg) and the safe area', /Windows_DF_Large_Bg/.test(css) && /safe-area-inset-bottom/.test(css));
t('reduced motion: the sheet animation only with no-preference', /prefers-reduced-motion: no-preference/.test(css) && !/animation:[^;]*;[^}]*\}\s*$/.test(css.split('prefers-reduced-motion')[0]));

// ---- sizes
const pf = html.slice(html.indexOf('/* PHONEFIRST-2026-12-10'), html.indexOf('</style>', html.indexOf('/* PHONEFIRST-2026-12-10')));
t('phone: body 15 px, mini / cap 13 px, font floor 13 px (index.html)', /--fs-mini: 13px; --fs-cap: 13px; --fs-body: 15px/.test(pf) && /--fs-floor: 13px/.test(pf));
t('phone: ui_kit.css :root:root says the same (it outranks index.html)', /:root:root \{ --fs-mini: 13px; --fs-cap: 13px; --fs-body: 15px[^}]*--fs-floor: 13px/.test(kit));
t('phone: buttons / fields / menus min-height 44 px !important', /min-height: 44px !important/.test(pf) && /main button, main \.btn, main select/.test(pf));
t('phone: the tab grid hidden in index.html too (no flash before phonebar.css)', /#tabs \{ display: none !important; \}/.test(pf));
let floorOut = '';
try { floorOut = cp.execFileSync(process.execPath, [path.join(__dirname, 'fs_floor.js')], { encoding: 'utf8', windowsHide: true }); } catch (e) { floorOut = String(e.stdout || e); }
t('no hard-coded font size below 13 px left unwrapped (fs_floor.js dry run = 0)', /^0 font sizes would be wrapped/m.test(floorOut));
t('desktop unchanged: the floor defaults to 0px', !/--fs-floor: 13px/.test(html.slice(0, html.indexOf('/* PHONEFIRST-2026-12-10'))));

// ---- character page, party card, gear, ghosts
t('#/char: header + run switch row may shrink and wrap (NOCLIP)', /NOCLIP-2026-12-10/.test(cpc) && /\.cp-acts \.runc, \.cp-acts \.rcwrap \{ display: flex; flex-wrap: wrap/.test(cpc) && /min-width: 0; max-width: 100%/.test(cpc));
t('party card: the runner button takes a full row on a phone', /\.whead\.phead > \.act > \.rcwrap \{ grid-column: 1 \/ -1; \}/.test(html));
t('#/gear: the grade bar fades at the edge + snaps (GRADEFADE)', /GRADEFADE-2026-12-10/.test(gear) && /mask-image: linear-gradient/.test(gear) && /scroll-snap-type: x/.test(gear));
t('ghost slots: computer screen only (hidden at <= 760 px)', /@media \(max-width: 760px\) \{ \.members > \.mem2\.ghost \{ display: none !important; \} \}/.test(html));

// ---- Settings popup
t('Settings popup: Esc anywhere closes it (document listener, dialog on top first)', /document\.addEventListener\('keydown'[\s\S]{0,200}e\.key !== 'Escape' \|\| !PS\.open/.test(ps) && /\.uid-ov:not\(\[hidden\]\)/.test(ps));
t('Settings popup: Back closes it (history marker on open, popstate)', /pushState\(\{ psPopup: 1 \}/.test(ps) && /addEventListener\('popstate'[\s\S]{0,120}close\(\)/.test(ps));
t('Settings popup: a page change closes it', /addEventListener\('hashchange', \(\) => \{ if \(PS\.open\) close\(\); \}\)/.test(ps));
t('Settings popup: closing drops its own history marker', /history\.state && history\.state\.psPopup\) \{ PS\.popping = true; history\.back\(\)/.test(ps));
t('Settings popup: unsaved changes still ask first (close() keeps its confirm)', /Close without saving\?/.test(ps));

// ---- the syntax of the new / changed scripts
for (const f of ['phonebar.js', 'partysettings.js']) {
  let ok = true; try { cp.execFileSync(process.execPath, ['--check', path.join(D, f)], { stdio: 'pipe', windowsHide: true }); } catch (e) { ok = false; }
  t(f + ' parses', ok);
}
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
