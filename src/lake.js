'use strict';
// lake.js — the 垂钓 world, reduced to what the demo scene had: a plank dock (platform), sky, a wave-displaced lake and the sun.
// Time of day and weather are driven by env.js. No trees, hills or grass: just light, air and water.
const Lake = (() => {
  const V3 = THREE.Vector3, DECK_Y = .5;
  function plankTex() { const c = Platform.createCanvas(256, 256), g = c.getContext('2d'), R = PG.rng(14); g.fillStyle = '#8a6a44'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) { const y = R() * 256, x = R() * 256, l = 40 + R() * 160; g.strokeStyle = R() < .5 ? `rgba(40,24,10,${.08 + R() * .22})` : `rgba(230,200,150,${.04 + R() * .12})`; g.lineWidth = .6 + R() * 1.8; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * .3, y + R() * 3 - 1.5, x + l * .7, y + R() * 3 - 1.5, x + l, y + R() * 2 - 1); g.stroke(); }
    for (let k = 0; k < 8; k++) { const x = R() * 256, y = R() * 256; g.strokeStyle = 'rgba(40,24,10,.45)'; for (let r = 2; r < 9; r += 2.2) { g.beginPath(); g.ellipse(x, y, r * 2.4, r, 0, 0, 6.3); g.stroke(); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  function create(renderer) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 16 / 9, .1, 6000);
    const sky = PG.sky(); scene.add(sky.mesh);
    const near = PG.water(300, 220, 1), far = PG.water(8000, 2, 0, { uAmp: near.U.uAmp, uRain: near.U.uRain, uTime: near.U.uTime, uRip: near.U.uRip, uDisp: { value: 0 } }); far.mesh.position.y = -.08; scene.add(near.mesh, far.mesh);
    const sun = new THREE.DirectionalLight(0xfff1dc, 3.4); scene.add(sun, sun.target);
    sun.shadow.mapSize.set(2048, 2048); const sc_ = sun.shadow.camera; sc_.left = -14; sc_.right = 14; sc_.top = 14; sc_.bottom = -14; sc_.near = 1; sc_.far = 260; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
    const hemi = new THREE.HemisphereLight(0xa6c8f0, 0x4a4a40, 1.0); scene.add(hemi);
    scene.fog = new THREE.FogExp2(0x80a6cc, .0012);
    const envOpts = { sky, waters: [near, far], sun, hemi, scene, renderer }, env = Env.bind(envOpts);

    // ---- dock: planked deck on stringers and pilings ----
    const bank = new THREE.Group(); scene.add(bank);
    { const wt = plankTex(), N = 24, pw = .27, depth = .09, len = 8.6, z0 = 6.0;
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(len, depth, pw), new THREE.MeshStandardMaterial({ map: wt, roughness: .86, color: 0xffffff }), N), m4 = new THREE.Matrix4(), c = new THREE.Color(), R = PG.rng(8); im.receiveShadow = im.castShadow = true;
      for (let i = 0; i < N; i++) { const sh = .75 + R() * .4; m4.makeTranslation((R() - .5) * .06, DECK_Y - depth / 2, z0 + i * (pw + .018)); im.setMatrixAt(i, m4); c.setRGB(sh, sh * (.95 + R() * .08), sh * (.9 + R() * .1)); im.setColorAt(i, c); } bank.add(im);
      const wood = new THREE.MeshStandardMaterial({ map: wt, color: 0x6a5238, roughness: .9 }), lastZ = z0 + N * (pw + .018);
      for (const x of [-3.6, -1.2, 1.2, 3.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.14, .2, lastZ - z0 + .1), wood); b.position.set(x, DECK_Y - depth - .1, (z0 + lastZ) / 2); b.castShadow = true; bank.add(b); }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len + .2, .14, .12), wood); rail.position.set(0, DECK_Y - .04, z0 - .08); bank.add(rail);
      for (const [x, z, h] of [[-4.0, z0 + .1, 1.35], [4.0, z0 + .1, 1.2], [-4.0, lastZ - .1, 1.0], [4.0, lastZ - .1, 1.0]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.11, .13, h + 2.4, 12), new THREE.MeshStandardMaterial({ map: wt, color: 0x4d3b28, roughness: .95 })); p.position.set(x, DECK_Y + h - (h + 2.4) / 2 - .1 + .12, z); p.castShadow = true; bank.add(p);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 6, 0, 6.3, 0, 1.5), new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: .9 })); cap.position.set(x, DECK_Y + h + .02, z); bank.add(cap); }
            }
    bank.visible = false;

    const GU = { uT: { value: 0 } }, W = { storm: 0, wind: .1, rain: 0, fog: 0, tod: .5 };
    const rain = PG.rain(5000); scene.add(rain.mesh);
    // ---- locations: the dock lives in ank; the others are built lazily by scenes.js ----
    const groups = { lake: bank }, obsMap = { lake: [] }, PAL = { lake: { sh: [.02, .15, .15], dp: [.004, .04, .06], fog: .0022, fd: .0010, amp: 1, flow: [0, 0], far: true, g: DECK_Y }, stream: { sh: [.07, .27, .25], dp: [.02, .11, .11], fog: .0032, fd: .0016, amp: .35, flow: [1.5, 0], far: false, g: .42 }, reservoir: { sh: [.03, .15, .17], dp: [.004, .035, .06], fog: .0026, fd: .0012, amp: 1.2, flow: [0, 0], far: true, g: 1.3 }, marsh: { sh: [.09, .14, .06], dp: [.018, .04, .025], fog: .0075, fd: .0042, amp: .3, flow: [0, 0], far: false, g: .5 } };
    const api = { scene, camera, sky, near, far, bank, W, rain, sun, hemi, env, U: GU, DECK_Y, groundY: DECK_Y, obs: [], sceneId: 'lake', ampK: 1, bankH: () => api.groundY, t: 0,
      sceneGroup(id) { return groups[id]; },
      setScene(id) { const P = PAL[id] || PAL.lake; if (!groups[id]) { const r = Scenes.build(id, { plankTex }); groups[id] = r.group; obsMap[id] = r.obs || []; scene.add(r.group); if (Game.fixInstancing) Game.fixInstancing(r.group); } api.obs = obsMap[id] || []; for (const k in groups) groups[k].visible = k === id; api.sceneId = id; api.groundY = P.g; api.ampK = P.amp;
        for (const w of [near, far]) { w.U.uShallow.value.setRGB(P.sh[0], P.sh[1], P.sh[2]); w.U.uDeep.value.setRGB(P.dp[0], P.dp[1], P.dp[2]); w.U.uFlow.value.set(P.flow[0], P.flow[1]); } far.mesh.visible = P.far; envOpts.fogBase = P.fog; envOpts.fogDen = P.fd; sun.castShadow = id === 'lake'; api.setWeather(W.storm, W.wind, W.rain, W.fog); },
      setWeather(storm, wind, rainK, fog) { W.storm = storm; W.wind = wind; W.rain = rainK; W.fog = fog || 0; near.U.uAmp.value = (.3 + 2.3 * wind) * api.ampK; near.U.uRain.value = rainK; },
      setTod(t) { W.tod = t; },
      update(t) { api.t = t; Scenes.update(t); sky.U.uTime.value = t; near.update(t); GU.uT.value = t; const st = env.set(W.tod, W.storm, W.fog, t); api.exposure = st.expo; },
      resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); } };
    api.setWeather(0, .1, 0, 0); return api;
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Lake = Lake;
