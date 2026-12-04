'use strict';
// platform.js — the ONLY file that knows whether we run in a browser or inside WeChat (wx).
// Everything else talks to Platform.*, so porting = swapping this file (and loading weapp-adapter in game.js).
const Platform = (() => {
  const isWx = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
  let isDevtools = false; try { isDevtools = isWx && !!wx.getSystemInfoSync && wx.getSystemInfoSync().platform === 'devtools'; } catch (e) { }
  let main = null, touchH = null;
  const P = {
    isWx, isDevtools,
    mainCanvas() { if (!main) main = isWx ? (typeof canvas !== 'undefined' ? canvas : wx.createCanvas()) : document.getElementById('c'); return main; },   // wx: the screen canvas (weapp-adapter's global canvas, else the first createCanvas)
    createCanvas(w, h) { const c = isWx ? wx.createCanvas() : document.createElement('canvas'); c.width = w; c.height = h; return c; },
    screen() {
      if (isWx) { const s = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()); return { w: s.windowWidth, h: s.windowHeight, dpr: Math.min(s.pixelRatio || 2, 3) }; }
      return { w: innerWidth, h: innerHeight, dpr: Math.min(devicePixelRatio || 1, 2) };
    },
    menuRect() { try { return (isWx && wx.getMenuButtonBoundingClientRect) ? wx.getMenuButtonBoundingClientRect() : null; } catch (e) { return null; } },
    onResize(cb) { if (isWx) wx.onWindowResize && wx.onWindowResize(cb); else addEventListener('resize', cb); },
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
    save(key, obj) { try { const s = JSON.stringify(obj); if (isWx) wx.setStorageSync(key, s); else localStorage.setItem(key, s); } catch (e) { } },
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
