'use strict';
// screens.js — main menu (card carousel over the live 3D lake) and modal panels: warehouse (catch / rods / hooks / bait / items with
// equipping), shop (with bait portion picker), codex, account, results. 「渔火」设计系统（亮色版）：清爽天蓝玻璃 + 渔火橙金主色 + 青瓷成功态；
// 字号一律走 UI.SIZE（最小 15），颜色一律走 UI.C，功能图标走 UI.icon，具象物件走 UI.art，场景插图走 UI.ill / UI.illWide。
const Screens = (() => {
  const C = UI.C, A_SIZE = UI.SIZE;   // A_ 前缀：与同文件其他区域的自定义名保持隔离
  const img = id => Fish3D.thumb(Game.renderer, id, 192);
  const fmt = n => n >= 100000000 ? '99999999+' : n >= 10000 ? (n / 10000).toFixed(1) + '万' : '' + n;
  const RC = r => Data.RARITY[r].color;
  const card = (x, y, w, h, sel) => UI.card(x, y, w, h, sel, 14);   // 卡片圆角 14（设计系统统一圆角）

  const CARDS = [
    { id: 'A', no: '01', title: '摸鱼', en: 'DEEP CAST', sub: '地下暗河 · 三分钟限时', cost: () => Data.CFG.costA, btn: '开始摸鱼' },
    { id: 'B', no: '02', title: '垂钓', en: 'SHALLOW WATER', sub: '第一人称 · 十分钟', cost: () => Data.CFG.costB, btn: '前往河岸' },
    { id: 'C', no: '03', title: '深海远征', en: 'OPEN OCEAN', sub: '即将开放', locked: true },
    { id: 'D', no: '04', title: '好友垂钓赛', en: 'RIVAL CUP', sub: '即将开放', locked: true }];
  const M = { pos: 0, target: 0, start: 0, drag: false, t: 0 };

  function avatar(x, y, reg = true) {
    const d = Save.d, g = UI.ctx, cx = x + 32, cy = y + 32;
    // 头像：渔火渐变环；投影用偏移色块代替 shadowBlur（真机上最贵的 Canvas2D 操作之一）
    g.beginPath(); g.arc(cx, cy + 4, 32, 0, 6.3); g.fillStyle = 'rgba(20,60,90,.2)'; g.fill();
    g.beginPath(); g.arc(cx, cy, 32, 0, 6.3); g.fillStyle = UI.vgrad(y, 64, C.fire, C.fire2); g.fill();
    const im = typeof Cloud !== 'undefined' ? Cloud.avatarImg() : null;
    g.save(); g.beginPath(); g.arc(cx, cy, 29, 0, 6.3); g.clip();
    if (im) g.drawImage(im, x + 3, y + 3, 58, 58);
    else {
      // 默认头像：夜水墨蓝底 + 渔火帽檐，缺省时也保持同一套色彩
      g.fillStyle = UI.vgrad(y, 64, C.n3, C.n1); g.fillRect(x, y, 64, 64);
      g.fillStyle = '#f2d6b4'; g.beginPath(); g.arc(x + 32, y + 38, 15, 0, 6.3); g.fill();
      g.fillStyle = C.text; g.beginPath(); g.ellipse(x + 32, y + 28, 26, 8, 0, 0, 6.3); g.fill(); g.beginPath(); g.arc(x + 32, y + 26, 14, Math.PI, 0); g.fill();
      g.fillStyle = C.sky; g.fillRect(x + 6, y + 27, 52, 4);
      g.fillStyle = '#10324a'; g.beginPath(); g.arc(x + 26, y + 38, 2.2, 0, 6.3); g.arc(x + 38, y + 38, 2.2, 0, 6.3); g.fill();
    }
    g.restore();
    UI.text(d.name, x + 78, y + 16, { size: A_SIZE.body, weight: '800', stroke: 'rgba(255,255,255,.9)', sw: 5 });
    UI.text(`Lv.${d.lv} ${Save.rank()}`, x + 78, y + 40, { size: A_SIZE.cap, weight: '700', color: C.fire, stroke: 'rgba(255,255,255,.85)', sw: 4 });
    // 等级进度：统一走「鱼线 + 浮漂」进度条，不再自己画
    UI.lineBar(x + 78, y + 52, 130, Math.min(1, d.exp / Save.expNeed(d.lv)), { h: 16, bob: 6 });
    if (reg && typeof Cloud !== 'undefined') UI.region(x, y, 64, 64, { tap: () => Game.open('account') });
  }
  const money = (art, v) => Save.inf && art !== 'bolt' ? '∞' : fmt(v);
  function topBar(W, y) {
    const d = Save.d, h = 62, gap = 14, rows = [['bolt', `${d.energy}/${Data.CFG.energyMax}`, 3], ['coin', money('coin', d.coins), 2], ['gem', money('gem', d.gems), 3]];
    const ws = rows.map(r => UI.pillWidth(r[1], { h, plus: true })), total = ws.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
    const startX = W - 20 - (UI.safeR || 0) - total; let rx = startX;
    rows.forEach(([art, text, tab], i) => { UI.pill(rx, y, ws[i], h, art, text, { plus: true, onPlus: () => Game.open('shop', tab) }); rx += ws[i] + gap; });
    if (d.energy < Data.CFG.energyMax) { const s = Save.energyIn(); UI.text(`${Math.floor(s / 60)}:${('0' + s % 60).slice(-2)}`, startX + ws[0] / 2, y + h + 20, { size: A_SIZE.cap, color: C.dim, weight: '700', align: 'center', stroke: 'rgba(255,255,255,.85)', sw: 4 }); }
  }

  // ---------- 主界面卡片轮播的预渲染缓存 ----------
  // 拖动时每帧要重画整块 UI 画布并重新上传成纹理；卡片正面（渐变 / 海报 / 描边 / 文字）与顶部信息条
  // 都不随拖动变化，所以各预渲染一张位图，拖动时只贴图。位图按固定倍率生成，UI 临时降分辨率时也不用重建。
  const CARD_W = 300, CARD_H = 384, CARD_PAD = 14, BIT_K = 1.5;
  const cardCache = {}; let topCv = null, topSig = '';
  // 卡片插画兜底：海报读回失败时也要有完整、有层次的画面，绝不能出现纯白卡或黑块（审核对「图片质量」的要求）
  const ART = {
    A: { sky: ['#a6edf2', '#35b9c9', '#0f7286'], sun: '#fff3c4', hill: ['#0f7286', '#0a566b'], water: ['#0c8095', '#4fd0de'], kind: 'grotto' },
    B: { sky: ['#b6e6ff', '#49aee0'], sun: '#fff6d0', hill: ['#3f9179', '#2b6c5c'], water: ['#1b96c2', '#6fd0e6'], kind: 'lake' },
    C: { sky: ['#d6edff', '#5fa9dd'], sun: '#fff0bd', hill: ['#3d88c2', '#256aa4'], water: ['#156fb2', '#4fb4e0'], kind: 'sea' },
    D: { sky: ['#ffe8bd', '#ffb066', '#e8871c'], sun: '#fff7dc', hill: ['#b0642a', '#8e4a1c'], water: ['#d07a2c', '#f4b768'], kind: 'dusk' }
  };
  function paintArt(g, id, x, y, w, h) {
    const a = ART[id] || ART.B, hz = y + h * .42;
    // 天空
    let gr = g.createLinearGradient(0, y, 0, hz);
    gr.addColorStop(0, a.sky[0]);
    if (a.sky.length > 2) { gr.addColorStop(.6, a.sky[1]); gr.addColorStop(1, a.sky[2]); } else gr.addColorStop(1, a.sky[1]);
    g.fillStyle = gr; g.fillRect(x, y, w, hz - y);
    // 太阳 + 光晕
    const sx = x + w * .72, sy = y + h * .17, sr = w * .11;
    const rg = g.createRadialGradient(sx, sy, 0, sx, sy, w * .5);
    rg.addColorStop(0, 'rgba(255,246,208,.9)'); rg.addColorStop(.3, 'rgba(255,240,190,.38)'); rg.addColorStop(1, 'rgba(255,240,190,0)');
    g.fillStyle = rg; g.fillRect(x, y, w, hz - y);
    g.beginPath(); g.arc(sx, sy, sr, 0, 6.3); g.fillStyle = a.sun; g.fill();
    // 云
    if (a.kind !== 'grotto') {
      g.fillStyle = 'rgba(255,255,255,.7)';
      for (const [cx, cy, cw] of [[.2, .12, .3], [.46, .22, .2], [.86, .1, .16]]) { g.beginPath(); g.ellipse(x + w * cx, y + h * cy, w * cw * .5, w * cw * .1, 0, 0, 6.3); g.fill(); }
    }
    // 远山两层（高度压到画面上半区，别把整张卡糊成一团）
    const hill = (t, col) => {
      g.beginPath(); g.moveTo(x, hz); g.lineTo(x, hz - h * t * .16);
      g.quadraticCurveTo(x + w * .22, hz - h * t * .34, x + w * .42, hz - h * t * .17);
      g.quadraticCurveTo(x + w * .6, hz - h * t * .05, x + w * .78, hz - h * t * .21);
      g.quadraticCurveTo(x + w * .9, hz - h * t * .3, x + w, hz - h * t * .12);
      g.lineTo(x + w, hz); g.closePath(); g.fillStyle = col; g.fill();
    };
    hill(1, a.hill[0]); hill(.6, a.hill[1]);
    // 水面
    gr = g.createLinearGradient(0, hz, 0, y + h);
    gr.addColorStop(0, a.water[0]); gr.addColorStop(1, a.water[1]);
    g.fillStyle = gr; g.fillRect(x, hz, w, y + h - hz);
    // 水面反光带
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = Math.max(1, w * .012); g.lineCap = 'round';
    for (let i = 0; i < 5; i++) { const yy = hz + (y + h - hz) * (i + 1) / 7, ww = w * (.16 + .09 * (i % 2)), xx = x + w * (.48 - .1 * (i % 3)); g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + ww, yy); g.stroke(); }
    const ink = 'rgba(9,42,62,.86)', white = 'rgba(255,255,255,.94)';
    if (a.kind === 'grotto') {
      // 暗河鱼群 + 气泡（放在信息带上方能看到的位置）
      for (const [fx, fy, fz] of [[.28, .46, .075], [.52, .5, .06], [.74, .45, .045]]) {
        const cx = x + w * fx, cy = y + h * fy, r = w * fz;
        g.beginPath(); g.ellipse(cx, cy, r, r * .5, 0, 0, 6.3); g.fillStyle = white; g.fill();
        g.beginPath(); g.moveTo(cx - r * .9, cy); g.lineTo(cx - r * 1.55, cy - r * .5); g.lineTo(cx - r * 1.55, cy + r * .5); g.closePath(); g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,.5)';
      for (const [bx, by, br] of [[.16, .49, .016], [.22, .44, .01], [.86, .47, .012]]) { g.beginPath(); g.arc(x + w * bx, y + h * by, w * br, 0, 6.3); g.fill(); }
    } else {
      // 小渔船 + 帆 + 鱼竿 + 海鸥
      const bx = x + w * .24, by = hz + h * .06, bw = w * .24, bh = h * .05;
      g.fillStyle = ink; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw * .82, by + bh); g.lineTo(bx + bw * .18, by + bh); g.closePath(); g.fill();
      g.fillStyle = white; g.beginPath(); g.moveTo(bx + bw * .5, by - h * .11); g.lineTo(bx + bw * .5, by); g.lineTo(bx + bw * .84, by); g.closePath(); g.fill();
      g.strokeStyle = ink; g.lineWidth = Math.max(1, w * .009); g.beginPath(); g.moveTo(bx + bw * .6, by); g.quadraticCurveTo(bx + bw * .95, by - h * .16, bx + bw * 1.3, by - h * .1); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(1, w * .008);
      for (const [gx, gy] of [[.6, .1], [.68, .15]]) { g.beginPath(); g.arc(x + w * gx, y + h * gy, w * .026, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.beginPath(); g.arc(x + w * gx + w * .05, y + h * gy, w * .026, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
    }
  }
  // 加载页全屏海景：天空在上、海岛与海面在下，保证首屏就是一张完整插画而不是白底
  function paintHero(g, W, H) {
    const hz = H * .56;
    let gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, '#86ceed'); gr.addColorStop(.65, '#cdeefc'); gr.addColorStop(1, '#f2fbff');
    g.fillStyle = gr; g.fillRect(0, 0, W, hz);
    // 太阳 + 光晕
    const sx = W * .74, sy = H * .16, sr = Math.min(W, H) * .06;
    const rg = g.createRadialGradient(sx, sy, 0, sx, sy, Math.min(W, H) * .55);
    rg.addColorStop(0, 'rgba(255,247,214,.95)'); rg.addColorStop(.28, 'rgba(255,238,186,.45)'); rg.addColorStop(1, 'rgba(255,238,186,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, hz);
    g.beginPath(); g.arc(sx, sy, sr, 0, 6.3); g.fillStyle = '#fff3c8'; g.fill();
    // 云
    g.fillStyle = 'rgba(255,255,255,.82)';
    for (const [cx, cy, cw] of [[.16, .17, .22], [.4, .28, .16], [.58, .12, .13], [.9, .3, .12]]) { g.beginPath(); g.ellipse(W * cx, H * cy, W * cw * .5, W * cw * .075, 0, 0, 6.3); g.fill(); }
    // 远山
    g.fillStyle = '#6fb7c6'; g.beginPath(); g.moveTo(0, hz); g.lineTo(0, hz - H * .07);
    g.quadraticCurveTo(W * .14, hz - H * .13, W * .3, hz - H * .07);
    g.quadraticCurveTo(W * .44, hz - H * .025, W * .58, hz - H * .085);
    g.quadraticCurveTo(W * .74, hz - H * .14, W * .9, hz - H * .06);
    g.quadraticCurveTo(W * .96, hz - H * .03, W, hz - H * .07); g.lineTo(W, hz); g.closePath(); g.fill();
    // 海面
    gr = g.createLinearGradient(0, hz, 0, H);
    gr.addColorStop(0, '#33b3d6'); gr.addColorStop(.55, '#82e1ef'); gr.addColorStop(1, '#cdf7fc');
    g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);
    // 水面反光
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = Math.max(2, W * .0035); g.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const yy = hz + (H - hz) * (i + 1) / 10, ww = W * (.1 + .055 * (i % 3)), xx = W * (.52 - .06 * (i % 4)); g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + ww, yy); g.stroke(); }
    // 左侧小岛 + 棕榈剪影
    g.fillStyle = '#3f8f70'; g.beginPath(); g.moveTo(-W * .02, hz + 2); g.quadraticCurveTo(W * .06, hz - H * .1, W * .19, hz - H * .055);
    g.quadraticCurveTo(W * .3, hz - H * .015, W * .38, hz + 2); g.closePath(); g.fill();
    const palm = (px, py, s) => {
      g.strokeStyle = '#2b6d52'; g.lineWidth = Math.max(2, s * .07);
      g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px - s * .1, py - s * .5, px + s * .05, py - s * .92); g.stroke();
      for (let i = 0; i < 6; i++) { const a = -Math.PI * .12 - i * (Math.PI * .66 / 5); g.beginPath(); g.moveTo(px + s * .05, py - s * .92); g.quadraticCurveTo(px + s * .05 + Math.cos(a) * s * .3, py - s * .92 + Math.sin(a) * s * .3 - s * .08, px + s * .05 + Math.cos(a) * s * .52, py - s * .92 + Math.sin(a) * s * .52); g.stroke(); }
    };
    palm(W * .07, hz - H * .055, Math.min(W, H) * .16); palm(W * .16, hz - H * .05, Math.min(W, H) * .12); palm(W * .25, hz - H * .035, Math.min(W, H) * .1);
    // 渔船
    const bx = W * .56, by = hz + H * .05, bw = W * .08, bh = H * .022;
    g.fillStyle = 'rgba(9,42,62,.86)'; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw * .82, by + bh); g.lineTo(bx + bw * .18, by + bh); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.moveTo(bx + bw * .5, by - H * .055); g.lineTo(bx + bw * .5, by); g.lineTo(bx + bw * .84, by); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(9,42,62,.86)'; g.lineWidth = Math.max(2, W * .003); g.beginPath(); g.moveTo(bx + bw * .6, by); g.quadraticCurveTo(bx + bw * .95, by - H * .07, bx + bw * 1.3, by - H * .045); g.stroke();
    // 海鸥
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(2, W * .0028);
    for (const [gx, gy] of [[.42, .34], [.48, .39]]) { g.beginPath(); g.arc(W * gx, H * gy, W * .012, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.beginPath(); g.arc(W * gx + W * .022, H * gy, W * .012, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
    // 底部轻压一层白色，保证文字可读
    g.fillStyle = UI.vgrad(H * .62, H * .38, 'rgba(255,255,255,0)', 'rgba(255,255,255,.5)'); g.fillRect(0, H * .62, W, H * .38);
  }
  function cardFace(c, on, p, sc) {
    const g = UI.ctx, w = CARD_W * sc, h = CARD_H * sc, x = CARD_PAD, y = CARD_PAD, R = 22 * sc;
    // 投影用偏移色块代替 shadowBlur；底色取该卡插画的主色，没有海报时也不会露出纯白
    UI.rr(x, y + 12 * sc, w, h, R); g.fillStyle = 'rgba(20,60,90,.22)'; g.fill();
    const a = ART[c.id] || ART.B;
    UI.rr(x, y, w, h, R); g.fillStyle = UI.vgrad(y, h, a.sky[0], a.water[1]); g.fill();
    g.save(); UI.rr(x, y, w, h, R); g.clip();
    // 主菜单卡片统一用设计好的场景插画：3D 海报读回在部分环境会发白/发黑，插画能保证每张卡都完整、有层次
    paintArt(g, c.id, x, y, w, h);
    // 未开放不是盖一张白纸：保留插画，只压一层薄暗色 + 锁标，画面依旧完整
    if (c.locked) { g.fillStyle = 'rgba(14,48,72,.24)'; g.fillRect(x, y, w, h); }
    // 底部信息带只压住下 46%，让上半幅插画露出来
    g.fillStyle = UI.vgrad(y + h * .54, h * .46, 'rgba(236,247,254,0)', 'rgba(236,247,254,.94)'); g.fillRect(x, y + h * .54, w, h * .46); g.restore();
    // 描边：聚焦卡用渔火描边 + 外圈柔光，其余用发丝边（选中态不再用白色粗边）
    if (on) { UI.rr(x - 5, y - 5, w + 10, h + 10, R + 5); g.strokeStyle = 'rgba(232,135,28,.22)'; g.lineWidth = 6; g.stroke(); }
    UI.rr(x, y, w, h, R); g.strokeStyle = on ? C.fire : C.lineHi; g.lineWidth = on ? 2 : 1.2; g.stroke();
    if (c.locked) {
      g.beginPath(); g.arc(x + w / 2, y + h * .34, 36 * sc, 0, 6.3); g.fillStyle = 'rgba(9,40,60,.34)'; g.fill();
      UI.icon('lock', x + w / 2, y + h * .34, 40 * sc, 'rgba(255,255,255,.96)');
    }
    // 序号胶囊：渔火描边 + 10% 底色；未开放用发丝边
    UI.fillRR(x + 16 * sc, y + 16 * sc, 52 * sc, 28 * sc, 14 * sc, c.locked ? 'rgba(16,50,74,.07)' : 'rgba(232,135,28,.14)', c.locked ? C.line : 'rgba(232,135,28,.7)', 1.2);
    UI.text(c.no, x + 42 * sc, y + 31 * sc, { size: A_SIZE.cap, weight: '800', align: 'center', color: c.locked ? C.faint : C.fire });
    // 卡片信息带是浅色底：暗色字直接用，不要再叠 6px 白描边 —— 白描边会把字芯吃掉，
    // 远看整行字发白（审核最容易挑的就是这种「看不清」）
    UI.text(c.en, x + 22 * sc, y + h - 168 * sc, { size: A_SIZE.cap, color: c.locked ? C.dim : C.fire, ls: 3, weight: '700', shadow: false });
    UI.text(c.title, x + 22 * sc, y + h - 130 * sc, { size: 34 * sc, weight: '800', color: c.locked ? '#33566e' : C.text, shadow: false });
    UI.text(c.sub, x + 22 * sc, y + h - 96 * sc, { size: on ? A_SIZE.label : A_SIZE.cap, color: C.dim, weight: '600' });
    // 聚焦卡：右上角给体力消耗胶囊
    if (on && !c.locked) { const cost = '' + c.cost(), pw = 14 + 22 + 6 + UI.measure(cost, A_SIZE.cap, '800') + 14, px = x + w - 16 - pw, py = y + 16; UI.fillRR(px, py, pw, 28, 14, 'rgba(255,255,255,.9)', 'rgba(232,135,28,.55)', 1.2); UI.art('bolt', px + 25, py + 14, 22); UI.text(cost, px + 42, py + 15, { size: A_SIZE.cap, weight: '800', color: C.fire }); }
    // 「开始」按钮也预渲染进位图：拖动时它跟着卡片一起走，不需要重绘整块 UI 画布（tap 区域在 menu.draw 里单独登记）
    if (on && !c.locked) UI.button(x + 18, y + h - 70, w - 36, 52, c.btn, 'fire', null, { size: A_SIZE.body, ls: 3 });
  }
  function cardBitmap(c, on, p) {
    const sc = on ? 1 : .88, key = c.id + (on ? ':1' : ':0') + (p ? ':p' : ''); let b = cardCache[key]; if (b) return b;
    const lw = CARD_W + CARD_PAD * 2, lh = CARD_H + CARD_PAD * 2, cv = Platform.createCanvas(Math.round(lw * BIT_K * sc), Math.round(lh * BIT_K * sc)), g2 = cv.getContext('2d');
    g2.setTransform(BIT_K * sc, 0, 0, BIT_K * sc, 0, 0); UI.withCtx(g2, () => cardFace(c, on, p, sc));
    return cardCache[key] = { cv, lw, lh };
  }
  function topBand(sig) {
    if (topCv && topSig === sig) return topCv;
    const W = UI.W, cv = Platform.createCanvas(Math.round(W * BIT_K), Math.round(150 * BIT_K)), g2 = cv.getContext('2d'); g2.setTransform(BIT_K, 0, 0, BIT_K, 0, 0);
    // 顶部不再铺一层白：白底 + 白胶囊 = 一片惨白。改成上深下透的冷调渐隐，头像和资源条才立得住
    UI.withCtx(g2, () => { const g = UI.ctx; g.fillStyle = UI.vgrad(0, 150, 'rgba(8,36,58,.34)', 'rgba(8,36,58,0)'); g.fillRect(0, 0, W, 150); avatar(22 + (UI.safeL || 0), 22, false); topBar(W, 23); });
    topCv = cv; topSig = sig; return cv;
  }
  // 轮播指示点也走贴图层：否则拖动时它一变就得重绘整块 UI 画布
  const dotCache = {};
  function dotBitmap(on) {
    const key = on ? 1 : 0; let b = dotCache[key]; if (b) return b;
    const dw = on ? 22 : 8, cv = Platform.createCanvas(dw * 3, 24), g2 = cv.getContext('2d'); g2.setTransform(3, 0, 0, 3, 0, 0);
    UI.withCtx(g2, () => UI.fillRR(0, 0, dw, 8, 4, on ? C.fire : 'rgba(16,50,74,.35)'));
    return dotCache[key] = { cv };
  }

  const NAV_H = 94;
  // 轮播的垂直位置必须跟着底部导航的实际位置走：iPhone 横屏底部有 Home 横条，
  // safeB 会把导航栏整体顶上来约 45 逻辑 px，卡片若写死 cy=388 就会压进导航栏（Android safeB≈0 不受影响）。
  // 卡片下沿 + 指示点(8) + 间距(10) + 缓冲(12) 都要落在导航栏之上；顶部不低于信息条底沿(150)。
  function menuGeom() {
    const ny = UI.H - NAV_H - 16 - (UI.safeB || 0);
    const cy = Math.max(150 + CARD_H / 2, Math.min(388, ny - 30 - CARD_H / 2));
    return { ny, cy, dotsY: cy + CARD_H / 2 + 12 };
  }
  const menu = {
    // 每帧调用：只推进缓动 + 把卡片/指示点交给贴图层（main.js 用独立 quad 叠加）。
    // 拖动全程不重画整块 UI 画布、不重传整块纹理 —— 真机上这两件事才是滑动卡顿的主因。
    tick(dt) {
      M.t += dt; if (!M.drag) M.pos += (M.target - M.pos) * (1 - Math.exp(-dt * 9));
      const W = UI.W, gap = 336, G = menuGeom(), cy = G.cy;
      const order = CARDS.map((c, i) => i).sort((a, b) => Math.abs(b - M.pos) - Math.abs(a - M.pos));
      for (const i of order) {
        const c = CARDS[i], off = i - M.pos, a = Math.min(1, Math.abs(off)), sc = 1 - .12 * a, cx = W / 2 + off * gap, w = CARD_W * sc, h = CARD_H * sc, x = cx - w / 2, y = cy - h / 2 + 8 * a, al = 1 - .08 * a, on = a < .4;
        const b = cardBitmap(c, on, Game.posters && Game.posters[c.id]);
        UI.sprite(b.cv, x - CARD_PAD * sc, y - CARD_PAD * sc, b.lw * sc, b.lh * sc, al);
      }
      const f = Math.max(0, Math.min(CARDS.length - 1, Math.round(M.pos)));
      for (let i = 0; i < CARDS.length; i++) { const on = i === f, dw = on ? 22 : 8, b = dotBitmap(on); UI.sprite(b.cv, W / 2 + (i - 1.5) * 26 - dw / 2, G.dotsY, dw, 8, 1); }
    },
    // 按需调用：只画不随拖动变化的部分（顶部信息条、底部压暗、导航）并登记点击区域
    draw() {
      const W = UI.W, g = UI.ctx, d = Save.d;
      // 顶部压暗 + 头像 + 资源条：内容没变就直接贴预渲染位图
      const sig = [W, d.name, d.lv, Save.rank(), d.exp, d.energy, Save.energyIn(), d.coins, d.gems, Save.inf ? 1 : 0, (typeof Cloud !== 'undefined' && Cloud.avatarImg()) ? 1 : 0, UI.safeL | 0, UI.safeR | 0].join('|');
      g.drawImage(topBand(sig), 0, 0, W, 150);
      if (typeof Cloud !== 'undefined') UI.region(22 + (UI.safeL || 0), 22, 64, 64, { tap: () => Game.open('account') });
      // 四周压暗：亮色海面+天空在边缘会大片泛白，压一圈冷调暗角，视线自然收到中间卡片上（卡片是独立贴图层，不会被压暗）
      const vg = g.createRadialGradient(W / 2, UI.H * .46, Math.min(W, UI.H) * .26, W / 2, UI.H * .46, Math.max(W, UI.H) * .72);
      vg.addColorStop(0, 'rgba(6,30,48,0)'); vg.addColorStop(1, 'rgba(6,30,48,.38)');
      g.fillStyle = vg; g.fillRect(0, 0, W, UI.H);
      // 底部压暗：白色渐隐叠在亮海面上会把导航区洗成白块，改冷调深色渐隐，白色导航条反而更清晰
      g.fillStyle = UI.vgrad(UI.H - 180, 180, 'rgba(6,30,48,0)', 'rgba(6,30,48,.42)'); g.fillRect(0, UI.H - 180, W, 180);
      const G = menuGeom(), cy = G.cy, gap = 336, sw = { __passive: true, down: () => { M.drag = true; M.start = M.pos; }, move: (x, y, dx) => { M.pos = M.start - dx / gap; }, up: () => { M.drag = false; M.target = Math.max(0, Math.min(CARDS.length - 1, Math.round(M.pos))); } };
      // 轮播区全部标记 __passive：拖动时卡片走贴图层，主域 UI 画布不用重绘。区域上沿固定在信息条下方，下沿跟着卡片走
      const swTop = 140, swH = Math.max(408, cy + CARD_H / 2 + 12 - swTop);
      UI.region(0, swTop, W, swH, sw);
      for (let i = 0; i < CARDS.length; i++) {
        const off = i - M.pos, a = Math.min(1, Math.abs(off)), sc = 1 - .12 * a, w = CARD_W * sc, h = CARD_H * sc, x = W / 2 + off * gap - w / 2, y = cy - h / 2 + 8 * a;
        UI.region(x, y, w, h, Object.assign({ tap: () => { if (Math.abs(off) > .4) M.target = i; } }, sw));
      }
      // 居中卡片上的「开始」按钮：按钮本体已预渲染在卡片位图里，这里只登记点击区（按聚焦卡的静止位置）
      const f = Math.max(0, Math.min(CARDS.length - 1, Math.round(M.pos))), fc = CARDS[f];
      UI.region(W / 2 - CARD_W / 2 + 18, cy - CARD_H / 2 + CARD_H - 70, CARD_W - 36, 56, {
        tap: () => { if (Math.abs(M.pos - f) < .2 && !fc.locked) Game.start(fc.id); else M.target = f; }
      });
      // 底部导航：一块玻璃底板 + 线性图标 + 珊瑚角标（功能图标一律走 UI.icon，不再用彩色面性图标）
      const nav = [['仓库', 'basket', 'warehouse', Save.invCount()], ['水箱', 'tank', 'T', 0], ['商城', 'shop', 'shop', 0], ['图鉴', 'book', 'codex', 0], ['任务', 'task', 'tasks', typeof Quests !== 'undefined' ? Quests.pending() : 0], ['排行', 'trophy', 'rank', 0]];
      const tw = 92, th = 74, ng = 12, nw = nav.length * tw + (nav.length - 1) * ng + 20, nh = NAV_H, nx = (W - nw) / 2, ny = G.ny;
      UI.fillRR(nx, ny + 4, nw, nh, 22, 'rgba(6,30,48,.18)');
      UI.fillRR(nx, ny, nw, nh, 22, 'rgba(240,250,255,.93)', C.lineHi, 1.6);
      nav.forEach(([lab, ic, key, badge], i) => { const tx = nx + 10 + i * (tw + ng), ty = ny + 10, pr = UI.pressed('nav' + key);
        if (pr) UI.fillRR(tx, ty, tw, th, 14, 'rgba(232,135,28,.14)');
        UI.icon(ic, tx + tw / 2, ty + 27, 30, pr ? C.fire : C.text); UI.text(lab, tx + tw / 2, ty + 56, { size: A_SIZE.cap, align: 'center', weight: '700', color: pr ? C.fire : C.dim });
        UI.region(tx, ty, tw, th, { tap: () => { if (key === 'T') Game.setMode('T'); else Game.open(key); }, __id: 'nav' + key });
        if (badge) { const bx = tx + tw - 14, by = ty + 8; g.beginPath(); g.arc(bx, by, 12, 0, 6.3); g.fillStyle = C.coral; g.fill(); UI.text('' + Math.min(badge, 99), bx, by + 1, { size: A_SIZE.cap, color: '#fff', align: 'center', weight: '800' }); } });
    }
  };

  // ---------- modal frame ----------
  // 面板统一按「整屏」居中：只避开刘海/手势条这类真实安全区。
  // 之前用 UI.panelRect 会把右上角胶囊的宽度也从可用宽度里扣掉，面板整体被挤向左边；
  // 再叠加「标题绶带必须落在胶囊下方」的约束，面板就被顶到了屏幕底边。现在标题绶带按面板中线居中，
  // 面板在整屏里上下左右都居中，底部留出安全区。
  const P = { x: 0, y: 118, w: 1080, h: 546 };
  const panelXY = (W, H) => {
    const m = 24, x = Math.max((UI.safeL || 0) + m, (UI.W - W) / 2);
    const y = Math.max(88, Math.min((UI.H - H) / 2 + 20, UI.H - (UI.safeB || 0) - m - H));
    return { x, y };
  };
  // 关闭按钮：放在面板右上角内侧的玻璃圆钮（不再悬在面板外面，也不再用红色）
  const closeBtn = (x, y, W, close) => UI.button(x + W - 66, y + 16, 48, 48, null, 'ghost', close, { icon: 'close', iconSize: 20, r: 24 });
  // 弹窗打开时不铺任何遮罩：背景场景保持原样（深色会压暗整屏，浅色会蒙白），
  // 只做触摸拦截。面板靠自身的投影 + 白色描边从场景里浮出来。
  const dim = () => { UI.block(); };
  function frame(title, close, noClose) {
    const m = 24, w = Math.min(980, UI.W - m * 2 - (UI.safeL || 0) - (UI.safeR || 0)), h = Math.min(546, UI.H - 112 - (UI.safeB || 0));
    const x = Math.max((UI.safeL || 0) + m, (UI.W - w) / 2), y = Math.max(88, Math.min((UI.H - h) / 2 + 20, UI.H - (UI.safeB || 0) - m - h));
    P.x = x; P.y = y; P.w = w; P.h = h;
    UI.modalBegin();   // 弹窗入场动效：各面板 draw() 末尾必须配一次 UI.modalEnd()
    // 遮罩必须是深色：浅色遮罩 + 白色面板 = 整屏惨白、面板和背景糊成一片（审核直接判图片质量差）
    dim();
    UI.panel(x, y, w, h, { r: 20 });
    // 标题左对齐放在面板上方：原来居中会正好压到右上角的体力/金币胶囊上
    UI.text(title, x + 26, y - 30, { size: UI.SIZE.head, weight: '800', ls: 4, color: C.text, stroke: 'rgba(255,255,255,.9)', sw: 5, shadow: false });
    if (!noClose) closeBtn(x, y, w, close); return { x, y };
  }
  const tag = (x, y, w, label, col) => { UI.fillRR(x, y, w, 26, 13, col, 'rgba(255,255,255,.6)', 1.4); UI.text(label, x + w / 2, y + 14, { size: A_SIZE.cap, weight: '800', align: 'center', color: '#0c2438' }); };

  // ---------- 「渔火」面板通用小件（只被下面这些面板使用） ----------
  // 顶部品类 Tab：选中态 = 渔火描边 + 淡金底 + 底部一道渔火高光；未选中走玻璃胶囊；图标一律走线性体系
  const B_tab = (x, y, w, h, lab, on, o = {}) => {
    const g = UI.ctx, isz = o.isz || h * .5, tw = UI.measure(lab, UI.SIZE.body, '700') + Math.max(0, lab.length - 1) * 2, tot = (o.icon ? isz + 8 : 0) + tw, sx = x + (w - tot) / 2;
    UI.fillRR(x, y, w, h, h / 2, on ? 'rgba(232,135,28,.14)' : 'rgba(16,50,74,.05)', on ? C.fire : C.line, on ? 1.8 : 1);
    if (on) { const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, 'rgba(232,135,28,0)'); gr.addColorStop(.5, 'rgba(232,135,28,.85)'); gr.addColorStop(1, 'rgba(232,135,28,0)'); g.fillStyle = gr; g.fillRect(x + h / 2, y + h - 3, w - h, 2); }
    if (o.icon) UI.icon(o.icon, sx + isz / 2, y + h / 2, isz, on ? C.fire : C.dim);
    UI.text(lab, sx + (o.icon ? isz + 8 : 0), y + h / 2 + 1, { size: UI.SIZE.body, weight: '700', ls: 2, color: on ? C.fire : C.dim, shadow: false });
    if (o.badge) { const bx = x + w - 12, by = y + 8; g.beginPath(); g.arc(bx, by, 13, 0, 6.3); g.fillStyle = C.coral; g.fill(); UI.text('' + Math.min(o.badge, 99), bx, by + 1, { size: UI.SIZE.cap, align: 'center', weight: '700', color: '#fff', shadow: false }); }
    if (o.tap) UI.region(x, y, w, h, { tap: o.tap });
  };
  // 小胶囊标签：数量 / 价格 / 状态。宽度跟随文字，调用方拿返回值排版
  const B_tagW = (label, h) => Math.ceil(UI.measure(label, UI.SIZE.cap, '700') + h * .8);
  const B_tag = (x, y, h, label, col) => { const w = B_tagW(label, h); UI.fillRR(x, y, w, h, h / 2, 'rgba(255,255,255,.9)', col || C.line, 1.2); UI.text(label, x + w / 2, y + h / 2 + 1, { size: UI.SIZE.cap, weight: '700', color: col || C.dim, align: 'center', shadow: false }); return w; };
  // 未捕获的鱼：统一用写实剪影插图（等比铺满后裁掉上下多余部分），不再用旧的蓝色染色缩略图
  const B_sil = (x, y, w, h) => { const g = UI.ctx, s = Math.min(w, h * 2.1); g.save(); UI.rr(x, y, w, h, 8); g.clip(); UI.ill('fish_silhouette', x + (w - s) / 2, y + (h - s) / 2, s, s, { alpha: .92 }); g.restore(); };
  // ---------- warehouse ----------
  const WH = { tab: 0, sel: {}, scroll: 0, ss: 0, sq: {} };
  const WTABS = [['鱼篓', 'basket'], ['鱼竿', 'rod'], ['钓钩', 'hook'], ['鱼饵', 'worm'], ['道具', 'potion']];
  const KINDS = ['fish', 'rod', 'hook', 'bait', 'item'];
  const WEMPTY = ['basket_empty', 'line', 'hook_gold', 'bait', 'bobber'];   // 各品类空态插图
  function whList(tab) {
    const d = Save.d;
    if (tab === 0) return Data.FISH.filter(f => (d.inv[f.id] || 0) > 0 || (d.rot[f.id] || 0) > 0);
    if (tab === 1) return Data.RODS.filter(r => d.ownRods.includes(r.id));
    if (tab === 2) return Data.HOOKS.filter(r => d.ownHooks.includes(r.id));
    if (tab === 3) return Data.BAITS.filter(b => (d.baits[b.id] || 0) > 0 || d.bait === b.id);
    return Data.ITEMS.filter(i => i.id !== 'refill').concat(Data.GEAR);
  }
  const artOf = (tab, it) => Art.keyFor(KINDS[tab], it);
  const statOf = (tab, it) => tab === 1 ? `竿体强度  ×${it.power.toFixed(2)}` : tab === 2 ? `判定范围  +${Math.round((it.radius - 1) * 100)}%` : tab === 3 ? `稀有鱼概率  ×${it.boost.toFixed(1)}` : '';
  const isEq = (tab, it) => tab === 1 ? Save.d.rod === it.id : tab === 2 ? Save.d.hook === it.id : tab === 3 ? Save.d.bait === it.id : false;
  const countOf = (tab, it) => tab === 0 ? Save.d.inv[it.id] || 0 : tab === 3 ? Save.d.baits[it.id] || 0 : tab === 4 ? Save.d.items[it.id] || 0 : 0;
  const warehouse = {
    draw() {
      const { x, y } = frame('仓库', () => Game.close()), d = Save.d, g = UI.ctx, tab = WH.tab;
      const tw = (P.w - 48 - 60 - 4 * 10) / 5, gx = x + 24, gy = y + 78, cols = 3, cw = 197, gap = 14, chh = 118, pitch = chh + 12, gw = cols * (cw + gap), gh = 380;
      WTABS.forEach(([lab, ic], i) => B_tab(x + 24 + i * (tw + 10), y + 20, tw, 44, lab, tab === i, { icon: ic, tap: () => { WH.tab = i; WH.scroll = 0; } }));
      const list = whList(tab), sid = WH.sel[tab]; let selItem = list.find(i => i.id === sid) || list[0]; if (selItem) WH.sel[tab] = selItem.id;
      if (!list.length) { UI.empty(WEMPTY[tab], x + P.w / 2, y + P.h / 2 - 24, tab === 0 ? '鱼篓还是空的' : '还没有这类物品', tab === 0 ? '去钓场钓几条回来吧' : '去商城看看', { size: 150 }); UI.modalEnd(); return; }
      const rows = Math.ceil(list.length / cols), maxS = Math.max(0, rows * pitch - 12 - gh); WH.scroll = Math.max(0, Math.min(maxS, WH.scroll));
      g.save(); g.beginPath(); g.rect(gx - 4, gy - 4, gw + 8, gh + 8); g.clip();
      list.forEach((it, i) => {
        const cx = gx + (i % cols) * (cw + gap), cy = gy + Math.floor(i / cols) * pitch - WH.scroll, sel = selItem && selItem.id === it.id; if (cy + chh < gy - 10 || cy > gy + gh + 10) return;
        card(cx, cy, cw, chh, sel);
        if (tab === 0) {
          UI.image(img(it.id), cx + 32, cy + 2, 132, 66);
          UI.text(it.name, cx + 12, cy + 84, { size: UI.SIZE.body, weight: '700' });
          UI.text('×' + d.inv[it.id] + ((d.rot[it.id] || 0) ? ' · 臭' + d.rot[it.id] : ''), cx + cw - 12, cy + 84, { size: UI.SIZE.body, weight: '700', align: 'right', color: C.fire });
          B_tag(cx + 12, cy + 96, 20, Data.RARITY[it.rarity].name, RC(it.rarity));
          const pw = UI.measure('' + it.price, UI.SIZE.cap, '700'); UI.text('' + it.price, cx + cw - 12, cy + 107, { size: UI.SIZE.cap, weight: '700', color: C.fire, align: 'right', shadow: false }); UI.art('coin', cx + cw - 24 - pw, cy + 107, 20);
        } else {
          UI.art(artOf(tab, it), cx + cw / 2, cy + 42, 64);
          UI.text(it.name, cx + cw / 2, cy + 84, { size: UI.SIZE.body, weight: '700', align: 'center' });
          if (tab <= 2) UI.text(statOf(tab, it), cx + cw / 2, cy + 105, { size: UI.SIZE.cap, color: C.dim, align: 'center', weight: '600', shadow: false });
          if (tab === 1 && d.broken[it.id]) B_tag(cx + 8, cy + 8, 22, '已损坏', C.coral);
          else if (isEq(tab, it)) B_tag(cx + 8, cy + 8, 22, '使用中', C.jade);
          if (tab >= 3) { const cnt = '×' + countOf(tab, it); B_tag(cx + cw - 8 - B_tagW(cnt, 22), cy + 8, 22, cnt, C.fire); }
        }
      });
      g.restore(); UI.region(gx, gy, gw, gh, { down: () => { WH.ss = WH.scroll; }, move: (px, py, dx, dy) => { WH.scroll = WH.ss - dy; }, tap: (px, py) => { const col = Math.floor((px - gx) / (cw + gap)), row = Math.floor((py - gy + WH.scroll) / pitch), i = row * cols + col; if (col >= 0 && col < cols && list[i]) { WH.sel[tab] = list[i].id; } } });
      // detail
      const dx = x + 660, dw = x + P.w - 24 - dx, dy = gy, dh = 446; card(dx, dy, dw, dh, false); if (!selItem) { UI.modalEnd(); return; } const it = selItem, cxm = dx + dw / 2;
      if (tab === 0) {
        const n = d.inv[it.id]; UI.image(img(it.id), dx + (dw - 300) / 2, dy + 10, 300, 150); UI.text(it.name, cxm, dy + 188, { size: UI.SIZE.title, align: 'center', weight: '700' }); UI.text(Data.RARITY[it.rarity].name, cxm, dy + 216, { size: UI.SIZE.cap, align: 'center', color: RC(it.rarity), weight: '700', ls: 4, shadow: false });
        const rn = d.rot[it.id] || 0;
        UI.text(`库存 ${n} 条${rn ? '　臭鱼 ' + rn + ' 条' : ''}`, dx + 24, dy + 248, { size: UI.SIZE.body, weight: '600', color: rn ? C.coral : C.dim, shadow: false }); const pw = UI.measure(`${it.price}/条`, UI.SIZE.body, '700'); UI.text(`${it.price}/条`, dx + dw - 24, dy + 248, { size: UI.SIZE.body, weight: '700', color: C.fire, align: 'right' }); UI.art('coin', dx + dw - 24 - pw - 22, dy + 248, 26);
        if (n > 0) {
          const sq = Math.max(1, Math.min(n, WH.sq[it.id] || 1)); UI.stepper(dx + (dw - 150) / 2, dy + 264, 150, sq, 1, n, v => { WH.sq[it.id] = v; });
          UI.button(dx + 20, dy + 320, dw - 40, 52, `出售 ${sq} 条  +${sq * it.price}`, 'fire', () => { const v = Save.sell(it.id, sq); WH.sq[it.id] = 1; Sfx.play('coin'); UI.pushToast(`出售 +${v}`, C.fire); }, { size: UI.SIZE.body });
          if (rn) {
            const bw = (dw - 52) / 2;
            UI.button(dx + 20, dy + 382, bw, 40, `全部出售  +${n * it.price}`, 'blue', () => Game.open('confirm', { title: '确认出售', body: `确定出售全部 ${n} 条${it.name}？预计 +${n * it.price} 金币。`, yes: '全部出售', onYes: () => { const v = Save.sell(it.id, n); WH.sq[it.id] = 1; Sfx.play('coin'); UI.pushToast(`出售 +${v}`, C.fire); } }), { size: UI.SIZE.label });
            UI.button(dx + 32 + bw, dy + 382, bw, 40, `清理臭鱼 +${rn * Save.rotPrice(it.id)}`, 'danger', () => { const v = Save.rotSell(it.id); Sfx.play('coin'); UI.pushToast(`臭鱼清理 +${v}`, C.dim); }, { size: UI.SIZE.label });
          } else UI.button(dx + 20, dy + 382, dw - 40, 40, `全部出售  +${n * it.price}`, 'blue', () => Game.open('confirm', { title: '确认出售', body: `确定出售全部 ${n} 条${it.name}？预计 +${n * it.price} 金币。`, yes: '全部出售', onYes: () => { const v = Save.sell(it.id, n); WH.sq[it.id] = 1; Sfx.play('coin'); UI.pushToast(`出售 +${v}`, C.fire); } }), { size: UI.SIZE.label });
        } else {
          UI.text('新鲜鱼已卖完，只剩臭鱼', cxm, dy + 296, { size: UI.SIZE.label, align: 'center', color: C.coral, weight: '600', shadow: false });
          UI.button(dx + 20, dy + 382, dw - 40, 40, `清理臭鱼 +${rn * Save.rotPrice(it.id)}`, 'danger', () => { const v = Save.rotSell(it.id); Sfx.play('coin'); UI.pushToast(`臭鱼清理 +${v}`, C.dim); }, { size: UI.SIZE.label });
        }
        let total = 0; for (const o of list) total += d.inv[o.id] * o.price + (d.rot[o.id] || 0) * Save.rotPrice(o.id); UI.button(gx, y + P.h - 80, 300, 52, `一键出售全部  +${fmt(total)}`, 'jade', () => Game.open('confirm', { title: '确认出售', body: `确定出售仓库里全部鱼类？预计 +${fmt(total)} 金币。`, yes: '一键出售', onYes: () => { const v = Save.sellAll(); Sfx.play('coin'); UI.pushToast(`出售完成 +${v}`, C.fire); } }), { size: UI.SIZE.body });
      } else {
        UI.art(artOf(tab, it), cxm, dy + 84, 136); UI.text(it.name, cxm, dy + 176, { size: UI.SIZE.title, align: 'center', weight: '700' });
        if (tab <= 3) UI.text(statOf(tab, it), cxm, dy + 208, { size: UI.SIZE.label, align: 'center', color: C.sky, weight: '700', shadow: false }); if (tab >= 3) UI.text(`拥有 ${countOf(tab, it)}`, cxm, dy + 234, { size: UI.SIZE.label, align: 'center', color: C.fire, weight: '700', shadow: false });
        if (tab === 1 && d.broken[it.id]) UI.text('状态：已损坏，需在商城修复', cxm, dy + 234, { size: UI.SIZE.cap, align: 'center', color: C.coral, weight: '700', shadow: false });
        UI.wrap(it.desc, dx + 28, dy + 262, dw - 56, 30, UI.SIZE.body, C.dim);
        if (tab <= 2) { if (tab === 1 && d.broken[it.id]) UI.button(dx + 24, dy + 378, dw - 48, 50, '已损坏 · 去修复', 'danger', () => Game.open('shop', 0), { size: UI.SIZE.body }); else if (isEq(tab, it)) UI.button(dx + 24, dy + 378, dw - 48, 50, '使用中', 'dim', null, { size: UI.SIZE.body }); else UI.button(dx + 24, dy + 378, dw - 48, 50, '装备', 'jade', () => { Save.equip(KINDS[tab], it.id); Sfx.play('catch', { gain: .5 }); }, { size: UI.SIZE.head }); }
        else if (tab === 3) { if (isEq(tab, it)) UI.button(dx + 24, dy + 378, (dw - 60) / 2, 50, '卸下', 'ghost', () => Save.unequipBait(), { size: UI.SIZE.body }); else UI.button(dx + 24, dy + 378, (dw - 60) / 2, 50, '装备', 'jade', () => { Save.equip('bait', it.id); Sfx.play('catch', { gain: .5 }); }, { size: UI.SIZE.body }); UI.button(dx + 36 + (dw - 60) / 2, dy + 378, (dw - 60) / 2, 50, '补充', 'fire', () => Game.open('shop', 2), { size: UI.SIZE.body }); }
        else { if (it.id === 'energy') UI.button(dx + 24, dy + 378, dw - 48, 50, '使用', (d.items.energy > 0 && d.energy < Data.CFG.energyMax) ? 'jade' : 'dim', () => { if (Save.useItem('energy')) { Sfx.play('coin'); UI.pushToast('体力 +30', C.jade); } }, { size: UI.SIZE.head }); else UI.button(dx + 24, dy + 378, dw - 48, 50, it.id === 'hourglass' ? '开局自动使用' : '钓鱼时在道具槽使用', 'dim', null, { size: UI.SIZE.label }); }
      }
      UI.modalEnd();
    }
  };
  // ---------- shop ----------
  const SH = { tab: 0, qty: {}, sx: 0, ss: 0 };
  const STABS = [['鱼竿', 'rod'], ['钓钩', 'hook'], ['鱼饵', 'worm'], ['道具', 'potion'], ['钓具', 'net']];
  const shop = {
    draw() {
      const { x, y } = frame('商城', () => Game.close()), d = Save.d, g = UI.ctx;
      // 顶部品类 Tab：面板里不再重复显示金币/钻石（主界面右上角已经有了），右侧只留关闭按钮的位置
      const tw = Math.max(104, (P.w - 48 - 60 - 4 * 10) / 5);
      STABS.forEach(([lab, ic], i) => B_tab(x + 24 + i * (tw + 10), y + 20, tw, 44, lab, SH.tab === i, { icon: ic, tap: () => { SH.tab = i; SH.sx = 0; } }));
      const list = [Data.RODS, Data.HOOKS, Data.BAITS, Data.ITEMS, Data.GEAR][SH.tab], kind = ['rod', 'hook', 'bait', 'item', 'gear'][SH.tab], cw = 316, ch = P.h - 108, gap = 26, total = list.length * cw + (list.length - 1) * gap, view = P.w - 48, cy = y + 84;
      const maxS = Math.max(0, total - view); SH.sx = Math.max(0, Math.min(maxS, SH.sx)); const sx = total <= view ? x + (P.w - total) / 2 : x + 24 - SH.sx;
      if (maxS > 0) UI.region(x + 24, cy, view, ch, { down: () => { SH.ss = SH.sx; }, move: (px, py, dx) => { SH.sx = SH.ss - dx; } });
      g.save(); g.beginPath(); g.rect(x + 8, cy - 10, P.w - 16, ch + 24); g.clip();
      list.forEach((it, i) => { const cx = sx + i * (cw + gap); if (cx > x + P.w || cx + cw < x) return; const own = kind === 'rod' ? d.ownRods.includes(it.id) : kind === 'hook' ? d.ownHooks.includes(it.id) : false, using = (kind === 'rod' && d.rod === it.id) || (kind === 'hook' && d.hook === it.id);
        card(cx, cy, cw, ch, using); const art = (kind === 'item' || kind === 'gear') ? it.id : Art.keyFor(kind, it);
        // 展台：渔火玻璃渐变色块 + 实物小图（不再用圆形底盘）
        UI.fillRR(cx + 18, cy + 18, cw - 36, 150, 14, UI.vgrad(cy + 18, 150, 'rgba(211,233,248,.75)', 'rgba(236,247,253,.75)'), C.line, 1); UI.art(art, cx + cw / 2, cy + 93, 124);
        UI.text(it.name, cx + cw / 2, cy + 194, { size: UI.SIZE.head, align: 'center', weight: '700' }); UI.wrap(it.desc, cx + 24, cy + 226, cw - 48, 24, UI.SIZE.cap, C.dim);
        if (kind === 'rod' && d.broken[it.id]) B_tag(cx + cw - 16 - B_tagW('已损坏', 24), cy + 16, 24, '已损坏', C.coral);
        if (kind === 'rod') UI.text(`竿体强度 ×${it.power.toFixed(2)}`, cx + cw / 2, cy + 300, { size: UI.SIZE.label, align: 'center', color: C.sky, weight: '700', shadow: false });
        if (kind === 'hook') UI.text(`判定范围 +${Math.round((it.radius - 1) * 100)}%`, cx + cw / 2, cy + 300, { size: UI.SIZE.label, align: 'center', color: C.sky, weight: '700', shadow: false });
        const multi = kind === 'bait' || kind === 'gear' || (kind === 'item' && !it.gem), key = kind + it.id, qty = multi ? (SH.qty[key] || 1) : 1, by = cy + ch - 62;
        if (multi) { UI.stepper(cx + (cw - 150) / 2, cy + 316, 150, qty, 1, 99, v => { SH.qty[key] = v; }); const st = '库存 ' + (kind === 'bait' ? d.baits[it.id] || 0 : d.items[it.id] || 0); B_tag(cx + cw - 16 - B_tagW(st, 24), cy + 16, 24, st, C.fire); }
        if (kind === 'rod' && d.broken[it.id]) { const rc = Save.repairCost(it.id); UI.button(cx + 28, by, cw - 56, 50, rc > 0 ? '修复  ' + rc : '免费修复', 'fire', () => { const e = Save.repairRod(it.id); if (e) { UI.pushToast(e === '金币不足' ? '金币不足，可去任务-签到领取' : e, C.coral); Sfx.play('fail'); } else { UI.pushToast('修复完成 · ' + it.name, C.jade); Sfx.play('coin'); } }, { size: UI.SIZE.body, art: rc > 0 ? 'coin' : null, iconSize: 32 }); }
        else if (using) UI.button(cx + 28, by, cw - 56, 50, '使用中', 'dim', null, { size: UI.SIZE.body });
        else if (own) UI.button(cx + 28, by, cw - 56, 50, '装备', 'jade', () => { Save.equip(kind, it.id); Sfx.play('catch', { gain: .5 }); }, { size: UI.SIZE.head });
        else { const tot = it.gem ? it.gem * qty : it.price * qty; UI.button(cx + 28, by, cw - 56, 50, String(tot), 'fire', () => { const e = Save.buy(kind, it, qty); if (e) { UI.pushToast(e, C.coral); Sfx.play('fail'); } else { UI.pushToast(multi ? `已购买 ${it.name} ×${qty}` : `已购买 ${it.name}`, C.jade); Sfx.play('coin'); } }, { size: UI.SIZE.head, art: it.gem ? 'gem' : 'coin', iconSize: 36 }); }
      });
      g.restore();
      UI.modalEnd();
    }
  };
  // ---------- codex ----------
  const CX = { sel: 'crucian', cat: 0, scroll: 0, ss: 0 };
  const codex = {
    draw() {
      const { x, y } = frame('图鉴', () => Game.close()), d = Save.d, g = UI.ctx, cats = [['鱼类', 'fish', true], ['鱼竿', 'rod', false], ['船只', 'shop', false], ['鱼饵', 'worm', false]], tw = 130;
      cats.forEach(([lab, ic, ok], i) => B_tab(x + 24 + i * (tw + 10), y + 20, tw, 44, lab, CX.cat === i, { icon: ok ? ic : 'lock', tap: ok ? () => { CX.cat = i; } : () => UI.pushToast('即将开放', C.fire) }));
      const seen = Data.FISH.filter(f => d.seen[f.id]).length, rate = seen / Data.FISH.length;
      UI.text(`收集 ${seen}/${Data.FISH.length}`, x + P.w - 296, y + 42, { size: UI.SIZE.label, align: 'right', weight: '700', color: C.dim, shadow: false }); UI.lineBar(x + P.w - 284, y + 29, 160, rate, { jade: true, h: 26 });
      if (CX.cat !== 0) { UI.empty('book_empty', x + P.w / 2, y + 250, '即将开放', '更多品类正在整理中', { size: 150 }); UI.modalEnd(); return; }
      const gx = x + 24, gy = y + 78, cols = 4, cw = 124, gap = 10, ch = 104, gh = 446;
      const rowsN = Math.ceil(Data.FISH.length / cols), maxS = Math.max(0, rowsN * (ch + gap) - gap - gh); CX.scroll = Math.max(0, Math.min(maxS, CX.scroll)); g.save(); g.beginPath(); g.rect(gx - 4, gy - 4, cols * (cw + gap) + 4, gh + 8); g.clip(); UI.region(gx - 4, gy - 4, cols * (cw + gap) + 4, gh + 8, { down: () => { CX.ss = CX.scroll; }, move: (px, py, dx, dy) => { CX.scroll = CX.ss - dy; } });
      Data.FISH.forEach((f, i) => { const cx = gx + (i % cols) * (cw + gap), cy = gy + Math.floor(i / cols) * (ch + gap) - CX.scroll, s = d.seen[f.id]; if (cy > gy + gh + 4 || cy + ch < gy - 4) return; card(cx, cy, cw, ch, CX.sel === f.id); if (s) UI.image(img(f.id), cx + 6, cy + 6, 112, 56); else B_sil(cx + 6, cy + 6, 112, 56); UI.text(s ? f.name : '？？？', cx + cw / 2, cy + 82, { size: UI.SIZE.cap, align: 'center', weight: '700', color: s ? C.text : C.faint }); g.fillStyle = s ? RC(f.rarity) : 'rgba(16,50,74,.14)'; UI.rr(cx + 16, cy + ch - 9, cw - 32, 4, 2); g.fill(); UI.region(cx, cy, cw, ch, { tap: () => { CX.sel = f.id; }, down: () => { CX.ss = CX.scroll; }, move: (px, py, dx, dy) => { CX.scroll = CX.ss - dy; } }); }); g.restore();
      const f = Data.byId[CX.sel], s = d.seen[f.id], dx = x + 566, dw = x + P.w - 24 - dx, dh = 446; card(dx, gy, dw, dh, false);
      // 展台 + 鱼图：未捕获用剪影插图
      UI.fillRR(dx + 16, gy + 8, dw - 32, 120, 14, UI.vgrad(gy + 8, 120, 'rgba(211,233,248,.75)', 'rgba(236,247,253,.75)'), C.line, 1);
      if (s) UI.image(img(f.id), dx + (dw - 240) / 2, gy + 8, 240, 120); else B_sil(dx + (dw - 240) / 2, gy + 8, 240, 120);
      const ty = gy + 154, rn = Data.RARITY[f.rarity].name, rw = Math.ceil(UI.measure(rn, UI.SIZE.cap, '700') + 22);
      UI.text(s ? f.name : '？？？', dx + 20, ty, { size: UI.SIZE.title, weight: '700' });
      if (s) UI.stars(dx + 20 + UI.measure(f.name, UI.SIZE.title, '700') + 22, ty, f.rarity + 1, 16, C.fire);
      tag(dx + dw - 20 - rw, ty - 13, rw, rn, RC(f.rarity));
      if (!s) { UI.text('尚未捕获，去试试吧', dx + 20, ty + 34, { size: UI.SIZE.label, color: C.dim }); UI.modalEnd(); return; }
      UI.text(f.sci, dx + 20, ty + 26, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false });
      if (typeof Quests !== 'undefined') { const rc = (d.rec && d.rec[f.id]) || { best: 0, n: [0, 0, 0, 0] }, ry = gy + 200; UI.fillRR(dx + 16, ry, dw - 32, 30, 15, 'rgba(255,255,255,.9)', C.line, 1); UI.text(`最大 ${rc.best ? rc.best + 'kg' : '—'}`, dx + 30, ry + 16, { size: UI.SIZE.cap, weight: '700', color: C.fire, shadow: false }); for (let i = 0; i < 4; i++) { const qx = dx + 130 + i * 52; g.beginPath(); g.arc(qx, ry + 15, 5, 0, 6.3); g.fillStyle = Quests.QCOL[i]; g.fill(); UI.text('' + ((rc.n && rc.n[i]) || 0), qx + 10, ry + 16, { size: UI.SIZE.cap, weight: '700', shadow: false }); } UI.text('经验 +' + Save.expFor(f.id), dx + dw - 30, ry + 16, { size: UI.SIZE.cap, align: 'right', color: C.sky, weight: '700', shadow: false }); }
      // 资料行：key 用渔火色小标题，value 走自动折行；文案已精简，字号提到 19 保证清晰
      g.save(); UI.rr(dx + 8, gy + 236, dw - 16, dh - 244, 10); g.clip();
      let yy = gy + 244; const row = (k, v) => { UI.text(k, dx + 20, yy, { size: UI.SIZE.label, color: C.fire, weight: '700', ls: 2, shadow: false }); yy = UI.wrap(v, dx + 82, yy, dw - 102, 24, UI.SIZE.label, C.text) + 6; };
      row('科属', f.family); row('体重', `${f.kg[0]} – ${f.kg[1]} kg`); row('栖息', f.habitat); row('食性', f.diet); row('习性', f.habit);
      g.restore();
      UI.modalEnd();
    }
  };
  // ---------- tasks: daily quests + achievements (logic in quests.js) ----------
  const TK = { tab: 0, scroll: 0, ss: 0 };
  // 任务进度条：统一走鱼线浮漂条（达成时换成青瓷色）
  const bar = (x, y, w, f, done) => UI.lineBar(x, y, w, f, { h: 24, jade: !!done });
  // 奖励小胶囊：货币 / 道具各一枚胶囊，图标走彩色实物小图
  const chipList = r => { const list = []; if (r.coins) list.push(['coin', '' + r.coins]); if (r.gems) list.push(['gem', '' + r.gems]); if (r.item && r.n) list.push([r.item, '×' + r.n]); return list; };
  const chipW = t => Math.ceil(UI.measure(t, UI.SIZE.cap, '700') + 44);
  // 奖励胶囊总宽：奖励数量不定（最多 3 个），先量出总宽再从按钮左侧往左排，避免第三个胶囊被「进行中」按钮压住
  const chipsW = r => { const l = chipList(r); return l.length ? l.reduce((a, c) => a + chipW(c[1]) + 8, 0) - 8 : 0; };
  function chips(r, x, y) { for (const [a, t] of chipList(r)) { const w = chipW(t); UI.fillRR(x, y - 16, w, 32, 16, 'rgba(255,255,255,.9)', C.line, 1); UI.art(a, x + 19, y, 24); UI.text(t, x + 34, y + 1, { size: UI.SIZE.cap, weight: '700', color: C.fire, shadow: false }); x += w + 8; } return x; }
  function claimBtn(x, y, state, tap) { if (state === 2) UI.button(x, y, 124, 46, '已领取', 'dim', null, { size: UI.SIZE.label, icon: 'check', iconSize: 18 }); else if (state === 1) UI.button(x, y, 124, 46, '领取', 'fire', () => { tap(); Sfx.play('coin'); }, { size: UI.SIZE.body }); else UI.button(x, y, 124, 46, '进行中', 'ghost', null, { size: UI.SIZE.label }); }
  const tasks = {
    draw() {
      const { x, y } = frame('任务', () => Game.close()), g = UI.ctx, Q = Quests, daily = Q.daily(), ach = Q.achList(), grow = Q.growList(), coll = Q.collList(), dp = daily.filter(t => !t.claimed && t.prog >= t.tgt).length + (Q.chestReady() ? 1 : 0), gp = grow.filter(a => a.can).length, cp = coll.filter(a => a.can).length, ap = ach.filter(a => a.can).length, sp = Q.signReady() ? 1 : 0;
      const tw = (P.w - 48 - 60 - 4 * 10) / 5;
      [['每日任务', 'task', dp], ['成长', 'rod', gp], ['收集', 'basket', cp], ['成就', 'trophy', ap], [Q.signDone() ? '每日签到' : '七日签到', 'coin', sp]].forEach(([lab, ic, n], i) => B_tab(x + 24 + i * (tw + 10), y + 20, tw, 44, lab, TK.tab === i, { icon: ic, badge: n, tap: () => { TK.tab = i; TK.scroll = 0; } }));
      const cx = x + 24, cw = P.w - 48, cy = y + 78, ch = 446;
      if (TK.tab === 0) {
        daily.forEach((t, i) => {
          const ry = cy + i * 72;
          card(cx, ry, cw, 66, false);
          UI.fillRR(cx + 14, ry + 11, 44, 44, 12, 'rgba(232,135,28,.12)'); UI.icon('task', cx + 36, ry + 33, 24, C.fire);
          UI.text(Q.dailyText(t), cx + 72, ry + 22, { size: UI.SIZE.body, weight: '700' });
          bar(cx + 72, ry + 38, 280, t.prog / t.tgt, t.prog >= t.tgt);
          UI.text(`${t.prog}/${t.tgt}`, cx + 364, ry + 49, { size: UI.SIZE.cap, weight: '700', color: C.dim, shadow: false });
          chips(t.r, cx + cw - 150 - chipsW(t.r), ry + 33);
          claimBtn(cx + cw - 138, ry + 10, t.claimed ? 2 : t.prog >= t.tgt ? 1 : 0, () => Q.claimDaily(i));
        });
        const ry2 = cy + daily.length * 72 + 4, ready = Q.chestReady(), done = Q.chestClaimed(), got = daily.filter(t => t.claimed).length;
        card(cx, ry2, cw, 66, ready); UI.fillRR(cx + 14, ry2 + 11, 44, 44, 12, 'rgba(95,208,184,.12)'); UI.icon('basket', cx + 36, ry2 + 33, 24, C.jade); UI.text('今日全勤宝箱', cx + 72, ry2 + 22, { size: UI.SIZE.body, weight: '700' }); UI.text(`已领取 ${got}/${daily.length} 个每日任务`, cx + 72, ry2 + 48, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false });
        chips(Q.CHEST, cx + cw - 150 - chipsW(Q.CHEST), ry2 + 33);
        claimBtn(cx + cw - 138, ry2 + 10, done ? 2 : ready ? 1 : 0, () => Q.claimChest()); UI.modalEnd(); return;
      }
      if (TK.tab === 4) {
        if (Q.signDone()) {
          const can = Q.dailySignReady(), ry = cy + 110;
          card(cx, ry, cw, 130, can);
          UI.fillRR(cx + 22, ry + 33, 64, 64, 16, 'rgba(232,135,28,.12)'); UI.art('coin', cx + 54, ry + 65, 52);
          UI.text('每日签到', cx + 108, ry + 42, { size: UI.SIZE.head, weight: '700' });
          UI.text('每天登录可领取一次，次日零点后刷新', cx + 108, ry + 72, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false });
          UI.text('奖励', cx + 108, ry + 102, { size: UI.SIZE.cap, color: C.faint, weight: '700', ls: 2, shadow: false });
          chips(Q.SIGN_DAILY, cx + 156, ry + 102);
          if (can) UI.button(cx + cw - 150, ry + 40, 134, 50, '领取', 'fire', () => { if (Q.claimDailySign()) Sfx.play('coin'); }, { size: UI.SIZE.body });
          else UI.button(cx + cw - 150, ry + 40, 134, 50, '已领取', 'dim', null, { size: UI.SIZE.label });
          UI.modalEnd(); return;
        }
        Q.signList().forEach((s, i) => {
          const ry = cy + i * 58;
          card(cx, ry, cw, 52, s.can);
          UI.text(`第 ${s.day} 天`, cx + 20, ry + 32, { size: UI.SIZE.body, weight: '700', color: s.done ? C.dim : C.text });
          chips(s.rew, cx + 150, ry + 26);
          if (s.done) UI.button(cx + cw - 132, ry + 7, 116, 38, '已领取', 'dim', null, { size: UI.SIZE.label, icon: 'check', iconSize: 16 });
          else if (s.can) UI.button(cx + cw - 132, ry + 7, 116, 38, '领取', 'fire', () => { if (Q.claimSign()) Sfx.play('coin'); }, { size: UI.SIZE.label });
          else UI.button(cx + cw - 132, ry + 7, 116, 38, s.wait ? '明天再来' : '未开启', 'ghost', null, { size: UI.SIZE.cap });
        });
        UI.modalEnd(); return;
      }
      const listView = (items, claim) => {
        const order = items.slice().sort((a, b) => (b.can - a.can) || (a.done - b.done)), rh = 76, gap = 8, maxS = Math.max(0, order.length * (rh + gap) - gap - ch); TK.scroll = Math.max(0, Math.min(maxS, TK.scroll));
        if (!order.length) { UI.empty('task_empty', cx + cw / 2, cy + ch / 2 - 24, '还没有任务', '更多任务正在路上', { size: 150 }); return; }
        UI.region(cx, cy, cw, ch, { down: () => { TK.ss = TK.scroll; }, move: (px, py, dx, dy) => { TK.scroll = TK.ss - dy; } }); g.save(); g.beginPath(); g.rect(cx - 4, cy - 2, cw + 8, ch + 4); g.clip();
        order.forEach((a, i) => { const ry = cy + i * (rh + gap) - TK.scroll; if (ry + rh < cy - 4 || ry > cy + ch + 4) return; card(cx, ry, cw, rh, a.can);
          UI.text(a.name, cx + 20, ry + 26, { size: UI.SIZE.body, weight: '700', color: a.done ? C.dim : C.text }); UI.text(a.desc, cx + 20, ry + 55, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false });
          bar(cx + 330, ry + 26, 200, a.done ? 1 : a.v / a.tgt, a.done || a.can); UI.text(a.done ? '已完成' : `${a.v}/${a.tgt}`, cx + 330, ry + 57, { size: UI.SIZE.cap, weight: '700', color: C.dim, shadow: false });
          if (!a.done) chips(a.rew, cx + 500, ry + 38); claimBtn(cx + cw - 144, ry + 15, a.done ? 2 : a.can ? 1 : 0, () => claim(a.id)); });
        g.restore();
        if (maxS > 0) { const th = Math.max(30, ch * ch / (ch + maxS)); UI.fillRR(cx + cw + 6, cy + (ch - th) * TK.scroll / maxS, 4, th, 2, 'rgba(16,50,74,.3)'); }
      };
      if (TK.tab === 1) listView(grow, Q.claimGrow);
      else if (TK.tab === 2) listView(coll, Q.claimColl);
      else listView(ach, Q.claimAch);
      UI.modalEnd();
    }
  };
  // ---------- wechat login (first launch) ----------
  const login = {
    draw() {
      const W = 840, H = 400, lw = 300, g = UI.ctx, { x, y } = panelXY(W, H);
      UI.modalBegin();
      dim();
      UI.region(0, 0, UI.W, UI.H, { tap: () => { Save.d.loginPrompted = true; Save.commit(); Cloud.hideButton(); Game.close(); } });
      UI.panel(x, y, W, H, { r: 20 });
      // 左栏：月夜湖面主视觉 + 微信徽标，说明「登录能带来什么」
      g.save(); UI.rr(x, y, W, H, 20); g.clip(); g.fillStyle = UI.vgrad(y, H, 'rgba(214,235,250,.96)', 'rgba(190,217,238,.96)'); g.fillRect(x, y, lw, H); g.restore();
      UI.hair(x + lw, y + 20, x + lw, y + H - 20);
      // 插图绘制会重置全局透明度，包一层 save/restore 以免打断弹窗入场淡入
      g.save(); UI.illWide('hero_night', x + 16, y + 40, lw - 32, 152, { r: 14 }); UI.ill('wx', x + lw / 2 - 44, y + 214, 88, 88); g.restore();
      UI.text('把渔获带上云端', x + lw / 2, y + 328, { size: A_SIZE.label, color: C.dim, align: 'center', weight: '600' });
      UI.ribbon(x + W / 2, y - 76, '微信登录');
      closeBtn(x, y, W, () => { Save.d.skipLogin = true; Save.d.loginPrompted = true; Save.commit(); Cloud.hideButton(); Game.close(); });
      const rx = x + lw + 36, rw = W - lw - 36 - 40;
      UI.text('登录后云端存档', rx, y + 76, { size: A_SIZE.head, weight: '800' });
      UI.wrap('仓库、图鉴、钓鱼日记都会自动同步到云端，换手机重新登录微信也能完整找回。', rx, y + 120, rw, 30, A_SIZE.body, C.dim);
      const bx = rx, by = y + H - 168, bw = rw, bh = 60, sc = Platform.screen().w / UI.W;
      const done = how => {
        Cloud.hideButton();
        try {
          if (how === 'wechat' || how === 'anon') {
            if (Cloud.hasCloudSave()) {
              UI.dirty(); Game.close();
              // 只有真正切到账号档才算登录成功，避免“界面说登录了、其实还是游客档”导致修复丢失
              Cloud.adopt(true, ok => UI.pushToast(ok ? '登录成功，已恢复云端存档' : '登录未完成，请重试', ok ? C.jade : C.coral));
              return;
            }
            if (Save.hasGuestProgress()) { Game.close(); Game.open('bind'); return; }
            Cloud.startFresh()
              .then(() => UI.pushToast(how === 'anon' ? '已登录（微信未提供头像昵称）' : '登录成功，已创建新账号', C.jade))
              .catch(() => UI.pushToast('登录未完成，请重试', C.coral));
            Game.close(); return;
          }
          if (how === 'privacy') UI.pushToast('请先同意隐私保护指引后再登录', C.fire);
          else if (how === 'denied') UI.pushToast('未授权头像昵称，已跳过登录', C.fire);
          else UI.pushToast('暂未登录，可继续以游客身份游玩', C.fire);
          Game.close();
        } finally { Save.d.loginPrompted = true; Save.commit(); }
      };
      // 弹窗打开就把微信原生授权按钮挂到画布按钮上，点一次即可拉起授权（不再需要点两下）
      Cloud.arm({ left: bx * sc, top: by * sc, width: bw * sc, height: bh * sc }, done);
      UI.button(bx, by, bw, bh, '微信一键登录', 'fire', () => {
        Cloud.login({ left: bx * sc, top: by * sc, width: bw * sc, height: bh * sc }, () => UI.pushToast('请点击「微信一键登录」按钮完成授权', C.fire)).then(done).catch(() => UI.pushToast('登录失败，可稍后再试', C.coral));
      }, { size: A_SIZE.head, ls: 3, icon: 'wx' });
      UI.button(rx, y + H - 92, rw, 48, '暂不登录，先本地游玩', 'ghost', () => { Save.d.skipLogin = true; Save.d.loginPrompted = true; Save.commit(); Cloud.hideButton(); Game.close(); }, { size: A_SIZE.body });
      UI.modalEnd();
    }
  };
  // ---------- 首次绑定：游客进度是否带入微信账号 ----------
  const bind = {
    draw() {
      const W = 860, H = 400, lw = 300, g = UI.ctx, { x, y } = panelXY(W, H);
      UI.modalBegin();
      dim(); UI.panel(x, y, W, H, { r: 20 }); UI.ribbon(x + W / 2, y - 76, '微信登录');
      // 左栏：与登录页同一套主视觉，云存档插图点明「两份进度二选一」
      g.save(); UI.rr(x, y, W, H, 20); g.clip(); g.fillStyle = UI.vgrad(y, H, 'rgba(214,235,250,.96)', 'rgba(190,217,238,.96)'); g.fillRect(x, y, lw, H); g.restore();
      UI.hair(x + lw, y + 20, x + lw, y + H - 20);
      // 插图绘制会重置全局透明度，包一层 save/restore 以免打断弹窗入场淡入
      g.save(); UI.illWide('hero_night', x + 16, y + 52, lw - 32, 152, { r: 14 }); UI.ill('cloud_save', x + lw / 2 - 44, y + 226, 88, 88); g.restore();
      UI.text('两份进度，二选一', x + lw / 2, y + 340, { size: A_SIZE.label, color: C.dim, align: 'center', weight: '600' });
      closeBtn(x, y, W, () => Game.close());
      const rx = x + lw + 36, rw = W - lw - 36 - 40;
      UI.text('检测到本机游客进度', rx, y + 72, { size: A_SIZE.head, weight: '800' });
      UI.text(`Lv.${Save.d.lv} ${Save.rank()}  ·  金币 ${Save.d.coins}  ·  仓库 ${Save.invCount()} 条鱼`, rx, y + 112, { size: A_SIZE.label, color: C.fire, weight: '700' });
      UI.wrap('要把它带入这个微信账号吗？带入后游客进度会清空；选择重新开始则创建一份全新的账号存档，游客进度仍保留在本机。', rx, y + 152, rw, 30, A_SIZE.body, C.dim);
      const bwid = (rw - 16) / 2, byy = y + H - 104;
      UI.button(rx, byy, bwid, 58, '带入微信账号', 'fire', () => { Cloud.bindGuest().then(() => { UI.pushToast('登录成功，游客进度已并入账号', C.jade); Game.close(); }).catch(() => UI.pushToast('登录未完成，请重试', C.coral)); }, { size: A_SIZE.body });
      UI.button(rx + bwid + 16, byy, bwid, 58, '重新开始', 'ghost', () => { Cloud.startFresh().then(() => { UI.pushToast('登录成功，已创建新账号', C.jade); Game.close(); }).catch(() => UI.pushToast('登录未完成，请重试', C.coral)); }, { size: A_SIZE.body });
      UI.modalEnd();
    }
  };
  // ---------- 我的资料：自选头像与昵称，保存后按 openid 同步云端 ----------
  function editNick() {
    const cur = Cloud.userNick() || Save.d.name || '';
    if (typeof wx === 'undefined' || !wx.showKeyboard) { UI.pushToast('当前环境不支持修改昵称', UI.C.dim); return; }
    const onOk = res => {
      if (wx.offKeyboardConfirm) wx.offKeyboardConfirm(onOk);
      if (wx.hideKeyboard) wx.hideKeyboard({});
      const v = ((res && res.value) || '').trim().slice(0, 12);
      UI.dirty();
      if (!v) { UI.pushToast('昵称不能为空', C.coral); return; }
      if (v === cur) return;
      Cloud.setProfile(v, '').then(r => UI.pushToast(r && r.ok ? '昵称已更新' : '昵称已更新（仅本机生效）', r && r.ok ? C.jade : C.fire));
    };
    if (wx.onKeyboardConfirm) wx.onKeyboardConfirm(onOk);
    wx.showKeyboard({ defaultValue: cur, maxLength: 12, multiple: false, confirmHold: true,
      fail: () => { if (wx.offKeyboardConfirm) wx.offKeyboardConfirm(onOk); UI.pushToast('无法打开键盘，请重试', C.coral); } });
  }

  function pickAvatar() {
    Cloud.pickAvatar(file => {
      if (!file) { UI.pushToast('头像上传失败，请重试', C.coral); return; }
      Cloud.setProfile('', file).then(r => UI.pushToast(r && r.ok ? '头像已更新' : '头像已更新（仅本机生效）', r && r.ok ? C.jade : C.fire));
    });
  }

  const profile = {
    draw() {
      const g = UI.ctx, W = 560, H = 420, x = (UI.W - W) / 2, y = 130;
      UI.modalBegin();
      dim();
      UI.region(0, 0, UI.W, UI.H, { tap: () => Game.close() });
      UI.panel(x, y, W, H, { r: 20 });
      UI.ribbon(UI.W / 2, y - 74, '我的资料');
      UI.button(x + W - 66, y + 16, 48, 48, null, 'ghost', () => Game.close(), { icon: 'close', iconSize: 20, r: 24 });

      const cx = x + W / 2, cy = y + 112, r = 56, im = Cloud.avatarImg();
      // 头像：渔火渐变环；投影用偏移色块代替 shadowBlur
      g.beginPath(); g.arc(cx, cy + 5, r + 4, 0, 6.3); g.fillStyle = 'rgba(20,60,90,.2)'; g.fill();
      g.beginPath(); g.arc(cx, cy, r + 4, 0, 6.3); g.fillStyle = UI.vgrad(cy - r, r * 2, C.fire, C.fire2); g.fill();
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.clip();
      if (im) g.drawImage(im, cx - r, cy - r, r * 2, r * 2);
      else {
        g.fillStyle = UI.vgrad(cy - r, r * 2, C.n3, C.n1); g.fillRect(cx - r, cy - r, r * 2, r * 2);
        g.save(); g.translate(cx, cy); g.scale(r / 34, r / 34);
        g.fillStyle = '#f2d6b4'; g.beginPath(); g.arc(0, 7, 18, 0, 6.3); g.fill();
        g.fillStyle = C.text; g.beginPath(); g.ellipse(0, -7, 31, 10, 0, 0, 6.3); g.fill();
        g.beginPath(); g.arc(0, -13, 16, Math.PI, 0); g.fill();
        g.fillStyle = C.sky; g.fillRect(-35, -9, 70, 3);
        g.restore();
      }
      g.restore();
      UI.region(cx - r, cy - r, r * 2, r * 2, { tap: pickAvatar });
      UI.text('点击头像更换', cx, cy + r + 22, { size: A_SIZE.cap, align: 'center', color: C.dim, weight: '700' });

      const nick = Cloud.userNick() || Save.d.name || '钓鱼人';
      UI.text(nick, cx, cy + r + 62, { size: A_SIZE.title, align: 'center', weight: '800' });
      UI.region(cx - 140, cy + r + 40, 280, 44, { tap: editNick });
      UI.button(cx - 130, cy + r + 96, 260, 52, '修改昵称', 'blue', editNick, { size: A_SIZE.body });
      UI.wrap('头像与昵称保存在云端账号，换设备或重新登录后会自动恢复。', x + 48, y + H - 70, W - 96, 22, A_SIZE.cap, C.faint);
      UI.modalEnd();
    }
  };
  // ---------- 账号面板：设置项已合并到这里（游客态不展示云存档与退出登录） ----------
  const AC = { scroll: 0, start: 0 };
  const account = {
    draw() {
      const g = UI.ctx, R = UI.panelRect(UI.W), bx = 84 + (UI.safeL || 0), by = Math.max(66, R.y), bw = Math.min(480, UI.W - 168), bh = Math.min(600, UI.H - by - 24);
      UI.modalBegin();
      dim(.55);
      UI.region(0, 0, UI.W, UI.H, { tap: () => Game.close() });
      g.beginPath(); g.moveTo(bx - 30, by + 26); g.lineTo(bx + 2, by + 4); g.lineTo(bx + 2, by + 48); g.closePath(); g.fillStyle = 'rgba(255,255,255,.94)'; g.fill();
      UI.panel(bx, by, bw, bh, { r: 20 });
      // 吃掉面板内部的空白点击，避免点到面板空白就关掉账号页
      UI.region(bx, by, bw, bh, {});

      const logged = typeof Cloud !== 'undefined' && Cloud.logged(), im = logged ? Cloud.avatarImg() : null;
      const cx = bx + 58, cy = by + 62, r = 34;
      // 头像：渔火渐变环；投影用偏移色块代替 shadowBlur
      g.beginPath(); g.arc(cx, cy + 4, r + 3, 0, 6.3); g.fillStyle = 'rgba(20,60,90,.2)'; g.fill();
      g.beginPath(); g.arc(cx, cy, r + 3, 0, 6.3); g.fillStyle = UI.vgrad(cy - r, r * 2, C.fire, C.fire2); g.fill();
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.clip();
      if (im) g.drawImage(im, cx - r, cy - r, r * 2, r * 2);
      else {
        g.fillStyle = UI.vgrad(cy - r, r * 2, C.n3, C.n1); g.fillRect(cx - r, cy - r, r * 2, r * 2);
        g.fillStyle = '#f2d6b4'; g.beginPath(); g.arc(cx, cy + 7, 18, 0, 6.3); g.fill();
        g.fillStyle = C.text; g.beginPath(); g.ellipse(cx, cy - 7, 31, 10, 0, 0, 6.3); g.fill(); g.beginPath(); g.arc(cx, cy - 13, 16, Math.PI, 0); g.fill();
        g.fillStyle = C.sky; g.fillRect(cx - 35, cy - 9, 70, 3);
      }
      g.restore();
      UI.region(cx - r, cy - r, r * 2, r * 2, { tap: () => Game.open(logged ? 'profile' : 'login') });
      UI.text(logged ? (Cloud.userNick() || Save.d.name) : '游客模式', bx + 106, by + 38, { size: A_SIZE.head, weight: '800' });
      UI.text(logged ? `Lv.${Save.d.lv} ${Save.rank()} · ID ${(Cloud.uuid() || '—').slice(0, 8)}` : '进度仅保存在本机', bx + 106, by + 68, { size: A_SIZE.cap, color: C.dim, weight: '600' });
      // 等级进度：统一走「鱼线 + 浮漂」进度条
      UI.lineBar(bx + 106, by + 84, 160, Math.min(1, Save.d.exp / Save.expNeed(Save.d.lv)), { h: 14, bob: 6 });

      const ax = bx + 24, ay = by + 116, aw = bw - 48;
      UI.card(ax, ay, aw, 156, false, 14);
      if (logged) {
        UI.text('云存档已开启', ax + 18, ay + 32, { size: A_SIZE.body, color: C.jade, weight: '700' });
        UI.text('自动同步 · 切后台补传', ax + 18, ay + 64, { size: A_SIZE.cap, color: C.dim, weight: '600' });
        UI.button(ax + 16, ay + 94, (aw - 44) / 2, 48, '立即同步', 'jade', () => { if (typeof Cloud !== 'undefined' && Cloud.flushNow) Cloud.flushNow(); UI.pushToast('已请求同步', C.jade); Sfx.play('coin'); }, { size: A_SIZE.label });
        UI.button(ax + 28 + (aw - 44) / 2, ay + 94, (aw - 44) / 2, 48, '退出登录', 'danger', () => Game.open('logout'), { size: A_SIZE.label });
      } else {
        UI.text('本地游玩', ax + 18, ay + 32, { size: A_SIZE.body, color: C.fire, weight: '700' });
        UI.wrap('登录后可同步云端，并带入游客进度。', ax + 18, ay + 64, aw - 36, 22, A_SIZE.cap, C.dim);
        UI.button(ax + 16, ay + 94, aw - 32, 48, '微信一键登录', 'fire', () => Game.open('login'), { size: A_SIZE.label, icon: 'wx' });
      }

      // 设置行：线性图标 + 20px 标题；开关用青瓷色，箭头用线性图标
      const rows = [
        { t: '钓鱼日记', ic: 'book', col: C.fire, tap: () => Game.open('diary') },
        { t: '音乐与音效', ic: Save.d.sound ? 'sound' : 'mute', col: C.jade, tap: () => { Save.d.sound = !Save.d.sound; Sfx.setEnabled(Save.d.sound); Save.commit(); }, toggle: true },
        // 画质档位：点击循环 低 → 中 → 高。档位只影响后处理环节与细节密度，存档不跨设备同步
        { t: '画质', ic: 'gear', col: C.sky, val: typeof Gfx !== 'undefined' ? Gfx.name() : '中', tap: () => { if (typeof Gfx === 'undefined') return; Gfx.setQ((Gfx.q() + 1) % 3); UI.pushToast('画质：' + Gfx.name(), C.fire); } },
        { t: '用户协议', ic: 'info', col: C.sky, tap: () => Game.open('info', { title: '用户协议', body: '请文明游戏、合理安排时间；未成年人应在监护人陪同下游玩。游戏内虚拟物品仅在本游戏内使用，不支持现金交易。' }) },
        { t: '隐私政策', ic: 'lock', col: C.sky, tap: () => Game.open('info', { title: '隐私政策', body: '我们仅收集微信 openid 用于账号识别；授权头像昵称后保存用于账号展示。云存档用于保存仓库、图鉴与日记，不会共享给第三方。' }) },
        { t: '适龄提示', ic: 'task', col: C.violet, tap: () => Game.open('info', { title: '适龄提示与健康忠告', body: '适龄提示：12+。健康忠告：适度游戏益脑，沉迷游戏伤身；合理安排时间，享受健康生活。' }) },
        { t: '概率公示', ic: 'fish', col: C.fire, tap: () => Game.open('info', { title: '概率公示', body: '品质：普通约 60–70%、优品约 22–28%、极品约 7–12%、金鳞约 2–3%（随鱼种、重量与提竿时机浮动）。漂流瓶 8%、铜钱 7%、宝箱 2.5%。鱼王按随机时间现身，限时挑战。随机事件互相独立。' }) },
        { t: '客服反馈', ic: 'gear', col: C.dim, tap: () => Game.open('info', { title: '客服反馈', body: '遇到登录或存档异常，请通过微信小游戏客服入口反馈，并注明设备型号、微信版本与问题时间。' }) }
      ];
      const lx = ax, ly = ay + 172, lw = aw, lh = by + bh - 20 - ly, rh = 56, gap = 8, maxS = Math.max(0, rows.length * (rh + gap) - gap - lh);
      AC.scroll = Math.max(0, Math.min(maxS, AC.scroll));
      g.save(); g.beginPath(); UI.rr(lx, ly, lw, lh, 14); g.clip();
      rows.forEach((r, i) => {
        const ry = ly + i * (rh + gap) - AC.scroll;
        if (ry + rh < ly - 4 || ry > ly + lh + 4) return;
        UI.card(lx, ry, lw, rh, false, 14);
        UI.icon(r.ic, lx + 32, ry + rh / 2, 24, r.col);
        UI.text(r.t, lx + 58, ry + rh / 2 + 1, { size: A_SIZE.body, weight: '700' });
        if (r.toggle) {
          UI.fillRR(lx + lw - 76, ry + rh / 2 - 16, 56, 32, 16, Save.d.sound ? C.jade : 'rgba(16,50,74,.18)');
          g.beginPath(); g.arc(lx + lw - (Save.d.sound ? 40 : 60), ry + rh / 2, 12, 0, 6.3); g.fillStyle = C.text; g.fill();
        } else if (r.val) { UI.text(r.val, lx + lw - 52, ry + rh / 2 + 1, { size: A_SIZE.cap, weight: '700', color: C.fire, align: 'right' }); UI.icon('arrow', lx + lw - 30, ry + rh / 2, 20, C.faint); }
        else UI.icon('arrow', lx + lw - 30, ry + rh / 2, 20, C.faint);
      });
      g.restore();
      if (maxS > 0) { const th = Math.max(28, lh * lh / (lh + maxS)); UI.fillRR(lx + lw + 6, ly + (lh - th) * AC.scroll / maxS, 4, th, 2, C.lineHi); }
      UI.region(lx, ly, lw, lh, { down: () => { AC.start = AC.scroll; }, move: (px, py, dx, dy) => { AC.scroll = Math.max(0, Math.min(maxS, AC.start - dy)); }, tap: (px, py) => { const i = Math.floor((py - ly + AC.scroll) / (rh + gap)); if (rows[i]) rows[i].tap(); } });
      UI.modalEnd();
    }
  };
  // ---------- 通用说明页 ----------
  const info = {
    draw() {
      const a = Game.infoArg || { title: '说明', body: '' };
      const { x, y } = frame(a.title, () => Game.close(), true);
      // 说明页不是空态：左下角放一枚小插图做页眉点缀，正文照旧铺满整行
      UI.ctx.save(); UI.ill('paper_tag', x + 48, y + P.h - 132, 96, 96, { alpha: .9 }); UI.ctx.restore();
      UI.wrap(a.body, x + 48, P.y + 88, P.w - 96, 32, A_SIZE.body, C.text);
      UI.button(x + P.w - 220, y + P.h - 76, 180, 50, '返回', 'fire', () => Game.close(), { size: A_SIZE.body });
      UI.modalEnd();
    }
  };
  // ---------- 首次启动隐私同意（登录/游客都必须） ----------
  const privacy = {
    draw() {
      const W = 860, H = 470, x = (UI.W - W) / 2, y = (UI.H - H) / 2, g = UI.ctx;
      UI.modalBegin();
      dim();
      UI.panel(x, y, W, H, { r: 20 }); UI.ribbon(UI.W / 2, y - 76, '用户隐私保护指引');
      // 右上角放一枚条款插图做页眉点缀，正文宽度相应让出
      g.save(); UI.ill('paper_tag', x + W - 152, y + 30, 108, 108, { alpha: .9 }); g.restore();
      UI.text('进入游戏前请先阅读并同意', x + 44, y + 68, { size: A_SIZE.head, weight: '800' });
      UI.wrap('我们会收集微信 openid 用于账号识别；如你同意授权头像昵称，会保存在账号信息中。云存档用于保存仓库、图鉴与钓鱼日记。无论使用微信登录还是游客模式，都需要先同意本指引；同意后下次进入不再弹出。', x + 44, y + 112, W - 88 - 124, 30, A_SIZE.body, C.dim);
      UI.text('用户协议 · 隐私政策 · 适龄提示 12+ · 健康游戏忠告', x + 44, y + 262, { size: A_SIZE.label, color: C.jade, weight: '700' });
      UI.button(x + 44, y + H - 96, (W - 108) / 2, 60, '同意并继续', 'fire', () => { Save.d.privacyAgreed = true; Save.commit(); Game.close(); if (Game.bootCloud) Game.bootCloud(); }, { size: A_SIZE.head, ls: 3 });
      // 拒绝即退出小游戏：不同意就不能收集 openid，也不应让玩家停在只能看、不能玩的界面
      UI.button(x + 64 + (W - 108) / 2, y + H - 96, (W - 108) / 2, 60, '拒绝', 'ghost', () => { UI.pushToast('需要同意用户隐私保护指引后才能进入游戏', C.coral); Game.exitApp(); }, { size: A_SIZE.head });
      UI.modalEnd();
    }
  };
  const logout = {
    draw() {
      const W = 620, H = 380, x = (UI.W - W) / 2, y = (UI.H - H) / 2, g = UI.ctx;
      UI.modalBegin();
      dim(); UI.panel(x, y, W, H, { r: 20 }); UI.ribbon(UI.W / 2, y - 76, '退出登录');
      // 云存档插图点明「进度还在云端」，避免误以为退出会丢档
      g.save(); UI.ill('cloud_save', x + W / 2 - 48, y + 30, 96, 96); g.restore();
      UI.text('确认退出当前微信账号？', x + W / 2, y + 156, { size: A_SIZE.head, align: 'center', weight: '800' });
      UI.wrap('退出后回到游客模式，本账号的进度已保存在云端，下次登录会自动恢复。', x + 60, y + 198, W - 120, 30, A_SIZE.body, C.dim);
      UI.button(x + 40, y + H - 86, 250, 54, '取消', 'ghost', () => Game.close(), { size: A_SIZE.body });
      UI.button(x + W - 290, y + H - 86, 250, 54, '确认退出', 'danger', () => { Cloud.logout(); UI.pushToast('已退出登录，当前为游客模式', C.fire); Game.close(); }, { size: A_SIZE.body });
      UI.modalEnd();
    }
  };
  // ---------- float tuning mini-game (调漂): add lead shots until the float shows the right number of marks (目) once the bait is on ----------
  const TUNE = { init: false, mode: 1, lead: 6, baited: false, disp: 8, vel: 0 }, MODES = [{ n: '钓浅', t: 4 }, { n: '钓半水', t: 3 }, { n: '钓底', t: 2 }], QN = { perfect: '完美', good: '良好', fair: '一般', poor: '偏差' };
  const baitMarks = () => ({ worm: 1.2, sweet: 1.6, secret: 2 })[(Save.bait() || {}).id] || 1.2, tuneMarks = () => Math.max(-1, Math.min(9, 9 - TUNE.lead * .5 - (TUNE.baited ? baitMarks() : 0)));
  const tuneGrade = () => { const e = Math.abs(tuneMarks() - MODES[TUNE.mode].t); return e <= .25 ? 'perfect' : e <= .75 ? 'good' : e <= 1.5 ? 'fair' : 'poor'; };
  const tune = {
    draw(dt) {
      UI.modalBegin();
      const W = 920, H = 540, g = UI.ctx, { x, y } = panelXY(W, H), close = () => { TUNE.init = false; Game.close(); };
      UI.dirty();   // 浮漂有弹簧动画，这个面板需要持续重绘
      if (!TUNE.init) { TUNE.init = true; TUNE.lead = Save.d.tune ? Math.max(0, Math.round((9 - Save.d.tune.marks - baitMarks()) * 2)) : 6; TUNE.baited = false; TUNE.disp = tuneMarks(); TUNE.vel = 0; }
      const tm = tuneMarks(); TUNE.vel += ((tm - TUNE.disp) * 70 - TUNE.vel * 7) * dt; TUNE.disp += TUNE.vel * dt;
      dim(); UI.panel(x, y, W, H, { r: 30 }); UI.ribbon(x + W / 2, y - 76, '调 漂'); closeBtn(x, y, W, close);
      // tank：浅色空气 + 清透水体，全部走亮色色板
      const tx = x + 30, ty = y + 30, tw = 440, th = H - 60, sy = ty + 230, cx = tx + tw / 2, PM = 18; g.save(); UI.rr(tx, ty, tw, th, 22); g.clip();
      g.fillStyle = UI.vgrad(ty, sy - ty, '#f7fcff', '#e3f3fd'); g.fillRect(tx, ty, tw, sy - ty); g.fillStyle = UI.vgrad(sy, ty + th - sy, '#8fd4ee', '#c8ecf9'); g.fillRect(tx, sy, tw, ty + th - sy);
      g.fillStyle = '#d9c39a'; g.fillRect(tx, ty + th - 22, tw, 22); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(tx, sy - 1, tw, 2);
      const top = sy - TUNE.disp * PM, tipL = 9 * PM, bodyC = top + tipL + 26, lineY = bodyC + 26, hookY = Math.min(ty + th - 40, lineY + 110);
      // scale ticks at the water line: marks above the surface
      g.font = `600 ${UI.SIZE.cap}px sans-serif`; g.fillStyle = 'rgba(16,50,74,.5)'; g.textAlign = 'left'; g.textBaseline = 'middle'; for (let i = 1; i <= 9; i++) { const yy = sy - i * PM; g.fillRect(tx + 24, yy, 12, 1.5); g.fillText(String(i), tx + 42, yy); }
      // line + lead shots + hook + bait
      g.strokeStyle = 'rgba(16,50,74,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, lineY - 4); g.lineTo(cx, hookY); g.stroke();
      for (let i = 0; i < Math.min(16, TUNE.lead); i++) { const yy = lineY + 10 + i * 5; if (yy > hookY - 14) break; const gr = g.createRadialGradient(cx - 2, yy - 2, 0, cx, yy, 5); gr.addColorStop(0, '#d8dde0'); gr.addColorStop(1, '#3a4248'); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, yy, 5, 3, 0, 0, 6.3); g.fill(); }
      g.strokeStyle = '#b8c2ca'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(cx, hookY); g.lineTo(cx, hookY + 16); g.arc(cx + 8, hookY + 16, 8, Math.PI, 0.4, true); g.stroke();
      if (TUNE.baited) { g.fillStyle = '#b86a5a'; g.beginPath(); g.ellipse(cx + 4, hookY + 22, 11, 3.4, .5, 0, 6.3); g.fill(); }
      // float: banded tip, tapered body
      const tipG = g.createLinearGradient(cx - 5, 0, cx + 5, 0); tipG.addColorStop(0, '#1a1a1a'); tipG.addColorStop(.45, '#555'); tipG.addColorStop(1, '#111');
      g.fillStyle = tipG; g.fillRect(cx - 4, top, 8, tipL); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#d8d2c0' : '#d96b2c'; g.fillRect(cx - 4, top + i * PM + 2, 8, PM - 4); }
      const bg = g.createLinearGradient(cx - 14, 0, cx + 14, 0); bg.addColorStop(0, '#0e2a26'); bg.addColorStop(.35, '#3c8a7a'); bg.addColorStop(1, '#0a1c1a'); g.fillStyle = bg; g.beginPath(); g.moveTo(cx - 4, top + tipL - 2); g.bezierCurveTo(cx - 20, bodyC - 8, cx - 15, bodyC + 22, cx, lineY); g.bezierCurveTo(cx + 15, bodyC + 22, cx + 20, bodyC - 8, cx + 4, top + tipL - 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(cx - 7, bodyC - 12, 3, 28); g.fillStyle = 'rgba(23,135,201,.12)'; g.fillRect(tx, sy, tw, 60); g.restore();
      // controls
      const rx = x + 500, bm = baitMarks(), cur = Math.max(0, tm), tg = MODES[TUNE.mode].t;
      UI.text('调目与钓目', rx, y + 52, { size: UI.SIZE.label, color: C.fire, weight: '700', ls: 3, shadow: false }); UI.text('先空钩调平，再挂饵，看露出几目', rx, y + 82, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false });
      UI.text('口诀', rx, y + 126, { size: UI.SIZE.body, weight: '700', ls: 3 }); [['钓底（线长≈水深）', '钓 2 目'], ['钓半水', '钓 3 目'], ['钓浅 / 悬浮', '钓 4 目']].forEach((r, i) => { UI.text(r[0], rx, y + 156 + i * 28, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false }); UI.text(r[1], rx + 250, y + 156 + i * 28, { size: UI.SIZE.cap, weight: '700', shadow: false }); });
      UI.text(`饵重 ${bm} 目`, rx, y + 248, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false });
      // 铅皮用步进器（左右箭头），挂饵/摘饵用线性图标按钮
      UI.text('铅皮', rx, y + 296, { size: UI.SIZE.body, weight: '700' }); UI.stepper(rx + 70, y + 274, 150, TUNE.lead, 0, 16, v => { TUNE.lead = v; });
      UI.button(rx + 240, y + 274, 150, 44, TUNE.baited ? '摘饵' : '挂饵', TUNE.baited ? 'dim' : 'blue', () => { TUNE.baited = !TUNE.baited; }, { size: UI.SIZE.label, icon: TUNE.baited ? 'close' : 'hook', iconSize: 20 });
      // 浮漂读数：鱼线进度条当目数刻度，目标目用一枚小标尺标出
      const gy = y + 336;
      UI.text(`露出  ${cur.toFixed(1)} 目` + (tm < 0 ? '（沉）' : ''), rx, gy, { size: UI.SIZE.head, weight: '700' }); UI.text(TUNE.baited ? '已挂饵：这就是钓目' : '空钩：这是调目', rx, gy + 30, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false });
      UI.lineBar(rx, gy + 48, 390, Math.min(1, cur / 9), { h: 26, jade: Math.abs(tm - tg) <= .25 });
      const mx = rx + 390 * tg / 9; g.beginPath(); g.moveTo(mx, gy + 46); g.lineTo(mx, gy + 74); g.strokeStyle = C.fire; g.lineWidth = 2; g.stroke(); UI.text(`目标 ${tg} 目`, mx, gy + 88, { size: UI.SIZE.cap, align: 'center', weight: '700', color: C.fire, shadow: false });
      UI.button(rx, y + H - 84, 390, 56, '定 漂', 'fire', () => { TUNE.baited = true; Save.d.tune = { marks: +tuneMarks().toFixed(1), t: Date.now() }; Save.commit(); UI.pushToast('已定漂 · 钓 ' + tuneMarks().toFixed(1) + ' 目', C.fire); close(); }, { size: UI.SIZE.head, ls: 8 });
      UI.modalEnd();
    }
  };
  // ---------- fishing location picker ----------
  const scenes = {
    draw() {
      const { x, y } = frame('选择钓场', () => Game.close()), g = UI.ctx, gap = 20, cw = Math.min(244, Math.floor((P.w - 48 - 3 * gap) / 4)), ch = P.h - 92, sx = x + (P.w - (4 * cw + 3 * gap)) / 2, cy = y + 68;
      // 不放说明性文案：钓场卡本身已经把难度、鱼王、鱼种说清楚了，省下的高度全部给卡片
      Data.SCENES.forEach((s, i) => { const cx = sx + i * (cw + gap); card(cx, cy, cw, ch, false);
        g.save(); UI.rr(cx + 10, cy + 10, cw - 20, 176, 14); g.clip();
        const pv = Game.scenePoster(s.id); UI.image(pv, cx + 10, cy + 10, cw - 20, 176);
        // 3D 读回的海景普遍偏雾白（芦苇沼泽/深水水库几乎全白）：叠一层场景色 multiply。
        // 底图很浅时结果就是这层颜色本身，保证四张缩略图都有明确的水色/岸线层次，不会出现空白图
        const tint = { lake: ['#3f8fb5', '#9fd3e8'], stream: ['#2f8f74', '#a5e0c4'], marsh: ['#5f8033', '#c3d98d'], reservoir: ['#2a6f9e', '#93c2df'] }[s.id] || ['#3f8fb5', '#9fd3e8'];
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = UI.vgrad(cy + 10, 176, tint[0], tint[1]); g.fillRect(cx + 10, cy + 10, cw - 20, 176);
        g.globalCompositeOperation = 'source-over';
        // 只在最下面 40px 做很轻的过渡；原来 70px / .82 的白渐变把整张预览图压成灰白
        g.fillStyle = UI.vgrad(cy + 136, 50, 'rgba(233,246,255,0)', 'rgba(233,246,255,.5)'); g.fillRect(cx + 10, cy + 136, cw - 20, 50); g.restore();
        UI.rr(cx + 10, cy + 10, cw - 20, 176, 14); g.strokeStyle = 'rgba(12,52,78,.16)'; g.lineWidth = 1.2; g.stroke();
        const lv = `${s.lv} ×${s.val}`; B_tag(cx + cw - 18 - B_tagW(lv, 24), cy + 18, 24, lv, C.fire);
        UI.text(s.name, cx + 16, cy + 212, { size: UI.SIZE.head, weight: '700' }); UI.stars(cx + cw - 28 - 3 * 16 * 1.1, cy + 214, s.stars, 16, C.fire);
        UI.text(s.en, cx + 16, cy + 234, { size: UI.SIZE.cap, color: C.dim, weight: '600', ls: 2, shadow: false });
        UI.text('鱼王', cx + 16, cy + 256, { size: UI.SIZE.cap, color: C.dim, weight: '600', ls: 2, shadow: false }); UI.text(s.king.name + ' · ' + Data.byId[s.king.id].name, cx + 58, cy + 256, { size: UI.SIZE.cap, color: C.fire, weight: '700', shadow: false });
        const ids = Object.keys(s.fish).filter(k => k !== s.king.id).sort((a, b) => Data.byId[b].rarity - Data.byId[a].rarity || s.fish[b] - s.fish[a]).slice(0, Math.max(3, Math.floor((cw - 28) / 43))); ids.forEach((id, k) => UI.image(img(id), cx + 14 + k * 43, cy + 268, 42, 21));
        UI.wrap(s.desc, cx + 16, cy + 302, cw - 32, 23, UI.SIZE.label, C.dim);
        UI.button(cx + 14, cy + ch - 52, cw - 28, 40, '开始垂钓', 'fire', () => { Game.close(); Game.start('B', s.id); }, { size: UI.SIZE.label, ls: 4 }); });
      UI.modalEnd();
    }
  };
  // ---------- fishing diary ----------
  const diary = {
    draw() {
      UI.modalBegin();
      const W = 760, H = 548, g = UI.ctx, { x, y } = panelXY(W, H); dim(); UI.panel(x, y, W, H, { r: 30 }); UI.ribbon(x + W / 2, y - 76, '钓鱼日记'); closeBtn(x, y, W, () => Game.close());
      const d = Save.d.diary || []; if (!d.length) { UI.empty('book_empty', x + W / 2, y + H / 2 - 30, '还没有出钓记录', '出钓一次，这里就会记下当天的渔获', { size: 150 }); UI.modalEnd(); return; }
      d.slice(0, 6).forEach((e, i) => { const cy = y + 76 + i * 76, dt = new Date(e.t); card(x + 24, cy, W - 48, 70, false);
        UI.fillRR(x + 36, cy + 15, 40, 40, 12, 'rgba(232,135,28,.12)'); UI.icon('book', x + 56, cy + 35, 22, C.fire);
        UI.text(e.title, x + 90, cy + 25, { size: UI.SIZE.body, weight: '700', ls: 2 }); UI.text(`${dt.getMonth() + 1}/${dt.getDate()} ${('0' + dt.getHours()).slice(-2)}:${('0' + dt.getMinutes()).slice(-2)}  ·  ${e.diff || '—'}  ·  ${e.n} 条`, x + 90, cy + 51, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false });
        const kg = e.log.reduce((a, l) => a + l.kg, 0), big = e.log.reduce((a, l) => l.kg > a.kg ? l : a, { kg: 0 }); UI.text(`总重 ${kg.toFixed(1)} kg`, x + 360, cy + 25, { size: UI.SIZE.label, weight: '700', shadow: false }); if (big.id) UI.text(`最大 ${Data.byId[big.id].name} ${big.kg} kg${big.king ? ' · 鱼王' : ''}`, x + 360, cy + 51, { size: UI.SIZE.cap, color: C.dim, weight: '500', shadow: false }); });
      UI.modalEnd();
    }
  };
  // ---------- result ----------
  const RFONT = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",Arial,sans-serif';
  function rrect(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function rt(g, s, x, y, size, color, weight, align) { g.font = `${weight || '600'} ${size}px ${RFONT}`; g.textAlign = align || 'left'; g.textBaseline = 'middle'; g.fillStyle = color || '#2a1c0c'; g.fillText(String(s), x, y); }
  function reportData(r) {
    const caught = r.caught || {};
    const list = Data.FISH.filter(f => caught[f.id]);
    const total = list.reduce((a, f) => a + caught[f.id], 0);
    const worth = list.reduce((a, f) => a + caught[f.id] * f.price, 0);
    const log = r.log || [];
    const kg = log.reduce((a, l) => a + (+l.kg || 0), 0);
    const kept = log.filter(l => !l.released);
    const pool = kept.length ? kept : log;
    let best = { id: '', kg: 0 };
    pool.forEach(l => { if (l.id && Data.byId[l.id] && (+l.kg || 0) > best.kg) best = { id: l.id, kg: +l.kg || 0 }; });
    if (!best.id && list.length) best = { id: list.slice().sort((a, b) => b.rarity - a.rarity)[0].id, kg: 0 };
    return { list, total, worth, kg, best };
  }
  function drawReportCard(g, x, y, w, h) {
    const r = Game.run, D = reportData(r), sc = w / 336;
    g.save(); g.translate(x, y); g.scale(sc, sc);
    // 纸面：米白渔获单（#f4ecd8）+ 极淡横纹；圆角裁切后统一画内容
    g.save(); rrect(g, 0, 0, 336, 304, 18); g.clip();
    const bg = g.createLinearGradient(0, 0, 0, 304); bg.addColorStop(0, '#f8f1e0'); bg.addColorStop(.5, '#f4ecd8'); bg.addColorStop(1, '#ede2c6'); g.fillStyle = bg; g.fillRect(0, 0, 336, 304);
    g.strokeStyle = 'rgba(120,90,50,.07)'; g.lineWidth = 1; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, 14 + i * 26); g.lineTo(336, 14 + i * 26); g.stroke(); }
    // 头部插图：渔火提灯鱼篓静物（448×252 场景图），按宽度铺满后裁掉上下多余部分
    g.save(); rrect(g, 12, 12, 312, 104, 12); g.clip();
    const hero = typeof Art !== 'undefined' && Art.illWide ? Art.illWide('hero_result') : null;
    if (hero) { const hh = 312 * hero.height / hero.width; g.drawImage(hero, 12, 12 + (104 - hh) / 2, 312, hh); }
    const scrim = g.createLinearGradient(0, 44, 0, 116); scrim.addColorStop(0, 'rgba(20,12,4,0)'); scrim.addColorStop(1, 'rgba(20,12,4,.8)'); g.fillStyle = scrim; g.fillRect(12, 12, 312, 104);
    if (D.best.id) { g.save(); rrect(g, 214, 58, 98, 48, 10); g.clip(); g.drawImage(img(D.best.id), 216, 59, 94, 47); g.restore(); rrect(g, 214, 58, 98, 48, 10); g.strokeStyle = 'rgba(255,247,230,.4)'; g.lineWidth = 1; g.stroke(); }
    rt(g, '渔获单', 26, 34, 24, '#fff7e6', '800');
    const dt = new Date(); rt(g, `${dt.getMonth() + 1}/${dt.getDate()}`, 312, 34, 15, 'rgba(255,247,230,.88)', '600', 'right');
    g.font = `800 44px ${RFONT}`; const tw = g.measureText(String(D.total)).width;
    rt(g, String(D.total), 26, 92, 44, '#ffffff', '800');
    rt(g, '条渔获', 34 + tw, 98, 15, 'rgba(255,247,230,.92)', '600');
    g.restore();
    // 撕线：一排真的打穿的孔 + 两侧半圆缺口（destination-out，任何底色上都是「撕开」的）
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
    for (let i = 0; i < 27; i++) { g.beginPath(); g.arc(12 + i * 12, 136, 3, 0, 6.3); g.fill(); }
    g.beginPath(); g.arc(0, 136, 7, 0, 6.3); g.fill(); g.beginPath(); g.arc(336, 136, 7, 0, 6.3); g.fill();
    g.globalCompositeOperation = 'source-over';
    rrect(g, 0, 0, 336, 304, 18); g.strokeStyle = 'rgba(120,90,50,.3)'; g.lineWidth = 1.2; g.stroke();
    const rows = [
      ['钓场', r.mode === 'A' ? '摸鱼 · 地下暗河' : ('垂钓 · ' + ((Data.byScene[r.scene] && Data.byScene[r.scene].name) || '河岸'))],
      ['总重', D.kg.toFixed(1) + ' kg'],
      ['最佳', D.best.id ? (Data.byId[D.best.id].name + (D.best.kg ? ' ' + D.best.kg.toFixed(1) + ' kg' : '')) : '—'],
      ['估值', fmt(D.worth) + ' 金币']
    ];
    rows.forEach((row, i) => {
      const yy = 160 + i * 24;
      g.strokeStyle = 'rgba(120,90,50,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(20, yy - 11); g.lineTo(316, yy - 11); g.stroke();
      rt(g, row[0], 20, yy, 15, '#7a5a2a', '700');
      rt(g, row[1], 76, yy, 15, '#2a1c0c', '700');
    });
    // 落款：头像 + 昵称 + 一句邀请
    const ax = 36, ay = 270, ar = 16;
    g.save(); g.beginPath(); g.arc(ax, ay, ar, 0, 6.3); g.clip();
    const im = typeof Cloud !== 'undefined' ? Cloud.avatarImg() : null;
    if (im) g.drawImage(im, ax - ar, ay - ar, ar * 2, ar * 2);
    else {
      g.fillStyle = '#3a2a14'; g.fillRect(ax - ar, ay - ar, ar * 2, ar * 2);
      g.fillStyle = '#ffd9b0'; g.beginPath(); g.arc(ax, ay + 3, 6, 0, 6.3); g.fill();
    }
    g.restore();
    g.beginPath(); g.arc(ax, ay, ar, 0, 6.3); g.strokeStyle = 'rgba(120,90,50,.5)'; g.lineWidth = 1.5; g.stroke();
    rt(g, (Save.d.name || '钓友').slice(0, 9), 60, 262, 15, '#2a1c0c', '700');
    rt(g, '今天也空军吗 · 来比比谁更能钓', 60, 282, 15, '#7a5a2a', '600');
    // 朱砂印章：渔获
    g.save(); g.translate(304, 272); g.rotate(-.14); g.globalAlpha = .9;
    rrect(g, -23, -23, 46, 46, 8); g.fillStyle = '#c8372d'; g.fill();
    rrect(g, -19, -19, 38, 38, 5); g.strokeStyle = 'rgba(255,244,230,.75)'; g.lineWidth = 1.2; g.stroke();
    rt(g, '渔', 0, -9, 15, '#fff4e6', '800', 'center'); rt(g, '获', 0, 9, 15, '#fff4e6', '800', 'center');
    g.restore();
    g.restore();   // 纸面圆角裁切
    g.restore();   // 卡片整体 translate/scale —— 漏掉这一层会让后面所有绘制（按钮等）带着变换跑偏
  }
  function shareReport() {
    const D = reportData(Game.run), w = 600, h = 480, s = Math.min(w / 336, h / 304);
    const c = Platform.createCanvas(w, h), g = c.getContext('2d');
    g.fillStyle = '#dff0fb'; g.fillRect(0, 0, w, h);
    g.save(); g.translate((w - 336 * s) / 2, (h - 304 * s) / 2); g.scale(s, s);
    drawReportCard(g, 0, 0, 336, 304);
    g.restore();
    const title = D.best.id && D.best.kg
      ? `我在「今天也空军吗」钓到 ${D.best.kg.toFixed(1)}kg ${Data.byId[D.best.id].name}，来比比谁更能钓！`
      : `我在「今天也空军吗」一局钓了 ${D.total} 条鱼，来比比谁更能钓！`;
    const go = path => {
      if (typeof wx === 'undefined' || !wx.shareAppMessage) { UI.pushToast('请在微信中分享给好友', '#ffd89a'); return; }
      try { wx.shareAppMessage(Object.assign({ title: title, query: 'from=report' }, path ? { imageUrl: path } : {})); }
      catch (e) { UI.pushToast('分享未完成，请重试', '#d98a7e'); }
    };
    if (typeof wx !== 'undefined' && wx.canvasToTempFilePath) wx.canvasToTempFilePath({ canvas: c, x: 0, y: 0, width: w, height: h, destWidth: w, destHeight: h, success: res => go(res.tempFilePath), fail: () => go('') });
    else if (c.toTempFilePath) c.toTempFilePath({ success: res => go(res.tempFilePath), fail: () => go('') });
    else go('');
  }
  const result = {
    draw() {
      UI.modalBegin();
      const r = Game.run, W = 1080, H = 600, g = UI.ctx, { x, y } = panelXY(W, H);
      dim(); UI.panel(x, y, W, H, { r: 30 });
      UI.ribbon(x + W / 2, y - 76, r.mode === 'A' ? '无尽摸鱼结算' : '垂钓结算');
      const D = reportData(r), list = D.list, bonus = r.bonus || 0;
      // 左栏抬头：称号 / 难度 / 经验 / 备注（渔获数、总重、估值都写在右侧渔获单上，不再重复）
      const title = r.title || '空军', tw = UI.measure(title, UI.SIZE.title, '700') + Math.max(0, title.length - 1) * 4;
      UI.text(title, x + 40, y + 62, { size: UI.SIZE.title, weight: '700', ls: 4 });
      if (r.diff) UI.text(r.diff + (bonus ? `　额外奖励 +${bonus} 已入账` : ''), x + 52 + tw, y + 66, { size: UI.SIZE.label, color: bonus ? C.jade : C.dim, weight: '600', shadow: false });
      const xp = list.reduce((a, f) => a + r.caught[f.id] * Save.expFor(f.id), 0) + (r.relXp || 0);
      UI.text(`经验 +${xp}`, x + 40, y + 102, { size: UI.SIZE.body, color: C.sky, weight: '700', shadow: false });
      const notes = [];
      if (r.mode === 'A') notes.push(`最高闯到第 ${r.levelDone || 1} 关${r.kings ? ' · 鱼王 ' + r.kings + ' 只' : ''}`);
      if (r.mice) notes.push(`误钩老鼠 ${r.mice} 只，扣时 ${r.mice * Data.CFG.penaltyMouse} 秒`); if (r.released) notes.push(`保护物种放生 ${r.released} 条`);
      if (notes.length) UI.text(notes.join('　'), x + 40, y + 132, { size: UI.SIZE.cap, color: r.mice ? C.coral : C.jade, weight: '700', shadow: false });
      if (r.newBest) tag(x + W - 130, y + 32, 84, '新纪录', C.fire); if (r.rodBroken) tag(x + W - 320, y + 32, 180, '鱼竿断裂', C.coral);
      // 渔获网格：只放鱼，3D 缩略图 + 名称 + 数量
      g.save(); UI.rr(x + 24, y + 150, 616, 350, 18); g.clip(); g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(x + 24, y + 150, 616, 350);
      if (!list.length) UI.empty('basket_empty', x + 332, y + 300, '这一次没有收获', '换个钓场或饵料再试试', { size: 150 });
      list.forEach((f, i) => {
        const cx = x + 36 + (i % 3) * 199, cy = y + 162 + Math.floor(i / 3) * 96;
        card(cx, cy, 197, 86, false); UI.image(img(f.id), cx + 4, cy + 15, 112, 56);
        UI.text(f.name, cx + 122, cy + 28, { size: UI.SIZE.label, weight: '700' });
        UI.text('×' + r.caught[f.id], cx + 122, cy + 58, { size: UI.SIZE.head, color: C.fire, weight: '700' });
      });
      g.restore();
      // 右栏：渔获单（分享卡同款）+ 分享按钮
      drawReportCard(g, x + 656, y + 24, 400, 362);
      UI.button(x + 656, y + 400, 400, 50, '分享战绩 · 邀请好友', 'fire', shareReport, { size: UI.SIZE.body, ls: 2, icon: 'share', iconSize: 20 });
      // 中间：把本局渔获挑几条放进水族箱（已入仓库，放入即从仓库移入缸里）
      const keptN = (r.log || []).filter(l => !l.released && l.id).length, tk = Save.d.tank, free = Math.max(0, tk.cap - tk.fish.length);
      UI.button(x + 380, y + 520, 320, 56, keptN ? `放入水箱 · 余 ${free}` : '放入水箱', keptN && free ? 'jade' : 'dim', () => {
        if (!keptN) return UI.pushToast('这一局没有可放入的鱼', C.dim);
        if (!free) return UI.pushToast('水箱已满，先扩容', C.bad);
        Game.open('tankpick');
      }, { size: UI.SIZE.head });
      UI.button(x + 40, y + 520, 320, 56, '存入仓库 · 返回', 'blue', () => Game.finishRun(false), { size: UI.SIZE.head });
      UI.button(x + W - 360, y + 520, 320, 56, r.rodBroken ? '去商城修复' : '再来一局', 'fire', () => { if (r.rodBroken) { Game.finishRun(false); Game.open('shop', 0); } else Game.finishRun(true); }, { size: UI.SIZE.head, ls: 4 });
      UI.modalEnd();
    }
  };
  // ---------- 结算页：把本局渔获挑进水里箱 ----------
  const PK = { run: null, sel: {}, scroll: 0, ss: 0 };
  const tankpick = {
    draw() {
      const { x, y } = frame('放入水箱', () => Game.close()), g = UI.ctx, r = Game.run, d = Save.d;
      if (PK.run !== r) { PK.run = r; PK.sel = {}; PK.scroll = 0; }
      const free = Math.max(0, d.tank.cap - d.tank.fish.length);
      const log = (r && r.log) || [];
      const list = []; log.forEach((l, i) => { if (l && l.id && !l.released && Data.byId[l.id]) list.push({ i, id: l.id, kg: +l.kg || Data.byId[l.id].kg[0] }); });
      UI.text(`水箱 ${d.tank.fish.length} / ${d.tank.cap}`, x + 26, y + 30, { size: UI.SIZE.body, weight: '800', color: C.fire });
      UI.text(`本局可放入 ${list.length} 条`, x + 26 + UI.measure(`水箱 ${d.tank.fish.length} / ${d.tank.cap}`, UI.SIZE.body, '800') + 24, y + 30, { size: UI.SIZE.label, color: C.dim, weight: '600', shadow: false });
      const selN = Object.keys(PK.sel).filter(k => PK.sel[k]).length;
      UI.text(selN ? `已选 ${selN} 条` : '点选要养的鱼', x + P.w - 34, y + 30, { size: UI.SIZE.label, color: selN ? C.jade : C.dim, weight: '700', align: 'right', shadow: false });
      if (!list.length) { UI.empty('basket_empty', x + P.w / 2, y + P.h / 2 - 30, '这一局没有可放入的鱼', '放生的鱼不能进缸', { size: 150 }); UI.modalEnd(); return; }
      const gx = x + 24, gy = y + 52, gw = P.w - 48, cols = 2, gap = 14, cw = (gw - gap) / 2, chh = 64, pitch = 72;
      const rows = Math.ceil(list.length / cols), visRows = Math.max(2, Math.floor((P.h - 148 + 8) / pitch)), gh = Math.min(rows, visRows) * pitch - 8;
      const maxS = Math.max(0, rows * pitch - 8 - gh); PK.scroll = Math.max(0, Math.min(maxS, PK.scroll));
      g.save(); g.beginPath(); g.rect(gx, gy, gw, gh); g.clip();
      list.forEach((l, n) => {
        const cx = gx + (n % cols) * (cw + gap), cy = gy + Math.floor(n / cols) * pitch - PK.scroll;
        if (cy + chh < gy - 8 || cy > gy + gh + 8) return;
        const on = !!PK.sel[l.i], sp = Data.byId[l.id];
        card(cx, cy, cw, chh, on);
        g.save(); UI.rr(cx + 8, cy + 8, 48, 48, 10); g.clip(); g.drawImage(img(l.id), cx + 8, cy + 8, 48, 48); g.restore();
        UI.text(sp.name, cx + 66, cy + 22, { size: UI.SIZE.label, weight: '700' });
        UI.text((+l.kg).toFixed(2) + ' kg', cx + 66, cy + 44, { size: UI.SIZE.cap, color: C.dim, weight: '600', shadow: false });
        g.beginPath(); g.arc(cx + cw - 28, cy + chh / 2, 13, 0, 6.3); g.fillStyle = on ? C.jade : 'rgba(16,50,74,.06)'; g.fill();
        if (on) UI.icon('check', cx + cw - 28, cy + chh / 2, 18, '#fff'); else { g.strokeStyle = C.line; g.lineWidth = 1.6; g.stroke(); }
        UI.region(cx, cy, cw, chh, { down() { PK.ss = PK.scroll; }, move(px, py, dx, dy) { PK.scroll = PK.ss - dy; }, tap: () => { if (PK.sel[l.i]) { PK.sel[l.i] = false; return; } if (selN >= free) { UI.pushToast('水箱放不下了，先去扩容', C.bad); return; } PK.sel[l.i] = true; } });
      });
      g.restore();
      if (maxS > 2) UI.text('上下拖动 · 查看更多', gx + gw / 2, y + P.h - 92, { size: UI.SIZE.cap, color: C.dim, align: 'center', shadow: false });
      UI.button(x + 24, y + P.h - 74, 240, 54, '取消', 'ghost', () => Game.close(), { size: UI.SIZE.body });
      UI.button(x + P.w - 344, y + P.h - 74, 320, 54, selN ? `放入水箱 · ${selN} 条` : '选择要养的鱼', selN ? 'jade' : 'dim', () => {
        let ok = 0;
        list.forEach(l => { if (PK.sel[l.i] && Save.tankStore(l.id, l.kg)) ok++; });
        PK.sel = {}; Game.close();
        UI.pushToast(ok ? `已放入水箱 ${ok} 条` : '放入失败，水箱已满或库存不足', ok ? '#ffe39a' : C.bad);
      }, { size: UI.SIZE.body });
      UI.modalEnd();
    }
  };
  // ---------- friend rank ----------
  const rank = {
    draw() {
      const { x, y } = frame('好友排行', () => { if (typeof Rank !== 'undefined') Rank.close(); Game.close(); });
      const tabs = [['等级', 'star'], ['渔获', 'fish'], ['图鉴', 'book'], ['大物', 'rod'], ['关卡', 'trophy']], tw = 138, gap = 12;
      tabs.forEach(([lab, ic], i) => {
        const tx = x + 40 + i * (tw + gap), on = typeof Rank !== 'undefined' && Rank.metricIndex() === i;
        B_tab(tx, y + 34, tw, 50, lab, on, { icon: ic, isz: 24, tap: () => { if (typeof Rank !== 'undefined') Rank.metric(i); } });
      });
      // 头部点缀：奖杯写实插图 + 同步说明
      UI.ill('trophy', x + P.w - 152, y + 30, 56, 56);
      const cx = x + 40, cy = y + 98, cw = P.w - 80, ch = 384;
      UI.fillRR(cx, cy, cw, ch, 18, 'rgba(255,255,255,.9)', C.line, 1.2);
      if (typeof Rank !== 'undefined' && Rank.available()) {
        const sc = Rank.canvas();
        if (sc && sc.width > 1 && sc.height > 1) UI.shared(sc, cx, cy, cw, ch);
        else UI.text('正在读取好友数据…', cx + cw / 2, cy + ch / 2, { size: UI.SIZE.label, align: 'center', color: C.dim, weight: '600' });
        // 触摸按 sharedCanvas 实际贴图矩形（quad）换算成归一化坐标，开放数据域自己再换回逻辑坐标
        const q = UI.sharedQuad ? UI.sharedQuad() : null;
        UI.region(cx, cy, cw, ch, {
          __passive: true,   // 滚动/拖拽由开放数据域自己重绘，不需要重绘整块主域 UI
          down: (px, py) => { if (q) Rank.touch('down', (px - q.x) / q.w, (py - q.y) / q.h); },
          move: (px, py) => { if (q) Rank.touch('move', (px - q.x) / q.w, (py - q.y) / q.h); },
          up: (px, py) => { if (q) Rank.touch('up', (px - q.x) / q.w, (py - q.y) / q.h); }
        });
        Rank.open(cw, ch);
      } else {
        UI.empty('wx', cx + cw / 2, cy + ch / 2 - 30, '好友排行仅支持微信小游戏', '在微信中打开，就能和好友一起比一比', { size: 120 });
      }
      UI.text('仅显示一起玩过的好友 · 数据来自最近一次同步', x + 40, y + 518, { size: UI.SIZE.cap, color: C.dim, weight: '600', shadow: false });
      UI.button(x + P.w - 330, y + 492, 150, 46, '邀请好友', 'fire', () => { if (typeof Rank !== 'undefined') Rank.invite(); }, { size: UI.SIZE.label, ls: 2 });
      UI.button(x + P.w - 160, y + 492, 120, 46, '刷新', 'ghost', () => { if (typeof Rank !== 'undefined') { const ok = Rank.refresh(); UI.pushToast(ok ? '正在刷新好友数据' : '数据已是最新', ok ? '#9fe0b8' : C.dim); } }, { size: 15 });
      UI.modalEnd();
    }
  };
  // ---------- loading screen (first launch) ----------
  const TIPS = [
    '清晨与傍晚鱼口最好，出竿前先看一眼天气',
    '不同鱼种偏爱不同水深，记得调整浮漂深浅',
    '金色鱼钩更容易引来稀有鱼，别舍不得用',
    '鱼饵用完可以在商城补给，空竿太久会亏体力',
    '手感抖动时别急着提竿，等浮漂下沉再收线',
    '气压升高时鱼更活跃，气压骤降则要多点耐心',
    '大鱼上钩会挣扎，顺着它的方向遛鱼更省力',
    '下雨鱼口更旺、稀有鱼更靠边，但计时也走得更快，抓紧每一竿',
    '鱼发力时别死摇轮，张力进红区会切线，没带强力线还可能断竿',
    '图鉴里能看到每种鱼的习性与出没水域',
    '完成任务可以领取金币、鱼饵和稀有鱼钩',
    '仓库里的鱼可以随时卖成金币，红色品质最值钱'
  ];
  const loading = {
    draw(pct, elapsed) {
      const W = UI.W, H = UI.H, g = UI.ctx, r = Math.max(0, Math.min(1, pct || 0));
      paintHero(g, W, H);
      // 标题放在天空区，深色字 + 白色细描边，保证任何底色下都清晰
      const cy = H * .22;
      UI.text('今天也空军吗', W / 2, cy, { size: 46, color: C.ink, align: 'center', weight: '800', ls: 8, stroke: 'rgba(255,255,255,.95)', sw: 8 });
      UI.text('一竿一线 · 逐浪寻鱼', W / 2, cy + 36, { size: A_SIZE.label, color: C.dim, align: 'center', weight: '600', ls: 4, stroke: 'rgba(255,255,255,.85)', sw: 5 });
      UI.fillRR(W / 2 - 26, cy + 54, 52, 3, 1.5, C.fire);
      // 进度区：一块半透明白玻璃，压在海面上保证文字与进度条可读
      const bw = Math.min(680, W * .58), bx = (W - bw) / 2, by = H * .79;
      UI.fillRR(bx - 44, by - 52, bw + 88, 128, 24, 'rgba(255,255,255,.6)', 'rgba(255,255,255,.85)', 1.2);
      UI.text('正在加载游戏资源…', bx, by - 24, { size: A_SIZE.label, color: C.dim, weight: '600', ls: 2, stroke: 'rgba(255,255,255,.9)', sw: 4 });
      UI.text(Math.round(r * 100) + '%', bx + bw, by - 24, { size: A_SIZE.head, color: C.fire, align: 'right', weight: '800', stroke: 'rgba(255,255,255,.9)', sw: 4 });
      UI.lineBar(bx, by, bw, r, { h: 30 });
      const tip = TIPS[Math.floor(elapsed / 3200) % TIPS.length], cyc = (elapsed % 3200) / 3200;
      g.globalAlpha = .82 + .18 * Math.min(1, cyc * 8, (1 - cyc) * 8);
      const tw = UI.measure(tip, A_SIZE.body, '500') + 96, tx = (W - tw) / 2, ty = by + 34;
      UI.icon('info', tx + 14, ty, 22, C.fire); UI.text('贴士', tx + 34, ty, { size: A_SIZE.label, color: C.fire, weight: '700', ls: 2 }); UI.text(tip, tx + 86, ty, { size: A_SIZE.body, color: C.dim, weight: '500' });
      g.globalAlpha = 1;
      UI.text('健康游戏忠告：适度游戏益脑，沉迷游戏伤身　|　适龄提示 12+', W / 2, H - 30, { size: A_SIZE.cap, color: 'rgba(16,50,74,.86)', align: 'center', weight: '600', ls: 2, stroke: 'rgba(255,255,255,.9)', sw: 3 });
    }
  };
  // ---------- generic confirm dialog ----------
  const confirm = {
    draw() {
      const a = Game.confirmArg || {}, W = 620, H = 320, x = (UI.W - W) / 2, y = (UI.H - H) / 2;
      UI.modalBegin();
      dim();
      UI.panel(x, y, W, H, { r: 20 }); UI.region(x, y, W, H, {});
      UI.ribbon(UI.W / 2, y - 76, a.title || '确认');
      UI.wrap(a.body || '', x + 44, y + 70, W - 88, 32, A_SIZE.body, C.text);
      UI.button(x + 40, y + H - 86, (W - 110) / 2, 54, a.no || '取消', 'ghost', () => { const f = a.onNo; Game.close(); if (f) f(); }, { size: A_SIZE.body });
      UI.button(x + 70 + (W - 110) / 2, y + H - 86, (W - 110) / 2, 54, a.yes || '确定', 'fire', () => { const f = a.onYes; Game.close(); if (f) f(); }, { size: A_SIZE.body });
      UI.modalEnd();
    }
  };
  return { menu, warehouse, shop, codex, diary, scenes, tune, tasks, result, tankpick, rank, loading, login, bind, account, profile, logout, info, privacy, confirm, M, SH, WH, money };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Screens = Screens;
