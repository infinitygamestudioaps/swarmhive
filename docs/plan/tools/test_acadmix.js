// ACADMIX-2026-11-25 (owner: "academy toons keep dying. So maybe next batch should be 1 tank, 1 healer, 3 nukers to avoid death and now have
// healing" -> "Do all 3 and yes to all"): academy.json groups.slots gives each place of a group its own class; the next character of an account
// is created in its place's class, gets that class plan + roster role, buys its own kit, and graduates on its own class path.
const fs = require('fs'), path = require('path'), os = require('os');
const R = path.join(__dirname, '../../..'), DASH = path.join(R, 'Dashboard');
const AL = require(path.join(DASH, 'academy_logic.js'));
const SRC = fs.readFileSync(path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8'), API_SRC = fs.readFileSync(path.join(DASH, 'academy_api.js'), 'utf8');
const LIVE = JSON.parse(fs.readFileSync(path.join(R, 'Scripts', 'data', 'academy.json'), 'utf8').replace(/^﻿/, ''));
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d).slice(0, 300) : '')); } };

const SLOTS = [{ role: 'tank', race: 2, classId: 31, classPlan: [32, 33] }, { role: 'healer', race: 2, classId: 38, classPlan: [42, 43] },
  { role: 'nuker', race: 2, classId: 38, classPlan: [39, 40] }, { role: 'nuker', race: 2, classId: 38, classPlan: [39, 40] }, { role: 'nuker', race: 2, classId: 38, classPlan: [39, 40] }];
const CFG = Object.assign({}, LIVE, { groups: { on: true, size: 5, slots: SLOTS } });
const NOSLOT = Object.assign({}, LIVE, { groups: { on: true, size: 5 } });
const accs = [11, 12, 13, 14, 15, 6, 7, 8, 9, 10].map(n => ({ login: 'igs' + n, character: 'C' + n, party: n <= 10 ? 'C6' : 'C11', role: 'nuker', academyMage: true }));

// 1) pure slot logic
const s11 = AL.academySlot(CFG, accs, 'mylogin92'), s12 = AL.academySlot(CFG, accs, 'Mylogin93'), s13 = AL.academySlot(CFG, accs, 'mylogin94'), s6 = AL.academySlot(CFG, accs, 'mylogin87');
t('place 1 (lowest login = the group leader) = tank: Dark Fighter 31 -> Palus Knight 32 -> Shillien Knight 33', s11.role === 'tank' && s11.classId === 31 && s11.classPlan.join() === '32,33' && s11.place === 0, s11);
t('place 2 = healer: Dark Mystic 38 -> Shillien Oracle 42 -> Shillien Elder 43', s12.role === 'healer' && s12.classId === 38 && s12.classPlan.join() === '42,43' && s12.place === 1, s12);
t('places 3-5 = nukers (Dark Wizard -> Spellhowler); every group has its own places', s13.role === 'nuker' && s13.classPlan.join() === '39,40' && s6.role === 'tank', { s13, s6 });
t('no slots = every member the academy mage (the old pipeline)', ['mylogin92', 'mylogin93', 'mylogin96'].every(l => { const s = AL.academySlot(NOSLOT, accs, l); return s.role === 'nuker' && s.classId === 38 && s.classPlan.join() === '39,40'; }));
t('a bad slot entry falls back to the mage (never an unknown role / class)', (() => { const s = AL.academySlots(Object.assign({}, LIVE, { groups: { on: true, size: 5, slots: [{ role: 'pirate', classId: 'x' }] } }))[0]; return s.role === 'nuker' && s.classId === 38 && s.classPlan.join() === '39,40'; })());
t('academyMixed: only with a tank / healer place', AL.academyMixed(CFG) && !AL.academyMixed(NOSLOT));

// 2) the group plan
const mixedIds = AL.academyGroupPlanSteps(CFG, 2).map(s => s.id), mageIds = AL.academyGroupPlanSteps(NOSLOT, 2).map(s => s.id);
t('mixed group plan: no quest 412 (mage-only path quest run as ONE party quest), everything else kept', !mixedIds.includes('acq412') && mageIds.includes('acq412') && mixedIds.length === mageIds.length - 1 && ['acjoin', 'acq320', 'accls1', 'aclv40', 'accls2', 'acgrad'].every(i => mixedIds.includes(i)), { mixedIds });

// 3) setup: the class plan of the slot the character was CREATED for, never a knight plan on a Dark Wizard
const AM = require(path.join(DASH, 'academy_api.js'));
const D = { slot: { role: 'tank', classId: 31, classPlan: [32, 33], names: ['Kael12', 'Vex99'] } };
t('setup: a character created for the tank place gets the knight class plan (also under its 2nd try name)', AM.setupSlot(D, 'Kael12', LIVE).classPlan.join() === '32,33' && AM.setupSlot(D, 'Vex99', LIVE).role === 'tank');
t('setup: a character NOT created for that slot (the running generation, a hand rename) keeps the mage plan', AM.setupSlot(D, 'Nuker30', LIVE).classPlan.join() === '39,40' && AM.setupSlot({}, 'X1', LIVE).role === 'nuker' && AM.setupSlot(null, 'X1', LIVE).classPlan.join() === '39,40');
t('source: doSetup approves the slot plan; the manager passes its state; next / retry remember the slot + write the role', API_SRC.includes('plan: slot.classPlan, approve: true') && API_SRC.includes('await doSetup(ctx, acc, C, D)')
  && (API_SRC.match(/D\.slot = \{ role: slot\.role/g) || []).length === 2 && (API_SRC.match(/reopenAs\(ctx, acc, names\[0\], mk, slot\.role\)/g) || []).length === 2);

// 4) create script + roster role in a temp install
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acadmix-')), DATA = path.join(tmp, 'Scripts', 'data'), LOGS = path.join(tmp, 'Logs'), SET = path.join(tmp, 'Settings');
  [DATA, LOGS, SET].forEach(d => fs.mkdirSync(d, { recursive: true }));
  fs.copyFileSync(path.join(R, 'Scripts', 'data', 'class_tree.json'), path.join(DATA, 'class_tree.json'));
  const CF = path.join(tmp, 'swarm.config.json'); fs.writeFileSync(CF, JSON.stringify({ accounts: accs }, null, 2));
  const ctx = { ROOT: tmp, DATA, LOGS, SETTINGS: SET, CONFIG_FILE: CF, rnd: () => 0.3 };
  try {
    const a = AM.makeCreate(ctx, accs[0], AL.academyCfg(CFG), new Set(), []), mkA = fs.readFileSync(path.join(tmp, 'Scripts', a.mk), 'utf8');
    const b = AM.makeCreate(ctx, accs[1], AL.academyCfg(CFG), new Set(), []), mkB = fs.readFileSync(path.join(tmp, 'Scripts', b.mk), 'utf8');
    const c = AM.makeCreate(ctx, accs[0], AL.academyCfg(NOSLOT), new Set(), []), mkC = fs.readFileSync(path.join(tmp, 'Scripts', c.mk), 'utf8');
    t('create: mylogin92 (tank place) makes a Dark Elven Fighter (31), mylogin93 (healer place) a Dark Elven Mystic (38)', /CharacterCreate\(NAME, 2, [01], 31,/.test(mkA) && a.slot.role === 'tank' && /CharacterCreate\(NAME, 2, [01], 38,/.test(mkB) && b.slot.role === 'healer');
    t('create without slots: the Dark Elven Mystic as before', /CharacterCreate\(NAME, 2, [01], 38,/.test(mkC) && c.slot.role === 'nuker');
    AM.rosterRename(ctx, 'mylogin92', 'C11', 'Kael12', 'tank');
    const j = JSON.parse(fs.readFileSync(CF, 'utf8')), r11 = j.accounts.find(x => x.login === 'mylogin92'), r12 = j.accounts.find(x => x.login === 'mylogin93');
    t('roster: the new character gets its slot role before the account opens; its members follow the new leader name', r11.character === 'Kael12' && r11.role === 'tank' && r12.party === 'Kael12' && r12.role === 'nuker', { r11, r12 });
    AM.rosterRename(ctx, 'mylogin93', 'C12', 'Ash33', 'pirate');
    t('roster: an unknown role is never written', JSON.parse(fs.readFileSync(CF, 'utf8')).accounts.find(x => x.login === 'mylogin93').role === 'nuker');
  } catch (e) { t('temp install run: ' + e.message, false); }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { }

  // 5) swarm.js: the tank's own kit + graduation on its own class path (ACADEMY-PURE block)
  const i0 = SRC.indexOf('// ACADMIX-2026-11-25 (owner: academy groups of 1 tank'), i1 = SRC.indexOf('// ACADEMY-PURE-END');
  const F = new Function(SRC.slice(i0, i1) + '\nreturn { acadRolePlan, acadBuySet, acadGradDecide };')();
  const pureStart = SRC.lastIndexOf('function acadCfgPure(j) {', i0), pureEnd = SRC.indexOf('\n}\n', pureStart) + 3;
  const cfgPure = new Function(SRC.slice(pureStart, pureEnd) + '\nreturn acadCfgPure;')();
  const C = cfgPure(LIVE);
  t('graduation: a Shillien Knight (33) / Shillien Elder (43) / Spellhowler (40) graduates on its own path', F.acadGradDecide(33, F.acadRolePlan(C, 'tank'), '').ok && F.acadGradDecide(43, F.acadRolePlan(C, 'healer'), '').ok && F.acadGradDecide(40, F.acadRolePlan(C, 'nuker'), '').ok);
  t('graduation: a tank still at Palus Knight (32) does not', !F.acadGradDecide(32, F.acadRolePlan(C, 'tank'), '').ok && F.acadRolePlan({ classPlan: [39, 40], slots: [] }, 'tank').join() === '39,40');
  const tk = F.acadBuySet(C.buy, 'start', 'tank'), hl = F.acadBuySet(C.buy, 'start', 'healer'), tk20 = F.acadBuySet(C.buy, 'level20', 'tank'), jw = F.acadBuySet(C.buy, 'jewels', 'tank');
  t('kit: the tank buys soulshots (No Grade 1835), the healer / nukers the spiritshots', tk.length === 1 && tk[0].id === 1835 && hl.some(x => x.id === 2509) && !hl.some(x => x.id === 1835));
  t('kit: the tank level-20 kit = the whole Brigandine set + shield + one-handed D sword + D soulshots; the jewels are shared', [12059, 12060, 12061, 12062, 12063, 12064, 11714, 1463].every(id => tk20.some(x => x.id === id)) && jw === C.buy.jewels);
  t('source: acadBuy takes the kit of my roster role; graduation the class path of my role', SRC.includes("list = acadBuySet(C.buy, set, CONFIG.roster[Me.Name]);") && SRC.includes('acadGradDecide(num(Me.ClassId), acadRolePlan(C, CONFIG.roster[Me.Name])'));
  t('live academy.json: 1 tank + 1 healer + 3 nukers (owner 2026-11-25)', (() => { const L = AL.academySlots(LIVE).map(s => s.role).join(); return L === 'tank,healer,nuker,nuker,nuker'; })());
  console.log(`acadmix: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
