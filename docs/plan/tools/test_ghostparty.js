// GHOSTPARTY-2026-11-27 (owner: "shadeds logs keeps spamming with everyone is in another party"): after the L2Swarm start Tank1's window listed
// no party (MCP: is_in_party false) while all 7 members still listed Tank1 as their party leader -> every invite (L2Swarm's own send-party list
// in Tank1.xml + swarm.js) got "is a member of another party", and Tank1 waited for "the team far away". The leader with an empty party list
// whose teammates report "with my leader" for 60 s sends them out of the lost party (swarm.party.ghost); the invites then form it again.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); } };
const i0 = SRC.indexOf('const GHOSTP = {'), i1 = SRC.indexOf('setInterval(() => {', i0);
const F = new Function(SRC.slice(i0, i1) + '\nreturn { GHOSTP, ghostPartyDecide };')();
const team = ['Destroyer2', 'Bishop1', 'Doombringer1', 'Chanter1', 'Saint1', 'Destroyer1', 'Necro1'].map(name => ({ name, withLeader: true, fresh: true }));
const T = 10 * 3600000;
const a = F.ghostPartyDecide({ mySize: 0, mates: team, since: 0, at: 0, nowMs: T });
t('Tank1 replay, first look: no action yet, the 60 s clock starts', !a.names.length && a.since === T, a);
const b = F.ghostPartyDecide({ mySize: 0, mates: team, since: T, at: 0, nowMs: T + 61000 });
t('after 60 s: all 7 are told to leave the lost party', b.names.length === 7, b);
t('my client shows a party = nothing (the normal case)', !F.ghostPartyDecide({ mySize: 8, mates: team, since: T, at: 0, nowMs: T + 61000 }).names.length);
t('members that do NOT list me as leader = nothing (the invite loop handles them)', !F.ghostPartyDecide({ mySize: 0, mates: team.map(m => Object.assign({}, m, { withLeader: false })), since: T, at: 0, nowMs: T + 61000 }).names.length);
t('stale reports (offline) never count', !F.ghostPartyDecide({ mySize: 0, mates: team.map(m => Object.assign({}, m, { fresh: false })), since: T, at: 0, nowMs: T + 61000 }).names.length);
t('at most once every 5 min (no leave / invite loop)', !F.ghostPartyDecide({ mySize: 0, mates: team, since: T, at: T + 30000, nowMs: T + 120000 }).names.length && F.ghostPartyDecide({ mySize: 0, mates: team, since: T, at: T - 300000, nowMs: T + 61000 }).names.length === 7);
const lead = SRC.slice(i1, SRC.indexOf("App.on('swarm.party.ghost'"));
t('leader: only the team leader, never under Hands off, and says why', lead.includes('!isLeader() || handsOffMe()') && lead.includes("App.emit('swarm.party.ghost'") && lead.includes('a party my client lost'));
const mem = SRC.slice(SRC.indexOf("App.on('swarm.party.ghost'"), SRC.indexOf("App.on('swarm.leaderback.invite'"));
t('member: only when named, same team, not benched, not during a buff-station visit; leaves and accepts the re-invite', mem.includes('d.names.includes(Me.Name)') && mem.includes('teamOf(d.from) !== teamOf(Me.Name)') && mem.includes('benched()') && mem.includes('SOH.waits') && mem.includes('Send.RequestWithDrawalParty()') && mem.includes('Send.RequestAnswerJoinParty(1)'));
console.log(`ghostparty: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
