'use strict';
// ui.js — cinematic HUD/menu toolkit: Canvas2D → one texture composited over the 3D view (WeChat compatible).
// Visual language: bright sky-blue glass, hairline borders, wide-tracked small caps, one deep-sea accent. Logical height 720.
const UI = (() => {
  const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Helvetica Neue",Arial,sans-serif';
  // 「潮汐」设计系统（亮色版）：清爽天蓝底 + 深海青主色 + 青瓷成功态 + 珊瑚红警示 + 天青辅助
  const C = {
    // 底色 / 玻璃：浅色主调，保证审核要求的「明亮清晰」
    n0: '#eef7fd', n1: '#e2f1fb', n2: '#d3e9f8', n3: '#bfdff4',
    glass: 'rgba(255,255,255,.9)', glassHi: 'rgba(255,255,255,.7)', solid: '#f7fcff',
    line: 'rgba(12,52,78,.16)', lineHi: 'rgba(12,52,78,.34)',
    // 文字三级：深蓝墨色（浅底上对比强）
    text: '#10324a', dim: 'rgba(16,50,74,.8)', faint: 'rgba(16,50,74,.68)',
    // 语义色：深海青做强调（替代原橙金），其余同色系加深，浅底上依然醒目
    fire: '#0b6b90', fire2: '#4cc1e6', jade: '#0fa88c', coral: '#e04b3d', sky: '#1787c9', violet: '#7357c8',
    // 旧 key 保留为别名，避免散落在各面板里的老调用失效
    accent: '#0b6b90', accentD: '#08506b', teal: '#1787c9', good: '#0fa88c', bad: '#e04b3d', ink: '#0c2438'
  };
  // 6 级字阶（逻辑 px，基准高 720）。整体放大一档：最小 17，真机上清晰可读
  const SIZE = { display: 54, title: 36, head: 27, body: 23, label: 19, cap: 17 };
  let canvas, ctx, tex, W = 1280, H = 720, k = 1, cssK = 1, regions = [], active = {}, dirty = true, sharedOv = null;
  const U = { C, SIZE, get W() { return W; }, get H() { return H; }, get ctx() { return ctx; }, get tex() { return tex; }, get canvas() { return canvas; } };

  // 注意：UI 走“原样采样”的直通着色器（见 main.js 的 uiMat），因此纹理必须是 NoColorSpace，
  // 否则真机 WebGL1 下会被二次 gamma 编码，导致整屏泛白、文字发灰看不清。
  U.init = (screen, buffer, maxTex) => { canvas = Platform.createCanvas(16, 16); ctx = canvas.getContext('2d'); tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; U.resize(screen, buffer, maxTex); };
  // logical height is 720; on narrower-than-16:9 screens (tablets) the logical width stays ≥1152 and the height grows instead
  U.resize = (screen, buffer, maxTex) => {
    const asp = screen.w / screen.h; W = Math.max(1152, Math.round(720 * asp)); H = Math.round(W / asp); cssK = screen.w / W;
    // UI 纹理分辨率对齐「实际绘制缓冲」（而不是屏幕 dpr）：3D 已把像素比收到 2 倍，
    // 再按 3 倍画 UI 只会让每次重绘/上传多出近一倍的像素（真机卡顿大头）。
    let ph = buffer ? Math.round(buffer.y || 0) : 0;
    if (!ph) ph = Math.round(screen.h * (screen.dpr || 2));
    // UI 纹理上限 1440：逻辑高度 720 → 2 倍，文字笔画锐利（审核看的就是截图清晰度）
    if (ph > 1440) ph = 1440;
    const cap = Math.min(maxTex || 4096, 2880);
    k = ph / H; let cw = Math.round(W * k); if (cw > cap) { k = cap / W; cw = Math.round(cap); ph = Math.round(H * k); }
    // 尺寸没变就只更新纹理标记，不重设画布、更不 dispose 纹理：dispose 会让 UI 叠层在重新上传前短暂消失，表现就是闪一下
    if (canvas.width !== cw || canvas.height !== ph) { tex.dispose(); canvas.width = cw; canvas.height = ph; }
    tex.needsUpdate = true; dirty = true;
    // 微信右上角胶囊区域：把顶部 UI 让开，避免被系统按钮遮挡；再叠加安全区兜底（刘海/挖孔/手势条）
    U.safeR = 0; U.safeT = 0; U.safeW = 0; U.safeB = 0; U.safeL = 0; U.gameButtonW = 0;
    // 胶囊左边还有一枚「游戏圈」小图标：它不在 getMenuButtonBoundingClientRect 的返回值里，
    // 只按胶囊留白时右上角的药丸/按钮会被它压住（iPhone 上尤其明显），这里额外多留一段
    const GAMEPAD = 48;
    const mr = Platform.menuRect && Platform.menuRect();
    if (mr && mr.width > 0) {
      U.gameButtonW = ((mr.height || 32) + 8) / cssK;
      U.safeW = (mr.width + 16) / cssK;
      U.safeR = (screen.w - mr.left) / cssK + 10 + GAMEPAD / cssK;
      U.safeT = mr.bottom / cssK + 12;
    } else {
      // 拿不到胶囊信息（开发者工具、部分机型刚启动时）：按微信默认胶囊（约 96×32 CSS + 右边距）预留，
      // 否则 safeR=0，右上角按钮会被系统「返回/更多」盖住，点不到
      U.gameButtonW = 40 / cssK; U.safeW = 96 / cssK; U.safeR = (104 + GAMEPAD) / cssK; U.safeT = 44 / cssK;
    }
    // 胶囊兜底下限：无论上面各来源给出什么值，右上角至少给「游戏圈图标 + 胶囊」留出空间
    U.safeR = Math.max(U.safeR, (104 + GAMEPAD) / cssK);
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
  // 临时换一块画布绘制：用于把不随拖动变化的内容（头像栏、卡片正面）预渲染成位图，之后每帧只贴图
  U.withCtx = (g2, fn) => { const prev = ctx; ctx = g2; try { fn(); } finally { ctx = prev; } };
  U.dirty = () => { dirty = true; };
  // 开放数据域的 sharedCanvas 是「受限 Canvas」：不能 drawImage 进 UI 画布（该画布会被上传成 WebGL 纹理，
  // 真机上平台会拒绝并整块不绘制）。这里只登记需要显示的区域，由 main.js 用独立纹理 quad 叠加显示。
  U.shared = (cv, x, y, w, h) => { sharedOv = cv ? { cv, x, y, w, h } : null; };
  U.getShared = () => sharedOv;
  // sharedCanvas 实际要贴到屏幕上的矩形：整块画布按真实宽高比换算高度并垂直居中，
  // 再用 v0/v1 只显示开放数据域真正画了内容的那一条（上下留黑的部分不显示）。
  // 真机上平台会把 sharedCanvas 强制成屏幕 CSS 尺寸（忽略代码里设的 width/height），
  // 画布宽高比与登记矩形不一致：开放数据域只在画布中间按登记宽高比画一条内容带，
  // 主域这里用同样的公式算出这条带的上下沿，列表就既不变形也不会被裁掉半行。
  U.sharedQuad = () => {
    if (!sharedOv || !sharedOv.cv || sharedOv.cv.width < 2 || sharedOv.cv.height < 2) return null;
    const cw = sharedOv.cv.width, ch = sharedOv.cv.height;
    const qh = sharedOv.w * ch / cw;
    const bandH = Math.min(ch, cw * sharedOv.h / sharedOv.w);   // 内容带的像素高度
    const oy = Math.max(0, (ch - bandH) / 2);
    return { x: sharedOv.x, y: sharedOv.y + (sharedOv.h - qh) / 2, w: sharedOv.w, h: qh, v0: 1 - (oy + bandH) / ch, v1: 1 - oy / ch };
  };
  // 贴图层：把不随交互变化的位图（主界面轮播卡片、指示点）交给 main.js 用独立 quad 叠加显示。
  // 拖动时只改 quad 的位置/缩放/透明度 —— 不重画整块 UI 画布、也不重传整块纹理（真机滑动卡顿的主因）。
  const sprites = [];
  U.sprite = (cv, x, y, w, h, a, top) => { if (cv) sprites.push({ cv, x, y, w, h, a: a === undefined ? 1 : a, top: !!top }); };
  U.sprites = () => sprites;
  U.beginFrame = () => { sprites.length = 0; };
  U.begin = () => { ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, W, H); regions = []; sharedOv = null; ctx.textBaseline = 'middle'; ctx.globalAlpha = 1; };
  U.end = () => { tex.needsUpdate = true; dirty = false; };
  U.isDirty = () => dirty;
  U.resetInput = () => { regions = []; active = {}; dirty = true; };
  // 手指是否正按在 UI 上（滑动中）：主循环据此把 UI 提到 60fps；
  // 标记为 __passive 的区域（如好友榜滚动列表）只转发触摸、不要求重绘 UI 画布。
  U.isActive = () => { for (const id in active) if (active[id] && !active[id].r.__passive) return true; return false; };

  const toL = (x, y) => [x / cssK, y / cssK];
  U.down = (id, x, y) => { const [lx, ly] = toL(x, y); for (let i = regions.length - 1; i >= 0; i--) { const r = regions[i]; if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) { active[id] = { r, sx: lx, sy: ly, moved: false }; r.down && r.down(lx, ly); if (!r.__passive) dirty = true; return true; } } return false; };
  U.move = (id, x, y) => { const a = active[id]; if (!a) return; const [lx, ly] = toL(x, y); if (Math.abs(lx - a.sx) + Math.abs(ly - a.sy) > 10) a.moved = true; a.r.move && a.r.move(lx, ly, lx - a.sx, ly - a.sy); if (!a.r.__passive) dirty = true; };
  U.up = (id, x, y) => { const a = active[id]; if (!a) return; delete active[id]; const [lx, ly] = toL(x, y); a.r.up && a.r.up(lx, ly); if (a.r.tap && !a.moved && lx >= a.r.x && lx <= a.r.x + a.r.w && ly >= a.r.y && ly <= a.r.y + a.r.h) a.r.tap(lx, ly); if (!a.r.__passive) dirty = true; };
  U.region = (x, y, w, h, h_) => { regions.push(Object.assign({ x, y, w, h }, h_)); };
  U.block = () => U.region(0, 0, W, H, {});
  U.pressed = (id) => { for (const a of Object.values(active)) if (a.r.__id === id) return true; return false; };

  const font = (size, weight = '600') => `${weight} ${size}px ${FONT}`;
  // 只在字体真的不同时才赋值：Canvas2D 每次赋值 ctx.font 都要解析字体串，列表滚动时调用量很大。
  // 用 ctx.font 读回当前值（会受 save/restore 影响），比自己缓存更安全。
  const setFont = f => { if (ctx.font !== f) ctx.font = f; };
  // 字号下限 17（设计系统最小字阶）：低于它的历史尺寸一律抬到 17 —— 再小在真机（约 0.18mm/px）上已经看不清
  const fs = s => s < SIZE.cap ? SIZE.cap : Math.round(s);
  U.rr = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
  U.fillRR = (x, y, w, h, r, fill, stroke, lw = 1.5) => { U.rr(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
  U.vgrad = (y, h, a, b) => { const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  // text with optional letter tracking (ls, px); manual per-glyph so it works without ctx.letterSpacing
  // o.ink：按字形墨迹上下居中（数字用 textBaseline:'middle' 会整体偏低，和图标并排时最明显）
  // 度量来源分两级：
  // 1) 正常机型用 actualBoundingBox*（注意必须先切到 alphabetic 再量，否则量到的是半高、补偿算成 0）；
  // 2) 微信 iOS 偶尔把 actualBoundingBox* 返回 0/undefined，这时改为「真实绘一次数字再扫像素」量墨迹——
  //    不依赖任何系统文本度量，Android / iOS 得到的补偿量都和本机字体一致。
  const inkCache = {};
  const inkOf = (s, px, wt) => {
    const key = px + ':' + wt;
    if (inkCache[key] !== undefined) return inkCache[key];
    let off = px * .357;
    try {
      const c = Platform.createCanvas(Math.ceil(px * 2), Math.ceil(px * 2.6)), g2 = c.getContext('2d'), base = Math.round(px * 1.7);
      g2.font = font(px, wt); g2.textBaseline = 'alphabetic'; g2.textAlign = 'left'; g2.fillStyle = '#000';
      g2.fillText('0123456789/×∞', 2, base);
      const im = g2.getImageData(0, 0, c.width, c.height).data;
      let top = c.height, bot = -1;
      for (let yy = 0; yy < c.height; yy++) for (let xx = 0; xx < c.width; xx++) {
        if (im[(yy * c.width + xx) * 4 + 3] > 24) { if (yy < top) top = yy; if (yy > bot) bot = yy; }
      }
      if (bot > top) off = base - (top + bot + 1) / 2;   // 基线到墨迹中点的距离
    } catch (e) { }
    return inkCache[key] = off;
  };
  U.text = (s, x, y, o = {}) => {
    const wt = o.weight === '800' || o.weight === '900' ? '700' : (o.weight || '500'), raw = o.size || 24;
    setFont(font(fs(raw), wt)); const al = o.align || 'left', ls = o.ls || 0;
    let px = fs(raw);
    if (o.ink) {
      ctx.textBaseline = 'alphabetic';
      const m = ctx.measureText(s), asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
      const ok = typeof asc === 'number' && typeof desc === 'number' && asc > px * .3 && asc < px * 1.5 && Math.abs(desc) < px * .5;
      y += ok ? (asc - desc) / 2 : inkOf(s, px, wt);
    } else ctx.textBaseline = o.base || 'middle';
    let cx = x; if (ls) { let w = 0; for (const ch of s) w += ctx.measureText(ch).width + ls; w -= ls; cx = al === 'center' ? x - w / 2 : al === 'right' ? x - w : x; }
    const pass = (fn) => { if (ls) { ctx.textAlign = 'left'; let px = cx; for (const ch of s) { fn(ch, px, y); px += ctx.measureText(ch).width + ls; } } else { ctx.textAlign = al; fn(s, x, y); } };
    if (o.shadow !== false && (o.shadow || raw >= 30)) { ctx.fillStyle = 'rgba(255,255,255,.55)'; pass((t, px, py) => ctx.fillText(t, px, py + 2)); }
    // 描边（调用方传入 stroke/sw）：叠在 3D 画面上时保证文字轮廓清晰
    if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.sw || 4; ctx.lineJoin = 'round'; pass((t, px, py) => ctx.strokeText(t, px, py)); }
    ctx.fillStyle = o.color || C.text; pass((t, px, py) => ctx.fillText(t, px, py));
  };
  // 量宽必须和 U.text 用同一套字重映射（800 → 700），否则预留宽度偏大，胶囊里数字和加号之间会多出一段空隙
  const wtOf = weight => weight === '800' || weight === '900' ? '700' : (weight || '500');
  U.measure = (s, size, weight) => { setFont(font(fs(size), wtOf(weight))); return ctx.measureText(s).width; };
  // 中文折行禁则：闭合标点不能落在行首（否则会出现「。」孤零零掉到第二行），起始标点不能留在行尾
  const NO_HEAD = '，。、；：！？）】》」』”’…·,.;:!?)]}%';
  const NO_TAIL = '（【《「『“‘([{';
  U.wrap = (s, x, y, maxW, lh, size, color) => {
    let line = '', yy = y;
    for (const ch of s) {
      const t = line + ch;
      if (line && U.measure(t, size, '400') > maxW && NO_HEAD.indexOf(ch) < 0) {
        let carry = ch; const last = line[line.length - 1];
        if (NO_TAIL.indexOf(last) >= 0) { carry = last + ch; line = line.slice(0, -1); }
        U.text(line, x, yy, { size, color, weight: '400' }); line = carry; yy += lh;
      } else line = t;
    }
    if (line) U.text(line, x, yy, { size, color, weight: '400' });
    return yy + lh;
  };

  // glass panel: light translucent gradient, hairline border, soft top sheen
  // 亮色玻璃面板：白蓝渐变 + 发丝边 + 顶部一道高光；阴影用偏移色块代替 shadowBlur（滑动时最贵的操作之一）
  U.panel = (x, y, w, h, o = {}) => {
    const r = o.r || 20;
    U.rr(x, y + 12, w, h, r); ctx.fillStyle = 'rgba(6,30,48,.4)'; ctx.fill();
    // 面板本体：中浅湖蓝。比纯白卡片深一档能托住白卡和深色字，又不会像深色遮罩那样把整屏压暗
    U.rr(x, y, w, h, r); ctx.fillStyle = U.vgrad(y, h, o.top || '#a6d7ee', o.bot || '#78b4d7'); ctx.fill();
    ctx.fillStyle = U.vgrad(y, 90, 'rgba(255,255,255,.26)', 'rgba(255,255,255,0)'); ctx.fill();
    U.rr(x, y, w, h, r); ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.lineWidth = 2; ctx.stroke();
    // 顶部中央一道渐隐的冷光高光，让面板有「被海面反光照到」的层次
    const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, 'rgba(120,209,240,0)'); g.addColorStop(.5, 'rgba(120,209,240,.55)'); g.addColorStop(1, 'rgba(120,209,240,0)');
    ctx.fillStyle = g; ctx.fillRect(x + r, y, w - r * 2, 2);
  };
  // panel title: 标题 + 一道短冷光线（原来的 ribbon）
  U.ribbon = (cx, y, label) => { U.text(label, cx, y + 54, { size: SIZE.title, weight: '700', ls: 4, align: 'center' }); ctx.fillStyle = C.fire; ctx.fillRect(cx - 18, y + 80, 36, 2); };
  // 卡片：默认发丝边；选中态用主色描边 + 轻微内发光（不再用天青）
  U.card = (x, y, w, h, sel, r = 14) => { U.rr(x, y, w, h, r); ctx.fillStyle = sel ? '#d4effc' : '#e9f6ff'; ctx.fill(); U.rr(x, y, w, h, r); ctx.strokeStyle = sel ? 'rgba(11,107,144,.95)' : 'rgba(9,44,66,.3)'; ctx.lineWidth = sel ? 2 : 1.4; ctx.stroke(); };
  U.hair = (x1, y1, x2, y2, col) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = col || C.line; ctx.lineWidth = 1; ctx.stroke(); };
  // 面板安全区矩形：避开微信右上角胶囊、刘海与底部手势条，左右各留 16 逻辑 px
  U.panelRect = (maxW = 1180) => {
    const m = 16, l = (U.safeL || 0) + m, t = (U.safeT || 0) + m;
    return { x: l, y: t, w: Math.min(U.W - 2 * m - (U.safeL || 0) - (U.safeR || 0), maxW), h: U.H - t - ((U.safeB || 0) + m) };
  };
  // 鱼线进度条：一根鱼线 + 末端浮漂。统一用于加载、体力、任务进度、图鉴收集率
  // ratio 0~1；o.color 主色（默认渔火）；o.h 整体高度（默认 26）；o.jade 用青瓷色
  U.lineBar = (x, y, w, ratio, o = {}) => {
    const h = o.h || 26, cy = y + h / 2, r = Math.max(0, Math.min(1, ratio || 0)), c1 = o.jade ? '#3fa892' : C.fire2, c2 = o.jade ? C.jade : C.fire;
    ctx.fillStyle = 'rgba(16,50,74,.18)'; ctx.fillRect(x, cy - 1, w, 2);
    const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(x, cy - 1, w * r, 2);
    // 浮漂：上红下白，位置跟着进度走；到 100% 时整枚点亮
    const bx = x + w * r, br = o.bob || h * .42;
    ctx.beginPath(); ctx.ellipse(bx, cy, br * .5, br, 0, 0, 6.3); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = 'rgba(12,52,78,.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.ellipse(bx, cy, br * .5, br, 0, 0, 6.3); ctx.clip();
    ctx.fillStyle = C.coral; ctx.fillRect(bx - br, cy - br, br * 2, br * .84); ctx.fillRect(bx - br, cy + br * .18, br * 2, br);
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(bx, cy - br); ctx.lineTo(bx, cy - br - h * .22); ctx.strokeStyle = 'rgba(16,50,74,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    if (r > .02 && r < 1) { ctx.beginPath(); ctx.arc(bx, cy, br * 1.5, 0, 6.3); ctx.fillStyle = 'rgba(11,107,144,.2)'; ctx.fill(); }
  };
  // buttons: [上色, 下色, 文字色, 描边色, 底部托色(有则画成有厚度的按钮)]
  const STY = { fire: ['#3fb8dd', '#075d82', '#ffffff', 'rgba(255,255,255,.62)', '#053f5a'], jade: ['#7fe2cb', '#3fa892', '#04261f', 'rgba(255,255,255,.5)', '#237463'], blue: ['rgba(23,135,201,.16)', 'rgba(23,135,201,.1)', '#0b5b86', 'rgba(23,135,201,.55)'], good: ['#7fe2cb', '#3fa892', '#04261f', 'rgba(255,255,255,.5)', '#237463'], danger: ['#ff8a7e', '#d24a3e', '#ffffff', 'rgba(255,200,190,.5)', '#8e2a22'], ghost: ['rgba(16,50,74,.08)', 'rgba(16,50,74,.05)', '#10324a', 'rgba(16,50,74,.3)'], dim: ['rgba(16,50,74,.05)', 'rgba(16,50,74,.03)', 'rgba(16,50,74,.5)', 'rgba(16,50,74,.18)'] };
  const ALIAS = { primary: 'fire', orange: 'fire', white: 'ghost', green: 'jade', red: 'danger', gray: 'dim', active: 'blue' };
  U.button = (x, y, w, h, label, style, tap, o = {}) => {
    const s = STY[ALIAS[style] || style] || STY.ghost, pr = o.id && U.pressed(o.id), r = o.r !== undefined ? o.r : 14, lip = o.lip === false ? 0 : (s[4] ? Math.min(6, h * .11) : 0), oy = pr ? lip * .5 : 0;
    if (lip) { U.rr(x, y + lip, w, h, r); ctx.fillStyle = s[4]; ctx.fill(); }   // 底部托色：按钮有厚度，按下时下沉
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
      if (label) U.text(label, sx, y + h / 2 + oy, { size, color: s[2], align: 'left', weight: '700', ls, shadow: false, ink: true });
    }
    if (tap) U.region(x, y, w, h + 4, { tap: () => { if (typeof Sfx !== 'undefined') Sfx.play((ALIAS[style] || style) === 'ghost' || (ALIAS[style] || style) === 'dim' ? 'uiBack' : 'uiTap', { bus: 'ui', send: 0, gain: .5 }); tap(); }, __id: o.id });   // 按钮统一的点按声：返回类（幽灵 / 暗色）用下滑音
  };
  U.circleBtn = (cx, cy, r, icon, style, tap) => { U.button(cx - r, cy - r, r * 2, r * 2, null, style, tap, { icon, iconSize: r * 1.0, r }); };
  // dark glass value pill with a small icon inside (top bar / wallet)
  // quantity picker "‹ 3 ›": minimum 1; tapping the arrows changes the value by 1 (long gestures not needed on touch)
  U.stepper = (x, y, w, val, min, max, set) => {
    const h = 44, arrow = (ax, dir, ok) => { U.fillRR(ax, y, 48, h, 12, 'rgba(255,255,255,.92)', ok ? C.fire : C.line, 1.6); ctx.beginPath(); ctx.moveTo(ax + 24 + dir * -5, y + h / 2 - 9); ctx.lineTo(ax + 24 + dir * 5, y + h / 2); ctx.lineTo(ax + 24 + dir * -5, y + h / 2 + 9); ctx.strokeStyle = ok ? C.fire : C.faint; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); U.region(ax - 4, y - 4, 56, h + 8, { tap: () => { if (ok) { set(Math.max(min, Math.min(max, val + dir))); } } }); };
    arrow(x, -1, val > min); arrow(x + w - 48, 1, val < max); U.text(String(val), x + w / 2, y + h / 2 + 1, { size: SIZE.head, align: 'center', weight: '700' });
  };
  // 胶囊宽度跟随内容：图标与数值之间保留固定间距，数值再长也只会把外框撑宽
  const PACC = { coin: C.fire, gem: C.sky, bolt: C.violet };
  U.pillWidth = (text, o = {}) => {
    const h = o.h || 54, pad = h * .22, is = h * .84, gap = h * .14;
    return Math.ceil(pad + is + gap + U.measure(text, o.size || SIZE.head, '800') + pad);
  };
  U.pill = (x, y, w, h, art, text, o = {}) => {
    const pad = h * .22, is = h * .84, gap = h * .14, acc = PACC[art] || C.fire, size = o.size || SIZE.head;
    // 「图标 + 间距 + 文字」作为一个整体水平居中
    const tw = U.measure(text, size, '800');
    const content = is + gap + tw;
    w = Math.max(w || 0, Math.ceil(pad * 2 + content));
    const gr = ctx.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(249,253,255,.97)'); gr.addColorStop(1, 'rgba(222,240,250,.94)'); ctx.fillStyle = gr; UI.rr(x, y, w, h, h / 2); ctx.fill();
    ctx.save(); ctx.globalAlpha = .9; ctx.strokeStyle = acc; ctx.lineWidth = 2; UI.rr(x, y, w, h, h / 2); ctx.stroke(); ctx.restore();
    const x0 = x + (w - content) / 2;
    U.art(art, x0 + is / 2, y + h / 2, is, art === 'bolt');
    U.text(text, x0 + is + gap, y + h / 2, { size, weight: '800', color: o.color || (art === 'coin' ? C.fire : art === 'gem' ? C.sky : C.text), shadow: false, ink: true });
    return w;
  };  // coloured vector art (see art.js), cached per name
  // 按图标墨迹重心贴图：鱼粮、篮子这类画在方框下半部的图标，贴到和文字同一条中线上
  U.art = (name, cx, cy, s, vec) => { const c = Art.get(name, vec), a = Art.center && Art.center(name, vec); const ox = a ? (0.5 - a.x) * s : 0, oy = a ? (0.5 - a.y) * s : 0; ctx.drawImage(c, cx - s / 2 + ox, cy - s / 2 + oy, s, s); };
  // 场景插图（art.js 的 ill / illWide，256×256 与 448×252，透明底）：等比缩放后居中放进 (x,y,w,h)
  // o.alpha 透明度；o.r > 0 时先裁成圆角矩形。插图不存在时静默跳过（不画占位块）
  const illFit = (c, x, y, w, h, o) => {
    if (!c) return;
    const sc = Math.min(w / c.width, h / c.height), dw = c.width * sc, dh = c.height * sc, dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
    if (o.r) { ctx.save(); U.rr(x, y, w, h, o.r); ctx.clip(); ctx.drawImage(c, dx, dy, dw, dh); ctx.restore(); }
    else ctx.drawImage(c, dx, dy, dw, dh);
    ctx.globalAlpha = 1;
  };
  U.ill = (name, x, y, w, h, o = {}) => illFit(Art.ill ? Art.ill(name) : null, x, y, w, h, o);
  U.illWide = (name, x, y, w, h, o = {}) => illFit(Art.illWide ? Art.illWide(name) : null, x, y, w, h, o);
  // 空态：插图 + 一句说明 + 可选行动按钮。所有列表为空时统一走这里，不再各画各的
  U.empty = (name, cx, cy, msg, sub, o = {}) => {
    const s = o.size || 168, wide = !!o.wide;
    if (wide) U.illWide(name, cx - s * .89, cy - s * .5, s * 1.78, s); else U.ill(name, cx - s / 2, cy - s / 2, s, s);
    U.text(msg, cx, cy + s / 2 + 30, { size: SIZE.head, weight: '700', align: 'center' });
    if (sub) U.text(sub, cx, cy + s / 2 + 66, { size: SIZE.label, color: C.faint, align: 'center', weight: '500' });
  };
  // 弹窗动效：打开后 220ms 内上浮 + 淡入（缓出三次），切换弹窗时重新开始。
  // main.js 每帧在画弹窗前调用 U.tickModal(Game.modal, step)；各弹窗 draw() 首尾包 U.modalBegin()/U.modalEnd()
  let mKey = '', mT = 1;
  U.tickModal = (key, dt) => { if (key !== mKey) { mKey = key; mT = key ? 0 : 1; } else if (key && mT < 1) mT = Math.min(1, mT + dt / .22); };
  U.modalBegin = () => { if (mT < 1) { const e = 1 - Math.pow(1 - mT, 3); ctx.save(); ctx.globalAlpha = e; ctx.translate(0, (1 - e) * 18); } };
  U.modalEnd = () => { if (mT < 1) ctx.restore(); };
  U.modalAnimating = () => mT < 1;   // 主循环据此在弹窗入场动效期间保持每帧重绘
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
      tank() { ctx.beginPath(); U.rr(-17, -14, 34, 29, 3); st(); ctx.beginPath(); ctx.moveTo(-17, -5); ctx.lineTo(17, -5); st(); ctx.beginPath(); ctx.moveTo(-9, 3); ctx.quadraticCurveTo(-4, -2, 1, 3); ctx.quadraticCurveTo(-4, 8, -9, 3); st(); ctx.beginPath(); ctx.moveTo(1, 3); ctx.lineTo(6, -1); ctx.lineTo(6, 7); ctx.closePath(); st(); arc(8, -9, 1.6); st(); arc(12, -11, 1.1); st(); },
      rod() { ctx.beginPath(); ctx.moveTo(-17, 17); ctx.quadraticCurveTo(0, -3, 16, -16); st(); ctx.beginPath(); ctx.moveTo(16, -16); ctx.lineTo(16, 5); ctx.lineWidth = 1.4; st(); arc(16, 8, 3); st(); },
      hook() { ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 6); ctx.arc(-7, 6, 7, 0, Math.PI * .9); st(); arc(0, -16, 2.6); st(); },
      worm() { ctx.beginPath(); ctx.moveTo(-15, 8); ctx.bezierCurveTo(-12, -12, -2, 14, 4, -4); ctx.bezierCurveTo(8, -14, 14, -2, 15, 6); st(); },
      hourglass() { ctx.beginPath(); ctx.moveTo(-10, -15); ctx.lineTo(10, -15); ctx.lineTo(2, 0); ctx.lineTo(10, 15); ctx.lineTo(-10, 15); ctx.lineTo(-2, 0); ctx.closePath(); st(); },
      potion() { ctx.beginPath(); ctx.moveTo(-4, -15); ctx.lineTo(4, -15); ctx.lineTo(4, -5); ctx.lineTo(13, 10); ctx.quadraticCurveTo(14, 16, 8, 16); ctx.lineTo(-8, 16); ctx.quadraticCurveTo(-14, 16, -13, 10); ctx.lineTo(-4, -5); ctx.closePath(); st(); },
      plus() { ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); st(); },
      check() { ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-3, 8); ctx.lineTo(11, -9); st(); },
      mouse() { ctx.beginPath(); ctx.ellipse(0, 3, 13, 9, 0, 0, 6.3); st(); arc(-9, -7, 5); st(); arc(0, -8, 5); st(); },
      trophy() { ctx.beginPath(); ctx.moveTo(-11, -15); ctx.lineTo(11, -15); ctx.quadraticCurveTo(11, 1, 0, 4); ctx.quadraticCurveTo(-11, 1, -11, -15); ctx.closePath(); st(); ctx.beginPath(); ctx.moveTo(-11, -11); ctx.quadraticCurveTo(-18, -10, -15, -3); ctx.moveTo(11, -11); ctx.quadraticCurveTo(18, -10, 15, -3); ctx.moveTo(0, 4); ctx.lineTo(0, 11); ctx.moveTo(-8, 15); ctx.lineTo(8, 15); ctx.moveTo(-5, 11); ctx.lineTo(5, 11); st(); },
      cloudsync() { I.cloudOutline(); ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, 9); ctx.moveTo(-5, 4); ctx.lineTo(0, 9); ctx.lineTo(5, 4); st(); },
      cloudOutline() { ctx.beginPath(); ctx.moveTo(-13, 9); ctx.quadraticCurveTo(-18, 9, -16, 2); ctx.quadraticCurveTo(-14, -3, -9, -2); ctx.quadraticCurveTo(-8, -12, 1, -11); ctx.quadraticCurveTo(10, -12, 11, -3); ctx.quadraticCurveTo(18, -3, 16, 4); ctx.quadraticCurveTo(15, 9, 10, 9); ctx.closePath(); st(); },
      wx() { ctx.beginPath(); ctx.moveTo(-16, -3); ctx.quadraticCurveTo(-16, -15, 0, -15); ctx.quadraticCurveTo(16, -15, 16, -3); ctx.quadraticCurveTo(16, 9, 3, 9); ctx.lineTo(-6, 16); ctx.lineTo(-5, 8); ctx.quadraticCurveTo(-16, 7, -16, -3); ctx.closePath(); st(); arc(-6, -3, 1.8); fl(); arc(6, -3, 1.8); fl(); },
      share() { ctx.beginPath(); ctx.moveTo(-14, 2); ctx.lineTo(-14, 14); ctx.lineTo(12, 14); ctx.lineTo(12, 2); ctx.moveTo(0, 8); ctx.lineTo(0, -14); ctx.moveTo(-7, -7); ctx.lineTo(0, -14); ctx.lineTo(7, -7); st(); },
      task() { ctx.beginPath(); U.rr(-12, -13, 24, 29, 3); st(); ctx.beginPath(); U.rr(-5, -17, 10, 7, 2); st(); ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(6, -3); ctx.moveTo(-6, 4); ctx.lineTo(6, 4); ctx.moveTo(-6, 11); ctx.lineTo(2, 11); st(); },
      refresh() { arc(0, 0, 13, -.4, 4.6); st(); ctx.beginPath(); ctx.moveTo(13, -13); ctx.lineTo(13, -4); ctx.lineTo(5, -5); st(); },
      sonar() { ctx.beginPath(); ctx.moveTo(-14, 12); ctx.lineTo(-9, -8); ctx.lineTo(9, -8); ctx.lineTo(14, 12); ctx.closePath(); st(); ctx.beginPath(); ctx.moveTo(-5, 2); ctx.quadraticCurveTo(0, -4, 5, 2); ctx.moveTo(-8, 6); ctx.quadraticCurveTo(0, -3, 8, 6); st(); },
      baro() { arc(0, 0, 15); st(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(7, -8); ctx.moveTo(-11, 6); ctx.lineTo(-8, 4); ctx.moveTo(11, 6); ctx.lineTo(8, 4); st(); arc(0, 0, 2); fl(); },
      glasses() { ctx.beginPath(); ctx.ellipse(-9, 1, 7, 6, 0, 0, 6.3); st(); ctx.beginPath(); ctx.ellipse(9, 1, 7, 6, 0, 0, 6.3); st(); ctx.beginPath(); ctx.moveTo(-2, 0); ctx.quadraticCurveTo(0, -3, 2, 0); ctx.moveTo(-16, 0); ctx.lineTo(-18, -8); ctx.moveTo(16, 0); ctx.lineTo(18, -8); st(); },
      nest() { ctx.beginPath(); ctx.moveTo(-15, 13); ctx.quadraticCurveTo(-12, 2, -8, 13); ctx.moveTo(-8, 13); ctx.quadraticCurveTo(-4, -8, 0, 13); ctx.moveTo(0, 13); ctx.quadraticCurveTo(5, 0, 8, 13); ctx.moveTo(8, 13); ctx.quadraticCurveTo(12, 5, 15, 13); st(); arc(-3, -8, 2.2); st(); arc(6, -10, 2.2); st(); },
      line() { arc(-4, 3, 11); st(); arc(-4, 3, 4); st(); ctx.beginPath(); ctx.moveTo(7, 3); ctx.quadraticCurveTo(15, 3, 15, -8); ctx.lineTo(15, -14); st(); },
      net() { arc(-4, -5, 11); st(); ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(15, 14); ctx.moveTo(-13, -2); ctx.quadraticCurveTo(-4, 12, 5, -2); ctx.moveTo(-8, -13); ctx.quadraticCurveTo(-4, 6, 0, -13); st(); },
      arrow() { ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(12, 0); ctx.moveTo(4, -8); ctx.lineTo(12, 0); ctx.lineTo(4, 8); st(); },
      info() { arc(0, 0, 15); st(); ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, 8); st(); arc(0, -7, 1.8); fl(); },
      user() { arc(0, -6, 7); st(); ctx.beginPath(); ctx.moveTo(-14, 15); ctx.quadraticCurveTo(-14, 3, 0, 3); ctx.quadraticCurveTo(14, 3, 14, 15); st(); },
      warn() { ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(16, 13); ctx.lineTo(-16, 13); ctx.closePath(); st(); ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 4); st(); arc(0, 9, 1.6); fl(); }
    };
    (I[name] || I.star)(); ctx.restore();
  };
  U.stars = (x, y, n, size = 16, col) => { for (let i = 0; i < n; i++) U.icon('star', x + i * size * 1.1, y, size, col || C.fire); };
  U.image = (cv, x, y, w, h, alpha = 1) => { if (alpha !== 1) ctx.globalAlpha = alpha; ctx.drawImage(cv, x, y, w, h); ctx.globalAlpha = 1; };
  U.toast = [];
  // Toast 走贴图层（和主界面轮播卡片同一套机制）：每帧只改 quad 的透明度/位置，
  // 不重画整块 UI 画布、不重传整块纹理 —— 否则 toast 存续期间整块 UI 每帧上传，真机上入场/退场动画都明显卡顿。
  // 位图只在 toast 创建时渲染一次；top=true 让它画在 UI 叠层之上（弹窗打开时也要盖住面板）。
  const TOAST_LIFE = 1.6, TOAST_IN = .16, TOAST_OUT = .24, TOAST_H = 44, TOAST_GAP = 54, TOAST_Y = 150;
  function toastBitmap(t) {
    if (t.b) return t.b;
    const w = Math.round(U.measure(t.msg, SIZE.body, '600') + 64), k = 2;
    const cv = Platform.createCanvas(w * k, TOAST_H * k), g2 = cv.getContext('2d'); g2.setTransform(k, 0, 0, k, 0, 0);
    U.withCtx(g2, () => { U.fillRR(0, 0, w, TOAST_H, 12, 'rgba(255,255,255,.96)', C.line); ctx.fillStyle = t.color || C.fire; ctx.fillRect(14, 9, 3, 18); U.text(t.msg, w / 2 + 8, TOAST_H / 2, { size: SIZE.body, color: C.text, align: 'center', weight: '600' }); });
    return t.b = { cv, w, h: TOAST_H };
  }
  U.pushToast = (msg, color) => { U.toast.push({ msg, t: 0, color }); if (U.toast.length > 3) U.toast.shift(); };
  // dt 必须传「真实帧间隔」而不是被钳制到 0.05 的逻辑 dt：掉帧时逻辑 dt 会让 toast 寿命按帧率等比拉长（越卡越久）。
  U.toastTick = (dt) => {
    for (let i = U.toast.length - 1; i >= 0; i--) { const t = U.toast[i]; t.t += dt; if (t.t > TOAST_LIFE) U.toast.splice(i, 1); }
    for (let i = 0; i < U.toast.length; i++) {
      const t = U.toast[i], b = toastBitmap(t), pin = Math.min(1, t.t / TOAST_IN);
      U.sprite(b.cv, W / 2 - b.w / 2, TOAST_Y - b.h / 2 - (1 - pin) * 16 + i * TOAST_GAP, b.w, b.h, Math.max(0, Math.min(1, pin, (TOAST_LIFE - t.t) / TOAST_OUT)), true);
    }
  };
  return U;
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.UI = UI;
