'use strict';
// save.js — player profile + persistence (Platform.load/save → wx.setStorageSync on WeChat)
const Save = (() => {
  // 存档分槽：游客档 + 每个微信账号独立档；退出登录后回到游客档，避免串号
  const K_GUEST = 'mhye_guest_v3', K_ACCT = 'mhye_acct_', K_LEGACY = 'mhye_save_v3', K_SESSION = 'mhye_session', K_PREFS = 'mhye_prefs', K_PEND = 'mhye_pending_', K_REP = 'mhye_repaired_';
  const def = () => ({ name: '摸鱼小能手', lv: 1, exp: 0, coins: 0, gems: 0, energy: 100, energyAt: Date.now(), inv: {}, seen: {}, caught: {}, rod: 'bamboo', hook: 'iron', ownRods: ['bamboo'], ownHooks: ['iron'], baits: { worm: 30 }, bait: 'worm', items: { energy: 0, hourglass: 0 }, sound: true, gq: 1, best: { A: 0, B: 0 }, bestLv: 0, broken: {}, sign: { n: 0, last: '' }, uuid: '', updatedAt: 0, syncAt: 0, skipLogin: false, privacyAgreed: false, loginPrompted: false, cloudAsked: false, tank: { cap: 10, n: 0, at: Date.now(), fish: [], inc: 0 }, rot: {}, tut: { intro: false, A: false, B: false, warehouse: false, shop: false, tank: false, codex: false, tasks: false, sign: false, tune: false } });
  // 数量类字段统一归一为“非负整数”：旧档/坏档里的字符串、null、NaN 一并清掉。
  // 否则一次异常写入就会把金币/库存/任务进度变成 NaN，并被当成正常存档同步到云端。
  const num = (v, d0) => { const n = Math.floor(Number(v)); return isFinite(n) && n >= 0 ? n : (d0 || 0); };
  const TANK_DEAD = 24 * 3600;   // 断粮多久算饿死（秒）
  const TANK_GROW_MAX = .35;     // 入缸后最多增重 35%（且不能超过品种极限体重）
  // 每条鱼的增重上限：受品种极限体重和 35% 上限双重约束，大鱼/接近极限的鱼几乎长不动
  const tankGrowCap = (sp, kg) => !sp ? 0 : Math.max(0, Math.min(TANK_GROW_MAX, (sp.kg[1] - kg) / Math.max(.01, kg)));
  const cmap = m => { const o = {}; if (m && typeof m === 'object') for (const k in m) o[k] = num(m[k], 0); return o; };
  // 本地时区的自然日字符串（如 2026-12-08）：每日任务刷新与签到共用，quests.js 通过 Save.dayStr 取用（单一口径）
  const dayStr = ts => { const t = ts ? new Date(ts) : new Date(), p = n => (n < 10 ? '0' : '') + n; return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()); };
  // 时间口径统一：云函数返回 serverNow 后以服务器时间为准，防止改手机时间刷体力/每日/签到
  const nowTs = () => (typeof Cloud !== 'undefined' && Cloud.now) ? Cloud.now() : Date.now();
  const norm = (src) => {
    const x = Object.assign(def(), src || {});
    const EMAX = (typeof Data !== 'undefined' && Data.CFG) ? Data.CFG.energyMax : 100;
    x.lv = Math.max(1, num(x.lv, 1)); x.exp = num(x.exp, 0);
    x.coins = num(x.coins, 0); x.gems = num(x.gems, 0);
    x.energy = Math.min(EMAX, num(x.energy, EMAX));
    x.energyAt = +x.energyAt; if (!isFinite(x.energyAt) || x.energyAt <= 0) x.energyAt = Date.now();
    x.updatedAt = num(x.updatedAt, 0); x.syncAt = num(x.syncAt, 0);
    x.items = Object.assign({ energy: 0, hourglass: 0, sonar: 2, g_fish: 3, g_wine: 3, g_sweet: 3, baro: 1, glasses: 1, line: 1, net: 1 }, (x.items && typeof x.items === 'object') ? x.items : null);
    for (const k in x.items) x.items[k] = num(x.items[k], 0);
    x.best = Object.assign({ A: 0, B: 0 }, (x.best && typeof x.best === 'object') ? x.best : null); x.best.A = num(x.best.A, 0); x.best.B = num(x.best.B, 0);
    x.bestLv = num(x.bestLv, 0);   // 无尽摸鱼：历史最高通关关卡
    x.broken = (x.broken && typeof x.broken === 'object') ? Object.assign({}, x.broken) : {};
    x.ownRods = Array.isArray(x.ownRods) ? x.ownRods : ['bamboo']; x.ownHooks = Array.isArray(x.ownHooks) ? x.ownHooks : ['iron'];
    x.inv = cmap(x.inv); x.caught = cmap(x.caught); x.baits = cmap(x.baits);
    if (!x.seen || typeof x.seen !== 'object') x.seen = {};
    if (!Array.isArray(x.diary)) x.diary = [];
    // 水族箱：容量夹在 10~30，逐条校验鱼（品种必须存在，体重/肥度/饱食度夹紧），坏档不会让整箱失效
    const tk = (x.tank && typeof x.tank === 'object') ? x.tank : {};
    x.tank = { cap: Math.max(10, Math.min(30, num(tk.cap, 10) || 10)), n: num(tk.n, 0), at: +tk.at || Date.now(), fish: [], inc: Math.max(0, +tk.inc || 0) };
    if (Array.isArray(tk.fish)) for (const f of tk.fish) {
      if (!f || typeof Data === 'undefined' || !Data.byId || !Data.byId[f.id]) continue;
      const kg = Math.max(.01, +(+f.kg || 0) || Data.byId[f.id].kg[0]);
      const gc = tankGrowCap(Data.byId[f.id], kg);
      x.tank.fish.push({ u: num(f.u, 0) || (x.tank.n = (x.tank.n || 0) + 1), id: f.id, kg, grow: Math.max(0, Math.min(gc, +(+f.grow || 0))), sat: Math.max(-90000, Math.min(24 * 3600, +(+f.sat || 0))) });
    }
    x.tank.fish.length = Math.min(x.tank.fish.length, x.tank.cap);
    x.rot = cmap(x.rot);
    // 品质记录（出售溢价用）：补齐长度，旧档少写一位时不会产生 NaN
    if (x.rec && typeof x.rec === 'object') for (const id in x.rec) {
      const r = x.rec[id];
      if (!r || typeof r !== 'object') { delete x.rec[id]; continue; }
      r.n = [0, 1, 2, 3].map(i => num((r.n || [])[i], 0));
      r.u = [0, 1, 2].map(i => num((r.u || [])[i], 0));
      r.best = +(+r.best || 0);
    }
    // 任务/成就累计数量与每日进度
    const q = x.q;
    if (q && typeof q === 'object') {
      if (q.c && typeof q.c === 'object') for (const k in q.c) q.c[k] = num(q.c[k], 0);
      if (Array.isArray(q.daily)) for (const t of q.daily) { if (!t) continue; t.prog = num(t.prog, 0); t.tgt = Math.max(1, num(t.tgt, 1)); }
      q.dayTs = num(q.dayTs, 0);
      // 每日任务条数必须与 quests.js 的定义一致：坏档（如 daily: []）会让「全勤宝箱」被直接领走，整组作废，
      // 交给 Quests.ensure() 重新生成（Quests 尚未加载时只挡空数组，ensure() 里还有一次同样校验）
      const dn = (typeof Quests !== 'undefined' && Quests.DAILY_N) || 0;
      if (!Array.isArray(q.daily) || !q.daily.length || (dn && q.daily.length !== dn) || q.daily.some(t => !t || typeof t !== 'object')) q.daily = null;
      // 老存档没有日期串：用 dayTs 推算一次，跨天判断才有依据
      if (typeof q.day !== 'string' || !q.day) q.day = q.dayTs ? dayStr(q.dayTs) : '';
      // 总渔获统一口径：捕获时累加（q.c.catch 为唯一真相，d.caught 供排行榜按鱼种汇总）。
      // 老存档里 d.caught 只在结算时累加（放弃结算/放生保护物种会少记），这里按较大值对齐，任何一边都不会倒退。
      if (!q.c || typeof q.c !== 'object') q.c = {};
      let ctot = 0; for (const k in x.caught) ctot += x.caught[k] || 0;
      const cc = num(q.c.catch, 0);
      if (ctot >= cc) q.c.catch = ctot; else x.caught.__other = (x.caught.__other || 0) + (cc - ctot);   // 差额是未结算/放生的鱼，物种未知，单独记账不编造鱼种
    }
    // 画质档位（0 低 / 1 中 / 2 高）：只属于这台设备，走 PREF_KEYS，坏值一律夹回合法范围
    if (x.gq !== undefined) x.gq = Math.max(0, Math.min(2, num(x.gq, 1)));
    if (x.sign && typeof x.sign === 'object') x.sign.n = num(x.sign.n, 0);
    // 调漂改为三档灵/钝：兼容旧档 marks（目数）迁移为 mode（0 轻灵 / 1 标准 / 2 重钝）
    if (x.tune && typeof x.tune === 'object') {
      if (typeof x.tune.mode === 'number') x.tune = { mode: Math.max(0, Math.min(2, Math.floor(x.tune.mode))) };
      else if (typeof x.tune.marks === 'number') x.tune = { mode: x.tune.marks <= 2 ? 2 : x.tune.marks >= 3.5 ? 0 : 1 };
      else delete x.tune;
    } else if (x.tune !== undefined) delete x.tune;
    // 新手教程进度：统一为布尔字段；老玩家（旧档无 tut 且 lv>1）直接视为已看过，不强制重看
    const hasTut = !!(src && src.tut && typeof src.tut === 'object');
    const tt = hasTut ? src.tut : {};
    x.tut = { intro: !!tt.intro, A: !!tt.A, B: !!tt.B, warehouse: !!tt.warehouse, shop: !!tt.shop, tank: !!tt.tank, codex: !!tt.codex, tasks: !!tt.tasks, sign: !!tt.sign, tune: !!tt.tune };
    if (!hasTut && x.lv > 1) x.tut.intro = x.tut.A = x.tut.B = true;
    let gd = 0; while (x.exp >= 100 + (x.lv - 1) * 60 && gd++ < 999) { x.exp -= 100 + (x.lv - 1) * 60; x.lv++; }
    return x;
  };
  // 设备级偏好：隐私同意/音效/登录提示只属于这台设备，不能被云端存档覆盖
  const PREF_KEYS = ['privacyAgreed', 'sound', 'gq', 'skipLogin', 'loginPrompted', 'cloudAsked'];
  const pickPrefs = src => { const p = {}; for (const k of PREF_KEYS) p[k] = src[k]; return p; };
  let session = 'guest', acct = '', d;
  // 写盘节流：commit 只在内存里标 dirty，由 400ms 定时器合并落盘（每条鱼/每次用道具都同步写盘是真机卡顿的主因）；
  // flushNow() 立即落盘，供关键节点（购买/领奖/结算/换装备）、扣款类操作与退到后台时调用。
  let dirty = false, flushT = 0, prefsSnap = null; const pendSnap = {};
  const FLUSH_MS = 400;
  // 偏好只在字段真的变了才写盘（原来每次 commit 都写一次，白白多一次同步 setStorageSync）
  const savePrefs = src => { const p = pickPrefs(src); if (prefsSnap) { let same = true; for (const k of PREF_KEYS) if (prefsSnap[k] !== p[k]) { same = false; break; } if (same) return; } prefsSnap = p; Platform.save(K_PREFS, p); };
  const applyPrefs = src => { const p = Platform.load(K_PREFS, null); if (p) for (const k of PREF_KEYS) if (p[k] !== undefined) src[k] = p[k]; return src; };
  const slotKey = () => session === 'account' ? K_ACCT + acct : K_GUEST;
  const persist = () => Platform.save(slotKey(), d);
  // 旧版单档平移到游客档，老玩家进度不丢
  (function init() {
    const legacy = Platform.load(K_LEGACY, null);
    if (legacy && !Platform.load(K_GUEST, null)) Platform.save(K_GUEST, legacy);
    let ses = null; try { ses = Platform.load(K_SESSION, null); } catch (e) { }
    if (ses && ses.mode === 'account' && ses.uuid && Platform.load(K_ACCT + ses.uuid, null)) { session = 'account'; acct = ses.uuid; d = norm(Platform.load(K_ACCT + acct, null)); }
    else d = norm(Platform.load(K_GUEST, null));
    const pr = Platform.load(K_PREFS, null);
    if (pr) applyPrefs(d); else savePrefs(d);
    prefsSnap = pickPrefs(d);   // 记录已落盘的偏好，之后只有真的变化才再写
  })();
  const find = (list, id) => list.find(x => x.id === id);
  // 等级称号：按钓鱼圈叫法，等级越高名号越响
  const RANKS = [[1, '空军'], [5, '钓鱼学徒'], [10, '河边钓手'], [18, '钓鱼佬'], [26, '老钓骨'], [34, '爆护达人'], [44, '巨物猎手'], [55, '江湖钓王'], [70, '钓神']];
  const S = {
    get d() { return d; },
    get inf() { return !!Data.CFG.infinite; },
    current: () => session,
    accountUuid: () => acct,
    dayStr,
    accountAt: uuid => { const v = Platform.load(K_ACCT + uuid, null); return v ? norm(v) : null; },
    // 游客是否真的玩过（决定首次绑定微信时要不要询问是否带入进度）
    hasGuestProgress() { const g = norm(Platform.load(K_GUEST, null)); return g.lv > 1 || Object.keys(g.seen || {}).length > 0 || Object.keys(g.inv || {}).some(k => g.inv[k] > 0) || g.coins > 0 || g.gems > 0; },
    // 退出登录：先把当前账号档写回本地，再切回游客档
    useGuest() { persist(); session = 'guest'; acct = ''; d = applyPrefs(norm(Platform.load(K_GUEST, null))); Platform.save(K_SESSION, { mode: 'guest' }); },
    // 切到微信账号：force=false 用本机档（本机有未上传改动），force=true 用云端档。
    // 云端是账号数据的主库，本机存档只是“未上传改动的缓冲区”。
    useAccount(uuid, src, force) {
      persist(); session = 'account'; acct = uuid;
      const local = Platform.load(K_ACCT + uuid, null);
      const useLocal = !force && !!local;
      const nd = applyPrefs(norm(useLocal ? local : (src || local))); nd.uuid = uuid;
      d = nd; persist();
      S.setPending(useLocal, uuid);
      Platform.save(K_SESSION, { mode: 'account', uuid: uuid });
    },
    // 把当前游客进度并入微信账号（游客档随后清空，避免同一进度出现两份）
    bindGuest(uuid) {
      session = 'account'; acct = uuid; d.uuid = uuid; savePrefs(d); persist();
      S.setPending(true, uuid);
      Platform.save(K_GUEST, Object.assign(def(), pickPrefs(d)));
      Platform.save(K_SESSION, { mode: 'account', uuid: uuid });
    },
    // 云端没有存档且用户选择重新开始（保留本机隐私同意/音效设置）
    startFresh(uuid) {
      session = 'account'; acct = uuid; d = applyPrefs(norm(def())); d.uuid = uuid;
      persist(); S.setPending(true, uuid);
      Platform.save(K_SESSION, { mode: 'account', uuid: uuid });
    },
    // 任何一次数据变化：标记“待上传”交给云端同步，并在内存里标 dirty，由 400ms 定时器合并落盘；
    // 关键节点与扣款类操作必须紧跟 flushNow()，否则进程被杀会丢数据。
    commit() {
      d.updatedAt = nowTs(); S.setPending(true); savePrefs(d); dirty = true;
      if (!flushT) { if (typeof setTimeout !== 'function') S.flushNow(); else flushT = setTimeout(() => { flushT = 0; S.flushNow(); }, FLUSH_MS); }
      if (typeof Cloud !== 'undefined') Cloud.touch();
    },
    // 立即落盘（退出/进入后台/关键节点/扣款类操作）：清掉定时器并把尚未落盘的改动写下去
    flushNow() { if (flushT) { clearTimeout(flushT); flushT = 0; } if (dirty) { dirty = false; persist(); } },
    // 上传成功：记录云端版本号并清掉待上传标记；若 sentAt 之后又有新改动则保留标记继续补传。
    // uuid 用于“上传途中已退出登录”的情况：只清对应账号的标记，不碰当前存档。
    markSynced(at, sentAt, uuid) { const same = !uuid || (session === 'account' && acct === uuid); if (same) { const v = at || 0; if (v && v !== d.syncAt) d.syncAt = v; } if (!sentAt || !same || d.updatedAt <= sentAt) S.setPending(false, uuid); if (same) persist(); },
    // 待上传标记值不变就不重复写盘（原来每次 commit 都会多一次同步 setStorageSync）
    setPending(v, uuid) { const u = uuid || (session === 'account' ? acct : ''); if (!u) return; v = !!v; if (pendSnap[u] === v) return; pendSnap[u] = v; Platform.save(K_PEND + u, v); },
    hasPending(uuid) { return !!Platform.load(K_PEND + (uuid || acct), null); },
    // 已付费修好、但云端还没确认落库的鱼竿。云端旧档说它坏时以这份记录为准，
    // 避免“钱扣了、竿修好了，重新登录又被云端旧档覆盖回损坏”。
    repairs() { if (session !== 'account' || !acct) return {}; return Platform.load(K_REP + acct, {}) || {}; },
    markRepaired(id) { if (session !== 'account' || !acct) return; const r = S.repairs(); r[id] = Date.now(); Platform.save(K_REP + acct, r); },
    clearRepaired(id) { if (session !== 'account' || !acct) return; const r = S.repairs(); if (r[id]) { delete r[id]; Platform.save(K_REP + acct, r); } },
    // 上传成功且内容已确认落库：这份修理记录就可以作废了
    confirmRepairs(snap) { if (session !== 'account' || !acct) return; const r = S.repairs(); let ch = false; for (const id in r) if (!snap.broken || !snap.broken[id]) { delete r[id]; ch = true; } if (ch) Platform.save(K_REP + acct, r); },
    // 采用存档后重新应用本机已付费的修理（返回是否改动过，需要再上传）
    applyRepairs() { if (session !== 'account' || !acct) return false; const r = S.repairs(); let ch = false; for (const id in r) if (d.broken[id]) { delete d.broken[id]; ch = true; } return ch; },
    tickEnergy() { const max = Data.CFG.energyMax, per = Data.CFG.energyRegenSec * 1000, now = nowTs(); if (d.energy >= max) { d.energyAt = now; return; }
      const n = Math.floor((now - d.energyAt) / per); if (n > 0) { d.energy = Math.min(max, d.energy + n); d.energyAt += n * per; if (d.energy >= max) d.energyAt = now; } },
    energyIn() { const per = Data.CFG.energyRegenSec * 1000, r = per - (nowTs() - d.energyAt); return Math.max(0, Math.ceil(r / 1000)); },
    spendEnergy(n) { S.tickEnergy(); if (S.inf) return true; if (d.energy < n) return false; if (d.energy >= Data.CFG.energyMax) d.energyAt = nowTs(); d.energy -= n; S.commit(); S.flushNow(); return true; },
    // 鱼入库：品质溢价额度（rec.u）必须与库存同生共死 —— 只有真正入库的鱼才记品质，
    // 避免“放弃结算 → 有溢价额度却没有对应库存”之后卖同种普通鱼白领溢价。d.caught 改为捕获时累加（见 Quests.event）。
    addFish(id, n = 1, quality = 0) { d.inv[id] = (d.inv[id] || 0) + n; d.seen[id] = true; S.addExp(S.expFor(id) * n); if (typeof Quests !== 'undefined') Quests.bankQuality(id, quality, n); },
    // 一局渔获入库（结算时调用）：数量以 run.caught 为准，品质按 run.log 里捕获时摇出的 ql 逐条对应，随后立即落盘
    bankRun(run) {
      const caught = (run && run.caught) || {}, log = (run && run.log) || [], ql = {};
      for (const e of log) if (e && !e.released && e.id) (ql[e.id] = ql[e.id] || []).push(e.ql | 0);
      let n = 0;
      for (const id in caught) { const c = caught[id] | 0, list = ql[id] || []; for (let i = 0; i < c; i++) { S.addFish(id, 1, list[i] || 0); n++; } }
      S.commit(); S.flushNow();
      return n;
    },
    // 等级经验：越值钱的鱼给的经验越多
    expFor: id => { const f = Data.byId[id]; return Math.max(4, Math.round((f.price || 0) / 5) + (f.rarity || 0) * 5); },
    expNeed: lv => 100 + (lv - 1) * 60,
    rank: (lv) => { lv = lv || d.lv; let r = RANKS[0][1]; for (const [l, n] of RANKS) if (lv >= l) r = n; return r; },
    addExp(x) { d.exp += x; let n = 0; while (d.exp >= S.expNeed(d.lv)) { d.exp -= S.expNeed(d.lv); d.lv++; n++; } return n; },
    // 售价 = 基础价 + 品质溢价（品质在捕获时由重量/难度决定，这里一次性结算）
    sell(id, n) {
      const f = Data.byId[id]; if (!f) return 0;
      n = Math.floor(Number(n)); if (!isFinite(n)) n = d.inv[id] || 0;
      n = Math.min(n, d.inv[id] || 0); if (n <= 0) return 0;
      let g = n * f.price;
      if (typeof Quests !== 'undefined') g += Quests.bonusFor(id, n, true);
      d.inv[id] -= n; if (!S.inf) d.coins += g;
      if (typeof Quests !== 'undefined') Quests.event('sell', { gold: g }); else S.commit();
      S.flushNow();   // 库存减少 + 金币入账：立即落盘
      return g;
    },
    // 一键全卖：合并成一次存档写入，避免按鱼种重复 commit
    sellAll() {
      let g = 0;
      for (const f of Data.FISH) {
        const n = d.inv[f.id] || 0; if (n <= 0) continue;
        g += n * f.price;
        if (typeof Quests !== 'undefined') g += Quests.bonusFor(f.id, n, true);
        d.inv[f.id] = 0;
      }
      // 臭鱼按 30% 价一并清掉
      for (const id in d.rot) { const n = d.rot[id] || 0; if (n > 0) { g += n * S.rotPrice(id); d.rot[id] = 0; } }
      if (g > 0) { if (!S.inf) d.coins += g; if (typeof Quests !== 'undefined') Quests.event('sell', { gold: g }); else S.commit(); S.flushNow(); }
      return g;
    },
    // 仓库鱼总数：新鲜鱼 + 臭鱼都算库存（臭鱼仍单独存放、单独低价处理）
    invCount() { let n = 0; for (const k in d.inv) n += d.inv[k] || 0; for (const k in d.rot) n += d.rot[k] || 0; return n; },
    rod() { return find(Data.RODS, d.rod) || Data.RODS[0]; }, hook() { return find(Data.HOOKS, d.hook) || Data.HOOKS[0]; },
    // 鱼竿耐久：用力过猛会断竿，断竿后不能出钓，需要在商城花钱修复或购买新竿
    rodBroken(id) { return !!d.broken[id || d.rod]; },
    breakRod(id) { id = id || d.rod; d.broken[id] = true; S.clearRepaired(id); S.commit(); S.flushNow(); if (typeof Cloud !== 'undefined') Cloud.flushNow(); },
    // 修复价 = 竿价 10%，最低 40 金币（青竹竿等低价竿也要收费）
    repairCost(id) { const r = find(Data.RODS, id) || Data.RODS[0]; return Math.max(40, Math.round((r.price || 0) * .1)); },
    repairRod(id) { id = id || d.rod; if (!d.broken[id]) return '无需修复'; const c = S.repairCost(id); if (d.coins < c) return '金币不足'; d.coins -= c; delete d.broken[id]; S.markRepaired(id); if (!d.ownRods.includes(id)) d.ownRods.push(id); S.commit(); S.flushNow(); if (typeof Cloud !== 'undefined') Cloud.flushNow(); return null; },
    bait() { return d.bait ? find(Data.BAITS, d.bait) : null; },
    baitLeft() { return d.bait ? (d.baits[d.bait] || 0) : 0; },
    // one portion of the equipped bait; null when none is equipped or the stock is empty
    // quiet=true 时不立即写档（由调用方统一 commit，避免每次上鱼都写盘）
    // id 可选：垂钓按「抛竿时装备的饵」扣费，避免抛竿后用秘制饵的加成、再切回蚯蚓只消耗 1 份便宜饵
    useBait(quiet, id) { const b = id ? find(Data.BAITS, id) : S.bait(); if (!b || (d.baits[b.id] || 0) <= 0) return null; d.baits[b.id]--; if (!quiet) { S.commit(); S.flushNow(); } return b; },
    // 换装备属于关键节点：立即落盘
    equip(kind, id) { if (kind === 'rod' && d.ownRods.includes(id) && !d.broken[id]) d.rod = id; else if (kind === 'hook' && d.ownHooks.includes(id)) d.hook = id; else if (kind === 'bait') d.bait = id; S.commit(); S.flushNow(); },
    unequipBait() { d.bait = ''; S.commit(); S.flushNow(); },
    buy(kind, item, qty = 1) {
      // 数量兜底：只接受 1~99 的整数；鱼竿/鱼钩和“补满体力”都只能买 1 份，
      // 避免按钮传入异常数量时出现“扣 5 份钱只加 1 个”的错账
      qty = Math.floor(Number(qty)); if (!isFinite(qty) || qty < 1) qty = 1; if (qty > 99) qty = 99;
      if (kind === 'rod' || kind === 'hook' || item.id === 'refill') qty = 1;
      // 体力已满时不再扣钻买“补满”
      if (item.id === 'refill' && d.energy >= Data.CFG.energyMax) return '体力已满';
      const gem = item.gem ? item.gem * qty : 0, coin = item.gem ? 0 : item.price * qty;
      if (!S.inf) { if (gem && d.gems < gem) return '钻石不足'; if (coin && d.coins < coin) return '金币不足'; d.gems -= gem; d.coins -= coin; }
      if (kind === 'rod') { d.ownRods.push(item.id); d.rod = item.id; } else if (kind === 'hook') { d.ownHooks.push(item.id); d.hook = item.id; }
      else if (kind === 'bait') {
        d.baits[item.id] = (d.baits[item.id] || 0) + qty;
        // 当前饵已用完时，买到的新饵自动装备，避免“买了却还在用空饵”
        if (!d.bait || (d.baits[d.bait] || 0) <= 0) d.bait = item.id;
      }
      else if (item.id === 'refill') { d.energy = Data.CFG.energyMax; d.energyAt = nowTs(); }
      else d.items[item.id] = (d.items[item.id] || 0) + qty;
      if (typeof Quests !== 'undefined') Quests.event('buy', { gold: coin }); else S.commit();
      S.flushNow();   // 扣款类操作：立即落盘，绝不能出现“已扣款但没落盘”
      return null;
    },
    // consume one single-use item (fishing gear); false when none left
    spendItem(id) { if ((d.items[id] || 0) <= 0) return false; d.items[id]--; S.commit(); S.flushNow(); return true; },
    useItem(id) { if ((d.items[id] || 0) <= 0) return false; if (id === 'energy') { if (d.energy >= Data.CFG.energyMax) return false; d.energy = Math.min(Data.CFG.energyMax, d.energy + 30); } else return false; d.items[id]--; S.commit(); S.flushNow(); return true; },
    // ---------- 水族箱 ----------
    // 每条鱼独立记录：kg 入箱体重、grow 增重比例（0~品种上限）、sat 剩余饱食秒数（饿过头 24 小时死亡）
    tankDead(f) { return f.sat <= -TANK_DEAD; },
    // 鱼粮按当前体重消耗：1.5kg 以下 1 份，1.5~6kg 2 份，6kg 以上 3 份
    tankNeed(f) { const kg = S.tankKg(f); return 1 + (kg >= 1.5 ? 1 : 0) + (kg >= 6 ? 1 : 0); },
    // 饱食上限随体重增加：12~24 小时，投喂一次补充半份上限
    tankFeedSecs(f) { return (12 + Math.min(12, S.tankKg(f))) * 3600; },
    tankMaxGrow(f) { return tankGrowCap(Data.byId[f.id], f.kg); },
    tankKg(f) { return f.kg * (1 + (f.grow || 0)); },
    // 离线结算：饱食度随时间消耗，吃饱的时间里鱼慢慢增重（越接近上限长得越慢）；
    // 活鱼按售价 1%/小时累计被动收益到 tank.inc 供领取
    tankTick(quiet) {
      const tk = d.tank, now = nowTs(), e = Math.max(0, (now - tk.at) / 1000);
      if (e < 1) return; tk.at = now;
      let val = 0;
      for (const f of tk.fish) {
        if (!S.tankDead(f) && f.sat > 0) {
          val += S.tankPrice(f);
          const mg = S.tankMaxGrow(f);
          // 增长速度随接近品种/增重上限线性递减，且最多只增重到上限，不会无限长大
          if (mg > 0 && f.grow < mg) f.grow = Math.min(mg, f.grow + (Math.min(e, f.sat) / 3600) * .015 * (1 - f.grow / mg));
        }
        f.sat = Math.max(f.sat - e, -TANK_DEAD - 1);
      }
      if (val > 0) tk.inc = Math.min(1e6, (tk.inc || 0) + val * .01 * (e / 3600));
      if (!quiet) S.commit();
    },
    // 领取水族箱被动收益
    tankClaimInc() {
      const g = Math.floor(d.tank.inc || 0); if (g <= 0) return 0;
      d.tank.inc -= g; if (!S.inf) d.coins += g;
      S.commit(); S.flushNow(); return g;
    },
    // 从仓库移一条鱼进水箱（结算页的「放入水箱」也走这里）：库存不足或水箱满都会失败
    // ql 为该条鱼的品质（0~3）：移出仓库时同步扣掉对应品质溢价额度，避免重复领取溢价
    tankStore(id, kg, ql) {
      if (!Data.byId[id] || (d.inv[id] || 0) <= 0 || d.tank.fish.length >= d.tank.cap) return false;
      d.inv[id]--;
      const r = d.rec && d.rec[id];
      if (r && Array.isArray(r.u)) {
        let idx = (ql >= 1 && ql <= 3) ? ql - 1 : -1;
        if (idx < 0 || !(r.u[idx] > 0)) { idx = -1; for (let i = 2; i >= 0; i--) if (r.u[i] > 0) { idx = i; break; } }
        if (idx >= 0) r.u[idx] = Math.max(0, r.u[idx] - 1);
      }
      const k = Math.max(.01, +kg || Data.byId[id].kg[0]);
      const f = { u: ++d.tank.n, id, kg: k, grow: 0, sat: 0 }; f.sat = S.tankFeedSecs(f);
      d.tank.fish.push(f);
      S.commit(); S.flushNow(); return true;
    },
    tankFeed(u) {
      const f = d.tank.fish.find(x => x.u === u); if (!f || S.tankDead(f)) return 0;
      const need = S.tankNeed(f); if ((d.items.feed || 0) < need) return 0;
      d.items.feed -= need;
      // 投喂改为累加饱食度（每次补半份上限），避免鱼还剩很多饱食时投喂被整份覆盖浪费
      const maxSat = S.tankFeedSecs(f);
      f.sat = Math.min(maxSat, Math.max(0, f.sat) + maxSat * .5);
      S.commit(); S.flushNow(); return need;
    },
    // 一键投喂：只喂饱食度低于 35% 的活鱼，返回消耗的鱼粮份数
    tankFeedAll() {
      let n = 0;
      for (const f of d.tank.fish) if (!S.tankDead(f) && f.sat < S.tankFeedSecs(f) * .35) { const k = S.tankFeed(f.u); n += k; }
      return n;
    },
    // 水族箱售价：基础价 ×（体型位置溢价 1~1.25 倍）×（1 + 增重比例）
    // 增重比例有品种上限，售价不会无限增长；入缸即卖也不会低于仓库基础价
    tankPrice(f) {
      const g = Data.byId[f.id]; if (!g) return 0;
      const ratio = Math.max(0, Math.min(1, f.kg / Math.max(.01, g.kg[1])));
      return Math.max(1, Math.round(g.price * (1 + .25 * ratio) * (1 + (f.grow || 0))));
    },
    tankSell(u) {
      const i = d.tank.fish.findIndex(x => x.u === u); if (i < 0) return 0;
      const f = d.tank.fish[i]; if (S.tankDead(f)) return 0;
      const g = S.tankPrice(f); d.tank.fish.splice(i, 1); if (!S.inf) d.coins += g;
      if (typeof Quests !== 'undefined') Quests.event('sell', { gold: g }); else S.commit();
      S.flushNow(); return g;
    },
    // 捞出死鱼：按臭鱼进仓库（30% 价），在水族箱里只能这样处理
    tankRot(u) {
      const i = d.tank.fish.findIndex(x => x.u === u); if (i < 0) return false;
      const f = d.tank.fish[i]; d.tank.fish.splice(i, 1); d.rot[f.id] = (d.rot[f.id] || 0) + 1;
      S.commit(); S.flushNow(); return true;
    },
    rotPrice(id) { const f = Data.byId[id]; return f ? Math.max(1, Math.round(f.price * .3)) : 1; },
    rotSell(id) {
      const n = d.rot[id] || 0; if (n <= 0) return 0;
      const g = n * S.rotPrice(id); d.rot[id] = 0; if (!S.inf) d.coins += g;
      S.commit(); S.flushNow(); return g;
    },
    tankExpand() {
      if (d.tank.cap >= Data.TANK.capMax) return 0;
      const c = Data.TANK.capCost(d.tank.cap); if (!S.inf && d.coins < c) return 0;
      if (!S.inf) d.coins -= c; d.tank.cap += Data.TANK.step;
      S.commit(); S.flushNow(); return d.tank.cap;
    },
  };
  // 退到后台/页面隐藏时立即落盘：进程随时可能被系统回收，不能只靠 400ms 定时器
  try {
    if (typeof wx !== 'undefined' && wx.onHide) wx.onHide(() => S.flushNow());
    else if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.hidden) S.flushNow(); });
  } catch (e) { }
  return S;
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Save = Save;
