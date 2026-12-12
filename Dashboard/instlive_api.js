// INSTLIVE-2026-12-12 (pages.md #/zaken + #/rift, hunting.md INSTLIVE; owner: "I want detailed page to follow progress the same for rifts").
//   GET /api/instlive?kind=zaken|rift  -> { kind, now, lives: [the leaders' Logs/inst_live_<kind>_<leader>.json + fresh], history: [runs], map }
// The leader of a running Zaken / Rift run writes its live file every second (swarm.js INSTLIVE); the history comes from Logs/zaken_runs.log
// (one tab line per Zaken run, ZAKENRUNLOG) and Logs/rift.log (start ... end: lines per leader). map = Scripts/data/zaken_cavern.json for zaken.
// Read only: the fixes go through /api/command ('!inst <fix>', commands.js instfix, asks first on the page).
'use strict';
const fs = require('fs'), path = require('path');

// INSTLIVE-API-PURE-BEGIN
const ILX = { staleMs: 10000, histMax: 40, kinds: ['zaken', 'rift'] };
/** one Logs/zaken_runs.log line -> a run row (or null) */
function zakenRunRow(line) {
  const p = String(line || '').replace(/\r$/, '').split('\t'); if (p.length < 8 || !/^\d{4}-\d\d-\d\dT/.test(p[0])) return null;
  const val = (pre) => { const x = p.find(s => s.startsWith(pre)); return x ? x.slice(pre.length).trim() : ''; };
  const inR = p.find(s => /^in \d+:/.test(s)) || '';
  return { at: p[0], leader: p[1], id: p[2], outcome: p[3], search: val('search '), reds: Number(val('reds ')) || 0, blues: Number(val('blues ')) || 0,
    room: val('room '), candles: val('candles ').split(/\s+/).filter(Boolean), kill: val('kill '), inRange: inR.replace(/^in \d+:\s*/, '').split(',').filter(s => s && s !== '-'),
    outRange: val('out:').split(',').filter(s => s && s !== '-'), mode: p[2] === '29181' ? 'Day 83' : p[2] === '29022' ? 'Night 60' : 'Day 60' };
}
/** Logs/rift.log lines -> runs per leader: a "start" line opens a run, an "end:" line closes it; room lines are kept */
function riftRuns(lines) {
  const open = {}, out = [];
  (lines || []).forEach(l => {
    const p = String(l || '').replace(/\r$/, '').split('\t'); if (p.length < 3 || !/^\d{4}-/.test(p[0])) return;
    const at = p[0], who = p[1], msg = p.slice(2).join('\t');
    if (/^start /.test(msg)) { open[who] = { leader: who, at, tier: (msg.match(/^start (.+?) rooms=/) || [])[1] || msg.slice(6, 40), rooms: [], entries: 0, result: '', endAt: null }; out.push(open[who]); return; }
    const r = open[who]; if (!r) return;
    if (/^entered /.test(msg)) r.entries++;
    else if (/^room /.test(msg)) r.rooms.push({ at, msg });
    else if (/^end: /.test(msg)) { r.result = msg.slice(5); r.endAt = at; delete open[who]; }
  });
  return out;
}
/** a live file -> + fresh / ageSec */
function liveMark(o, nowMs) { const t = Date.parse(o && o.updatedAt); const age = isNaN(t) ? null : Math.round((nowMs - t) / 1000); return Object.assign({}, o, { ageSec: age, fresh: age !== null && age * 1000 <= ILX.staleMs }); }
// INSTLIVE-API-PURE-END

function readJson(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch (e) { return def; } }
function tail(f, maxBytes) { try { const st = fs.statSync(f), n = Math.min(st.size, maxBytes), fd = fs.openSync(f, 'r'), b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, st.size - n); fs.closeSync(fd); const t = b.toString('utf8'); return (st.size > n ? t.slice(t.indexOf('\n') + 1) : t).split('\n'); } catch (e) { return []; } }

async function handle(req, res, url, ctx) {
  if (url.pathname !== '/api/instlive') return false;
  if (!ctx.allowed(req, url)) { ctx.send(res, 401, 'text/plain; charset=utf-8', 'Access denied'); return true; }
  const kind = String(url.searchParams.get('kind') || '').toLowerCase();
  if (!ILX.kinds.includes(kind)) { ctx.json(res, 400, { error: 'kind = zaken or rift' }); return true; }
  const LOGS = ctx.LOGS, nowMs = Date.now();
  let lives = [];
  try { lives = fs.readdirSync(LOGS).filter(n => n.startsWith(`inst_live_${kind}_`) && n.endsWith('.json')).map(n => readJson(path.join(LOGS, n), null)).filter(Boolean).map(o => liveMark(o, nowMs)); } catch (e) { }
  lives.sort((a, b) => (b.on - a.on) || (Date.parse(b.updatedAt) - Date.parse(a.updatedAt)));
  let history = [];
  if (kind === 'zaken') history = tail(path.join(LOGS, 'zaken_runs.log'), 200000).map(zakenRunRow).filter(Boolean).reverse().slice(0, ILX.histMax);
  else history = riftRuns(tail(path.join(LOGS, 'rift.log'), 400000)).reverse().slice(0, ILX.histMax);
  const out = { kind, now: new Date(nowMs).toISOString(), lives, history };
  if (kind === 'zaken') out.map = readJson(path.join(ctx.ROOT, 'Scripts', 'data', 'zaken_cavern.json'), null);
  if (kind === 'rift') { const R = readJson(path.join(ctx.ROOT, 'Scripts', 'data', 'rift.json'), null); out.rift = R ? { tiers: R.tiers || [], minParty: R.minParty || 2, rooms: Object.fromEntries(Object.entries(R.rooms || {}).map(([t, o]) => [t, Object.keys(o || {}).map(k => ({ n: Number(k), boss: !!(o[k] && o[k].boss) }))])) } : null; }
  ctx.json(res, 200, out); return true;
}
module.exports = { handle, zakenRunRow, riftRuns, liveMark, ILX };
