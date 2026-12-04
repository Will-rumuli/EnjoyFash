'use strict';
// save.js — player profile + persistence (Platform.load/save → wx.setStorageSync on WeChat)
const Save = (() => {
  // 存档分槽：游客档 + 每个微信账号独立档；退出登录后回到游客档，避免串号
  const K_GUEST = 'mhye_guest_v3', K_ACCT = 'mhye_acct_', K_LEGACY = 'mhye_save_v3', K_SESSION = 'mhye_session';
  const def = () => ({ name: '摸鱼小能手', lv: 1, exp: 0, coins: 0, gems: 0, energy: 100, energyAt: Date.now(), inv: {}, seen: {}, caught: {}, rod: 'bamboo', hook: 'iron', ownRods: ['bamboo'], ownHooks: ['iron'], baits: { worm: 30 }, bait: 'worm', items: { energy: 0, hourglass: 0 }, sound: true, best: { A: 0, B: 0 }, broken: {}, sign: { n: 0, last: '' }, uuid: '', updatedAt: 0, skipLogin: false, privacyAgreed: false, loginPrompted: false });
  const norm = (src) => {
    const x = Object.assign(def(), src || {});
    x.items = Object.assign({ energy: 0, hourglass: 0, sonar: 2, g_fish: 3, g_wine: 3, g_sweet: 3, baro: 1, glasses: 1, line: 1, net: 1 }, x.items);
    x.best = Object.assign({ A: 0, B: 0 }, x.best); x.broken = Object.assign({}, x.broken);
    x.ownRods = Array.isArray(x.ownRods) ? x.ownRods : ['bamboo']; x.ownHooks = Array.isArray(x.ownHooks) ? x.ownHooks : ['iron']; x.baits = Object.assign({}, x.baits);
    if (x.tune && typeof x.tune.marks !== 'number') delete x.tune;
    let gd = 0; while (x.exp >= 100 + (x.lv - 1) * 60 && gd++ < 999) { x.exp -= 100 + (x.lv - 1) * 60; x.lv++; }
    return x;
  };
  let session = 'guest', acct = '', d;
  const slotKey = () => session === 'account' ? K_ACCT + acct : K_GUEST;
  const persist = () => Platform.save(slotKey(), d);
  // 旧版单档平移到游客档，老玩家进度不丢
  (function init() {
    const legacy = Platform.load(K_LEGACY, null);
    if (legacy && !Platform.load(K_GUEST, null)) Platform.save(K_GUEST, legacy);
    let ses = null; try { ses = Platform.load(K_SESSION, null); } catch (e) { }
    if (ses && ses.mode === 'account' && ses.uuid && Platform.load(K_ACCT + ses.uuid, null)) { session = 'account'; acct = ses.uuid; d = norm(Platform.load(K_ACCT + acct, null)); }
    else d = norm(Platform.load(K_GUEST, null));
  })();
  const find = (list, id) => list.find(x => x.id === id);
  // 等级称号：按钓鱼圈叫法，等级越高名号越响
  const RANKS = [[1, '空军'], [5, '钓鱼学徒'], [10, '河边钓手'], [18, '钓鱼佬'], [26, '老钓骨'], [34, '爆护达人'], [44, '巨物猎手'], [55, '江湖钓王'], [70, '钓神']];
  const S = {
    get d() { return d; },
    get inf() { return !!Data.CFG.infinite; },
    current: () => session,
    accountUuid: () => acct,
    accountAt: uuid => { const v = Platform.load(K_ACCT + uuid, null); return v ? norm(v) : null; },
    // 游客是否真的玩过（决定首次绑定微信时要不要询问是否带入进度）
    hasGuestProgress() { const g = norm(Platform.load(K_GUEST, null)); return g.lv > 1 || Object.keys(g.seen || {}).length > 0 || Object.keys(g.inv || {}).length > 0 || g.coins > 0 || g.gems > 0; },
    // 退出登录：先把当前账号档写回本地，再切回游客档
    useGuest() { persist(); session = 'guest'; acct = ''; d = norm(Platform.load(K_GUEST, null)); Platform.save(K_SESSION, { mode: 'guest' }); },
    // 切到微信账号：本机档与云端档取 updatedAt 较新的那一份。
    // updatedAt 是同账号在客户端提交存档时打的时间戳，刚修复的鱼竿一定比云端旧档新，
    // 所以冷启动不会再被云端旧档覆盖；换设备（本机无该账号档）时才用云端恢复。
    useAccount(uuid, src) {
      persist(); session = 'account'; acct = uuid;
      const local = Platform.load(K_ACCT + uuid, null);
      const useLocal = !!local && (!src || (local.updatedAt || 0) >= (src.updatedAt || 0));
      const nd = norm(useLocal ? local : (src || local)); nd.uuid = uuid;
      d = nd; persist(); Platform.save(K_SESSION, { mode: 'account', uuid: uuid });
    },
    // 把当前游客进度并入微信账号（游客档随后清空，避免同一进度出现两份）
    bindGuest(uuid) { session = 'account'; acct = uuid; d.uuid = uuid; persist(); Platform.save(K_GUEST, def()); Platform.save(K_SESSION, { mode: 'account', uuid: uuid }); },
    // 云端没有存档且用户选择重新开始
    startFresh(uuid) { session = 'account'; acct = uuid; d = norm(def()); d.uuid = uuid; persist(); Platform.save(K_SESSION, { mode: 'account', uuid: uuid }); },
    // 云端同步下来的存档整体替换本地档（保留默认字段，兼容旧档）
    replace(src) { d = norm(src); persist(); },
    commit() { d.updatedAt = Date.now(); persist(); if (typeof Cloud !== 'undefined') Cloud.touch(); },
    tickEnergy() { const max = Data.CFG.energyMax, per = Data.CFG.energyRegenSec * 1000, now = Date.now(); if (d.energy >= max) { d.energyAt = now; return; }
      const n = Math.floor((now - d.energyAt) / per); if (n > 0) { d.energy = Math.min(max, d.energy + n); d.energyAt += n * per; if (d.energy >= max) d.energyAt = now; } },
    energyIn() { const per = Data.CFG.energyRegenSec * 1000, r = per - (Date.now() - d.energyAt); return Math.max(0, Math.ceil(r / 1000)); },
    spendEnergy(n) { S.tickEnergy(); if (S.inf) return true; if (d.energy < n) return false; if (d.energy >= Data.CFG.energyMax) d.energyAt = Date.now(); d.energy -= n; S.commit(); return true; },
    addFish(id, n = 1) { d.inv[id] = (d.inv[id] || 0) + n; d.caught[id] = (d.caught[id] || 0) + n; d.seen[id] = true; S.addExp(S.expFor(id) * n); },
    // 等级经验：越值钱的鱼给的经验越多
    expFor: id => { const f = Data.byId[id]; return Math.max(4, Math.round((f.price || 0) / 5) + (f.rarity || 0) * 5); },
    expNeed: lv => 100 + (lv - 1) * 60,
    rank: (lv) => { lv = lv || d.lv; let r = RANKS[0][1]; for (const [l, n] of RANKS) if (lv >= l) r = n; return r; },
    addExp(x) { d.exp += x; let n = 0; while (d.exp >= S.expNeed(d.lv)) { d.exp -= S.expNeed(d.lv); d.lv++; n++; } return n; },
    sell(id, n) { n = Math.min(n, d.inv[id] || 0); if (n <= 0) return 0; const g = n * Data.byId[id].price; d.inv[id] -= n; if (!S.inf) d.coins += g; S.commit(); if (typeof Quests !== 'undefined') Quests.event('sell', { gold: g }); return g; },
    sellAll() { let g = 0; for (const f of Data.FISH) g += S.sell(f.id, d.inv[f.id] || 0); return g; },
    invCount() { let n = 0; for (const k in d.inv) n += d.inv[k]; return n; },
    rod() { return find(Data.RODS, d.rod) || Data.RODS[0]; }, hook() { return find(Data.HOOKS, d.hook) || Data.HOOKS[0]; },
    // 鱼竿耐久：用力过猛会断竿，断竿后不能出钓，需要在商城花钱修复或购买新竿
    rodBroken(id) { return !!d.broken[id || d.rod]; },
    breakRod(id) { d.broken[id || d.rod] = true; S.commit(); if (typeof Cloud !== 'undefined') Cloud.flushNow(); },
    // 修复价 = 竿价 30%，最低 60 金币（青竹竿等低价竿也要收费）
    repairCost(id) { const r = find(Data.RODS, id) || Data.RODS[0]; return Math.max(60, Math.round((r.price || 0) * .3)); },
    repairRod(id) { id = id || d.rod; if (!d.broken[id]) return '无需修复'; const c = S.repairCost(id); if (d.coins < c) return '金币不足'; d.coins -= c; delete d.broken[id]; if (!d.ownRods.includes(id)) d.ownRods.push(id); S.commit(); if (typeof Cloud !== 'undefined') Cloud.flushNow(); return null; },
    bait() { return d.bait ? find(Data.BAITS, d.bait) : null; },
    baitLeft() { return d.bait ? (d.baits[d.bait] || 0) : 0; },
    // one portion of the equipped bait; null when none is equipped or the stock is empty
    useBait() { const b = S.bait(); if (!b || (d.baits[b.id] || 0) <= 0) return null; d.baits[b.id]--; S.commit(); return b; },
    equip(kind, id) { if (kind === 'rod' && d.ownRods.includes(id) && !d.broken[id]) d.rod = id; else if (kind === 'hook' && d.ownHooks.includes(id)) d.hook = id; else if (kind === 'bait') d.bait = id; S.commit(); },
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

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Save = Save;
