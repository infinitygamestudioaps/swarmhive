// Guard for safety.md S10 ENVFIGHT (owner FoG test 2026-12-12): lava / no-air HP loss is not a fight for any wait, hold or pull-back.
// node docs/plan/tools/test_envfight.js
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'Scripts_dev', 'swarm.js'), 'utf8');
const a = SRC.indexOf('// LAVAOUT-PURE-BEGIN'), b = SRC.indexOf('// LAVAOUT-PURE-END');
let ok = 0, bad = 0; const t = (n, c) => { if (c) { ok++; console.log('ok   ' + n); } else { bad++; console.log('FAIL ' + n); } };
t('the LAVAOUT pure block exists', a > 0 && b > a);
const P = new Function(SRC.slice(a, b) + '\nreturn { envHpDrop, ENVFIGHT };')();
const { envHpDrop } = P;
const FAR = Infinity;
// the FoG replay: Destroyer3 2026-12-12, Flame burn + #297, no monster within 2500
t('FoG replay: Flame burn, no attacker, no monster near = environment', envHpDrop({ attackerAgo: FAR, mobsNear: 0, debIds: [4150], breathAgo: FAR, inZone: false }) === true);
t('Danger Area 4268 alone = environment', envHpDrop({ attackerAgo: FAR, mobsNear: 0, debIds: [4268] }) === true);
t('#297 unable to breathe 1 s ago = environment', envHpDrop({ attackerAgo: FAR, mobsNear: 0, debIds: [], breathAgo: 1000 }) === true);
t('standing in a known deadly zone = environment', envHpDrop({ attackerAgo: 20000, mobsNear: 0, debIds: [], breathAgo: FAR, inZone: true }) === true);
// real fights stay fights (survival first: a death = 14 days)
t('a monster hit me 3 s ago, even in lava = a FIGHT', envHpDrop({ attackerAgo: 3000, mobsNear: 0, debIds: [4150], inZone: true }) === false);
t('a monster within 1200, even burning = a FIGHT (it may be hitting me)', envHpDrop({ attackerAgo: FAR, mobsNear: 1, debIds: [4150] }) === false);
t('no burn / no-air cause (a DoT, an archer out of sight) = a FIGHT as before', envHpDrop({ attackerAgo: FAR, mobsNear: 0, debIds: [], breathAgo: FAR, inZone: false }) === false);
t('an old #297 (10 s ago) is no cause any more', envHpDrop({ attackerAgo: FAR, mobsNear: 0, debIds: [], breathAgo: 10000 }) === false);
t('7.9 s after a hit is still a fight, 8 s quiet is the line', envHpDrop({ attackerAgo: 7900, mobsNear: 0, debIds: [4150] }) === false && envHpDrop({ attackerAgo: 8000, mobsNear: 0, debIds: [4150] }) === true);
t('empty input = a fight (never guess environment)', envHpDrop({}) === false && envHpDrop() === false);
// wiring: the ONE stamp every wait / hold / pull-back / report reads
t('hpWatch stamps environment drops into envAt and only real drops into dropAt', /if \(env\) hpWatch\.envAt = now\(\); else hpWatch\.dropAt = now\(\);/.test(SRC));
t('hpWatch asks envHpDrop with attacker age, monsters within 1200, my lava debuffs, #297 age and the deadly zone',
  /envHpDrop\(\{ attackerAgo: now\(\) - \(lastAttackerOnMe\.at \|\| 0\), mobsNear: envMobsNear\(1200\), debIds: lavaMyDebuffs\(\), breathAgo: envBreathAgo\(\), inZone: !!deadlyPoint\(/.test(SRC));
t('an error in the check counts as a fight (env = false)', /catch \(e\) \{ env = false; \}/.test(SRC));
t('the port hold reads hpWatch.dropAt (meFighting)', /holdRealFight\(\{ hitAgo: [^]*?hpDropAgo: now\(\) - hpWatch\.dropAt/.test(SRC));
t('my swarm.pos fight + hit report read hpWatch.dropAt', /fight: !!\(now\(\) - lastAttackerOnMe\.at < 6000 \|\| bfStanceLive\(\) \|\| Me\.IsAttacking \|\| now\(\) - hpWatch\.dropAt < 6000\)/.test(SRC)
  && /hit: !!\(\(now\(\) - lastAttackerOnMe\.at < 6000 && !lastAttackerOnMe\.for\) \|\| now\(\) - hpWatch\.dropAt < 6000\)/.test(SRC));
t('nothing else stamps dropAt (one source)', (SRC.match(/hpWatch\.dropAt = /g) || []).length === 1);
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
