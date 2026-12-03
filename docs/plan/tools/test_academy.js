// OFFLINE TEST of the ACADEMY PIPELINE (owner 2026-10-21, ACADEMY-2026-10-21: "as soon as I add an account under clan and then academy it
// should create a random character with name+numbers then go to giran with the .giran command, get invited by clan Leader to academy, get
// enough funds to buy the devotion set and a common weapon and spiritshots then it should go level from 1-40"). Never touches the game, MCP,
// L2Swarm or the live Logs / data / Settings files (everything runs on a scratch folder).
//   node docs/plan/tools/test_academy.js        (exit code 1 when a check fails; SWARM_JS=<file> tests another copy of swarm.js)
//   A  Dashboard/academy_logic.js: random names (name + digits, max 16, never taken), the plan (survives planlogic normalising, Ant Nest
//      steps keep the override), the manager's decision matrix, the XML helpers
//   B  swarm.js ACADEMY-PURE: config defaults, the buy need (have / buy / shots top-up / alternatives), the graduation check
//   C  Dashboard/addaccount_api.js: the academy row (random name, Dark Elven Mystic, solo party, academy: true), "login;password" bulk lines,
//      the create script on a stubbed character select: a taken name -> the next name, the result file; no free slot -> slotsFull
//   D  Dashboard/academy_api.js on a scratch install: setup (approved class plan, party plan, invite list, run switch), graduation -> the next
//      character (close -> XML + swarm.config.json -> create script -> open), a renamed creation, slots full = stopped, one action per tick
//   E  the wiring: plan kind 'academy' in swarm.js + planlogic, the academy funds target, the live roster, the first start, server.js, the page
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRCF = process.env.SWARM_JS || path.join(ROOT, 'Scripts_dev', 'swarm.js');
const src = fs.readFileSync(SRCF, 'utf8');
const DASH = path.join(ROOT, 'Dashboard');
let fails = 0, n = 0;
const check = (ok, what) => { n++; console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };
const blk = (b, e) => { const i = src.indexOf(b), j = src.indexOf(e, i + 1); if (i < 0 || j < i) { console.error(b + ' block not found'); process.exit(1); } return src.slice(i, j); };
const AL = require(path.join(DASH, 'academy_logic.js'));
const PL = require(path.join(DASH, 'planlogic.js'));
// ACADMIX-2026-11-25: this test covers the all-mage pipeline - the live groups.slots (tank / healer places) are taken out here; test_acadmix.js covers them
const CFG = (() => { const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'academy.json'), 'utf8')); if (j.groups) { j.groups = Object.assign({}, j.groups); delete j.groups.slots; } return j; })();
const CFGOFF = Object.assign({}, CFG, { end: Object.assign({}, CFG.end, { deleteGraduate: false }) });   // ACADLOOP-2026-10-31: the old stop path
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

(async () => {
  // ---------------------------------------------------------------------------------------------------------------- A academy_logic
  console.log('A) academy_logic');
  {
    const taken = new Set(['nyxara12']);
    const names = AL.academyNames(CFG, Math.random, taken, 50);
    check(names.length === 50 && names.every(x => AL.NAME_RE.test(x) && x.length <= 16 && /\d{2,4}$/.test(x)), `random names: name + 2-4 digits, max 16 letters/digits (e.g. ${names.slice(0, 3).join(', ')})`);
    check(new Set(names.map(x => x.toLowerCase())).size === 50 && !names.some(x => taken.has(x.toLowerCase())), 'random names: all different, never a taken one');
    const forced = AL.academyName({ names: { first: ['Nyx'], second: ['ara'], digitsMin: 2, digitsMax: 2 } }, seq([0, 0, 0.15, 0.25]), new Set(['nyxara12']));
    check(forced !== 'Nyxara12' && /^Nyxara\d\d$/.test(forced), `a taken name is skipped (${forced})`);
    // ACADCOUPON-2026-10-31 (owner "Option 1"): coupons ON adds level 6 + weapon coupon (after the start kit) and the jewelry coupon (after the 1st
    // class); the original 10-step pipeline is checked unchanged with coupons off, the coupon order in test_acad_coupon.js + below
    // ACADROUTE-2026-11-01 (owner's route, docs/plan/academy_route_owner.md; requirement academy.md R6): quests 320 / 412 / 170 in level order,
    // the weapon coupon at 6, the ARMOR coupon after the 1st class, Cruma Marshlands 30-35, Cruma Tower floor 1 Porta rooms 35-40
    const planC = PL.normPlan(AL.academyPlan(CFG, 'Nyxara12'));
    const sig = (p) => p.steps.map(s => s.id + (s.quest ? '=' + s.quest : s.to ? '=' + s.to : s.which ? '=' + s.which : '')).join(' ');
    check(planC.steps.length === 22 && sig(planC) === 'acjoin acfunds acbuy1 aclv6=6 accpw=weapon aclv10=10 acq320=320 aclv18=18 acbuy18 acq412=412 aclv20=20 accls1 accpj=armor acbuy2 aclv21=21 acq170=170 aclv30=30 acbuyjw aclv35=38 aclv40=40 accls2 acgrad', 'ACADROUTE: the 22-step route (ACADARMOR18 armor before 412, ACADJEWELS jewels before Cruma) in order (coupons on, the default): ' + sig(planC));
    check(planC.steps.filter(s => s.kind === 'quest').every(s => s.onFail === 'skip' && s.mode === 'party'), 'ACADROUTE: every quest step is skipped when it fails (never blocks the plan), done by the character itself (its own party)');
    const qmin = { 320: 10, 412: 18, 170: 21 }, ids = planC.steps.map(s => s.id);
    check(planC.steps.filter(s => s.kind === 'quest').every(s => { const i = ids.indexOf(s.id), lvBefore = planC.steps.slice(0, i).filter(x => x.kind === 'level').pop(); return lvBefore && lvBefore.to >= qmin[s.quest]; }), 'ACADROUTE: each quest comes right after the level it needs (320 >= 10, 412 >= 18, 170 >= 21)');
    const plan = PL.normPlan(AL.academyPlan(Object.assign({}, CFG, { coupons: false }), 'Nyxara12'));
    check(plan.steps.length === 19 && plan.on === true && !plan.steps.some(s => s.act === 'coupon' || s.id === 'aclv6'), 'coupons off: 19 steps, no coupon steps, used on Start');
    const lv = planC.steps.filter(s => s.kind === 'level'), L = (to) => lv.find(s => s.to === to);
    // ROOMS3040-2026-11-03 (owner: "in Cruma tower we have defined all rooms to hunt in" / "Why are you creating new hunting areas based on radius?")
    // CRUMA38-2026-11-03 (owner: "Back to Cruma tower"): 30-38 at the Cruma Tower (Lv30-35) spot, the floor-1 room only for 38-40
    check(L(38).spot.kind === 'datapack' && L(38).spot.spot === 'Cruma Tower (Lv30-35)', 'ACADROUTE: 30-38 = the Cruma Tower (Lv30-35) spot (owner 14:35), floor-1 room only for 38-40');
    // owner 2026-11-04 11:05: "they should be fighting in either left-a, right-a, right-b or right-d" (was left-a, left-e, right-d, right-a)
    check(L(40).spot.kind === 'rooms' && L(40).spot.dungeon === 'Cruma Tower' && ['cruma-1-left-a', 'cruma-1-right-a', 'cruma-1-right-b', 'cruma-1-right-d'].every(r => L(40).spot.roomIds.includes(r)) && !L(40).spot.roomIds.includes('cruma-1-left-e') && L(40).spot.override === true && L(40).spot.stay === true, 'ACADROUTE: 30-40 = the owner\'s Cruma Tower floor 1 rooms left-a, right-a, right-b, right-d (owner 2026-11-04; override + stay)');
    check(L(30).spot.mode === 'auto' && L(20).spot.mode === 'auto', 'ACADROUTE: 1-30 the leader picks a spot for the level');
    check(planC.steps.find(s => s.id === 'acbuy1').set === 'start' && planC.steps.find(s => s.id === 'acbuy2').set === 'level20', 'buy sets: start / level20');
    const DR = fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'dungeon_rooms.json'), 'utf8'); check(['cruma-1-right-c', 'cruma-1-left-c', 'cruma-1-right-h'].every(r => DR.includes('"' + r + '"')), 'ACADROUTE: the Cruma floor-1 rooms exist in dungeon_rooms.json');
    const HS = fs.readFileSync(path.join(ROOT, 'Scripts', 'data', 'hunting_spots_h5.json'), 'utf8'); check(HS.includes('"Cruma Tower (Lv30-35)"'), 'ACADROUTE: the datapack spot "Cruma Tower (Lv30-35)" exists');
    check([320, 412, 170].every(q => fs.existsSync(path.join(ROOT, 'Scripts', 'data', 'quests', q + '.json'))), 'ACADROUTE: quest data for 320 / 412 / 170 exists (the quest engine runs them)');
    check(PL.normStep({ id: 'x1', kind: 'academy', act: 'bogus' }) === null && PL.normStep({ id: 'x2', kind: 'academy', act: 'graduate' }).act === 'graduate', 'planlogic: academy acts checked');
    check(/Academy: buy the level-20 kit/.test(PL.stepText(plan.steps.find(s => s.id === 'acbuy2'), {})), 'planlogic: plain sentence for the academy steps');
    // decisions
    const acc = { login: 'acad1', character: 'Nyxara12', academy: true, academyMage: true, config: 'Acad1.xml' };
    check(AL.academyDecide({ login: 'x', character: 'A' }, null, null, {}, CFG).act === 'none', 'decide: not an academy account -> nothing');
    check(AL.academyDecide({ login: 'mylogin62', character: 'Spoiler7', academy: true, role: 'spoiler' }, null, null, {}, CFG).act === 'none', 'decide: an account only INVITED into the academy (academy: true, no academyMage: the Flyt characters, 2026-10-21) is never taken over');
    check(AL.academyDecide(acc, null, null, {}, CFG).act === 'setup', 'decide: a new academy character -> setup');
    check(AL.academyDecide(acc, null, null, { setupFor: 'Nyxara12' }, CFG).act === 'wait', 'decide: set up, running -> wait');
    check(AL.academyDecide(acc, null, { result: 'ok', name: 'Velith345', forChar: 'Nyxara12' }, { setupFor: 'Nyxara12' }, CFG).act === 'rename', 'decide: created under another name -> rename');
    // ACADLOOP-2026-10-31 (owner: "do it over again ... 24/7"): with end.deleteGraduate (default ON) full slots wait + retry and there is no cap
    // (test_academy_loop.js); the old stop is checked with the switch off
    check(AL.academyDecide(acc, null, { result: 'fail', slotsFull: true }, {}, CFGOFF).act === 'slotsfull', 'decide: no free character slot -> slots full (deleteGraduate off)');
    check(AL.academyDecide(acc, { status: 'graduated', name: 'Nyxara12' }, null, { setupFor: 'Nyxara12', made: 1 }, CFG).act === 'next', 'decide: graduated -> the next character');
    check(AL.academyDecide(acc, { status: 'graduated', name: 'Nyxara12' }, null, { setupFor: 'Nyxara12', made: 7 }, CFGOFF).act === 'slotsfull', 'decide: 7 characters made -> stop (deleteGraduate off)');
    check(AL.academyDecide(acc, { status: 'graduated', name: 'Nyxara12' }, null, { setupFor: 'Nyxara12', made: 7 }, CFG).act === 'next', 'decide: deleteGraduate on (default) -> no cap, the next character');
    check(AL.academyDecide(acc, { status: 'graduated', name: 'Nyxara12' }, null, { setupFor: 'Nyxara12' }, Object.assign({}, CFG, { end: { newCharacter: false } })).act === 'logout', 'decide: newCharacter false -> only log out');
    check(AL.academyDecide(acc, { status: 'graduated', name: 'Nyxara12' }, null, { setupFor: 'Nyxara12', stopped: 'x' }, CFG).act === 'none', 'decide: stopped on the dashboard -> nothing');
    check(AL.academyDecide(acc, { status: 'graduated', name: 'OldName' }, null, { setupFor: 'Nyxara12' }, CFG).act === 'wait', 'decide: an old graduate file of another name does not count');
    // xml
    const xml = '<?xml version="1.0"?>\r\n<Option>\r\n  <ScriptsList><Script><IsEnabled>true</IsEnabled><guid>g1</guid><Name>agent2.js</Name><Path>C:\\x\\agent2.js</Path></Script></ScriptsList>\r\n  <SelectedCharacter>Old</SelectedCharacter>\r\n</Option>\r\n';
    const x2 = AL.xmlEnsureScript(AL.xmlSetSelected(xml, 'Nyxara12'), 'mkchar_acad1.js', 'C:\\L2Swarm\\Scripts\\mkchar_acad1.js', 'g2');
    check(AL.xmlSelected(x2) === 'Nyxara12' && /<Name>mkchar_acad1\.js<\/Name>/.test(x2) && /<Name>agent2\.js<\/Name>/.test(x2), 'xml: SelectedCharacter set, the create script added, the agent kept');
    const x3 = AL.xmlEnsureScript(x2.replace('<IsEnabled>true</IsEnabled><guid>g2</guid>', '<IsEnabled>false</IsEnabled><guid>g2</guid>'), 'mkchar_acad1.js', 'p', 'g3');
    check((x3.match(/<Name>mkchar_acad1\.js<\/Name>/g) || []).length === 1 && /<IsEnabled>true<\/IsEnabled><guid>g2<\/guid>/.test(x3), 'xml: a disabled create script is switched on again (not added twice)');
    check(AL.xmlSelected(AL.xmlSetSelected('<Option>\r\n</Option>\r\n', 'Abc12')) === 'Abc12', 'xml: SelectedCharacter added when missing');
  }

  // ---------------------------------------------------------------------------------------------------------------- B ACADEMY-PURE
  console.log('B) swarm.js ACADEMY-PURE');
  {
    const B = new Function(blk('// ACADEMY-PURE-BEGIN', '// ACADEMY-PURE-END') + '\nreturn { ACADEMY_ACTS, acadCfgPure, acadBuyNeed, acadGradDecide };')();
    const c0 = B.acadCfgPure({}), c1 = B.acadCfgPure(CFG);
    check(c0.classPlan.join() === '39,40' && c0.funds.need === 900000 && c0.end.newCharacter === true, 'config defaults (Dark Wizard > Spellhowler, 900k needed, next character on)');
    check(c1.buy.level20.length === 5 && c1.buy.start[0].id === 2509, 'academy.json: start = No-Grade spiritshots, level20 = Devotion set + helmet + Common weapon + D spiritshots');
    const sps = { id: 2509, count: 5000, shots: true }, staff = { id: 11729, alt: [11732], count: 1, equip: true };
    check(B.acadBuyNeed(sps, {}).act === 'buy' && B.acadBuyNeed(sps, {}).count === 5000, 'shots: none -> buy 5000');
    check(B.acadBuyNeed(sps, { 2509: 4200 }).act === 'have' && B.acadBuyNeed(sps, { 2509: 3000 }).count === 2000, 'shots: >= 80 % = enough, else top up');
    check(B.acadBuyNeed(staff, { 11732: 1 }).act === 'have' && B.acadBuyNeed(staff, {}).act === 'buy', 'weapon: an Atuba Hammer counts for the Staff of Life (alternative)');
    check(!B.acadGradDecide(39, [39, 40], 'MyClan').ok && B.acadGradDecide(40, [39, 40], '').ok, 'graduate: only after the 2nd class (Spellhowler)');
    check(B.ACADEMY_ACTS.join() === 'join,funds,buy,graduate,coupon', 'the academy acts (+ coupon, ACADCOUPON-2026-10-31)');
  }

  // ---------------------------------------------------------------------------------------------------------------- C add account
  console.log('C) addaccount_api academy rows + create script');
  const AA = require(path.join(DASH, 'addaccount_api.js'));
  {
    const classes = AA.baseClasses({ ROOT, DATA: path.join(ROOT, 'Scripts', 'data') });
    const D = { roles: new Set(['auto', 'nuker']), classes, leaders: new Set(), academy: AL.academyCfg(Object.assign({}, CFG, { on: true })), taken: new Set(), rnd: seq([0.1, 0.3, 0.5, 0.7, 0.2, 0.9, 0.4]) };   // RECREATE2: never the live on/off switch
    const v = AA.validateOne({ line: 1, login: 'Acad1', password: 'pw-test', academy: true }, D);
    check(v.ok && v.row.academy === true && v.row.mode === 'new' && v.row.create.classId === 38 && v.row.create.race === 2, `academy row: a new Dark Elven Mystic (${v.ok ? v.row.create.className : v.reason})`);
    check(v.ok && AL.NAME_RE.test(v.row.character) && v.row.party === v.row.character && v.row.role === 'nuker' && v.row.create.names.length === 6 && v.row.create.names[0] === v.row.character, `academy row: random name ${v.ok ? v.row.character : ''}, its own party, role nuker, 6 names to try`);
    const v2 = AA.validateOne({ line: 2, login: 'acad2', password: 'pw2', academy: true }, D);
    check(v2.ok && v2.row.character !== v.row.character, 'two academy rows of one batch never get the same name');
    check(!AA.validateOne({ line: 3, login: 'acad3', password: '', academy: true }, D).ok, 'academy row: the password is still needed');
    const pb = AA.parseBulk('acad4;secret;with;semicolons\n# skip\nacad5;pw5', { academy: true });
    check(pb.rows.length === 2 && pb.rows[0].password === 'secret;with;semicolons' && pb.rows[1].login === 'acad5' && !pb.errors.length, 'bulk academy lines: login;password (a ; inside the password works)');
    check(AA.parseBulk('acad6;pw').errors.length === 1, 'bulk without the academy tick still needs a character');
    // the create script on a stubbed character select
    const runCreate = async (answers, slots) => {
      const files = {}, sent = [];
      const tmp = 'C:/T';
      const s = AA.buildCreateScript(tmp, 'acad1', { race: 2, sex: 1, classId: 38, stats: [1, 2, 3, 4, 5, 6], names: ['First12', 'Second34', 'Third56'], resultFile: 'Logs/academy_create_acad1.json' }, 'First12');
      const G = { File: { AppendAllText: (f, t) => { files[f] = (files[f] || '') + t; }, WriteAllText: (f, t) => { files[f] = t; } }, Options: {}, Me: null, globalThis: null };
      let k = 0;
      G.Send = { NewCharacter: () => { }, CharacterCreate: (name) => { sent.push(name); const a = answers[k++]; setImmediate(() => { if (a === 'ok') { G.globalThis.OnIncomingPacket([0, 0, 0x0f]); setImmediate(() => { G.Me = { Name: name }; }); } else G.globalThis.OnIncomingPacket([0, 0, 0x10, a]); }); } };
      G.sleep = () => new Promise(r => setImmediate(r));
      G.globalThis = G;
      const ctx = vm.createContext(G);
      vm.runInContext(s, ctx);
      for (let i = 0; i < 400 && !files['C:/T/Logs/academy_create_acad1.json']; i++) await new Promise(r => setImmediate(r));
      for (let i = 0; i < 50; i++) await new Promise(r => setImmediate(r));
      let res = null; try { res = JSON.parse(files['C:/T/Logs/academy_create_acad1.json']); } catch (e) { }
      return { sent, res, log: files['C:/T/Logs/create_chars.txt'] || '' };
    };
    const r1 = await runCreate([2, 'ok']);
    check(r1.sent.join() === 'First12,Second34' && r1.res && r1.res.result === 'ok' && r1.res.name === 'Second34' && r1.res.forChar === 'First12', `create script: the first name taken -> the next one, result file (${r1.sent.join(' -> ')}, ${r1.res && r1.res.name})`);
    const r2 = await runCreate([1]);
    check(r2.sent.length === 1 && r2.res && r2.res.result === 'fail' && r2.res.slotsFull === true, 'create script: no free character slot -> stops at once, slotsFull in the result file');
    const r3 = await runCreate(['ok']);
    check(r3.sent.join() === 'First12' && r3.res && r3.res.name === 'First12', 'create script: the first name works -> no rename needed');
  }

  // ---------------------------------------------------------------------------------------------------------------- D manager
  console.log('D) academy_api on a scratch install');
  {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'academy_'));
    const DATA = path.join(tmp, 'Scripts', 'data'), LOGS = path.join(tmp, 'Logs'), SET = path.join(tmp, 'Settings');
    [DATA, LOGS, SET, path.join(SET, 'backup'), path.join(tmp, 'Scripts')].forEach(d => fs.mkdirSync(d, { recursive: true }));
    // RECREATE2-2026-11-03: the sandbox pipeline is ON whatever the live switch says (the owner / a session may pause the live manager)
    fs.writeFileSync(path.join(DATA, 'academy.json'), JSON.stringify(Object.assign({}, CFG, { on: true })));
    fs.copyFileSync(path.join(ROOT, 'Scripts', 'data', 'class_tree.json'), path.join(DATA, 'class_tree.json'));
    fs.writeFileSync(path.join(DATA, 'clan_quests.json'), JSON.stringify({ clan: { name: 'MyClan', inviteAllow: ['Someone'] } }));
    const CF = path.join(tmp, 'swarm.config.json');
    fs.writeFileSync(CF, JSON.stringify({ accounts: [{ login: 'quick', character: 'Dagger1', party: 'Dagger1', role: 'tank' }, { login: 'acad1', character: 'Nyxara12', party: 'Nyxara12', role: 'nuker', config: 'Acad1.xml', academy: true, academyMage: true }, { login: 'mylogin62', character: 'Spoiler7', party: 'Spoiler7', role: 'spoiler', config: 'Mylogin62.xml', academy: true }] }, null, 2));
    fs.writeFileSync(path.join(SET, 'Acad1.xml'), '<?xml version="1.0"?>\r\n<Option>\r\n  <ScriptsList><Script><IsEnabled>true</IsEnabled><guid>g1</guid><Name>agent2.js</Name><Path>C:\\x\\agent2.js</Path></Script></ScriptsList>\r\n  <SelectedCharacter>Nyxara12</SelectedCharacter>\r\n</Option>\r\n');
    const calls = [], sends = [];
    const teamMap = () => { const j = JSON.parse(fs.readFileSync(CF, 'utf8')); const m = {}; j.accounts.forEach(a => { m[a.character] = a.party || a.character; }); return m; };
    // the three dashboard writers are stubbed (their own tests cover them); the manager must call them with the right content
    const stubs = { classpage: [], partyplan: [], runstate: [] };
    const stubMod = (name, key) => { const f = require.resolve(path.join(DASH, name)); require.cache[f] = { id: f, filename: f, loaded: true, exports: { post: async (ctx, b) => { stubs[key].push(b); return { ok: true }; } } }; };
    stubMod('classpage_api.js', 'classpage'); stubMod('partyplan_api.js', 'partyplan'); stubMod('runstate_api.js', 'runstate');
    delete require.cache[require.resolve(path.join(DASH, 'academy_api.js'))];
    const AM = require(path.join(DASH, 'academy_api.js'));
    const ctx = { ROOT: tmp, DATA, LOGS, SETTINGS: SET, CONFIG_FILE: CF, teamMap, readStates: () => [], reloadCfg: () => { }, closeWaitMs: 0, rnd: seq([0.11, 0.42, 0.77, 0.31, 0.58, 0.93, 0.05]),
      mcpCall: async (tool, args) => { calls.push(tool + ' ' + path.basename(args.config_path || '')); return 'ok'; }, commandRun: async (b) => { sends.push(b); return { body: {} }; } };
    // 1) setup
    let r = await AM.tick(ctx);
    check(r.acted && r.acted[0] === 'acad1', 'tick 1: the new academy account is set up');
    check(stubs.classpage.length === 1 && stubs.classpage[0].approve === true && stubs.classpage[0].confirm === true && stubs.classpage[0].plan.join() === '39,40' && stubs.classpage[0].name === 'Nyxara12', 'setup: class plan Dark Wizard > Spellhowler, APPROVED (the owner\'s pipeline order)');
    check(stubs.partyplan.length === 1 && stubs.partyplan[0].action === 'set' && stubs.partyplan[0].party === 'Nyxara12' && stubs.partyplan[0].plan.on === true && stubs.partyplan[0].plan.steps.length === 22, 'setup: the academy party plan (22 steps: the owner\'s route with quests + coupon stops, used on Start)');
    check(stubs.runstate.length === 1 && stubs.runstate[0].party === 'Nyxara12' && stubs.runstate[0].on === true, 'setup: its run switch ON');
    const cq = JSON.parse(fs.readFileSync(path.join(DATA, 'clan_quests.json'), 'utf8'));
    check(cq.clan.inviteAllow.includes('Nyxara12') && cq.clan.inviteAllow.includes('Someone'), 'setup: on the clan invite list (the others kept)');
    r = await AM.tick(ctx);
    check(!r.acted.length && stubs.classpage.length === 1, 'tick 2: nothing more while it runs');
    // 2) graduation -> next character
    fs.writeFileSync(path.join(LOGS, 'academy_Nyxara12.json'), JSON.stringify({ name: 'Nyxara12', status: 'graduated', level: 40, classId: 40 }));
    r = await AM.tick(ctx);
    const cfg2 = JSON.parse(fs.readFileSync(CF, 'utf8')), a2 = cfg2.accounts.find(a => a.login === 'acad1'), xml2 = fs.readFileSync(path.join(SET, 'Acad1.xml'), 'utf8');
    check(r.acted[0] === 'acad1' && calls.join('|') === 'close_account Acad1.xml|open_account Acad1.xml', `graduated: close -> open the account (${calls.join(', ')})`);
    check(a2.character !== 'Nyxara12' && a2.party === a2.character && a2.academy === true && cfg2.accounts[0].character === 'Dagger1', `graduated: swarm.config.json now ${a2.character} (its own party, still academy; other accounts untouched)`);
    check(AL.xmlSelected(xml2) === a2.character && /<Name>mkchar_acad1\.js<\/Name>/.test(xml2) && /<Name>agent2\.js<\/Name>/.test(xml2), 'graduated: the XML selects the new name + runs the create script once');
    const mk = fs.readFileSync(path.join(tmp, 'Scripts', 'mkchar_acad1.js'), 'utf8');
    check(mk.includes(JSON.stringify(a2.character)) && /academy_create_acad1\.json/.test(mk) && /CharacterCreate\(NAME, 2, [01], 38,/.test(mk), 'graduated: a create script for a new Dark Elven Mystic with the new name list');
    const M = JSON.parse(fs.readFileSync(path.join(LOGS, 'academy_manager.json'), 'utf8'));
    check(M.accounts.acad1.made === 2 && M.accounts.acad1.history[0].graduated === 'Nyxara12', 'graduated: counted (character 2 on this account) and remembered');
    check(fs.readdirSync(path.join(SET, 'backup')).some(f => /^Acad1\.academy_/.test(f)) && fs.readdirSync(path.join(SET, 'backup', 'swarm_config_history')).length >= 1, 'graduated: backups of the XML and swarm.config.json');
    r = await AM.tick(ctx);
    check(r.acted[0] === 'acad1' && stubs.classpage.length === 2 && stubs.classpage[1].name === a2.character, 'next tick: the new character is set up (its own approved class plan)');
    // 3) the create script had to take another name -> rename
    calls.length = 0;
    fs.writeFileSync(path.join(LOGS, 'academy_create_acad1.json'), JSON.stringify({ result: 'ok', name: 'Takenot99', forChar: a2.character, login: 'acad1' }));
    r = await AM.tick(ctx);
    const a3 = JSON.parse(fs.readFileSync(CF, 'utf8')).accounts.find(a => a.login === 'acad1');
    check(a3.character === 'Takenot99' && AL.xmlSelected(fs.readFileSync(path.join(SET, 'Acad1.xml'), 'utf8')) === 'Takenot99' && calls.length === 2, 'renamed creation: swarm.config.json + XML follow the real name (close -> open)');
    r = await AM.tick(ctx);
    check(stubs.partyplan[stubs.partyplan.length - 1].party === 'Takenot99', 'renamed creation: the real name gets its setup');
    // 4) slots full (deleteGraduate off = the old stop; on = wait + retry, test_academy_loop.js)
    fs.writeFileSync(path.join(DATA, 'academy.json'), JSON.stringify(CFGOFF));
    calls.length = 0;
    fs.writeFileSync(path.join(LOGS, 'academy_create_acad1.json'), JSON.stringify({ result: 'fail', slotsFull: true, reason: 1 }));
    r = await AM.tick(ctx);
    const M2 = JSON.parse(fs.readFileSync(path.join(LOGS, 'academy_manager.json'), 'utf8'));
    check(/no free character slot/.test(M2.accounts.acad1.stopped || '') && calls[0] === 'close_account Acad1.xml', 'no free slot: the loop stops (said in the manager state) and the account is closed');
    r = await AM.tick(ctx);
    check(!r.acted.length, 'stopped: nothing more happens');
    const st = AM.status(ctx);
    check(st.ok && st.accounts.length === 1 && st.accounts[0].stopped, 'GET status: the account with its stop reason');
    check(!stubs.partyplan.some(p => p.party === 'Spoiler7') && !stubs.runstate.some(x => JSON.stringify(x).includes('Spoiler7')) && !stubs.classpage.some(x => x.name === 'Spoiler7'),
      'the manager never touched the invited-only account (Spoiler7: academy: true, no academyMage): no plan, no run switch, no class plan');
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { }
  }

  // ---------------------------------------------------------------------------------------------------------------- E wiring
  console.log('E) wiring');
  {
    check(/var PLAN_KINDS = \[[^\]]*'academy'/.test(src) && /if \(step\.kind === 'academy'\) return planStepAcademy\(step\);/.test(src), 'swarm.js: plan kind academy runs planStepAcademy');
    check(/isAcademy\(n\)\) \{ try \{ return acadCfg\(\)\.funds\.target;/.test(src), 'swarm.js: an academy character asks the givers for academy.json funds.target');
    check(/function academyRosterSync\(\)/.test(src) && /CONFIG\.academy = CONFIG\.academy \|\| \{\}\)\[n\] = true/.test(src), 'swarm.js: new academy accounts join the roster live (clan leader + givers know them)');
    check(/planRun\('academy: first start'\)/.test(src), 'swarm.js: the first start of an academy plan at the first login');
    check(/await giranGo\('start'\)/.test(blk('async function acadToGiran', 'async function acadJoin')) && /planStepOrder\(\{ kind: 'town', town: 'Giran' \}\)/.test(src), 'swarm.js: .giran (town step) + the recorded Giran route to the start (the clan leader invites there)');
    check(PL.KINDS.includes('academy') && PL.INFO.academy, 'planlogic: academy kind + label');
    const srv = fs.readFileSync(path.join(DASH, 'server.js'), 'utf8');
    check(/require\('\.\/academy_api'\)\.tick\(ACADEMY_CTX\(\)\)/.test(srv) && /(?:require|optRequire)\('\.\/academy_api'\)\.handle\(req, res, url, ACADEMY_CTX\(\)\)/.test(srv), 'server.js: the manager tick (30 s) + /api/academy');
    const page = fs.readFileSync(path.join(DASH, 'addaccount.js'), 'utf8');
    check(/value="academy"/.test(page) && /id="aaBAcad"/.test(page) && /bulkAcademy: !!acad/.test(page), 'add-account page: "Academy mage (automatic)" + the bulk academy tick');
    check(fs.existsSync(path.join(ROOT, 'docs', 'guide', 'pages', 'academy.md')), 'guide page docs/guide/pages/academy.md');
  }

  console.log(`\n${n - fails} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
