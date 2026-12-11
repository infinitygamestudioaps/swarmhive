// CALMCARD-2026-12-10 guard (pages.md DESIGN2026 D3): the calm party card stays.
//   status first (state line + "Why idle?"), ONE action row [run controls] [Settings] [Plan] [Orders fold] + the visible Call the runner,
//   every other order inside the Orders fold (still confirmOrder), HOLD / Hands off neutral (amber when on), PartyHealth.whyIdle rules.
//   node docs/plan/tools/test_calmcard.js            (the live check: mobile_check/calmcard_cdp.mjs)
'use strict';
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', '..', '..', 'Dashboard');
const rd = (f) => fs.readFileSync(path.join(D, f), 'utf8');
let n = 0, bad = 0;
const t = (msg, cond) => { n++; if (!cond) { bad++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const html = rd('index.html'), rs = rd('runswitch.js'), rcss = rd('runswitch.css');
const H = require(path.join(D, 'partyhealth.js'));

// ---- the card markup (index.html party card)
const a = html.indexOf('<div class="win pcard">'), card = html.slice(a, html.indexOf('<div class="pwrap">', a));
const iState = card.indexOf('<div class="pstate">'), iAct = card.indexOf('<div class="act">'), iFold = card.indexOf('<details class="pords">'), iFoldEnd = card.indexOf('</div></details>');
t('status first: the state strip (.pstate) comes before the action row', iState > 0 && iAct > iState);
t('state strip = RunSwitch.partyLine + RunSwitch.whyIdleLine', /<div class="pstate">\$\{window\.RunSwitch \? RunSwitch\.partyLine\(leader\)[^`]*RunSwitch\.whyIdleLine\(leader\)/.test(card));
t('the state line is no longer in the banner strip (shown once)', !/<div class="pbanners">\$\{window\.RunSwitch \? RunSwitch\.partyLine/.test(card));
const row = card.slice(iAct, iFold);
t('action row before the fold = run controls, Settings, Plan (nothing else)', /RunSwitch\.partyButton\(leader\)/.test(row) && /PartySettings\.button\(leader\)/.test(row) && /PartyPlan\.button\(leader\)/.test(row)
  && !/data-quick|LiveParty|TradePage|OrdersView|UpgradePage|FrenzyReady|ccsheetbtn|RunnerCall/.test(row));
const fold = card.slice(iFold, iFoldEnd);
t('Orders fold summary in the game button skin ("Orders ▾")', /<summary class="btn"[^>]*>[^<]*\$\{GI\(UI\.menuAction, 'sm'\)\} Orders ▾<\/summary>/.test(fold));
const quick = ['!status', '!level', '!supply', '!collect', '!classchange', '!buff', '!park start', '!formation rows', '!hunthere'];
t('every quick order is inside the fold (' + quick.length + ')', quick.every(q => fold.includes('|' + q + '|')));
t('Live, Trade, Orders, Gear up, Frenzy ready, Commands and Do are inside the fold', ['LiveParty.button', 'TradePage.button', 'OrdersView.button', 'UpgradePage.partyButton', 'FrenzyReady.partyButton', 'data-cmdsheet', 'class="pdo"'].every(s => fold.includes(s)));
t('Call the runner stays VISIBLE on the card (RUNNERBTN owner rule), right after the fold', /<\/div><\/details>\$\{window\.RunnerCall \? RunnerCall\.button\(leader\) : ''\}/.test(card));
t('quick orders still go through confirmOrder (data-quick handler unchanged)', /const q = e\.target\.closest\('\[data-quick\]'\)/.test(html) && /confirmOrder/.test(html));
t('an open fold survives refreshes (patch keeps DETAILS open)', /if \(fromEl\.tagName === 'DETAILS'\) \{ if \(fromEl\.open\) toEl\.setAttribute\('open', ''\)/.test(html));
t('open fold spans the row; the runner has its own row (no stretched Settings / Plan)', /\.pords\[open\] \{ grid-column: 1 \/ -1;/.test(html) && /^\.whead\.phead > \.act > \.rcwrap \{ grid-column: 1 \/ -1; \}/m.test(html));
t('phone: fold summary + fold links 44 px', /\.pords-box > a, \.whead\.phead > \.act > \.pords > summary \{ min-height: 44px;/.test(html));

// ---- HOLD / Hands off = modes, not green
t('HOLD, party Hands off and character Hands off carry the runmode class', /class="runsw runmode \$\{hold \?/.test(rs) && /class="runsw runmode \$\{allHo \?/.test(rs) && /class="runsw runmode \$\{on \? 'on' : 'off'\}" data-runsw="handsoff"/.test(rs));
t('runmode off = bronze game button (no green), on = amber', /\.runsw\.runmode\.off \{[^}]*border-image: url\('\/icons\/L2UI_CT1\/Button_DF\.png'\)/.test(rcss) && /\.runsw\.runmode\.on \{ background: (?:#e8b04a|var\(--warn, #e8b04a\));/.test(rcss) && !/\.runsw\.runmode\.off \{[^}]*#1f5f2e/.test(rcss));
t('Start / Stop keep their colours (STOPPLAIN: green Start, red Stop)', /\.runsw\.off \{ background: #1f5f2e;/.test(rcss) && /\.runsw\.on \{ background: #6a1f1f;/.test(rcss));
t('party Hands off label fits the row ("✋ Hands off")', /'▶ Hive back on' : '✋ Hands off'\}/.test(rs));

// ---- Why idle? (PartyHealth.whyIdle, pure)
const hp = (o) => H.partyHealth(Object.assign({ on: true, members: [{ name: 'A', ageSec: 2 }, { name: 'B', ageSec: 2 }] }, o));
const L = (o) => Object.assign({ name: 'A', task: 'idle', ageSec: 2, notes: [] }, o);
t('working leader = no line', H.whyIdle({ health: hp({}), leader: L({ task: 'hunting at Cruma Tower' }) }) === null);
t('stopped = no line (the state line already says it)', H.whyIdle({ health: hp({ on: false }), leader: L() }) === null);
t('nobody reports = no line (grey state line says it)', H.whyIdle({ health: H.partyHealth({ on: true, members: [{ name: 'A', ageSec: 999 }] }), leader: L({ ageSec: 999 }) }) === null);
t('all hands off = no line', H.whyIdle({ health: hp({ handsOff: ['A', 'B'] }), leader: L() }) === null);
const wh = H.whyIdle({ health: hp({ hold: true }), leader: L() });
t('HOLD = "HOLD is on ..."', !!wh && /^HOLD is on/.test(wh.text) && wh.cls === 'warn');
const wd = H.whyIdle({ health: hp({ members: [{ name: 'A', ageSec: 2, dead: true }, { name: 'B', ageSec: 2 }] }), leader: L({ dead: true }) });
t('dead leader = red line naming him', !!wd && wd.cls === 'bad' && /The leader A is dead/.test(wd.text));
const wn = H.whyIdle({ health: hp({}), leader: L({ notes: ['20:01:05 could not walk to the spot: no route', '20:02 finding a new path'] }) });
t('idle leader with a failure note = that note (time stripped, path retries ignored)', !!wn && /Last: could not walk to the spot: no route$/.test(wn.text));
const wi = H.whyIdle({ health: hp({}), leader: L(), held: ['B'] });
t('idle leader, no note = what to press + who stopped on their own', !!wi && /press ▶ Start again/.test(wi.text) && /Stopped on their own: B\./.test(wi.text));
t('leader not reporting while others do = says the others wait', /does not report/.test((H.whyIdle({ health: hp({ members: [{ name: 'A', ageSec: 999 }, { name: 'B', ageSec: 2 }] }), leader: L({ ageSec: 999 }) }) || {}).text || ''));
t('RunSwitch.whyIdleLine renders the line (escaped) and is exported', /function whyIdleLine\(leader\)/.test(rs) && /<div class="whyidle \$\{w\.cls\}" role="status"><b>Why idle\?<\/b> \$\{E\(w\.text\)\}/.test(rs) && /window\.RunSwitch = \{[^}]*whyIdleLine/.test(rs));
t('.whyidle styled with an even border (no side stripe)', /\.whyidle \{[^}]*border: 1px solid/.test(rcss) && !/\.whyidle \{[^}]*border-left/.test(rcss));
console.log(`\n${n - bad}/${n} ok`);
process.exit(bad ? 1 : 0);
