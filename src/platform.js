'use strict';
// platform.js — the ONLY file that knows whether we run in a browser or inside WeChat (wx).
// Everything else talks to Platform.*, so porting = swapping this file (and loading weapp-adapter in game.js).
const Platform = (() => {
  const isWx = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
  let isDevtools = false; try { isDevtools = isWx && !!wx.getSystemInfoSync && wx.getSystemInfoSync().platform === 'devtools'; } catch (e) { }
  let main = null, touchH = null, openingId = 0;
  function playOpening(sound, complete, onStart) {
    const source = 'prologue/landing.bin', id = ++openingId;
    let video, timer, watchTimer, kickTimer, lastProgress = 0, lastMove = 0, kicks = 0, started = false, inactive = false, done = false, file = '', manager, browserUrl;
    function removeFile(path) {
      if (!path || !manager || id !== openingId) return;
      try { manager.unlink({ filePath: path, fail() {} }); } catch (error) { }
    }
    function close(result) {
      if (done) return;
      done = true; clearTimeout(timer); clearInterval(watchTimer); clearInterval(kickTimer); watchTimer = kickTimer = null;
      try {
        if (isWx) {
          if (wx.offHide) wx.offHide(hide);
          if (wx.offShow) wx.offShow(show);
        } else document.removeEventListener('visibilitychange', visibility);
      } catch (error) { }
      if (browserUrl) URL.revokeObjectURL(browserUrl);
      removeFile(file);
      // 先把结果交回游戏，让它把画布重绘成「游戏画面 + 黑场」；隔一两帧再移除视频层。
      // 否则真机上原生视频层一消失，会先露出上一帧的「沧海寻墟 / 序章」标题页，然后才切到游戏。
      const drop = () => {
        if (!video) return;
        // 部分环境 destroy() 后原生视频层还留着最后一帧，先把播放器停掉、尺寸收到 0 再销毁
        try { if (video.stop) video.stop(); } catch (error) { }
        try { video.width = 0; video.height = 0; } catch (error) { }
        try { if (isWx) video.destroy(); else { video.pause(); video.remove(); } } catch (error) { }
        video = null;
      };
      if (result) {
        try { complete(result); } catch (error) { }
        setTimeout(drop, 140);
      } else drop();
    }
    function fail(error) {
      if (!done && isDevtools) console.warn('沧海寻墟：序章播放失败', error && (error.errMsg || error.message) || 'timeout');
      close('error');
    }
    function timeout(delay = 20000) {
      clearTimeout(timer);
      if (!done) timer = setTimeout(fail, delay);
    }
    // 进度看门狗：onEnded 漏回调 / 解码停住时也能退出，不让 CG 定格在某一帧只能点跳过
    function watch() {
      if (watchTimer || done) return;
      watchTimer = setInterval(() => {
        if (done) { clearInterval(watchTimer); watchTimer = null; return; }
        if (inactive || !video) return;
        if (Date.now() - lastProgress > 10000) fail('stalled');
      }, 1000);
    }
    // 视频还没解码完时 play() 可能被平台静默忽略，画面停在首帧。这里每 0.5 秒补一次 play()，
    // 一旦 onTimeUpdate 报进度就停；补到 10 秒仍无进度则交给看门狗收尾
    function kick() {
      if (kickTimer || done) return;
      kickTimer = setInterval(() => {
        if (done || !video) { clearInterval(kickTimer); kickTimer = null; return; }
        if (inactive) return;
        if (lastMove && Date.now() - lastMove < 1500) { clearInterval(kickTimer); kickTimer = null; return; }
        if (++kicks > 20) { clearInterval(kickTimer); kickTimer = null; return; }
        try { const p = video.play(); if (p && p.catch) p.catch(() => {}); } catch (error) { }
      }, 500);
    }
    function play() {
      if (done || inactive || !video) return;
      lastProgress = Date.now(); watch(); timeout(); kick();
      if (!started) { started = true; try { onStart && onStart(); } catch (error) { } }
      try {
        const playing = video.play();
        if (playing && playing.catch) playing.catch(error => {
          if (inactive || done) return;
          if (!isWx && !video.muted && error && error.name === 'NotAllowedError') { video.muted = true; play(); }
          else fail(error);
        });
      } catch (error) { fail(error); }
    }
    // 切后台：暂停播放，但看门狗继续走 —— 漏掉 onShow 时最多 8 秒也会自动收尾，不会停在某一帧
    function hide() {
      if (done) return;
      inactive = true;
      if (video) {
        try { const pausing = video.pause(); if (pausing && pausing.catch) pausing.catch(() => {}); } catch (error) { }
      }
      timeout(8000);
    }
    function show() { if (!inactive || done) return; inactive = false; if (video) play(); else timeout(); }
    function visibility() { if (document.hidden) hide(); else show(); }
    // 视频直接铺满全屏（cover）：不加黑条、不叠 UI，片头播完由 onEnded 自动收尾
    function resize() {
      if (!video || done) return;
      const s = P.screen() || {}, width = s.w, height = s.h;
      if (!width || !height) return;
      if (isWx) { video.width = width; video.height = height; }
      else Object.assign(video.style, { width: width + 'px', height: height + 'px' });
    }
    function present(path) {
      if (done) return;
      const ended = () => close('ended');
      try {
        if (isWx) {
          const { w: width, h: height } = P.screen();
          video = wx.createVideo({ src: path, x: 0, y: 0, width, height, controls: false, autoplay: false, loop: false,
            muted: !sound, obeyMuteSwitch: true, objectFit: 'cover', backgroundColor: '#000000', showProgress: false,
            showCenterPlayBtn: false, enablePlayGesture: false, enableProgressGesture: false });
          video.onEnded(ended); video.onError(fail);
          if (video.onTimeUpdate) video.onTimeUpdate(() => { lastProgress = lastMove = Date.now(); });
        } else {
          video = document.createElement('video'); video.playsInline = true; video.muted = !sound;
          video.onended = ended; video.onerror = fail; video.ontimeupdate = () => { lastProgress = lastMove = Date.now(); };
          Object.assign(video.style, { position: 'fixed', left: '0', top: '0', zIndex: '10', background: '#000', objectFit: 'cover' });
          video.src = path; document.body.appendChild(video);
        }
        resize(); play();
      } catch (error) { fail(error); }
    }
    function load() {
      if (done) return;
      try {
        manager = wx.getFileSystemManager();
        const destPath = wx.env.USER_DATA_PATH + '/canghai-opening.mp4';
        function ready() {
          if (done) { removeFile(destPath); return; }
          file = destPath; present(file);
        }
        function copyBytes() {
          if (done) return;
          try {
            manager.readFile({ filePath: source, fail, success({ data }) {
              if (done) return;
              try { manager.writeFile({ filePath: destPath, data, success: ready, fail }); } catch (error) { fail(error); }
            } });
          } catch (error) { fail(error); }
        }
        try { manager.copyFile({ srcPath: source, destPath, fail: copyBytes, success: ready }); } catch (error) { copyBytes(); }
      } catch (error) { fail(error); }
    }
    Promise.resolve().then(() => {
      if (done) return;
      timeout(12000);
      if (isWx) {
        if (!wx.createVideo || !wx.loadSubpackage) return fail();
        if (wx.onHide) wx.onHide(hide);
        if (wx.onShow) wx.onShow(show);
        wx.loadSubpackage({ name: 'prologue', success: load, fail, complete() {} });
      } else {
        document.addEventListener('visibilitychange', visibility);
        if (location.protocol === 'file:') return present(source);
        return fetch(source).then(response => {
          if (!response.ok) return fail();
          return response.arrayBuffer();
        }).then(bytes => {
          if (done) return;
          browserUrl = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' })); present(browserUrl);
        });
      }
    }).catch(fail);
    return { resize, skip: () => close('skip'), stop: () => close(null) };
  }
  const P = {
    isWx, isDevtools, playOpening,
    mainCanvas() { if (!main) main = isWx ? (typeof canvas !== 'undefined' ? canvas : wx.createCanvas()) : document.getElementById('c'); return main; },   // wx: the screen canvas (weapp-adapter's global canvas, else the first createCanvas)
    createCanvas(w, h) { const c = isWx ? wx.createCanvas() : document.createElement('canvas'); c.width = w; c.height = h; return c; },
    createImage() { return (isWx && wx.createImage) ? wx.createImage() : new Image(); },
    screen() {
      if (isWx) { const s = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()); return { w: s.windowWidth, h: s.windowHeight, dpr: Math.min(s.pixelRatio || 2, 3) }; }
      return { w: innerWidth, h: innerHeight, dpr: Math.min(devicePixelRatio || 1, 2) };
    },
    menuRect() { try { return (isWx && wx.getMenuButtonBoundingClientRect) ? wx.getMenuButtonBoundingClientRect() : null; } catch (e) { return null; } },
    onResize(cb) { if (isWx) wx.onWindowResize && wx.onWindowResize(cb); else addEventListener('resize', cb); },
    onHide(cb) {
      if (isWx) { if (wx.onHide) wx.onHide(cb); }
      else {
        document.addEventListener('visibilitychange', () => { if (document.hidden) cb(); });
        addEventListener('pagehide', cb);
      }
    },
    raf(cb) {
      if (!isWx) return requestAnimationFrame(cb);
      const c = P.mainCanvas();
      if (c && c.requestAnimationFrame) return c.requestAnimationFrame(cb);
      if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
      return setTimeout(() => cb(Date.now()), 16);
    },
    now() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); },
    // touch: handlers {down(id,x,y), move(id,x,y), up(id,x,y)} in CSS pixels
    onTouch(h) {
      touchH = h;
      if (isWx) {
        const f = (fn) => e => { for (const t of e.changedTouches) fn(t.identifier, t.clientX, t.clientY); };
        wx.onTouchStart(f((i, x, y) => h.down(i, x, y))); wx.onTouchMove(f((i, x, y) => h.move(i, x, y))); wx.onTouchEnd(f((i, x, y) => h.up(i, x, y))); wx.onTouchCancel(f((i, x, y) => h.up(i, x, y)));
      } else {
        const c = P.mainCanvas(), pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        c.addEventListener('pointerdown', e => { c.setPointerCapture && c.setPointerCapture(e.pointerId); h.down(e.pointerId, ...pos(e)); });
        c.addEventListener('pointermove', e => { if (e.buttons || e.pointerType !== 'mouse') h.move(e.pointerId, ...pos(e)); });
        const up = e => h.up(e.pointerId, ...pos(e)); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
        c.style.touchAction = 'none';
      }
    },
    load(key, def) { try { const s = isWx ? wx.getStorageSync(key) : localStorage.getItem(key); if (!s) return def; return typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return def; } },
    save(key, obj) { try { const s = JSON.stringify(obj); if (isWx) wx.setStorageSync(key, s); else localStorage.setItem(key, s); return true; } catch (e) { return false; } },
    audioContext(sampleRate) {
      if (isWx) return wx.createWebAudioContext();
      const C = window.AudioContext || window.webkitAudioContext; try { return new C({ sampleRate }); } catch (e) { return new C(); }
    },
    vibrate(long) { if (isWx) { long ? wx.vibrateLong && wx.vibrateLong() : wx.vibrateShort && wx.vibrateShort({ type: 'light' }); } else if (navigator.vibrate) navigator.vibrate(long ? 60 : 15); },
    log(...a) { console.log(...a); }
  };
  return P;
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Platform = Platform;
