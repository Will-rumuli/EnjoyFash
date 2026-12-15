'use strict';
// tank.js — 水族箱：一间灯光下的玻璃缸，玩家钓到/摸到的鱼按个体养在这里。
// 鱼会游动、抢食；喂食维持饱食度并让鱼增肥，断粮 24 小时后死亡（只能捞出当臭鱼）。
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
          Fish3D.update(v.inst, t * .6 + v.ph, .18); continue;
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
        Fish3D.update(v.inst, t * (1.6 + v.spd) + v.ph, .45);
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
    function actExpand() {
      const cap = Save.d.tank.cap;
      if (cap >= Data.TANK.capMax) { UI.pushToast('水箱已到最大容量', UI.C.dim); return; }
      const c = Data.TANK.capCost(cap);
      if (Save.d.coins < c) { UI.pushToast('金币不足 · 需要 ' + c, UI.C.bad); return; }
      if (Save.tankExpand()) { UI.pushToast('水箱扩容 +' + Data.TANK.step, '#ffe39a'); }
    }
    function hud(step) {
      const W = UI.W, H = UI.H, C = UI.C, SZ = UI.SIZE, tk = Save.d.tank, list = tk.fish;
      // 顶部
      UI.button(22, 18, 96, 46, '返回', 'fire', () => Game.setMode('menu'), { icon: 'back', size: 20, iconSize: 18 });
      UI.text('水族箱', 134, 42, { size: SZ.title, weight: '700', ls: 3, color: '#f4fbff', stroke: 'rgba(8,34,50,.55)', sw: 5 });
      UI.text(list.length + ' / ' + tk.cap, 300, 43, { size: SZ.head, color: '#dff1fb', weight: '700', stroke: 'rgba(8,34,50,.5)', sw: 4 });
      // 右侧：金币、鱼粮、扩容
      let rx = W - 22;
      const ew = 158; UI.button(rx - ew, 18, ew, 46, tk.cap >= Data.TANK.capMax ? '已满级' : '扩容 +' + Data.TANK.step + ' · ' + Data.TANK.capCost(tk.cap), tk.cap >= Data.TANK.capMax ? 'dim' : 'jade', actExpand, { size: 18 }); rx -= ew + 10;
      const fw = UI.pillWidth(String(Save.d.items.feed || 0), { h: 46 });
      UI.pill(rx - fw, 18, fw, 46, 'feed', String(Save.d.items.feed || 0), { plus: true, onPlus: () => Game.open('shop') }); rx -= fw + 10;
      const cw = UI.pillWidth(String(Save.d.coins), { h: 46 });
      UI.pill(rx - cw, 18, cw, 46, 'coin', String(Save.d.coins)); rx -= cw + 10;

      // 右侧鱼列表
      const px = W - 330, py = 82, pw = 308, ph = H - 168;
      UI.panel(px, py, pw, ph, { r: 18 });
      UI.text('鱼', px + 18, py + 28, { size: SZ.head, weight: '700', color: '#0b3a54' });
      if (list.length) UI.text('共 ' + list.length + ' 条', px + pw - 18, py + 28, { size: SZ.label, color: '#2a6a8a', align: 'right' });
      const top = py + 52, rowH = 62, viewN = Math.floor((ph - 64) / rowH), maxPan = Math.max(0, (list.length - viewN) * rowH);
      S.panY = clamp(S.panY, 0, maxPan);
      const g = UI.ctx; g.save(); g.beginPath(); g.rect(px + 8, top, pw - 16, ph - 60); g.clip();
      for (let i = 0; i < list.length; i++) {
        const f = list[i], ry = top + i * rowH - S.panY;
        if (ry > py + ph - 8 || ry + rowH < top) continue;
        const dead = Save.tankDead(f), on = f.u === S.sel, sp = Data.byId[f.id];
        if (on) UI.fillRR(px + 10, ry + 4, pw - 20, rowH - 8, 12, 'rgba(255,255,255,.85)', UI.C.fire, 2);
        if (sp) g.drawImage(img(sp.id), px + 22, ry + rowH / 2 - 17, 34, 34);
        UI.text(sp ? sp.name : f.id, px + 62, ry + 20, { size: SZ.body, weight: '700', color: dead ? '#8a2c22' : '#0b3a54' });
        UI.text(Save.tankKg(f).toFixed(2) + ' kg', px + 62, ry + 44, { size: SZ.label, color: '#2a6a8a' });
        UI.text(dead ? '已死' : fmtS(f.sat), px + pw - 18, ry + 22, { size: SZ.label, color: dead ? '#c0392b' : (f.sat > 0 ? '#1f7a5a' : '#b06a12'), align: 'right', weight: '700' });
        UI.text(dead ? '臭鱼' : '+' + Save.tankPrice(f), px + pw - 18, ry + 44, { size: SZ.cap, color: dead ? '#b06a12' : '#7a5a18', align: 'right' });
        dragReg(px + 10, ry + 4, pw - 20, rowH - 8, () => { S.sel = f.u; });
      }
      g.restore();
      if (!list.length) { UI.text('空水箱', px + pw / 2, py + ph / 2 - 8, { size: SZ.head, color: 'rgba(255,255,255,.85)', align: 'center', weight: '700' }); UI.text('结算页可以把渔获放进来', px + pw / 2, py + ph / 2 + 26, { size: SZ.label, color: 'rgba(232,246,255,.7)', align: 'center' }); }
      if (maxPan > 2) UI.text('上下拖动 · 查看更多', px + pw / 2, py + ph - 14, { size: SZ.cap, color: '#2a6a8a', align: 'center' });

      // 底部操作栏
      const f = list.find(x => x.u === S.sel) || null, ax = 22, aw = W - 372, pb = H - 170;
      const sp = f ? Data.byId[f.id] : null;
      if (f && sp) {
        UI.panel(ax, pb, aw, 158, { r: 18 });
        g.drawImage(img(sp.id), ax + 20, pb + 20, 58, 58);
        UI.text(sp.name, ax + 92, pb + 32, { size: SZ.head, weight: '700', color: '#0b3a54' });
        const dead = Save.tankDead(f);
        UI.text(Save.tankKg(f).toFixed(2) + ' kg · ' + (dead ? '已死亡' : f.sat > 0 ? '饱食 ' + fmtT(f.sat) : '饥饿 ' + fmtT(-f.sat)), ax + 92, pb + 62, { size: SZ.label, color: dead ? '#c0392b' : '#2a6a8a' });
        UI.text(dead ? '只能捞出当臭鱼' : '肥度 +' + Math.round(f.grow * 100) + '% · 售价 ' + Save.tankPrice(f), ax + 92, pb + 90, { size: SZ.label, color: '#7a5a18' });
        const need = Save.tankNeed(f), bw = 168, by = pb + 104;
        if (dead) UI.button(ax + aw - bw - 14, by, bw, 46, '捞出 · 臭鱼 +' + Save.rotPrice(f.id), 'ghost', actRot, { size: 18 });
        else {
          UI.button(ax + aw - bw * 2 - 26, by, bw, 46, '投喂 · ' + need + ' 粮', 'jade', actFeed, { size: 19 });
          UI.button(ax + aw - bw - 14, by, bw, 46, '出售 +' + Save.tankPrice(f), 'fire', actSell, { size: 19 });
        }
      } else {
        UI.panel(ax, pb, aw, 158, { r: 18 });
        UI.text('选中右侧的鱼', ax + 24, pb + 40, { size: SZ.body, color: '#0b3a54', weight: '700' });
        UI.text('投喂让它变肥，出售换金币', ax + 24, pb + 76, { size: SZ.label, color: '#2a6a8a' });
        UI.text('断粮超过 24 小时会死亡', ax + 24, pb + 108, { size: SZ.cap, color: '#b06a12' });
      }
      // 全部投喂（放在列表下方左侧，避免和操作栏重叠）
      UI.button(px + 10, py + ph + 8, pw - 20, 44, '全部投喂', 'blue', actFeedAll, { size: 18 });
    }

    function enter() {
      Save.tankTick();   // 离线消化
      refresh(); UI.dirty();
    }
    function exit() { }
    function resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); }

    return { scene, camera, enter, exit, update, draw: hud, resize, exposure: 1.05, bloom: .32, S, refresh, dropFood };
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Tank = Tank;
