'use strict';
// screens.js — main menu (card carousel over the live 3D lake) and modal panels: warehouse (catch / rods / hooks / bait / items with
// equipping), shop (with bait portion picker), codex, account, results. Sky-blue, chunky, round — all icons come from art.js.
const Screens = (() => {
  const C = UI.C;
  const img = id => Fish3D.thumb(Game.renderer, id, 192);
  const silhouettes = {};
  const sil = id => { if (silhouettes[id]) return silhouettes[id]; const s = img(id), c = Platform.createCanvas(s.width, s.height), g = c.getContext('2d'); g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(10,50,100,.8)'; g.fillRect(0, 0, c.width, c.height); return silhouettes[id] = c; };
  const fmt = n => n >= 100000000 ? '99999999+' : n >= 10000 ? (n / 10000).toFixed(1) + '万' : '' + n;
  const RC = r => Data.RARITY[r].color;
  const card = (x, y, w, h, sel) => UI.card(x, y, w, h, sel, 18);

  const CARDS = [
    { id: 'A', no: '01', title: '摸鱼', en: 'DEEP CAST', sub: '地下暗河 · 放线勾鱼 · 三分钟限时', cost: () => Data.CFG.costA, btn: '开始摸鱼' },
    { id: 'B', no: '02', title: '垂钓', en: 'SHALLOW WATER', sub: '第一人称 · 天气多变 · 十分钟', cost: () => Data.CFG.costB, btn: '前往河岸' },
    { id: 'C', no: '03', title: '深海远征', en: 'OPEN OCEAN', sub: '即将开放', locked: true },
    { id: 'D', no: '04', title: '好友垂钓赛', en: 'RIVAL CUP', sub: '即将开放', locked: true }];
  const M = { pos: 0, target: 0, start: 0, drag: false, t: 0 };

  function avatar(x, y) {
    const d = Save.d, g = UI.ctx; g.save(); g.shadowColor = 'rgba(0,40,90,.4)'; g.shadowBlur = 10; g.shadowOffsetY = 4; g.beginPath(); g.arc(x + 32, y + 32, 32, 0, 6.3); g.fillStyle = UI.vgrad(y, 64, '#ffc65a', '#ff8a1e'); g.fill(); g.restore(); g.lineWidth = 3.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x + 32, y + 32, 32, 0, 6.3); g.stroke();
    const im = typeof Cloud !== 'undefined' ? Cloud.avatarImg() : null;
    g.save(); g.beginPath(); g.arc(x + 32, y + 32, 29, 0, 6.3); g.clip();
    if (im) g.drawImage(im, x + 3, y + 3, 58, 58);
    else { g.fillStyle = '#ffd9b0'; g.beginPath(); g.arc(x + 32, y + 38, 15, 0, 6.3); g.fill(); g.fillStyle = '#f2f6fa'; g.beginPath(); g.ellipse(x + 32, y + 28, 26, 8, 0, 0, 6.3); g.fill(); g.beginPath(); g.arc(x + 32, y + 26, 14, Math.PI, 0); g.fill(); g.fillStyle = '#2a86e0'; g.fillRect(x + 6, y + 27, 52, 4); g.fillStyle = '#14395a'; g.beginPath(); g.arc(x + 26, y + 38, 2.2, 0, 6.3); g.arc(x + 38, y + 38, 2.2, 0, 6.3); g.fill(); }
    g.restore();
    UI.text(d.name, x + 78, y + 18, { size: 21, weight: '800', stroke: 'rgba(0,40,90,.55)', sw: 5 }); UI.text(`Lv.${d.lv} ${Save.rank()}`, x + 78, y + 44, { size: 15, weight: '700', color: '#e8cf8e', stroke: 'rgba(0,40,90,.5)', sw: 4 });
    const w = 130, ex = Math.min(1, d.exp / Save.expNeed(d.lv)); g.fillStyle = 'rgba(0,40,90,.5)'; UI.rr(x + 78, y + 55, w, 7, 3.5); g.fill(); g.fillStyle = UI.vgrad(y + 55, 7, '#9cf0ff', '#2fb4f0'); UI.rr(x + 78, y + 55, Math.max(8, w * ex), 7, 3.5); g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.2; UI.rr(x + 78, y + 55, w, 7, 3.5); g.stroke();
    if (typeof Cloud !== 'undefined') UI.region(x, y, 64, 64, { tap: () => Game.open('account') });
  }
  const money = (art, v) => Save.inf && art !== 'bolt' ? '∞' : fmt(v);
  function topBar(W, y) {
    const d = Save.d, h = 54, gap = 12, rows = [['bolt', `${d.energy}/${Data.CFG.energyMax}`, 3], ['coin', money('coin', d.coins), 0], ['gem', money('gem', d.gems), 3]];
    const ws = rows.map(r => UI.pillWidth(r[1], { h, plus: true })), total = ws.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
    const startX = W - 20 - (UI.safeR || 0) - total; let rx = startX;
    rows.forEach(([art, text, tab], i) => { UI.pill(rx, y, ws[i], h, art, text, { plus: true, onPlus: () => Game.open('shop', tab) }); rx += ws[i] + gap; });
    if (d.energy < Data.CFG.energyMax) { const s = Save.energyIn(); UI.text(`${Math.floor(s / 60)}:${('0' + s % 60).slice(-2)}`, startX + ws[0] / 2, y + h + 18, { size: 13, color: C.dim, weight: '700', align: 'center' }); }
  }

  const menu = {
    draw(dt) {
      M.t += dt; if (!M.drag) M.pos += (M.target - M.pos) * (1 - Math.exp(-dt * 9)); const W = UI.W, g = UI.ctx;
      g.fillStyle = UI.vgrad(0, 130, 'rgba(0,36,80,.35)', 'rgba(0,36,80,0)'); g.fillRect(0, 0, W, 130); g.fillStyle = UI.vgrad(UI.H - 170, 170, 'rgba(2,24,52,0)', 'rgba(2,24,52,.82)'); g.fillRect(0, UI.H - 170, W, 170);
      // 抬头 logo 已移到加载页；头像贴左上角，资源条贴右上角胶囊左侧，同一水平中线
      avatar(22, 14); topBar(W, 23);
      const cy = 388, cw = 276, ch = 384, gap = 312, sw = { down: () => { M.drag = true; M.start = M.pos; }, move: (x, y, dx) => { M.pos = M.start - dx / gap; }, up: () => { M.drag = false; M.target = Math.max(0, Math.min(CARDS.length - 1, Math.round(M.pos))); } };
      UI.region(0, 140, W, 440, sw);
      const order = CARDS.map((c, i) => i).sort((a, b) => Math.abs(b - M.pos) - Math.abs(a - M.pos));
      for (const i of order) {
        const c = CARDS[i], off = i - M.pos, a = Math.min(1, Math.abs(off)), sc = 1 - .12 * a, cx = W / 2 + off * gap, w = cw * sc, h = ch * sc, x = cx - w / 2, y = cy - h / 2 + 8 * a, al = 1 - .4 * a, R = 28 * sc;
        g.save(); g.globalAlpha = al; g.shadowColor = 'rgba(0,40,90,.55)'; g.shadowBlur = 34; g.shadowOffsetY = 14; UI.fillRR(x, y, w, h, R, '#0b2a4a'); g.restore(); g.save(); g.globalAlpha = al; UI.rr(x, y, w, h, R); g.clip();
        const p = Game.posters && Game.posters[c.id]; if (p) g.drawImage(p, x, y, w, h); else { g.fillStyle = '#16314a'; g.fillRect(x, y, w, h); }
        if (c.locked) { g.fillStyle = 'rgba(6,30,60,.6)'; g.fillRect(x, y, w, h); }
        g.fillStyle = UI.vgrad(y + h * .46, h * .54, 'rgba(2,24,52,0)', 'rgba(2,24,52,.92)'); g.fillRect(x, y + h * .46, w, h * .54); g.restore(); g.globalAlpha = al;
        UI.rr(x, y, w, h, R); g.strokeStyle = a < .4 ? '#fff' : 'rgba(255,255,255,.4)'; g.lineWidth = a < .4 ? 3.2 : 1.6; g.stroke();
        if (c.locked) UI.art('lock', x + w / 2, y + h * .36, 76 * sc);
        UI.fillRR(x + 16 * sc, y + 16 * sc, 46 * sc, 26 * sc, 13 * sc, c.locked ? 'rgba(120,150,180,.8)' : UI.vgrad(y, 30, '#ffc65a', '#ff8a1e'), '#fff', 1.6); UI.text(c.no, x + 39 * sc, y + 30 * sc, { size: 14 * sc, weight: '800', align: 'center' });
        UI.text(c.en, x + 22 * sc, y + h - 158 * sc, { size: 11 * sc, color: '#a9d3e0', ls: 3, weight: '700' }); UI.text(c.title, x + 22 * sc, y + h - 124 * sc, { size: 34 * sc, weight: '800', stroke: 'rgba(0,30,70,.7)', sw: 7 * sc });
        UI.text(c.sub, x + 22 * sc, y + h - 92 * sc, { size: 13.5 * sc, color: C.dim, weight: '500' }); g.globalAlpha = 1;
        UI.region(x, y, w, h, Object.assign({ tap: () => { if (Math.abs(off) > .4) M.target = i; } }, sw));
        if (Math.abs(off) < .4 && !c.locked) { UI.button(x + 18, y + h - 66, w - 36, 44, c.btn, 'primary', () => Game.start(c.id), { size: 20, ls: 3 }); UI.art('bolt', x + w - 64, y + h - 44, 26); UI.text('' + c.cost(), x + w - 48, y + h - 44, { size: 16, weight: '800', stroke: '#b4500a', sw: 4 }); }
      }
      CARDS.forEach((c, i) => { const on = i === Math.round(M.pos); g.fillStyle = on ? '#fff' : 'rgba(255,255,255,.45)'; UI.rr(W / 2 + (i - 1.5) * 24 - (on ? 10 : 4), 592, on ? 20 : 8, 7, 3.5); g.fill(); });
      // bottom navigation: coloured art tiles
      const by = UI.H - 110 - (UI.safeB || 0), nav = [['仓库', 'basket', 'warehouse', Save.invCount()], ['商城', 'shop', 'shop', 0], ['图鉴', 'book', 'codex', 0], ['任务', 'task', 'tasks', typeof Quests !== 'undefined' ? Quests.pending() : 0]], step = Math.min(200, (W - 200) / nav.length);
      nav.forEach(([lab, art, key, badge], i) => { const cx = W / 2 + (i - (nav.length - 1) / 2) * step, pr = UI.pressed('nav' + key);
        g.save(); g.shadowColor = 'rgba(0,40,90,.4)'; g.shadowBlur = 10; g.shadowOffsetY = 5; UI.fillRR(cx - 34, by + 4, 68, 68, 20, '#1a64b8'); g.restore(); UI.fillRR(cx - 34, by + (pr ? 3 : 0), 68, 68, 20, UI.vgrad(by, 68, '#8fe0ff', '#3aa0f0'), '#fff', 2.6); g.save(); UI.rr(cx - 34, by + (pr ? 3 : 0), 68, 68, 20); g.clip(); g.fillStyle = UI.vgrad(by, 34, 'rgba(255,255,255,.5)', 'rgba(255,255,255,0)'); g.fillRect(cx - 34, by, 68, 34); g.restore();
        UI.art(art, cx, by + 34 + (pr ? 3 : 0), 56); UI.text(lab, cx, by + 90, { size: 16, align: 'center', weight: '800', stroke: 'rgba(0,36,80,.7)', sw: 5, ls: 3 }); UI.region(cx - 40, by - 4, 80, 100, { tap: () => { Game.open(key); }, __id: 'nav' + key });
        if (badge) { g.beginPath(); g.arc(cx + 30, by + 4, 12, 0, 6.3); g.fillStyle = '#ff4d3a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); UI.text('' + Math.min(badge, 99), cx + 30, by + 5, { size: 13, color: '#fff', align: 'center', weight: '800' }); } });
    }
  };

  // ---------- modal frame ----------
  const P = { w: 1080, h: 546, y: 118 };
  function frame(title, close, noClose) {
    UI.ctx.fillStyle = 'rgba(2,8,14,.4)'; UI.ctx.fillRect(0, 0, UI.W, UI.H); UI.block(); const x = (UI.W - P.w) / 2, y = P.y; UI.panel(x, y, P.w, P.h, { r: 30 });
    UI.ribbon(UI.W / 2, y - 76, title); if (!noClose) UI.button(x + P.w - 30, y - 48, 52, 52, null, 'danger', close, { icon: 'close', iconSize: 22, r: 26 }); return { x, y };
  }
  const walletBar = (x, y) => { const w1 = UI.pill(x, y, 0, 50, 'coin', money('coin', Save.d.coins)); UI.pill(x + w1 + 14, y, 0, 50, 'gem', money('gem', Save.d.gems)); };
  const tag = (x, y, w, label, col) => { UI.fillRR(x, y, w, 26, 13, col, '#fff', 1.8); UI.text(label, x + w / 2, y + 13, { size: 14, weight: '800', align: 'center', stroke: 'rgba(0,40,70,.35)', sw: 3 }); };

  // ---------- warehouse ----------
  const WH = { tab: 0, sel: {}, scroll: 0, ss: 0, sq: {} };
  const WTABS = [['鱼篓', 'basket'], ['鱼竿', 'rod_carbon'], ['钓钩', 'hook_gold'], ['鱼饵', 'worm'], ['道具', 'energy']];
  const KINDS = ['fish', 'rod', 'hook', 'bait', 'item'];
  function whList(tab) {
    const d = Save.d;
    if (tab === 0) return Data.FISH.filter(f => (d.inv[f.id] || 0) > 0);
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
      WTABS.forEach(([lab, art], i) => { const ty = y + 40 + i * 84, on = tab === i; UI.fillRR(x + 20, ty, 116, 76, 18, on ? UI.vgrad(ty, 76, '#ffe9a0', '#ffc24a') : 'rgba(255,255,255,.18)', on ? '#fff' : 'rgba(255,255,255,.4)', on ? 3 : 1.6); UI.art(art, x + 78, ty + 30, 46); UI.text(lab, x + 78, ty + 62, { size: 16, align: 'center', weight: '800', color: on ? '#7a4300' : '#fff', stroke: on ? null : 'rgba(0,36,80,.6)', sw: 4, ls: 2 }); UI.region(x + 20, ty, 116, 76, { tap: () => { WH.tab = i; WH.scroll = 0; } }); });
      const list = whList(tab), gx = x + 156, gy = y + 36, gw = 548, gh = 410, cols = 3, cw = 172, chh = 150;
      const sid = WH.sel[tab]; let selItem = list.find(i => i.id === sid) || list[0]; if (selItem) WH.sel[tab] = selItem.id;
      if (!list.length) { UI.art(tab === 0 ? 'basket' : 'lock', x + 430, y + 200, 120); UI.text(tab === 0 ? '鱼篓还是空的' : '还没有这类物品', x + 430, y + 290, { size: 26, weight: '800', align: 'center', stroke: 'rgba(0,40,90,.5)', sw: 5 }); return; }
      const rows = Math.ceil(list.length / cols), maxS = Math.max(0, rows * (chh + 12) - gh); WH.scroll = Math.max(0, Math.min(maxS, WH.scroll));
      g.save(); g.beginPath(); g.rect(gx - 4, gy - 4, gw + 8, gh + 8); g.clip();
      list.forEach((it, i) => { const cx = gx + (i % cols) * (cw + 16), cy = gy + Math.floor(i / cols) * (chh + 12) - WH.scroll, sel = selItem && selItem.id === it.id; if (cy + chh < gy - 10 || cy > gy + gh + 10) return; card(cx, cy, cw, chh, sel);
        if (tab === 0) { UI.image(img(it.id), cx + 6, cy + 8, 160, 80); UI.text(it.name, cx + 14, cy + 112, { size: 20, weight: '800' }); UI.text('×' + d.inv[it.id], cx + cw - 12, cy + 112, { size: 20, weight: '800', align: 'right', color: '#e8cf8e' }); UI.art('coin', cx + 24, cy + 134, 22); UI.text('' + it.price, cx + 40, cy + 134, { size: 16, weight: '800', color: '#e8cf8e' }); tag(cx + cw - 60, cy + 8, 52, Data.RARITY[it.rarity].name, RC(it.rarity)); }
        else { UI.art(artOf(tab, it), cx + cw / 2, cy + 64, 96); UI.text(it.name, cx + cw / 2, cy + 120, { size: 20, weight: '800', align: 'center' }); if (tab === 1 && d.broken[it.id]) tag(cx + 8, cy + 8, 62, '已损坏', '#d9534f'); else if (isEq(tab, it)) tag(cx + 8, cy + 8, 62, '使用中', '#2fcf7a'); if (tab >= 3 && tab !== 1) { UI.fillRR(cx + cw - 56, cy + 8, 48, 26, 13, 'rgba(0,40,90,.6)', '#fff', 1.6); UI.text('×' + countOf(tab, it), cx + cw - 32, cy + 21, { size: 15, weight: '800', align: 'center' }); } if (tab <= 2) UI.text(statOf(tab, it), cx + cw / 2, cy + 140, { size: 12.5, color: C.dim, align: 'center', weight: '600' }); }
      });
      g.restore(); UI.region(gx, gy, gw, gh, { down: () => { WH.ss = WH.scroll; }, move: (px, py, dx, dy) => { WH.scroll = WH.ss - dy; }, tap: (px, py) => { const col = Math.floor((px - gx) / (cw + 16)), row = Math.floor((py - gy + WH.scroll) / (chh + 12)), i = row * cols + col; if (col >= 0 && col < cols && list[i]) { WH.sel[tab] = list[i].id; } } });
      // detail
      const dx = x + 724, dw = 338, dy = y + 32; card(dx, dy, dw, 414, false); if (!selItem) return; const it = selItem, cxm = dx + dw / 2;
      if (tab === 0) {
        const n = d.inv[it.id]; UI.image(img(it.id), dx + 10, dy + 6, dw - 20, 150); UI.text(it.name, cxm, dy + 182, { size: 32, align: 'center', weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6 }); UI.text(Data.RARITY[it.rarity].name, cxm, dy + 212, { size: 15, align: 'center', color: RC(it.rarity), weight: '800', ls: 4, stroke: 'rgba(0,30,70,.5)', sw: 4 });
        UI.text(`库存 ${n}`, dx + 24, dy + 242, { size: 18, weight: '700', color: C.dim }); UI.art('coin', dx + dw - 120, dy + 242, 28); UI.text(`${it.price}/条`, dx + dw - 98, dy + 242, { size: 20, weight: '800', color: '#e8cf8e' });
        const sq = Math.max(1, Math.min(n, WH.sq[it.id] || 1)); UI.stepper(dx + (dw - 150) / 2, dy + 258, 150, sq, 1, n, v => { WH.sq[it.id] = v; });
        UI.button(dx + 20, dy + 312, dw - 40, 50, `出售 ${sq} 条  +${sq * it.price}`, 'primary', () => { const v = Save.sell(it.id, sq); WH.sq[it.id] = 1; Sfx.play('coin'); UI.pushToast(`出售 +${v}`, '#e8cf8e'); }, { size: 20 }); UI.button(dx + 20, dy + 370, dw - 40, 34, `全部出售  +${n * it.price}`, 'blue', () => { const v = Save.sell(it.id, n); Sfx.play('coin'); UI.pushToast(`出售 +${v}`, '#e8cf8e'); }, { size: 16 });
        let total = 0; for (const o of list) total += d.inv[o.id] * o.price; UI.button(x + 156, y + P.h - 74, 300, 50, `一键出售全部  +${fmt(total)}`, 'good', () => { const v = Save.sellAll(); Sfx.play('coin'); UI.pushToast(`出售完成 +${v}`, '#e8cf8e'); }, { size: 19 });
      } else {
        UI.art(artOf(tab, it), cxm, dy + 84, 140); UI.text(it.name, cxm, dy + 176, { size: 30, align: 'center', weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6 });
        if (tab <= 3) UI.text(statOf(tab, it), cxm, dy + 210, { size: 16, align: 'center', color: '#a9d3e0', weight: '800' }); if (tab >= 3) UI.text(`拥有 ${countOf(tab, it)}`, cxm, dy + 236, { size: 17, align: 'center', color: '#e8cf8e', weight: '800' });
        UI.wrap(it.desc, dx + 28, dy + 258, dw - 56, 24, 15, C.dim);
        if (tab <= 2) { if (tab === 1 && d.broken[it.id]) { UI.text('状态：已损坏，需在商城修复', cxm, dy + 236, { size: 15, align: 'center', color: '#ffb0a8', weight: '700' }); UI.button(dx + 24, dy + 346, dw - 48, 52, '已损坏 · 去修复', 'danger', () => Game.open('shop', 0), { size: 21 }); } else if (isEq(tab, it)) UI.button(dx + 24, dy + 346, dw - 48, 52, '使用中', 'dim', null, { size: 21 }); else UI.button(dx + 24, dy + 346, dw - 48, 52, '装备', 'good', () => { Save.equip(KINDS[tab], it.id); Sfx.play('catch', { gain: .5 }); }, { size: 22 }); }
        else if (tab === 3) { if (isEq(tab, it)) UI.button(dx + 24, dy + 346, (dw - 60) / 2, 52, '卸下', 'ghost', () => Save.unequipBait(), { size: 20 }); else UI.button(dx + 24, dy + 346, (dw - 60) / 2, 52, '装备', 'good', () => { Save.equip('bait', it.id); Sfx.play('catch', { gain: .5 }); }, { size: 20 }); UI.button(dx + 36 + (dw - 60) / 2, dy + 346, (dw - 60) / 2, 52, '补充', 'primary', () => Game.open('shop', 2), { size: 20 }); }
        else { if (it.id === 'energy') UI.button(dx + 24, dy + 346, dw - 48, 52, '使用', (d.items.energy > 0 && d.energy < Data.CFG.energyMax) ? 'good' : 'dim', () => { if (Save.useItem('energy')) { Sfx.play('coin'); UI.pushToast('体力 +30', '#9fffc8'); } }, { size: 22 }); else UI.button(dx + 24, dy + 346, dw - 48, 52, it.id === 'hourglass' ? '开局自动使用' : '钓鱼时在道具槽使用', 'dim', null, { size: 19 }); }
      }
    }
  };
  // ---------- shop ----------
  const SH = { tab: 0, qty: {}, sx: 0, ss: 0 };
  const STABS = [['鱼竿', 'rod_carbon'], ['钓钩', 'hook_gold'], ['鱼饵', 'worm'], ['道具', 'energy'], ['钓具', 'sonar']];
  const shop = {
    draw() {
      const { x, y } = frame('商城', () => Game.close()), d = Save.d, g = UI.ctx;
      STABS.forEach(([lab, art], i) => { const tx = x + 30 + i * 134, on = SH.tab === i; UI.fillRR(tx, y + 34, 126, 52, 26, on ? UI.vgrad(y + 34, 52, '#ffe9a0', '#ffc24a') : 'rgba(255,255,255,.2)', on ? '#fff' : 'rgba(255,255,255,.45)', on ? 3 : 1.6); UI.art(art, tx + 28, y + 60, 40); UI.text(lab, tx + 78, y + 61, { size: 20, weight: '800', align: 'center', color: on ? '#7a4300' : '#fff', stroke: on ? null : 'rgba(0,36,80,.6)', sw: 4, ls: 2 }); UI.region(tx, y + 34, 126, 52, { tap: () => { SH.tab = i; SH.sx = 0; } }); });
      walletBar(x + P.w - 360, y + 37);
      const list = [Data.RODS, Data.HOOKS, Data.BAITS, Data.ITEMS, Data.GEAR][SH.tab], kind = ['rod', 'hook', 'bait', 'item', 'gear'][SH.tab], cw = 316, ch = 410, gap = 26, total = list.length * cw + (list.length - 1) * gap, view = P.w - 40, cy = y + 108;
      const maxS = Math.max(0, total - view); SH.sx = Math.max(0, Math.min(maxS, SH.sx)); const sx = total <= view ? x + (P.w - total) / 2 : x + 20 - SH.sx;
      if (maxS > 0) UI.region(x + 20, cy, view, ch, { down: () => { SH.ss = SH.sx; }, move: (px, py, dx) => { SH.sx = SH.ss - dx; } });
      g.save(); g.beginPath(); g.rect(x + 8, cy - 10, P.w - 16, ch + 24); g.clip();
      list.forEach((it, i) => { const cx = sx + i * (cw + gap); if (cx > x + P.w || cx + cw < x) return; const own = kind === 'rod' ? d.ownRods.includes(it.id) : kind === 'hook' ? d.ownHooks.includes(it.id) : false, using = (kind === 'rod' && d.rod === it.id) || (kind === 'hook' && d.hook === it.id);
        card(cx, cy, cw, ch, using); const art = (kind === 'item' || kind === 'gear') ? it.id : Art.keyFor(kind, it);
        g.beginPath(); g.arc(cx + cw / 2, cy + 92, 70, 0, 6.3); g.fillStyle = rgb(cx, cy); g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(); UI.art(art, cx + cw / 2, cy + 90, 132);
        UI.text(it.name, cx + cw / 2, cy + 190, { size: 27, align: 'center', weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6 }); UI.wrap(it.desc, cx + 24, cy + 216, cw - 48, 23, 14, C.dim);
        if (kind === 'rod' && d.broken[it.id]) tag(cx + cw - 76, cy + 16, 64, '已损坏', '#d9534f');
        if (kind === 'rod') UI.text(`竿体强度 ×${it.power.toFixed(2)}`, cx + cw / 2, cy + 288, { size: 16, align: 'center', color: '#a9d3e0', weight: '800' });
        if (kind === 'hook') UI.text(`判定范围 +${Math.round((it.radius - 1) * 100)}%`, cx + cw / 2, cy + 288, { size: 16, align: 'center', color: '#a9d3e0', weight: '800' });
        const multi = kind === 'bait' || kind === 'gear' || (kind === 'item' && !it.gem), key = kind + it.id, qty = multi ? (SH.qty[key] || 1) : 1, by = cy + ch - 62;
        if (multi) { UI.stepper(cx + (cw - 150) / 2, cy + 294, 150, qty, 1, 99, v => { SH.qty[key] = v; }); UI.text(`库存 ${kind === 'bait' ? d.baits[it.id] || 0 : d.items[it.id] || 0}`, cx + cw - 16, cy + 16, { size: 14, align: 'right', color: '#e8cf8e', weight: '800' }); }
        if (kind === 'rod' && d.broken[it.id]) { const rc = Save.repairCost(it.id); UI.button(cx + 28, by, cw - 56, 50, rc > 0 ? '修复  ' + rc : '免费修复', 'primary', () => { const e = Save.repairRod(it.id); if (e) { UI.pushToast(e === '金币不足' ? '金币不足，可去任务-签到领取' : e, '#d98a7e'); Sfx.play('fail'); } else { UI.pushToast('修复完成 · ' + it.name, '#9fe0b8'); Sfx.play('coin'); } }, { size: 20, art: rc > 0 ? 'coin' : null, iconSize: 32 }); }
        else if (using) UI.button(cx + 28, by, cw - 56, 50, '使用中', 'dim', null, { size: 21 });
        else if (own) UI.button(cx + 28, by, cw - 56, 50, '装备', 'good', () => { Save.equip(kind, it.id); Sfx.play('catch', { gain: .5 }); }, { size: 22 });
        else { const tot = it.gem ? it.gem * qty : it.price * qty; UI.button(cx + 28, by, cw - 56, 50, String(tot), 'primary', () => { const e = Save.buy(kind, it, qty); if (e) { UI.pushToast(e, '#d98a7e'); Sfx.play('fail'); } else { UI.pushToast(multi ? `已购买 ${it.name} ×${qty}` : `已购买 ${it.name}`, '#9fe0b8'); Sfx.play('coin'); } }, { size: 24, art: it.gem ? 'gem' : 'coin', iconSize: 36 }); }
      });
      g.restore();
    }
  };  const rgb = () => 'rgba(255,255,255,.2)';
  // ---------- codex ----------
  const CX = { sel: 'crucian', cat: 0, scroll: 0, ss: 0 };
  const codex = {
    draw() {
      const { x, y } = frame('图鉴', () => Game.close()), d = Save.d, g = UI.ctx, cats = [['鱼类', 'basket', true], ['鱼竿', 'rod_carbon', false], ['船只', 'shop', false], ['鱼饵', 'worm', false]];
      cats.forEach(([lab, art, ok], i) => { const cy = y + 40 + i * 82, on = CX.cat === i; UI.fillRR(x + 20, cy, 116, 74, 18, on ? UI.vgrad(cy, 74, '#ffe9a0', '#ffc24a') : 'rgba(255,255,255,.18)', on ? '#fff' : 'rgba(255,255,255,.4)', on ? 3 : 1.6); UI.art(art, x + 78, cy + 28, 44); UI.text(lab, x + 78, cy + 60, { size: 16, align: 'center', weight: '800', color: on ? '#7a4300' : '#fff', stroke: on ? null : 'rgba(0,36,80,.6)', sw: 4, ls: 2 }); if (!ok) UI.art('lock', x + 118, cy + 12, 22); UI.region(x + 20, cy, 116, 74, { tap: ok ? () => { CX.cat = i; } : () => UI.pushToast('即将开放', '#fff') }); });
      const seen = Data.FISH.filter(f => d.seen[f.id]).length; UI.text(`收集 ${seen}/${Data.FISH.length}`, x + 78, y + 384, { size: 15, align: 'center', weight: '800', stroke: 'rgba(0,36,80,.6)', sw: 4 }); g.fillStyle = 'rgba(0,40,90,.5)'; UI.rr(x + 26, y + 404, 104, 12, 6); g.fill(); g.fillStyle = UI.vgrad(y + 404, 12, '#9ff5c0', '#2fcf7a'); UI.rr(x + 26, y + 404, Math.max(10, 104 * seen / Data.FISH.length), 12, 6); g.fill();
      if (CX.cat !== 0) { UI.text('即将开放', x + 560, y + 280, { size: 34, align: 'center', weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6, ls: 8 }); return; }
      const gx = x + 156, gy = y + 36, cols = 4, cw = 142, ch = 104;
      const rowsN = Math.ceil(Data.FISH.length / cols), maxS = Math.max(0, rowsN * (ch + 8) - 424); CX.scroll = Math.max(0, Math.min(maxS, CX.scroll)); g.save(); g.beginPath(); g.rect(gx - 4, gy - 4, cols * (cw + 8) + 4, 432); g.clip(); UI.region(gx - 4, gy - 4, cols * (cw + 8) + 4, 432, { down: () => { CX.ss = CX.scroll; }, move: (px, py, dx, dy) => { CX.scroll = CX.ss - dy; } });
      Data.FISH.forEach((f, i) => { const cx = gx + (i % cols) * (cw + 8), cy = gy + Math.floor(i / cols) * (ch + 8) - CX.scroll, s = d.seen[f.id]; if (cy > gy + 430 || cy + ch < gy - 4) return; card(cx, cy, cw, ch, CX.sel === f.id); UI.image(s ? img(f.id) : sil(f.id), cx + 7, cy + 4, 128, 64); UI.text(s ? f.name : '？？？', cx + cw / 2, cy + 86, { size: 15, align: 'center', weight: '800' }); g.fillStyle = s ? RC(f.rarity) : 'rgba(255,255,255,.25)'; UI.rr(cx + 14, cy + ch - 8, cw - 28, 4, 2); g.fill(); UI.region(cx, cy, cw, ch, { tap: () => { CX.sel = f.id; } }); }); g.restore();
      const f = Data.byId[CX.sel], s = d.seen[f.id], dx = gx + 4 * 150 + 8, dw = x + P.w - 24 - dx; card(dx, gy, dw, 440, false);
      UI.image(s ? img(f.id) : sil(f.id), dx + 8, gy + 4, dw - 16, (dw - 16) / 2); const ty = gy + (dw - 16) / 2 + 22; UI.text(s ? f.name : '？？？', dx + 18, ty, { size: 28, weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6 });
      if (!s) { UI.text('尚未捕获，去试试吧', dx + 18, ty + 40, { size: 17, color: C.dim }); return; }
      if (typeof Quests !== 'undefined') { const rc = (d.rec && d.rec[f.id]) || { best: 0, n: [0, 0, 0, 0] }, ry = gy + 124; UI.fillRR(dx + 10, ry, dw - 20, 26, 13, 'rgba(6,16,28,.7)'); UI.text(`最大 ${rc.best ? rc.best + 'kg' : '—'}`, dx + 22, ry + 13, { size: 12.5, weight: '700', color: '#e8cf8e', shadow: false }); for (let i = 0; i < 4; i++) { const qx = dx + 112 + i * 44; g.beginPath(); g.arc(qx, ry + 13, 4, 0, 6.3); g.fillStyle = Quests.QCOL[i]; g.fill(); UI.text('' + ((rc.n && rc.n[i]) || 0), qx + 8, ry + 13, { size: 12.5, weight: '700', shadow: false }); } UI.text('经验 +' + Save.expFor(f.id), dx + dw - 22, ry + 13, { size: 12.5, align: 'right', color: '#9cf0ff', weight: '700', shadow: false }); }
      UI.text(f.sci, dx + 18, ty + 28, { size: 12.5, color: C.dim, weight: '500' }); tag(dx + dw - 82, ty - 14, 66, Data.RARITY[f.rarity].name, RC(f.rarity)); UI.stars(dx + dw - 84, ty + 30, f.rarity + 1, 14, '#e8cf8e');
      let yy = ty + 58; const row = (k, v) => { UI.text(k, dx + 18, yy, { size: 13, color: '#e8cf8e', weight: '800', ls: 2 }); yy = UI.wrap(v, dx + 66, yy, dw - 84, 21, 12.5, '#fff') + 3; };
      row('科属', f.family); row('体重', `${f.kg[0]} – ${f.kg[1]} kg`); row('栖息', f.habitat); row('食性', f.diet); row('习性', f.habit);
    }
  };
  // ---------- tasks: daily quests + achievements (logic in quests.js) ----------
  const TK = { tab: 0, scroll: 0, ss: 0 };
  const bar = (x, y, w, h, f, col) => { UI.fillRR(x, y, w, h, h / 2, 'rgba(255,255,255,.12)'); if (f > 0) UI.fillRR(x, y, Math.max(h, w * Math.min(1, f)), h, h / 2, col || '#e8cf8e'); };
  function chips(r, x, y) { const list = []; if (r.coins) list.push(['coin', '' + r.coins]); if (r.gems) list.push(['gem', '' + r.gems]); if (r.item && r.n) list.push([r.item, '×' + r.n]); for (const [a, t] of list) { UI.art(a, x + 13, y, 26); UI.text(t, x + 30, y + 1, { size: 15, weight: '700', color: '#e8cf8e', shadow: false }); x += 30 + UI.measure(t, 15, '700') + 16; } return x; }
  function claimBtn(x, y, state, tap) { if (state === 2) UI.button(x, y, 124, 46, '已领取', 'dim', null, { size: 18 }); else if (state === 1) UI.button(x, y, 124, 46, '领取', 'primary', () => { tap(); Sfx.play('coin'); }, { size: 20 }); else UI.button(x, y, 124, 46, '进行中', 'dim', null, { size: 18 }); }
  const tasks = {
    draw() {
      const { x, y } = frame('任务', () => Game.close()), g = UI.ctx, Q = Quests, daily = Q.daily(), ach = Q.achList(), grow = Q.growList(), coll = Q.collList(), dp = daily.filter(t => !t.claimed && t.prog >= t.tgt).length + (Q.chestReady() ? 1 : 0), gp = grow.filter(a => a.can).length, cp = coll.filter(a => a.can).length, ap = ach.filter(a => a.can).length, sp = Q.signReady() ? 1 : 0;
      [['每日任务', 'task', dp], ['成长', 'rod_bamboo', gp], ['收集', 'basket', cp], ['成就', 'book', ap], [Q.signDone() ? '每日签到' : '七日签到', 'coin', sp]].forEach(([lab, art, n], i) => { const ty = y + 36 + i * 78, on = TK.tab === i; UI.fillRR(x + 20, ty, 116, 70, 18, on ? UI.vgrad(ty, 70, '#ffe9a0', '#ffc24a') : 'rgba(255,255,255,.18)', on ? '#fff' : 'rgba(255,255,255,.4)', on ? 3 : 1.6); UI.art(art, x + 78, ty + 24, 40); UI.text(lab, x + 78, ty + 57, { size: 16, align: 'center', weight: '800', color: on ? '#7a4300' : '#fff', stroke: on ? null : 'rgba(0,36,80,.6)', sw: 4, ls: 2 }); if (n) { g.beginPath(); g.arc(x + 126, ty + 8, 11, 0, 6.3); g.fillStyle = '#ff4d3a'; g.fill(); UI.text('' + n, x + 126, ty + 9, { size: 13, align: 'center', weight: '800', shadow: false }); } UI.region(x + 20, ty, 116, 70, { tap: () => { TK.tab = i; TK.scroll = 0; } }); });
      const cx = x + 156, cw = P.w - 156 - 24, cy = y + 36, ch = 410;
      if (TK.tab === 0) {
        daily.forEach((t, i) => {
          const ry = cy + i * 66;
          card(cx, ry, cw, 60, false);
          UI.art('task', cx + 36, ry + 30, 44);
          UI.text(Q.dailyText(t), cx + 68, ry + 22, { size: 18, weight: '800' });
          bar(cx + 68, ry + 40, 260, 8, t.prog / t.tgt, t.prog >= t.tgt ? '#58c9a0' : '#e8cf8e');
          UI.text(`${t.prog}/${t.tgt}`, cx + 336, ry + 45, { size: 13, weight: '700', color: C.dim, shadow: false });
          chips(t.r, cx + cw - 330, ry + 30);
          claimBtn(cx + cw - 132, ry + 7, t.claimed ? 2 : t.prog >= t.tgt ? 1 : 0, () => Q.claimDaily(i));
        });
        const ry2 = cy + daily.length * 66 + 6, ready = Q.chestReady(), done = Q.chestClaimed(), got = daily.filter(t => t.claimed).length;
        card(cx, ry2, cw, 66, ready); UI.art('basket', cx + 36, ry2 + 33, 44); UI.text('今日全勤宝箱', cx + 68, ry2 + 26, { size: 19, weight: '800' }); UI.text(`已领取 ${got}/${daily.length} 个每日任务`, cx + 68, ry2 + 47, { size: 13, color: C.dim, weight: '500' });
        chips(Q.CHEST, cx + cw - 330, ry2 + 33);
        claimBtn(cx + cw - 132, ry2 + 10, done ? 2 : ready ? 1 : 0, () => Q.claimChest()); return;
      }
      if (TK.tab === 4) {
        if (Q.signDone()) {
          const can = Q.dailySignReady(), ry = cy + 120;
          card(cx, ry, cw, 130, can);
          UI.art('coin', cx + 58, ry + 65, 66);
          UI.text('每日签到', cx + 118, ry + 44, { size: 26, weight: '800' });
          UI.text('每天登录可领取一次，次日零点后刷新', cx + 118, ry + 74, { size: 14, color: C.dim, weight: '500' });
          UI.text('奖励', cx + 118, ry + 102, { size: 13, color: C.faint, weight: '700', ls: 2, shadow: false });
          chips(Q.SIGN_DAILY, cx + 166, ry + 102);
          if (can) UI.button(cx + cw - 150, ry + 40, 134, 50, '领取', 'primary', () => { if (Q.claimDailySign()) Sfx.play('coin'); }, { size: 20 });
          else UI.button(cx + cw - 150, ry + 40, 134, 50, '已领取', 'dim', null, { size: 18 });
          return;
        }
        Q.signList().forEach((s, i) => {
          const ry = cy + i * 56;
          card(cx, ry, cw, 50, s.can);
          UI.text(`第 ${s.day} 天`, cx + 20, ry + 31, { size: 19, weight: '800', color: s.done ? C.dim : C.text });
          chips(s.rew, cx + 150, ry + 25);
          if (s.done) UI.button(cx + cw - 132, ry + 6, 116, 38, '已领取', 'dim', null, { size: 17 });
          else if (s.can) UI.button(cx + cw - 132, ry + 6, 116, 38, '领取', 'primary', () => { if (Q.claimSign()) Sfx.play('coin'); }, { size: 19 });
          else UI.button(cx + cw - 132, ry + 6, 116, 38, s.wait ? '明天再来' : '未开启', 'dim', null, { size: 15 });
        });
        return;
      }
      const listView = (items, claim) => {
        const order = items.slice().sort((a, b) => (b.can - a.can) || (a.done - b.done)), rh = 76, gap = 8, maxS = Math.max(0, order.length * (rh + gap) - gap - ch); TK.scroll = Math.max(0, Math.min(maxS, TK.scroll));
        UI.region(cx, cy, cw, ch, { down: () => { TK.ss = TK.scroll; }, move: (px, py, dx, dy) => { TK.scroll = TK.ss - dy; } }); g.save(); g.beginPath(); g.rect(cx - 4, cy - 2, cw + 8, ch + 4); g.clip();
        order.forEach((a, i) => { const ry = cy + i * (rh + gap) - TK.scroll; if (ry + rh < cy - 4 || ry > cy + ch + 4) return; card(cx, ry, cw, rh, a.can);
          UI.text(a.name, cx + 20, ry + 25, { size: 20, weight: '800', color: a.done ? C.dim : C.text }); UI.text(a.desc, cx + 20, ry + 54, { size: 14, color: C.dim, weight: '500' });
          bar(cx + 330, ry + 24, 200, 9, a.done ? 1 : a.v / a.tgt, a.done || a.can ? '#58c9a0' : '#e8cf8e'); UI.text(a.done ? '已完成' : `${a.v}/${a.tgt}`, cx + 330, ry + 52, { size: 14, weight: '700', color: C.dim, shadow: false });
          if (!a.done) chips(a.rew, cx + 500, ry + 38); claimBtn(cx + cw - 144, ry + 15, a.done ? 2 : a.can ? 1 : 0, () => claim(a.id)); });
        g.restore();
        if (maxS > 0) { const th = Math.max(30, ch * ch / (ch + maxS)); UI.fillRR(cx + cw + 6, cy + (ch - th) * TK.scroll / maxS, 4, th, 2, 'rgba(255,255,255,.3)'); }
      };
      if (TK.tab === 1) return listView(grow, Q.claimGrow);
      if (TK.tab === 2) return listView(coll, Q.claimColl);
      listView(ach, Q.claimAch);
    }
  };
  // ---------- wechat login (first launch) ----------
  const login = {
    draw() {
      const W = 700, H = 440, x = (UI.W - W) / 2, y = 150, g = UI.ctx;
      g.fillStyle = 'rgba(2,8,14,.5)'; g.fillRect(0, 0, UI.W, UI.H); UI.block();
      UI.region(0, 0, UI.W, UI.H, { tap: () => { Save.d.loginPrompted = true; Save.commit(); Cloud.hideButton(); Game.close(); } });
      UI.panel(x, y, W, H, { r: 30 });
      UI.ribbon(UI.W / 2, y - 76, '微信登录');
      UI.button(x + W - 30, y - 48, 52, 52, null, 'danger', () => { Save.d.skipLogin = true; Save.d.loginPrompted = true; Save.commit(); Cloud.hideButton(); Game.close(); }, { icon: 'close', iconSize: 22, r: 26 });
      UI.art('rod_carbon', x + W / 2, y + 90, 126);
      UI.text('登录后云端存档', x + W / 2, y + 170, { size: 28, align: 'center', weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6 });
      UI.wrap('仓库、图鉴、钓鱼日记都会自动同步到云端，换手机重新登录微信也能完整找回。', x + 70, y + 208, W - 140, 28, 18, C.dim);
      const bx = x + 60, by = y + H - 140, bw = W - 120, bh = 58, sc = Platform.screen().w / UI.W;
      const done = how => {
        Cloud.hideButton();
        try {
          if (how === 'wechat' || how === 'anon') {
            if (Cloud.hasCloudSave()) { Cloud.adopt(); UI.dirty(); UI.pushToast('登录成功，已恢复云端存档', '#9fe0b8'); Game.close(); return; }
            if (Save.hasGuestProgress()) { Game.close(); Game.open('bind'); return; }
            Cloud.startFresh();
            UI.pushToast(how === 'anon' ? '已登录（微信未提供头像昵称）' : '登录成功，已创建新账号', '#9fe0b8');
            Game.close(); return;
          }
          if (how === 'privacy') UI.pushToast('请先同意隐私保护指引后再登录', '#ffd89a');
          else if (how === 'denied') UI.pushToast('未授权头像昵称，已跳过登录', '#ffd89a');
          else UI.pushToast('暂未登录，可继续以游客身份游玩', '#ffd89a');
          Game.close();
        } finally { Save.d.loginPrompted = true; Save.commit(); }
      };
      // 弹窗打开就把微信原生授权按钮挂到画布按钮上，点一次即可拉起授权（不再需要点两下）
      Cloud.arm({ left: bx * sc, top: by * sc, width: bw * sc, height: bh * sc }, done);
      UI.button(bx, by, bw, bh, '微信一键登录', 'primary', () => {
        Cloud.login({ left: bx * sc, top: by * sc, width: bw * sc, height: bh * sc }, () => UI.pushToast('请点击「微信一键登录」按钮完成授权', '#ffd89a')).then(done).catch(() => UI.pushToast('登录失败，可稍后再试', '#d98a7e'));
      }, { size: 24, ls: 4 });
      UI.button(x + 60, y + H - 68, W - 120, 44, '暂不登录，先本地游玩', 'ghost', () => { Save.d.skipLogin = true; Save.d.loginPrompted = true; Save.commit(); Cloud.hideButton(); Game.close(); }, { size: 18 });
    }
  };
  // ---------- 首次绑定：游客进度是否带入微信账号 ----------
  const bind = {
    draw() {
      const W = 700, H = 400, x = (UI.W - W) / 2, y = 160, g = UI.ctx;
      g.fillStyle = 'rgba(2,8,14,.5)'; g.fillRect(0, 0, UI.W, UI.H); UI.block(); UI.panel(x, y, W, H, { r: 30 }); UI.ribbon(UI.W / 2, y - 76, '微信登录');
      UI.button(x + W - 30, y - 48, 52, 52, null, 'danger', () => Game.close(), { icon: 'close', iconSize: 22, r: 26 });
      UI.text('检测到本机游客进度', x + 40, y + 56, { size: 30, weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6 });
      UI.text(`Lv.${Save.d.lv} ${Save.rank()}  ·  金币 ${Save.d.coins}  ·  仓库 ${Save.invCount()} 条鱼`, x + 40, y + 104, { size: 21, color: '#e8cf8e', weight: '800' });
      UI.wrap('要把它带入这个微信账号吗？带入后游客进度会清空；选择重新开始则创建一份全新的账号存档，游客进度仍保留在本机。', x + 40, y + 152, W - 80, 28, 18, C.dim);
      UI.button(x + 40, y + H - 100, 290, 58, '带入微信账号', 'primary', () => { Cloud.bindGuest().then(() => { UI.pushToast('登录成功，游客进度已并入账号', '#9fe0b8'); Game.close(); }); }, { size: 22 });
      UI.button(x + W - 330, y + H - 100, 290, 58, '重新开始', 'ghost', () => { Cloud.startFresh().then(() => { UI.pushToast('登录成功，已创建新账号', '#9fe0b8'); Game.close(); }); }, { size: 22 });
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
      if (!v) { UI.pushToast('昵称不能为空', '#d98a7e'); return; }
      if (v === cur) return;
      Cloud.setProfile(v, '').then(() => UI.pushToast('昵称已更新', '#9fe0b8'));
    };
    if (wx.onKeyboardConfirm) wx.onKeyboardConfirm(onOk);
    wx.showKeyboard({ defaultValue: cur, maxLength: 12, multiple: false, confirmHold: true,
      fail: () => { if (wx.offKeyboardConfirm) wx.offKeyboardConfirm(onOk); UI.pushToast('无法打开键盘，请重试', '#d98a7e'); } });
  }

  function pickAvatar() {
    Cloud.pickAvatar(file => {
      if (!file) { UI.pushToast('头像上传失败，请重试', '#d98a7e'); return; }
      Cloud.setProfile('', file).then(() => UI.pushToast('头像已更新', '#9fe0b8'));
    });
  }

  const profile = {
    draw() {
      const g = UI.ctx, W = 520, H = 430, x = (UI.W - W) / 2, y = 130;
      g.fillStyle = 'rgba(2,8,14,.55)'; g.fillRect(0, 0, UI.W, UI.H); UI.block();
      UI.region(0, 0, UI.W, UI.H, { tap: () => Game.close() });
      UI.panel(x, y, W, H, { r: 26 });
      UI.ribbon(UI.W / 2, y - 74, '我的资料');
      UI.button(x + W - 66, y + 16, 48, 48, null, 'ghost', () => Game.close(), { icon: 'close', iconSize: 20, r: 24 });

      const cx = x + W / 2, cy = y + 108, r = 58, im = Cloud.avatarImg();
      g.save(); g.beginPath(); g.arc(cx, cy, r + 4, 0, 6.3); g.fillStyle = UI.vgrad(cy - r, r * 2, '#ffc65a', '#ff8a1e'); g.fill(); g.restore();
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.clip();
      if (im) g.drawImage(im, cx - r, cy - r, r * 2, r * 2);
      else {
        g.fillStyle = 'rgba(20,60,90,.55)'; g.fillRect(cx - r, cy - r, r * 2, r * 2);
        g.save(); g.translate(cx, cy); g.scale(r / 34, r / 34);
        g.fillStyle = '#ffd9b0'; g.beginPath(); g.arc(0, 7, 18, 0, 6.3); g.fill();
        g.fillStyle = '#f2f6fa'; g.beginPath(); g.ellipse(0, -7, 31, 10, 0, 0, 6.3); g.fill();
        g.beginPath(); g.arc(0, -13, 16, Math.PI, 0); g.fill();
        g.fillStyle = '#2a86e0'; g.fillRect(-35, -9, 70, 3);
        g.restore();
      }
      g.restore();
      UI.region(cx - r, cy - r, r * 2, r * 2, { tap: pickAvatar });
      UI.text('点击头像更换', cx, cy + r + 22, { size: 15, align: 'center', color: C.dim, weight: '700' });

      const nick = Cloud.userNick() || Save.d.name || '钓鱼人';
      UI.text(nick, cx, cy + r + 60, { size: 26, align: 'center', weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 5 });
      UI.region(cx - 120, cy + r + 44, 240, 32, { tap: editNick });
      UI.button(cx - 120, cy + r + 88, 240, 50, '修改昵称', 'primary', editNick, { size: 19 });
      UI.wrap('头像与昵称保存在云端账号，换设备或重新登录后会自动恢复。', x + 46, y + H - 78, W - 92, 22, 13, C.dim);
    }
  };
  // ---------- 账号面板：设置项已合并到这里（游客态不展示云存档与退出登录） ----------
  const AC = { scroll: 0, start: 0 };
  const account = {
    draw() {
      const g = UI.ctx, bx = 84, by = 66, bw = Math.min(460, UI.W - 168), bh = 520;
      g.fillStyle = 'rgba(2,8,14,.3)'; g.fillRect(0, 0, UI.W, UI.H); UI.block();
      UI.region(0, 0, UI.W, UI.H, { tap: () => Game.close() });
      g.beginPath(); g.moveTo(bx - 30, by + 26); g.lineTo(bx + 2, by + 4); g.lineTo(bx + 2, by + 48); g.closePath(); g.fillStyle = 'rgba(8,28,42,.96)'; g.fill();
      UI.panel(bx, by, bw, bh, { r: 24 });

      const logged = typeof Cloud !== 'undefined' && Cloud.logged(), im = logged ? Cloud.avatarImg() : null;
      const cx = bx + 58, cy = by + 58, r = 34;
      g.save(); g.beginPath(); g.arc(cx, cy, r + 3, 0, 6.3); g.fillStyle = UI.vgrad(cy - r, r * 2, '#ffc65a', '#ff8a1e'); g.fill(); g.restore();
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.clip();
      if (im) g.drawImage(im, cx - r, cy - r, r * 2, r * 2);
      else { g.fillStyle = '#ffd9b0'; g.beginPath(); g.arc(cx, cy + 7, 18, 0, 6.3); g.fill(); g.fillStyle = '#f2f6fa'; g.beginPath(); g.ellipse(cx, cy - 7, 31, 10, 0, 0, 6.3); g.fill(); g.beginPath(); g.arc(cx, cy - 13, 16, Math.PI, 0); g.fill(); g.fillStyle = '#2a86e0'; g.fillRect(cx - 35, cy - 9, 70, 3); }
      g.restore();
      UI.region(cx - r, cy - r, r * 2, r * 2, { tap: () => Game.open(logged ? 'profile' : 'login') });
      UI.text(logged ? (Cloud.userNick() || Save.d.name) : '游客模式', bx + 106, by + 42, { size: 24, weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 5 });
      UI.text(logged ? `Lv.${Save.d.lv} ${Save.rank()} · ID ${(Cloud.uuid() || '—').slice(0, 8)}` : '进度仅保存在本机', bx + 106, by + 76, { size: 14, color: C.dim, weight: '600' });

      const ax = bx + 24, ay = by + 112, aw = bw - 48;
      UI.fillRR(ax, ay, aw, 150, 16, 'rgba(255,255,255,.1)', 'rgba(255,255,255,.3)', 1.5);
      if (logged) {
        UI.text('云存档已开启', ax + 18, ay + 30, { size: 19, color: '#8fe4b4', weight: '800' });
        UI.text('自动同步 · 切后台补传', ax + 18, ay + 60, { size: 13, color: C.dim, weight: '600' });
        UI.button(ax + 16, ay + 92, (aw - 44) / 2, 42, '立即同步', 'good', () => { if (typeof Cloud !== 'undefined' && Cloud.flushNow) Cloud.flushNow(); UI.pushToast('已请求同步', '#9fe0b8'); Sfx.play('coin'); }, { size: 16 });
        UI.button(ax + 28 + (aw - 44) / 2, ay + 92, (aw - 44) / 2, 42, '退出登录', 'danger', () => Game.open('logout'), { size: 16 });
      } else {
        UI.text('本地游玩', ax + 18, ay + 30, { size: 19, color: '#e8cf8e', weight: '800' });
        UI.wrap('登录后可同步云端，并带入游客进度。', ax + 18, ay + 58, aw - 36, 18, 13, C.dim);
        UI.button(ax + 16, ay + 92, aw - 32, 42, '微信一键登录', 'primary', () => Game.open('login'), { size: 17 });
      }

      const rows = [
        { t: '钓鱼日记', ic: 'book', tap: () => Game.open('diary') },
        { t: '音乐与音效', ic: Save.d.sound ? 'sound' : 'mute', tap: () => { Save.d.sound = !Save.d.sound; Sfx.setEnabled(Save.d.sound); Save.commit(); }, toggle: true },
        { t: '用户协议', ic: 'book', tap: () => Game.open('info', { title: '用户协议', body: '请文明游戏、合理安排时间；未成年人应在监护人陪同下游玩。游戏内虚拟物品仅在本游戏内使用，不支持现金交易。' }) },
        { t: '隐私政策', ic: 'lock', tap: () => Game.open('info', { title: '隐私政策', body: '我们仅收集微信 openid 用于账号识别；授权头像昵称后保存用于账号展示。云存档用于保存仓库、图鉴与日记，不会共享给第三方。' }) },
        { t: '适龄提示', ic: 'task', tap: () => Game.open('info', { title: '适龄提示与健康忠告', body: '适龄提示：12+。健康忠告：适度游戏益脑，沉迷游戏伤身；合理安排时间，享受健康生活。' }) },
        { t: '概率公示', ic: 'fish', tap: () => Game.open('info', { title: '概率公示', body: '品质：普通约 70%、优品约 22%、极品约 8%、金鳞约 3%。漂流瓶 8%、铜钱 7%、宝箱 2.5%、鱼王现身 60%。随机事件互相独立。' }) },
        { t: '客服反馈', ic: 'gear', tap: () => Game.open('info', { title: '客服反馈', body: '遇到登录或存档异常，请通过微信小游戏客服入口反馈，并注明设备型号、微信版本与问题时间。' }) }
      ];
      const lx = ax, ly = ay + 166, lw = aw, lh = by + bh - 20 - ly, rh = 46, gap = 6, maxS = Math.max(0, rows.length * (rh + gap) - gap - lh);
      AC.scroll = Math.max(0, Math.min(maxS, AC.scroll));
      g.save(); g.beginPath(); UI.rr(lx, ly, lw, lh, 12); g.clip();
      rows.forEach((r, i) => {
        const ry = ly + i * (rh + gap) - AC.scroll;
        if (ry + rh < ly - 4 || ry > ly + lh + 4) return;
        UI.fillRR(lx, ry, lw, rh, 12, 'rgba(255,255,255,.1)', 'rgba(255,255,255,.28)', 1.3);
        if (r.ic === 'sound' || r.ic === 'mute') UI.icon(r.ic, lx + 28, ry + 23, 22, '#fff'); else UI.art(r.ic, lx + 28, ry + 23, 24);
        UI.text(r.t, lx + 52, ry + 24, { size: 16, weight: '800', stroke: 'rgba(0,40,90,.4)', sw: 4 });
        if (r.toggle) {
          UI.fillRR(lx + lw - 64, ry + 13, 40, 20, 10, Save.d.sound ? '#4fd1a5' : 'rgba(255,255,255,.28)');
          UI.fillRR(lx + lw - (Save.d.sound ? 30 : 48), ry + 15, 16, 16, 8, '#fff');
        } else UI.text('›', lx + lw - 28, ry + 24, { size: 25, color: C.dim, weight: '700' });
      });
      g.restore();
      if (maxS > 0) { const th = Math.max(28, lh * lh / (lh + maxS)); UI.fillRR(lx + lw + 6, ly + (lh - th) * AC.scroll / maxS, 4, th, 2, 'rgba(255,255,255,.3)'); }
      UI.region(lx, ly, lw, lh, { down: () => { AC.start = AC.scroll; }, move: (px, py, dx, dy) => { AC.scroll = Math.max(0, Math.min(maxS, AC.start - dy)); }, tap: (px, py) => { const i = Math.floor((py - ly + AC.scroll) / (rh + gap)); if (rows[i]) rows[i].tap(); } });
    }
  };
  // ---------- 通用说明页 ----------
  const info = {
    draw() {
      const a = Game.infoArg || { title: '说明', body: '' };
      const { x, y } = frame(a.title, () => Game.close(), true);
      UI.wrap(a.body, x + 48, P.y + 88, P.w - 96, 28, 19, '#f2f8fc');
      UI.button(x + P.w - 220, y + P.h - 76, 180, 50, '返回', 'primary', () => Game.close(), { size: 20 });
    }
  };
  // ---------- 首次启动隐私同意（登录/游客都必须） ----------
  const privacy = {
    draw() {
      const W = 820, H = 430, x = (UI.W - W) / 2, y = (UI.H - H) / 2, g = UI.ctx;
      g.fillStyle = 'rgba(2,8,14,.72)'; g.fillRect(0, 0, UI.W, UI.H); UI.block();
      UI.panel(x, y, W, H, { r: 30 }); UI.ribbon(UI.W / 2, y - 76, '用户隐私保护指引');
      UI.text('进入游戏前请先阅读并同意', x + 44, y + 68, { size: 24, weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 5 });
      UI.wrap('我们会收集微信 openid 用于账号识别；如你同意授权头像昵称，会保存在账号信息中。云存档用于保存仓库、图鉴与钓鱼日记。无论使用微信登录还是游客模式，都需要先同意本指引；同意后下次进入不再弹出。', x + 44, y + 112, W - 88, 30, 19, C.dim);
      UI.text('用户协议 · 隐私政策 · 适龄提示 12+ · 健康游戏忠告', x + 44, y + 246, { size: 15, color: '#8fe4b4', weight: '700' });
      UI.button(x + 44, y + H - 96, (W - 108) / 2, 60, '同意并继续', 'primary', () => { Save.d.privacyAgreed = true; Save.commit(); Game.close(); if (Game.bootCloud) Game.bootCloud(); }, { size: 23, ls: 3 });
      UI.button(x + 64 + (W - 108) / 2, y + H - 96, (W - 108) / 2, 60, '拒绝', 'ghost', () => UI.pushToast('需要同意用户隐私保护指引后才能进入游戏', UI.C.bad), { size: 23 });
    }
  };
  const logout = {
    draw() {
      const W = 600, H = 340, x = (UI.W - W) / 2, y = 200, g = UI.ctx;
      g.fillStyle = 'rgba(2,8,14,.6)'; g.fillRect(0, 0, UI.W, UI.H); UI.block(); UI.panel(x, y, W, H, { r: 30 }); UI.ribbon(UI.W / 2, y - 76, '退出登录');
      UI.text('确认退出当前微信账号？', x + W / 2, y + 84, { size: 28, align: 'center', weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6 });
      UI.wrap('退出后回到游客模式，本账号的进度已保存在云端，下次登录会自动恢复。', x + 50, y + 130, W - 100, 28, 18, C.dim);
      UI.button(x + 40, y + H - 86, 240, 54, '取消', 'ghost', () => Game.close(), { size: 22 });
      UI.button(x + W - 280, y + H - 86, 240, 54, '确认退出', 'danger', () => { Cloud.logout(); UI.pushToast('已退出登录，当前为游客模式', '#ffd89a'); Game.close(); }, { size: 22 });
    }
  };
  // ---------- float tuning mini-game (调漂): add lead shots until the float shows the right number of marks (目) once the bait is on ----------
  const TUNE = { init: false, mode: 1, lead: 6, baited: false, disp: 8, vel: 0 }, MODES = [{ n: '钓浅', t: 4 }, { n: '钓半水', t: 3 }, { n: '钓底', t: 2 }], QN = { perfect: '完美', good: '良好', fair: '一般', poor: '偏差' };
  const baitMarks = () => ({ worm: 1.2, sweet: 1.6, secret: 2 })[(Save.bait() || {}).id] || 1.2, tuneMarks = () => Math.max(-1, Math.min(9, 9 - TUNE.lead * .5 - (TUNE.baited ? baitMarks() : 0)));
  const tuneGrade = () => { const e = Math.abs(tuneMarks() - MODES[TUNE.mode].t); return e <= .25 ? 'perfect' : e <= .75 ? 'good' : e <= 1.5 ? 'fair' : 'poor'; };
  const tune = {
    draw(dt) {
      const W = 920, H = 540, x = (UI.W - W) / 2, y = 100, g = UI.ctx, close = () => { TUNE.init = false; Game.close(); };
      if (!TUNE.init) { TUNE.init = true; TUNE.lead = Save.d.tune ? Math.max(0, Math.round((9 - Save.d.tune.marks - baitMarks()) * 2)) : 6; TUNE.baited = false; TUNE.disp = tuneMarks(); TUNE.vel = 0; }
      const tm = tuneMarks(); TUNE.vel += ((tm - TUNE.disp) * 70 - TUNE.vel * 7) * dt; TUNE.disp += TUNE.vel * dt;
      g.fillStyle = 'rgba(2,8,14,.5)'; g.fillRect(0, 0, UI.W, UI.H); UI.block(); UI.panel(x, y, W, H, { r: 30 }); UI.ribbon(UI.W / 2, y - 76, '调 漂'); UI.button(x + W - 30, y - 48, 52, 52, null, 'danger', close, { icon: 'close', iconSize: 22, r: 26 });
      // tank
      const tx = x + 30, ty = y + 30, tw = 440, th = H - 60, sy = ty + 230, cx = tx + tw / 2, PM = 18; g.save(); UI.rr(tx, ty, tw, th, 22); g.clip();
      g.fillStyle = UI.vgrad(ty, sy - ty, '#1a2a38', '#4a6070'); g.fillRect(tx, ty, tw, sy - ty); g.fillStyle = UI.vgrad(sy, ty + th - sy, '#2c6a78', '#0a2230'); g.fillRect(tx, sy, tw, ty + th - sy);
      g.fillStyle = '#8a7a5c'; g.fillRect(tx, ty + th - 22, tw, 22); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(tx, sy - 1, tw, 2);
      const top = sy - TUNE.disp * PM, tipL = 9 * PM, bodyC = top + tipL + 26, lineY = bodyC + 26, hookY = Math.min(ty + th - 40, lineY + 110);
      // scale ticks at the water line: marks above the surface
      g.font = '600 13px sans-serif'; g.fillStyle = 'rgba(255,255,255,.5)'; g.textAlign = 'left'; for (let i = 1; i <= 9; i++) { const yy = sy - i * PM; g.fillRect(tx + 24, yy, 12, 1.5); g.fillText(String(i), tx + 40, yy + 4); }
      // line + lead shots + hook + bait
      g.strokeStyle = 'rgba(230,240,245,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, lineY - 4); g.lineTo(cx, hookY); g.stroke();
      for (let i = 0; i < Math.min(16, TUNE.lead); i++) { const yy = lineY + 10 + i * 5; if (yy > hookY - 14) break; const gr = g.createRadialGradient(cx - 2, yy - 2, 0, cx, yy, 5); gr.addColorStop(0, '#d8dde0'); gr.addColorStop(1, '#3a4248'); g.fillStyle = gr; g.beginPath(); g.ellipse(cx, yy, 5, 3, 0, 0, 6.3); g.fill(); }
      g.strokeStyle = '#b8c2ca'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(cx, hookY); g.lineTo(cx, hookY + 16); g.arc(cx + 8, hookY + 16, 8, Math.PI, 0.4, true); g.stroke();
      if (TUNE.baited) { g.fillStyle = '#b86a5a'; g.beginPath(); g.ellipse(cx + 4, hookY + 22, 11, 3.4, .5, 0, 6.3); g.fill(); }
      // float: banded tip, tapered body
      const tipG = g.createLinearGradient(cx - 5, 0, cx + 5, 0); tipG.addColorStop(0, '#1a1a1a'); tipG.addColorStop(.45, '#555'); tipG.addColorStop(1, '#111');
      g.fillStyle = tipG; g.fillRect(cx - 4, top, 8, tipL); for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#d8d2c0' : '#d96b2c'; g.fillRect(cx - 4, top + i * PM + 2, 8, PM - 4); }
      const bg = g.createLinearGradient(cx - 14, 0, cx + 14, 0); bg.addColorStop(0, '#0e2a26'); bg.addColorStop(.35, '#3c8a7a'); bg.addColorStop(1, '#0a1c1a'); g.fillStyle = bg; g.beginPath(); g.moveTo(cx - 4, top + tipL - 2); g.bezierCurveTo(cx - 20, bodyC - 8, cx - 15, bodyC + 22, cx, lineY); g.bezierCurveTo(cx + 15, bodyC + 22, cx + 20, bodyC - 8, cx + 4, top + tipL - 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(cx - 7, bodyC - 12, 3, 28); g.fillStyle = 'rgba(40,90,110,.28)'; g.fillRect(tx, sy, tw, 60); g.restore();
      // controls
      const rx = x + 500, bm = baitMarks(), cur = Math.max(0, tm);
      UI.text('调目与钓目', rx, y + 52, { size: 18, color: C.dim, weight: '600', ls: 3 }); UI.text('先空钩调平，再挂饵，看露出几目', rx, y + 82, { size: 16, color: C.dim, weight: '500' });
      UI.text('口诀', rx, y + 128, { size: 18, weight: '700', ls: 3 }); [['钓底（线长≈水深）', '钓 2 目'], ['钓半水', '钓 3 目'], ['钓浅 / 悬浮', '钓 4 目']].forEach((r, i) => { UI.text(r[0], rx, y + 158 + i * 28, { size: 16, color: C.dim, weight: '500' }); UI.text(r[1], rx + 250, y + 158 + i * 28, { size: 16, weight: '600' }); });
      UI.text(`饵重 ${bm} 目`, rx, y + 252, { size: 15, color: C.dim, weight: '500' });
      UI.text('铅皮', rx, y + 306, { size: 20, weight: '700' }); UI.button(rx + 90, y + 280, 56, 52, '−', 'blue', () => { TUNE.lead = Math.max(0, TUNE.lead - 1); }, { size: 28 }); UI.text(String(TUNE.lead), rx + 186, y + 307, { size: 26, align: 'center', weight: '700' }); UI.button(rx + 226, y + 280, 56, 52, '+', 'blue', () => { TUNE.lead = Math.min(16, TUNE.lead + 1); }, { size: 28 });
      UI.button(rx + 300, y + 280, 90, 52, TUNE.baited ? '摘饵' : '挂饵', TUNE.baited ? 'dim' : 'blue', () => { TUNE.baited = !TUNE.baited; }, { size: 18 });
      UI.text(`露出  ${cur.toFixed(1)} 目` + (tm < 0 ? '（沉）' : ''), rx, y + 372, { size: 24, weight: '700' }); UI.text(TUNE.baited ? '已挂饵：这就是钓目' : '空钩：这是调目', rx, y + 402, { size: 15, color: C.dim, weight: '500' });
      UI.button(rx, y + H - 90, 390, 60, '定 漂', 'primary', () => { TUNE.baited = true; Save.d.tune = { marks: +tuneMarks().toFixed(1), t: Date.now() }; Save.commit(); UI.pushToast('已定漂 · 钓 ' + tuneMarks().toFixed(1) + ' 目'); close(); }, { size: 24, ls: 8 });
    }
  };
  // ---------- fishing location picker ----------
  const scenes = {
    draw() {
      const { x, y } = frame('选择钓场', () => Game.close()), g = UI.ctx, cw = 244, gap = 20, ch = 484, sx = x + (P.w - (4 * cw + 3 * gap)) / 2, cy = y + 30;
      Data.SCENES.forEach((s, i) => { const cx = sx + i * (cw + gap); card(cx, cy, cw, ch, false);
        g.save(); UI.rr(cx + 10, cy + 10, cw - 20, 300, 16); g.clip(); UI.image(Game.scenePoster(s.id), cx + 10, cy + 10, cw - 20, 300); g.fillStyle = UI.vgrad(cy + 210, 100, 'rgba(4,10,16,0)', 'rgba(4,10,16,.86)'); g.fillRect(cx + 10, cy + 210, cw - 20, 100); g.restore();
        UI.wrap(s.desc, cx + 20, cy + 262, cw - 40, 17, 12, 'rgba(255,255,255,.82)');
        UI.text(s.name, cx + 16, cy + 332, { size: 24, weight: '700' }); UI.text(s.en, cx + 16, cy + 354, { size: 11, color: C.dim, weight: '600', ls: 2 });
        for (let k = 0; k < 4; k++) UI.text('★', cx + cw - 20 - (3 - k) * 17, cy + 334, { size: 15, align: 'center', color: k < s.stars ? '#e8cf8e' : '#44525e' });
        UI.text(`${s.lv}  ×${s.val}`, cx + cw - 16, cy + 356, { size: 13, align: 'right', color: '#e8cf8e', weight: '700' });
        UI.text('鱼王', cx + 16, cy + 382, { size: 13, color: C.dim, weight: '600', ls: 2 }); UI.text(s.king.name + ' · ' + Data.byId[s.king.id].name, cx + 58, cy + 382, { size: 14, color: '#e8cf8e', weight: '600' });
        const ids = Object.keys(s.fish).filter(k => k !== s.king.id).sort((a, b) => Data.byId[b].rarity - Data.byId[a].rarity || s.fish[b] - s.fish[a]).slice(0, 5); ids.forEach((id, k) => UI.image(img(id), cx + 14 + k * 44, cy + 396, 42, 22));
        UI.button(cx + 14, cy + ch - 52, cw - 28, 42, '开始垂钓', 'primary', () => { Game.close(); Game.start('B', s.id); }, { size: 18, ls: 4 }); });
    }
  };
  // ---------- fishing diary ----------
  const diary = {
    draw() {
      const W = 760, H = 520, x = (UI.W - W) / 2, y = 120, g = UI.ctx; g.fillStyle = 'rgba(2,8,14,.45)'; g.fillRect(0, 0, UI.W, UI.H); UI.block(); UI.panel(x, y, W, H, { r: 30 }); UI.ribbon(UI.W / 2, y - 76, '钓鱼日记'); UI.button(x + W - 30, y - 48, 52, 52, null, 'danger', () => Game.close(), { icon: 'close', iconSize: 22, r: 26 });
      const d = Save.d.diary || []; if (!d.length) { UI.text('还没有出钓记录', x + W / 2, y + H / 2, { size: 24, align: 'center', color: C.dim, weight: '600' }); return; }
      d.slice(0, 6).forEach((e, i) => { const cy = y + 28 + i * 80, dt = new Date(e.t); card(x + 24, cy, W - 48, 70, false); UI.text(e.title, x + 48, cy + 26, { size: 24, color: '#e8cf8e', weight: '700', ls: 3 }); UI.text(`${dt.getMonth() + 1}/${dt.getDate()} ${('0' + dt.getHours()).slice(-2)}:${('0' + dt.getMinutes()).slice(-2)}  ·  ${e.diff || '—'}  ·  ${e.n} 条`, x + 48, cy + 52, { size: 15, color: C.dim, weight: '500' });
        const kg = e.log.reduce((a, l) => a + l.kg, 0), big = e.log.reduce((a, l) => l.kg > a.kg ? l : a, { kg: 0 }); UI.text(`总重 ${kg.toFixed(1)} kg`, x + 330, cy + 26, { size: 18, weight: '600' }); if (big.id) UI.text(`最大 ${Data.byId[big.id].name} ${big.kg} kg${big.king ? ' · 鱼王' : ''}`, x + 330, cy + 52, { size: 15, color: C.dim, weight: '500' }); });
    }
  };
  // ---------- result ----------
  const result = {
    draw() {
      const r = Game.run, W = 840, H = 540, x = (UI.W - W) / 2, y = 100, g = UI.ctx; g.fillStyle = 'rgba(2,8,14,.5)'; g.fillRect(0, 0, UI.W, UI.H); UI.block(); UI.panel(x, y, W, H, { r: 30 }); UI.ribbon(UI.W / 2, y - 76, r.mode === 'A' ? '摸鱼结算' : '垂钓结算');
      const list = Data.FISH.filter(f => r.caught[f.id]), total = list.reduce((a, f) => a + r.caught[f.id], 0), value = list.reduce((a, f) => a + r.caught[f.id] * f.price, 0) + (r.bonus || 0);
      if (r.diff) UI.text(r.diff, x + 330, y + 118, { size: 15, color: C.dim, weight: '600' }); if (r.title) UI.text(r.title, x + 330, y + 86, { size: 30, color: '#e8cf8e', weight: '700', ls: 6 });
      UI.text(String(total), x + 44, y + 80, { size: 60, weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 8 }); UI.text('条渔获', x + 44 + UI.measure(String(total), 60, '800') + 12, y + 92, { size: 20, color: C.dim, weight: '800' }); const xp = list.reduce((a, f) => a + r.caught[f.id] * Save.expFor(f.id), 0); UI.text(`经验 +${xp}`, x + 44 + UI.measure(String(total), 60, '800') + 100, y + 92, { size: 18, color: '#9cf0ff', weight: '800' });
      UI.art('coin', x + W - 220, y + 78, 44); UI.text(fmt(value), x + W - 190, y + 80, { size: 34, color: '#e8cf8e', weight: '800', stroke: 'rgba(120,60,0,.55)', sw: 6 });
      if (r.mice) UI.text(`误钩老鼠 ${r.mice} 只，扣时 ${r.mice * Data.CFG.penaltyMouse} 秒`, x + 44, y + 128, { size: 16, color: '#ffb0a8', weight: '700' }); if (r.newBest) tag(x + W - 120, y + 114, 80, '新纪录', '#ff9a1e'); if (r.rodBroken) tag(x + W - 306, y + 114, 170, '鱼竿断裂', '#d9534f');
      g.save(); UI.rr(x + 30, y + 150, W - 60, 288, 20); g.clip(); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 30, y + 150, W - 60, 288);
      if (!list.length) UI.text('这一次没有收获', x + W / 2, y + 290, { size: 26, align: 'center', color: C.dim, weight: '800' });
      list.forEach((f, i) => { const cx = x + 40 + (i % 3) * 262, cy = y + 160 + Math.floor(i / 3) * 90; card(cx, cy, 250, 82, false); UI.image(img(f.id), cx + 4, cy + 10, 120, 60); UI.text(f.name, cx + 130, cy + 28, { size: 19, weight: '800' }); UI.text('×' + r.caught[f.id], cx + 130, cy + 58, { size: 24, color: '#e8cf8e', weight: '800' }); }); g.restore();
      UI.button(x + 40, y + H - 82, 310, 58, '存入仓库 · 返回', 'blue', () => Game.finishRun(false), { size: 22 }); UI.button(x + W - 350, y + H - 82, 310, 58, r.rodBroken ? '去商城修复' : '再来一局', 'primary', () => { if (r.rodBroken) { Game.finishRun(false); Game.open('shop', 0); } else Game.finishRun(true); }, { size: 24, ls: 4 });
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
    '图鉴里能看到每种鱼的习性与出没水域',
    '完成任务可以领取金币、鱼饵和稀有鱼钩',
    '仓库里的鱼可以随时卖成金币，红色品质最值钱'
  ];
  const loading = {
    draw(pct, elapsed) {
      const W = UI.W, H = UI.H, g = UI.ctx;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#061521'); bg.addColorStop(.5, '#0a2b3d'); bg.addColorStop(1, '#05131f');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      const glow = g.createRadialGradient(W * .5, H * .24, 0, W * .5, H * .24, H * .55);
      glow.addColorStop(0, 'rgba(240,181,82,.14)'); glow.addColorStop(.5, 'rgba(91,184,232,.12)'); glow.addColorStop(1, 'rgba(91,184,232,0)');
      g.fillStyle = glow; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 3; i++) { const wy = H * (.72 + i * .09), a = .10 - i * .025; g.beginPath(); g.moveTo(-40, wy); for (let x = -40; x <= W + 40; x += 40) g.lineTo(x, wy + Math.sin(x * .006 + elapsed * .0012 + i) * (10 + i * 6)); g.lineTo(W + 40, H + 40); g.lineTo(-40, H + 40); g.closePath(); g.fillStyle = `rgba(120,220,240,${a})`; g.fill(); }
      const lx = W / 2, ly = H * .23, lr = 46;
      g.save(); g.shadowColor = 'rgba(240,181,82,.35)'; g.shadowBlur = 22; g.beginPath(); g.arc(lx, ly, lr, 0, 6.3); g.fillStyle = 'rgba(8,32,48,.86)'; g.fill(); g.restore();
      g.beginPath(); g.arc(lx, ly, lr, 0, 6.3); g.lineWidth = 2.5; g.strokeStyle = 'rgba(240,181,82,.85)'; g.stroke();
      UI.icon('fish', lx, ly, 46, '#f0b552');
      UI.text('准 备 摸 鱼 中', W / 2, H * .375, { size: 30, color: '#f4fbfe', align: 'center', weight: '800', ls: 8, stroke: 'rgba(0,30,70,.6)', sw: 6 });
      const bw = Math.min(680, W * .56), bx = (W - bw) / 2, by = H * .525;
      UI.text(Math.round(Math.min(1, pct) * 100) + '%', W / 2, by - 24, { size: 24, color: '#f0b552', align: 'center', weight: '800', ls: 2, shadow: false });
      UI.fillRR(bx, by, bw, 12, 6, 'rgba(255,255,255,.14)', 'rgba(146,204,220,.3)', 1.2);
      const fw = Math.max(16, bw * Math.max(.02, Math.min(1, pct))), bar = g.createLinearGradient(bx, 0, bx + bw, 0);
      bar.addColorStop(0, '#5bb8e8'); bar.addColorStop(1, '#f0b552');
      UI.fillRR(bx, by, fw, 12, 6, bar);
      const tip = TIPS[Math.floor(elapsed / 3200) % TIPS.length], cyc = (elapsed % 3200) / 3200;
      const tw = Math.min(900, W * .72), tx = (W - tw) / 2, ty = by + 30;
      g.globalAlpha = .82 + .18 * Math.min(1, cyc * 8, (1 - cyc) * 8);
      UI.fillRR(tx, ty, tw, 96, 18, 'rgba(6,22,34,.88)', 'rgba(146,204,220,.32)', 1.4);
      UI.fillRR(tx, ty + 14, 3, 68, 2, '#f0b552');
      UI.icon('fish', tx + 52, ty + 48, 38, '#5bb8e8');
      UI.text('小贴士', tx + 88, ty + 28, { size: 17, color: '#f0b552', weight: '800', ls: 3, shadow: false });
      UI.text(tip, tx + 88, ty + 62, { size: 22, color: '#f4fbfe', weight: '600', shadow: false });
      g.globalAlpha = 1;
      UI.text('正在加载游戏资源…', W / 2, H - 92, { size: 16, color: 'rgba(226,238,246,.5)', align: 'center', weight: '500', ls: 4, shadow: false });
      UI.text('健康游戏忠告：适度游戏益脑，沉迷游戏伤身　|　适龄提示 12+', W / 2, H - 34, { size: 14, color: 'rgba(226,238,246,.5)', align: 'center', weight: '500', shadow: false });
    }
  };
  return { menu, warehouse, shop, codex, diary, scenes, tune, tasks, result, loading, login, bind, account, profile, logout, info, privacy, M, SH, WH, money };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Screens = Screens;
