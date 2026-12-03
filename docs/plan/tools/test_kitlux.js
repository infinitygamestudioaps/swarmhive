// KITLUX-2026-11-27 (owner: "Tallum set can be bought in Giran why does it say 'Not sold in Giran (get these elsewhere)' Tallum Helmet (heavy) ...
// Tallum Gloves (heavy) ..."): the Frenzy kit's "Buy what is missing" read only the ordinary Giran shops (shopscan_giran.json, C grade at most).
// Now the dashboard plan and the bot's !kitbuy also use the luxury shop (giran_market.json: Alexandria's adena exchange lists) and the SEALED
// gloves / boots with Pushkin's unsealing fee - the same index the gear-up uses (swarm.js giranShopIndex LUXURY + SEALBUY, buyGearPicks).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), rd = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/^﻿/, ''));
const F = require(path.join(ROOT, 'Dashboard/frenzykit_api.js'));
const SRC = fs.readFileSync(path.join(ROOT, 'Scripts_dev/swarm.js'), 'utf8');
let ok = 0, bad = 0; const t = (m, c, d) => { if (c) { ok++; console.log('ok   ' + m); } else { bad++; console.log('FAIL ' + m + (d !== undefined ? ' :: ' + JSON.stringify(d).slice(0, 300) : '')); } };

const kit = rd('Scripts/data/frenzy_kit.json'), uns = rd('Scripts/data/unseal_h5.json');
const idx = F.shopIndex(rd('Scripts/data/shopscan_giran.json'), rd('Scripts/data/giran_market.json'), uns);
const rows = F.buyPlan(kit, F.kitStatus(kit, [], [], uns).slots, idx), row = (l) => rows.find(r => r.label === l) || {};
t('owner replay: Tallum Helmet (heavy) = buy at Alexandria (luxury shop), not "not sold in Giran"', row('Tallum Helmet (heavy)').status === 'buy' && row('Tallum Helmet (heavy)').npc === 'Alexandria' && /luxury shop/.test(row('Tallum Helmet (heavy)').why), row('Tallum Helmet (heavy)'));
const g = row('Tallum Gloves (heavy)');
t('owner replay: Tallum Gloves (heavy) = the SEALED gloves + Pushkin\'s fee in the price, and it says so', g.status === 'buy' && /Sealed Tallum Gloves/.test(g.why) && /Pushkin/.test(g.why) && g.price > 890000, g);
t('Tallum Plate Armor too', row('Tallum Plate Armor').status === 'buy');
t('S.A. weapons stay "not sold in Giran" (shops never sell them)', rows.filter(r => r.slot === 'weapon').every(r => r.status !== 'buy' || !/ - (Conversion|Health)$/.test(r.name)));
t('without the market file the old index still works (one argument)', typeof F.shopIndex(rd('Scripts/data/shopscan_giran.json')) === 'object');
t('dashboard info() feeds giran_market.json + unseal_h5.json to the index', fs.readFileSync(path.join(ROOT, 'Dashboard/frenzykit_api.js'), 'utf8').includes("shopIndex(scan, ctx.readJson(path.join(ctx.DATA, 'giran_market.json'), null), ctx.readJson(path.join(ctx.DATA, 'unseal_h5.json'), null))"));

// bot side: kitBuyRun buys a luxury offer through the gear-up's buyer (exchange list + Pushkin), never a route walk to 'market'
const run = SRC.slice(SRC.indexOf('async function kitBuyRun(ids, why) {'), SRC.indexOf('const KB = { busy: false'));
const iLux = run.indexOf('if (G.offer.market) {'), iWalk = run.indexOf('if (!(await ijGiranGo(G.offer.route)))');
t('!kitbuy: a luxury offer goes to buyGearPicks before any recorded-route walk', iLux > 0 && iWalk > iLux && run.slice(iLux, iWalk).includes('await buyGearPicks([pick])') && run.slice(iLux, iWalk).includes('continue;'));
t('!kitbuy: never buys what is already in the bag, checks the adena first', run.slice(iLux, iWalk).includes("bagCount(r.id) > 0) { res.push(`${r.name}: already in the bag, not bought`)") && run.slice(iLux, iWalk).includes('if (a0 < need)'));
t('kitBuyPlan says "Giran luxury shop" for those offers', SRC.includes('offer.market ? `${offer.npc} (Giran luxury shop${offer.sealed ?'));
t('the bot index is the gear-up one (luxury + sealed variants)', SRC.includes("kitBuyPlan(K, ids, giranShopIndex(), have)") && SRC.includes('SEALBUY-2026-10-30'));
console.log(`kitlux: ${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0);
