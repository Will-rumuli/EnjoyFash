'use strict';
// ui.js — cinematic HUD/menu toolkit: Canvas2D → one texture composited over the 3D view (WeChat compatible).
// Visual language: restrained dark glass, hairline borders, wide-tracked small caps, one warm accent. Logical height 720.
const UI = (() => {
  const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Helvetica Neue",Arial,sans-serif';
  const C = { glass: 'rgba(8,22,36,.58)', glassHi: 'rgba(20,50,74,.7)', solid: '#10283e', line: 'rgba(255,255,255,.18)', lineHi: 'rgba(255,255,255,.45)', text: '#f2f7fa', dim: 'rgba(226,238,246,.72)', faint: 'rgba(226,238,246,.45)',
    accent: '#e8c98a', accentD: '#c9a35a', teal: '#5fd0e6', good: '#58c9a0', bad: '#e0766a', ink: '#0c2438' };
  let canvas, ctx, tex, W = 1280, H = 720, k = 1, cssK = 1, regions = [], active = {}, dirty = true;
  const U = { C, get W() { return W; }, get H() { return H; }, get ctx() { return ctx; }, get tex() { return tex; } };

  // 注意：UI 走“原样采样”的直通着色器（见 main.js 的 uiMat），因此纹理必须是 NoColorSpace，
  // 否则真机 WebGL1 下会被二次 gamma 编码，导致整屏泛白、文字发灰看不清。
  U.init = (screen, maxTex) => { canvas = Platform.createCanvas(16, 16); ctx = canvas.getContext('2d'); tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; U.resize(screen, null, maxTex); };
  // logical height is 720; on narrower-than-16:9 screens (tablets) the logical width stays ≥1152 and the height grows instead
  U.resize = (screen, buffer, maxTex) => {
    const asp = screen.w / screen.h; W = Math.max(1152, Math.round(720 * asp)); H = Math.round(W / asp); cssK = screen.w / W;
    // UI 纹理分辨率对齐屏幕物理像素（不跟随 3D 自适应降分辨率，否则低帧时文字会一起变糊）
    let ph = Math.round(screen.h * (screen.dpr || 2));
    if (ph > 1440) ph = 1440;
    const cap = Math.min(maxTex || 4096, 2880);
    k = ph / H; let cw = Math.round(W * k); if (cw > cap) { k = cap / W; cw = Math.round(cap); ph = Math.round(H * k); }
    // 尺寸没变就只更新纹理标记，不重设画布、更不 dispose 纹理：dispose 会让 UI 叠层在重新上传前短暂消失，表现就是闪一下
    if (canvas.width !== cw || canvas.height !== ph) { canvas.width = cw; canvas.height = ph; }
    tex.needsUpdate = true; dirty = true;
    // 微信右上角胶囊区域：把顶部 UI 让开，避免被系统按钮遮挡；再叠加安全区兜底（刘海/挖孔/手势条）
    U.safeR = 0; U.safeT = 0; U.safeW = 0; U.safeB = 0; U.safeL = 0;
    const mr = Platform.menuRect && Platform.menuRect();
    if (mr && mr.width > 0) {
      U.safeW = (mr.width + 16) / cssK;
      U.safeR = (screen.w - mr.left) / cssK + 10;
      U.safeT = mr.bottom / cssK + 12;
    }
    try {
      if (Platform.isWx && wx.getWindowInfo) {
        const wi = wx.getWindowInfo(), sa = wi && wi.safeArea;
        if (sa) {
          U.safeB = Math.max(U.safeB, (screen.h - sa.bottom) / cssK + 6);
          if (sa.top > 0) U.safeT = Math.max(U.safeT, sa.top / cssK + 10);
          if (sa.right != null && sa.right < screen.w) U.safeR = Math.max(U.safeR, (screen.w - sa.right) / cssK + 6);
          if (sa.left > 0) U.safeL = sa.left / cssK + 10;
        }
      }
    } catch (e) { }
  };
  U.dirty = () => { dirty = true; };
  U.begin = () => { ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, W, H); regions = []; ctx.textBaseline = 'middle'; ctx.globalAlpha = 1; };
  U.end = () => { tex.needsUpdate = true; dirty = false; };
  U.isDirty = () => dirty;

  const toL = (x, y) => [x / cssK, y / cssK];
  U.down = (id, x, y) => { const [lx, ly] = toL(x, y); for (let i = regions.length - 1; i >= 0; i--) { const r = regions[i]; if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) { active[id] = { r, sx: lx, sy: ly, moved: false }; r.down && r.down(lx, ly); dirty = true; return true; } } return false; };
  U.move = (id, x, y) => { const a = active[id]; if (!a) return; const [lx, ly] = toL(x, y); if (Math.abs(lx - a.sx) + Math.abs(ly - a.sy) > 10) a.moved = true; a.r.move && a.r.move(lx, ly, lx - a.sx, ly - a.sy); dirty = true; };
  U.up = (id, x, y) => { const a = active[id]; if (!a) return; delete active[id]; const [lx, ly] = toL(x, y); a.r.up && a.r.up(lx, ly); if (a.r.tap && !a.moved && lx >= a.r.x && lx <= a.r.x + a.r.w && ly >= a.r.y && ly <= a.r.y + a.r.h) a.r.tap(lx, ly); dirty = true; };
  U.region = (x, y, w, h, h_) => { regions.push(Object.assign({ x, y, w, h }, h_)); };
  U.block = () => U.region(0, 0, W, H, {});
  U.pressed = (id) => { for (const a of Object.values(active)) if (a.r.__id === id) return true; return false; };

  const font = (size, weight = '600') => `${weight} ${size}px ${FONT}`;
  // 只在字体真的不同时才赋值：Canvas2D 每次赋值 ctx.font 都要解析字体串，列表滚动时调用量很大。
  // 用 ctx.font 读回当前值（会受 save/restore 影响），比自己缓存更安全。
  const setFont = f => { if (ctx.font !== f) ctx.font = f; };
  // 小号文字统一放大一档（金币/钻石数值、道具说明等），大标题保持原尺寸，避免版面溢出
  const fs = s => s < 20 ? Math.round(s * 1.12) : s;
  U.rr = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
  U.fillRR = (x, y, w, h, r, fill, stroke, lw = 1.5) => { U.rr(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
  U.vgrad = (y, h, a, b) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  // text with optional letter tracking (ls, px); manual per-glyph so it works without ctx.letterSpacing
  U.text = (s, x, y, o = {}) => {
    const wt = o.weight === '800' || o.weight === '900' ? '700' : (o.weight || '500'), raw = o.size || 24;
    setFont(font(fs(raw), wt)); ctx.textBaseline = o.base || 'middle'; const al = o.align || 'left', ls = o.ls || 0;
    let cx = x; if (ls) { let w = 0; for (const ch of s) w += ctx.measureText(ch).width + ls; w -= ls; cx = al === 'center' ? x - w / 2 : al === 'right' ? x - w : x; }
    const pass = (fn) => { if (ls) { ctx.textAlign = 'left'; let px = cx; for (const ch of s) { fn(ch, px, y); px += ctx.measureText(ch).width + ls; } } else { ctx.textAlign = al; fn(s, x, y); } };
    if (o.shadow !== false && (o.shadow || raw >= 30)) { ctx.fillStyle = 'rgba(0,12,24,.35)'; pass((t, px, py) => ctx.fillText(t, px, py + 2)); }
    // 描边（调用方传入 stroke/sw）：叠在 3D 画面上时保证文字轮廓清晰
    if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.sw || 4; ctx.lineJoin = 'round'; pass((t, px, py) => ctx.strokeText(t, px, py)); }
    ctx.fillStyle = o.color || C.text; pass((t, px, py) => ctx.fillText(t, px, py));
  };  U.measure = (s, size, weight) => { setFont(font(fs(size), weight)); return ctx.measureText(s).width; };
  U.wrap = (s, x, y, maxW, lh, size, color) => { let line = '', yy = y; for (const ch of s) { const t = line + ch; if (U.measure(t, size, '400') > maxW) { U.text(line, x, yy, { size, color, weight: '400' }); line = ch; yy += lh; } else line = t; } if (line) U.text(line, x, yy, { size, color, weight: '400' }); return yy + lh; };

  // glass panel: dark translucent gradient, hairline border, soft top sheen
  // dark frosted-glass panel: deep navy gradient, hairline border, faint top sheen
  U.panel = (x, y, w, h, o = {}) => {
    const r = o.r || 22;
    // 用一层偏移的深色圆角代替 shadowBlur：Canvas 阴影模糊是界面滑动时最贵的操作之一
    U.rr(x, y + 12, w, h, r); ctx.fillStyle = 'rgba(0,8,18,.28)'; ctx.fill();
    U.rr(x, y, w, h, r); ctx.fillStyle = U.vgrad(y, h, o.top || 'rgba(22,44,66,.94)', o.bot || 'rgba(9,22,36,.96)'); ctx.fill();
    ctx.fillStyle = U.vgrad(y, 90, 'rgba(255,255,255,.07)', 'rgba(255,255,255,0)'); ctx.fill();
    U.rr(x, y, w, h, r); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1.2; ctx.stroke();
  };
  // panel title: small-caps style heading with a thin accent rule (replaces the old ribbon)
  U.ribbon = (cx, y, label) => { U.text(label, cx, y + 54, { size: 26, weight: '600', ls: 6, align: 'center' }); ctx.fillStyle = C.accent; ctx.fillRect(cx - 14, y + 74, 28, 2); };
  U.card = (x, y, w, h, sel, r = 14) => { U.rr(x, y, w, h, r); ctx.fillStyle = sel ? 'rgba(95,208,230,.14)' : 'rgba(255,255,255,.055)'; ctx.fill(); U.rr(x, y, w, h, r); ctx.strokeStyle = sel ? 'rgba(112,214,236,.95)' : 'rgba(255,255,255,.14)'; ctx.lineWidth = sel ? 1.8 : 1; ctx.stroke(); };  U.hair = (x1, y1, x2, y2, col) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = col || C.line; ctx.lineWidth = 1; ctx.stroke(); };
  // buttons: soft gradient face, thin inner highlight, gentle drop shadow. primary = warm cream-gold with dark label (as in the design reference)
  const STY = { primary: ['#ffe39a', '#f2b857', '#3a2a10', 'rgba(255,255,255,.7)'], blue: ['rgba(80,200,226,.34)', 'rgba(50,150,190,.26)', '#ffffff', 'rgba(130,222,240,.9)'], good: ['#58c9a0', '#2f9c7c', '#ffffff', 'rgba(190,255,230,.55)'], danger: ['#e0766a', '#b04a42', '#ffffff', 'rgba(255,200,190,.5)'], ghost: ['rgba(255,255,255,.16)', 'rgba(255,255,255,.07)', '#ffffff', 'rgba(255,255,255,.4)'], dim: ['rgba(255,255,255,.1)', 'rgba(255,255,255,.04)', 'rgba(255,255,255,.55)', 'rgba(255,255,255,.2)'] };
  const ALIAS = { orange: 'primary', white: 'ghost', green: 'good', red: 'danger', gray: 'dim', active: 'blue' };
  U.button = (x, y, w, h, label, style, tap, o = {}) => {
    const s = STY[ALIAS[style] || style] || STY.ghost, pr = o.id && U.pressed(o.id), r = o.r !== undefined ? o.r : h / 2, oy = pr ? 1.5 : 0;
    U.rr(x, y + oy, w, h, r); ctx.fillStyle = U.vgrad(y, h, s[0], s[1]); ctx.fill();
    ctx.fillStyle = U.vgrad(y + oy, h * .5, 'rgba(255,255,255,.22)', 'rgba(255,255,255,0)'); ctx.fill();
    U.rr(x + .75, y + oy + .75, w - 1.5, h - 1.5, r); ctx.strokeStyle = s[3]; ctx.lineWidth = 1.2; ctx.stroke();
    // 图标 + 文字作为一个整体水平居中，避免“图标贴左边、文字居中”的错位
    if (label || o.art || o.icon) {
      const hasIcon = !!(o.art || o.icon), isz = o.iconSize || (o.art ? h * .62 : h * .5), ls = o.ls === undefined ? 1 : o.ls;
      const size = o.size || Math.min(24, h * .42), gap = hasIcon && label ? Math.max(10, h * .18) : 0;
      const tw = label ? U.measure(label, size, '700') + Math.max(0, label.length - 1) * ls : 0;
      let sx = x + (w - (hasIcon ? isz + gap : 0) - tw) / 2;
      if (hasIcon) { if (o.art) U.art(o.art, sx + isz / 2, y + h / 2 + oy, isz); else U.icon(o.icon, sx + isz / 2, y + h / 2 + oy, isz, s[2]); sx += isz + gap; }
      if (label) U.text(label, sx, y + h / 2 + oy + 1, { size, color: s[2], align: 'left', weight: '700', ls, shadow: false });
    }
    if (tap) U.region(x, y, w, h + 4, { tap: () => tap(), __id: o.id });
  };
  U.circleBtn = (cx, cy, r, icon, style, tap) => { U.button(cx - r, cy - r, r * 2, r * 2, null, style, tap, { icon, iconSize: r * 1.0, r }); };
  // dark glass value pill with a small icon inside (top bar / wallet)
  // quantity picker "‹ 3 ›": minimum 1; tapping the arrows changes the value by 1 (long gestures not needed on touch)
  U.stepper = (x, y, w, val, min, max, set) => {
    const h = 44, arrow = (ax, dir, ok) => { U.fillRR(ax, y, 48, h, 22, 'rgba(10,22,34,.78)', ok ? 'rgba(232,207,142,.8)' : 'rgba(255,255,255,.25)', 1.6); ctx.beginPath(); ctx.moveTo(ax + 24 + dir * -5, y + h / 2 - 9); ctx.lineTo(ax + 24 + dir * 5, y + h / 2); ctx.lineTo(ax + 24 + dir * -5, y + h / 2 + 9); ctx.strokeStyle = ok ? '#e8cf8e' : '#5a6772'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); U.region(ax - 4, y - 4, 56, h + 8, { tap: () => { if (ok) { set(Math.max(min, Math.min(max, val + dir))); } } }); };
    arrow(x, -1, val > min); arrow(x + w - 48, 1, val < max); U.text(String(val), x + w / 2, y + h / 2 + 1, { size: 26, align: 'center', weight: '700' });
  };
  // 胶囊宽度跟随内容：图标、数值、加号之间保留固定间距，数值再长也只会把外框撑宽
  const PACC = { coin: '#ffd36b', gem: '#7fe3ff', bolt: '#ffe28a' };
  U.pillWidth = (text, o = {}) => {
    const h = o.h || 54, pad = h * .22, is = h * .72, gap = h * .14;
    return Math.ceil(pad + is + gap + U.measure(text, o.size || 27, '800') + (o.plus ? h * .54 + gap * .8 : 0) + pad);
  };
  U.pill = (x, y, w, h, art, text, o = {}) => {
    const pad = h * .22, is = h * .72, gap = h * .14, acc = PACC[art] || '#ffe28a';
    w = Math.max(w || 0, U.pillWidth(text, Object.assign({ h }, o)));
    const gr = ctx.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(10,26,42,.92)'); gr.addColorStop(1, 'rgba(6,18,30,.74)'); ctx.fillStyle = gr; UI.rr(x, y, w, h, h / 2); ctx.fill();
    ctx.save(); ctx.globalAlpha = .55; ctx.strokeStyle = acc; ctx.lineWidth = 2; UI.rr(x, y, w, h, h / 2); ctx.stroke(); ctx.restore();
    U.art(art, x + pad + is / 2, y + h / 2, is);
    U.text(text, x + pad + is + gap, y + h / 2 + 1, { size: o.size || 27, weight: '800', color: o.color || (art === 'coin' ? '#ffe6a3' : art === 'gem' ? '#c9f4ff' : '#fff'), shadow: false });
    if (o.plus) { const pr = h * .27, px = x + w - pad - pr; ctx.beginPath(); ctx.arc(px, y + h / 2, pr, 0, 6.3); ctx.fillStyle = acc; ctx.globalAlpha = .18; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = acc; ctx.lineWidth = 2; ctx.stroke(); U.icon('plus', px, y + h / 2, h * .3, acc); if (o.onPlus) U.region(x, y, w, h, { tap: o.onPlus }); }
    return w;
  };  // coloured vector art (see art.js), cached per name
  U.art = (name, cx, cy, s) => { const c = Art.get(name); ctx.drawImage(c, cx - s / 2, cy - s / 2, s, s); };
  U.logo = (cx, cy, scale = 1) => { const c = Art.logo(); ctx.drawImage(c, cx - 280 * scale, cy - 75 * scale, 560 * scale, 150 * scale); };
  // ---- line icons (stroke only) drawn in a 40×40 box centred on cx,cy ----
  U.icon = (name, cx, cy, s, color) => {
    ctx.save(); ctx.translate(cx, cy); const u = s / 40; ctx.scale(u, u); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; const col = color || C.text; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.6 / Math.max(.6, u * .75);
    const st = () => ctx.stroke(), fl = () => ctx.fill(), arc = (x, y, r, a = 0, b = 6.3) => { ctx.beginPath(); ctx.arc(x, y, r, a, b); };
    const I = {
      coin() { arc(0, 0, 16); st(); arc(0, 0, 10.5); ctx.globalAlpha *= .5; st(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 5); st(); },
      gem() { ctx.beginPath(); ctx.moveTo(-15, -5); ctx.lineTo(-8, -15); ctx.lineTo(8, -15); ctx.lineTo(15, -5); ctx.lineTo(0, 16); ctx.closePath(); st(); ctx.beginPath(); ctx.moveTo(-15, -5); ctx.lineTo(15, -5); ctx.moveTo(-5, -5); ctx.lineTo(0, 16); ctx.moveTo(5, -5); ctx.lineTo(0, 16); ctx.moveTo(-8, -15); ctx.lineTo(-5, -5); ctx.moveTo(8, -15); ctx.lineTo(5, -5); st(); },
      bolt() { ctx.beginPath(); ctx.moveTo(5, -17); ctx.lineTo(-10, 3); ctx.lineTo(-1, 3); ctx.lineTo(-5, 17); ctx.lineTo(11, -4); ctx.lineTo(2, -4); ctx.closePath(); st(); },
      clock() { arc(0, 0, 16); st(); ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, 0); ctx.lineTo(7, 4); st(); },
      fish() { ctx.beginPath(); ctx.moveTo(-17, 0); ctx.quadraticCurveTo(-3, -15, 12, 0); ctx.quadraticCurveTo(-3, 15, -17, 0); ctx.moveTo(12, 0); ctx.lineTo(21, -9); ctx.lineTo(21, 9); ctx.closePath(); st(); arc(-9, -2, 1.8); fl(); },
      bag() { ctx.beginPath(); U.rr(-14, -7, 28, 24, 4); st(); ctx.beginPath(); ctx.moveTo(-8, -7); ctx.quadraticCurveTo(-8, -17, 0, -17); ctx.quadraticCurveTo(8, -17, 8, -7); st(); ctx.beginPath(); ctx.moveTo(-14, 3); ctx.lineTo(14, 3); st(); },
      shop() { ctx.beginPath(); ctx.moveTo(-15, -4); ctx.lineTo(-11, -15); ctx.lineTo(11, -15); ctx.lineTo(15, -4); ctx.closePath(); st(); ctx.beginPath(); U.rr(-12, -4, 24, 20, 2); st(); ctx.beginPath(); U.rr(-4, 4, 8, 12, 1); st(); },
      book() { ctx.beginPath(); U.rr(-13, -16, 26, 32, 3); st(); ctx.beginPath(); ctx.moveTo(-7, -16); ctx.lineTo(-7, 16); ctx.moveTo(-1, -6); ctx.lineTo(7, -6); ctx.moveTo(-1, 0); ctx.lineTo(7, 0); st(); },
      sound() { ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(-6, -6); ctx.lineTo(4, -14); ctx.lineTo(4, 14); ctx.lineTo(-6, 6); ctx.lineTo(-14, 6); ctx.closePath(); st(); arc(6, 0, 8, -1, 1); st(); arc(6, 0, 14, -1, 1); st(); },
      mute() { I.sound(); ctx.beginPath(); ctx.moveTo(-15, -15); ctx.lineTo(15, 15); ctx.strokeStyle = C.bad; st(); },
      gear() { arc(0, 0, 6); st(); ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11); ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16); } st(); arc(0, 0, 12); st(); },
      back() { ctx.beginPath(); ctx.moveTo(8, -14); ctx.lineTo(-8, 0); ctx.lineTo(8, 14); st(); },
      close() { ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(10, 10); ctx.moveTo(10, -10); ctx.lineTo(-10, 10); st(); },
      pause() { ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(-6, 12); ctx.moveTo(6, -12); ctx.lineTo(6, 12); st(); },
      lock() { ctx.beginPath(); U.rr(-11, -2, 22, 17, 3); st(); ctx.beginPath(); ctx.arc(0, -4, 7, Math.PI, 0); st(); },
      star() { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566, b = a + .6283; ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); ctx.lineTo(Math.cos(b) * 6.5, Math.sin(b) * 6.5); } ctx.closePath(); fl(); },
      sun() { arc(0, 0, 8); st(); ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); } st(); },
      cloud() { ctx.beginPath(); ctx.moveTo(-13, 9); ctx.quadraticCurveTo(-18, 9, -16, 2); ctx.quadraticCurveTo(-14, -3, -9, -2); ctx.quadraticCurveTo(-8, -12, 1, -11); ctx.quadraticCurveTo(10, -12, 11, -3); ctx.quadraticCurveTo(18, -3, 16, 4); ctx.quadraticCurveTo(15, 9, 10, 9); ctx.closePath(); st(); },
      rain() { ctx.translate(0, -4); I.cloud(); ctx.translate(0, 4); for (const x of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(x + 1, 13); ctx.lineTo(x - 2, 19); st(); } },
      wind() { ctx.beginPath(); ctx.moveTo(-16, -6); ctx.lineTo(7, -6); ctx.arc(7, -11, 5, Math.PI / 2, -Math.PI * 1.1, true); st(); ctx.beginPath(); ctx.moveTo(-16, 5); ctx.lineTo(11, 5); ctx.arc(11, 10, 5, -Math.PI / 2, Math.PI * 1.1); st(); },
      basket() { ctx.beginPath(); ctx.moveTo(-16, -4); ctx.lineTo(16, -4); ctx.lineTo(12, 15); ctx.lineTo(-12, 15); ctx.closePath(); st(); ctx.beginPath(); ctx.arc(0, -4, 16, Math.PI, 0); st(); ctx.beginPath(); ctx.moveTo(-14, 4); ctx.lineTo(14, 4); st(); },
      rod() { ctx.beginPath(); ctx.moveTo(-17, 17); ctx.quadraticCurveTo(0, -3, 16, -16); st(); ctx.beginPath(); ctx.moveTo(16, -16); ctx.lineTo(16, 5); ctx.lineWidth = 1.4; st(); arc(16, 8, 3); st(); },
      hook() { ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 6); ctx.arc(-7, 6, 7, 0, Math.PI * .9); st(); arc(0, -16, 2.6); st(); },
      worm() { ctx.beginPath(); ctx.moveTo(-15, 8); ctx.bezierCurveTo(-12, -12, -2, 14, 4, -4); ctx.bezierCurveTo(8, -14, 14, -2, 15, 6); st(); },
      hourglass() { ctx.beginPath(); ctx.moveTo(-10, -15); ctx.lineTo(10, -15); ctx.lineTo(2, 0); ctx.lineTo(10, 15); ctx.lineTo(-10, 15); ctx.lineTo(-2, 0); ctx.closePath(); st(); },
      potion() { ctx.beginPath(); ctx.moveTo(-4, -15); ctx.lineTo(4, -15); ctx.lineTo(4, -5); ctx.lineTo(13, 10); ctx.quadraticCurveTo(14, 16, 8, 16); ctx.lineTo(-8, 16); ctx.quadraticCurveTo(-14, 16, -13, 10); ctx.lineTo(-4, -5); ctx.closePath(); st(); },
      plus() { ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); st(); },
      check() { ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-3, 8); ctx.lineTo(11, -9); st(); },
      mouse() { ctx.beginPath(); ctx.ellipse(0, 3, 13, 9, 0, 0, 6.3); st(); arc(-9, -7, 5); st(); arc(0, -8, 5); st(); }
    };
    (I[name] || I.star)(); ctx.restore();
  };
  U.stars = (x, y, n, size = 16, col) => { for (let i = 0; i < n; i++) U.icon('star', x + i * size * 1.1, y, size, col || C.accent); };
  U.image = (cv, x, y, w, h, alpha = 1) => { if (alpha !== 1) ctx.globalAlpha = alpha; ctx.drawImage(cv, x, y, w, h); ctx.globalAlpha = 1; };
  U.toast = [];
  U.pushToast = (msg, color) => { U.toast.push({ msg, t: 0, color }); if (U.toast.length > 3) U.toast.shift(); dirty = true; };
  U.drawToasts = (dt) => { for (let i = U.toast.length - 1; i >= 0; i--) { const t = U.toast[i]; t.t += dt; if (t.t > 2.4) U.toast.splice(i, 1); }
    U.toast.forEach((t, i) => { const a = Math.min(1, (2.4 - t.t) * 2, t.t * 6), w = U.measure(t.msg, 22) + 56, y = 150 + i * 50; ctx.globalAlpha = a; U.fillRR(W / 2 - w / 2, y - 20, w, 40, 6, 'rgba(8,16,26,.82)', C.line); U.text(t.msg, W / 2, y, { size: 21, color: t.color || C.text, align: 'center' }); ctx.globalAlpha = 1; }); if (U.toast.length) dirty = true; };
  return U;
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.UI = UI;
