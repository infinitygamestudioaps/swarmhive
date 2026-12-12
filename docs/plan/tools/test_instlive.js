// INSTLIVE 2026-12-12 (hunting.md INSTLIVE, pages.md #/zaken + #/rift): live Zaken / Rift run files, the owner's fixes, needs with defaults, the API.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const a = SRC.indexOf('// INSTLIVE-PURE-BEGIN'), b = SRC.indexOf('// INSTLIVE-PURE-END');
t('the INSTLIVE pure block exists', a > 0 && b > a);
const P = new Function(SRC.slice(a, b) + '\nreturn { instFixParse, instMarkApply, instNeedState };')();
// parse
t('mark 21 red', JSON.stringify(P.instFixParse('mark 21 red')) === JSON.stringify({ verb: 'mark', id: 21, colour: 'red' }));
t('mark needs a candle 1-36 and red|blue|clear', P.instFixParse('mark 40 red') === null && P.instFixParse('mark 3 green') === null && P.instFixParse('mark 3 clear').colour === 'clear');
t('room 9 / room clear', P.instFixParse('room 9').room === 9 && P.instFixParse('room clear').room === 0 && P.instFixParse('room 16') === null);
t('without needs a name', P.instFixParse('without') === null && P.instFixParse('without Inspector1').name === 'Inspector1');
t('answer <need> <choice with spaces>', (() => { const f = P.instFixParse('answer zk-gather Wait 2 more min'); return f.need === 'zk-gather' && f.pick === 'Wait 2 more min'; })());
t('unknown verbs refused (no free commands through !inst)', P.instFixParse('destroy all') === null && P.instFixParse('') === null);
t('the simple verbs (no retry: nothing reads it)', P.instFixParse('retry') === null && ['skip', 'tanklight', 'jump', 'exit', 'stay', 'pause', 'resume'].every(v => P.instFixParse(v).verb === v));
// mark apply
t('mark apply copies (never edits the run state in place)', (() => { const o = { 4: 'red' }; const n = P.instMarkApply(o, { id: 21, colour: 'blue' }); return o[21] === undefined && n[21] === 'blue' && n[4] === 'red'; })());
t('mark clear removes', P.instMarkApply({ 4: 'red' }, { id: 4, colour: 'clear' })[4] === undefined);
// needs
t('a need is open until answered or its time', P.instNeedState({ until: 2000 }, 1000).open === true);
t('answered = the pick', P.instNeedState({ pick: 'Stop the run', until: 2000 }, 1000).pick === 'Stop the run');
t('time over = the default (the old automatic behaviour)', (() => { const s = P.instNeedState({ until: 2000, def: 'Go on without them' }, 2500); return !s.open && s.pick === 'Go on without them' && s.why === 'default'; })());
t('a need without a time never ends by itself', P.instNeedState({}, 1e12).open === true);
// wiring: live file, needs, fixes
t('the leader writes Logs/inst_live_<kind>_<leader>.json every second', /inst_live_\$\{INST\.kind\}_\$\{liveFileName\(\)\}\.json/.test(SRC) && /setInterval\(\(\) => \{ if \(INST\.on && isLeader\(\) && now\(\) - instWroteAt > 900\) instWrite\(\); \}, 1000\);/.test(SRC));
t('the file holds phase, step, team, board, events, needs, without', /const o = \{ kind: INST\.kind, leader: Me\.Name, on: INST\.on, phase: INST\.phase, step: INST\.step, paused: INST\.paused,[^\n]*\n[^\n]*team: instTeam\(\), board: INST\.board, events: INST\.events\.slice\(-40\),\n\s*needs: /.test(SRC));
t('!inst is a leader-only order', /if \(cmd === '!inst'\) \{[^\n]*\n\s*if \(!isLeader\(\)\) return;\n\s*instFixOrder\(parts\.slice\(1\)\.join\(' '\)\);/.test(SRC));
t('no run = the fix is ignored and said', /if \(!INST\.on\) \{ note\(`inst: no Zaken \/ Rift run is going/.test(SRC));
t('without <name> = benched for this run only', /function benched\(n\) \{ return runHeld\(n\) \|\| handsOffOf\(n\) \|\| benchedHall\(n\) \|\| \(typeof INST !== 'undefined' && instWithout\(n \|\| Me\.Name\)\)/.test(SRC) && /function instWithout\(n\) \{ return INST\.on && !!INST\.without\[n\]; \}/.test(SRC) && /Object\.assign\(INST, \{ on: true, kind, startedAt: now\(\),[^\n]*without: \{\}/.test(SRC));
t('Zaken: marks / room / skip / tanklight change the search', /instTake\(\['mark', 'room', 'skip', 'tanklight'\]\)/.test(SRC) && /zkNext\(D, obs, \{ floor: zkFloorOf\(D, Me\.Z\), at: \{ x: Me\.X, y: Me\.Y \}, skip, room: forceRoom \}\)/.test(SRC) && /const C = c\.room \? rooms\.filter\(r => r\.id === c\.room\) : zkCandidates\(rooms, ob\);/.test(SRC));
t('Zaken: no room fits = ask 3 min (mark / room fixes it) before the run stops', /id: 'zk-none'[^\n]*def: 'Stop the run', waitMs: 180000 \}, runId, \(\) => \{ zkFixes\(\);/.test(SRC));
t('Zaken: missing before the last candle = go on / wait 2 min / stop, 90 s default go on', /id: 'zk-gather'[^\n]*def: 'Go on without them', waitMs: 90000/.test(SRC));
t('Zaken: colour doubt keeps blue by itself, red = a mark', /id: 'zk-doubt-' \+ k\.id[^\n]*\{ label: 'It was red', fix: `mark \$\{k\.id\} red` \}\], def: 'It was blue', waitMs: 120000, block: false/.test(SRC));
t('Zaken: the run is started and always ended (finally)', /if \(zkInst\) instStart\('zaken'/.test(SRC) && /if \(zkInst\) \{ try \{ instEnd\(epicCtl\.result \|\| zkOutcome\); \} catch \(e\) \{ \} \}/.test(SRC));
t('Rift: the owner\'s jump / exit / stay wins the room decision', /const f = instTake\(\['jump', 'exit', 'stay'\]\); if \(f\) \{ dec = f\.verb === 'stay' \? 'fight' : f\.verb;/.test(SRC));
t('Rift: jump / exit during the fight is clicked at once, one at a time', /INST\.onFix = \(f\) => \{ if \(\(f\.verb === 'jump' \|\| f\.verb === 'exit'\) && !INST\.fixBusy\)/.test(SRC) && /INST\.onFix = null;\n\s*const res = \(fight\.got/.test(SRC));
t('Rift: the Post refused = try again / stop, 2 min default stop', /id: 'rift-post'[^\n]*def: 'Stop the run', waitMs: 120000/.test(SRC));
t('Rift: ended after riftRun in every case', /try \{ INST\.onFix = null; if \(instActive\('rift'\)\) instEnd\(res\); \} catch \(e\) \{ \}/.test(SRC));
t('pause waits at the next step', /await instPauseGate\(runId\); zkFixes\(\);/.test(SRC) && /await instPauseGate\(runId\);\n\s*\{ const t0 = now\(\); let miss = \[\];/.test(SRC));
// the catalog + the API
const C = require(path.join(ROOT, 'Dashboard', 'commands.js'));
const cat = (C.COMMANDS || C.CATALOG || C.commands || []).find ? (C.COMMANDS || C.CATALOG || C.commands).find(x => x.id === 'instfix') : null;
const CJ = fs.readFileSync(path.join(ROOT, 'Dashboard', 'commands.js'), 'utf8');
t('commands.js: instfix = "!inst {fix}", leader, party, asks first', /\{ id: 'instfix', cat: 'raid', kind: 'swarm', title: 'Fix the running Zaken \/ Rift run', tpl: '!inst \{fix\}', handler: 'leader', targets: \['party'\], def: 'party', safety: 'confirm'/.test(CJ) || !!cat);
const SV = fs.readFileSync(path.join(ROOT, 'Dashboard', 'server.js'), 'utf8');
t('server.js serves /api/instlive (key checked) and the page files', /optRequire\('\.\/instlive_api'\)/.test(SV) && /url\.pathname === '\/instpage\.js' \|\| url\.pathname === '\/instpage\.css'/.test(SV));
const API = require(path.join(ROOT, 'Dashboard', 'instlive_api.js'));
t('API: a zaken_runs.log line -> a run row', (() => { const r = API.zakenRunRow('2026-12-12T12:00:00.000Z\tTankx\t29176\tdead\tsearch 312 s\treds 2\tblues 4\troom 9\tcandles 4R 9R 21B 18B\tkill 21.4 min after the entry\tin 1500: Tankx,Healx\tout: -'); return r && r.leader === 'Tankx' && r.reds === 2 && r.blues === 4 && r.room === '9' && r.candles.length === 4 && r.inRange.length === 2 && r.outRange.length === 0 && r.mode === 'Day 60'; })());
t('API: rift.log -> runs per leader (start .. end)', (() => { const rs = API.riftRuns(['2026-12-12T10:00:00Z\tShaded\tstart Recruit rooms=any reenter=false runs=1', '2026-12-12T10:05:00Z\tShaded\tentered Recruit (entry 1)', '2026-12-12T10:06:00Z\tShaded\troom 3 boss=false -> fight', '2026-12-12T10:20:00Z\tShaded\tend: 1 entry, last one 3 rooms']); return rs.length === 1 && rs[0].tier === 'Recruit' && rs[0].entries === 1 && rs[0].rooms.length === 1 && /1 entry/.test(rs[0].result); })());
t('API: a live file older than 10 s is not fresh', API.liveMark({ updatedAt: new Date(1000).toISOString() }, 12000).fresh === false && API.liveMark({ updatedAt: new Date(5000).toISOString() }, 12000).fresh === true);
t('API: only zaken / rift', API.ILX.kinds.join() === 'zaken,rift');
// the pages (pages.md #/zaken, #/rift)
const IX = fs.readFileSync(path.join(ROOT, 'Dashboard', 'index.html'), 'utf8'), IP = fs.readFileSync(path.join(ROOT, 'Dashboard', 'instpage.js'), 'utf8');
t('index.html: Zaken + Rift tabs, the route hook and the page files', /data-tab="zaken"/.test(IX) && /data-tab="rift"/.test(IX) && /window\.InstPage && InstPage\.route\(kind, arg\)/.test(IX) && /<script src="\/instpage\.js"><\/script>/.test(IX));
t('navgroups: Zaken + Rift in Hunting', /'raids', 'zaken', 'rift', 'kamaloka'/.test(fs.readFileSync(path.join(ROOT, 'Dashboard', 'navgroups.js'), 'utf8')));
t('page: every order asks first (confirmOrder, party:<leader>), fixes as !inst', /okd = await confirmOrder\('party:' \+ leader, cmd, label\)/.test(IP) && /order\(fx\.dataset\.iplead, '!inst ' \+ fx\.dataset\.ipfix/.test(IP) && !/\balert\(|\bconfirm\(|\bprompt\(/.test(IP.replace(/confirmOrder\(/g, '')));
t('page: each need shows its default and when (a live countdown)', /Automatically in \$\{clk\('until', n\.until\)\}: /.test(IP) && /<b>\$\{E\(defLabel\)\}<\/b>/.test(IP) && /const defLabel = same\.length === 1 \? same\[0\]\.label : n\.def;/.test(IP));
t('page: the view is swapped only on a data change, never under a finger or an open menu; no aria-live on the whole view', /if \(S\.down \|\| S\.pop\) \{ clocks\(\); return; \}/.test(IP) && !/id=\"ipView\" aria-live/.test(IP) && /function clocks\(\)/.test(IP));
t('page: Enter / Space open a candle or room menu', /\(e\.key === 'Enter' \|\| e\.key === ' '\) && e\.target\.closest && e\.target\.closest\('\[data-ipcandle\],\[data-iproom\]'\)/.test(IP));
t('page: a 45 px hit area on every candle', /r=\"72\" class=\"ip-hit\"/.test(IP));
t('page: a silent dashboard shows as not live', /function dashOk\(\)/.test(IP) && /No answer from the dashboard for/.test(IP));
t('page: a stale leader report is shown', /has not reported for/.test(IP));
console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
