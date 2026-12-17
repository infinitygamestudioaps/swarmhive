// PARTY MEMBERS sheet (owner 2026-12-16: "Make sure we can create a new party and select who's in party, who's out of party; if we only want to
// invite a blade dancer for dances, songs from a sword singer, buffs from Prophecy of Fire, that should be possible"; pages.md "Party members
// sheet", team.md OOPMEMBER / PROTECTHEALER / BUFFWINDOW). Offline: the sheet's pure render / diff (Dashboard/partymembers.js), the API's pure
// planner and its file writes on SCRATCH copies (Dashboard/partymembers_api.js; the live files are never touched), and the page rules
// (G1 one confirm naming who, G4 no alert / confirm / prompt, G2 44 px targets on a 390 px phone, G14 "Overwrite?").
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const R = path.join(__dirname, '..', '..', '..'), D = path.join(R, 'Dashboard');
let ok = 0, bad = 0;
const t = (name, c) => { if (c) ok++; else { bad++; console.log('FAIL', name); } };
const UI = require(path.join(D, 'partymembers.js')), API = require(path.join(D, 'partymembers_api.js'));
const SRC = fs.readFileSync(path.join(D, 'partymembers.js'), 'utf8'), IDX = fs.readFileSync(path.join(D, 'index.html'), 'utf8'), SRV = fs.readFileSync(path.join(D, 'server.js'), 'utf8');

// page rules
t('G4: no browser alert / confirm / prompt', !/(^|[^.\w])(alert|confirm|prompt)\s*\(/m.test(SRC.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n').replace(/uiConfirm|uiAlert|uiPrompt/g, '')));
t('G1 / G14: Save asks once with uiConfirm and names who changes', /uiConfirm\(\{ title: `Save the members of party \$\{S\.info\.leader\}\?`, body: \[uiP\(`\$\{who\.length \? who\.join\(', '\)/.test(SRC));
t('G14: a file changed meanwhile asks "Overwrite?"', /if \(r && r\.conflict\) \{ if \(await uiConfirm\(\{ title: 'Overwrite\?'/.test(SRC));
t('New party asks first and lists every character that changes', /uiConfirm\(\{ title: `Make a new party of \$\{lead\}\?`/.test(SRC));
t('G2: 44 px tap targets (segments, checkboxes, buttons)', /\.pmb-seg\{[^}]*min-height:44px/.test(SRC) && /\.pmb-chk\{[^}]*min-height:44px/.test(SRC) && /\.pmb-btn\{min-height:44px/.test(SRC) && /\.pmb-x\{min-width:44px;min-height:44px\}/.test(SRC));
t('G2: phone sheet: full width, no sideways scroll (wrapping rows)', /\.pmb-sheet\{[^}]*width:100%;max-width:640px/.test(SRC) && /\.pmb-segs\{display:flex;gap:4px;flex-wrap:wrap\}/.test(SRC) && /overflow-wrap:anywhere/.test(SRC));
t('the party card shows the 👥 Members button, index.html loads the sheet', IDX.includes("${window.PartyMembers ? PartyMembers.button(leader) : ''}") && IDX.includes('<script src="/partymembers.js"></script>'));
t('server.js hooks partymembers_api', SRV.includes("require('./partymembers_api').handle(req, res, url,"));

// render + diff
const info = { leader: 'Inspector1', rev: '1:2', protect: { on: true, set: false, who: 'healers', dist: 1500, hasHealer: true },
  members: [{ name: 'Inspector1', role: 'tank', leader: true, membership: 'party', healer: false, oop: {}, buffs: [] },
    { name: 'Healer1', role: 'healer', membership: 'party', healer: true, oop: {}, buffs: [] },
    { name: 'Dancy', role: 'dancer', membership: 'party', healer: false, oop: {}, buffs: [{ name: 'Dance of Fury', kind: 'party', song: true }, { name: 'Dance of Fire', kind: 'party', song: true }] }],
  all: [{ name: 'Inspector1', party: 'Inspector1', leads: true }, { name: 'Healer1', party: 'Inspector1' }, { name: 'Dancy', party: 'Inspector1' }] };
const ed = UI.edOf(info);
let h = UI.render(info, ed);
t('every member row has In party / Out of party / Buffer only / Puller (PULLER 2026-12-16 added the 4th)', (h.match(/data-pmb-type="Healer1"/g) || []).length === 4 && h.includes('>Out of party<') && h.includes('>Buffer only<') && h.includes('>Puller<'));
t('the leader cannot be out of party', /data-pmb-type="Inspector1" data-v="oop" disabled/.test(h) && /data-pmb-type="Inspector1" data-v="buffer" disabled/.test(h));
t('Protect healers: ON by default with a healer, who-picker', /id="pmbProtOn" checked/.test(h) && h.includes('data-pmb-who="healers"') && h.includes('data-pmb-who="all"') && h.includes('data-pmb-who="list"'));
t('a New party button', h.includes('data-pmb-new'));
ed.members.Healer1.membership = 'oop'; ed.members.Dancy.membership = 'buffer'; ed.members.Dancy.buffs = ['Dance of Fury'];
h = UI.render(info, ed);
t('a buffer shows its known dances / songs as a picker + the buff window switch', h.includes('data-pmb-buff="Dancy" value="Dance of Fury" checked') && h.includes('data-pmb-buff="Dancy" value="Dance of Fire">') && h.includes('data-pmb-win="Dancy" checked'));
t('an out-of-party member shows "heal it below %" (70 default)', /data-pmb-heal="Healer1" value="70"/.test(h));
const d = UI.diff(info, ed);
t('diff names every change in plain words', d.lines.includes('Healer1: In party -> Out of party') && d.lines.includes('Dancy: In party -> Buffer only') && d.lines.includes('Dancy casts: Dance of Fury') && d.body.members.Healer1.membership === 'oop' && d.body.rev === '1:2' && d.body.confirm === true);
t('nothing changed = no lines', UI.diff(info, UI.edOf(info)).lines.length === 0);

// API pure planner
const cfg = { accounts: [{ character: 'Inspector1', role: 'tank' }, { character: 'Healer1', role: 'healer', party: 'Inspector1' }, { character: 'Dancy', role: 'dancer', party: 'Inspector1' }, { character: 'Other', role: 'x' }] };
let p = API.planMembers(cfg, {}, 'Inspector1', d.body);
t('planner: membership into swarm.config.json, buffs into party_auto chars.<name>.oop', p.ok && p.cfg.accounts[1].membership === 'oop' && p.cfg.accounts[2].membership === 'buffer' && JSON.stringify(p.pa.chars.Dancy.oop.buffs) === '["Dance of Fury"]' && !cfg.accounts[1].membership);
t('planner: back to party removes the key', (() => { const c2 = JSON.parse(JSON.stringify(cfg)); c2.accounts[1].membership = 'oop'; const q = API.planMembers(c2, {}, 'Inspector1', { members: { Healer1: { membership: 'party' } } }); return q.ok && q.cfg.accounts[1].membership === undefined; })());
t('planner: the leader is always in the party', !API.planMembers(cfg, {}, 'Inspector1', { members: { Inspector1: { membership: 'oop' } } }).ok);
t('planner: a member of another party is refused', !API.planMembers(cfg, {}, 'Inspector1', { members: { Other: { membership: 'oop' } } }).ok);
t('planner: protect off / who / dist', (() => { const q = API.planMembers(cfg, {}, 'Inspector1', { protect: { on: false, who: ['Healer1'], dist: 1200 } }); return q.ok && q.pa.parties.Inspector1.protect.on === false && q.pa.parties.Inspector1.protect.dist === 1200; })());
t('planner: bad values refused', !API.planMembers(cfg, {}, 'Inspector1', { protect: { dist: 9 } }).ok && !API.planMembers(cfg, {}, 'Inspector1', { members: { Healer1: { membership: 'x' } } }).ok && !API.planMembers(cfg, {}, 'Inspector1', { members: { Healer1: { healAt: 5 } } }).ok);
t('protect view: missing = ON with a healer', API.protectView({}, 'Inspector1', [{ healer: true }]).on && !API.protectView({}, 'Inspector1', [{ healer: false }]).on);

// API on scratch files
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pmb-')), DATA = path.join(TMP, 'data'), LOGS = path.join(TMP, 'logs');
fs.mkdirSync(DATA); fs.mkdirSync(LOGS);
const CF = path.join(TMP, 'swarm.config.json'); fs.writeFileSync(CF, JSON.stringify(cfg)); fs.writeFileSync(path.join(DATA, 'party_auto.json'), JSON.stringify({ v: 1, parties: { Inspector1: { sell: false } } }));
fs.writeFileSync(path.join(LOGS, 'swarm_state_Dancy.json'), JSON.stringify({ buffPlan: { skills: [{ name: 'Dance of Fury', kind: 'party', song: true }] } }));
const ctx = { DATA, LOGS, ROOT: TMP, SETTINGS: path.join(TMP, 'Settings'), CONFIG_FILE: CF };
const saveEnv = process.env.SWARM_PARTYAUTO_FILE; delete process.env.SWARM_PARTYAUTO_FILE;
try {
  const g = API.info(ctx, 'Inspector1');
  t('GET: members, their buffs from their own report, protect, rev', g.members.length === 3 && g.members[0].leader && g.members.find(m => m.name === 'Dancy').buffs[0].name === 'Dance of Fury' && g.protect.on && !!g.rev);
  t('POST without confirm is refused', API.apply(ctx, { leader: 'Inspector1', members: {} }).code === 400);
  const r = API.apply(ctx, Object.assign({}, d.body, { rev: g.rev }));
  const c2 = JSON.parse(fs.readFileSync(CF, 'utf8')), pa2 = JSON.parse(fs.readFileSync(path.join(DATA, 'party_auto.json'), 'utf8'));
  t('POST writes swarm.config.json + party_auto.json, keeps the other settings, backs up first', r.ok && c2.accounts[1].membership === 'oop' && pa2.parties.Inspector1.sell === false && pa2.chars.Dancy.oop.buffs[0] === 'Dance of Fury' && fs.existsSync(path.join(r.backup, 'swarm.config.json')));
  const r2 = API.apply(ctx, { leader: 'Inspector1', members: { Healer1: { healAt: 60 } }, rev: '0:0', confirm: true });
  t('G14: a stale rev = 409 conflict (nothing written)', r2.code === 409 && r2.conflict && !JSON.parse(fs.readFileSync(path.join(DATA, 'party_auto.json'), 'utf8')).chars.Healer1);
  const r3 = API.apply(ctx, { newParty: { leader: 'Other', members: ['Dancy'] }, confirm: true });
  const c3 = JSON.parse(fs.readFileSync(CF, 'utf8'));
  t('New party: the leader keeps its own party, the members move to it (partymove_api)', r3.ok && c3.accounts.find(a => a.character === 'Dancy').party === 'Other');
} finally { if (saveEnv !== undefined) process.env.SWARM_PARTYAUTO_FILE = saveEnv; try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { } }
console.log(`${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
