'use strict';
// 开放数据域：读取好友托管数据并绘制到 sharedCanvas，主域只负责转发触摸与展示。
const sharedCanvas = wx.getSharedCanvas();
const ctx = sharedCanvas.getContext('2d');
const RANKS = [[1, '空军'], [5, '钓鱼学徒'], [10, '河边钓手'], [18, '钓鱼佬'], [26, '老钓骨'], [34, '爆护达人'], [44, '巨物猎手'], [55, '江湖钓王'], [70, '钓神']];
const KEYS = ['lv', 'exp', 'catch', 'seen', 'best', 'endless'];
let FISH_TOTAL = 22;   // 图鉴总数由主域下发（data.js 的鱼种数），消息未到达时用兜底值
const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",Arial,sans-serif';
let VW = 1000, VH = 384, DPR = 2, SX = 1, CW = 2, CH = 2, OY = 0, K = 1;
let ROW = 68, GAP = 10, TOP = 4;
let metric = 0, scroll = 0, maxScroll = 0, loading = false, loaded = false, errText = '';
let entries = [], sorted = [], selfInfo = null, selfEntry = null, selfRank = 0, touch = null;
let selfSig = '';
const avatars = {};

const clamp = (v, a, b) => { v = Number(v); if (!isFinite(v)) return a; return Math.max(a, Math.min(b, v)); };
const fs = n => Math.max(16, Math.round(n * K));   // 字号/尺寸跟着 VH 自适应；下限 16 保证真机清晰
const METRICS = [
  { key: 'lv', val: e => 'Lv.' + e.lv },
  { key: 'catch', val: e => e.catch + ' 条' },
  { key: 'seen', val: e => e.seen + '/' + FISH_TOTAL },
  { key: 'best', val: e => e.best > 0 ? e.best.toFixed(1) + ' kg' : '—' },
  { key: 'endless', val: e => e.endless > 0 ? '第 ' + e.endless + ' 关' : '—' }
];

function titleOf(lv) { let r = RANKS[0][1]; for (let i = 0; i < RANKS.length; i++) if (lv >= RANKS[i][0]) r = RANKS[i][1]; return r; }
// 图鉴总数由主域下发（data.js 的鱼种数），不写死
function setFishTotal(n) {
  const v = Math.round(Number(n));
  if (!isFinite(v) || v < 1) return;
  const c = Math.min(9999, v);
  if (c === FISH_TOTAL) return;
  FISH_TOTAL = c; draw();
}
// 行高 / 间距 / 字号 / 头像尺寸都跟着 VH 自适应（以 384 为基准，夹在 0.72~1.2），
// 保证 VH 在 240~560 全范围内列表既不被裁切也不会错位。
function layout() {
  K = clamp(VH / 384, 0.72, 1.2);
  ROW = Math.round(68 * K); GAP = Math.round(10 * K); TOP = Math.round(4 * K);
}
function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(s, x, y, size, color, weight, align) {
  ctx.font = (weight || '600') + ' ' + size + 'px ' + FONT;
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#10324a';
  ctx.fillText(String(s), x, y);
}
function measure(s, size, weight) { ctx.font = (weight || '600') + ' ' + size + 'px ' + FONT; return ctx.measureText(String(s)).width; }
function cut(s, size, weight, maxW) {
  s = String(s || '');
  if (measure(s, size, weight) <= maxW) return s;
  while (s.length > 1 && measure(s + '…', size, weight) > maxW) s = s.slice(0, -1);
  return s + '…';
}

function kvMap(list) { const o = {}; if (list) for (let i = 0; i < list.length; i++) { const it = list[i]; if (it && it.key !== undefined) o[it.key] = it.value; } return o; }
function entryOf(raw) {
  if (!raw) return null;
  const m = kvMap(raw.KVDataList);
  let has = false; for (let i = 0; i < KEYS.length; i++) if (m[KEYS[i]] !== undefined) { has = true; break; }
  if (!has) return null;
  return {
    openid: raw.openid || '', nickname: (raw.nickname || '钓友').slice(0, 12), avatarUrl: raw.avatarUrl || '',
    lv: Math.round(clamp(m.lv, 1, 300)), exp: Math.round(clamp(m.exp, 0, 200000000)),
    catch: Math.round(clamp(m.catch, 0, 9999999)), seen: Math.round(clamp(m.seen, 0, 9999)),
    best: Math.round(clamp(m.best, 0, 999) * 10) / 10, endless: Math.round(clamp(m.endless, 0, 9999)), self: false
  };
}

function imgOf(url) {
  if (!url) return null;
  const v = avatars[url];
  if (v && v !== 'loading') return v;
  if (v === 'loading' || v === 0) return null;
  avatars[url] = 'loading';
  try {
    const im = wx.createImage();
    im.onload = () => { avatars[url] = im; draw(); };
    im.onerror = () => { avatars[url] = 0; };
    im.src = url;
  } catch (e) { avatars[url] = 0; }
  return null;
}
function avatar(url, cx, cy, r, ring) {
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.3); ctx.closePath();
  ctx.fillStyle = 'rgba(16,50,74,.08)'; ctx.fill();
  const im = imgOf(url);
  ctx.save(); ctx.clip();
  if (im) ctx.drawImage(im, cx - r, cy - r, r * 2, r * 2);
  else {
    const gr = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    gr.addColorStop(0, '#9fd4ea'); gr.addColorStop(1, '#2f7fa8');
    ctx.fillStyle = gr; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = '#fff1d8'; ctx.beginPath(); ctx.arc(cx, cy + r * .22, r * .34, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#10324a'; ctx.beginPath(); ctx.arc(cx, cy - r * .16, r * .36, Math.PI, 0); ctx.fill();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.3);
  ctx.strokeStyle = ring || 'rgba(16,50,74,.35)'; ctx.lineWidth = ring ? 2.6 : 1.5; ctx.stroke();
  ctx.restore();
}

function sortAll() {
  const key = METRICS[metric].key;
  sorted = entries.slice().sort((a, b) => (b[key] - a[key]) || (b.lv - a.lv) || (b.exp - a.exp) || (a.nickname < b.nickname ? -1 : 1));
  sorted.forEach((e, i) => { e.rank = i + 1; });
  selfRank = 0;
  for (let i = 0; i < sorted.length; i++) if (sorted[i].self) { selfRank = sorted[i].rank; break; }
  const viewH = VH - TOP;
  const rows = sorted.length;
  const totalH = rows > 0 ? rows * (ROW + GAP) - GAP : 0;
  maxScroll = Math.max(0, totalH - viewH);
  scroll = Math.max(0, Math.min(maxScroll, scroll));
}

function applySelf() {
  if (!selfInfo) return;
  const sid = selfInfo.openid || '';
  let ent = selfEntry && entries.indexOf(selfEntry) >= 0 ? selfEntry : null;
  if (!ent && sid) for (let i = 0; i < entries.length; i++) if (entries[i].openid === sid) { ent = entries[i]; break; }
  if (!ent && !sid && selfInfo.nick) for (let i = 0; i < entries.length; i++) if (entries[i].nickname === selfInfo.nick) { ent = entries[i]; break; }
  if (!ent) { ent = { openid: sid || '__self__', nickname: '我', avatarUrl: '', self: true }; entries.push(ent); }
  selfEntry = ent; ent.self = true;
  if (selfInfo.nick) ent.nickname = selfInfo.nick;
  // 主域下发的头像（微信授权头像是 https 链接；自选头像已由主域换成 https 临时链接）
  const av = selfInfo.avatar || selfInfo.avatarUrl || '';
  if (av) ent.avatarUrl = av;
  if (selfInfo.lv !== undefined) ent.lv = Math.round(clamp(selfInfo.lv, 1, 300));
  if (selfInfo.exp !== undefined) ent.exp = Math.round(clamp(selfInfo.exp, 0, 200000000));
  if (selfInfo.catch !== undefined) ent.catch = Math.round(clamp(selfInfo.catch, 0, 9999999));
  if (selfInfo.seen !== undefined) ent.seen = Math.round(clamp(selfInfo.seen, 0, 9999));
  if (selfInfo.best !== undefined) ent.best = Math.round(clamp(selfInfo.best, 0, 999) * 10) / 10;
  if (selfInfo.endless !== undefined) ent.endless = Math.round(clamp(selfInfo.endless, 0, 9999));
}

function drawRow(e, y, i) {
  const x = 6, w = VW - 12, h = ROW, rad = fs(16);
  rr(x, y, w, h, rad);
  ctx.fillStyle = e.self ? 'rgba(232,135,28,.12)' : (i % 2 ? 'rgba(16,50,74,.05)' : 'rgba(16,50,74,.025)'); ctx.fill();
  if (e.self) { ctx.strokeStyle = 'rgba(232,135,28,.55)'; ctx.lineWidth = 1.4; rr(x, y, w, h, rad); ctx.stroke(); }
  // 名次：前三名用暖橙色强调
  text(e.rank, 34, y + h / 2, fs(24), e.rank <= 3 ? '#c9761a' : 'rgba(16,50,74,.62)', e.rank <= 3 ? '800' : '700', 'center');
  avatar(e.avatarUrl, 76, y + h / 2, fs(22), e.self ? '#c9761a' : 'rgba(16,50,74,.3)');
  const name = cut(e.nickname || (e.self ? '我' : '微信好友'), fs(23), '700', 200), ny = y + h * 0.35, sy = y + h * 0.72;
  text(name, 110, ny, fs(23), '#10324a', '700');
  text('Lv.' + e.lv + ' · ' + titleOf(e.lv), 110, sy, fs(17), 'rgba(16,50,74,.6)', '500');
  text(METRICS[metric].val(e), VW - 20, y + h / 2, fs(25), e.self ? '#c9761a' : '#a86512', '800', 'right');
  if (e.self) {
    const nw = measure(name, fs(21), '700'), bw = fs(34), bh = fs(20), bx = Math.min(VW - 200, 110 + nw + 10);
    rr(bx, ny - bh / 2, bw, bh, bh / 2); ctx.fillStyle = 'rgba(232,135,28,.9)'; ctx.fill();
    text('我', bx + bw / 2, ny, fs(15), '#fff', '800', 'center');
  }
}

function drawList() {
  const viewH = VH - TOP;
  const rows = sorted.length;
  ctx.save(); ctx.beginPath(); ctx.rect(0, TOP, VW, viewH); ctx.clip();
  for (let i = 0; i < rows; i++) {
    const y = TOP + i * (ROW + GAP) - scroll;
    if (y + ROW < TOP - 2 || y > VH + 2) continue;
    drawRow(sorted[i], y, i);
  }
  // 只有自己一个人上榜（一个好友都没有）时，下面一大片空白会让人以为界面坏了：补一句引导。
  // 判断必须按「好友数」而不是「行数」：自己和一两个好友都在榜上时再提示「还没有好友上榜」是错的。
  let friends = 0; for (let i = 0; i < rows; i++) if (!sorted[i].self) friends++;
  if (friends === 0 && maxScroll <= 0) {
    const hy = TOP + rows * (ROW + GAP) + Math.max(24, (viewH - rows * (ROW + GAP)) * 0.32);
    text('还没有好友上榜', VW / 2, hy, fs(20), 'rgba(16,50,74,.78)', '700', 'center');
    text('邀请好友一起钓鱼，就能在这里比一比', VW / 2, hy + fs(28), fs(17), 'rgba(16,50,74,.5)', '500', 'center');
  }
  ctx.restore();
  if (maxScroll > 0) {
    const trackH = viewH - 10, th = Math.max(28, trackH * viewH / (viewH + maxScroll));
    const ty = TOP + 5 + (trackH - th) * (scroll / maxScroll);
    rr(VW - 7, TOP + 5, 3, trackH, 1.5); ctx.fillStyle = 'rgba(16,50,74,.14)'; ctx.fill();
    rr(VW - 7, ty, 3, th, 1.5); ctx.fillStyle = 'rgba(232,135,28,.7)'; ctx.fill();
  }
}

function draw() {
  if (!ctx) return;
  // 真机上 sharedCanvas 的像素尺寸由平台固定（写 width/height 无效），所以只在画布中间按面板宽高比取一条内容带
  // （SX 等比缩放 + OY 垂直居中，上下留空）：主域只显示这条带，文字不会被拉伸，列表上下也不会被裁掉半行。
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, CW, CH);
  ctx.setTransform(SX, 0, 0, SX, 0, OY);
  if (loading) { text('正在读取好友数据…', VW / 2, VH / 2 - 6, fs(19), 'rgba(16,50,74,.7)', '600', 'center'); return; }
  // 好友接口失败时仍然要显示自己：本地数据不依赖好友授权
  if (errText && !sorted.length) {
    text(errText, VW / 2, VH / 2 - 20, fs(21), '#10324a', '700', 'center');
    text('请确认已在微信中允许「朋友关系」后点击刷新', VW / 2, VH / 2 + 18, fs(16), 'rgba(16,50,74,.55)', '500', 'center');
    return;
  }
  if (!sorted.length) {
    if (!loaded) { text('正在读取好友数据…', VW / 2, VH / 2 - 6, fs(19), 'rgba(16,50,74,.7)', '600', 'center'); return; }
    text('还没有好友上榜', VW / 2, VH / 2 - 16, fs(22), 'rgba(16,50,74,.8)', '700', 'center');
    text('邀请好友一起钓鱼，就能看到排名', VW / 2, VH / 2 + 18, fs(16), 'rgba(16,50,74,.5)', '500', 'center');
    return;
  }
  drawList();
  if (errText) text('好友数据读取失败，仅显示自己', VW / 2, VH - 8, fs(15), 'rgba(200,60,45,.8)', '600', 'center');
}

function failText(e) {
  const code = e && (e.errno || e.errCode);
  if (code === 104 || code === 112 || code === 1026) return '尚未授权微信朋友关系';
  return '好友数据读取失败';
}
let lastLoad = 0;
const LOAD_GAP = 2000;
function load(force) {
  if (loading) return false;
  const now = Date.now();
  if (loaded && !force) return false;
  // 平台对 getFriendCloudStorage 有频率限制（真机频繁刷新会返回 -13000），强制刷新至少间隔 2 秒
  if (force && now - lastLoad < LOAD_GAP) return false;
  lastLoad = now;
  // 失败/加载中不要清空已有名单，否则之前拉到的好友会被“只剩自己”覆盖
  loading = true; errText = ''; scroll = 0; draw();
  if (!wx.getFriendCloudStorage) { loading = false; loaded = true; errText = '当前微信版本不支持好友排行'; draw(); return true; }
  wx.getFriendCloudStorage({
    keyList: KEYS,
    success: res => {
      const arr = (res && res.data) || [];
      const list = [];
      for (let i = 0; i < arr.length; i++) { const e = entryOf(arr[i]); if (e) list.push(e); }
      entries = list;
      selfEntry = null;
      applySelf();
      loading = false; loaded = true; scroll = 0; sortAll(); draw();
    },
    fail: e => { loading = false; loaded = true; errText = failText(e); applySelf(); sortAll(); console.warn('[rank] getFriendCloudStorage', e); draw(); }
  });
  return true;
}
// 返回 true = 真的发起了加载；false = 被限流（或正在加载）跳过。
// 开放数据域不能向主域发消息（平台限制），所以「这次刷新是否真的发起」由主域按同一个 2 秒窗口自行判定
// （见 src/rank.js 的 refresh()），这里只需要把是否发起如实返回，不再静默吞掉。
function refresh() { return load(true); }

// 主域下发的是「quad 内的归一化坐标」(0~1)：本域按自己的 CW/CH/SX/OY 换算回逻辑坐标，
// 这样无论主域把 quad 缩放/居中到哪里，滚动手势都跟手（主域不知道本域的 OY 居中偏移）
function handleTouch(m) {
  const ly = ((Number(m.y) * CH) - OY) / (SX || 1);
  if (m.type === 'down') { touch = ly >= TOP ? { y: ly, s: scroll } : null; }
  else if (m.type === 'move' && touch) { scroll = Math.max(0, Math.min(maxScroll, touch.s - (ly - touch.y))); draw(); }
  else if (m.type === 'up') touch = null;
}

function resize(w, h, dpr, cw, ch) {
  VW = Math.max(320, Math.round(w || 1000));
  VH = Math.max(160, Math.round(h || 384));
  DPR = Math.max(1, Math.min(2, dpr || 2));
  // 先尝试把画布设成「面板宽高比」的尺寸（部分环境允许）；
  // 真机上平台会把 sharedCanvas 固定成屏幕 CSS 尺寸、忽略这里的赋值，所以下面一律以画布真实像素为准。
  try {
    const dw = Math.round(VW * DPR), dh = Math.round(VH * DPR);
    if (sharedCanvas.width !== dw || sharedCanvas.height !== dh) { sharedCanvas.width = dw; sharedCanvas.height = dh; }
  } catch (e) { }
  CW = Math.max(2, sharedCanvas.width || cw || 2); CH = Math.max(2, sharedCanvas.height || ch || 2);
  // 画布宽高比和面板不一致时不能硬拉伸（文字会变形），也不能整块铺满（主域只能显示面板那一块，上下会被裁掉半行）。
  // 做法：只在画布中间按面板宽高比取一条「内容带」，上下留空；主域用同一个公式只显示这条带。
  SX = CW / VW;
  const bandH = Math.min(CH, Math.round(CW * VH / VW));   // 内容带的像素高度
  OY = Math.max(0, Math.round((CH - bandH) / 2));
  VH = Math.round(bandH / SX);                            // 逻辑高度跟着内容带走（画布太扁时会小于面板高度）
  layout(); sortAll(); draw();
}

wx.onMessage(m => {
  if (!m || !m.cmd) return;
  if (m.cmd === 'init') { setFishTotal(m.fishTotal); resize(m.w, m.h, m.dpr, m.cw, m.ch); }
  else if (m.cmd === 'self') {
    selfInfo = m.data || null;
    const d = selfInfo;
    if (d) setFishTotal(d.fishTotal);
    const s = d ? [d.openid, d.nick, d.avatar, d.lv, d.exp, d.catch, d.seen, d.best, d.endless].join('|') : '';
    // 主域会周期性补发 self：数据没变就不重排、不重绘，避免真机上每隔几百毫秒白跑一次列表渲染
    if (s === selfSig) return;
    selfSig = s;
    if (loaded) { applySelf(); sortAll(); draw(); }
  } else if (m.cmd === 'metric') {
    metric = Math.max(0, Math.min(4, m.index | 0));
    if (loaded) { scroll = 0; sortAll(); draw(); }
  } else if (m.cmd === 'show') {
    if (!loaded && !loading) load(false); else draw();
  } else if (m.cmd === 'refresh') {
    refresh();
  } else if (m.cmd === 'touch') {
    handleTouch(m);
  }
});

// 开放数据域启动即自绘并主动拉取数据：主域的第一条 init 经常早于本域的 onMessage 注册而被丢弃，
// 若只等 init，面板就会一直空白（既没有“正在读取”也没有列表）。先按默认尺寸画一帧兜底，
// 真正的 init 到达后会再按面板尺寸重绘。
try { resize(VW, VH, DPR); load(false); } catch (e) { console.warn('[odc] bootstrap', e); }
