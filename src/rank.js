'use strict';
// rank.js — 好友排行主域桥接：上传自己的战绩、转发触摸事件、调用开放数据域绘制。
const Rank = (() => {
  const isWx = Platform.isWx && typeof wx !== 'undefined';
  const KEYS = ['lv', 'exp', 'catch', 'seen', 'best', 'endless'];
  const REFRESH_GAP = 2000;   // 与开放数据域的强制刷新限流窗口保持一致（见 openDataContext/index.js）
  const st = { odc: null, open: false, w: 0, h: 0, metric: 0, last: 0, timer: 0, sdirty: 0, written: '', reqSig: '', refreshAt: 0 };

  // 图鉴总数不写死：开放数据域 require 不到 data.js，由主域下发（消息未到达时开放数据域用 22 兜底）
  function fishTotal() { return (typeof Data !== 'undefined' && Data.FISH && Data.FISH.length) ? Data.FISH.length : 22; }

  function numbers() {
    const d = Save.d;
    let catchN = 0; for (const k in d.caught) catchN += d.caught[k] || 0;
    let best = 0; const rec = d.rec || {};
    for (const id in rec) { const v = Number(rec[id] && rec[id].best) || 0; if (v > best) best = v; }
    let seen = 0;
    if (typeof Data !== 'undefined' && Data.FISH) seen = Data.FISH.filter(f => d.seen && d.seen[f.id]).length;
    else seen = Object.keys(d.seen || {}).length;
    return {
      lv: Math.max(1, Math.min(300, Math.floor(d.lv) || 1)),
      exp: Math.max(0, Math.min(200000000, Math.floor(d.exp) || 0)),
      catch: Math.max(0, Math.min(9999999, catchN)),
      seen: Math.max(0, Math.min(9999, seen)),
      best: Math.max(0, Math.min(999, Math.round(best * 10) / 10)),
      endless: Math.max(0, Math.min(9999, Math.floor(d.bestLv) || 0))   // 无尽摸鱼最高通关关卡
    };
  }

  function sync(force) {
    if (!isWx || !wx.setUserCloudStorage) return;
    const now = Date.now();
    if (!force && now - st.last < 30000) return;
    if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
    const n = numbers();
    const KVDataList = KEYS.map(k => ({ key: k, value: String(n[k]) }));
    const sig = KVDataList.map(i => i.key + '=' + i.value).join(',');
    // 与上次「成功写入」的内容一致就不重复写云存储（等级/经验/渔获没变时零请求）
    if (sig === st.written) { st.last = now; return; }
    st.reqSig = sig;
    try {
      wx.setUserCloudStorage({
        KVDataList: KVDataList,
        // 成功才记时间戳与已写内容；失败不记，下次调用（finishRun / syncSoon）会重试
        success: () => { if (st.reqSig === sig) { st.written = sig; st.last = Date.now(); } },
        fail: e => { console.warn('[Rank] setUserCloudStorage', e); }
      });
    } catch (e) { console.warn('[Rank] setUserCloudStorage', e); }
  }
  // 轻量触发：等级变化 / 签到 / 卖鱼等改动后调用，2 秒防抖后同步一次；
  // 数据没变时 sync 内部会直接跳过，不会产生无意义的云存储写入。
  function syncSoon() {
    if (!isWx || st.timer) return;
    st.timer = setTimeout(() => { st.timer = 0; sync(true); }, 2000);
  }

  function odc() {
    if (st.odc) return st.odc;
    try { if (isWx && wx.getOpenDataContext) st.odc = wx.getOpenDataContext(); } catch (e) { st.odc = null; }
    return st.odc;
  }
  function post(m) {
    const o = odc();
    if (!o || !o.postMessage) return;
    // 主域据此判断 sharedCanvas 是否需要重新上传纹理（主域不再每帧重绘 UI）。
    // 用计数而不是布尔：开放数据域是异步重绘的，连传几帧才能覆盖到真正画完的那一帧。
    st.sdirty = 3;
    try { o.postMessage(m); } catch (e) { }
  }
  // 头像：Cloud 只导出了已加载的 Image（avatarImg），原始 st.avatar 未公开。
  // 微信授权头像的 src 本身就是 https 链接，开放数据域能直接加载；
  // 自选头像存的是云存储 fileID，Cloud 会先下载成本地临时路径再画，开放数据域读不到这种路径，
  // 所以要用云端资料里的 fileID 换 https 临时链接（wx.cloud.getTempFileURL）再下发。
  const av = { src: '', url: '', at: 0, busy: false };
  const remoteUrl = u => /^https?:\/\//i.test(u) && !/^https?:\/\/(tmp|usr)\//i.test(u);
  function resolveAvatar() {
    if (av.busy || !isWx || !wx.cloud || !wx.cloud.callFunction) return;
    const now = Date.now();
    if (now - av.at < 5000) return;
    av.at = now; av.busy = true;
    const done = () => { av.busy = false; };
    wx.cloud.callFunction({
      name: 'player', data: { action: 'login' },
      success: r => {
        const a = r && r.result && r.result.avatar ? String(r.result.avatar) : '';
        if (!a) { done(); return; }
        if (remoteUrl(a)) { av.url = a; done(); ping(true); return; }
        if (!wx.cloud.getTempFileURL) { done(); return; }
        wx.cloud.getTempFileURL({
          fileList: [a],
          success: res => {
            const it = res && res.fileList && res.fileList[0];
            if (it && it.tempFileURL) { av.url = String(it.tempFileURL); ping(true); }
            done();
          },
          fail: done
        });
      },
      fail: done
    });
  }
  function avatarUrl() {
    const im = (typeof Cloud !== 'undefined' && Cloud.avatarImg) ? Cloud.avatarImg() : null;
    const src = im && im.src ? String(im.src) : '';
    if (src !== av.src) { av.src = src; av.url = remoteUrl(src) ? src : ''; }
    if (!src) return '';
    if (av.url) return av.url;
    resolveAvatar();
    return '';
  }
  function selfInfo() {
    const n = numbers();
    return Object.assign({
      openid: (typeof Cloud !== 'undefined' && Cloud.openid) ? Cloud.openid() : '',
      nick: ((typeof Cloud !== 'undefined' && Cloud.userNick()) || Save.d.name || '我'),
      avatar: avatarUrl(),
      fishTotal: fishTotal()
    }, n);
  }
  // 开放数据域可能晚于主域就绪：首次 postMessage 会丢。这里按内容变化/超时补发，
  // 否则开放数据域拿不到 selfInfo，好友榜里连自己都不会出现。
  let selfAt = 0, selfSig = '', retry = [];
  function ping(force) {
    const info = selfInfo();
    const sig = [info.openid, info.nick, info.avatar, info.lv, info.exp, info.catch, info.seen, info.best, info.endless].join('|');
    const now = Date.now();
    if (!force && sig === selfSig && now - selfAt < 4000) return;
    selfSig = sig; selfAt = now;
    post({ cmd: 'self', data: info });
  }

  function open(w, h) {
    if (!st.open || st.w !== w || st.h !== h) {
      st.open = true; st.w = w; st.h = h;
      const dpr = Math.max(1, Math.min(2, Platform.screen().dpr || 2));
      const cv = canvas();
      // cw/ch：sharedCanvas 的真实像素尺寸（真机上平台会强制成屏幕 CSS 尺寸），开放数据域据此按真实宽高比重算逻辑高度
      post({ cmd: 'init', w: w, h: h, dpr: dpr, cw: cv ? cv.width : 0, ch: cv ? cv.height : 0, fishTotal: fishTotal() });
      ping(true);
      post({ cmd: 'metric', index: st.metric });
      post({ cmd: 'refresh', at: (st.refreshAt = Date.now()) });
      sync(true);
      // 开放数据域常晚于主域启动，首条消息会丢。UI 改成按需重绘后，面板静止时不会再调用 open()，
      // 所以用一次性定时器补发，保证“我”和当前榜单一定送达（关闭面板时清掉）。
      retry.forEach(clearTimeout);
      retry = [setTimeout(() => ping(true), 700), setTimeout(() => { post({ cmd: 'metric', index: st.metric }); ping(true); }, 2200)];
      return;
    }
  }
  function close() { st.open = false; st.w = 0; st.h = 0; retry.forEach(clearTimeout); retry = []; }
  function touch(type, x, y) { if (st.open) post({ cmd: 'touch', type: type, x: x, y: y }); }
  function metric(i) { st.metric = Math.max(0, Math.min(4, i | 0)); ping(true); post({ cmd: 'metric', index: st.metric }); }
  // 开放数据域不能向主域发消息（平台限制），所以「这次刷新是否真的发起了加载」由主域按同一个 2 秒窗口判定：
  // 返回 false 表示被限流跳过，UI 应提示「数据已是最新」而不是「正在刷新」。
  function refresh() {
    ping(true);
    sync(true);
    const now = Date.now();
    const started = now - st.refreshAt >= REFRESH_GAP;
    st.refreshAt = now;
    post({ cmd: 'refresh', at: now });
    return started;
  }
  function canvas() { const o = odc(); return o && o.canvas ? o.canvas : null; }
  // sharedCanvas 的真实宽高比：主域据此决定 quad 高度（ov.w * cv.height / cv.width），避免硬拉伸导致文字变形
  function aspect() { const cv = canvas(); return (cv && cv.width > 1 && cv.height > 1) ? cv.width / cv.height : null; }
  function available() { return isWx && !!wx.getOpenDataContext; }
  function invite() {
    if (!isWx || !wx.shareAppMessage) { if (typeof UI !== 'undefined') UI.pushToast('请在微信中分享给好友', '#c9761a'); return; }
    try { wx.shareAppMessage({ title: '来「今天也空军吗」和我比一比，看看谁的鱼获更多！', query: 'from=rank' }); }
    catch (e) { if (typeof UI !== 'undefined') UI.pushToast('分享未完成，请重试', '#c2554a'); }
  }

  return {
    numbers, sync, syncSoon, open, close, touch, metric, refresh, canvas, aspect, available, invite,
    metricIndex: () => st.metric,
    sharedDirty: () => st.sdirty > 0,
    clearSharedDirty: () => { if (st.sdirty > 0) st.sdirty--; }
  };
})();

GameGlobal.Rank = Rank;
