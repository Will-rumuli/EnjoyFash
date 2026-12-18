'use strict';
// main.js — boot, state machine (menu / 摸鱼 / 垂钓 + modals), HDR post-processed render loop, adaptive resolution.
const Game = {
  mode: 'menu', modal: null, modalStack: [], run: null, renderer: null, lake: null, post: null, modes: {}, posters: {}, t: 0, scale: 1, cur: null, confirmArg: null,
  open(key, arg) {
    if (this.modal) this.modalStack.push({ key: this.modal, arg: this.modal === 'shop' ? Screens.SH.tab : this.modal === 'info' ? this.infoArg : null });
    if (key === 'shop' && arg != null) Screens.SH.tab = arg;
    if (key === 'info') this.infoArg = arg || { title: '说明', body: '' };
    if (key === 'confirm') this.confirmArg = arg || { title: '确认', body: '', yes: '确定' };
    this.modal = key; if (typeof Tutorial !== 'undefined') Tutorial.sys(key); UI.dirty();
  },
  close() {
    if (this.modal === 'rank' && typeof Rank !== 'undefined') Rank.close();
    const prev = this.modalStack.pop();
    if (!prev) { this.modal = null; UI.dirty(); return; }
    this.modal = prev.key;
    if (prev.key === 'shop' && prev.arg != null) Screens.SH.tab = prev.arg;
    if (prev.key === 'info') this.infoArg = prev.arg || { title: '说明', body: '' };
    UI.dirty();
  },
  start(id, scene) {
    if (id === 'C') {
      if (!Data.CFG.voyageEnabled || this.mode !== 'menu') return;
      if (!this.modes.C) this.modes.C = Voyage.create();
      this.run = null;
      this.setMode('C');
      return;
    }
    if (id === 'B' && !scene) { this.open('scenes'); return; }
    if (Save.rodBroken()) { UI.pushToast('鱼竿已损坏，请先到商城修复', UI.C.bad); Sfx.play('fail'); this.open('shop', 0); return; }
    const cost = id === 'A' ? Data.CFG.costA : Data.CFG.costB;
    if (!this.modes[id]) { UI.pushToast('该玩法暂未开放', UI.C.dim); return; }
    if (!Save.spendEnergy(cost)) { UI.pushToast('体力不足，可在商城补充', UI.C.bad); Sfx.play('fail'); return; }
    // 摸鱼的饵不在这里扣：延后到玩家第一次真正放线时（mine.js pointer）才扣，开局就退出不会白扣饵
    // 摸鱼 = 无尽闯关：level 记录当前关，levelDone 记录本局已通关的最高关（退出时写进结算）
    this.run = { mode: id, scene: id === 'B' ? scene : 'lake', caught: {}, mice: 0, bait: null, level: 1, levelDone: 0, kings: 0, hourglass: id === 'A' && Save.d.items.hourglass > 0 };
    if (this.run.hourglass) Save.d.items.hourglass--; Save.commit(); if (Save.flushNow) Save.flushNow();   // 道具已扣：立即落盘
    this.setMode(id);
    if (typeof Tutorial !== 'undefined') Tutorial.startGuide(id);
  },
  setMode(next) {
    if (next === 'C' && (!Data.CFG.voyageEnabled || !this.modes.C)) return;
    if (this.modal === 'rank' && typeof Rank !== 'undefined') Rank.close();
    if (typeof Tutorial !== 'undefined') Tutorial.clearGuide();
    if (this.cur && this.cur.exit) this.cur.exit();
    this.mode = next; this.modal = null; this.modalStack.length = 0;
    this.cur = next === 'menu' ? null : this.modes[next];
    if (this.cur) { this.cur.enter(this.run); if (this.prepScene) this.prepScene(this.cur.scene); }
    this.resize(true); UI.dirty();
  },
  // 渔获与结算奖励入账（幂等）：endRun 立刻调用，玩家在结果页划掉 App 也不会丢鱼、丢奖励
  // 入库必须走 Save.bankRun：品质溢价额度（rec.u）要与库存同生共死，品质按 run.log 里捕获时摇出的 ql 逐条对应
  settle(r) {
    if (!r || r.settled) return; r.settled = true; r.lv0 = Save.d.lv;
    if (Save.bankRun) Save.bankRun(r); else for (const id in r.caught) for (let i = 0; i < r.caught[id]; i++) Save.addFish(id, 1);
    const bonus = Math.max(0, Math.round(r.bonus || 0)); r.bonusPaid = bonus;
    if (bonus && !Save.inf) Save.d.coins += bonus;
  },
  endRun() {
    const r = this.run, n = Object.values(r.caught).reduce((a, b) => a + b, 0);
    if (!r.title) r.title = n >= 10 ? '爆护' : n >= 5 ? '丰收' : n >= 1 ? '半军' : '空军';
    r.newBest = n > (Save.d.best[r.mode] || 0); if (r.newBest) Save.d.best[r.mode] = n;
    this.settle(r);   // 鱼和奖励在结果页弹出前就入账
    if (r.mode === 'A') {   // 摸鱼也写入钓鱼日记，避免日记只记录垂钓模式
      const d = Save.d.diary || (Save.d.diary = []);
      d.unshift({ t: Date.now(), n, diff: '地下暗河 · 第' + (r.levelDone || 1) + '关', title: r.title, log: (r.log || []).slice(0, 12) });
      d.length = Math.min(d.length, 30);
    }
    // 摸鱼不是钓场：不向任务系统上报钓场，避免「踏遍山水」被摸鱼白送进度
    if (typeof Quests !== 'undefined') Quests.event('run', { mode: r.mode, n, title: r.title, scene: r.mode === 'A' ? '' : r.scene, mice: r.mice, cleared: !!r.cleared });
    // 日记、任务事件、最佳成绩与渔获此刻全部落盘并立即补传云端；结果页只负责展示与跳转
    Save.commit(); if (Save.flushNow) Save.flushNow(); if (typeof Cloud !== 'undefined' && Cloud.flushNow) Cloud.flushNow();
    this.modal = 'result'; Sfx.play(n ? 'result' : 'empty'); UI.dirty();
  },
  finishRun(again) {
    const r = this.run; if (!r || r.finished) return; r.finished = true;
    this.settle(r);   // 正常流程已在 endRun 入账，这里只是兜底，不会重复入账
    Save.commit();
    // 未同意隐私保护指引时不上传战绩
    if (Save.d.privacyAgreed && typeof Rank !== 'undefined') Rank.sync(true);
    if (Save.d.lv > (r.lv0 || 0)) { UI.pushToast(`升级 Lv.${Save.d.lv} · ${Save.rank()}`, '#ffe39a'); Sfx.play('rare'); }
    else if (r.bonusPaid) UI.pushToast(`额外奖励 +${r.bonusPaid} 金币`, '#ffe39a');
    this.modal = null; if (again) { this.setMode('menu'); this.start(r.mode, r.scene); } else this.setMode('menu');
  },
  // 拒绝隐私保护指引：微信端直接退出小游戏；其他环境没有退出接口，提示后停在当前页（不上传任何战绩）
  exitApp() {
    if (Platform.isWx && typeof wx !== 'undefined' && wx.exitMiniProgram) { try { wx.exitMiniProgram(); } catch (e) { } return; }
    if (Platform.exit) { try { Platform.exit(); } catch (e) { } return; }
    UI.pushToast('未同意隐私保护指引，无法继续游玩', UI.C.bad);
  },
  // card art for the location picker: generated once on the loading screen (see makeScenePosters),
  // with a coloured fallback so a failed read-back can never leave a pure-black card behind.
  scenePoster(id) {
    const key = 'S_' + id;
    if (this.posters[key]) return this.posters[key];
    // 加载页没生成成功（读回失败）：打开弹窗时再补一次，只尝试一次，失败就用渐变色兜底
    if (this.genScenePoster) {
      try { this.genScenePoster(id); if (this.resetLakeScene) this.resetLakeScene(); } catch (e) { }
      if (this.posters[key]) return this.posters[key];
    }
    const c = Platform.createCanvas(448, 600), g = c.getContext('2d');
    const pal = { lake: ['#7fc0dd', '#d9effb'], stream: ['#8fd6c4', '#e6f8f2'], marsh: ['#c3d9a0', '#f2f8e4'], reservoir: ['#7fb8dc', '#dceefb'] }[id] || ['#7fc0dd', '#d9effb'];
    const gr = g.createLinearGradient(0, 0, 0, 600); gr.addColorStop(0, pal[0]); gr.addColorStop(1, pal[1]); g.fillStyle = gr; g.fillRect(0, 0, 448, 600);
    const rg = g.createRadialGradient(300, 150, 0, 300, 150, 260); rg.addColorStop(0, 'rgba(255,225,170,.22)'); rg.addColorStop(1, 'rgba(255,225,170,0)'); g.fillStyle = rg; g.fillRect(0, 0, 448, 600);
    g.fillStyle = 'rgba(120,200,230,.14)'; g.fillRect(0, 380, 448, 220);
    return this.posters[key] = c;
  },
  // 分辨率自适应只改后处理离屏缓冲，绝不重设画布：setSize 会清空 WebGL 画布产生黑帧
  resize(keepUI) { const s = Platform.screen(), r = this.renderer; const ssig = s.w + ',' + s.h + ',' + s.dpr; if (ssig !== this._ssig) { this._ssig = ssig; r.setPixelRatio(Math.min(s.dpr, Platform.isWx ? 2 : 3)); r.setSize(s.w, s.h, !Platform.isWx); const v0 = new THREE.Vector2(); r.getDrawingBufferSize(v0); if (!keepUI) UI.resize(s, v0, r.capabilities.maxTextureSize); this.lake.resize(s.w, s.h); this.sea && this.sea.resize(s.w, s.h); for (const k in this.modes) this.modes[k].resize && this.modes[k].resize(s.w, s.h); } const v = new THREE.Vector2(); r.getDrawingBufferSize(v); this.post.resize(Math.max(2, Math.round(v.x * this.scale)), Math.max(2, Math.round(v.y * this.scale)), this.scale < .75 ? 0 : Gfx.f(0, 2, 4)); }
};

(function boot() {
  let slowRun = 0;   // 连续多少个统计窗口在 scale 已到底时仍然超帧：够了就自动降一档画质
  const canvas = Platform.mainCanvas(), s = Platform.screen();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); Game.renderer = renderer; renderer.setClearColor(0xdff0fb, 1);
  // 关键：加载页在 start()/Game.resize() 之前就开始渲染，若此时不设置绘制缓冲，
  // 画布只有 CSS 分辨率（约为屏幕物理像素的 1/dpr），整页包括文字都会被放大而发糊。
  // 真机按 3 倍像素比渲染（约 2500×1170 + HDR + bloom + 软阴影）会明显掉帧，模拟器是桌面 GPU 感觉不到。
  // 微信端上限收到 2 倍：画面几乎无差别，填充率直接少一半以上。
  renderer.setPixelRatio(Math.min(s.dpr, Platform.isWx ? 2 : 3));
  renderer.setSize(s.w, s.h, !Platform.isWx); Game._ssig = s.w + ',' + s.h + ',' + s.dpr;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  Game.post = Post.create(renderer);
  Gfx.attach(renderer);   // 统计跨 pass 累加，每帧末 Gfx.frame() 归零
  Gfx.onQ(() => { if (Game.post && Game.post.applyQ) Game.post.applyQ(); Game.resize(true); UI.dirty(); });   // 档位变了要重建后处理缓冲
  const db = new THREE.Vector2(); renderer.getDrawingBufferSize(db);
  UI.init(s, db, renderer.capabilities.maxTextureSize);
  const uiScene = new THREE.Scene(), uiCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // 微信开发者工具在合成画布时会对整块画面再做一次「sRGB 解码 → 约 3 倍线性曝光 → sRGB 编码」：
  // 帧缓冲里确实是 128 的灰，屏幕上却是 210，于是所有浅色面板/卡片都被抬成纯白（真机没有这一步）。
  // 所有上屏的贴图 pass 在这里做一次反变换，预览看到的才是设计稿本身；真机 COMP=1，是恒等变换。
  const COMP = Platform.isDevtools ? 1 / 3 : 1;
  const DEV_COMP = `vec3 devComp(vec3 c){ return pow(pow(clamp(c, 0., 1.), vec3(2.2)) * ${COMP.toFixed(4)}, vec3(1. / 2.2)); }`;
  Game.post.P.comp = COMP;
  // UI 用直通着色器：不做色彩空间转换，保证 Canvas2D 颜色原样上屏（真机 WebGL1 下用内置
  // MeshBasicMaterial 会被二次 gamma 编码，导致整屏泛白、文字发灰）。
  const uiMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: UI.tex } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; ${DEV_COMP} void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(devComp(c.rgb), c.a); }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.NormalBlending
  });
  uiScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), uiMat));
  // 好友榜的 sharedCanvas（受限 Canvas）不能 drawImage 进 UI 画布，否则真机报
  // 「非受限Canvas 的 WebGL 上下文的 drawImage 不能传入受限Canvas」并整块不绘制。
  // 改为把 sharedCanvas 直接当纹理上传，用独立 quad 叠在 UI 之上；显示区域由 screens.js 登记。
  const sharedTex = new THREE.Texture();
  sharedTex.colorSpace = THREE.NoColorSpace; sharedTex.generateMipmaps = false;
  sharedTex.minFilter = THREE.LinearFilter; sharedTex.magFilter = THREE.LinearFilter;
  const sharedMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: sharedTex }, clipV: { value: new THREE.Vector2(0, 1) } },
    // 必须乘上投影/模型矩阵，否则 position 直接当裁剪坐标用，quad 会无视 scale/position 铺满全屏
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // clipV：quad 上下被裁掉的部分（sharedCanvas 真实宽高比与面板不一致时）不绘制，避免列表画到面板外面
    fragmentShader: `uniform sampler2D map; uniform vec2 clipV; varying vec2 vUv; ${DEV_COMP} void main(){ if (vUv.y < clipV.x || vUv.y > clipV.y) discard; gl_FragColor = texture2D(map, vUv); }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.NormalBlending
  });
  const sharedQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sharedMat);
  sharedQuad.frustumCulled = false; sharedQuad.visible = false; sharedQuad.renderOrder = 1;
  uiScene.add(sharedQuad);
  // 贴图层：主界面轮播卡片/指示点/Toast 各占一个 quad。拖动时只改 quad 的位置/缩放/透明度，
  // 整块 UI 画布既不用重画也不用重传纹理 —— 真机上每帧上传几 MB 纹理就是滑动卡顿的主因。
  // 两层：low 画在 UI 叠层之下（弹窗遮罩仍能盖住轮播卡片），top 画在 UI 叠层之上（Toast 要盖住弹窗）。
  const mkSprites = (n, order) => {
    const a = [];
    for (let i = 0; i < n; i++) {
      const t = new THREE.Texture(); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
      const m = new THREE.ShaderMaterial({
        uniforms: { map: { value: t }, alpha: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map; uniform float alpha; varying vec2 vUv; ${DEV_COMP} void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(devComp(c.rgb), c.a * alpha); }`,
        transparent: true, depthTest: false, depthWrite: false, blending: THREE.NormalBlending
      });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      q.frustumCulled = false; q.visible = false; q.renderOrder = order; uiScene.add(q);
      a.push({ t, m, q, cv: null });
    }
    return a;
  };
  const SP_LOW = mkSprites(8, -1), SP_TOP = mkSprites(4, 2);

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
  // 新场景生成后统一预处理：合并实例化网格 + 给带雾的内置材质注入高度雾 / 内散射 uniform
  function prepScene(scene) { fixInstancing(scene); if (typeof Atmo !== 'undefined') Atmo.apply(scene); }
  Game.prepScene = prepScene;
  Game.genScenePoster = makeScenePoster;
  Game.resetLakeScene = resetLakeScene;

  // ---- poster art for the menu cards: real renders of the game scenes ----
  function makePosters() {
    const PW = 580, PH = 836, tmpCam = new THREE.PerspectiveCamera(40, PW / PH, .1, 3000), P = Game.post, lake = Game.lake;
    const shot = (scene, c, exp) => {
      const keepA = c.aspect, keepF = c.fov;
      c.aspect = PW / PH; c.updateProjectionMatrix();
      prepScene(scene);
      let cv = null;
      try { cv = P.snapshot(scene, c, PW, PH, exp); } catch (e) { console.warn('poster shot', e); }
      c.aspect = keepA; c.fov = keepF; c.updateProjectionMatrix();
      return cv;
    };
    try {
      if (Game.modes.A) { const cv = shot(Game.modes.A.poster(), Game.modes.A.camera, 1.25); if (cv) Game.posters.A = cv; }
      lake.setTod(.5); lake.setWeather(0, .15, 0, 0); lake.bank.visible = true; lake.update(1.3); tmpCam.fov = 58; tmpCam.position.set(3.2, 1.1, 1.2); tmpCam.lookAt(-.4, .55, 10); const cvB = shot(lake.scene, tmpCam, 1.0); if (cvB) Game.posters.B = cvB; lake.bank.visible = false;
      const sea = Game.sea; sea.update(3, .016); const cvC = shot(sea.scene, sea.camera, 1.0); if (cvC) Game.posters.C = cvC;
      sea.update(7, .016); sea.camera.position.x += 6; const cvD = shot(sea.scene, sea.camera, 1.0); sea.camera.position.x -= 6; if (cvD) Game.posters.D = cvD;
    } catch (e) { console.warn('poster failed', e); }
    lake.setTod(.5); lake.setWeather(0, .12, 0, 0);
  }
  // 选择钓场的 4 张预览图在加载页生成（每张一步，避免一帧内连续构建多个新场景造成卡顿）：
  // 运行期打开弹窗时再离屏渲染并读回，部分环境会得到全黑结果，且黑图会被永久缓存。
  const posterCam = new THREE.PerspectiveCamera(48, 448 / 600, .1, 6000);
  function makeScenePoster(id) {
    const P = Game.post, lake = Game.lake;
    if (!P || !lake) return;
    try {
      lake.setTod(id === 'marsh' ? .12 : id === 'reservoir' ? .62 : .42);
      lake.setWeather(id === 'marsh' ? .3 : 0, .12, 0, id === 'marsh' ? .5 : 0);
      lake.setScene(id); lake.update(2.4);
      if (id === 'lake') { posterCam.fov = 60; posterCam.position.set(3.2, 1.1, 1.2); posterCam.lookAt(-.4, .55, 10); }
      else { posterCam.fov = 48; posterCam.position.set(0, lake.groundY + 1.35, 7.4); posterCam.lookAt(0, id === 'reservoir' ? 1.6 : 1.4, -30); }
      posterCam.updateProjectionMatrix();
      const cv = P.snapshot(lake.scene, posterCam, 448, 600, 1.0);
      if (cv) Game.posters['S_' + id] = cv;
    } catch (e) { console.warn('scene poster ' + id, e); }
  }
  function resetLakeScene() {
    const lake = Game.lake; if (!lake) return;
    lake.setScene('lake'); lake.bank.visible = false; lake.setTod(.5); lake.setWeather(0, .12, 0, 0);
  }

  // 首次进入：先出加载页（logo + 进度条 + 小贴士），把耗时的资源构建分摊到多帧
  const steps = [
    [.10, () => { Items3D.init(renderer); Ill3D.init(renderer); }],
    [.28, () => { Game.lake = Lake.create(renderer); }],
    [.44, () => { Game.sea = Sea.create(renderer); }],
    [.56, () => { if (typeof ModeA !== 'undefined') Game.modes.A = ModeA.create(renderer); }],
    [.66, () => { if (typeof ModeB !== 'undefined') Game.modes.B = ModeB.create(renderer, Game.lake); }],
    [.70, () => { if (typeof Tank !== 'undefined') Game.modes.T = Tank.create(renderer); }],
    [.82, () => { for (const f of Data.FISH) Fish3D.thumb(renderer, f.id, 192); }],
    [.92, () => { Items3D.names().forEach(n => Items3D.thumb(n, 192)); }],
    // 写实 3D 插图：也趁加载页盖着先渲染好，否则第一次打开某个面板时现渲染会有一次明显卡顿
    [.93, () => { Ill3D.names().forEach(n => Ill3D.ill(n)); Ill3D.wideNames().forEach(n => Ill3D.illWide(n)); }],
    [.94, () => { if (typeof Sfx !== 'undefined') Sfx.prewarm(); }],
    [.97, () => { [Game.lake && Game.lake.scene, Game.sea && Game.sea.scene, Game.modes.A && Game.modes.A.scene, Game.modes.B && Game.modes.B.scene, Game.modes.T && Game.modes.T.scene].forEach(prepScene); }],
    // 预编译各场景的着色器：否则进入游戏的第一次渲染要现编译，会卡顿并触发分辨率自适应反复变化（看起来就是闪几下）
    [.99, () => { [Game.sea, Game.lake, Game.modes.A, Game.modes.B, Game.modes.T].forEach(m => { if (m && m.scene && m.camera) { try { renderer.compile(m.scene, m.camera); } catch (e) { } } }); }],
    // 在加载页还盖着的时候先真正渲染一帧主界面：HDR 目标、阴影、后期管线都在这里完成首次创建，避免进入游戏瞬间闪黑/闪白
    [.995, () => { const sea = Game.sea; if (!sea) return; try { Game.resize(true); Game.post.warm(sea.scene, sea.camera, 0); } catch (e) { console.warn('warm frame', e); } }],
    [1.00, () => { makePosters(); }],
    // 钓场预览图逐张生成（放在加载页最后一帧，进度条满格时仍显示加载页）
    [1.00, () => { makeScenePoster('lake'); }],
    [1.00, () => { makeScenePoster('stream'); }],
    [1.00, () => { makeScenePoster('marsh'); }],
    [1.00, () => { makeScenePoster('reservoir'); }],
    [1.00, () => { resetLakeScene(); }]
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

  let last = Platform.now(), uiAcc = 0, fAcc = 0, fN = 0, jumpAt = 2, secT = 0, tkT = 0, blur = 0, sharedAt = 0, rankSig = null; const P = Game.post.P;
  // 弹窗打开时背景（主界面/游戏 HUD）是静止的：缓存一份底图，之后每次重绘只画弹窗本身，
  // 避免每点一次 tab/按钮就把整个主界面（卡片阴影、渐变、文字）重画一遍 —— 真机上就是一次明显卡顿。
  let bg = null, bgCtx = null, bgKey = '', walletSig = null;
  function snapBg() {
    const cv = UI.canvas;
    if (!cv || !cv.width || !cv.height) return;
    if (!bg) { bg = Platform.createCanvas(cv.width, cv.height); bgCtx = bg.getContext('2d'); }
    else if (bg.width !== cv.width || bg.height !== cv.height) { bg.width = cv.width; bg.height = cv.height; }
    bgCtx.setTransform(1, 0, 0, 1, 0, 0); bgCtx.clearRect(0, 0, bg.width, bg.height); bgCtx.drawImage(cv, 0, 0);
  }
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
    Game.resize(true); last = Platform.now(); UI.dirty(); Platform.raf(frame); window.Game = Game;
    // 首次进入必须先同意隐私保护指引；同意后再拉云档并决定是否弹登录
    if (!Save.d.privacyAgreed) { Game.modal = 'privacy'; UI.dirty(); return; }
    if (typeof Tutorial !== 'undefined' && Tutorial.needIntro()) { Game._tutBoot = true; Tutorial.openIntro(); return; }
    bootCloud();
  }
  let bootTries = 0;
  function bootCloud() {
    if (typeof Cloud === 'undefined') return;
    Cloud.boot().then(ok => {
      if (Save.d.privacyAgreed && typeof Rank !== 'undefined') Rank.sync(true);
      // 云端有档、本机游客也玩过：先问玩家要恢复云端还是继续游客，避免进度“被消失”
      if (ok && Cloud.pendingAdopt && Cloud.pendingAdopt()) {
        if (!Save.d.cloudAsked) {
          Save.d.cloudAsked = true; Save.commit();
          Game.open('confirm', {
            title: '发现云端存档', body: '这个微信号已有云端进度。要恢复云端存档，还是先继续当前的游客进度？',
            yes: '恢复云端', no: '继续游客',
            onYes: () => { Cloud.adopt(true, ok => UI.pushToast(ok ? '已恢复云端存档' : '恢复失败，请稍后重试', ok ? UI.C.good : '#d98a7e')); },
            onNo: () => { Save.d.skipLogin = true; Save.commit(); UI.pushToast('已保留游客进度，可稍后在账号页登录', UI.C.dim); }
          });
        }
        return;
      }
      if (Save.d.loginPrompted) return;
      if (!ok) { if (++bootTries <= 3) setTimeout(() => { if (!Save.d.loginPrompted) bootCloud(); }, 5000); return; }
      if (!Cloud.needProfile() || Save.d.skipLogin) { if (!Save.d.loginPrompted) { Save.d.loginPrompted = true; Save.commit(); } return; }
      if (!Game.modal && Game.mode === 'menu') { Game.modal = 'login'; UI.dirty(); }
    }).catch(() => { });
  }
  Game.bootCloud = bootCloud;
  // 帧循环兜底：先把下一帧排上，再执行本帧。本帧里任何异常（云接口返回异常形状、某个面板绘制出错）
  // 都只丢这一帧，不会因为没排下一帧而让整个游戏永久卡死（必须强退重进）。
  function frame() { Platform.raf(frame); tick(); }
  function tick() {
    const now = Platform.now(), raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now; Game.t += dt; const t = Game.t;
    if (Game._tutBoot && Game.mode === 'menu' && !Game.modal) { Game._tutBoot = false; bootCloud(); }
    // 贴图层每帧重建：主界面轮播的缓动与卡片位置只在 GPU 上改 quad，UI 画布可以完全不动
    UI.beginFrame(); if (Game.mode === 'menu') Screens.menu.tick(dt);
    // Toast 也走贴图层。用真实帧间隔（而不是钳制到 0.05 的逻辑 dt）：掉帧时逻辑 dt 会让 toast 寿命按帧率等比拉长
    UI.toastTick(Math.min(.25, raw));
    let scn, cm;
    if (Game.mode === 'menu') {
      const sea = Game.sea; sea.update(t, dt); if (t > jumpAt) { sea.jump(t); jumpAt = t + 4 + Math.random() * 4; }
      scn = sea.scene; cm = sea.camera; Sfx.scene('menu'); Sfx.mix({ w: 1, r: 0, wi: .04 }); Sfx.tick(dt, { gull: .5, wave: 1 }, cm);
      // 主菜单的背景是天空+海面，本身就很亮；曝光再压一档、泛光收掉，否则整屏发白、卡片和导航全都糊在亮底里
      P.exposure = (Game.sea.exposure || 1) * .8; P.bloom = .05; P.vignette = .26; P.sat = 1.3;
    } else { Game.cur.update(Game.modal && !Game.cur.modalDt ? 0 : dt, t); scn = Game.cur.scene; cm = Game.cur.camera; P.exposure = (Game.cur.exposure || 1) * 1.06; P.bloom = (Game.cur.bloom !== undefined ? Game.cur.bloom : .4) * (Game.scale < .7 ? 0 : 1); P.vignette = .16; P.sat = Game.cur.sat || 1; }
    blur += ((Game.modal ? .85 : 0) - blur) * Math.min(1, dt * 8); P.blur = blur;
    secT += dt; if (secT > 1) { secT = 0; Save.tickEnergy(); UI.dirty(); }   // 每秒一次：刷新体力倒计时等低频数值
    tkT += dt; if (tkT > 10) { tkT = 0; if (Save.d.tank && Save.d.tank.fish.length) Save.tankTick(); }   // 水族箱：每 10 秒结算一次饱食/增肥
    // 商城/仓库里花钱、卖鱼后，主界面顶部的金币/钻石/体力必须立刻跟着变。
    // 弹窗打开时底图是缓存的（避免每次点击都重画整屏），所以数值一变就作废缓存重画一次 —— 只在真正变化时触发。
    { const sd = Save.d, wsig = Game.mode === 'menu' ? (sd.coins + ',' + sd.gems + ',' + sd.energy) : '';
      if (wsig !== walletSig) { if (walletSig !== null && Game.modal) { bgKey = ''; UI.dirty(); } walletSig = wsig; } }
    // 等级 / 经验 / 渔获 / 图鉴 / 大物 任一变化就触发一次好友榜同步（2 秒防抖），
    // 一处覆盖签到、卖鱼、领奖、升级等所有改动点；数据没变时 sync 内部会直接跳过，不产生无意义写入。
    if (typeof Rank !== 'undefined' && Save.d.privacyAgreed && Rank.numbers && Rank.syncSoon) {
      const n = Rank.numbers(), sig = n.lv + ',' + n.exp + ',' + n.catch + ',' + n.seen + ',' + n.best + ',' + n.endless;
      if (sig !== rankSig) { if (rankSig !== null) Rank.syncSoon(); rankSig = sig; }
    }
    // 手势拖动时 UI 每帧重绘，静止时 30fps；不再对面板整体降帧（旧的 15fps 门控叠加 dt 钳制后约 10fps）
    const uiActive = UI.isActive();
    // 按需重绘：只有「正在交互 / 游戏内 HUD 有计时动画 / 有脏标记（toast、面板动画、数值变化）」时才重画。
    // 之前不管有没有变化都每 1/30s 重绘整块 UI 并上传约 10MB 纹理 —— 这是真机卡顿的主因（模拟器桌面 GPU 感觉不到）。
    uiAcc += dt; const uiStep = uiActive ? 0 : 1 / 30;
    const frozen = !Game.modal && Game.cur && Game.cur.frozen;
    const live = (!Game.modal && Game.mode !== 'menu' && !frozen) || (UI.modalAnimating && UI.modalAnimating());   // 游戏内 HUD 有倒计时/横幅/收线条等持续动画；弹窗入场动效期间也要逐帧重绘
    let redrew = false;
    if (uiAcc >= uiStep && (uiActive || live || UI.isDirty())) {
      const step = Math.min(uiAcc, .1); uiAcc = 0; UI.begin();
      const cv = UI.canvas;   // 弹窗打开且底图尺寸/弹窗未变：直接贴上缓存底图，跳过主界面重绘
      if (Game.modal && bg && bg.width === cv.width && bg.height === cv.height && bgKey === Game.modal) {
        const g = UI.ctx; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.restore();
      } else {
        if (Game.mode === 'menu') Screens.menu.draw(step); else Game.cur.draw(step);
        if (Game.modal) { snapBg(); bgKey = Game.modal; }
      }
      if (!Game.modal) bgKey = '';
      if (UI.tickModal) UI.tickModal(Game.modal, step);
      if (Game.modal === 'tutorial' && typeof Tutorial !== 'undefined') Tutorial.drawIntro(step);
      else if (Game.modal) Screens[Game.modal].draw(step);
      if (!Game.modal && Game.mode !== 'menu' && typeof Tutorial !== 'undefined' && Tutorial.guideActive()) Tutorial.drawGuide(step);
      if (typeof Tutorial !== 'undefined' && Tutorial.tipActive()) Tutorial.drawTip(step);
      UI.end(); redrew = true;
    } else if (!uiActive && !live && !UI.isDirty()) uiAcc = 0;
    // 贴图层：只在位图换了（卡片聚焦态切换 / 新 toast）时才上传纹理，拖动时零上传
    const sps = UI.sprites ? UI.sprites() : null;
    let nLow = 0, nTop = 0;
    if (sps) for (let i = 0; i < sps.length; i++) {
      const s = sps[i], p = s.top ? SP_TOP[nTop++] : SP_LOW[nLow++];
      if (!p) continue;
      if (p.cv !== s.cv) {
        if (p.cv && (p.cv.width !== s.cv.width || p.cv.height !== s.cv.height)) p.t.dispose();
        p.cv = s.cv; p.t.image = s.cv; p.t.needsUpdate = true;
      }
      p.q.visible = true; p.m.uniforms.alpha.value = s.a;
      p.q.scale.set(s.w / UI.W * 2, s.h / UI.H * 2, 1);
      p.q.position.set((s.x + s.w / 2) / UI.W * 2 - 1, 1 - (s.y + s.h / 2) / UI.H * 2, -0.5);
    }
    for (let i = nLow; i < SP_LOW.length; i++) SP_LOW[i].q.visible = false;
    for (let i = nTop; i < SP_TOP.length; i++) SP_TOP[i].q.visible = false;
    // 好友榜：把开放数据域的 sharedCanvas 作为纹理叠加到面板区域。
    // 只在 UI 重绘 / 开放数据域真正重绘后上传；另外每 0.5s 兜底一次（覆盖头像异步加载这类主域感知不到的变化）。
    const ov = UI.getShared ? UI.getShared() : null;
    const q = ov && UI.sharedQuad ? UI.sharedQuad() : null;
    if (q) {
      const sd = typeof Rank !== 'undefined' && Rank.sharedDirty && Rank.sharedDirty();
      if (sharedTex.image !== ov.cv || redrew || sd || now - sharedAt > 500) {
        sharedTex.image = ov.cv; sharedTex.needsUpdate = true; sharedAt = now;
        if (sd && typeof Rank !== 'undefined' && Rank.clearSharedDirty) Rank.clearSharedDirty();
      }
      sharedQuad.visible = true;
      // 整块画布按真实宽高比换算高度并垂直居中；v0/v1 只显示开放数据域真正画了内容的那一条，
      // 画布上下留黑的部分不显示 —— 列表既不变形也不会被裁掉半行。
      sharedQuad.scale.set(q.w / UI.W, q.h / UI.H, 1);
      sharedQuad.position.set((q.x + q.w / 2) / UI.W * 2 - 1, 1 - (q.y + q.h / 2) / UI.H * 2, -0.5);
      sharedMat.uniforms.clipV.value.set(q.v0, q.v1);
    } else sharedQuad.visible = false;
    // 沧海寻墟片头：原生视频层盖在画布上方，3D 场景继续渲染只会和视频解码抢 GPU，这里直接跳过
    const cine = Game.mode === 'C' && Game.cur && !!Game.cur.movie;
    if (!cine) Game.post.render(scn, cm, t, frozen || (!!Game.modal && blur > .8));
    // UI 用直通着色器叠在最上层（材质里不做色调映射/色彩空间转换），autoClear 关掉以免盖掉 3D
    renderer.autoClear = false; renderer.render(uiScene, uiCam); renderer.autoClear = true;
    Gfx.frame();
    // 帧耗时自适应：先降分辨率（scale 下限 .7），已经到底还超帧就降一档画质（新环节随之关掉），帧率富余再把分辨率升回来
    fAcc += raw; fN++; if (fAcc > 1.5) { const ms = fAcc / fN * 1000; fAcc = 0; fN = 0; if (Game.t > 5 && !Game.post.P.direct) { if (ms > 34 && Game.scale > .7) { Game.scale *= .88; Game.resize(true); slowRun = 0; } else if (ms > 34 && Gfx.q() > 0) { if (++slowRun >= 2) { slowRun = 0; Gfx.setQ(Gfx.q() - 1); UI.pushToast('已自动降低画质：' + Gfx.name(), UI.C.dim); } } else if (ms < 22 && Game.scale < 1) { Game.scale = Math.min(1, Game.scale * 1.08); Game.resize(true); slowRun = 0; } else slowRun = 0; } }
  }
  Platform.raf(loadTick);
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Game = Game;
