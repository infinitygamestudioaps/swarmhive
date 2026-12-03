// BOARDEQUIV-2026-11-27 (owner: "Tank1 is casting Attack Aura? But he all ready have better spells"): the class guide row "Attack Aura - only if
// the board's Might is missing" looked for a buff NAMED Might. Tank1's board (Defender scheme) gives Greater Shield + Improved Combat and no Might;
// Improved Combat covers Might + Shield and blocks Attack Aura, so the aura never landed and was recast every minute. Replay with his live buffs.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const fn = (name) => { const i = SRC.indexOf('function ' + name + '('); return SRC.slice(i, SRC.indexOf('\n', SRC.indexOf('{', i)) + 1); };
const iEq = SRC.indexOf('const BOARD_EQUIV = {');
const mk = (buffs) => new Function('hostSnap', 'BuffsList', SRC.slice(SRC.indexOf('function crHasBuffNamed(name) {'), SRC.indexOf('\n', SRC.indexOf('function crHasBuffNamed(name) {')) + 1)
  + SRC.slice(iEq, SRC.indexOf('/** my weapon as guide weapon codes')) + '\nreturn { crBoardHas, crHasBuffNamed };')({ buffs: () => buffs.map(n => ({ Name: n, IsDebuff: false })) }, []);
const shaded = mk(['Greater Shield', 'Improved Combat', 'Improved Movement', 'Berserker Spirit', 'Guidance', 'Mental Shield', 'Magic Barrier', 'Combat Aura']);
t('Tank1 replay: Improved Combat counts as the board\'s Might -> no Attack Aura', shaded.crBoardHas('Might'));
t('Tank1 replay: ... and as Shield', shaded.crBoardHas('Shield'));
t('Improved Movement counts as Wind Walk', shaded.crBoardHas('Wind Walk'));
t('Haste is NOT covered by Improved Movement (attack speed vs run speed)', !shaded.crBoardHas('Haste'));
const bare = mk(['Guidance']);
t('no board buffs = the row casts as before (Might / Shield missing)', !bare.crBoardHas('Might') && !bare.crBoardHas('Shield'));
t('Greater Might still counts as Might (name rule unchanged)', mk(['Greater Might']).crBoardHas('Might'));
t('the guide condition uses it', SRC.includes('if (w.boardMissing && crBoardHas(w.boardMissing)) return false;'));
console.log(`boardequiv: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
