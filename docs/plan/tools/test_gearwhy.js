// GEARWHY / STOPPLAIN-2026-12-10 guard (pages.md party card, WORKPLAN P4.2; Grigory 2026-12-04 16:43-19:41: "leader with adena, !gearup, party
// just stands" + "Stopped" not obvious next to the red Stop button). The party card says plainly that a party is stopped, and what every member's
// last gear-up did (bought / nothing and why / could not).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (m, c, x) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + (x !== undefined ? ' - ' + JSON.stringify(x) : '')); } };

const SW = rd('Scripts_dev/swarm.js');
t('bot: gearLastSet keeps { at, msg, ok } in state.gearLast', /function gearLastSet\(msg, ok\) \{ try \{ state\.gearLast = \{ at: new Date\(\)\.toISOString\(\), msg: String\(msg \|\| ''\)\.slice\(0, 300\), ok: ok !== false \}/.test(SW));
t('bot: every !gearup result is recorded (member + leader), and the leader\'s "could not get the team to Giran"', (SW.match(/const r = await gearUpgrade\('!gearup'\); gearLastSet\(r\.msg, r\.ok\);/g) || []).length === 2 && /gearLastSet\('could not get the team to Giran/.test(SW));
t('bot: swarm_state carries gearLast for 1 h', /gearLast: state\.gearLast && Date\.now\(\) - \(Date\.parse\(state\.gearLast\.at\) \|\| 0\) < 3600000 \? state\.gearLast : null/.test(SW));

// the party card: run warnLine on stubs
const PSJ = rd('Dashboard/partystatus.js');
const i = PSJ.indexOf('  function warnLine('), j = PSJ.indexOf('  function banner(');
t('party card: warnLine found', i > 0 && j > i);
const NOW = Date.parse('2026-12-10T12:00:00Z');
const mk = (chars) => new Function('AC', 'charsOf', 'esc', PSJ.slice(i, j) + '\nreturn warnLine;')(() => ({ srvNow: () => NOW }), () => chars, (s) => String(s).replace(/</g, '&lt;'));
const ago = (m) => new Date(NOW - m * 60000).toISOString();
let h = mk([{ name: 'Leader', gearLast: { at: ago(3), msg: 'nothing to buy: no gear plan row for C grade (Gear page)', ok: true } }, { name: 'Healer', gearLast: { at: ago(5), msg: 'not enough adena (needs 1,200,000)', ok: false } }, { name: 'Old', gearLast: { at: ago(45), msg: 'bought Karmian set', ok: true } }])('Leader');
t('party card: ONE gear-up line with every member\'s reason (C-grade missing, no adena)', (h.match(/psb-gear/g) || []).length === 1 && /Leader: nothing to buy: no gear plan row for C grade/.test(h) && /Healer: not enough adena/.test(h), h);
t('party card: a failed one makes the line red (bad), the age is the newest one', /psb-gear bad/.test(h) && /\(3 min ago\)/.test(h));
t('party card: results older than 30 min are not shown', !/Old:/.test(h));
h = mk([{ name: 'Leader', gearLast: { at: ago(1), msg: 'bought Mithril Ring', ok: true } }])('Leader');
t('party card: all fine = a plain (not red) line', /class="psb-gear"/.test(h) && !/bad/.test(h));
t('party card: no gear-up = no line', mk([{ name: 'Leader' }])('Leader') === '');
t('party card: the line is styled', /\.psb-gear \{/.test(rd('Dashboard/partystatus.css')) && /\.psb-gear\.bad \{/.test(rd('Dashboard/partystatus.css')));

// STOPPLAIN: the stopped line is loud and names the green Start button
const RS = rd('Dashboard/runswitch.js'), RC = rd('Dashboard/runswitch.css');
t('Stopped line: "STOPPED - does nothing until you press ▶ Start (green button)"', (RS.match(/○ STOPPED — does nothing until you press ▶ Start \(green button\)/g) || []).length === 2 && !/○ Stopped — does nothing until you press Start/.test(RS));
t('Stopped line: amber background, bold (not a pale line)', /\.runline\.off \{[^}]*background: (?:#e8b04a|var\(--warn, #e8b04a\));[^}]*font-weight: 700;/.test(RC)   /* ONESKIN-2026-12-10 (D5): the amber is the --warn token now */);

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
