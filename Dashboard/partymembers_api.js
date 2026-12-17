// PARTY MEMBERS (owner 2026-12-16: "Make sure we can create a new party and select who's in party, who's out of party; if we only want to invite a
// blade dancer for dances, songs from a sword singer, buffs from Prophecy of Fire, that should be possible: a party where buffers are outside the
// party to power level fast"; team.md OOPMEMBER / PROTECTHEALER / BUFFWINDOW). Loaded by server.js (one hook, like partymove_api.js). Public file:
// /partymembers.js (the "Members" sheet on every party card).
//   GET  /api/partymembers?leader=X       -> { leader, members: [{ name, role, membership, oop, buffs: [{ name, kind, song }] }], protect, hasHealer, parties, free }
//   POST /api/partymembers { leader, members: { <name>: { membership, buffs, window, healAt, follow } }, protect: { on, who, dist }, confirm: true }
//        swarm.config.json accounts[].membership ("party" = the key is removed) + party_auto.json chars.<name>.oop + parties.<leader>.protect
//   POST /api/partymembers { newParty: { leader, members: [names] }, confirm: true }   (partymove_api: the leader its own new party, then each member
//        moves to it; the new party gets copies of the old party's settings there)
// Backups first (Settings/backup/partymembers_<ts>/), atomic writes. The bots read both files by themselves (swarm.config.json every minute,
// party_auto.json every 5 s): no deploy, no restart of the bots.
'use strict';
const fs = require('fs'), path = require('path');
const STATIC = { '/partymembers.js': 'application/javascript; charset=utf-8' };
const NAME_RE = /^[A-Za-z0-9_\-]{1,40}$/;
const TYPES = ['party', 'oop', 'buffer', 'puller'];   // PULLER-2026-12-16 (team.md R17): out of the in-game party, pulls monsters to the party's spot
const HEAL_RE = /heal|bishop|elder|saint|oracle|cardinal|evas|shillien/i;
const clone = (x) => JSON.parse(JSON.stringify(x));
const keyOf = (a) => String(a.party || a.character);

/** pure: cfg (swarm.config.json), pa (party_auto.json), leader, body -> { ok, error, changes: [text], cfg, pa, cfgChanged, paChanged } (inputs unchanged) */
function planMembers(cfg0, pa0, leader, body) {
  const cfg = clone(cfg0 || {}), pa = clone(pa0 || {}), changes = []; let cfgChanged = false, paChanged = false;
  const all = (cfg.accounts || []).filter(a => a && a.character && a.enabled !== false);
  const team = all.filter(a => keyOf(a) === leader);
  if (!team.length || !team.some(a => a.character === leader)) return { ok: false, error: `there is no party "${leader}"` };
  const b = body || {}, M = b.members && typeof b.members === 'object' ? b.members : {};
  pa.chars = pa.chars && typeof pa.chars === 'object' ? pa.chars : {}; pa.parties = pa.parties && typeof pa.parties === 'object' ? pa.parties : {};
  for (const name of Object.keys(M)) {
    const a = team.find(x => x.character === name); if (!a) return { ok: false, error: `${name} is not in party ${leader}` };
    const m = M[name] || {};
    if (m.membership !== undefined) {
      const t = String(m.membership);
      if (!TYPES.includes(t)) return { ok: false, error: `${name}: membership must be party, oop, buffer or puller` };
      if (name === leader && t !== 'party') return { ok: false, error: `${name} leads the party: the leader is always in it` };
      const was = TYPES.includes(a.membership) ? a.membership : 'party';
      if (t !== was) { const acc = cfg.accounts.find(x => x && x.character === name); if (t === 'party') delete acc.membership; else acc.membership = t; cfgChanged = true; changes.push(`swarm.config.json: ${name} ${label(was)} -> ${label(t)}`); }
    }
    const o0 = (pa.chars[name] && pa.chars[name].oop) || {}, o = Object.assign({}, o0);
    if (Array.isArray(m.buffs)) o.buffs = m.buffs.map(String).filter(s => s && s.length <= 60).slice(0, 40);
    if (typeof m.window === 'boolean') o.window = m.window;
    if (m.seekR !== undefined) { const h = Number(m.seekR); if (!(h >= 800 && h <= 4000)) return { ok: false, error: `${name}: pull distance must be 800-4000` }; o.seekR = Math.round(h); }
    if (m.maxCamp !== undefined) { const h = Number(m.maxCamp); if (!(h >= 2 && h <= 30)) return { ok: false, error: `${name}: monsters at the party must be 2-30` }; o.maxCamp = Math.round(h); }
    if (m.healAt !== undefined) { const h = Number(m.healAt); if (!(h >= 10 && h <= 99)) return { ok: false, error: `${name}: heal at must be 10-99 %` }; o.healAt = Math.round(h); }
    if (m.follow !== undefined) { const fd = Number(m.follow); if (!(fd >= 100 && fd <= 2000)) return { ok: false, error: `${name}: follow distance must be 100-2000` }; o.follow = Math.round(fd); }   // OOPFOLLOW: its own follow distance (Hive oop.follow, default 700)
    if (JSON.stringify(o) !== JSON.stringify(o0)) {
      pa.chars[name] = Object.assign({}, pa.chars[name] || {}, { oop: o }); paChanged = true;
      if (JSON.stringify(o.buffs || []) !== JSON.stringify(o0.buffs || [])) changes.push(`party_auto.json: ${name} casts ${o.buffs && o.buffs.length ? o.buffs.join(', ') : 'every buff it knows'}`);
      if (o.window !== o0.window) changes.push(`party_auto.json: ${name} buff window ${o.window === false ? 'OFF (single-target buffs only)' : 'ON'}`);
      if (o.healAt !== o0.healAt) changes.push(`party_auto.json: ${name} is healed below ${o.healAt} %`);
      if (o.seekR !== o0.seekR) changes.push(`party_auto.json: ${name} pulls monsters up to ${o.seekR} from the party`);
      if (o.maxCamp !== o0.maxCamp) changes.push(`party_auto.json: ${name} stops pulling at ${o.maxCamp} monsters at the party`);
      if (o.follow !== o0.follow) changes.push(`party_auto.json: ${name} follows the leader at ${o.follow}`);
    }
  }
  if (b.protect && typeof b.protect === 'object') {
    const p0 = (pa.parties[leader] && pa.parties[leader].protect) || {}, p = Object.assign({}, p0), q = b.protect;
    if (typeof q.on === 'boolean') p.on = q.on;
    if (q.who !== undefined) {
      if (q.who === 'healers' || q.who === 'all') p.who = q.who;
      else if (Array.isArray(q.who)) { const bad = q.who.find(n => !team.some(a => a.character === n)); if (bad) return { ok: false, error: `${bad} is not in party ${leader}` }; p.who = q.who.map(String); }
      else return { ok: false, error: 'protect who: healers, all or a list of names' };
    }
    if (q.dist !== undefined) { const d = Number(q.dist); if (!(d >= 300 && d <= 3000)) return { ok: false, error: 'protect distance must be 300-3000' }; p.dist = Math.round(d); }
    if (JSON.stringify(p) !== JSON.stringify(p0)) {
      pa.parties[leader] = Object.assign({}, pa.parties[leader] || {}, { protect: p }); paChanged = true;
      changes.push(`party_auto.json: party ${leader} protects ${p.on === false ? 'nobody (OFF)' : Array.isArray(p.who) ? p.who.join(', ') : p.who === 'all' ? 'everyone' : 'its healers'}${p.dist ? ` within ${p.dist}` : ''}`);
    }
  }
  if (!changes.length) return { ok: false, error: 'nothing changes' };
  return { ok: true, changes, cfg, pa, cfgChanged, paChanged };
}
function label(t) { return t === 'oop' ? 'out of party' : t === 'buffer' ? 'buffer only' : t === 'puller' ? 'puller (out of party)' : 'in party'; }
/** pure: the protect rule as the bots read it (swarm.js protectResolve): missing on = ON when the party has a healer */
function protectView(pa, leader, members) {
  const p = (pa && pa.parties && pa.parties[leader] && pa.parties[leader].protect) || {};
  const hasHealer = members.some(m => m.healer);
  return { on: typeof p.on === 'boolean' ? p.on : hasHealer, set: typeof p.on === 'boolean', who: p.who || 'healers', dist: p.dist || 1500, hasHealer };
}

function readJ(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch (e) { return d; } }
function writeAtomic(f, text) { const tmp = f + '.partymembers.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, f); }
function cfgFile(ctx) { return ctx.CONFIG_FILE || path.join(ctx.ROOT, 'swarm.config.json'); }
function paFile(ctx) { return process.env.SWARM_PARTYAUTO_FILE || path.join(ctx.DATA, 'party_auto.json'); }
function logLine(ctx, t) { try { fs.appendFileSync(path.join(ctx.LOGS, 'dashboard_commands.log'), `${new Date().toISOString()}\tpartymembers\t${t}\r\n`); } catch (e) { } }
function buffsOf(ctx, name) {
  const s = readJ(path.join(ctx.LOGS, `swarm_state_${name}.json`), null), k = s && s.buffPlan && Array.isArray(s.buffPlan.skills) ? s.buffPlan.skills : [];
  return k.filter(x => x && x.name).map(x => ({ name: String(x.name), kind: x.kind === 'party' ? 'party' : 'target', song: !!x.song }));
}

function info(ctx, leader) {
  const cfg = readJ(cfgFile(ctx), null); if (!cfg) return { error: 'swarm.config.json not readable' };
  const pa = readJ(paFile(ctx), {}) || {};
  const all = (cfg.accounts || []).filter(a => a && a.character && a.enabled !== false);
  const team = all.filter(a => keyOf(a) === leader); if (!team.some(a => a.character === leader)) return { error: `there is no party "${leader}"` };
  const members = team.map(a => ({ name: a.character, role: String(a.role || ''), leader: a.character === leader, membership: TYPES.includes(a.membership) ? a.membership : 'party',
    healer: HEAL_RE.test(String(a.role || '')), oop: ((pa.chars || {})[a.character] || {}).oop || {}, buffs: buffsOf(ctx, a.character) }));
  members.sort((x, y) => (y.leader - x.leader) || x.name.localeCompare(y.name));
  const parties = [...new Set(all.map(keyOf))].sort();
  return { leader, members, protect: protectView(pa, leader, members), parties, rev: revOf(ctx), all: all.map(a => ({ name: a.character, party: keyOf(a), leads: keyOf(a) === a.character })) };
}
/** G14: the files' change stamp the page read (a save against another stamp = 409 "Overwrite?") */
function revOf(ctx) { const st = (f) => { try { return Math.round(fs.statSync(f).mtimeMs); } catch (e) { return 0; } }; return `${st(cfgFile(ctx))}:${st(paFile(ctx))}`; }

function backupDir(ctx) { const B = path.join(ctx.SETTINGS || path.join(ctx.ROOT, 'Settings'), 'backup', 'partymembers_' + new Date().toISOString().replace(/[:.]/g, '-')); fs.mkdirSync(B, { recursive: true }); return B; }

function apply(ctx, b) {
  if (b.confirm !== true) return { code: 400, error: 'confirm: true is needed (GET /api/partymembers shows the party)' };
  const by = String(b.by || 'dashboard').slice(0, 60);
  if (b.newParty) {
    const np = b.newParty || {}, lead = String(np.leader || ''), mem = Array.isArray(np.members) ? np.members.map(String) : [];
    if (!NAME_RE.test(lead) || mem.some(n => !NAME_RE.test(n)) || mem.includes(lead)) return { code: 400, error: 'bad names' };
    const PM = require('./partymove_api'), done = [], ctxM = Object.assign({}, ctx);
    const cfg = readJ(cfgFile(ctx), null); if (!cfg) return { code: 500, error: 'swarm.config.json not readable' };
    const acc = (cfg.accounts || []).find(a => a && a.character === lead); if (!acc) return { code: 400, error: `${lead} is not in swarm.config.json` };
    if (keyOf(acc) !== lead) { const r = PM.apply(ctxM, { name: lead, to: '', confirm: true, by }); if (!r.ok) return { code: 400, error: `${lead}: ${r.error}` }; done.push(...r.changes); }
    for (const n of mem) {
      const c2 = readJ(cfgFile(ctx), {}), a2 = (c2.accounts || []).find(a => a && a.character === n);
      if (!a2) return { code: 400, error: `${n} is not in swarm.config.json`, changes: done };
      if (keyOf(a2) === lead) continue;
      const r = PM.apply(ctxM, { name: n, to: lead, confirm: true, by });
      if (!r.ok) return { code: 400, error: `${n}: ${r.error}`, changes: done, needLeader: r.needLeader || null };
      done.push(...r.changes);
    }
    logLine(ctx, `new party ${lead}: ${mem.join(', ')} | ${done.join(' | ')}`);
    return { ok: true, leader: lead, changes: done, note: 'The bots read swarm.config.json every minute: the in-game parties change by themselves within about a minute.' };
  }
  const leader = String(b.leader || ''); if (!NAME_RE.test(leader)) return { code: 400, error: 'leader=?' };
  if (b.rev && b.force !== true && String(b.rev) !== revOf(ctx)) return { code: 409, conflict: true, error: 'swarm.config.json or party_auto.json changed since you opened the sheet' };
  const CF = cfgFile(ctx), PF = paFile(ctx), cfg = readJ(CF, null); if (!cfg) return { code: 500, error: 'swarm.config.json not readable' };
  const pa = readJ(PF, {}) || {};
  const p = planMembers(cfg, pa, leader, b); if (!p.ok) return { code: 400, error: p.error };
  const B = backupDir(ctx);
  if (p.cfgChanged) { fs.copyFileSync(CF, path.join(B, 'swarm.config.json')); writeAtomic(CF, JSON.stringify(p.cfg, null, 2)); if (typeof ctx.reloadCfg === 'function') try { ctx.reloadCfg(); } catch (e) { } }
  if (p.paChanged) { try { fs.copyFileSync(PF, path.join(B, 'party_auto.json')); } catch (e) { } writeAtomic(PF, JSON.stringify(Object.assign({ v: 1 }, p.pa), null, 1)); }
  logLine(ctx, `${leader} (${by}): ${p.changes.join(' | ')}`);
  return { ok: true, changes: p.changes, backup: B, note: 'The bots read it by themselves (membership within about a minute, protect within seconds). Nothing is restarted.' };
}

async function handle(req, res, url, ctx) {
  const p = url.pathname;
  if (STATIC[p]) { res.writeHead(200, { 'Content-Type': STATIC[p], 'Cache-Control': 'no-cache' }); res.end(fs.readFileSync(path.join(ctx.DIR || __dirname, path.basename(p)))); return true; }
  if (p !== '/api/partymembers') return false;
  if (!ctx.allowed(req, url)) { ctx.send(res, 401, 'text/plain; charset=utf-8', 'Access denied'); return true; }
  try {
    if (req.method === 'GET') {
      const leader = String(url.searchParams.get('leader') || '');
      if (!NAME_RE.test(leader)) { ctx.json(res, 400, { error: 'leader=?' }); return true; }
      const r = info(ctx, leader); ctx.json(res, r.error ? 400 : 200, r); return true;
    }
    if (req.method !== 'POST') { ctx.json(res, 405, { error: 'GET or POST' }); return true; }
    let b = {}; try { let t = ''; for await (const c of req) t += c; b = JSON.parse(t || '{}'); } catch (e) { ctx.json(res, 400, { error: 'bad JSON' }); return true; }
    const r = apply(ctx, b), code = r.code || 200; delete r.code; ctx.json(res, code, r);
  } catch (e) { ctx.json(res, 500, { error: e.message }); }
  return true;
}
module.exports = { handle, planMembers, protectView, info, apply, label };
