// ROSTERINVITE (owner 2026-12-16: "Inspector1 should NOT be in Tank1's group. He should be solo hunting with a healer running behind him").
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', '..', '..');
const SW = fs.readFileSync(path.join(R, fs.existsSync(path.join(R, 'Scripts_dev', 'swarm.js')) ? 'Scripts_dev/swarm.js' : 'Scripts/swarm.js'), 'utf8');
let ok = 0, bad = 0;
const t = (n, c) => { if (c) ok++; else { bad++; console.log('FAIL', n); } };
const i = SW.indexOf('// ROSTERINVITE-PURE-BEGIN'), j = SW.indexOf('// ROSTERINVITE-PURE-END');
if (i < 0 || j < 0) { console.log('FAIL ROSTERINVITE-PURE block missing'); process.exit(1); }
const P = new Function(SW.slice(i, j) + '\nreturn { rosterForeign, rosterJoinDecide };')();
const teams = { Tank1: 'Tank1', Bishop1: 'Tank1', Doombringer1: 'Tank1', Inspector1: 'Inspector1', Healer1: 'Inspector1' };
const teamOf = n => teams[n] || n, roster = Object.keys(teams);
t('Tank1: only Inspector1 + Healer1 are foreign', JSON.stringify(P.rosterForeign({ me: 'Tank1', roster, teamOf })) === '["Inspector1","Healer1"]');
t('Inspector1: the Tank1 team is foreign', JSON.stringify(P.rosterForeign({ me: 'Inspector1', roster, teamOf })) === '["Tank1","Bishop1","Doombringer1"]');
t('names outside the roster are never listed', !P.rosterForeign({ me: 'Tank1', roster, teamOf }).includes('Stranger'));
const d = P.rosterJoinDecide({ me: 'Inspector1', party: ['Tank1', 'Bishop1'], roster, teamOf });
t('Inspector1 in Tank1\'s party leaves', d.leave && d.names.join() === 'Tank1,Bishop1');
t('Inspector1 with his healer stays', !P.rosterJoinDecide({ me: 'Inspector1', party: ['Healer1'], roster, teamOf }).leave);
t('Tank1 with Inspector1 in his party: ousts him', P.rosterJoinDecide({ me: 'Tank1', party: ['Bishop1', 'Inspector1'], roster, teamOf }).names.join() === 'Inspector1');
t('a buff-station visit / benched is left alone', !P.rosterJoinDecide({ me: 'Inspector1', party: ['Tank1'], roster, teamOf, station: true }).leave && !P.rosterJoinDecide({ me: 'Inspector1', party: ['Tank1'], roster, teamOf, benched: true }).leave);
t('host wiring: lists tick + leave tick + log lines', /function rosterListsTick/.test(SW) && /untick\('NamesSendPartyList'\); untick\('NamesAcceptPartyList'\)/.test(SW) && /refusing that party, leaving it/.test(SW) && /rosterLeaveTick\(\);/.test(SW));
console.log(`${ok} ok, ${bad} bad`); process.exit(bad ? 1 : 0);
