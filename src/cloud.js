'use strict';
// cloud.js — 微信云开发账号与存档同步：静默登录拿到 openid/uuid，按 updatedAt 合并云档与本地档，
// 首次进入可微信一键登录获取头像昵称。云函数见 cloudfunctions/player（按 openid 建立唯一玩家文档）。
// 云开发不可用（未开通 / 非微信环境）时全部降级为本地存档，不影响游戏。
const Cloud = (() => {
  const ENV = 'cloud1-8guxjbh57d5433c8';   // 云环境 ID；留空使用默认环境（需在微信开发者工具中开通云开发）
  const st = { ok: false, on: false, mode: (typeof Save !== 'undefined' && Save.current() === 'account') ? 'account' : 'guest', hasSave: false, pending: false, healed: false, newFn: false, ver: 0, warned: false, openid: '', uuid: '', nick: '', avatar: '', img: null, cloud: null, dataAt: 0, skew: 0, err: '', inited: false };
  // 用云函数返回的 serverNow 校准本机时间：Cloud.now() 供每日任务/签到/体力等防改时间逻辑使用
  const noteServer = r => { if (r && typeof r.serverNow === 'number') st.skew = r.serverNow - Date.now(); };
  const cloudNow = () => Date.now() + st.skew;
  // 已部署的云函数必须带 ver:3（写库校验 + 重复文档合并 + 以数据库真实内容回包）。
  // 低于这个版本说明云端还是旧函数：它的回包不可信，绝不能用它覆盖本机存档。
  const FN_VER = 3;
  const isWx = Platform.isWx && typeof wx !== 'undefined';
  // 2022 年后微信对已授权用户只返回「微信用户」+ 默认头像；旧版本还曾把占位昵称写进云档。
  // 这些都不是真实资料，统一过滤，避免二次登录时覆盖真实昵称与头像。
  const BAD_NICK = { '微信用户': 1, '钓鱼人': 1 };
  const realNick = ui => (ui && ui.nickName && !BAD_NICK[ui.nickName]) ? ui.nickName : '';
  // 云档/存档里遗留的占位昵称恢复成默认显示名
  const repairName = () => { if (BAD_NICK[Save.d.name]) { Save.d.name = '摸鱼小能手'; Save.commit(); } };

  // 上传后校验云端回包：必须和我们刚上传的内容一致，才能清掉“待上传”标记。
  // 旧版云函数会出现“返回成功但丢弃写入”，这是鱼竿修好后重新登录又变坏的直接原因。
  // 注意：回包经过网络/数据库往返，对象键顺序不保证与本机一致（仓库 inv 的鱼种很多），
  // 直接 JSON.stringify 会把“数据其实一致”误判成写入失败，然后每 5 秒无限重试。
  // 这里统一：对象键排序、null/undefined 归一，broken/inv 这类映射缺失视为空表。
  const canon = v => {
    if (v === undefined || v === null) return null;
    if (Array.isArray(v)) return v.map(canon);
    if (typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach(k => { o[k] = canon(v[k]); }); return o; }
    return v;
  };
  const canonMap = v => { const o = {}; if (v && typeof v === 'object') Object.keys(v).sort().forEach(k => { o[k] = canon(v[k]); }); return o; };
  // 关键字段清单：所有玩家资产与进度字段都要参与“云端是否真落库”的判定。
  // 只比 coins/gems/lv/broken/inv 时，云函数丢 baits/items/ownRods/q/diary 等字段会被误判成已同步。
  const FIELDS = ['name', 'coins', 'gems', 'lv', 'exp', 'energy', 'energyAt', 'broken', 'inv', 'caught', 'baits', 'bait', 'items', 'ownRods', 'ownHooks', 'rod', 'hook', 'sign', 'bestLv', 'q', 'diary', 'rec', 'seen', 'best', 'tank', 'rot', 'tune', 'tut'];
  // 映射类字段缺失一律视为空表（云端旧档可能整个字段都没有），其余字段缺失视为 null
  const MAPS = { broken: 1, inv: 1, caught: 1, baits: 1, items: 1, q: 1, rec: 1, seen: 1, best: 1, tank: 1, rot: 1, tut: 1 };
  const sigOf = o => FIELDS.map(k => (MAPS[k] ? canonMap(o && o[k]) : canon(o && o[k])));
  const sig = o => JSON.stringify(sigOf(o));
  const sameSave = (a, b) => !!a && !!b && sig(a) === sig(b);
  // 仅用于日志：明确指出哪几个字段没对上，避免下次继续靠猜
  const diffFields = (a, b) => {
    const x = sigOf(a), y = sigOf(b), out = [];
    for (let i = 0; i < FIELDS.length; i++) if (JSON.stringify(x[i]) !== JSON.stringify(y[i])) out.push(FIELDS[i]);
    return out;
  };

  function init() {
    if (!isWx || !wx.cloud) return false;
    if (st.inited) return st.ok;
    st.inited = true;
    try {
      wx.cloud.init(ENV ? { env: ENV, traceUser: true } : { traceUser: true }); st.ok = true;
      console.log('[Cloud] 账号模块 v2（匿名资料过滤）');
      // 切后台时立刻补传，避免 3 秒防抖窗口内被系统回收导致丢档
      if (wx.onHide) wx.onHide(() => flush());
    }
    catch (e) { st.ok = false; st.err = 'init'; }
    return st.ok;
  }

  function call(action, extra) {
    return new Promise((resolve, reject) => {
      if (!st.ok) { reject(new Error('cloud unavailable')); return; }
      wx.cloud.callFunction({
        name: 'player',
        data: Object.assign({ action: action }, extra || {}),
        success: r => resolve((r && r.result) || {}),
        fail: e => reject(e || new Error('call failed'))
      });
    });
  }

  // keep：可选守卫，返回 false 时不把图片写进 st.img（头像上传失败要回滚预览，避免 onload 迟到覆盖回滚结果）
  function loadImg(src, keep) {
    if (!src || !isWx || !wx.createImage) return;
    try {
      const im = wx.createImage();
      im.onload = () => { if (keep && !keep()) return; st.img = im; if (typeof UI !== 'undefined') UI.dirty(); };
      im.src = src;
    } catch (e) { }
  }

  function loadAvatar() {
    if (!st.avatar || !isWx) return;
    // 自选头像存的是云存储 fileID，需要先取临时地址；微信授权头像则是普通 URL
    if (/^cloud:\/\//.test(st.avatar)) {
      if (!st.ok || !wx.cloud || !wx.cloud.downloadFile) return;
      wx.cloud.downloadFile({ fileID: st.avatar, success: r => loadImg(r && r.tempFilePath), fail: () => { } });
      return;
    }
    loadImg(st.avatar);
  }

  // 静默登录：只识别账号、恢复该微信账号已有的云档。
  // 注意：不再把本机游客进度直接上传，只有用户明确选择“带入微信账号”时才迁移。
  function boot() {
    if (!isWx || !init()) return Promise.resolve(false);
    return call('login', {}).then(r => {
      if (!r || !r.ok) return false;
      noteServer(r);
      // 旧版云函数按设备时间比较并丢弃客户端写入，会表现为“修好的鱼竿重新登录又变坏”。
      // 新版云函数会返回服务端时间 serverNow，缺失就说明还没重新部署。
      st.newFn = typeof r.serverNow === 'number';
      st.ver = typeof r.ver === 'number' ? r.ver : 0;
      if (!st.newFn) console.warn('[Cloud] 云函数仍是旧版本：请右键 cloudfunctions/player → 上传并部署（云端安装依赖）');
      else if (st.ver < FN_VER) {
        console.warn('[Cloud] 云函数版本过旧 (ver=' + st.ver + ')：请右键 cloudfunctions/player → 上传并部署（云端安装依赖），否则云端存档会倒灌覆盖本机修复');
        if (typeof UI !== 'undefined' && !st.warned) { st.warned = true; UI.pushToast('云函数未更新，已改用本机存档', '#cdefff'); }
      }
      st.openid = r.openid || ''; st.uuid = r.uuid || '';
      st.nick = BAD_NICK[r.nick] ? '' : (r.nick || '');
      st.avatar = (r.avatar && (st.nick || /^cloud:\/\//.test(r.avatar))) ? r.avatar : '';
      st.dataAt = r.dataAt || 0; st.healed = !!r.healed;
      st.hasSave = r.hasSave === undefined ? !!r.data : !!r.hasSave; st.cloud = r.data || null;
      st.on = true; st.pending = false;
      if (st.hasSave && st.cloud) {
        // 本机是游客且已经玩过：不要静默用云档覆盖，先让玩家确认（见 main.bootCloud）
        const curAcct = Save.current() === 'account' && Save.accountUuid() === st.uuid;
        const local = curAcct ? Save.accountAt(st.uuid) : null;
        const pend = curAcct && !!local && Save.hasPending(st.uuid);
        if (Save.current() === 'guest' && Save.hasGuestProgress()) { st.mode = 'guest'; st.pending = true; }
        else if (pend && !(st.dataAt > ((local && local.updatedAt) || 0))) {
          // 本机有还没成功上传的改动（断网/杀进程），且云端没有比本机更新的上传：以本机为准，立即补传
          Save.useAccount(st.uuid, null); st.mode = 'account'; push();
        } else {
          // 其余情况一律以云端为准：包括旧版本升级上来的本机档，不再用设备时间做任何比较
          adopt();
        }
        const fmtSave = o => o ? ('金币=' + (o.coins || 0) + ' 损坏=' + (Object.keys(o.broken || {}).join(',') || '无')) : '无';
        console.log('[Cloud] 存档 云端(' + fmtSave(st.cloud) + ') 本机(' + fmtSave(local) + ') 待上传=' + pend + ' 采用=' + st.mode + ' 云函数ver=' + st.ver);
      }
      else if (Save.current() === 'account' && Save.accountUuid() === st.uuid) { st.mode = 'account'; if (!st.hasSave) push(); }
      // 兜底：换了微信号后本机仍是旧账号档（且该微信号云端没有存档）时，绝不能把旧账号进度
      // 上传到新 openid 的云文档 —— 否则串号且玩家无感知（needProfile 为 false，登录弹窗不会出现）。
      if (st.mode === 'account' && Save.accountUuid() !== st.uuid) {
        console.warn('[Cloud] 本机账号档(' + Save.accountUuid() + ')与当前微信号(' + st.uuid + ')不一致，已切回游客档');
        Save.useGuest(); st.mode = 'guest';
      }
      if (st.mode === 'account') { if (st.nick && Save.d.name !== st.nick) { Save.d.name = st.nick; Save.commit(); } else repairName(); }
      loadAvatar(); if (typeof UI !== 'undefined') UI.dirty();
      return true;
    }).catch(e => { st.err = (e && (e.errMsg || e.message)) || 'boot'; st.on = false; return false; });
  }

  function hasCloudSave() { return !!st.hasSave; }
  // 有些登录回调（尤其原生授权按钮）会先返回昵称，再异步完成 openid 登录。
  // 这里保证 uuid 一定就绪，否则后面的“恢复云端/并入账号”会静默失败，玩家还以为已经登录。
  function ensureUuid() {
    if (st.uuid) return Promise.resolve(true);
    if (!st.ok) return Promise.resolve(false);
    return call('login', {}).then(r => {
      if (!r || !r.ok || !r.uuid) return false;
      noteServer(r);
      st.uuid = r.uuid; st.openid = r.openid || st.openid;
      st.hasSave = r.hasSave === undefined ? !!r.data : !!r.hasSave;
      st.cloud = r.data || null; st.dataAt = r.dataAt || 0;
      if (r.nick && !BAD_NICK[r.nick]) st.nick = r.nick;
      st.newFn = st.newFn || typeof r.serverNow === 'number';
      if (typeof r.ver === 'number') st.ver = r.ver;
      return true;
    }).catch(() => false);
  }
  // 采用云端存档。fresh=true 时先重新拉一次云端（登录/恢复时用），
  // 避免用到启动时缓存下来的旧云档，把刚修好/刚上传的数据又覆盖回去。
  function adopt(fresh, cb) {
    let fired = false;
    const finish = ok => { if (!fired) { fired = true; if (cb) cb(!!ok); } return !!ok; };
    const run = () => {
      if (!st.hasSave || !st.uuid) return finish(false);
      const useLocal = () => { Save.useAccount(st.uuid, null); st.mode = 'account'; st.pending = false; const fixed = Save.applyRepairs(); console.log('[Cloud] 采用本机账号档（待上传/云端不可用） 损坏=' + (Object.keys(Save.d.broken).join(',') || '无') + (fixed ? ' 已重新应用本机修理' : '')); push(); finish(true); };
      const apply = () => {
        if (!st.cloud) { useLocal(); return; }
        Save.useAccount(st.uuid, st.cloud, true); st.mode = 'account'; st.pending = false;
        Save.markSynced(st.dataAt || 0);
        // 本机付过钱修好的竿，云端旧档还标着损坏时以本机修理记录为准
        const fixed = Save.applyRepairs();
        if (st.nick) { Save.d.name = st.nick; Save.commit(); } else if (fixed) Save.commit(); else repairName();
        console.log('[Cloud] 已采用云端存档 损坏=' + (Object.keys(Save.d.broken).join(',') || '无') + ' 金币=' + Save.d.coins + (fixed ? ' 已重新应用本机修理' : ''));
        if (typeof UI !== 'undefined') UI.dirty();
        finish(true);
      };
      // 本机这个账号还有没成功上传的改动：只有云端没有比本机更新的上传时才以本机为准补传，
      // 否则（另一台设备已上传新进度）采用云端，避免旧的待上传本地档倒灌覆盖新云档
      const loc = Save.accountAt(st.uuid);
      if (Save.hasPending(st.uuid) && loc && !(st.dataAt > (loc.updatedAt || 0))) { useLocal(); return true; }
      // 云函数还是旧版：它可能根本没保存上传内容，此时只能用本机账号档，绝不能让云端覆盖
      if ((!st.newFn || st.ver < FN_VER) && Save.accountAt(st.uuid)) { useLocal(); return true; }
      // 云端时间戳被判定为脏数据（服务端已钳到 now）：此时云端内容不可信，以本机为准
      if (st.healed && Save.accountAt(st.uuid)) { useLocal(); return true; }
      if (fresh && st.ok) {
        // 排在所有待上传之后，保证刚修好的数据已经写进云端再读取
        pushChain.then(() => call('login', {})).then(r => {
          if (r && r.ok && r.data && typeof r.serverNow === 'number') { noteServer(r); if (typeof r.ver === 'number') st.ver = r.ver; st.hasSave = true; st.cloud = r.data; st.dataAt = r.dataAt || 0; apply(); }
          else if (Save.accountAt(st.uuid)) useLocal();
          else apply();
        }).catch(() => { if (Save.accountAt(st.uuid)) useLocal(); else apply(); });
        return true;
      }
      apply();
      return true;
    };
    if (!st.uuid && st.ok) { ensureUuid().then(run); return true; }
    return run();
  }
  // 首次绑定：把当前游客进度并入微信账号
  function bindGuest() {
    return ensureUuid().then(ok => {
      if (!ok || !st.uuid) throw new Error('login required');
      if (st.nick) Save.d.name = st.nick;
      Save.bindGuest(st.uuid); st.mode = 'account'; st.hasSave = true;
      const at = Save.d.updatedAt || 0, snap = JSON.parse(JSON.stringify(Save.d));
      return call('save', { data: snap, dataAt: at }).then(r => { if (r && r.dataAt) { Save.markSynced(r.dataAt, at); st.cloud = Object.assign({}, snap, { updatedAt: r.dataAt }); st.dataAt = r.dataAt; } }).catch(() => { });
    });
  }
  // 首次绑定但选择重新开始：账号从默认新档开始，游客进度留在游客档
  function startFresh() {
    return ensureUuid().then(ok => {
      if (!ok || !st.uuid) throw new Error('login required');
      Save.startFresh(st.uuid); st.mode = 'account'; st.hasSave = true;
      if (st.nick) Save.d.name = st.nick;
      Save.commit();
      const at = Save.d.updatedAt || 0, snap = JSON.parse(JSON.stringify(Save.d));
      return call('save', { data: snap, dataAt: at }).then(r => { if (r && r.dataAt) { Save.markSynced(r.dataAt, at); st.cloud = Object.assign({}, snap, { updatedAt: r.dataAt }); st.dataAt = r.dataAt; } }).catch(() => { });
    });
  }
  // 退出登录：补传后切回游客档（该账号的存档仍在云端与本地账号槽里）
  function logout() {
    // 先把快照和上传 Promise 拿到手再切档：切档会换掉 Save.d，顺序一旦反了就会把游客档传上去。
    // 上传失败时由 push() 内部的 fail() 保留该账号的“待上传”标记，下次登录以本机为准补传。
    const up = push();
    hideButton();
    st.mode = 'guest'; st.nick = ''; st.avatar = ''; st.img = null;
    Save.useGuest();
    if (typeof UI !== 'undefined') UI.dirty();
    return up;
  }

  // 微信一键登录（小游戏官方链路）：隐私授权 → 已授权则 getUserInfo，未授权则用原生 UserInfoButton 引导授权。
  // 拿不到头像昵称时仍然完成 openid 登录与云同步；rect 为画布按钮对应的屏幕 CSS 像素位置。
  let uib = null, uibTap = null, armKey = '', armFailKey = '';
  // 原生按钮用完即销毁，避免登录完成后按钮残留在界面上；下次打开登录弹窗会重新创建
  function hideButton() {
    if (uib) {
      try { uib.hide(); } catch (e) { }
      try { uib.destroy(); } catch (e) { }
      uib = null;
    }
    uibTap = null; armKey = '';
  }

  // 只有拿到真实昵称才写入资料；匿名资料一律忽略，避免把「钓鱼人/默认头像」写进本地和云端
  function applyProfile(ui) {
    const nick = realNick(ui);
    if (!nick) return false;
    st.nick = nick;
    st.avatar = ui.avatarUrl || '';
    if (st.mode === 'account') { Save.d.name = st.nick; Save.d.skipLogin = false; Save.commit(); }
    loadAvatar();
    call('profile', { nick: st.nick, avatar: st.avatar })
      .then(r => { if (r && r.uuid) st.uuid = r.uuid; if (r && r.data) { st.hasSave = true; st.cloud = r.data; } }).catch(() => { });
    return true;
  }

  // 微信只返回匿名资料（已授权后再取资料的常见情况）：不覆盖资料，
  // 改为回读云端已保存的真实昵称与头像，恢复上次登录的样子。
  function restoreProfile(done) {
    const finish = () => { loadAvatar(); done && done(st.nick ? 'wechat' : 'anon'); };
    if (!st.ok) { finish(); return; }
    call('login', {}).then(r => {
      if (r && r.ok) {
        noteServer(r);
        if (r.uuid) st.uuid = r.uuid;
        const nick = BAD_NICK[r.nick] ? '' : (r.nick || '');
        if (!st.nick && nick) { st.nick = nick; st.avatar = r.avatar || ''; }
        else if (!st.avatar && r.avatar && /^cloud:\/\//.test(r.avatar)) st.avatar = r.avatar;
        if (r.data) { st.hasSave = true; st.cloud = r.data; }
      }
      finish();
    }).catch(finish);
  }

  // 玩家自选头像：本地先显示，再上传云存储，返回 fileID 供写入账号资料
  function pickAvatar(done) {
    if (!isWx) { done && done(''); return; }
    const got = p => {
      if (!p) { done && done(''); return; }
      // 上传失败必须把本地预览回滚成旧头像（之前没有头像就置 null），否则界面显示新头像而云端没存、st.avatar 也还是旧值
      const oldImg = st.img;
      let live = true;
      const back = () => { live = false; st.img = oldImg || null; if (typeof UI !== 'undefined') UI.dirty(); done && done(''); };
      loadImg(p, () => live);
      if (!st.ok || !wx.cloud || !wx.cloud.uploadFile) { back(); return; }
      wx.cloud.uploadFile({
        cloudPath: 'avatars/' + (st.uuid || 'guest') + '_' + Date.now() + '.jpg',
        filePath: p,
        success: u => { const f = (u && u.fileID) || ''; if (f) done && done(f); else back(); },
        fail: back
      });
    };
    if (wx.chooseImage) wx.chooseImage({ count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'], success: r => got(r && r.tempFilePaths && r.tempFilePaths[0]), fail: () => got('') });
    else if (wx.chooseMedia) wx.chooseMedia({ count: 1, mediaType: ['image'], success: r => got(r && r.tempFiles && r.tempFiles[0] && r.tempFiles[0].tempFilePath), fail: () => got('') });
    else got('');
  }

  // 修改昵称/头像：本地立即生效，同时写入云端账号，下次登录按 openid 读回
  // 云端写入失败不再静默吞掉：Promise 始终 resolve（不 reject，调用方现有的 .then 不会报错），
  // 用返回值 { ok, err } 与可选的第三个参数 cb 把结果交给调用方，UI 才能提示“仅本机生效”。
  function setProfile(nick, avatar, cb) {
    const patch = {};
    if (nick) { st.nick = String(nick).slice(0, 12); if (st.mode === 'account') { Save.d.name = st.nick; Save.commit(); } patch.nick = st.nick; }
    if (avatar) { st.avatar = avatar; patch.avatar = avatar; }
    loadAvatar();
    if (typeof UI !== 'undefined') UI.dirty();
    const fail = e => {
      const err = (e && (e.errMsg || e.message || e.err || e.error)) || 'profile';
      console.warn('[Cloud] 资料未能写入云端（仅本机生效）', err);
      if (cb) cb({ ok: false, err: err });
      return { ok: false, err: err };
    };
    if (!Object.keys(patch).length) { if (cb) cb({ ok: true }); return Promise.resolve({ ok: true }); }
    return call('profile', patch).then(r => {
      if (r && r.ok) { if (r.uuid) st.uuid = r.uuid; if (cb) cb({ ok: true }); return { ok: true }; }
      return fail(r);
    }, fail);
  }

  // 拿不到头像昵称不算登录失败：openid 与云存档照常完成，昵称用云端已存资料
  function fetchProfile(done) {
    const ok = ui => { if (applyProfile(ui || null)) { done && done('wechat'); return; } restoreProfile(done); };
    if (!wx.getUserInfo) { ok(null); return; }
    const go = () => wx.getUserInfo({ withCredentials: false,
      success: r => ok(r && r.userInfo),
      fail: () => ok(null) });
    if (wx.getPrivacySetting) wx.getPrivacySetting({ success: r => { if (r && r.needAuthorization && wx.requirePrivacyAuthorize) wx.requirePrivacyAuthorize({ success: go, fail: () => ok(null) }); else go(); }, fail: go });
    else go();
  }

  // 原生授权按钮：点击它本身就会弹微信授权框。必须在弹窗打开时提前挂好，
  // 否则用户第一次点画布按钮只是“创建按钮”，还要再点一次才会授权（表现为要点两下）。
  function handleTap(res, done) {
    const ui = res && res.userInfo;
    hideButton();
    if (applyProfile(ui)) { done && done('wechat'); return; }
    restoreProfile(done);
  }

  function createButton(r, done) {
    if (!wx.createUserInfoButton) { done && done('anon'); return; }
    const bind = () => {
      try { if (uibTap && uib.offTap) uib.offTap(uibTap); } catch (e) { }
      uibTap = res => handleTap(res, done);
      uib.onTap(uibTap);
      try { uib.show(); } catch (e) { }
    };
    if (uib) { bind(); return; }
    try {
      uib = wx.createUserInfoButton({
        type: 'text', text: '微信一键登录',
        style: {
          left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height),
          lineHeight: Math.round(r.height), backgroundColor: '#ffc04d', color: '#3b2606',
          textAlign: 'center', fontSize: Math.round(r.height * .36), borderRadius: Math.round(r.height / 2)
        }
      });
      bind();
      if (uib.onError) uib.onError(() => { hideButton(); done && done('anon'); });
    } catch (e) { uib = null; st.err = (e && (e.errMsg || e.message)) || 'uib'; done && done('anon'); }
  }

  // 登录弹窗绘制时调用：同一位置只创建一次，位置变化则重建
  function arm(rect, done) {
    if (!isWx || !init() || !wx.createUserInfoButton) return;
    const r = rect || { left: 60, top: 500, width: 300, height: 56 };
    const key = [r.left, r.top, r.width, r.height].map(Math.round).join(',');
    st.on = true;
    if (uib && armKey === key) { try { uib.show(); } catch (e) { } return; }
    if (!uib && armFailKey === key) return;
    armKey = key;
    createButton(r, done);
    if (!uib) armFailKey = key;
  }

  function login(rect, onArm) {
    return new Promise((resolve, reject) => {
      if (!isWx || !init()) { reject(new Error('cloud unavailable')); return; }
      st.on = true;
      const r = rect || { left: 60, top: 500, width: 300, height: 56 };
      const finish = how => resolve(how);
      const makeButton = () => { hideButton(); createButton(r, finish); if (onArm) onArm(); };
      // 已授权时 wx.getUserInfo 可以直接拿到昵称头像；UserInfoButton 主要用于首次授权。
      // 旧逻辑第二次登录仍走按钮，微信不会再弹授权，res.userInfo 为空 —— 这才是“退出后再登录拿不到资料”的根因。
      const getUser = () => {
        if (!wx.getUserInfo) { makeButton(); return; }
        const go = () => wx.getUserInfo({ withCredentials: false, lang: 'zh_CN',
          success: res => {
            hideButton();
            const u = res && res.userInfo;
            if (applyProfile(u)) { finish('wechat'); return; }
            restoreProfile(finish);
          },
          fail: () => makeButton()
        });
        if (wx.getPrivacySetting) wx.getPrivacySetting({ success: p => {
          if (p && p.needAuthorization && wx.requirePrivacyAuthorize) wx.requirePrivacyAuthorize({ success: go, fail: () => makeButton() });
          else go();
        }, fail: go });
        else go();
      };
      // 每次登录都走同一个原生按钮（复用而不是 destroy 重建）。
      // 微信只会在 UserInfoButton 的点击回调里返回真实头像昵称；getUserInfo 在二次登录时返回匿名“微信用户”。
      const start = () => makeButton();
      start();
    });
  }

  // Save.commit 之后调用：1.5 秒防抖上传，避免频繁调用云函数（仅登录态才上传）
  let timer = 0, retryT = 0, retryN = 0, dirty = false, pushChain = Promise.resolve();
  // 退避重试上限：连续失败 12 次（5s→10s→20s→40s→60s…，累计约 10 分钟）后停止，
  // 避免存档因体积超限/字段非法永远写不成功时每 60 秒请求一次直到天荒地老。
  const RETRY_MAX = 12;
  function retryLater() {
    if (retryT) return;
    if (retryN >= RETRY_MAX) { console.warn('[Cloud] 退避重试已达上限（' + RETRY_MAX + ' 次），停止自动重试，待上传标记已保留，等下次操作再同步'); return; }
    // 失败逐步退避（5s→10s→20s→40s→60s），避免断网/云端异常时每 5 秒无限请求
    const delay = Math.min(60000, 5000 * Math.pow(2, Math.min(retryN, 4)));
    retryN++;
    retryT = setTimeout(() => { retryT = 0; if (dirty) flushNow(); }, delay);
  }
  function push() {
    if (!st.ok || st.mode !== 'account') return Promise.resolve();
    dirty = false;
    // 快照上传：避免退出登录切换存档后，异步序列化读到另一份数据
    const snap = JSON.parse(JSON.stringify(Save.d));
    const who = Save.accountUuid();
    // 上传前就记下有“已付费修好、尚未被云端确认”的鱼竿：上传回包可能是假成功，
    // 必须再读一次云端真正确认后才能清掉本机修理记录。
    const repairIds = Object.keys(Save.repairs());
    const okResp = r => !!(r && r.ok && typeof r.serverNow === 'number' && sameSave(r.data, snap));
    const send = () => call('save', { data: snap, dataAt: snap.updatedAt || 0 });
    const accepted = r => {
      retryN = 0;
      if (r.dataAt) Save.markSynced(r.dataAt, snap.updatedAt || 0, who);
      Save.confirmRepairs(snap);
      st.cloud = Object.assign({}, snap, { updatedAt: r.dataAt || snap.updatedAt }); st.dataAt = r.dataAt || st.dataAt;
      console.log('[Cloud] 已上传 存档 金币=' + snap.coins + ' 损坏=' + (Object.keys(snap.broken).join(',') || '无') + ' dataAt=' + r.dataAt);
    };
    const done = r => {
      if (!repairIds.length) { accepted(r); return r; }
      return call('login', {}).then(rr => {
        const okNow = rr && rr.ok && rr.data && repairIds.every(id => !(rr.data.broken && rr.data.broken[id]));
        if (okNow) { accepted(r); console.log('[Cloud] 修理已在云端确认 损坏=' + (Object.keys(rr.data.broken || {}).join(',') || '无')); }
        else { Save.setPending(true, who); dirty = true; retryLater(); console.warn('[Cloud] 修理尚未在云端生效（回包与实际存档不一致），已保留本机记录'); }
        return r;
      }).catch(() => { Save.setPending(true, who); dirty = true; retryLater(); return r; });
    };
    const fail = r => {
      dirty = true;
      // 失败一律保留该账号的“待上传”标记（上传途中退出登录也不会丢），下次启动以本机为准补传
      Save.setPending(true, who);
      // 云函数明确返回业务失败（写库失败 / 数据非法 / 体积超限 TOO_LARGE）：再试也写不进去，
      // 停止退避重试，只保留待上传标记，等下次玩家操作（touch）再触发
      if (r && r.ok === false) { console.warn('[Cloud] 上传存档失败（不可重试） ' + ((r.err || r.error) || '') + ' ' + (r.message || ''), r); return; }
      retryLater();
      if (!r || !r.ok) console.warn('[Cloud] 上传存档失败', r);
      else if (typeof r.serverNow !== 'number') console.warn('[Cloud] 云函数仍是旧版本：请右键 cloudfunctions/player → 上传并部署（云端安装依赖）');
      else console.warn('[Cloud] 云端回包与本机不一致（重试中） 不一致字段=' + (diffFields(r.data, snap).join(',') || '无') + ' 云端金币=' + (r.data && r.data.coins) + ' 本机金币=' + snap.coins + ' 云端损坏=' + JSON.stringify((r.data && r.data.broken) || {}) + ' 本机损坏=' + JSON.stringify(snap.broken || {}));
    };
    // 串行化上传：断竿与修复几乎同时发生时会连发两次，串行可保证最后落地的是最新存档
    pushChain = pushChain.then(() => send()).then(r => {
      if (okResp(r)) { done(r); return r; }
      // 云函数明确返回业务失败（不可重试）：立刻再发一次也写不进去，直接收尾
      if (r && r.ok === false) { fail(r); return r; }
      // 第一次没有确认落库（写失败 / 云函数旧版 / 被并发清理）：立刻重试一次
      console.warn('[Cloud] 上传未确认，立即重试一次');
      return send().then(r2 => { if (okResp(r2)) { done(r2); return r2; } fail(r2 || r); return r2; },
        () => { fail(r); return null; });
    }).catch(e => { fail(e); return null; });
    return pushChain;
  }
  function flushNow() {
    if (!st.ok || st.mode !== 'account' || (!dirty && !Save.hasPending())) return Promise.resolve();
    return push();
  }
  function flush() { flushNow(); }
  function touch() {
    if (!st.ok || st.mode !== 'account') return;
    // 玩家有新的操作：重置退避计数，让之前因达到上限而停下的补传重新有机会执行
    dirty = true; retryN = 0; if (timer) return;
    timer = setTimeout(() => { timer = 0; flush(); }, 800);
  }

  return {
    boot, login, arm, touch, push, flushNow, hideButton, logout, adopt, bindGuest, startFresh, hasCloudSave,
    cloudSave: () => st.cloud,
    now: cloudNow,
    pendingAdopt: () => st.pending,
    pickAvatar, setProfile,
    logged: () => st.mode === 'account',
    needProfile: () => st.on && st.mode !== 'account',
    avatarImg: () => st.img,
    userNick: () => st.nick,
    openid: () => st.openid, uuid: () => st.uuid
  };
})();

GameGlobal.Cloud = Cloud;
