// HOFFHOV-2026-11-27 (owner: "Make crafter1 trade Tank1 400000000adena"): the trade-page order hmwyxw7o5qbmj waited "Tank1 is busy (hands off
// (dashboard))" for ever - a hands-off receiver refused even the owner's own hand-over. Now the receiver of an order the owner placed himself
// (by 'dashboard', not automatic) takes it under Hands off; automatic hand-overs (fund shares, crafter, collector) still wait.
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../../Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m); } };
const line = (n) => { const i = SRC.indexOf('function ' + n + '('); return SRC.slice(i, SRC.indexOf('\n', i)); };
const F = new Function(line('hovOwnerOrderIs') + '\nreturn hovOwnerOrderIs;')();
const o = { id: 'hmwyxw7o5qbmj', receiver: 'Tank1', by: 'dashboard', note: 'owner order: Crafter1 gives Tank1 400,000,000 adena', givers: { Crafter1: { adena: 400000000 } } };
t('owner replay: Tank1 (Hands off) receives the owner\'s 400M order', F(o, 'Tank1', 'hmwyxw7o5qbmj'));
t('an automatic hand-over (fund share) still waits for Hands off', !F(Object.assign({}, o, { note: 'adena share (automatic): poor' }), 'Tank1', 'hmwyxw7o5qbmj'));
t('only the receiver of THAT order, only once it heard it (HOV.host.id)', !F(o, 'Bishop1', 'hmwyxw7o5qbmj') && !F(o, 'Tank1', 'other'));
t('an order not placed on the dashboard never', !F(Object.assign({}, o, { by: 'crafter' }), 'Tank1', 'hmwyxw7o5qbmj'));
t('hovBusyWhy uses it for the Hands off check', SRC.includes("if (handsOffMe() && !(HOV.busy && HOV.id === id) && !hovOwnerOrderForMe(id)) return 'hands off (dashboard)';"));
console.log(`hoffhov: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
