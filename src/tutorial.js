'use strict';
// tutorial.js — 新手教程：首次启动 4 页图文、玩法 A/B 首次实操引导、系统首次提示与重看入口。
// 存档标记统一放在 Save.d.tut（随云存档同步）；引导层直接叠加在现有 HUD 上，不阻塞被教学的操作。
const Tutorial = (() => {
  const S = { intro: null, guide: null, tip: null };

  const INTRO = [
    {
      tag: '欢迎来到钓场', kicker: 'START HERE', hero: 'hero_menu', icon: 'fish',
      title: '欢迎来到摸鱼钓场',
      lines: [
        '这里有摸鱼限时闯关、垂钓守候大鱼玩法。',
        '钓到的鱼可以卖金币、放进水族箱养殖，首次钓到还会点亮图鉴。',
        '每日任务与签到记得领取奖励，积少成多越玩越顺。'
      ]
    },
    {
      tag: '玩法 A · 摸鱼', kicker: '玩法 A', hero: 'hero_night', icon: 'hook',
      title: '摸鱼 · 限时闯关',
      lines: [
        '点按屏幕任意位置放下鱼钩，鱼钩会自动探出再收回。',
        '带回鱼就得分；碰到老鼠会扣 5 秒，可提前收钩避开。',
        '钩到发光道具可触发加速、双钩或幸运，帮你冲更高关卡。'
      ]
    },
    {
      tag: '玩法 B · 垂钓', kicker: '玩法 B', hero: 'hero_menu', icon: 'rod',
      title: '垂钓 · 第一人称守候',
      lines: [
        '右侧滑块调水深，先「探底」再「调漂」，新手推荐标准档。',
        '点「甩杆」等待浮漂信号：轻点别急，顿口或黑漂再提竿。',
        '中鱼后按住摇轮，摇杆顺着鱼拉的方向，别让张力进红区。'
      ]
    },
    {
      tag: '成长与奖励', kicker: '成长与奖励', hero: 'hero_result', icon: 'tank',
      title: '养成与每日奖励',
      lines: [
        '渔获可在仓库卖金币，也能放进水族箱喂养成长、持续产出。',
        '首次钓到鱼种会点亮图鉴，集齐越多奖励越丰厚。',
        '每日任务与签到每天 0 点刷新；准备好就点「开始摸鱼」出发吧！'
      ]
    }
  ];

  const STEPS = {
    A: [
      { wait: 'cast', title: '点按放钩', text: '点击屏幕任意位置（卡片以外）放下鱼钩，鱼钩会自动探出再收回。' },
      { wait: 'cycle', title: '等钩子回来', text: '自动探鱼：带回鱼就入篓，碰到老鼠会 -5 秒；发光道具可触发加速 / 双钩 / 幸运。' },
      { wait: 'cast', title: '继续放钩闯关', text: '再点按一次放下鱼钩；限时内钓到足够多的鱼即可进入下一关。' }
    ],
    B: [
      { wait: 'depth', title: '调整水深', text: '拖动右侧滑块调整钩子深度，水深会显示在滑块旁边。' },
      { wait: 'tune', title: '调漂', text: '点击左侧「调漂」，新手推荐选择「标准」，然后点确定。' },
      { wait: 'cast', title: '甩杆', text: '点击右下角「甩杆」把钩饵抛到水里，等待浮漂给出信号。' },
      { wait: 'probe', title: '探底', text: '抛竿后点击「探底」，系统会标出河底深度，帮你把钩饵放到鱼层。' },
      { wait: 'hookset', title: '看漂提竿', text: '浮漂轻点先别急，出现顿口或黑漂再点「提竿」；中鱼后按住摇轮，摇杆顺着鱼拉的方向，别让张力进红区。' }
    ]
  };

  const TARGETS = {
    A: [
      W => ({ cx: W / 2, cy: UI.H * .44, r: 58 }),
      null,
      W => ({ cx: W / 2, cy: UI.H * .44, r: 58 })
    ],
    B: [
      (W, H) => ({ x: W - 112, y: H - 384, w: 84, h: 326, r: 28 }),
      () => ({ x: 14, y: 194, w: 132, h: 56, r: 26 }),
      (W, H) => ({ x: W - 310, y: H - 158, w: 154, h: 154, r: 77 }),
      (W, H) => ({ x: W - 454, y: H - 154, w: 146, h: 66, r: 31 }),
      (W, H) => ({ x: W - 310, y: H - 158, w: 154, h: 154, r: 77 })
    ]
  };

  const SYS = {
    warehouse: { icon: 'basket', title: '仓库', text: '可出售渔获、更换装备，也能把鱼放进水族箱。' },
    shop: { icon: 'shop', title: '商城', text: '补充鱼饵、道具和鱼竿；钻石可快速补满体力。' },
    tank: { icon: 'tank', title: '水族箱', text: '把鱼放进水箱后记得投喂鱼粮；鱼会长大并产出金币。' },
    codex: { icon: 'book', title: '图鉴', text: '首次钓到的鱼会点亮图鉴，收集可领取奖励。' },
    tasks: { icon: 'task', title: '任务', text: '每日任务每天 0 点刷新，完成后记得领取奖励。' },
    sign: { icon: 'coin', title: '签到', text: '每日签到与七日签到每天 0 点刷新，连续更丰厚。' },
    tune: { icon: 'rod', title: '调漂', text: '新手推荐选「标准」，鱼讯与信号最均衡；熟练后再试轻灵或重钝。' }
  };

  const tut = () => {
    const d = Save.d;
    if (!d.tut || typeof d.tut !== 'object') d.tut = {};
    return d.tut;
  };
  function mark(key) {
    const t = tut();
    if (t[key]) return false;
    t[key] = true;
    Save.commit(); if (Save.flushNow) Save.flushNow();
    if (typeof Cloud !== 'undefined' && Cloud.flushNow) Cloud.flushNow();
    return true;
  }

  function needIntro() { return !Save.d.tut || !Save.d.tut.intro; }

  function openIntro(rewatch) {
    S.intro = { page: 0, rewatch: !!rewatch };
    if (Game.modal !== 'tutorial') Game.open('tutorial');
    UI.dirty();
  }

  function finishIntro(goFish) {
    if (!S.intro) return;
    S.intro = null;
    mark('intro');
    if (Game.modal === 'tutorial') Game.close(); else UI.dirty();
    if (goFish && Game.mode === 'menu' && Game.modes && Game.modes.A) Game.start('A');
    // 首次启动时云档拉取被教程挡在后面：等回到大厅（可能已完成一局摸鱼）再拉，避免局中弹确认框
    if (Game._tutBoot) {
      if (Game.mode === 'menu' && !Game.modal && Game.bootCloud) { Game._tutBoot = false; Game.bootCloud(); }
    }
    UI.dirty();
  }

  function drawIntro() {
    const it = S.intro; if (!it) return;
    const g = UI.ctx, W = UI.W, H = UI.H, C = UI.C, SZ = UI.SIZE;
    const p = INTRO[it.page], last = it.page >= INTRO.length - 1;
    UI.modalBegin();
    g.fillStyle = 'rgba(6,30,48,.55)'; g.fillRect(0, 0, W, H);
    UI.block();
    const sl = UI.safeL || 0, sr = UI.safeR || 0, st = UI.safeT || 0, sb = UI.safeB || 0;
    const pw = Math.min(1040, W - sl - sr - 48);
    const ph = Math.min(570, H - st - sb - 44);
    const x = sl + (W - sl - sr - pw) / 2;
    const y = st + (H - st - sb - ph) / 2;
    UI.panel(x, y, pw, ph, { r: 28 });

    // 顶部：页码标签 + 跳过 / 关闭
    UI.fillRR(x + 34, y + 30, 104, 30, 15, 'rgba(11,107,144,.14)', 'rgba(11,107,144,.65)', 1.2);
    UI.text('新手教程', x + 86, y + 46, { size: SZ.cap, weight: '800', color: C.fire, align: 'center' });
    UI.text(`${it.page + 1} / ${INTRO.length}`, x + 154, y + 46, { size: SZ.label, weight: '700', color: C.dim });
    UI.button(x + pw - 134, y + 24, 100, 42, it.rewatch ? '关闭' : (last ? '关闭' : '跳过'), 'ghost', () => finishIntro(false), { size: SZ.label, r: 14 });

    const ybtn = y + ph - 78;
    const ix = x + 34, iy = y + 86, cw = Math.min(410, Math.round(pw * .41)), ch = ybtn - 22 - iy;

    // 左侧场景卡：3D 插图兜底渐变，再叠一个主题图标
    UI.rr(ix, iy + 6, cw, ch, 22); g.fillStyle = 'rgba(6,30,48,.25)'; g.fill();
    g.save(); UI.rr(ix, iy, cw, ch, 22); g.clip();
    g.fillStyle = UI.vgrad(iy, ch, '#0e3a55', '#082536'); g.fillRect(ix, iy, cw, ch);
    UI.illWide(p.hero, ix, iy, cw, ch);
    g.fillStyle = UI.vgrad(iy + ch - 120, 120, 'rgba(6,30,48,0)', 'rgba(6,30,48,.78)'); g.fillRect(ix, iy + ch - 120, cw, 120);
    g.restore();
    UI.rr(ix, iy, cw, ch, 22); g.strokeStyle = 'rgba(255,255,255,.36)'; g.lineWidth = 1.6; g.stroke();
    UI.fillRR(ix + cw - 74, iy + 18, 56, 56, 28, 'rgba(255,255,255,.94)', C.fire, 1.6);
    UI.icon(p.icon, ix + cw - 46, iy + 46, 30, C.fire);
    UI.text(p.tag, ix + 22, iy + ch - 34, { size: SZ.label, weight: '800', color: '#ffffff', ls: 2, shadow: false });

    // 右侧文案
    const tx = ix + cw + 34, tw = x + pw - 34 - tx;
    UI.text(p.kicker, tx, y + 108, { size: SZ.label, color: C.fire, weight: '800', ls: 2 });
    UI.text(p.title, tx, y + 152, { size: SZ.title, weight: '800', color: C.text });
    g.fillStyle = C.fire; g.fillRect(tx, y + 180, 42, 3);
    let ty = y + 206;
    for (const line of p.lines) {
      g.beginPath(); g.arc(tx + 7, ty + 9, 5, 0, 6.3); g.fillStyle = C.fire; g.fill();
      ty = UI.wrap(line, tx + 26, ty, tw - 26, 30, SZ.body, C.dim) + 12;
    }

    // 底部：分页点 + 上一步 + 下一步 / 开始摸鱼
    const n = INTRO.length, cx = x + pw / 2, cy = ybtn + 27;
    for (let i = 0; i < n; i++) {
      const dx = cx + (i - (n - 1) / 2) * 24;
      if (i === it.page) UI.fillRR(dx - 11, cy - 6, 22, 12, 6, C.fire);
      else { g.beginPath(); g.arc(dx, cy, 5, 0, 6.3); g.fillStyle = 'rgba(11,107,144,.28)'; g.fill(); }
    }
    if (it.page > 0) UI.button(x + 34, ybtn, 148, 54, '上一步', 'ghost', () => { it.page--; UI.dirty(); }, { size: SZ.body });
    else if (it.rewatch) UI.button(x + 34, ybtn, 148, 54, '返回', 'ghost', () => finishIntro(false), { size: SZ.body });
    UI.button(x + pw - 34 - 190, ybtn, 190, 54, last ? '开始摸鱼' : '下一步', 'fire',
      () => { if (!last) { it.page++; UI.dirty(); } else finishIntro(true); },
      { size: SZ.body, ls: 3 });
    UI.modalEnd();
  }

  function startGuide(mode) {
    if (mode !== 'A' && mode !== 'B') return;
    if (tut()[mode]) { if (S.guide && S.guide.mode === mode) S.guide = null; return; }
    S.guide = { mode, step: 0 };
    UI.dirty();
  }
  function clearGuide() { if (S.guide) { S.guide = null; UI.dirty(); } }
  function guideActive() {
    if (!S.guide) return false;
    if (typeof Game === 'undefined' || Game.mode !== S.guide.mode) return false;
    if (Game.cur && Game.cur.S && Game.cur.S.paused) return false;
    return true;
  }
  function skipGuide() {
    if (!S.guide) return;
    const m = S.guide.mode; S.guide = null; mark(m);
    UI.pushToast('已跳过新手引导，可在账号页重看教程', UI.C.dim);
    UI.dirty();
  }
  function event(mode, ev) {
    if (!guideActive() || S.guide.mode !== mode) return;
    const steps = STEPS[mode], st = steps[S.guide.step];
    if (!st || st.wait !== ev) return;
    S.guide.step++;
    if (S.guide.step >= steps.length) {
      const m = S.guide.mode; S.guide = null; mark(m);
      UI.pushToast(m === 'A' ? '摸鱼引导完成，祝你爆护！' : '垂钓引导完成，祝你上大鱼！', UI.C.good);
    } else if (typeof Sfx !== 'undefined') Sfx.play('uiTap', { bus: 'ui', send: 0, gain: .45 });
    UI.dirty();
  }

  function drawGuide() {
    const gd = S.guide; if (!gd) return;
    const steps = STEPS[gd.mode], st = steps[gd.step]; if (!st) return;
    const g = UI.ctx, W = UI.W, H = UI.H, C = UI.C, SZ = UI.SIZE, total = steps.length;

    // 目标高亮：呼吸描边提示玩家该点/拖哪里
    const tf = TARGETS[gd.mode] && TARGETS[gd.mode][gd.step];
    if (tf) {
      const r = tf(W, H), pulse = .5 + .5 * Math.sin((Game.t || 0) * 5);
      g.save();
      if (r.cx !== undefined) {
        g.beginPath(); g.arc(r.cx, r.cy, r.r + 6 + pulse * 8, 0, 6.3);
        g.strokeStyle = `rgba(224,75,61,${.32 + .45 * (1 - pulse)})`; g.lineWidth = 4; g.stroke();
        g.beginPath(); g.arc(r.cx, r.cy, r.r, 0, 6.3);
        g.strokeStyle = `rgba(255,255,255,${.55 + .3 * pulse})`; g.lineWidth = 3; g.stroke();
      } else {
        UI.rr(r.x, r.y, r.w, r.h, r.r || 24);
        g.strokeStyle = `rgba(224,75,61,${.36 + .5 * (1 - pulse)})`; g.lineWidth = 4; g.stroke();
        UI.rr(r.x + 3, r.y + 3, r.w - 6, r.h - 6, Math.max(4, (r.r || 24) - 3));
        g.strokeStyle = `rgba(255,255,255,${.45 + .35 * pulse})`; g.lineWidth = 2; g.stroke();
      }
      g.restore();
    }

    const w = Math.min(660, W - 340), h = 140, x = (W - w) / 2;
    const y = gd.mode === 'A' ? H - h - 20 - (UI.safeB || 0) : Math.round(H * .42);
    UI.rr(x, y + 8, w, h, 22); g.fillStyle = 'rgba(6,30,48,.28)'; g.fill();
    UI.rr(x, y, w, h, 22); g.fillStyle = UI.vgrad(y, h, 'rgba(255,255,255,.98)', 'rgba(229,246,253,.97)'); g.fill();
    UI.rr(x, y, w, h, 22); g.strokeStyle = C.fire; g.lineWidth = 2; g.stroke();
    UI.fillRR(x + 14, y + 22, 4, h - 44, 2, C.fire);

    const btxt = `新手引导 ${gd.step + 1}/${total}`;
    const bw = UI.measure(btxt, SZ.cap, '800') + 26;
    UI.fillRR(x + 30, y + 16, bw, 30, 15, 'rgba(11,107,144,.14)', 'rgba(11,107,144,.65)', 1.2);
    UI.text(btxt, x + 30 + bw / 2, y + 31, { size: SZ.cap, weight: '800', color: C.fire, align: 'center' });
    for (let i = 0; i < total; i++) {
      g.beginPath(); g.arc(x + 30 + bw + 16 + i * 14, y + 31, i === gd.step ? 5 : 4, 0, 6.3);
      g.fillStyle = i < gd.step ? C.jade : i === gd.step ? C.fire : 'rgba(11,107,144,.22)'; g.fill();
    }
    UI.text(st.title, x + 32, y + 66, { size: SZ.head, weight: '800', color: C.text });
    UI.wrap(st.text, x + 32, y + 92, w - 64, 24, SZ.label, C.dim);

    // 卡片区域拦截点击，避免点说明时穿透到底层放钩/操作；先登记卡片再登记跳过按钮
    UI.region(x, y, w, h, {});
    UI.button(x + w - 88, y + 14, 70, 36, '跳过', 'ghost', skipGuide, { size: SZ.label, r: 12 });
  }

  function sys(key) {
    const info = SYS[key]; if (!info || S.tip) return;
    if (tut()[key]) return;
    mark(key);
    S.tip = { key };
    UI.dirty();
  }
  function tipActive() { return !!(S.tip && SYS[S.tip.key]); }
  function dismissTip() { if (!S.tip) return; S.tip = null; UI.dirty(); }
  function drawTip() {
    const tp = S.tip; if (!tp) return;
    const info = SYS[tp.key]; if (!info) { S.tip = null; return; }
    const g = UI.ctx, W = UI.W, H = UI.H, C = UI.C, SZ = UI.SIZE;
    g.fillStyle = 'rgba(6,30,48,.42)'; g.fillRect(0, 0, W, H);
    UI.region(0, 0, W, H, { tap: dismissTip });
    const w = Math.min(600, W - 120), h = 290, x = (W - w) / 2, y = (H - h) / 2;
    UI.panel(x, y, w, h, { r: 24 });
    UI.fillRR(x + 34, y + 34, 76, 76, 24, 'rgba(255,255,255,.92)', C.lineHi, 1.6);
    UI.icon(info.icon, x + 72, y + 72, 40, C.fire);
    UI.text(info.title, x + 128, y + 58, { size: SZ.head, weight: '800' });
    UI.text('新手提示', x + 128, y + 88, { size: SZ.cap, color: C.fire, weight: '700', ls: 2 });
    UI.wrap(info.text, x + 34, y + 146, w - 68, 28, SZ.label, C.text);
    UI.button(x + w / 2 - 100, y + h - 76, 200, 50, '知道了', 'fire', dismissTip, { size: SZ.body, ls: 4 });
  }

  return { needIntro, openIntro, drawIntro, startGuide, clearGuide, guideActive, event, drawGuide, sys, tipActive, drawTip };
})();
GameGlobal.Tutorial = Tutorial;
