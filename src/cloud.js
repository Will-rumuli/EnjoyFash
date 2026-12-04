'use strict';
// cloud.js — 微信云开发账号与存档同步：静默登录拿到 openid/uuid，按 updatedAt 合并云档与本地档，
// 首次进入可微信一键登录获取头像昵称。云函数见 cloudfunctions/player（按 openid 建立唯一玩家文档）。
// 云开发不可用（未开通 / 非微信环境）时全部降级为本地存档，不影响游戏。
const Cloud = (() => {
  const ENV = 'cloud1-8guxjbh57d5433c8';   // 云环境 ID；留空使用默认环境（需在微信开发者工具中开通云开发）
  const st = { ok: false, on: false, mode: (typeof Save !== 'undefined' && Save.current() === 'account') ? 'account' : 'guest', hasSave: false, openid: '', uuid: '', nick: '', avatar: '', img: null, cloud: null, dataAt: 0, err: '', inited: false };
  const isWx = Platform.isWx && typeof wx !== 'undefined';
  // 2022 年后微信对已授权用户只返回「微信用户」+ 默认头像；旧版本还曾把占位昵称写进云档。
  // 这些都不是真实资料，统一过滤，避免二次登录时覆盖真实昵称与头像。
  const BAD_NICK = { '微信用户': 1, '钓鱼人': 1 };
  const realNick = ui => (ui && ui.nickName && !BAD_NICK[ui.nickName]) ? ui.nickName : '';
  // 云档/存档里遗留的占位昵称恢复成默认显示名
  const repairName = () => { if (BAD_NICK[Save.d.name]) { Save.d.name = '摸鱼小能手'; Save.commit(); } };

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

  function loadImg(src) {
    if (!src || !isWx || !wx.createImage) return;
    try {
      const im = wx.createImage();
      im.onload = () => { st.img = im; if (typeof UI !== 'undefined') UI.dirty(); };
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
      st.openid = r.openid || ''; st.uuid = r.uuid || '';
      st.nick = BAD_NICK[r.nick] ? '' : (r.nick || '');
      st.avatar = (r.avatar && (st.nick || /^cloud:\/\//.test(r.avatar))) ? r.avatar : '';
      st.dataAt = r.dataAt || 0;
      st.hasSave = r.hasSave === undefined ? !!r.data : !!r.hasSave; st.cloud = r.data || null;
      st.on = true;
      if (st.hasSave && st.cloud) {
        const localAt = (Save.accountAt(st.uuid) || {}).updatedAt || 0;
        Save.useAccount(st.uuid, st.cloud); st.mode = 'account';
        console.log('[Cloud] 合并存档 localAt=' + localAt + ' cloudAt=' + (st.dataAt || 0) + ' 采用=' + (Save.d.updatedAt || 0) + ' 损坏=' + (Object.keys(Save.d.broken).join(',') || '无'));
        if ((Save.d.updatedAt || 0) > (st.dataAt || 0)) push();
      }
      else if (Save.current() === 'account' && Save.accountUuid() === st.uuid) st.mode = 'account';
      if (st.mode === 'account') { if (st.nick && Save.d.name !== st.nick) { Save.d.name = st.nick; Save.commit(); } else repairName(); }
      loadAvatar(); if (typeof UI !== 'undefined') UI.dirty();
      return true;
    }).catch(e => { st.err = (e && (e.errMsg || e.message)) || 'boot'; st.on = false; return false; });
  }

  function hasCloudSave() { return !!st.hasSave; }
  // 云端已有该微信账号的存档：直接把本地会话切到该账号
  function adopt() {
    if (st.hasSave && st.uuid) {
      Save.useAccount(st.uuid, st.cloud || null); st.mode = 'account';
      if (st.nick) { Save.d.name = st.nick; Save.commit(); } else repairName();
    }
  }
  // 首次绑定：把当前游客进度并入微信账号
  function bindGuest() {
    if (!st.uuid) return Promise.resolve();
    if (st.nick) Save.d.name = st.nick;
    Save.bindGuest(st.uuid); st.mode = 'account'; st.hasSave = true;
    return call('save', { data: Save.d, dataAt: Save.d.updatedAt || 0 }).catch(() => { });
  }
  // 首次绑定但选择重新开始：账号从默认新档开始，游客进度留在游客档
  function startFresh() {
    if (!st.uuid) return Promise.resolve();
    Save.startFresh(st.uuid); st.mode = 'account'; st.hasSave = true;
    if (st.nick) Save.d.name = st.nick;
    Save.commit();
    return call('save', { data: Save.d, dataAt: Save.d.updatedAt || 0 }).catch(() => { });
  }
  // 退出登录：补传后切回游客档（该账号的存档仍在云端与本地账号槽里）
  function logout() {
    push(); hideButton();
    st.mode = 'guest'; st.nick = ''; st.avatar = ''; st.img = null;
    Save.useGuest();
    if (typeof UI !== 'undefined') UI.dirty();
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
      loadImg(p);
      if (!st.ok || !wx.cloud || !wx.cloud.uploadFile) { done && done(''); return; }
      wx.cloud.uploadFile({
        cloudPath: 'avatars/' + (st.uuid || 'guest') + '_' + Date.now() + '.jpg',
        filePath: p,
        success: u => done && done((u && u.fileID) || ''),
        fail: () => done && done('')
      });
    };
    if (wx.chooseImage) wx.chooseImage({ count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'], success: r => got(r && r.tempFilePaths && r.tempFilePaths[0]), fail: () => got('') });
    else if (wx.chooseMedia) wx.chooseMedia({ count: 1, mediaType: ['image'], success: r => got(r && r.tempFiles && r.tempFiles[0] && r.tempFiles[0].tempFilePath), fail: () => got('') });
    else got('');
  }

  // 修改昵称/头像：本地立即生效，同时写入云端账号，下次登录按 openid 读回
  function setProfile(nick, avatar) {
    const patch = {};
    if (nick) { st.nick = String(nick).slice(0, 12); if (st.mode === 'account') { Save.d.name = st.nick; Save.commit(); } patch.nick = st.nick; }
    if (avatar) { st.avatar = avatar; patch.avatar = avatar; }
    loadAvatar();
    if (typeof UI !== 'undefined') UI.dirty();
    return call('profile', patch).catch(() => { });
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
  let timer = 0, dirty = false;
  function push() {
    if (!st.ok || st.mode !== 'account') return Promise.resolve();
    dirty = false;
    // 快照上传：避免退出登录切换存档后，异步序列化读到另一份数据
    const snap = JSON.parse(JSON.stringify(Save.d));
    return call('save', { data: snap, dataAt: snap.updatedAt || 0 })
      .then(r => { if (!r || !r.ok) console.warn('[Cloud] 上传存档失败', r); return r; })
      .catch(e => { console.warn('[Cloud] 上传存档异常', e); });
  }
  function flushNow() {
    if (!st.ok || st.mode !== 'account' || !dirty) return Promise.resolve();
    return push();
  }
  function flush() { flushNow(); }
  function touch() {
    if (!st.ok || st.mode !== 'account') return;
    dirty = true; if (timer) return;
    timer = setTimeout(() => { timer = 0; flush(); }, 1500);
  }

  return {
    boot, login, arm, touch, push, flushNow, hideButton, logout, adopt, bindGuest, startFresh, hasCloudSave,
    pickAvatar, setProfile,
    logged: () => st.mode === 'account',
    needProfile: () => st.on && st.mode !== 'account',
    avatarImg: () => st.img,
    userNick: () => st.nick,
    openid: () => st.openid, uuid: () => st.uuid
  };
})();

GameGlobal.Cloud = Cloud;
