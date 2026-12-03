'use strict';
// main.js — boot, state machine (menu / 摸鱼 / 垂钓 + modals), HDR post-processed render loop, adaptive resolution.
const Game = {
  mode: 'menu', modal: null, run: null, renderer: null, lake: null, post: null, modes: {}, posters: {}, t: 0, scale: 1, cur: null,
  open(key, arg) { if (key === 'shop' && arg != null) Screens.SH.tab = arg; this.modal = key; UI.dirty(); },
  close() { this.modal = null; UI.dirty(); },
  start(id, scene) {
    if (id === 'B' && !scene) { this.open('scenes'); return; }
    const cost = id === 'A' ? Data.CFG.costA : Data.CFG.costB;
    if (!this.modes[id]) { UI.pushToast('该玩法暂未开放', UI.C.dim); return; }
    if (!Save.spendEnergy(cost)) { UI.pushToast('体力不足，可在商城补充', UI.C.bad); Sfx.play('fail'); return; }
    this.run = { mode: id, scene: id === 'B' ? scene : 'lake', caught: {}, mice: 0, bait: id === 'A' ? Save.useBait() : null, hourglass: id === 'A' && Save.d.items.hourglass > 0 };
    if (this.run.hourglass) Save.d.items.hourglass--; Save.commit();
    this.setMode(id);
  },
  setMode(m) { if (this.cur && this.cur.exit) this.cur.exit(); this.mode = m; this.modal = null; this.cur = m === 'menu' ? null : this.modes[m]; if (this.cur) this.cur.enter(this.run); this.resize(); UI.dirty(); },
  endRun() { const r = this.run; const n = Object.values(r.caught).reduce((a, b) => a + b, 0); r.newBest = n > (Save.d.best[r.mode] || 0); if (r.newBest) Save.d.best[r.mode] = n; if (typeof Quests !== 'undefined') Quests.event('run', { mode: r.mode, n, title: r.title, scene: r.scene, mice: r.mice, cleared: !!r.cleared }); this.modal = 'result'; Sfx.play(n ? 'rare' : 'fail'); UI.dirty(); },
  finishRun(again) { const r = this.run; for (const id in r.caught) for (let i = 0; i < r.caught[id]; i++) Save.addFish(id, 1); Save.commit(); this.modal = null; if (again) { this.setMode('menu'); this.start(r.mode, r.scene); } else this.setMode('menu'); },
  // card art for the location picker: a real render of the scene from the angler's seat (built on first use)
  scenePoster(id) { if (this.posters['S_' + id]) return this.posters['S_' + id]; const lake = this.lake, P = this.post, cam = new THREE.PerspectiveCamera(48, 224 / 300, .1, 6000); lake.setTod(id === 'marsh' ? .12 : id === 'reservoir' ? .62 : .42); lake.setWeather(id === 'marsh' ? .3 : 0, .12, 0, id === 'marsh' ? .5 : 0); lake.setScene(id); lake.update(2.4); if (id === 'lake') { cam.fov = 60; cam.position.set(3.2, 1.1, 1.2); cam.lookAt(-.4, .55, 10); } else { cam.position.set(0, lake.groundY + 1.35, 7.4); cam.lookAt(0, id === 'reservoir' ? 1.6 : 1.4, -30); } cam.updateProjectionMatrix(); const c = P.snapshot(lake.scene, cam, 448, 600, 1.0); lake.setScene('lake'); lake.bank.visible = false; lake.setTod(.5); lake.setWeather(0, .12, 0, 0); return this.posters['S_' + id] = c; },
  resize() { const s = Platform.screen(), r = this.renderer; r.setPixelRatio(Math.min(s.dpr, 2) * this.scale); r.setSize(s.w, s.h, !Platform.isWx); const v = new THREE.Vector2(); r.getDrawingBufferSize(v); this.post.resize(v.x, v.y, this.scale < .75 ? 0 : 4); UI.resize(s); this.lake.resize(s.w, s.h); this.sea && this.sea.resize(s.w, s.h); for (const k in this.modes) this.modes[k].resize && this.modes[k].resize(s.w, s.h); }
};

(function boot() {
  const canvas = Platform.mainCanvas(), s = Platform.screen();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); Game.renderer = renderer; renderer.setClearColor(0x0b1a2a, 1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  Game.post = Post.create(renderer); UI.init(s); Items3D.init(renderer); Game.lake = Lake.create(renderer); Game.sea = Sea.create(renderer);
  if (typeof ModeA !== 'undefined') Game.modes.A = ModeA.create(renderer); if (typeof ModeB !== 'undefined') Game.modes.B = ModeB.create(renderer, Game.lake);
  const uiScene = new THREE.Scene(), uiCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), uiMat = new THREE.MeshBasicMaterial({ map: UI.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  uiScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), uiMat));
  Platform.onResize(() => Game.resize()); for (const f of Data.FISH) Fish3D.thumb(renderer, f.id, 192); Items3D.names().forEach(n => Items3D.thumb(n, 192));
  Platform.onTouch({
    down(id, x, y) { Sfx.start(); if (!UI.down(id, x, y) && Game.cur && Game.cur.pointer) Game.cur.pointer('down', id, x, y); },
    move(id, x, y) { UI.move(id, x, y); if (Game.cur && Game.cur.pointer) Game.cur.pointer('move', id, x, y); },
    up(id, x, y) { UI.up(id, x, y); if (Game.cur && Game.cur.pointer) Game.cur.pointer('up', id, x, y); }
  });
  Game.resize(); Sfx.setEnabled(Save.d.sound);
  const lake = Game.lake;

  // ---- poster art for the menu cards: real renders of the game scenes ----
  (function posters() {
    const PW = 580, PH = 836, tmpCam = new THREE.PerspectiveCamera(40, PW / PH, .1, 3000), P = Game.post;
    const shot = (scene, c, exp) => { c.aspect = PW / PH; c.updateProjectionMatrix(); return P.snapshot(scene, c, PW, PH, exp); };
    try {
      if (Game.modes.A) { const sc = Game.modes.A.poster(); Game.posters.A = shot(sc, Game.modes.A.camera, 1.25); }
      lake.setTod(.5); lake.setWeather(0, .15, 0, 0); lake.bank.visible = true; lake.update(1.3); tmpCam.fov = 58; tmpCam.position.set(3.2, 1.1, 1.2); tmpCam.lookAt(-.4, .55, 10); Game.posters.B = shot(lake.scene, tmpCam, 1.0); lake.bank.visible = false;
      const sea = Game.sea; sea.update(3, .016); Game.posters.C = shot(sea.scene, sea.camera, 1.0);
      sea.update(7, .016); sea.camera.position.x += 6; Game.posters.D = shot(sea.scene, sea.camera, 1.0); sea.camera.position.x -= 6;
    } catch (e) { console.warn('poster failed', e); }
    lake.setTod(.5); lake.setWeather(0, .12, 0, 0);
  })();

  let last = Platform.now(), uiAcc = 0, fAcc = 0, fN = 0, jumpAt = 2, secT = 0, blur = 0; const P = Game.post.P;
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
    uiAcc += dt; if (uiAcc > 1 / 30 || UI.isDirty()) { const step = uiAcc; uiAcc = 0; UI.begin(); if (Game.mode === 'menu') Screens.menu.draw(step); else Game.cur.draw(step); if (Game.modal) Screens[Game.modal].draw(step); UI.drawToasts(step); UI.end(); }
    Game.post.render(scn, cm, t); renderer.autoClear = false; renderer.render(uiScene, uiCam); renderer.autoClear = true;
    fAcc += raw; fN++; if (fAcc > 1.5) { const ms = fAcc / fN * 1000; fAcc = 0; fN = 0; if (ms > 26 && Game.scale > .5) { Game.scale *= .86; Game.resize(); } else if (ms < 14 && Game.scale < 1) { Game.scale = Math.min(1, Game.scale * 1.1); Game.resize(); } }
    window.__frames = (window.__frames || 0) + 1; Platform.raf(frame);
  }
  Platform.raf(frame);
  window.Game = Game;
})();
