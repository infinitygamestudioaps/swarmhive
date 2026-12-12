// HANDSOFFSTALE-2026-12-12 (safety.md S11; Tank1 2026-12-12: Settings/client_mode.json said "ingame" since 2026-10 while no l2.exe ran, every
// order stopped with "[hold] ... the owner plays me in the client" and MemWatch tried to hook a client 3 times an hour): a character switched to
// "In game" whose client has not been in game for more than 10 min is SAID (party card + character page, with the Out of game button).
// The switch itself is only changed by the owner (S7): this module never writes client_mode.json.
'use strict';
const STALE_MS = 10 * 60000;
/**
 * modes = client_mode.json { name: 'ingame'|'oog' }, status = clientModeStatus(modes) { name: { state } }, down = { name: first ms seen without a
 * client in game } (kept by the caller between calls, changed here), now = ms -> [{ name, mins, text }] for every stale "In game" switch
 */
function cmStaleRows(modes, status, down, now, limitMs) {
  const lim = limitMs || STALE_MS, out = [];
  modes = modes || {}; status = status || {};
  for (const name of Object.keys(down)) if (modes[name] !== 'ingame') delete down[name];   // switched back: forget it
  for (const name of Object.keys(modes)) {
    if (modes[name] !== 'ingame') continue;
    const st = (status[name] || {}).state;
    if (st === 'ingame' || st === 'starting') { delete down[name]; continue; }   // a client runs (or is logging in): fine
    if (down[name] === undefined) down[name] = now;
    const ms = now - down[name];
    if (ms >= lim) {
      const mins = Math.floor(ms / 60000);
      out.push({ name, mins, text: `${name} is switched to In game, but no game client runs (${mins} min) - the bot keeps hands off` });
    }
  }
  return out;
}
module.exports = { cmStaleRows, STALE_MS };
