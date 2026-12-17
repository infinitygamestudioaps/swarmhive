'use strict';
// BOOKONCE-2026-12-17 guard (owner: "I keep seeing Crafter1's crafting menu open? Why?"): reading the recipe book (0xB5) makes the game client open
// the recipe-book window; the status tick re-read it every 10 min (2,095 reads). The book is read once, then only on a learn / Create Item level
// change / !craft book / after 6 h.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'Scripts_dev', 'swarm.js'), 'utf8');
let fails = 0; const check = (c, n, info) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (!c && info !== undefined ? ' - ' + JSON.stringify(info) : '')); if (!c) fails++; };
const i = src.indexOf('function craftBookFresh('); if (i < 0) throw new Error('craftBookFresh missing');
const fresh = new Function(src.slice(i, src.indexOf('\n', i)) + '\nreturn craftBookFresh;')();
const H = 3600000, T = 1e12, book = { at: T, ids: [1, 2], lvl: 9 };
check(fresh(book, 9, T + 11 * 60000) === true, 'the old 10 min re-read is gone: a book 11 min old with the same Create Item level is fresh');
check(fresh(book, 9, T + 5.9 * H) === true, 'fresh for almost 6 h');
check(fresh(book, 9, T + 6.1 * H) === false, 'read again after 6 h (fallback)');
check(fresh(book, 10, T + 60000) === false, 'a Create Item level change forces a read');
check(fresh(null, 9, T) === false, 'no book yet = read once');
// source: the status tick never forces, learn / order paths use the cache unless a learn happened
const tick = src.slice(src.indexOf('async function craftTick('), src.indexOf('const learnable = CRAFT_RECIPES'));
check(/craftReadBook\(false\)/.test(tick) && !/craftReadBook\(true\)/.test(tick), 'craftTick reads with force = false');
const rl = src.slice(src.indexOf('async function craftReadBook('), src.indexOf('/** one craft of this recipe'));
check(/!force && craftBookFresh\(/.test(rl) && !/600000/.test(rl) && /lvl: stashSkillLvl\(172\)/.test(rl), 'craftReadBook uses craftBookFresh (6 h, level kept) and no 10 min cache');
const t2 = src.slice(src.indexOf('const book = lvl > 0 && myTown'), src.indexOf('const learnable'));
check(/craftReadBook\(true\)/.test(src.slice(src.indexOf('if (cfg.learn && book)'), src.indexOf('const next = onlyKey'))), 'the learn path still forces a read');
check(/a === 'book'\) \{ craftReadBook\(true\)/.test(src), '!craft book (owner order) still forces a read');
const rc = src.slice(src.indexOf('async function rcpLearn('), src.indexOf('async function craftBuyRecipes('));
check(/craftReadBook\(false\)/.test(rc) && /const b2 = await craftReadBook\(true\)/.test(rc), 'rcpLearn: before the learn the cache, after the learn a forced read');
const br = src.slice(src.indexOf('async function craftBuyRecipes('), src.indexOf('// --- hand-in orders that wait'));
check(/craftReadBook\(false\)/.test(br) && /craftReadBook\(plan\.learn\.length > 0\)/.test(br), 'craftBuyRecipes: cache first, forced read only when something was learned');
process.exit(fails ? 1 : 0);
