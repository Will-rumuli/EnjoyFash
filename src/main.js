'use strict';
// main.js — boot, state machine (menu / 摸鱼 / 垂钓 + modals), HDR post-processed render loop, adaptive resolution.
const Game = {
  mode: 'menu', modal: null, modalStack: [], run: null, renderer: null, lake: null, post: null, modes: {}, posters: {}, t: 0, scale: 1, cur: null,
  open(key, arg) {
    if (this.modal) this.modalStack.push({ key: this.modal, arg: this.modal === 'shop' ? Screens.SH.tab : this.modal === 'info' ? this.infoArg : null });
    if (key === 'shop' && arg != null) Screens.SH.tab = arg;
    if (key === 'info') this.infoArg = arg || { title: '说明', body: '' };
    this.modal = key; UI.dirty();
  },
  close() {
    const prev = this.modalStack.pop();
    if (!prev) { this.modal = null; UI.dirty(); return; }
    this.modal = prev.key;
    if (prev.key === 'shop' && prev.arg != null) Screens.SH.tab = prev.arg;
    if (prev.key === 'info') this.infoArg = prev.arg || { title: '说明', body: '' };
    UI.dirty();
  },
  start(id, scene) {
    if (id === 'B' && !scene) { this.open('scenes'); return; }
    if (Save.rodBroken()) { UI.pushToast('鱼竿已损坏，请先到商城修复', UI.C.bad); Sfx.play('fail'); this.open('shop', 0); return; }
    const cost = id === 'A' ? Data.CFG.costA : Data.CFG.costB;
    if (!this.modes[id]) { UI.pushToast('该玩法暂未开放', UI.C.dim); return; }
    if (!Save.spendEnergy(cost)) { UI.pushToast('体力不足，可在商城补充', UI.C.bad); Sfx.play('fail'); return; }
    this.run = { mode: id, scene: id === 'B' ? scene : 'lake', caught: {}, mice: 0, bait: id === 'A' ? Save.useBait() : null, hourglass: id === 'A' && Save.d.items.hourglass > 0 };
    if (this.run.hourglass) Save.d.items.hourglass--; Save.commit();
    this.setMode(id);
  },
  setMode(m) { if (this.cur && this.cur.exit) this.cur.exit(); this.mode = m; this.modal = null; this.modalStack.length = 0; this.cur = m === 'menu' ? null : this.modes[m]; if (this.cur) { this.cur.enter(this.run); if (this.fixInstancing) this.fixInstancing(this.cur.scene); } this.resize(true); UI.dirty(); },
  endRun() { const r = this.run; const n = Object.values(r.caught).reduce((a, b) => a + b, 0); r.newBest = n > (Save.d.best[r.mode] || 0); if (r.newBest) Save.d.best[r.mode] = n; if (typeof Quests !== 'undefined') Quests.event('run', { mode: r.mode, n, title: r.title, scene: r.scene, mice: r.mice, cleared: !!r.cleared }); this.modal = 'result'; Sfx.play(n ? 'result' : 'empty'); UI.dirty(); },
  finishRun(again) { const r = this.run, lv0 = Save.d.lv; for (const id in r.caught) for (let i = 0; i < r.caught[id]; i++) Save.addFish(id, 1); Save.commit(); if (Save.d.lv > lv0) { UI.pushToast(`升级 Lv.${Save.d.lv} · ${Save.rank()}`, '#ffe39a'); Sfx.play('rare'); } this.modal = null; if (again) { this.setMode('menu'); this.start(r.mode, r.scene); } else this.setMode('menu'); },
  // card art for the location picker: a real render of the scene from the angler's seat (built on first use)
  scenePoster(id) { if (this.posters['S_' + id]) return this.posters['S_' + id]; const lake = this.lake, P = this.post, cam = new THREE.PerspectiveCamera(48, 224 / 300, .1, 6000); lake.setTod(id === 'marsh' ? .12 : id === 'reservoir' ? .62 : .42); lake.setWeather(id === 'marsh' ? .3 : 0, .12, 0, id === 'marsh' ? .5 : 0); lake.setScene(id); lake.update(2.4); if (id === 'lake') { cam.fov = 60; cam.position.set(3.2, 1.1, 1.2); cam.lookAt(-.4, .55, 10); } else { cam.position.set(0, lake.groundY + 1.35, 7.4); cam.lookAt(0, id === 'reservoir' ? 1.6 : 1.4, -30); } cam.updateProjectionMatrix(); const c = P.snapshot(lake.scene, cam, 448, 600, 1.0); lake.setScene('lake'); lake.bank.visible = false; lake.setTod(.5); lake.setWeather(0, .12, 0, 0); return this.posters['S_' + id] = c; },
  // 分辨率自适应只改后处理离屏缓冲，绝不重设画布：setSize 会清空 WebGL 画布产生黑帧
  resize(keepUI) { const s = Platform.screen(), r = this.renderer; const ssig = s.w + ',' + s.h + ',' + s.dpr; if (ssig !== this._ssig) { this._ssig = ssig; r.setPixelRatio(Math.min(s.dpr, 3)); r.setSize(s.w, s.h, !Platform.isWx); const v0 = new THREE.Vector2(); r.getDrawingBufferSize(v0); if (!keepUI) UI.resize(s, v0, r.capabilities.maxTextureSize); this.lake.resize(s.w, s.h); this.sea && this.sea.resize(s.w, s.h); for (const k in this.modes) this.modes[k].resize && this.modes[k].resize(s.w, s.h); } const v = new THREE.Vector2(); r.getDrawingBufferSize(v); this.post.resize(Math.max(2, Math.round(v.x * this.scale)), Math.max(2, Math.round(v.y * this.scale)), this.scale < .75 ? 0 : 4); }
};

(function boot() {
  const canvas = Platform.mainCanvas(), s = Platform.screen();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); Game.renderer = renderer; renderer.setClearColor(0x0b1a2a, 1);
  // 关键：加载页在 start()/Game.resize() 之前就开始渲染，若此时不设置绘制缓冲，
  // 画布只有 CSS 分辨率（约为屏幕物理像素的 1/dpr），整页包括文字都会被放大而发糊。
  renderer.setPixelRatio(Math.min(s.dpr, 3));
  renderer.setSize(s.w, s.h, !Platform.isWx); Game._ssig = s.w + ',' + s.h + ',' + s.dpr;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  Game.post = Post.create(renderer); UI.init(s, renderer.capabilities.maxTextureSize);
  const uiScene = new THREE.Scene(), uiCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // UI 用直通着色器：不做色彩空间转换，保证 Canvas2D 颜色原样上屏（真机 WebGL1 下用内置
  // MeshBasicMaterial 会被二次 gamma 编码，导致整屏泛白、文字发灰）。
  const uiMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: UI.tex } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ gl_FragColor = texture2D(map, vUv); }',
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.NormalBlending
  });
  uiScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), uiMat));

  // ---- 无实例化能力（真机 WebGL1 且无 ANGLE_instanced_arrays）时：把 InstancedMesh 烘焙成普通 Mesh，
  //      否则树木/植被/木板会被 three 直接跳过，整个场景只剩光秃秃的地形 ----
  const canInst = renderer.capabilities.isWebGL2 || renderer.extensions.has('ANGLE_instanced_arrays');
  function mergeInstanced(im) {
    const geo = im.geometry, n = im.count, names = Object.keys(geo.attributes), vc = geo.attributes.position.count, total = vc * n;
    const out = {}; for (const nm of names) { const a = geo.attributes[nm]; out[nm] = { sz: a.itemSize, arr: new Float32Array(a.count * a.itemSize * n) }; }
    const ic = geo.index, icnt = ic ? ic.count : vc, idx = new (total > 65535 ? Uint32Array : Uint16Array)(icnt * n);
    const m4 = new THREE.Matrix4(), nm3 = new THREE.Matrix3(), v = new THREE.Vector3(), tint = im.instanceColor ? new THREE.Color() : null;
    let vo = 0, io = 0;
    for (let i = 0; i < n; i++) {
      im.getMatrixAt(i, m4); nm3.getNormalMatrix(m4);
      if (tint) tint.setRGB(im.instanceColor.getX(i), im.instanceColor.getY(i), im.instanceColor.getZ(i));
      for (let k = 0; k < vc; k++) {
        for (const nm of names) {
          const a = geo.attributes[nm], sz = a.itemSize, d = out[nm].arr, o = vo * sz;
          if (nm === 'position') { v.fromBufferAttribute(a, k).applyMatrix4(m4); d[o] = v.x; d[o + 1] = v.y; d[o + 2] = v.z; }
          else if (nm === 'normal') { v.fromBufferAttribute(a, k).applyMatrix3(nm3).normalize(); d[o] = v.x; d[o + 1] = v.y; d[o + 2] = v.z; }
          else if (nm === 'color' && tint) { d[o] = a.getX(k) * tint.r; d[o + 1] = a.getY(k) * tint.g; d[o + 2] = a.getZ(k) * tint.b; }
          else if (nm === 'aSw') { for (let c = 0; c < sz; c++) d[o + c] = a.getComponent(k, c); d[o + 1] += m4.elements[12] * .37 + m4.elements[14] * .23; }   // 烘焙每棵树的摆动相位
          else for (let c = 0; c < sz; c++) d[o + c] = a.getComponent(k, c);
        }
        vo++;
      }
      for (let k = 0; k < icnt; k++) idx[io++] = (ic ? ic.getX(k) : k) + i * vc;
    }
    const g2 = new THREE.BufferGeometry();
    for (const nm of names) g2.setAttribute(nm, new THREE.BufferAttribute(out[nm].arr, out[nm].sz));
    g2.setIndex(new THREE.BufferAttribute(idx, 1)); g2.computeBoundingSphere();
    const mesh = new THREE.Mesh(g2, im.material); mesh.frustumCulled = false; mesh.castShadow = im.castShadow; mesh.receiveShadow = im.receiveShadow;
    return mesh;
  }
  function fixInstancing(scene) {
    if (canInst || !scene || !scene.traverse) return;
    const list = []; scene.traverse(o => { if (o.isInstancedMesh) list.push(o); });
    for (const im of list) { const m = mergeInstanced(im); if (im.parent) { im.parent.add(m); im.parent.remove(im); } }
  }
  // 场景是懒加载的（选点后才由 Scenes.build 生成），启动时的 .97 步骤覆盖不到，
  // 因此暴露出去，供 lake.setScene / setMode 在新场景生成后立即合并实例化网格。
  Game.fixInstancing = fixInstancing;

  // ---- poster art for the menu cards: real renders of the game scenes ----
  function makePosters() {
    const PW = 580, PH = 836, tmpCam = new THREE.PerspectiveCamera(40, PW / PH, .1, 3000), P = Game.post, lake = Game.lake;
    const shot = (scene, c, exp) => {
      const keepA = c.aspect, keepF = c.fov;
      c.aspect = PW / PH; c.updateProjectionMatrix();
      fixInstancing(scene);
      const cv = P.snapshot(scene, c, PW, PH, exp);
      c.aspect = keepA; c.fov = keepF; c.updateProjectionMatrix();
      return cv;
    };
    try {
      if (Game.modes.A) { const sc = Game.modes.A.poster(); Game.posters.A = shot(sc, Game.modes.A.camera, 1.25); }
      lake.setTod(.5); lake.setWeather(0, .15, 0, 0); lake.bank.visible = true; lake.update(1.3); tmpCam.fov = 58; tmpCam.position.set(3.2, 1.1, 1.2); tmpCam.lookAt(-.4, .55, 10); Game.posters.B = shot(lake.scene, tmpCam, 1.0); lake.bank.visible = false;
      const sea = Game.sea; sea.update(3, .016); Game.posters.C = shot(sea.scene, sea.camera, 1.0);
      sea.update(7, .016); sea.camera.position.x += 6; Game.posters.D = shot(sea.scene, sea.camera, 1.0); sea.camera.position.x -= 6;
    } catch (e) { console.warn('poster failed', e); }
    lake.setTod(.5); lake.setWeather(0, .12, 0, 0);
  }

  // 首次进入：先出加载页（logo + 进度条 + 小贴士），把耗时的资源构建分摊到多帧
  const steps = [
    [.10, () => { Items3D.init(renderer); }],
    [.28, () => { Game.lake = Lake.create(renderer); }],
    [.44, () => { Game.sea = Sea.create(renderer); }],
    [.56, () => { if (typeof ModeA !== 'undefined') Game.modes.A = ModeA.create(renderer); }],
    [.66, () => { if (typeof ModeB !== 'undefined') Game.modes.B = ModeB.create(renderer, Game.lake); }],
    [.82, () => { for (const f of Data.FISH) Fish3D.thumb(renderer, f.id, 192); }],
    [.92, () => { Items3D.names().forEach(n => Items3D.thumb(n, 192)); }],
    [.94, () => { if (typeof Sfx !== 'undefined') Sfx.prewarm(); }],
    [.97, () => { [Game.lake && Game.lake.scene, Game.sea && Game.sea.scene, Game.modes.A && Game.modes.A.scene, Game.modes.B && Game.modes.B.scene].forEach(fixInstancing); }],
    // 预编译各场景的着色器：否则进入游戏的第一次渲染要现编译，会卡顿并触发分辨率自适应反复变化（看起来就是闪几下）
    [.99, () => { [Game.sea, Game.lake, Game.modes.A, Game.modes.B].forEach(m => { if (m && m.scene && m.camera) { try { renderer.compile(m.scene, m.camera); } catch (e) { } } }); }],
    // 在加载页还盖着的时候先真正渲染一帧主界面：HDR 目标、阴影、后期管线都在这里完成首次创建，避免进入游戏瞬间闪黑/闪白
    [.995, () => { const sea = Game.sea; if (!sea) return; try { Game.resize(true); Game.post.warm(sea.scene, sea.camera, 0); } catch (e) { console.warn('warm frame', e); } }],
    [1.00, () => { makePosters(); }]
  ];
  let li = 0, shown = 0; const loadT0 = Platform.now();
  function loadTick() {
    const t0 = Platform.now();
    while (li < steps.length && Platform.now() - t0 < 14) { try { steps[li][1](); } catch (e) { console.warn('load step ' + li, e); } li++; }
    const target = li >= steps.length ? 1 : steps[li][0];
    shown += (target - shown) * .2; if (target - shown < .004) shown = target;
    UI.begin(); Screens.loading.draw(shown, Platform.now() - loadT0); UI.end();
    renderer.setRenderTarget(null); renderer.autoClear = true; renderer.clear(); renderer.render(uiScene, uiCam);
    if (li < steps.length || shown < .999) Platform.raf(loadTick); else start();
  }

  let last = Platform.now(), uiAcc = 0, fAcc = 0, fN = 0, jumpAt = 2, secT = 0, blur = 0; const P = Game.post.P;
  function start() {
    Sfx.setEnabled(Save.d.sound);
    // 进游戏立即尝试起音；部分机型需等首次点击才允许播放，下方 onTouch 会再次 resume
    try { if (typeof Sfx !== 'undefined') Sfx.start(); } catch (e) { }
    Platform.onResize(() => Game.resize());
    Platform.onTouch({
      down(id, x, y) { Sfx.start(); if (!UI.down(id, x, y) && Game.cur && Game.cur.pointer) Game.cur.pointer('down', id, x, y); },
      move(id, x, y) { UI.move(id, x, y); if (Game.cur && Game.cur.pointer) Game.cur.pointer('move', id, x, y); },
      up(id, x, y) { UI.up(id, x, y); if (Game.cur && Game.cur.pointer) Game.cur.pointer('up', id, x, y); }
    });
    Game.resize(true); last = Platform.now(); Platform.raf(frame); window.Game = Game;
    // 首次进入必须先同意隐私保护指引；同意后再拉云档并决定是否弹登录
    if (!Save.d.privacyAgreed) { Game.modal = 'privacy'; UI.dirty(); return; }
    bootCloud();
  }
  function bootCloud() {
    if (typeof Cloud === 'undefined') return;
    Cloud.boot().then(ok => {
      if (Save.d.loginPrompted) return;
      if (!ok || !Cloud.needProfile() || Save.d.skipLogin) { Save.d.loginPrompted = true; Save.commit(); return; }
      if (!Game.modal && Game.mode === 'menu') { Game.modal = 'login'; UI.dirty(); }
    }).catch(() => { });
  }
  Game.bootCloud = bootCloud;
  function frame() {
    const now = Platform.now(), raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now; Game.t += dt; const t = Game.t;
    let scn, cm;
    if (Game.mode === 'menu') {
      const sea = Game.sea; sea.update(t, dt); if (t > jumpAt) { sea.jump(t); jumpAt = t + 4 + Math.random() * 4; }
      scn = sea.scene; cm = sea.camera; Sfx.scene('menu'); Sfx.mix({ w: 1, r: 0, wi: .04 });
      P.exposure = Game.sea.exposure || 1; P.bloom = .3; P.vignette = .42; P.sat = .98;
    } else { Game.cur.update(Game.modal ? 0 : dt, t); scn = Game.cur.scene; cm = Game.cur.camera; P.exposure = Game.cur.exposure || 1; P.bloom = (Game.cur.bloom !== undefined ? Game.cur.bloom : .4) * (Game.scale < .7 ? 0 : 1); P.vignette = .45; P.sat = Game.cur.sat || 1; }
    blur += ((Game.modal ? .85 : 0) - blur) * Math.min(1, dt * 8); P.blur = blur;
    secT += dt; if (secT > 1) { secT = 0; Save.tickEnergy(); }
    // UI 固定 30fps：滑动时 touchmove 会持续把 dirty 置真，旧逻辑会按 60fps 重绘并整张上传 UI 纹理，
    // 这是界面滑动卡顿的主要来源。30fps 对 UI 足够，3D 场景仍按原帧率渲染。
    uiAcc += dt; if (uiAcc > 1 / 30) { const step = uiAcc; uiAcc = uiAcc % (1 / 30); UI.begin(); if (Game.mode === 'menu') Screens.menu.draw(step); else Game.cur.draw(step); if (Game.modal) Screens[Game.modal].draw(step); UI.drawToasts(step); UI.end(); }
    Game.post.render(scn, cm, t); renderer.autoClear = false; renderer.render(uiScene, uiCam); renderer.autoClear = true;
    fAcc += raw; fN++; if (fAcc > 1.5) { const ms = fAcc / fN * 1000; fAcc = 0; fN = 0; if (Game.t > 5 && !Game.post.P.direct) { if (ms > 34 && Game.scale > .7) { Game.scale *= .88; Game.resize(true); } else if (ms < 22 && Game.scale < 1) { Game.scale = Math.min(1, Game.scale * 1.08); Game.resize(true); } } }
    Platform.raf(frame);
  }
  Platform.raf(loadTick);
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Game = Game;
