// NAVWORDS-2026-12-10 guard (pages.md DESIGN2026 D4): tab groups, unambiguous names, entity decoding, human durations / Advanced-only ids,
// the "? About this page" help from pages.md.   node docs/plan/tools/test_navwords.js   (live: mobile_check/navwords_cdp.mjs)
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..'), D = path.join(ROOT, 'Dashboard');
const rd = (f) => fs.readFileSync(path.join(D, f), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };
const html = rd('index.html'), srv = rd('server.js'), pb = rd('phonebar.js'), cp = rd('charpage.js'), ps = rd('partystatus.js'), od = rd('orders.js');

// ---- groups
const NG = require(path.join(D, 'navgroups.js'));
const navIds = (html.slice(html.indexOf('<nav id="tabs">'), html.indexOf('</nav>', html.indexOf('<nav id="tabs">'))).match(/data-tab="([a-z0-9]+)"/g) || []).map(s => s.slice(10, -1));
const listed = new Set(NG.GROUPS.flatMap(g => g.tabs));
t('6 groups', NG.GROUPS.length === 6);
t('every tab of the tab grid is in a group (' + navIds.length + ' tabs)', navIds.every(id => listed.has(id)));
t('no tab in two groups', NG.GROUPS.flatMap(g => g.tabs).length === listed.size);
const ar = NG.arrange(['pc', 'overview', 'zz-new', 'gear']);
t('arrange: group order, every id once, an unknown tab goes to the last group', JSON.stringify(ar.map(g => g.tabs)) === JSON.stringify([['overview'], ['gear'], ['pc', 'zz-new']]));
t('buttons stay direct children of #tabs (only reordered + .tgl labels), re-run when a module adds a tab', /nav\.appendChild\(by\[t\]\)/.test(rd('navgroups.js')) && /MutationObserver/.test(rd('navgroups.js')) && /className = 'tgl'/.test(rd('navgroups.js')));
t('navgroups.js served + loaded', /'\/navgroups\.js'/.test(srv) && /<script src="\/navgroups\.js"><\/script>/.test(html));
t('phone All pages sheet shows the same groups with headings', /NavGroups\.arrange/.test(pb) && /class="pm-gh"/.test(pb));
t('.tgl label styled (gold, separated)', /nav \.tgl \{[^}]*color: var\(--gold\)/.test(html));

// ---- names
const label = (id) => { const m = new RegExp('data-tab="' + id + '"[^>]*>(?:<img[^>]*>)?\\s*([^<]*)</button>').exec(html); return m ? m[1].trim() : null; };
const want = { plan: 'Plan docs', skillenchant: 'Skill enchant', upgrade: 'Upgrade gear', zones: 'Fighting zones', crafter: 'Clan crafter', rotation: 'Spot rotation', crystals: 'Soul crystals' };
Object.entries(want).forEach(([id, l]) => t(`tab ${id} reads "${l}"`, label(id) === l));
const labels = navIds.map(label).filter(Boolean);
t('no two tabs share a label', new Set(labels).size === labels.length);
t('party card: "✋ Hands off" fits its 104 px cell (run-mode buttons get the padding back, no ellipsis)', /\.whead\.phead > \.act > button\.runsw\.runmode \{[^}]*padding-left: 1px[^}]*text-overflow: clip/.test(rd('runswitch.css')));
t('the card fold\'s order queue button reads "Order history" (not a second "Orders")', /re-send \/ cancel">Order history<\/button>/.test(od));

// ---- entities
const decSrc = html.slice(html.indexOf('const ENT = '), html.indexOf('const esc = '));
const escSrc = /const esc = [^\n]*/.exec(html)[0];
const esc = new Function(decSrc + '\n' + escSrc + '\nreturn esc;')();
t('esc decodes &nbsp; before escaping (no "&amp;nbsp;")', esc('Talk&nbsp;to') === 'Talk to');
t('esc decodes numeric entities (&#57; -> 9)', esc('Level&#57;') === 'Level9');
t('esc stays safe: an encoded tag comes out escaped', esc('&lt;script&gt;') === '&lt;script&gt;' && esc('<b>') === '&lt;b&gt;');
t('esc keeps an unknown / broken entity as text', esc('&foo;') === '&amp;foo;' && esc('&#xD800;') === '&amp;#xD800;');
t('the character page decodes too', /if \(typeof decEnt === 'function'\) s = decEnt\(s\)/.test(cp));

// ---- technical text
t('character page: "reported N s ago" is human (s / min / h / days)', /const hAge = /.test(cp) && /'reported ' \+ hAge\(c\.ageSec\) \+ ' ago'/.test(cp) && !/'reported ' \+ Math\.round\(c\.ageSec\) \+ ' s ago'/.test(cp));
t('party route line: plain word first, the state id (SWIM_LEG ...) only in Advanced', /<b>\$\{esc\(word\)\}<\/b><span data-adv class="muted"> \(\$\{esc\(m\.state\)\}\)<\/span>/.test(ps));

// ---- help
const PH = require(path.join(D, 'pagehelp_api.js'));
// PKGSKIP-2026-12-11: the public package ships without docs/requirements (the owner's specification) -> only the 3 pages.md checks are skipped there
const PAGESMD = path.join(ROOT, 'docs', 'requirements', 'pages.md');
if (fs.existsSync(PAGESMD)) {
  const pages = PH.parsePages(fs.readFileSync(PAGESMD, 'utf8'));
  t('pages.md gives a help text for 45+ routes', Object.keys(pages).length >= 45);
  t('help texts are plain: no file names, APIs or owner-quote citations', Object.values(pages).every(p => !/\b(?!swarm\.js\b)\w+\.js\b|\/api\/|_api\b|\(owner \d{4}|CLAUDE\.md/i.test(p.purpose)));
  t('help for parties / overview / char / gear', ['parties', 'overview', 'char', 'gear'].every(k => pages[k] && pages[k].purpose.length > 30));
} else console.log('skip pages.md checks (3): needs docs/requirements/pages.md (the public package ships without docs/requirements)');
const PJ = require(path.join(D, 'pagehelp.js'));
t('helpFor: pages.md first, else the tab tooltip, else nothing', PJ.helpFor('gear', { gear: { title: 'G', purpose: 'p' } }, 'tip', 'Gear').text === 'p' && PJ.helpFor('map', {}, 'tip', 'Map').text === 'tip' && PJ.helpFor('x', {}, null, null) === null);
t('/api/pagehelp wired + pagehelp.js served and loaded', /optRequire\('\.\/pagehelp_api'\)/.test(srv) && /'\/pagehelp\.js'/.test(srv) && /<script src="\/pagehelp\.js"><\/script>/.test(html));
t('the "?" button lives in the header (never re-rendered), works on tap (dialog, not hover)', /header \.hrow > div/.test(rd('pagehelp.js')) && /addEventListener\('click', show\)/.test(rd('pagehelp.js')) && /uiAlert\(/.test(rd('pagehelp.js')));
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
