// LAVAOUT 2026-12-12 (safety.md S9; owner FoG test 2026-12-12: Destroyer3's party lay dead in the FoG lava since 2026-11-13, a !resall raised
// them there, nothing took them out: Chanter2 + Spoiler1 burned to death "doing: nothing", Destroyer4 died walking out). Guards:
//  - LAVAOUT-PURE: dead in a deadly zone = respawn; alive = Scroll of Escape at once; the healer heals a burning teammate next to it first
//    (max 25 s, never below 50 % own HP); no scroll = .townname; out of the zone = nothing
//  - the replay of 2026-12-12 10:18: the 6 positions of the party all lie in the zone and all get the scroll (the healer: heal first)
//  - RES-PURE: nobody resurrects a body that lies in the lava (also not by your order), a body on dry ground still gets its res
//  - DEATHLOG: the death line names the burn ("standing in: ...") and #297 counts as damage taken
//  - the host tick runs every 1.5 s, takes control at P0 (SURVIVE), stops the bot during the cast and respawns the dead
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const blockOf = (name) => { const a = SRC.indexOf('// ' + name + '-PURE-BEGIN'), b = SRC.indexOf('// ' + name + '-PURE-END'); return a > 0 && b > a ? SRC.slice(a, b) : ''; };
const DZ = blockOf('DEADLYZ'), LO = blockOf('LAVAOUT'), RES = blockOf('RES'), DL = blockOf('DEATHLOG');
t('the DEADLYZ, LAVAOUT, RES and DEATHLOG pure blocks exist', !!(DZ && LO && RES && DL));
t('the LAVAOUT block has no host calls', !/\b(Me|Send|File|App|Inventory|BuffsList|snapMobs|now|UseItem)\b\s*[.(]/.test(LO.replace(/\/\/.*$/gm, '')));
const F = new Function(DZ + LO + '\nreturn { deadlyPoint, LAVAOUT, lavaOutDecide, lavaDebuff, lavaEnvText };')();
const R = new Function(DZ + RES + '\nreturn { resDecide };')();
const D = new Function(DZ + LO + DL + '\nreturn { deathLine, deathParseSys, deathRingNew };')();

// decisions
const lava = F.deadlyPoint(171976, -113480, -6080);
t('the 2026-12-12 spot (171976,-113480,-6080) is in the FoG lava zone', !!lava && lava.name === '25_14_water2');
t('outside the zone: nothing', F.lavaOutDecide({ me: { x: 175000, y: -112000, z: -5600 }, zone: null, scroll: 736 }).act === 'none');
t('dead in the zone: respawn in the village', F.lavaOutDecide({ me: { dead: true }, zone: lava }).act === 'respawn');
t('alive with a scroll: read it at once', F.lavaOutDecide({ me: { hp: 90 }, zone: lava, scroll: 736, lastTry: Infinity }).act === 'scroll');
t('alive without a scroll: .townname / walk out', F.lavaOutDecide({ me: { hp: 90 }, zone: lava, scroll: 0, lastTry: Infinity }).act === 'town');
t('a scroll read 2 s ago is not read again yet', F.lavaOutDecide({ me: { hp: 90 }, zone: lava, scroll: 736, lastTry: 2000 }).act === 'none');
const burning = [{ name: 'Destroyer7', x: 172000, y: -113400, z: -6080, inZone: true, hp: 30 }];
t('the healer heals a burning teammate next to it first', F.lavaOutDecide({ me: { healer: true, hp: 90, x: 171976, y: -113480 }, zone: lava, scroll: 736, mates: burning, since: 5000, lastTry: Infinity }).act === 'heal');
t('... but reads its own scroll after 25 s', F.lavaOutDecide({ me: { healer: true, hp: 90, x: 171976, y: -113480 }, zone: lava, scroll: 736, mates: burning, since: 26000, lastTry: Infinity }).act === 'scroll');
t('... or when its own HP is below 50 %', F.lavaOutDecide({ me: { healer: true, hp: 40, x: 171976, y: -113480 }, zone: lava, scroll: 736, mates: burning, since: 5000, lastTry: Infinity }).act === 'scroll');
t('... and at once when no teammate burns next to it', F.lavaOutDecide({ me: { healer: true, hp: 90, x: 171976, y: -113480 }, zone: lava, scroll: 736, mates: [{ name: 'X', x: 150000, y: -50000, inZone: false }], since: 0, lastTry: Infinity }).act === 'scroll');
t('Blessed Scroll of Escape (short cast) is tried first', F.LAVAOUT.scrolls[0] === 1538 && F.LAVAOUT.scrolls.includes(736) && F.LAVAOUT.scrolls.includes(10650));

// replay 2026-12-12 10:18: positions of the 6 in the lava
const party = [['Destroyer3', 171976, -113480, -6016], ['Bishop2', 172120, -113480, -6048, true], ['Destroyer4', 171976, -113480, -6080], ['Destroyer5', 171976, -113480, -6080], ['Destroyer7', 171976, -113480, -5984], ['Destroyer8', 171976, -113480, -6080]];
const mates = party.map(p => ({ name: p[0], x: p[1], y: p[2], z: p[3], inZone: !!F.deadlyPoint(p[1], p[2], p[3]), hp: 80 }));
t('replay: all 6 stood in the deadly zone', mates.every(m => m.inZone));
const acts = party.map(p => F.lavaOutDecide({ me: { x: p[1], y: p[2], z: p[3], hp: 80, healer: !!p[4] }, zone: F.deadlyPoint(p[1], p[2], p[3]), scroll: 736, mates: mates.filter(m => m.name !== p[0]), since: 1500, lastTry: Infinity }).act);
t('replay: the 5 fighters read their scrolls, the healer heals them first', acts.filter(a => a === 'scroll').length === 5 && acts[1] === 'heal', acts);

// no res in the lava
const alive = [{ name: 'Bishop2', x: 173500, y: -112000, z: -5600, healer: true, skill: { id: 1016, name: 'Resurrection', ready: true } }];
const r1 = R.resDecide({ dead: [{ name: 'Chanter2', x: 172120, y: -113448, z: -6080 }], alive, rules: {} });
t('a body in the FoG lava is not resurrected (the reason says why)', r1.jobs.length === 0 && r1.waits.some(w => /burns again/.test(w.why)), r1);
const r2 = R.resDecide({ dead: [{ name: 'Chanter2', x: 172120, y: -113448, z: -6080 }], alive, rules: {}, manual: { dead: 'Chanter2' } });
t('... not even by your order (safety wins, the wait says why)', r2.jobs.length === 0 && r2.waits.some(w => /burns again/.test(w.why)), r2);
const r3 = R.resDecide({ dead: [{ name: 'Chanter2', x: 175747, y: -112235, z: -5525 }], alive: [Object.assign({}, alive[0], { x: 175600, y: -112200, z: -5525 })], rules: {} });
t('a body on dry ground next to the lava still gets its res', r3.jobs.length === 1 && r3.jobs[0].by === 'Bishop2', r3);

// death line
const line = D.deathLine({ at: Date.parse('2026-12-12T09:40:44Z'), name: 'Destroyer4', lvl: 82, x: 172216, y: -112136, z: -5623, ring: D.deathRingNew(), env: F.lavaEnvText(lava, [4150, 4268]) });
t('the death line names the burn', /standing in: the lava under the Forge of the Gods lava stairs \(Flame \/ Danger Area/.test(line), line);
t('a death on dry ground has no "standing in" part', !/standing in/.test(D.deathLine({ name: 'X', x: 0, y: 0, z: 0, ring: D.deathRingNew(), env: F.lavaEnvText(null, []) })));
const p297 = D.deathParseSys(297, '#297 You have taken 118 damage because you were unable to breathe.', 'Destroyer3');
t('#297 (unable to breathe) counts as damage taken', p297 && p297.kind === 'hit' && p297.amt === 118, p297);

// host wiring
const host = SRC.slice(SRC.indexOf('// LAVAOUT-HOST-2026-12-12'), SRC.indexOf('// LAVAOUT-HOST-2026-12-12') + 4500);
t('the host tick exists and runs every 1.5 s', host.length > 100 && /\}, 1500\);/.test(host));
t('it takes control at P0 (SURVIVE) and releases it', /takeControl\('lava escape', PRIO\.SURVIVE\)/.test(host) && /releaseControl\('lava escape'\)/.test(host));
t('it turns the bot off during the cast and back on after', /DisableBot\(\)/.test(host) && /EnableBot\(\)/.test(host));
t('it reads the scroll with UseItem and respawns the dead with RequestRestartPoint(0)', /UseItem\(scroll\)/.test(host) && /RequestRestartPoint\(0\)/.test(host));
t('deathWrite passes the burn to the death line', /deathLine\(\{[^\n]*env \}\)/.test(SRC) && /lavaEnvText\(deadlyPoint\(/.test(SRC));

console.log(`\n${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
