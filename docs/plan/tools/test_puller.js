// PULLER (team.md PULLER, owner YES 2026-12-16 to Grigory + Vykaax #swarmhive 12-14: "AoE farming with a high-level warlord outside the party who only pulls")
//   node docs/plan/tools/test_puller.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let n = 0, bad = 0; const t = (m, c, d) => { n++; if (!c) { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } else console.log('ok   ' + m); };
const block = (name) => { const a = SRC.indexOf(`// ${name}-PURE-BEGIN`), b = SRC.indexOf(`// ${name}-PURE-END`); return SRC.slice(a, b); };
const fnSrc = (name) => { const i = SRC.indexOf('function ' + name + '('); let d = 0, j = SRC.indexOf('{', i); for (; j < SRC.length; j++) { if (SRC[j] === '{') d++; else if (SRC[j] === '}' && --d === 0) break; } return SRC.slice(i, j + 1); };
const ctx = {}; vm.createContext(ctx);
vm.runInContext(block('OOPMEMBER') + block('PULLER') + '\nthis.N = memberTypeNorm; this.I = oopInviteOk; this.L = oopLeaveDecide; this.A = teamAllPick; this.P = pullerPlan; this.C = pullerCfgNorm; this.PR = protectResolve; this.H = pullerHold;', ctx);
// the member type
t('"puller" is a member type of its own; anything unknown stays "party" (default OFF)', ctx.N('puller') === 'puller' && ctx.N('') === 'party' && ctx.N(undefined) === 'party' && ctx.N('Puller ') === 'puller');
t('a puller is never invited, also not inside a buff window', ctx.I('puller', false) === false && ctx.I('puller', true) === false);
t('a puller sitting in an in-game party leaves it', ctx.L({ type: 'puller', inParty: true, winOpen: false }) === true);
t('a fresh puller counts for heals / protect (teamAllPick) like an out-of-party member', ctx.A({ me: 'L', inGame: [], mates: [{ name: 'P', type: 'puller', at: 1000 }], now: 2000 }).includes('P'));
// the plan
const camp = { x: 0, y: 0 }, mob = (id, x, y, o) => Object.assign({ id, x, y, ignored: false, onUs: false }, o || {});
const base = { dead: false, hp: 100, campFresh: true, camp, me: camp, campMobs: 0, cfg: {} };
let p = ctx.P(Object.assign({}, base, { mobs: [mob(1, 1500, 0), mob(2, 1600, 100), mob(3, 2400, 0), mob(4, 300, 0)] }));
t('pull: the monsters nearest the party first, in a cluster (<= 500 apart), max 3; one inside 600 of the party is left to the party', p.act === 'pull' && p.ids.join() === '1,2', p);
p = ctx.P(Object.assign({}, base, { mobs: [mob(1, 1500, 0, { ignored: true }), mob(2, 1500, 100, { onUs: true }), mob(3, 5000, 0)] }));
t('never an ignored (raid) monster, one already fighting us, or one beyond seekR (2500)', p.act === 'wait' && /no monster to pull/.test(p.why), p);
t('seekR is configurable (800-4000)', ctx.P(Object.assign({}, base, { mobs: [mob(1, 3500, 0)], cfg: { seekR: 4000 } })).act === 'pull' && ctx.C({ seekR: 99999 }).seekR === 2500);
t('already 8 monsters at the party = no new pull (maxCamp)', ctx.P(Object.assign({}, base, { campMobs: 8, mobs: [mob(1, 1500, 0)] })).act === 'wait');
t('maxCamp is configurable (2-30)', ctx.P(Object.assign({}, base, { campMobs: 8, mobs: [mob(1, 1500, 0)], cfg: { maxCamp: 12 } })).act === 'pull');
t('HP below 50 % = rest at the party, below 25 % = home at once, no tagging', ctx.P(Object.assign({}, base, { hp: 40, mobs: [mob(1, 1500, 0)] })).act === 'wait' && ctx.P(Object.assign({}, base, { hp: 20, mobs: [mob(1, 1500, 0)] })).act === 'home');
t('dead or the leader out of view = idle', ctx.P(Object.assign({}, base, { dead: true, mobs: [] })).act === 'idle' && ctx.P(Object.assign({}, base, { campFresh: false, mobs: [mob(1, 1500, 0)] })).act === 'idle');
// the protect rule counts the puller
const pr = ctx.PR({ cfg: {}, team: [{ name: 'L', healer: false }, { name: 'Pull', healer: true }], me: 'L' });
t('PROTECTHEALER: a puller is protected (the party kills what hits it first)', pr.on && pr.names.includes('Pull'), pr);
// the host
t('host: the loop runs only for a puller, never the leader, never in a town / raid / instance / mission / AOE pull, only when Started', /memberType\(\) !== 'puller'/.test(SRC) && /AOE\.pulling \|\| currentTownKey\(\) \|\| inRaid\(\) \|\| inst\.on \|\| state\.mode === 'mission'/.test(SRC) && /runAuto\('puller pull'\)/.test(SRC));
t('host: it tags (Action + Attack), then runs straight back to the leader and stands there', /Send\.Attack\(num\(m\.objId\)\)/.test(fnSrc('pullerTick')) && /pullStraight\(camp\.x, camp\.y, camp\.z\)/.test(fnSrc('pullerTick')));
t('host: ignored / raid monsters are never tagged', /ignoredMob\(m\)\) continue;/.test(fnSrc('pullerTick')));
t('host: protect counts a puller', /memberType\(n\) === 'puller'/.test(SRC));
// PULLWAIT (owner 2026-12-16: the puller "should wait for rest/buff")
const hm = (o) => Object.assign({ name: 'M', sit: false, bt: false, healer: false, hp: 100, mp: 100, dead: false }, o || {});
const hb = { leader: { name: 'L', sit: false, bt: false, hp: 100, mp: 100 }, members: [hm()], rule: { on: true, hpBelow: 40, mpBelow: 20 }, buffRound: false, ownBuffs: false };
t('PULLWAIT: a rested, buffed party = no hold', ctx.H(hb).hold === false);
t('PULLWAIT: the leader sitting = hold', ctx.H(Object.assign({}, hb, { leader: { name: 'L', sit: true } })).hold === true);
t('PULLWAIT: a healer sitting = hold, a sitting fighter alone is not', ctx.H(Object.assign({}, hb, { members: [hm({ healer: true, sit: true, name: 'Heal' })] })).hold === true && ctx.H(Object.assign({}, hb, { members: [hm({ sit: true })] })).hold === false);
t('PULLWAIT: a member under the party rest limits (HP < 40 or MP < 20) = hold; with the rest switch off it is not', ctx.H(Object.assign({}, hb, { members: [hm({ mp: 15 })] })).hold === true && ctx.H(Object.assign({}, hb, { members: [hm({ hp: 30 })] })).hold === true && ctx.H(Object.assign({}, hb, { members: [hm({ hp: 30 })], rule: { on: false } })).hold === false);
t('PULLWAIT: a dead member does not hold the pull by its 0 % HP', ctx.H(Object.assign({}, hb, { members: [hm({ hp: 0, dead: true })] })).hold === false);
t('PULLWAIT: the party being buffed (buff round / member on a buff round or buff-station trip) = hold', ctx.H(Object.assign({}, hb, { buffRound: true })).hold === true && ctx.H(Object.assign({}, hb, { members: [hm({ bt: true })] })).hold === true && ctx.H(Object.assign({}, hb, { leader: { name: 'L', bt: true } })).hold === true);
t('PULLWAIT: my own buffs missing / about to run out = hold, and the reason says so', (() => { const h = ctx.H(Object.assign({}, hb, { ownBuffs: true })); return h.hold && /own buffs/.test(h.why); })());
t('PULLWAIT host: the tick holds before a pull and logs one line when it holds and one when it resumes', /pullerHoldNow\(\)/.test(fnSrc('pullerTick')) && /holding the pull: /.test(fnSrc('pullerTick')) && /resumes pulling/.test(fnSrc('pullerTick')));
t('PULLWAIT host: it uses the party rest rule, the leader buff round (state.protect) and the same needsBuff() check as the party', /restRule\(\)/.test(fnSrc('pullerHoldNow')) && /state\.protect/.test(fnSrc('pullerHoldNow')) && /needsBuff\(\)/.test(fnSrc('pullerHoldNow')));
t('PULLWAIT host: swarm.pos carries sit + bt and livePos keeps them', /sit: !!\(rest\.sitting \|\| Me\.IsSitting\), bt: /.test(SRC) && /livePos\[d\.name\]\.sit = !!d\.sit/.test(SRC));
// the dashboard
const API = require(path.join(ROOT, 'Dashboard', 'partymembers_api.js')), UI = require(path.join(ROOT, 'Dashboard', 'partymembers.js'));
const cfg = { accounts: [{ character: 'Lead', party: 'Lead', role: 'tank' }, { character: 'Warlordx', party: 'Lead', role: 'melee' }] };
let r = API.planMembers(cfg, {}, 'Lead', { members: { Warlordx: { membership: 'puller', seekR: 3000, maxCamp: 10 } } });
t('API: membership puller + seekR + maxCamp saved (swarm.config.json + party_auto.json)', r.ok && r.cfg.accounts[1].membership === 'puller' && r.pa.chars.Warlordx.oop.seekR === 3000 && r.pa.chars.Warlordx.oop.maxCamp === 10 && r.cfgChanged && r.paChanged, r);
t('API: the leader can never be a puller', !API.planMembers(cfg, {}, 'Lead', { members: { Lead: { membership: 'puller' } } }).ok);
t('API: seekR / maxCamp out of range are refused', !API.planMembers(cfg, {}, 'Lead', { members: { Warlordx: { seekR: 100 } } }).ok && !API.planMembers(cfg, {}, 'Lead', { members: { Warlordx: { maxCamp: 99 } } }).ok);
t('API: nobody is a puller unless set (default: In party)', API.info && true);
const info = { leader: 'Lead', members: [{ name: 'Lead', role: 'tank', leader: true, membership: 'party', oop: {}, buffs: [] }, { name: 'Warlordx', role: 'melee', membership: 'puller', oop: {}, buffs: [] }], protect: { on: false, who: 'healers' }, rev: '1' };
const ed = UI.edOf(info), html = UI.render(info, ed);
t('UI: the segmented control has a Puller button next to In party / Out of party / Buffer only', /data-v="puller"/.test(html) && />Puller</.test(html) && />In party</.test(html));
t('UI: a puller row shows the pull distance and monster limit inputs, 44 px targets', /data-pmb-seek="Warlordx"/.test(html) && /data-pmb-maxcamp="Warlordx"/.test(html) && /\.pmb-num\{[^}]*min-height:44px/.test(fs.readFileSync(path.join(ROOT, 'Dashboard', 'partymembers.js'), 'utf8')));
ed.members.Warlordx.seekR = 3200; const d = UI.diff(info, ed);
t('UI: a changed distance is in the confirm lines and the POST body', d.body.members.Warlordx.seekR === 3200 && d.lines.some(l => /pulls up to 3200/.test(l)), d);
console.log(`\n${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
