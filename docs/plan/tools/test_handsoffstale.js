// Guard for safety.md S11 HANDSOFFSTALE (owner 2026-12-12): "In game" with no game client running for > 10 min is SAID on the party card and the
// character page with the Out of game button; the switch is only changed by the owner (S7). node docs/plan/tools/test_handsoffstale.js
const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', '..', '..', 'Dashboard');
const { cmStaleRows, STALE_MS } = require(path.join(D, 'cmstale.js'));
const SRV = fs.readFileSync(path.join(D, 'server.js'), 'utf8'), HTML = fs.readFileSync(path.join(D, 'index.html'), 'utf8'), MOD = fs.readFileSync(path.join(D, 'cmstale.js'), 'utf8');
let ok = 0, bad = 0; const t = (n, c) => { if (c) { ok++; console.log('ok   ' + n); } else { bad++; console.log('FAIL ' + n); } };
const M = 60000;
t('the limit is 10 min', STALE_MS === 10 * M);
// the Tank1 replay: ingame since 2026-10, no l2.exe, hook loop brake
let down = {};
t('first look: not said yet (could be logging in)', cmStaleRows({ Tank1: 'ingame' }, { Tank1: { state: 'braked' } }, down, 0).length === 0 && down.Tank1 === 0);
t('9 min without a client: not yet', cmStaleRows({ Tank1: 'ingame' }, { Tank1: { state: 'waiting' } }, down, 9 * M).length === 0);
const r = cmStaleRows({ Tank1: 'ingame' }, { Tank1: { state: 'braked' } }, down, 11 * M);
t('Tank1 replay: 11 min without a client = said, with the minutes', r.length === 1 && r[0].name === 'Tank1' && r[0].mins === 11 && /switched to In game, but no game client runs \(11 min\) - the bot keeps hands off/.test(r[0].text));
t('a client in game resets the clock', cmStaleRows({ Tank1: 'ingame' }, { Tank1: { state: 'ingame' } }, down, 12 * M).length === 0 && down.Tank1 === undefined);
down = { Tank1: 0 };
t('a client starting (logging in) is not stale', cmStaleRows({ Tank1: 'ingame' }, { Tank1: { state: 'starting' } }, down, 30 * M).length === 0);
down = { Tank1: 0 };
t('switched back to Out of game: forgotten, never said', cmStaleRows({ Tank1: 'oog' }, { Tank1: { state: 'oog' } }, down, 30 * M).length === 0 && down.Tank1 === undefined);
t('out-of-game characters are never said', cmStaleRows({ Dagger1: 'oog' }, {}, {}, 99 * M).length === 0);
t('empty input = nothing', cmStaleRows(undefined, undefined, {}, 0).length === 0);
// S7: the bot / dashboard never changes the switch by itself
t('cmstale.js never writes a file', !/writeFile|appendFile|unlink|rename/.test(MOD));
t('server: cmStale() reads client_mode.json and never writes it', /function cmStale\(\) \{[^]*?readJson\(path\.join\(__dirname, '\.\.', 'Settings', 'client_mode\.json'\)[^]*?cmStaleRows\(modes, clientModeStatus\(modes\), CM_DOWN, Date\.now\(\)\)/.test(SRV)
  && !/function cmStale\(\) \{[^}]*writeFile/.test(SRV));
t('server: /api/state carries cmStale', /cmStale: cmStale\(\),/.test(SRV));
t('server: the character page status says it (why + stale flag)', /switched to In game, but no game client runs \(\$\{Math\.floor\(sd \/ 60000\)\} min\) - the bot keeps hands off; press "Out of game"/.test(SRV) && /out\[name\] = \{ want, state, why, last, stale: sd >= 10 \* 60000 \};/.test(SRV));
// party card + button (G1: asks first and names who)
t('party card: the stale row is a bad alert with the Out of game button', /const cms = \(\(STATE && STATE\.cmStale\) \|\| \[\]\)\.find\(r => r\.name === c\.name\); if \(cms\) out\.push\(\['bad', cms\.text, c\.name, 'oog'\]\);/.test(HTML)
  && /who && kind === 'oog' \? ` <button class="reloginbtn" data-cmoog=/.test(HTML));
t('the stale row shows even when the character is not reporting (before the live cut)', HTML.indexOf("if (cms) out.push") < HTML.indexOf("if (!live) return out;"));
t('the button goes through setClientMode (uiConfirm: asks first, names the character)', /closest\('\[data-cmoog\]'\); if \(b\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); setClientMode\(b\.dataset\.cmoog, 'oog'\); \}/.test(HTML)
  && /async function setClientMode\(name, mode\) \{\s*if \(!await uiConfirm\(/.test(HTML));
t('the character page warns with the warn icon', /\(s\.stale \|\| s\.state === 'braked'\) \? UI\.warn/.test(HTML));
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
