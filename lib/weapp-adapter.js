'use strict';
// weapp-adapter.js — 微信小游戏运行环境的最小浏览器适配层。
// 只补齐 three.js r160 与本游戏真正用到的 window / document / canvas / raf / performance，
// 不做多余模拟（多余的 DOM 伪装反而会让 three 走进浏览器专用分支）。
(function () {
  if (typeof wx === 'undefined' || typeof wx.createCanvas !== 'function') return;
  const g = (typeof GameGlobal !== 'undefined') ? GameGlobal : globalThis;

  if (!g.window) g.window = g;
  if (!g.self) g.self = g;
  if (!g.performance) g.performance = { now: function () { return Date.now(); } };
  if (!g.navigator) g.navigator = { userAgent: 'wechat-minigame', platform: 'wechat' };

  // 微信小游戏实际提供的是 WebGL2 上下文（GL ES 3.0），但运行时没有暴露
  // WebGL2RenderingContext 全局构造器。three.js 用 “全局存在 && gl.constructor.name”
  // 判断是否 WebGL2，缺了这个全局会被误判为 WebGL1，导致 InstancedMesh、
  // PBR 着色器（dFdx）和半浮点渲染目标全部失效。这里补一个同名构造器占位。
  if (typeof g.WebGL2RenderingContext === 'undefined') {
    g.WebGL2RenderingContext = function WebGL2RenderingContext() { };
  }

  // three.js 在 WebGL1 且不支持 EXT_sRGB 时，会用 ImageUtils.sRGBToLinear 在 CPU 上把
  // CanvasTexture 转成线性空间；而它只在 image instanceof HTMLCanvasElement 时才执行。
  // 微信小游戏没有这个全局构造器，three 会打印 "Unsupported image type" 并原样返回，
  // 导致所有用 Canvas2D 生成的 3D 贴图被二次 gamma 编码（场景整体泛白、颜色发灰）。
  // 这里补一个鸭子类型构造器，让真正的小游戏 canvas 能通过 instanceof 判断。
  if (typeof g.HTMLCanvasElement === 'undefined') {
    function HTMLCanvasElement() { }
    try {
      Object.defineProperty(HTMLCanvasElement, Symbol.hasInstance, {
        value: function (o) {
          return !!(o && typeof o === 'object' && typeof o.getContext === 'function' && typeof o.width === 'number' && typeof o.height === 'number');
        }
      });
    } catch (e) { }
    g.HTMLCanvasElement = HTMLCanvasElement;
  }

  function patchCanvas(c) {
    if (!c) return c;
    try { if (!c.addEventListener) c.addEventListener = function () { }; } catch (e) { }
    try { if (!c.removeEventListener) c.removeEventListener = function () { }; } catch (e) { }
    try { if (!c.style) c.style = {}; } catch (e) { }
    // three.js 判断 WebGL2 的条件是 “全局存在 && gl.constructor.name === 'WebGL2RenderingContext'”。
    // 微信真机的 GL 上下文是运行时自定义对象，构造名不是这个字符串，会被误判成 WebGL1，
    // 进而导致 InstancedMesh（树木/植被/木板）不渲染、半浮点渲染目标被禁用（画面泛白）。
    // 这里只在上下文确实具备 WebGL2 能力时，补上正确的构造名；真正的 WebGL1 上下文保持原样。
    try {
      if (!c.__ctxPatched && typeof c.getContext === 'function') {
        c.__ctxPatched = true;
        const origGetContext = c.getContext.bind(c);
        c.getContext = function (type, attrs) {
          const ctx = origGetContext(type, attrs);
          try {
            // 只有真正具备 WebGL2 核心能力（GL ES 3.0）时才补构造名，避免把 WebGL1 伪造成 WebGL2
            const gl2 = ctx && typeof ctx.texStorage2D === 'function' && typeof ctx.createVertexArray === 'function' && typeof ctx.drawBuffers === 'function';
            if (gl2) {
              const Fake = g.WebGL2RenderingContext;
              let ok = false;
              try {
                Object.defineProperty(ctx, 'constructor', { value: Fake, configurable: true });
                ok = !!(ctx.constructor && ctx.constructor.name === 'WebGL2RenderingContext');
              } catch (e) { }
              if (!ok) {
                // 部分真机上下文对象不可写：用 Proxy 兜住 constructor 与方法 this 绑定
                try {
                  const bound = new Map();
                  const w = new Proxy(ctx, {
                    get(t, p) {
                      if (p === 'constructor') return Fake;
                      const v = t[p];
                      if (typeof v === 'function') { let f = bound.get(p); if (!f) { f = v.bind(t); bound.set(p, f); } return f; }
                      return v;
                    },
                    set(t, p, v) { t[p] = v; return true; }
                  });
                  try { console.log('[Adapter] WebGL2 context wrapped by Proxy'); } catch (e) { }
                  return w;
                } catch (e) { }
              } else {
                try { console.log('[Adapter] WebGL2 context name patched'); } catch (e) { }
              }
            } else if (ctx && /webgl/i.test(String(type))) {
              try { console.log('[Adapter] WebGL1 context ctor=' + (ctx.constructor && ctx.constructor.name) + ' ts2d=' + (typeof ctx.texStorage2D === 'function')); } catch (e) { }
            }
          } catch (e) { }
          return ctx;
        };
      }
    } catch (e) { }
    return c;
  }

  // 第一次 wx.createCanvas() 创建的是上屏 canvas，必须由这里首先调用。
  const screenCanvas = patchCanvas(wx.createCanvas());
  g.canvas = screenCanvas;

  // three.js 内部用 document.createElementNS('...','canvas') 创建临时画布
  function createElement(tag) {
    if (tag === 'canvas') return patchCanvas(wx.createCanvas());
    if (tag === 'img') {
      const img = wx.createImage();
      if (!img.addEventListener) {
        img.addEventListener = function (type, fn) {
          if (type === 'load') img.onload = fn;
          else if (type === 'error') img.onerror = fn;
        };
        img.removeEventListener = function () { };
      }
      return img;
    }
    return {};
  }

  if (!g.document) {
    g.document = {
      createElementNS: function (ns, tag) { return createElement(tag); },
      createElement: function (tag) { return createElement(tag); },
      addEventListener: function () { },
      removeEventListener: function () { },
      body: { appendChild: function () { }, style: {} }
    };
  }

  try {
    if (typeof g.requestAnimationFrame !== 'function') {
      g.requestAnimationFrame = function (cb) { return screenCanvas.requestAnimationFrame(cb); };
    }
    if (typeof g.cancelAnimationFrame !== 'function') {
      g.cancelAnimationFrame = function (id) { if (screenCanvas.cancelAnimationFrame) screenCanvas.cancelAnimationFrame(id); };
    }
  } catch (e) { }

  // 把小游戏运行时的错误显式打到控制台，便于开发者工具/真机定位
  try {
    if (wx.onError) wx.onError(function (e) { console.error('[wx.onError]', (e && (e.message || e.stack)) || e); });
    if (wx.onUnhandledRejection) wx.onUnhandledRejection(function (r) {
      const reason = r && r.reason;
      console.error('[wx.onUnhandledRejection]', (reason && (reason.stack || reason.message)) || reason || r);
    });
  } catch (e) { }
})();
