// MAGESWING 2026-12-12 (combat.md MAGESWING; Grigory 2026-12-12 08:47: Storm Screamers in "Fight with L2Swarm" cast, then melee 2-3 s).
// Guards: an own weapon hit of a Fight-with-L2Swarm mage member stops the swing (Send.StopMove, target kept), at most once a second, never while
// casting / dead / for a non-mage (healers, buffers, hands-off are already "no" in sfMageNow).
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const a = SRC.indexOf('// MAGESWING-PURE-BEGIN'), b = SRC.indexOf('// MAGESWING-PURE-END');
t('the MAGESWING pure block exists', a > 0 && b > a);
const blk = SRC.slice(a, b);
t('the pure block has no host calls', !/\b(Me|Send|now|File|App)\s*[.(]/.test(blk.replace(/\/\/.*$/gm, '')));
const D = new Function(blk + '\nreturn mageSwingDecide;')();
t('a mage member swinging (first time) -> stop', D({ mage: true, sinceLast: 1e9 }) === true);
t('again within a second -> wait (no StopMove flood)', D({ mage: true, sinceLast: 400 }) === false);
t('after a second -> stop again', D({ mage: true, sinceLast: 1200 }) === true);
t('while casting -> never (the spell must go out)', D({ mage: true, casting: true, sinceLast: 1e9 }) === false);
t('dead -> no', D({ mage: true, dead: true, sinceLast: 1e9 }) === false);
t('not a Fight-with-L2Swarm mage member (fighter, healer, buffer, hands-off, Hive skills ON) -> never', D({ mage: false, sinceLast: 1e9 }) === false);
t('the hook: every own attack goes through mageSwingCheck first', /globalThis\.OnAttack = \(atkId, targetId\) => \{\n  try \{ if \(IsMe\(atkId\)\) mageSwingCheck\(targetId\); \} catch \(e\) \{ \}/.test(SRC));
t('the mage test is sfMageNow (healers / buffers / hands-off / not the phase = no)', /function mageSwingCheck\(targetId\) \{\n  let mage = false; try \{ mage = sfMageNow\(\); \}/.test(SRC));
t('the stop is Send.StopMove (target kept, no target cancel)', /MAGESWING\.last = now\(\); MAGESWING\.n\+\+;\n  try \{ Send\.StopMove\(\); \}/.test(SRC) && !/mageSwingCheck[\s\S]{0,600}RequestTargetCancel/.test(SRC.slice(SRC.indexOf('function mageSwingCheck'), SRC.indexOf('function mageSwingCheck') + 700)));
console.log(`\n${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
