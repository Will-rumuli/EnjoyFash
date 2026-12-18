'use strict';
// quests.js — catch quality tiers, per-species records, daily quests and achievements (data + logic only; UI lives in screens.js 'tasks').
// All state is additive under Save.d.q / Save.d.rec and created lazily, so old saves load unchanged.
// Event sink (called by fishing/mine/save): Quests.event(type, p)
//   'catch' {id, kg, q:'perfect'|'good'|'late', king, scene, wx, tod 0..1, diff, quality 0..3}   'run' {mode:'A'|'B', n, title, scene, mice, cleared}
//   'sell' {gold}  'gear' {id}  'cast' {}  'buy' {gold}      (Save.sell / Save.buy already emit 'sell' / 'buy' themselves)
// Time-of-day buckets for tod: dawn [.2,.35) · day [.35,.65) · dusk [.65,.8) · night otherwise.
// Quality → price: Quests.bonusFor(id, n, consume) returns the EXTRA gold for selling n fish of species id, assuming the best unsold
//   catches go first (pool Save.d.rec[id].u = unsold counts of quality 1..3, filled by Quests.bankQuality when Save.addFish really puts
//   the fish into the warehouse — never at catch time, so an abandoned run can't leave premium quota without matching stock).
//   Nothing calls it automatically; pass consume=true when the sale really happens so the pool shrinks. Extra gold = sum(price * (QMUL[q]-1)).
const Quests = (() => {
  const QNAMES = ['普通', '优品', '极品', '金鳞'], QCOL = ['#9db4c6', '#6cc7a2', '#a98fdc', '#e8b04c'], QMUL = [1, 1.25, 1.8, 3];
  const GEARS = ['sonar', 'g_fish', 'g_wine', 'g_sweet', 'baro', 'glasses', 'line', 'net', 'energy'];
  // 道具名直接取 Data 里的实物名（商城/仓库用的是同一份数据），避免任务奖励文案与实物名再次不一致
  const INAME = {}; for (const g of Data.GEAR) INAME[g.id] = g.name; for (const it of Data.ITEMS) INAME[it.id] = it.name;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DAILY_N = 5;   // 每日任务条数：genDaily 按它生成，Save.norm 用它校验坏档
  const pad2 = n => (n < 10 ? '0' + n : '' + n);
  const nowT = () => (typeof Cloud !== 'undefined' && Cloud.now) ? Cloud.now() : Date.now();   // 统一用服务器时间，防改手机时间刷每日/签到
  const dstr = ts => Save.dayStr(ts === undefined ? nowT() : ts);   // 自然日字符串（单一口径在 Save）
  // 兼容旧格式（2026-12-8）与坏值，统一成补零后的日期串，便于跨天比较
  const dayOf = s => { const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || '').trim()); return m ? m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]) : ''; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // 与文件头的时段定义保持一致：清晨 [.2,.35) / 白天 [.35,.65) / 傍晚 [.65,.8) / 夜晚其余
  const tb = tod => tod < .2 ? 3 : tod < .35 ? 0 : tod < .65 ? 1 : tod < .8 ? 2 : 3;
  const TBN = ['清晨', '白天', '傍晚', '夜晚'];

  function st() { const d = Save.d, q = d.q || (d.q = {}); if (!q.c) q.c = {}; if (!q.scn) q.scn = {}; if (!q.wxs) q.wxs = {}; if (!q.tods) q.tods = {}; if (!q.ach) q.ach = {}; if (!q.grow) q.grow = {}; if (!q.coll) q.coll = {}; if (!d.rec) d.rec = {}; return q; }
  const R = (coins, gems, item, n) => ({ coins: coins || 0, gems: gems || 0, item: item || '', n: n || 0 });

  // ---------- quality ----------
  function rollQuality(sp, kg, q, king) {
    const lo = sp && sp.kg ? sp.kg[0] : 0, hi = sp && sp.kg ? sp.kg[1] : 1, pos = hi > lo ? clamp((kg - lo) / (hi - lo), 0, 1) : .5;
    const b = pos * .1 + (q === 'perfect' ? .1 : q === 'good' ? .03 : 0) + Math.random() * .02, p3 = .02 + b * .05, p2 = .07 + b * .3, p1 = .22 + b * .3, r = Math.random();
    let k = r < p3 ? 3 : r < p3 + p2 ? 2 : r < p3 + p2 + p1 ? 1 : 0; if (king && k < 2) k = 2; return k;
  }
  function bonusFor(id, n, consume) {
    const rec = Save.d.rec && Save.d.rec[id], sp = Data.byId[id]; if (!rec || !rec.u || !sp) return 0; let left = n === undefined ? 1e9 : n, g = 0;
    for (let k = 3; k >= 1 && left > 0; k--) { const t = Math.min(left, rec.u[k - 1] || 0); if (t > 0) { g += Math.round(t * sp.price * (QMUL[k] - 1)); left -= t; if (consume) rec.u[k - 1] -= t; } }
    return g;
  }

  // 品质溢价额度入账：只由 Save.addFish 调用（鱼真正进仓库的那一刻），与库存严格绑定、不会重复入账
  function bankQuality(id, ql, n) {
    const d = Save.d, k = clamp(ql | 0, 0, 3), c = Math.max(1, Math.floor(Number(n)) || 1);
    if (!id || k < 1) return;
    const r = d.rec[id] || (d.rec[id] = { best: 0, n: [0, 0, 0, 0] });
    if (!r.u) r.u = [0, 0, 0];
    r.u[k - 1] += c;
  }

  // ---------- daily quests ----------
  const TPL = [
    { k: 'catch', w: 6, lv: 1, n: [4, 8], txt: q => `钓到 ${q.tgt} 条鱼`, on: (t) => t === 'catch' ? 1 : 0 },
    { k: 'fish', w: 5, lv: 2, n: [1, 3], txt: q => `钓到 ${q.tgt} 条${(Data.byId[q.fish] || { name: '指定鱼' }).name}`, on: (t, p, q) => t === 'catch' && p.id === q.fish ? 1 : 0 },
    { k: 'rain', w: 3, lv: 2, n: [2, 4], txt: q => `雨天钓到 ${q.tgt} 条鱼`, on: (t, p) => t === 'catch' && (p.wx === 'rain' || p.wx === 'storm') ? 1 : 0 },
    { k: 'fog', w: 3, lv: 2, n: [2, 3], txt: q => `雾天钓到 ${q.tgt} 条鱼`, on: (t, p) => t === 'catch' && p.wx === 'fog' ? 1 : 0 },
    { k: 'dawn', w: 3, lv: 2, n: [2, 4], txt: q => `清晨钓到 ${q.tgt} 条鱼`, on: (t, p) => t === 'catch' && tb(p.tod) === 0 ? 1 : 0 },
    { k: 'dusk', w: 3, lv: 2, n: [2, 4], txt: q => `傍晚钓到 ${q.tgt} 条鱼`, on: (t, p) => t === 'catch' && tb(p.tod) === 2 ? 1 : 0 },
    { k: 'gear', w: 4, lv: 1, n: [2, 4], txt: q => `使用 ${q.tgt} 次钓具`, on: (t) => t === 'gear' ? 1 : 0 },
    { k: 'perfect', w: 4, lv: 2, n: [2, 5], txt: q => `完美提竿 ${q.tgt} 次`, on: (t, p) => t === 'catch' && p.q === 'perfect' ? 1 : 0 },
    { k: 'sell', w: 4, lv: 1, n: [200, 600], step: 50, txt: q => `出售鱼获共得 ${q.tgt} 金币`, on: (t, p) => t === 'sell' ? (p.gold || 0) : 0 },
    { k: 'run', w: 3, lv: 1, n: [1, 1], txt: () => '完成一局摸鱼', on: (t, p) => t === 'run' && p.mode === 'A' ? 1 : 0 },
    { k: 'hq', w: 3, lv: 2, n: [1, 1], txt: () => '钓到一条优品及以上的鱼', on: (t, p) => t === 'catch' && (p.quality || 0) >= 1 ? 1 : 0 },
    { k: 'gq2', w: 3, lv: 2, n: [1, 2], txt: q => `钓到 ${q.tgt} 条极品及以上的鱼`, on: (t, p) => t === 'catch' && (p.quality || 0) >= 2 ? 1 : 0 },
    { k: 'heavy', w: 3, lv: 2, n: [1, 2], txt: q => `钓到 ${q.tgt} 条 1kg 以上的鱼`, on: (t, p) => t === 'catch' && (+p.kg || 0) >= 1 ? 1 : 0 },
    { k: 'runsB', w: 3, lv: 1, n: [1, 2], txt: q => `完成 ${q.tgt} 局深水垂钓`, on: (t, p) => t === 'run' && p.mode === 'B' ? 1 : 0 },
    { k: 'king', w: 1, lv: 3, n: [1, 1], txt: () => '钓到一条鱼王', on: (t, p) => t === 'catch' && p.king ? 1 : 0 }];
  const tplOf = k => { for (const t of TPL) if (t.k === k) return t; return TPL[0]; };
  function genDaily(day) {
    const r = rng(hash('mhye' + day)), pool = TPL.slice(), out = [], fishPool = Data.FISH.filter(f => f.rarity <= 1 && !f.excl);
    for (let i = 0; i < DAILY_N; i++) {
      let tot = 0; for (const t of pool) tot += t.w; let x = r() * tot, j = 0; for (; j < pool.length - 1; j++) { x -= pool[j].w; if (x < 0) break; } const t = pool.splice(j, 1)[0];
      let tgt = t.n[0] + Math.floor(r() * (t.n[1] - t.n[0] + 1)); if (t.step) tgt = Math.round((t.n[0] + r() * (t.n[1] - t.n[0])) / t.step) * t.step;
      const q = { k: t.k, tgt, prog: 0, claimed: false }; if (t.k === 'fish' && fishPool.length) q.fish = fishPool[Math.floor(r() * fishPool.length)].id;
      const base = [120, 260, 520][t.lv - 1], it = t.lv >= 2 && r() < .45 ? 'feed' : (t.lv >= 2 || r() < .5 ? GEARS[Math.floor(r() * GEARS.length)] : '');
      q.r = R(Math.round(base * (.85 + r() * .4) / 10) * 10, t.lv * 2 + (t.lv > 2 ? 2 : 0), it, it === 'feed' ? 2 + Math.floor(r() * 3) : 1); out.push(q);
    }
    return out;
  }
  // 换日重置：按本地自然日判断是否跨天；另加最小间隔保护（本机时间未回拨、且距上次重置 ≥ 4 小时），
  // 防止来回改系统日期或卡零点反复刷任务/宝箱。条数不对的坏档（如 daily: []）一律重生成。
  const MIN_GAP = 4 * 3600 * 1000;
  function ensure() {
    const q = st(), day = dstr(), now = nowT();
    if (q.dayTs === undefined) q.dayTs = 0;
    if (!Array.isArray(q.daily) || q.daily.length !== DAILY_N) { q.day = day; q.dayTs = now; q.daily = genDaily(day); q.chest = false; Save.commit(); return q; }
    // 老存档没有日期串（或旧格式 2026-12-8）：用 dayTs 推算/归一一次，避免当天进度被白白重置
    const cur = dayOf(q.day) || (q.dayTs ? dstr(q.dayTs) : day);
    if (cur !== day && now >= q.dayTs && now - q.dayTs >= MIN_GAP) {
      q.day = day; q.dayTs = now; q.daily = genDaily(day); q.chest = false; Save.commit();
    }
    return q;
  }
  const CHEST = R(600, 12, 'energy', 1);

  // ---------- 七日签到：7 天一轮循环领取（每天限领一次） ----------
  const SIGN = [R(120, 2), R(150, 2), R(200, 3), R(240, 3), R(300, 4), R(400, 5), R(600, 8, 'energy', 1)];
  function signState() { const d = Save.d; if (!d.sign || typeof d.sign.n !== 'number') d.sign = { n: 0, last: '', ts: 0 }; if (typeof d.sign.ts !== 'number') d.sign.ts = 0; return d.sign; }
  // 同一设备 20 小时内只能签到一次；时间回拨时直接视为已签，防止反复领取
  function signUsed() {
    const s = signState(), now = nowT();
    if (!s.ts) return dayOf(s.last) === dstr();
    return now < s.ts || now - s.ts < 20 * 3600 * 1000;
  }
  function signList() {
    const s = signState(), used = signUsed(), pos = s.n % SIGN.length;
    return SIGN.map((r, i) => ({ day: i + 1, rew: r, done: i < pos, can: i === pos && !used, wait: i === pos && used }));
  }
  function claimSign() { const s = signState(); if (signUsed()) return false; const r = SIGN[s.n % SIGN.length]; s.n++; s.last = dstr(); s.ts = nowT(); give(r); return true; }
  const SIGN_DAILY = R(50, 0);
  const signDone = () => false;   // 不再转为旧版每日小额签到，统一按 7 日循环展示
  const dailySignReady = () => false;
  function claimDailySign() { return false; }
  const signReady = () => signList().some(x => x.can);
  // 每日天气任务可完成保障：当天有未完成的雨天/雾天任务时，垂钓开局优先安排对应天气
  function wantWeather() {
    const q = ensure();
    for (const w of ['rain', 'fog']) { const t = q.daily.find(x => x.k === w && !x.claimed && x.prog < x.tgt); if (t) return w; }
    return '';
  }

  // ---------- achievements ----------
  const cnt = k => st().c[k] || 0, nkeys = o => { let n = 0; for (const k in o) if (o[k]) n++; return n; };
  const recSum = (a, b) => { let n = 0; const rc = Save.d.rec; for (const id in rc) for (let i = a; i <= b; i++) n += (rc[id].n && rc[id].n[i]) || 0; return n; };
  const ACH = [
    { id: 'catch', name: '渔获新手', tiers: [10, 100, 500], desc: n => `累计钓到 ${n} 条鱼`, val: () => cnt('catch'), rew: [R(200, 3), R(800, 8, 'sonar', 1), R(3000, 20, 'energy', 2)] },
    { id: 'codex', name: '图鉴收藏家', tiers: [5, 10, Data.FISH.length], desc: n => `图鉴收集 ${n} 种鱼`, val: () => Data.FISH.filter(f => Save.d.seen[f.id]).length, rew: [R(200, 3), R(800, 8, 'baro', 1), R(3000, 25, 'glasses', 2)] },
    { id: 'king', name: '王者初现', tiers: [1, 5], desc: n => `钓到 ${n} 条鱼王`, val: () => cnt('kings'), rew: [R(500, 5, 'net', 1), R(2500, 20, 'line', 2)] },
    { id: 'perfect', name: '妙手提竿', tiers: [50, 200], desc: n => `完美提竿 ${n} 次`, val: () => cnt('perfect'), rew: [R(600, 6, 'glasses', 1), R(2500, 18, 'glasses', 2)] },
    { id: 'epic', name: '紫气东来', tiers: [1, 10], desc: n => `钓到 ${n} 条极品及以上`, val: () => cnt('hq2'), rew: [R(400, 5, 'g_wine', 1), R(2000, 18, 'sonar', 2)] },
    { id: 'gold', name: '金鳞耀世', tiers: [1, 5], desc: n => `钓到 ${n} 条金鳞`, val: () => cnt('hq3'), rew: [R(800, 10, 'baro', 1), R(4000, 30, 'energy', 3)] },
    { id: 'scenes', name: '踏遍山水', tiers: [4], desc: n => `在 ${n} 个不同的钓场钓过鱼`, val: () => nkeys(st().scn), rew: [R(1000, 12, 'sonar', 2)] },
    { id: 'baohu', name: '爆护', tiers: [1, 10], desc: n => `单局获得「爆护」称号 ${n} 次`, val: () => cnt('baohu'), rew: [R(500, 5, 'g_fish', 2), R(3000, 20, 'g_sweet', 3)] },
    { id: 'dragon', name: '屠龙勇士', tiers: [1, 5], desc: n => `单局获得「屠龙勇士」称号 ${n} 次`, val: () => cnt('dragon'), rew: [R(800, 8, 'line', 1), R(3500, 25, 'net', 3)] },
    { id: 'weather', name: '风雨无阻', tiers: [5], desc: n => `在 ${n} 种不同天气下钓到鱼`, val: () => nkeys(st().wxs), rew: [R(800, 8, 'baro', 2)] },
    { id: 'tod', name: '昼夜不息', tiers: [4], desc: n => `在清晨、白天、傍晚、夜晚都钓到过鱼`, val: () => nkeys(st().tods), rew: [R(800, 8, 'glasses', 2)] },
    { id: 'sold', name: '小有积蓄', tiers: [1000, 10000, 100000], desc: n => `累计出售获得 ${n} 金币`, val: () => cnt('sold'), rew: [R(200, 3), R(1000, 8, 'energy', 1), R(5000, 30, 'sonar', 3)] },
    { id: 'gear', name: '装备达人', tiers: [20, 100], desc: n => `使用钓具 ${n} 次`, val: () => cnt('gear'), rew: [R(300, 4, 'g_wine', 2), R(1500, 15, 'baro', 2)] },
    { id: 'runs', name: '常驻河边', tiers: [5, 30], desc: n => `完成 ${n} 局垂钓`, val: () => cnt('runsB'), rew: [R(300, 4, 'energy', 1), R(2000, 18, 'energy', 3)] },
    { id: 'mine', name: '摸鱼达人', tiers: [5, 30], desc: n => `完成 ${n} 局摸鱼`, val: () => cnt('runsA'), rew: [R(300, 4, 'energy', 1), R(2000, 18, 'energy', 3)] },
    { id: 'endless', name: '暗河闯关', tiers: [3, 10, 25], desc: n => `无尽摸鱼闯到第 ${n} 关`, val: () => Save.d.bestLv || 0, rew: [R(400, 4, 'energy', 1), R(1500, 12, 'sonar', 1), R(4000, 30, 'net', 2)] },
    { id: 'big', name: '大家伙', tiers: [10, 20], desc: n => `钓到单条重达 ${n} kg 的鱼`, val: () => Math.floor(cnt('maxkg')), rew: [R(600, 6, 'net', 1), R(2500, 20, 'line', 2)] }];

  function achList() {
    const q = st(); return ACH.map(a => { const done = q.ach[a.id] || 0, all = done >= a.tiers.length, ti = Math.min(done, a.tiers.length - 1), tgt = a.tiers[ti], v = a.val();
      return { id: a.id, name: a.name + (a.tiers.length > 1 ? ' ' + ['Ⅰ', 'Ⅱ', 'Ⅲ'][ti] : ''), desc: a.desc(tgt), tier: ti, tiers: a.tiers.length, tgt, v: Math.min(v, tgt), done: all, can: !all && v >= tgt, rew: a.rew[ti] }; });
  }
  let pendT = 0, pendN = 0;
  // 领奖属于关键节点：奖励入账后立即落盘，不能只等节流定时器
  function give(r) { const d = Save.d; if (r.coins) d.coins += r.coins; if (r.gems) d.gems += r.gems; if (r.item && r.n) d.items[r.item] = (d.items[r.item] || 0) + r.n; pendT = 0; Save.commit(); Save.flushNow(); }
  const rewText = r => [r.coins ? r.coins + '金币' : '', r.gems ? r.gems + '钻石' : '', r.item ? (INAME[r.item] || r.item) + '×' + r.n : ''].filter(x => x).join(' ');
  function claimAch(id) { const a = achList().find(x => x.id === id); if (!a || !a.can) return false; st().ach[id] = a.tier + 1; give(a.rew); return true; }
  function claimDaily(i) { const q = ensure(), t = q.daily[i]; if (!t || t.claimed || t.prog < t.tgt) return false; t.claimed = true; give(t.r); return true; }
  // 空数组的 every() 恒为 true，坏档会被直接领走全勤宝箱：非数组/空数组一律视为未达成
  const chestReady = () => { const q = ensure(); if (q.chest || !Array.isArray(q.daily) || !q.daily.length) return false; return q.daily.every(t => !!t && !!t.claimed); };
  function claimChest() { if (!chestReady()) return false; st().chest = true; give(CHEST); return true; }
  // ---------- growth tasks: long-term level / catch milestones ----------
  const GROW = [
    { id: 'g_lv5', name: '初露锋芒', tgt: 5, val: () => Save.d.lv, desc: t => `等级达到 ${t} 级`, rew: R(300, 3) },
    { id: 'g_lv10', name: '渐入佳境', tgt: 10, val: () => Save.d.lv, desc: t => `等级达到 ${t} 级`, rew: R(700, 6, 'g_fish', 2) },
    { id: 'g_lv20', name: '一方好手', tgt: 20, val: () => Save.d.lv, desc: t => `等级达到 ${t} 级`, rew: R(1800, 12, 'sonar', 1) },
    { id: 'g_lv30', name: '钓场熟客', tgt: 30, val: () => Save.d.lv, desc: t => `等级达到 ${t} 级`, rew: R(3600, 20, 'line', 2) },
    { id: 'g_catch100', name: '百鱼斩', tgt: 100, val: () => cnt('catch'), desc: t => `累计钓到 ${t} 条鱼`, rew: R(900, 6, 'g_wine', 2) },
    { id: 'g_run20', name: '河畔常客', tgt: 20, val: () => cnt('runsB'), desc: t => `完成 ${t} 局垂钓`, rew: R(1200, 8, 'energy', 1) },
    { id: 'g_lv40', name: '钓界名宿', tgt: 40, val: () => Save.d.lv, desc: t => `等级达到 ${t} 级`, rew: R(5000, 26, 'line', 2) },
    { id: 'g_catch300', name: '三百斩', tgt: 300, val: () => cnt('catch'), desc: t => `累计钓到 ${t} 条鱼`, rew: R(2000, 12, 'g_wine', 3) },
    { id: 'g_perfect100', name: '提竿大师', tgt: 100, val: () => cnt('perfect'), desc: t => `累计完美提竿 ${t} 次`, rew: R(1600, 10, 'line', 2) },
    { id: 'g_king5', name: '鱼王猎手', tgt: 5, val: () => cnt('kings'), desc: t => `累计钓到 ${t} 条鱼王`, rew: R(2400, 15, 'sonar', 1) },
    { id: 'g_seen20', name: '见多识广', tgt: 20, val: () => nkeys(Save.d.seen || {}), desc: t => `图鉴累计收集 ${t} 种鱼`, rew: R(1400, 8, 'g_sweet', 2) },
    { id: 'g_run50', name: '风雨无阻', tgt: 50, val: () => cnt('runsB'), desc: t => `完成 ${t} 局垂钓`, rew: R(2600, 14, 'energy', 2) },
    { id: 'g_endless8', name: '渐入深水', tgt: 8, val: () => Save.d.bestLv || 0, desc: t => `无尽摸鱼闯到第 ${t} 关`, rew: R(1200, 8, 'g_fish', 2) },
    { id: 'g_endless20', name: '暗河之主', tgt: 20, val: () => Save.d.bestLv || 0, desc: t => `无尽摸鱼闯到第 ${t} 关`, rew: R(3000, 18, 'line', 2) }];
  const C_REW = { lake: R(500, 4, 'g_fish', 2), stream: R(900, 6, 'g_wine', 2), marsh: R(1400, 9, 'g_sweet', 2), reservoir: R(2200, 14, 'sonar', 1) };
  const scSeen = sid => { const sc = Data.byScene[sid]; let n = 0; for (const id in sc.fish) if (Save.d.seen[id]) n++; return n; };
  // ---------- collection tasks: per fishing ground species ----------
  // 允许跳过 1 种极稀有鱼（如静水湖 1/85 的锦鲤），避免收藏任务变成纯运气长跑
  const COLL = Data.SCENES.map(s => { const tgt = Math.max(1, Object.keys(s.fish).length - 1); return { id: 'c_' + s.id, name: s.name, tgt, val: () => scSeen(s.id), desc: t => `在${s.name}收集 ${t} 种鱼`, rew: C_REW[s.id] || R(500, 4) }; });
  const taskList = (arr, claimed) => arr.map(g => { const done = !!claimed[g.id], v = g.val(); return { id: g.id, name: g.name, desc: g.desc(g.tgt), v: Math.min(v, g.tgt), tgt: g.tgt, can: !done && v >= g.tgt, done, rew: g.rew }; });
  const growList = () => taskList(GROW, st().grow), collList = () => taskList(COLL, st().coll);
  function claimGrow(id) { const a = growList().find(x => x.id === id); if (!a || !a.can) return false; st().grow[id] = 1; give(a.rew); return true; }
  function claimColl(id) { const a = collList().find(x => x.id === id); if (!a || !a.can) return false; st().coll[id] = 1; give(a.rew); return true; }
  // 菜单每帧都会问一次红点数量，做 400ms 缓存，避免每帧重建全部任务列表
  function pending() {
    const now = nowT(); if (pendT && now - pendT < 400) return pendN;
    const q = ensure(); let n = 0; for (const t of q.daily) if (!t.claimed && t.prog >= t.tgt) n++; if (chestReady()) n++; for (const a of achList()) if (a.can) n++; for (const a of growList()) if (a.can) n++; for (const a of collList()) if (a.can) n++; if (signReady()) n++;
    pendT = now; pendN = n; return n;
  }
  const dailyText = t => tplOf(t.k).txt(t);

  // ---------- event sink ----------
  function event(type, p) {
    p = p || {}; const q = ensure(), c = q.c, d = Save.d;
    if (type === 'catch') {
      c.catch = (c.catch || 0) + 1; const ql = clamp(p.quality | 0, 0, 3), kg = +p.kg || 0;
      if (p.q === 'perfect') c.perfect = (c.perfect || 0) + 1; if (p.king) c.kings = (c.kings || 0) + 1; if (ql >= 2) c.hq2 = (c.hq2 || 0) + 1; if (ql >= 3) c.hq3 = (c.hq3 || 0) + 1; if (kg > (c.maxkg || 0)) c.maxkg = kg;
      if (p.scene) q.scn[p.scene] = 1; if (p.wx) q.wxs[p.wx] = 1; if (p.tod !== undefined) q.tods[tb(p.tod)] = 1;
      // 总渔获口径统一为“捕获时累加”：d.caught（排行榜按鱼种汇总）与 c.catch（成就）在这里同步 +1，
      // 品质溢价额度 rec.u 不在这里入账（见 bankQuality：只有鱼真正入库才记）
      if (p.id) { const r = d.rec[p.id] || (d.rec[p.id] = { best: 0, n: [0, 0, 0, 0] }); if (!r.n) r.n = [0, 0, 0, 0]; if (!r.u) r.u = [0, 0, 0]; if (kg > r.best) r.best = +kg.toFixed(2); r.n[ql]++; d.caught[p.id] = (d.caught[p.id] || 0) + 1; }
    } else if (type === 'run') {
      c.runs = (c.runs || 0) + 1; const m = p.mode === 'A' ? 'runsA' : 'runsB'; c[m] = (c[m] || 0) + 1; if (p.scene) q.scn[p.scene] = 1; if (p.title === '爆护') c.baohu = (c.baohu || 0) + 1; if (p.title === '屠龙勇士') c.dragon = (c.dragon || 0) + 1;
    } else if (type === 'sell') c.sold = (c.sold || 0) + (+p.gold || 0);
    else if (type === 'gear') c.gear = (c.gear || 0) + 1; else if (type === 'cast') c.cast = (c.cast || 0) + 1; else if (type === 'buy') c.buy = (c.buy || 0) + (+p.gold || 0);
    for (const t of q.daily) if (!t.claimed && t.prog < t.tgt) { const a = tplOf(t.k).on(type, p, t); if (a) t.prog = Math.min(t.tgt, t.prog + a); }
    pendT = 0; Save.commit();
    if (type === 'run') Save.flushNow();   // 结算属于关键节点：立即落盘，不等节流定时器
  }
  return { QNAMES, QCOL, QMUL, GEARS, INAME, CHEST, DAILY_N, event, rollQuality, bonusFor, bankQuality, daily: () => ensure().daily, dailyText, claimDaily, chestReady, claimChest, chestClaimed: () => ensure().chest, achList, claimAch, growList, collList, claimGrow, claimColl, signList, claimSign, signDone, signReady, SIGN_DAILY, dailySignReady, claimDailySign, wantWeather, pending, rewText, give, TBN };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Quests = Quests;
