'use strict';
// tank.js — 水族箱：一间灯光下的玻璃缸，玩家钓到/摸到的鱼按个体养在这里。
// 鱼会游动、抢食；喂食维持饱食度并让鱼增肥，饱食归零 24 小时后死亡（只能捞出当臭鱼）。
const Tank = (() => {
  const clamp = PG.clamp, lerp = PG.lerp;
  const TW = 6.2, TH = 2.8, TD = 2.4;   // 缸体尺寸（米）
  const BX = TW / 2 - .45, BY0 = .45, BY1 = 2.35, BZ = TD / 2 - .45;

  function create(renderer) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 16 / 9, .05, 40);
    const img = id => Fish3D.thumb(renderer, id, 128);
    scene.background = new THREE.Color(0x0a1c26);
    scene.fog = new THREE.Fog(0x0a1c26, 9, 20);
    camera.position.set(0, 1.55, 6.7); camera.lookAt(0, 1.35, 0);

    const S = { views: [], flakes: [], t: 0, sel: 0, panY: 0, dragY: 0, dragPan: 0, sig: '' };
    const R = PG.rng(77), ray = new THREE.Raycaster();

    // ---------- 缸体：底座、玻璃、水、水面、边框 ----------
    const mat = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c }, o));
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(TW + .5, .62, TD + .5), mat(0x2c2118, { roughness: .75 }));
    cabinet.position.set(0, -.31, 0); cabinet.castShadow = cabinet.receiveShadow = true; scene.add(cabinet);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(TW + .56, .06, TD + .56), mat(0x171310, { roughness: .5, metalness: .3 }));
    plinth.position.set(0, -.62, 0); scene.add(plinth);

    const sand = new THREE.Mesh(new THREE.BoxGeometry(TW - .06, .36, TD - .06), mat(0xd9c191, { roughness: 1 }));
    sand.position.set(0, .18, 0); sand.receiveShadow = true; scene.add(sand);
    const sandTop = new THREE.Mesh(new THREE.PlaneGeometry(TW - .08, TD - .08, 40, 24), mat(0xe4cf9e, { roughness: 1 }));
    sandTop.rotation.x = -Math.PI / 2; sandTop.position.y = .36;
    { const p = sandTop.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.3) * .025 + Math.cos(p.getY(i) * 3.1) * .02); p.needsUpdate = true; sandTop.geometry.computeVertexNormals(); }
    scene.add(sandTop);

    // 水：微透的蓝色体积 + 水面高光
    const water = new THREE.Mesh(new THREE.BoxGeometry(TW - .1, TH - .42, TD - .1), new THREE.MeshPhysicalMaterial({ color: 0x3a9dc4, transparent: true, opacity: .16, roughness: .06, metalness: 0, depthWrite: false }));
    water.position.set(0, .36 + (TH - .42) / 2, 0); scene.add(water);
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(TW - .1, TD - .1, 40, 20), new THREE.MeshPhysicalMaterial({ color: 0xbfeaff, transparent: true, opacity: .28, roughness: .05, metalness: .1, side: THREE.DoubleSide, depthWrite: false }));
    surf.rotation.x = -Math.PI / 2; surf.position.y = TH - .06; scene.add(surf);
    const surfP = surf.geometry.attributes.position;

    // 玻璃：只画前/后/左/右四面 + 金属边框
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xcfefff, transparent: true, opacity: .1, roughness: .02, metalness: .15, side: THREE.DoubleSide, depthWrite: false });
    const panes = [[0, TH / 2, TD / 2, TW, TH, 0], [0, TH / 2, -TD / 2, TW, TH, 0], [TW / 2, TH / 2, 0, TD, TH, Math.PI / 2], [-TW / 2, TH / 2, 0, TD, TH, Math.PI / 2]];
    for (const [x, y, z, w, h, ry] of panes) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat); p.position.set(x, y, z); p.rotation.y = ry; scene.add(p); }
    const frameMat = mat(0x1c2328, { roughness: .35, metalness: .7 });
    const bar = (x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), frameMat); m.position.set(x, y, z); scene.add(m); };
    for (const y of [TH, .03]) { bar(0, y, TD / 2, TW + .08, .06, .06); bar(0, y, -TD / 2, TW + .08, .06, .06); bar(TW / 2, y, 0, .06, .06, TD + .08); bar(-TW / 2, y, 0, .06, .06, TD + .08); }
    for (const x of [TW / 2, -TW / 2]) for (const z of [TD / 2, -TD / 2]) bar(x, TH / 2, z, .07, TH, .07);

    // 缸内造景：石块 + 水草
    const plants = [];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group(), px = (i < 3 ? -1 : 1) * (1.4 + R() * 1.3), pz = -1 + R() * 1.6;
      g.position.set(px, .36, pz);
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(.22 + R() * .16, 0), mat(0x6f6a5e, { roughness: 1 }));
      rock.scale.set(1.3, .8, 1.1); rock.position.y = .12; rock.castShadow = true; g.add(rock);
      for (let k = 0; k < 7; k++) {
        const h = .5 + R() * .85, bl = new THREE.Mesh(new THREE.PlaneGeometry(.1, h), mat(k % 2 ? 0x2f7a3a : 0x3f9448, { roughness: .9, side: THREE.DoubleSide }));
        bl.position.set((R() - .5) * .4, .18 + h / 2, (R() - .5) * .35); bl.rotation.y = R() * 6.28; plants.push({ o: bl, base: (R() - .5) * .25, ph: R() * 6.28 });
        g.add(bl);
      }
      scene.add(g);
    }
    // 缸底鹅卵石
    const pebbleGeo = new THREE.IcosahedronGeometry(.05, 0), pebbleMat = mat(0x8b826f, { roughness: 1 });
    for (let i = 0; i < 26; i++) { const p = new THREE.Mesh(pebbleGeo, pebbleMat); p.position.set((R() - .5) * (TW - .7), .38, (R() - .5) * (TD - .7)); p.scale.set(1, .55, 1); p.rotation.y = R() * 6.28; scene.add(p); }

    // ---------- 灯光 ----------
    scene.add(new THREE.HemisphereLight(0xdff3ff, 0x2b3a2c, 1.15));
    const key = new THREE.DirectionalLight(0xfff3de, 1.7); key.position.set(1.6, 6.4, 4.2); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 4; key.shadow.camera.bottom = -2; scene.add(key);
    const warm = new THREE.PointLight(0xffd8a0, .7, 11, 1.4); warm.position.set(0, 4.2, 2.6); scene.add(warm);
    const back = new THREE.DirectionalLight(0x9fd6ff, .6); back.position.set(-2, 2.4, -4); scene.add(back);

    // ---------- 气泡 ----------
    const NB = 70, bpos = new Float32Array(NB * 3), bspd = new Float32Array(NB);
    for (let i = 0; i < NB; i++) { bpos[i * 3] = (R() - .5) * (TW - .6); bpos[i * 3 + 1] = .4 + R() * 2.2; bpos[i * 3 + 2] = (R() - .5) * (TD - .5); bspd[i] = .18 + R() * .3; }
    const bgeo = new THREE.BufferGeometry(); bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
    const bubbles = new THREE.Points(bgeo, new THREE.PointsMaterial({ color: 0xcdeeff, size: .05, transparent: true, opacity: .5, depthWrite: false, sizeAttenuation: true }));
    bubbles.frustumCulled = false; scene.add(bubbles);

    // ---------- 鱼 ----------
    const foodGeo = new THREE.SphereGeometry(.028, 6, 5), foodMat = mat(0x8a5a24, { roughness: 1 });
    function refresh() {
      const list = Save.d.tank.fish;
      for (const v of S.views) scene.remove(v.inst.group);
      S.views = list.map((f, i) => {
        const inst = Fish3D.create(f.id);
        inst.group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
        const sc = .4 + Math.min(.95, f.kg * .075);
        inst.group.scale.setScalar(sc);
        const v = { f, inst, sc, x: (R() - .5) * 2 * (BX - sc), y: BY0 + R() * (BY1 - BY0), z: (R() - .5) * 2 * (BZ - sc), h: R() * 6.28, spd: .22 + R() * .3, ph: R() * 6.28, deadY: 0 };
        inst.group.position.set(v.x, v.y, v.z); scene.add(inst.group); return v;
      });
      S.sel = list.length ? (list.some(f => f.u === S.sel) ? S.sel : list[0].u) : 0;
      S.sig = list.map(f => f.u).join(',');
    }
    function dropFood() {
      for (let i = 0; i < 12 && S.flakes.length < 36; i++) {
        const m = new THREE.Mesh(foodGeo, foodMat);
        m.position.set((Math.random() - .5) * (TW - 1.2), TH - .18, (Math.random() - .5) * (TD - 1));
        scene.add(m); S.flakes.push({ m, vy: .28 + Math.random() * .12, life: 26, ph: Math.random() * 6.28 });
      }
    }

    // ---------- 主循环 ----------
    function update(dt, t) {
      S.t = t;
      // 缸里鱼的数量变化（结算入箱/出售）时重建
      const sig = Save.d.tank.fish.map(f => f.u).join(',');
      if (sig !== S.sig) refresh();
      for (const f of Save.d.tank.fish) if (!S.views.some(v => v.f === f)) refresh();
      // 水面微澜
      for (let i = 0; i < surfP.count; i++) {
        const x = surfP.getX(i), y = surfP.getY(i);
        surfP.setZ(i, Math.sin(x * 1.7 + t * 1.1) * .018 + Math.cos(y * 2.2 + t * .8) * .014);
      }
      surfP.needsUpdate = true;
      // 水草摆动
      for (const p of plants) p.o.rotation.z = p.base + Math.sin(t * 1.2 + p.ph) * .06;
      // 气泡
      for (let i = 0; i < NB; i++) {
        bpos[i * 3 + 1] += bspd[i] * dt;
        if (bpos[i * 3 + 1] > TH - .1) { bpos[i * 3 + 1] = .4; bpos[i * 3] = (Math.random() - .5) * (TW - .6); bpos[i * 3 + 2] = (Math.random() - .5) * (TD - .5); }
      }
      bgeo.attributes.position.needsUpdate = true;
      // 鱼粮下沉
      for (let i = S.flakes.length - 1; i >= 0; i--) {
        const fl = S.flakes[i]; fl.m.position.y -= fl.vy * dt; fl.m.position.x += Math.sin(t * 1.6 + fl.ph) * .02 * dt; fl.life -= dt;
        if (fl.m.position.y < .4 || fl.life <= 0) { scene.remove(fl.m); S.flakes.splice(i, 1); }
      }
      // 鱼：活鱼巡游、躲墙、追食；死鱼翻肚浮到水面
      for (const v of S.views) {
        const f = v.f, isDead = Save.tankDead(f);
        if (isDead) {
          v.y = lerp(v.y, TH - .16, Math.min(1, dt * 1.6)); v.x += Math.sin(t * .5 + v.ph) * .06 * dt; v.z += Math.cos(t * .4 + v.ph) * .05 * dt;
          v.inst.group.position.set(v.x, v.y, v.z);
          v.inst.group.rotation.set(.18, v.h, Math.PI + Math.sin(t * .8 + v.ph) * .12);
          Fish3D.update(v.inst, t * .6 + v.ph, .08); continue;
        }
        // 找最近的鱼粮
        let tx = 0, tz = 0, chasing = false;
        for (const fl of S.flakes) {
          const dx = fl.m.position.x - v.x, dz = fl.m.position.z - v.z;
          if (dx * dx + dz * dz < 2.2) { tx = dx; tz = dz; chasing = true; break; }
        }
        v.h += (chasing ? clamp(Math.atan2(-tz, tx) - v.h, -2.4 * dt, 2.4 * dt) : (Math.sin(t * .55 + v.ph) - .5) * .8 * dt);
        const dx = Math.sin(v.h), dz = -Math.cos(v.h), spd = v.spd * (chasing ? 2.1 : 1);
        v.x += dx * spd * dt; v.z += dz * spd * dt;
        v.y += (BY0 + .5 + Math.sin(t * .7 + v.ph) * .3 - v.y) * Math.min(1, dt * .5);
        const mx = BX - v.sc * .5, mz = BZ - v.sc * .5;
        if (v.x > mx || v.x < -mx) { v.x = clamp(v.x, -mx, mx); v.h = Math.PI - v.h + (R() - .5) * .5; }
        if (v.z > mz || v.z < -mz) { v.z = clamp(v.z, -mz, mz); v.h = -v.h + (R() - .5) * .5; }
        v.inst.group.position.set(v.x, v.y, v.z);
        v.inst.group.rotation.set(Math.sin(t * 1.3 + v.ph) * .05, Math.atan2(-dz, dx), Math.sin(t * .9 + v.ph) * .08);
        Fish3D.update(v.inst, t * (1.6 + v.spd) + v.ph, .14);
      }
      // 镜头轻微呼吸，像有人在水箱前看
      camera.position.x = Math.sin(t * .13) * .18; camera.position.y = 1.55 + Math.sin(t * .17) * .04; camera.lookAt(0, 1.35, 0);
    }

    // ---------- HUD ----------
    const fmtT = s => { const h = Math.max(0, s) / 3600; return h >= 1 ? Math.floor(h) + ' 小时' : Math.max(1, Math.round(h * 60)) + ' 分'; };
    const fmtS = s => { const a = Math.abs(s), v = a >= 3600 ? Math.round(a / 3600) + 'h' : Math.max(1, Math.round(a / 60)) + 'm'; return (s > 0 ? '饱 ' : '饿 ') + v; };
    function dragReg(x, y, w, h, tap) {
      UI.region(x, y, w, h, {
        down(lx, ly) { S.dragY = ly; S.dragPan = S.panY; },
        move(lx, ly, dx, dy) { S.panY = S.dragPan - dy; },
        tap
      });
    }
    function actFeed() {
      const f = Save.d.tank.fish.find(x => x.u === S.sel); if (!f) return;
      if (Save.tankDead(f)) { UI.pushToast('这条鱼已经死了', UI.C.bad); return; }
      const need = Save.tankNeed(f);
      if ((Save.d.items.feed || 0) < need) { UI.pushToast('鱼粮不够，去商城补给', UI.C.bad); return; }
      Save.tankFeed(f.u); dropFood(); UI.pushToast('已投喂 · 鱼粮 -' + need, '#ffe39a');
    }
    function actSell() {
      const f = Save.d.tank.fish.find(x => x.u === S.sel); if (!f) return;
      const g = Save.tankSell(f.u);
      if (g) { UI.pushToast('出售 +' + g + ' 金币', '#ffe39a'); refresh(); }
    }
    function actRot() {
      const f = Save.d.tank.fish.find(x => x.u === S.sel); if (!f) return;
      Save.tankRot(f.u); UI.pushToast('已捞出 · 臭鱼进仓库', UI.C.dim); refresh();
    }
    function actFeedAll() {
      const n = Save.tankFeedAll();
      if (n) { dropFood(); UI.pushToast('已投喂 · 鱼粮 -' + n, '#ffe39a'); } else UI.pushToast('没有需要投喂的鱼', UI.C.dim);
    }
    function actClaimInc() {
      const g = Save.tankClaimInc();
      if (g) { UI.pushToast('水箱收益 +' + g + ' 金币', '#ffe39a'); refresh(); } else UI.pushToast('暂无可领取收益', UI.C.dim);
    }
    // ---- HUD 玻璃组件：白玻璃芯片 / 玻璃按钮 / 玻璃面板 / 状态标签 ----
    function glassChip(x, y, w, h, r) {
      const g = UI.ctx;
      UI.rr(x, y + 7, w, h, r); g.fillStyle = 'rgba(3,22,36,.32)'; g.fill();
      UI.rr(x, y, w, h, r); g.fillStyle = UI.vgrad(y, h, 'rgba(255,255,255,.96)', 'rgba(226,244,253,.92)'); g.fill();
      g.save(); UI.rr(x, y, w, h, r); g.clip();
      g.fillStyle = UI.vgrad(y, h * .6, 'rgba(255,255,255,.55)', 'rgba(255,255,255,0)'); g.fillRect(x, y, w, h * .6);
      g.restore();
      UI.rr(x + .75, y + .75, w - 1.5, h - 1.5, r); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.4; g.stroke();
    }
    function glassPanel(x, y, w, h, r) {
      const g = UI.ctx;
      UI.rr(x, y + 12, w, h, r); g.fillStyle = 'rgba(3,22,36,.4)'; g.fill();
      UI.rr(x, y, w, h, r); g.fillStyle = UI.vgrad(y, h, 'rgba(250,254,255,.97)', 'rgba(210,236,249,.95)'); g.fill();
      g.save(); UI.rr(x, y, w, h, r); g.clip();
      g.fillStyle = UI.vgrad(y, 96, 'rgba(255,255,255,.62)', 'rgba(255,255,255,0)'); g.fillRect(x, y, w, 96);
      g.restore();
      UI.rr(x + .8, y + .8, w - 1.6, h - 1.6, r); g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 1.6; g.stroke();
      const lg = g.createLinearGradient(x, 0, x + w, 0);
      lg.addColorStop(0, 'rgba(120,209,240,0)'); lg.addColorStop(.5, 'rgba(120,209,240,.55)'); lg.addColorStop(1, 'rgba(120,209,240,0)');
      g.fillStyle = lg; g.fillRect(x + r, y, w - r * 2, 2);
    }
    // 玻璃按钮：tone = plain | jade | fire，只影响图标与浅色底
    function glassBtn(x, y, w, h, label, tap, o) {
      o = o || {};
      const g = UI.ctx, r = o.r || 14, size = o.size || 19, isz = o.isz || 21, tone = o.tone || 'plain';
      const accent = tone === 'jade' ? UI.C.jade : tone === 'fire' ? UI.C.fire : UI.C.sky;
      glassChip(x, y, w, h, r);
      if (tone !== 'plain') { g.save(); UI.rr(x, y, w, h, r); g.clip(); g.fillStyle = tone === 'jade' ? 'rgba(15,168,140,.13)' : 'rgba(11,107,144,.14)'; g.fillRect(x, y, w, h); g.restore(); }
      const tw = label ? UI.measure(label, size, '700') : 0, hasIc = !!(o.art || o.icon), gap = hasIc && label ? 8 : 0;
      let sx = x + (w - (hasIc ? isz + gap : 0) - tw) / 2;
      if (hasIc) { if (o.art) UI.art(o.art, sx + isz / 2, y + h / 2, isz); else UI.icon(o.icon, sx + isz / 2, y + h / 2, isz, accent); sx += isz + gap; }
      if (label) UI.text(label, sx, y + h / 2, { size, weight: '700', color: o.color || '#0d3a54', shadow: false, ink: true });
      if (tap) UI.region(x, y, w, h + 4, { tap: () => { if (typeof Sfx !== 'undefined') Sfx.play('uiTap', { bus: 'ui', send: 0, gain: .5 }); tap(); } });
    }
    function chip(x, y, text, bg, border, color, size) {
      const g = UI.ctx, s = size || 17, w = UI.measure(text, s, '700') + 18, h = s + 12;
      UI.rr(x, y, w, h, h / 2); g.fillStyle = bg; g.fill();
      UI.rr(x, y, w, h, h / 2); g.strokeStyle = border; g.lineWidth = 1.2; g.stroke();
      UI.text(text, x + w / 2, y + h / 2, { size: s, weight: '700', color, align: 'center', shadow: false, ink: true });
      return w;
    }
    function hud(step) {
      const g = UI.ctx, W = UI.W, H = UI.H, C = UI.C, SZ = UI.SIZE, tk = Save.d.tank, list = tk.fish,
        sr = UI.safeR || 0, sb = UI.safeB || 0, sl = UI.safeL || 0, sw = UI.safeW || 0,
        notchR = Math.max(0, sr - sw - 10);   // 扣掉胶囊宽度后，右侧真正的刘海/挖孔占位
      // 顶部压暗：白字压在亮水面上也清晰
      const top = g.createLinearGradient(0, 0, 0, 150);
      top.addColorStop(0, 'rgba(4,26,42,.62)'); top.addColorStop(1, 'rgba(4,26,42,0)');
      g.fillStyle = top; g.fillRect(0, 0, W, 150);

      // 返回 + 标题（整体避开左侧刘海 safeL）
      const ox = 22 + sl;
      glassBtn(ox, 16, 104, 50, '返回', () => Game.setMode('menu'), { icon: 'back', size: 19, isz: 18 });
      glassChip(ox + 116, 16, 50, 50, 15); UI.icon('tank', ox + 141, 41, 26, C.sky);
      UI.text('水族箱', ox + 180, 33, { size: 32, weight: '700', ls: 3, color: '#ffffff', stroke: 'rgba(5,30,46,.72)', sw: 5, shadow: false });
      UI.text(`${list.length} / ${tk.cap} 条`, ox + 182, 60, { size: 17, weight: '700', color: '#cbeafa', stroke: 'rgba(5,30,46,.6)', sw: 4, shadow: false });

      // 右上：扩容 · 鱼粮 · 金币
      let rx = W - 22 - sr;
      const hb = 50;
      const fw = UI.pillWidth(String(Save.d.items.feed || 0), { h: hb });
      UI.pill(rx - fw, 16, fw, hb, 'feed', String(Save.d.items.feed || 0));
      rx -= fw + 12;
      const cwp = UI.pillWidth(String(Save.d.coins), { h: hb });
      UI.pill(rx - cwp, 16, cwp, hb, 'coin', String(Save.d.coins));

      // 右侧鱼列表（避开右侧刘海/挖孔）
      const px = W - 22 - notchR - 308, py = 84, pw = 308, ph = H - 176 - sb;
      glassPanel(px, py, pw, ph, 20);
      UI.icon('fish', px + 30, py + 27, 22, C.sky);
      UI.text('鱼', px + 48, py + 27, { size: SZ.head, weight: '700', color: '#0b3a54', shadow: false, ink: true });
      const cnt = list.length + ' 条', cntW = UI.measure(cnt, 16, '700') + 18;
      chip(px + pw - 16 - cntW, py + 13, cnt, 'rgba(23,135,201,.12)', 'rgba(23,135,201,.3)', C.sky, 16);
      const top0 = py + 56, rowH = 68, clipB = top0 + ph - 66, maxPan = Math.max(0, list.length * rowH - (ph - 70));
      S.panY = clamp(S.panY, 0, maxPan);
      g.save(); g.beginPath(); g.rect(px + 8, top0 - 2, pw - 16, ph - 66); g.clip();
      for (let i = 0; i < list.length; i++) {
        const f = list[i], ry = top0 + i * rowH - S.panY;
        if (ry > py + ph || ry + rowH < top0) continue;
        const dead = Save.tankDead(f), on = f.u === S.sel, sp = Data.byId[f.id];
        const bx = px + 10, bw = pw - 20, by = ry + 3, bh = rowH - 10;
        UI.rr(bx, by, bw, bh, 13); g.fillStyle = on ? 'rgba(255,243,222,.96)' : dead ? 'rgba(255,240,236,.78)' : 'rgba(255,255,255,.66)'; g.fill();
        if (on) { UI.rr(bx + 1, by + 1, 4, bh - 2, 2); g.fillStyle = C.fire; g.fill(); }
        UI.rr(bx, by, bw, bh, 13); g.strokeStyle = on ? C.fire : 'rgba(12,52,78,.14)'; g.lineWidth = on ? 2 : 1.2; g.stroke();
        UI.fillRR(bx + 10, by + 10, 42, 42, 10, '#ffffff', 'rgba(12,52,78,.12)', 1);
        if (sp) { g.save(); UI.rr(bx + 10, by + 10, 42, 42, 10); g.clip(); g.drawImage(img(sp.id), bx + 10, by + 10, 42, 42); g.restore(); }
        UI.text(sp ? sp.name : f.id, bx + 62, by + 17, { size: 20, weight: '700', color: dead ? '#8a2c22' : '#0b3a54', shadow: false, ink: true });
        UI.text(Save.tankKg(f).toFixed(2) + ' kg', bx + 62, by + 41, { size: 17, color: '#2a6a8a', shadow: false, ink: true });
        const st = dead ? '已死亡' : fmtS(f.sat), stW = UI.measure(st, 16, '700') + 18;
        // 右侧「状态 + 价格」跟左侧「鱼名 + 重量」两条线对齐（都在行内垂直居中）
        chip(bx + bw - 12 - stW, by + 3, st, dead ? 'rgba(224,75,61,.13)' : f.sat > 0 ? 'rgba(15,168,140,.14)' : 'rgba(115,87,200,.14)',
          dead ? 'rgba(224,75,61,.45)' : f.sat > 0 ? 'rgba(15,168,140,.4)' : 'rgba(115,87,200,.4)',
          dead ? C.bad : f.sat > 0 ? C.jade : '#5a45a8', 16);
        UI.text(dead ? '臭鱼' : '+' + Save.tankPrice(f), bx + bw - 12, by + 41, { size: 17, weight: '700', color: dead ? '#a4443a' : '#0a6b8f', align: 'right', shadow: false, ink: true });
        // 只把列表可见区域内的部分登记为可点/可拖，避免滚出面板的行在面板外抢走点击
        const cy0 = Math.max(by, top0), cy1 = Math.min(by + bh, clipB);
        if (cy1 > cy0) dragReg(bx, cy0, bw, cy1 - cy0, () => { S.sel = f.u; });
      }
      g.restore();
      if (!list.length) {
        UI.icon('fish', px + pw / 2, py + ph / 2 - 34, 52, 'rgba(23,135,201,.45)');
        UI.text('空水箱', px + pw / 2, py + ph / 2 + 8, { size: SZ.head, color: '#2a6a8a', align: 'center', weight: '700', shadow: false });
        UI.text('结算页可以把渔获放进来', px + pw / 2, py + ph / 2 + 38, { size: 17, color: '#5b8aa5', align: 'center', shadow: false });
      }
      if (maxPan > 2) UI.text('上下拖动 · 查看更多', px + pw / 2, py + ph - 13, { size: 17, color: '#5b8aa5', align: 'center', shadow: false });

      // 底部操作栏（左边避开刘海，右边留出列表面板宽度）
      const f = list.find(x => x.u === S.sel) || null, ax = 22 + sl, aw = px - 20 - ax, pb = H - 170 - sb, sp = f ? Data.byId[f.id] : null;
      glassPanel(ax, pb, aw, 158, 20);
      if (f && sp) {
        const dead = Save.tankDead(f);
        UI.fillRR(ax + 20, pb + 22, 64, 64, 14, '#ffffff', 'rgba(12,52,78,.12)', 1);
        g.save(); UI.rr(ax + 20, pb + 22, 64, 64, 14); g.clip(); g.drawImage(img(sp.id), ax + 20, pb + 22, 64, 64); g.restore();
        UI.text(sp.name, ax + 100, pb + 40, { size: 24, weight: '700', color: '#0b3a54', shadow: false, ink: true });
        const mg = Save.tankMaxGrow(f);
        chip(ax + 100 + UI.measure(sp.name, 24, '700') + 12, pb + 26, dead ? '已死亡' : (mg > 0 ? '增重 +' + Math.round(f.grow * 100) + '% / ' + Math.round(mg * 100) + '%' : '已达极限体重'),
          dead ? 'rgba(224,75,61,.13)' : 'rgba(11,107,144,.13)', dead ? 'rgba(224,75,61,.45)' : 'rgba(11,107,144,.45)', dead ? C.bad : '#0a6b8f', 16);
        UI.text(Save.tankKg(f).toFixed(2) + ' kg', ax + 100, pb + 68, { size: 17, color: '#2a6a8a', shadow: false, ink: true });
        if (dead) UI.text('饱食归零后 24 小时 · 只能捞出当臭鱼', ax + 180, pb + 68, { size: 17, weight: '600', color: '#a4443a', shadow: false, ink: true });
        else {
          const mx = Save.tankFeedSecs(f), r = Math.max(0, Math.min(1, f.sat / mx));
          UI.text(f.sat > 0 ? '饱食 ' + fmtT(f.sat) : '饥饿 ' + fmtT(-f.sat), ax + 180, pb + 68, { size: 17, weight: '700', color: f.sat > 0 ? '#1f7a5a' : '#b0483c', shadow: false, ink: true });
          UI.lineBar(ax + 300, pb + 59, 260, r, { h: 18, bob: 7, jade: f.sat > 0 });
        }
        const bw = 170, by = pb + 104;
        if (dead) glassBtn(ax + aw - bw - 24, by, bw + 8, 46, '捞出 · +' + Save.rotPrice(f.id), actRot, { icon: 'fish', tone: 'fire', size: 18 });
        else {
          glassBtn(ax + aw - bw * 2 - 36, by, bw, 46, '投喂 · ' + Save.tankNeed(f) + ' 粮', actFeed, { art: 'feed', tone: 'jade', size: 18, isz: 22 });
          glassBtn(ax + aw - bw - 24, by, bw, 46, '出售 +' + Save.tankPrice(f), actSell, { art: 'coin', tone: 'fire', size: 18, isz: 24 });
        }
      } else {
        UI.icon('fish', ax + 54, pb + 79, 46, 'rgba(23,135,201,.5)');
        UI.text('选一条鱼看看', ax + 100, pb + 60, { size: SZ.body, color: '#0b3a54', weight: '700', shadow: false });
        UI.text('投喂可增重（最多 +35%，不超过品种极限体重）· 断粮 24 小时死亡', ax + 100, pb + 94, { size: 17, color: '#5b8aa5', shadow: false });
      }
      // 列表下方：水箱被动收益领取 + 全部投喂
      const inc = Math.floor(Save.d.tank.inc || 0);
      if (inc >= 1) {
        const half = (pw - 30) / 2;
        glassBtn(px + 10, py + ph + 8, half, 44, '领取 +' + inc, actClaimInc, { art: 'coin', tone: 'fire', size: 17, isz: 22 });
        glassBtn(px + 20 + half, py + ph + 8, half, 44, '全部投喂', actFeedAll, { art: 'feed', tone: 'jade', size: 17, isz: 22 });
      } else glassBtn(px + 10, py + ph + 8, pw - 20, 44, '全部投喂', actFeedAll, { art: 'feed', tone: 'jade', size: 18, isz: 22 });
    }

    function enter() {
      Save.tankTick();   // 离线消化
      refresh(); if (typeof Tutorial !== 'undefined') Tutorial.sys('tank'); UI.dirty();
    }
    function exit() { }
    function resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); }

    return { scene, camera, enter, exit, update, draw: hud, resize, exposure: 1.05, bloom: .32, S, refresh, dropFood };
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Tank = Tank;
