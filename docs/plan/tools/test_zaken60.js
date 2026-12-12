// ZAKEN60 2026-12-11 (owner "Build these"; LuckyStrikz Discord #34 "Day Zaken 60"): epic guide 29176 = Daytime Zaken (easy, level 60) from the L2J
// H5 datapack (CavernOfThePirateCaptain enter60, template 133, 9-27 members level 55+, 60 min, Mon/Wed/Fri 06:30, removeBuffs ALL) + the
// epic route step 'rebuff' (everyone rebuffs inside the instance, like the Kamaloka entry).
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..', '..');
const S = fs.readFileSync(path.join(R, 'Scripts_dev', 'swarm.js'), 'utf8'), PG = fs.readFileSync(path.join(R, 'Dashboard', 'raidspage.js'), 'utf8');
const F = path.join(R, 'Scripts', 'data', 'epic_tactics.json');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
if (!fs.existsSync(F)) { console.log('skipped: epic_tactics.json is owner-only (not in this install)'); process.exit(0); }
const J = JSON.parse(fs.readFileSync(F, 'utf8').replace(/^﻿/, '')), b = J.bosses && J.bosses['29176'];
t('epic guide 29176 (Daytime Zaken 60) exists', !!b);
if (b) {
  t('level 60, instance template 133, 9-27 members, level >= 55, 60 min, Mon/Wed/Fri', b.level.datapack === 60 && b.instance.template === 133 && b.instance.players[0] === 9 && b.instance.players[1] === 27 && b.instance.level[0] === 55 && b.instance.timeLimitMin === 60 && /Mon\/Wed\/Fri/.test(b.instance.reentry), b.instance);
  const st = b.route.steps.map(s => s.do);
  t('route: npctrip > dialog > rebuff > candles (ZAKENSEARCH 2026-12-12: the candle search replaced the middle-room probe)', st.join(' > ') === 'npctrip > dialog > rebuff > candles', st);
  const d = b.route.steps[1];
  t('the Pathfinder Worker link is the easy day one ("Challenge Daytime Zaken.", never the Difficult / Nighttime one)', d.npc.id === 32713 && d.links[d.links.length - 1] === 'Challenge Daytime Zaken.' && !d.links.some(x => /Difficult|Nighttime/.test(x)), d.links);
  t('never in the automatic raid hunt; marked "verify live"', b.raidhunt === false && /verify live/.test(JSON.stringify(b.notes)));
  t('the day-83 guide 29181 is unchanged (Difficult link)', /Challenge Daytime Zaken \(Difficult\)\./.test(JSON.stringify(J.bosses['29181'].route)));
}
t('epic route step kind "rebuff" known to the bots and the page', /kinds: \['npctrip', 'link', 'travel', 'room', 'search', 'dialog', 'need', 'wait', 'probe', 'rebuff'(, 'candles')?\]/.test(S) && /kinds: \['npctrip', 'link', 'travel', 'room', 'search', 'dialog', 'need', 'wait', 'probe', 'rebuff'(, 'candles')?\]/.test(PG));
t('the route runner hands "rebuff" to the guide step', /s\.do === 'probe' \|\| s\.do === 'rebuff'( \|\| s\.do === 'candles')?\) \{   \/\/ ZAKEN60/.test(S));
t('rebuff = the Kamaloka team rebuff (every member buffs inside), never stops the run', /if \(s\.do === 'rebuff'\) \{[^]*?await teamStep\(runId, 'kamarebuff', 60000\);[^]*?return \{ ok: true \};\n  \}/.test(S));
console.log(`\n${ok}/${ok + bad} ok`); process.exit(bad ? 1 : 0);
