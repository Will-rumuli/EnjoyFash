'use strict';
// save.js — player profile + persistence (Platform.load/save → wx.setStorageSync on WeChat)
const Save = (() => {
  const KEY = 'mhye_save_v3';
  const def = () => ({ name: '摸鱼小能手', lv: 1, exp: 0, coins: 500, gems: 30, energy: 100, energyAt: Date.now(), inv: {}, seen: {}, caught: {}, rod: 'bamboo', hook: 'iron', ownRods: ['bamboo'], ownHooks: ['iron'], baits: { worm: 30 }, bait: 'worm', items: { energy: 0, hourglass: 0 }, sound: true, best: { A: 0, B: 0 } });
  let d = Object.assign(def(), Platform.load(KEY, {}));
  d.items = Object.assign({ energy: 0, hourglass: 0, sonar: 2, g_fish: 3, g_wine: 3, g_sweet: 3, baro: 1, glasses: 1, line: 1, net: 1 }, d.items); d.best = Object.assign({ A: 0, B: 0 }, d.best); if (d.tune && typeof d.tune.marks !== 'number') delete d.tune;
  const find = (list, id) => list.find(x => x.id === id);
  const S = {
    get d() { return d; },
    get inf() { return !!Data.CFG.infinite; },
    commit() { Platform.save(KEY, d); },
    tickEnergy() { const max = Data.CFG.energyMax, per = Data.CFG.energyRegenSec * 1000, now = Date.now(); if (d.energy >= max) { d.energyAt = now; return; }
      const n = Math.floor((now - d.energyAt) / per); if (n > 0) { d.energy = Math.min(max, d.energy + n); d.energyAt += n * per; if (d.energy >= max) d.energyAt = now; } },
    energyIn() { const per = Data.CFG.energyRegenSec * 1000, r = per - (Date.now() - d.energyAt); return Math.max(0, Math.ceil(r / 1000)); },
    spendEnergy(n) { S.tickEnergy(); if (S.inf) return true; if (d.energy < n) return false; if (d.energy >= Data.CFG.energyMax) d.energyAt = Date.now(); d.energy -= n; S.commit(); return true; },
    addFish(id, n = 1) { d.inv[id] = (d.inv[id] || 0) + n; d.caught[id] = (d.caught[id] || 0) + n; d.seen[id] = true; S.addExp(Data.byId[id].rarity * 4 + 3); },
    addExp(x) { d.exp += x; while (d.exp >= d.lv * 40) { d.exp -= d.lv * 40; d.lv++; } },
    sell(id, n) { n = Math.min(n, d.inv[id] || 0); if (n <= 0) return 0; const g = n * Data.byId[id].price; d.inv[id] -= n; if (!S.inf) d.coins += g; S.commit(); if (typeof Quests !== 'undefined') Quests.event('sell', { gold: g }); return g; },
    sellAll() { let g = 0; for (const f of Data.FISH) g += S.sell(f.id, d.inv[f.id] || 0); return g; },
    invCount() { let n = 0; for (const k in d.inv) n += d.inv[k]; return n; },
    rod() { return find(Data.RODS, d.rod) || Data.RODS[0]; }, hook() { return find(Data.HOOKS, d.hook) || Data.HOOKS[0]; },
    bait() { return d.bait ? find(Data.BAITS, d.bait) : null; },
    baitLeft() { return d.bait ? (d.baits[d.bait] || 0) : 0; },
    // one portion of the equipped bait; null when none is equipped or the stock is empty
    useBait() { const b = S.bait(); if (!b || (d.baits[b.id] || 0) <= 0) return null; d.baits[b.id]--; S.commit(); return b; },
    equip(kind, id) { if (kind === 'rod' && d.ownRods.includes(id)) d.rod = id; else if (kind === 'hook' && d.ownHooks.includes(id)) d.hook = id; else if (kind === 'bait') d.bait = id; S.commit(); },
    unequipBait() { d.bait = ''; S.commit(); },
    buy(kind, item, qty = 1) {
      const gem = item.gem ? item.gem * qty : 0, coin = item.gem ? 0 : item.price * qty;
      if (!S.inf) { if (gem && d.gems < gem) return '钻石不足'; if (coin && d.coins < coin) return '金币不足'; d.gems -= gem; d.coins -= coin; }
      if (kind === 'rod') { d.ownRods.push(item.id); d.rod = item.id; } else if (kind === 'hook') { d.ownHooks.push(item.id); d.hook = item.id; }
      else if (kind === 'bait') { d.baits[item.id] = (d.baits[item.id] || 0) + qty; if (!d.bait) d.bait = item.id; }
      else if (item.id === 'refill') { d.energy = Data.CFG.energyMax; d.energyAt = Date.now(); }
      else d.items[item.id] = (d.items[item.id] || 0) + qty;
      S.commit(); if (typeof Quests !== 'undefined') Quests.event('buy', { gold: coin }); return null;
    },
    // consume one single-use item (fishing gear); false when none left
    spendItem(id) { if ((d.items[id] || 0) <= 0) return false; d.items[id]--; S.commit(); return true; },
    useItem(id) { if ((d.items[id] || 0) <= 0) return false; if (id === 'energy') { if (d.energy >= Data.CFG.energyMax) return false; d.energy = Math.min(Data.CFG.energyMax, d.energy + 30); } else return false; d.items[id]--; S.commit(); return true; }
  };
  return S;
})();
