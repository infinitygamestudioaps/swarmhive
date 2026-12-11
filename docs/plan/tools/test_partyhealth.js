// TRUSTSTATUS-2026-12-10 guard (pages.md DESIGN2026 D1, WORKPLAN P6.1): one party health state; no green "Running" while nobody reports;
// the header counts "switched on · reporting"; Overview shows "—" rates and "No data" with nobody online; "not reporting" is grey, said once.
'use strict';
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', '..', '..', 'Dashboard');
const rd = (f) => fs.readFileSync(path.join(D, f), 'utf8');
const H = require(path.join(D, 'partyhealth.js'));
let ok = 0, bad = 0;
const t = (name, cond) => { if (cond) { ok++; console.log('ok   ' + name); } else { bad++; console.log('FAIL ' + name); } };
const M = (name, ageSec, dead) => ({ name, ageSec, dead: !!dead });
const NOW = Date.parse('2026-12-10T16:00:00');

// A: the state per party
t('A off = stopped', H.partyHealth({ on: false, members: [M('a', 1)] }).key === 'stopped');
t('A on, nobody reports = nodata (never working)', H.partyHealth({ on: true, members: [M('a', 1126461), M('b', null)] }).key === 'nodata');
t('A nodata carries when the party last reported', H.partyHealth({ on: true, nowMs: NOW, members: [M('a', 3600), M('b', 7200)] }).lastAt === NOW - 3600 * 1000);
t('A never reported = lastAt null -> "never"', H.partyHealth({ on: true, members: [M('a', null)] }).lastAt === null && H.lastKnown(null) === 'never');
t('A on, everyone reports = working', H.partyHealth({ on: true, members: [M('a', 2), M('b', 5)] }).key === 'working');
t('A on, some do not report = partial with counts', (() => { const r = H.partyHealth({ on: true, members: [M('a', 2), M('b', 500), M('c', 4)] }); return r.key === 'partial' && r.reporting === 2 && r.total === 3; })());
t('A a reporting member dead = dead (beats partial)', H.partyHealth({ on: true, members: [M('a', 2, true), M('b', 500)] }).key === 'dead');
t('A a dead member who no longer reports is not counted as dead', H.partyHealth({ on: true, members: [M('a', 900, true), M('b', 2)] }).key === 'partial');
t('A every member hands off = handsoff', H.partyHealth({ on: true, handsOff: ['a', 'b'], members: [M('a', 2), M('b', 2)] }).key === 'handsoff');
t('A hold with everyone reporting = hold', H.partyHealth({ on: true, hold: true, members: [M('a', 2)] }).key === 'hold');
t('A the 30 s limit is the header\'s', H.LIMIT_SEC === 30 && H.partyHealth({ on: true, members: [M('a', 30)] }).key === 'working' && H.partyHealth({ on: true, members: [M('a', 31)] }).key === 'nodata');
t('A lastKnown: same day = HH:MM, other day = "D Mon HH:MM"', H.lastKnown(NOW - 3600e3, NOW) === '15:00' && /^\d+ Nov \d\d:\d\d$/.test(H.lastKnown(Date.parse('2026-11-27T15:52:00'), NOW)));

// B: the header count
const hc = H.headerCount([{ leader: 'a', on: true, members: ['a', 'b'] }, { leader: 'c', on: true, members: ['c'] }, { leader: 'd', on: false, members: ['d'] }],
  [{ name: 'a', ageSec: 900 }, { name: 'b', ageSec: 3 }, { name: 'c', ageSec: 999 }, { name: 'd', ageSec: 1 }]);
t('B header: "2/3 switched on · 1 reporting"', hc.text === '2/3 switched on · 1 reporting');
t('B header: 27 on, nobody reports = "27/27 switched on · 0 reporting"', H.headerCount(Array.from({ length: 27 }, (_, i) => ({ leader: 'p' + i, on: true, members: ['p' + i] })), []).text === '27/27 switched on · 0 reporting');

// C: the pages use it
const rs = rd('runswitch.js'), css = rd('runswitch.css'), ix = rd('index.html'), sv = rd('server.js');
t('C party line: nodata = grey "Switched on · no data since …", never "● Running"', /if \(H && H\.key === 'nodata'\) return `<div class="runline nodata"[^\n]*◌ Switched on · no data since \$\{E\(PartyHealth\.lastKnown\(H\.lastAt\)\)\}/.test(rs));
t('C party line: partial says "N of M report"', /H\.key === 'partial'\) txt = `● Running · \$\{H\.reporting\} of \$\{H\.total\} report/.test(rs));
t('C header uses headerCount (no "parties running" any more)', /PartyHealth\.headerCount\(d\.parties/.test(rs) && !/parties'\} running/.test(rs));
t('C runline.nodata is grey (not the green .on)', /\.runline\.nodata \{ color: #c9c3b4;/.test(css));
t('C index.html loads partyhealth.js before partystatus.js', ix.indexOf('<script src="/partyhealth.js">') > 0 && ix.indexOf('<script src="/partyhealth.js">') < ix.indexOf('<script src="/partystatus.js">'));
t('C server serves /partyhealth.js', /url\.pathname === '\/partyhealth\.js'/.test(sv));
const ov = rd('overview.js'), act = rd('activity.js'), ps = rd('partystatus.js'), psc = rd('partystatus.css');
t('C Overview: a party with nobody online is "No data", not "Hunting"', /const a = !p\.online \? \{ ic: 'icon\/action006', n: 'No data' \}/.test(ov));
t('C Overview: rate tiles show "—" when nobody reports', /const stale = !T\.online/.test(ov) && /if \(stale && RATE\[k\]\) el\.querySelector\('\.v'\)\.textContent = '—'/.test(ov));
t('C member row: offline is grey "offline · <age>", not red', /if \(!live\(c\)\) return \{ ic: UI\.idle, cls: 'off', h: `offline · /.test(act) && /\.mem2 \.task\.ps-act\.off \.ps-txt/.test(psc));
t('C party banner: leader not reporting is grey (.psb.off), not red', /o\.cls = 'off'; o\.key = 'off';/.test(ps) && /\.psb\.off \{/.test(psc));

console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
