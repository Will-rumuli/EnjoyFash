'use strict';
// sea.js — main-menu backdrop: tropical sea at golden-morning light. A palm island with a sand beach on the left, distant rocky
// mountains on the right, cumulus drifting over a glittering turquoise ocean, and a boat bow with a fishing rod in the foreground.
const Sea = (() => {
  const V3 = THREE.Vector3, lerp = PG.lerp, clamp = PG.clamp, sm = PG.sm;
  const woodTex = () => { const c = Platform.createCanvas(256, 256), g = c.getContext('2d'), R = PG.rng(21); g.fillStyle = '#8c633a'; g.fillRect(0, 0, 256, 256); for (let p = 0; p < 8; p++) { g.fillStyle = `rgba(${30 + R() * 40},${18 + R() * 20},8,.12)`; g.fillRect(0, p * 32, 256, 32); g.fillStyle = 'rgba(20,10,4,.7)'; g.fillRect(0, p * 32, 256, 2); }
    for (let i = 0; i < 300; i++) { const y = R() * 256; g.strokeStyle = R() < .5 ? 'rgba(30,16,6,.22)' : 'rgba(240,200,150,.1)'; g.lineWidth = .5 + R() * 1.5; g.beginPath(); g.moveTo(R() * 60, y); g.lineTo(100 + R() * 156, y + R() * 2 - 1); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const glowTex = () => { const c = Platform.createCanvas(256, 256), g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 20, 128, 128, 128); gr.addColorStop(0, 'rgba(110,235,215,0)'); gr.addColorStop(.55, 'rgba(110,235,215,.0)'); gr.addColorStop(.72, 'rgba(120,240,222,.5)'); gr.addColorStop(.9, 'rgba(70,200,225,.22)'); gr.addColorStop(1, 'rgba(60,190,230,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

  function create(renderer) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(54, 16 / 9, .1, 9000);
    const sky = PG.sky(); sky.U.uCloud.value = .33; scene.add(sky.mesh);
    const water = PG.water(7000, 240, 1, {}); water.U.uShallow.value.setRGB(.12, .56, .70); water.U.uDeep.value.setRGB(.03, .26, .50); water.U.uAmp.value = .55; water.U.uFogD.value = .0008; scene.add(water.mesh);
    const sun = new THREE.DirectionalLight(0xfff0dc, 3.1); scene.add(sun, sun.target); const hemi = new THREE.HemisphereLight(0xa6c8f0, 0x6a6a50, .85); scene.add(hemi); scene.fog = new THREE.FogExp2(0x9ac2e6, .0006);
    const env = Env.bind({ sky, waters: [water], sun, hemi, scene, renderer, fogDen: .0006 }); env.set(.5, .03, .0, 0);
    // 太阳光晕：一张朝向相机的加色 sprite（alpha 不写回，颜色混合用 SrcAlpha/One），低角度的朝阳才有一圈暖晕
    const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: Util.glowTex(), color: 0xfff0d0, transparent: true, depthWrite: false, fog: false, opacity: .4, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); sunGlow.scale.setScalar(1500); scene.add(sunGlow);

    // ---- island (left): heightfield with sand beach, wet edge, grass interior ----
    const IC = { x: -46, z: -58, rx: 52, rz: 30 };
    const hAt = (x, z) => { const dx = (x - IC.x) / IC.rx, dz = (z - IC.z) / IC.rz, d = Math.sqrt(dx * dx + dz * dz) * (1 + .18 * (PG.fbm(x * .05, z * .05, 3, 3) - .5)); const base = Math.max(0, 1 - d); return (Math.pow(base, .8) * 9.5 + (PG.fbm(x * .09, z * .09, 5, 4) - .5) * 3 * base) - 2.2 + (base > 0 ? 0 : -1.5 * d); };
    { const NX = 150, NZ = 100, X0 = IC.x - IC.rx * 1.15, X1 = IC.x + IC.rx * 1.15, Z0 = IC.z - IC.rz * 1.25, Z1 = IC.z + IC.rz * 1.25, pos = [], col = [], idx = [];
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = lerp(X0, X1, i / NX), z = lerp(Z0, Z1, j / NZ), h = hAt(x, z); pos.push(x, h, z);
        const n = PG.noise3(x * .4, z * .4, 2), n2 = PG.noise3(x * .06, z * .06, 6), sand = [.86, .72, .5], wet = [.5, .41, .28], grass = [.16 + .08 * n, .34 + .1 * n, .09], dry = [.5, .42, .28], jungle = [.07, .2 + .06 * n2, .05];
        let c; if (h < .1) c = wet.map((v, k) => lerp(v, sand[k], sm(-.5, .1, h))); else if (h < 1.6) c = sand.map((v, k) => lerp(v, dry[k], sm(.5, 1.6, h) * .5)); else if (h < 3.2) c = dry.map((v, k) => lerp(lerp(v, grass[k], sm(1.2, 2.6, h)), jungle[k], 0)); else c = grass.map((v, k) => lerp(v, jungle[k], sm(2.6, 5, h)));
        if (h >= 1.6 && h < 3.2) c = [lerp(c[0], grass[0], sm(1.4, 2.8, h)), lerp(c[1], grass[1], sm(1.4, 2.8, h)), lerp(c[2], grass[2], sm(1.4, 2.8, h))];
        col.push(c[0] * (.85 + .3 * n), c[1] * (.85 + .3 * n), c[2] * (.85 + .3 * n)); }
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96 })); scene.add(m);
      // turquoise shallows glowing around the island
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(IC.rx * 3.4, IC.rz * 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, fog: false })); sh.position.set(IC.x, .04, IC.z); sh.renderOrder = 1; scene.add(sh); }
    // palms + jungle shrubs
    { const R = PG.rng(31), palmV = Trees.variants('palm', 4, 12, { fronds: 18 }), shrubV = Trees.variants('broadleaf', 3, 55, { cards: 300, cs: 1.5, h: 5, branches: 5 }), palms = [], shrubs = [];
      for (let tries = 0; tries < 400 && (palms.length < 22 || shrubs.length < 60); tries++) { const x = IC.x + (R() - .5) * IC.rx * 1.9, z = IC.z + (R() - .5) * IC.rz * 1.9, h = hAt(x, z);
        if (h > 1.0 && h < 5.5 && palms.length < 22 && R() < .5) palms.push({ x, y: h - .15, z, s: 1.7 + R() * 1.1, ry: R() * 6 }); else if (h > 1.8 && shrubs.length < 60 && R() < .5) shrubs.push({ x, y: h - .2, z, s: .5 + R() * .7, ry: R() * 6 }); }
      Gfx.setHf(null); Trees.forest(scene, palmV, palms); Trees.forest(scene, shrubV, shrubs); }   // 海岛没有高度场：清掉上一个钓场留下的那份，免得树被别人的地形遮暗
    // ---- distant mountains (right) + a far islet ----
    function peak(cx, cz, R_, H, seed, tint) { const NX = 110, NZ = 70, pos = [], col = [], idx = [];
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = cx + (i / NX - .5) * R_ * 2.4, z = cz + (j / NZ - .5) * R_ * 1.6, d = Math.hypot((x - cx) / R_, (z - cz) / (R_ * .62)), b = Math.max(0, 1 - d), r = PG.fbm(x * .012 + seed, z * .012, 3, 5), rid = 1 - Math.abs(2 * PG.noise3(x * .02 + seed, z * .02, 7) - 1), h = Math.pow(b, 1.15) * H * (.5 + 1.1 * r + .5 * rid * b) - 3; pos.push(x, h, z);
        const slope = clamp(h / H), rock = [.44, .4, .36], green = [.14, .28, .12], k = .85 + .3 * PG.noise3(x * .05, z * .05, 1), mix = sm(.12, .5, slope), c = [lerp(green[0], rock[0], mix) * k, lerp(green[1], rock[1], mix) * k, lerp(green[2], rock[2], mix) * k]; col.push(c[0] * tint[0], c[1] * tint[1], c[2] * tint[2]); }
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))); }
    peak(190, -420, 150, 135, 1, [1.05, 1.08, 1.18]); peak(300, -520, 120, 90, 7, [1.1, 1.12, 1.22]); peak(-210, -560, 160, 60, 4, [1.1, 1.14, 1.25]);

    // ---- foreground: boat bow + carbon rod + line ----
    const boat = new THREE.Group(); scene.add(boat);
    { const wt = woodTex(); wt.repeat.set(.9, .9); const outer = new THREE.Shape(), inner = new THREE.Shape(); outer.moveTo(0, -2.4); outer.quadraticCurveTo(1.35, -1.0, 1.55, .9); outer.lineTo(-1.55, .9); outer.quadraticCurveTo(-1.35, -1.0, 0, -2.4); inner.moveTo(0, -2.2); inner.quadraticCurveTo(1.18, -.95, 1.38, .9); inner.lineTo(-1.38, .9); inner.quadraticCurveTo(-1.18, -.95, 0, -2.2);
      const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: .6, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ map: wt, roughness: .72, color: 0xd8b890 })); hull.rotation.x = Math.PI / 2; hull.position.y = .3; boat.add(hull);
      const deck = new THREE.Mesh(new THREE.ExtrudeGeometry(inner, { depth: .04, bevelEnabled: false }), new THREE.MeshStandardMaterial({ map: wt, roughness: .8, color: 0xb8956a })); deck.rotation.x = Math.PI / 2; deck.position.y = .06; boat.add(deck);
      const gun = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: .09, bevelEnabled: false }), new THREE.MeshStandardMaterial({ map: wt, roughness: .6, color: 0xe6c898 })); gun.rotation.x = Math.PI / 2; gun.position.y = .4; gun.scale.set(1, 1, 1); boat.add(gun);
      const cleat = new THREE.Mesh(new THREE.BoxGeometry(.3, .08, .09), new THREE.MeshStandardMaterial({ color: 0xcfd6db, metalness: 1, roughness: .3 })); cleat.position.set(0, .46, -1.9); boat.add(cleat); boat.position.set(.75, .18, .1); }
    const rod = Rod.build('carbon'), line = PG.ribbon(28, .012, 0xe8f2f6, .8); scene.add(rod.group, line);
    const rbase = new V3(1.12, .9, -.32), rdir = new V3(-.3, .78, -.55), tip = new V3(), pts = [];
    // ---- jumping fish ----
    const jumps = [], splash = PG.spray({ n: 400, spread: .9, speed: 4, life: 1.1, gravity: 9, size: .028, len: .12, drag: .5, color0: new THREE.Color(1, 1, 1), color1: new THREE.Color(.7, .9, 1), box: new V3(.4, .1, .4), fog: .0012 }); scene.add(splash.points);
    function jump(t) { const id = ['bass', 'silver', 'koi', 'crucian'][Math.floor(Math.random() * 4)], inst = Fish3D.create(id), x = -4 + (Math.random() - .5) * 18, z = -22 - Math.random() * 16; inst.group.scale.setScalar(1.1 + Math.random() * .5); scene.add(inst.group); jumps.push({ inst, t0: t, x, z, dir: Math.random() < .5 ? 1 : -1 }); water.spawn(x, z, t, 1); }
    function updJumps(t) { for (let i = jumps.length - 1; i >= 0; i--) { const j = jumps[i], a = t - j.t0, D = 1.5; if (a > D) { scene.remove(j.inst.group); jumps.splice(i, 1); water.spawn(j.x + j.dir * 3.2, j.z, t, 1.4); splash.burst(t, j.x + j.dir * 3.2, .1, j.z); Sfx.play('splash', { gain: .22, send: .5 }); continue; } const u = a / D, y = 4 * 1.7 * u * (1 - u) - .15, vy = 4 * 1.7 * (1 - 2 * u), ang = Math.atan2(vy, 2.1); j.inst.group.position.set(j.x + j.dir * 3.2 * u, y, j.z); j.inst.group.rotation.set(0, j.dir > 0 ? 0 : Math.PI, j.dir > 0 ? ang * .8 : -ang * .8); Fish3D.update(j.inst, t, .3); } }

    const api = { scene, camera, sky, water, jump, exposure: .96, env,
      update(t, dt) {
        sky.U.uTime.value = t; water.update(t); env.set(.5, .03, .0, t); updJumps(t); splash.update(t, renderer.domElement.height);
        sunGlow.position.copy(camera.position).addScaledVector(Gfx.U.uSun.value, 4000); sunGlow.material.color.copy(Gfx.U.uSunC.value);
        const sw = Math.sin(t * .8), sw2 = Math.sin(t * .53 + 1);
        boat.position.y = .18 + sw * .035; boat.rotation.set(sw2 * .012, 0, sw * .012);
        camera.position.set(Math.sin(t * .09) * .25, 1.72 + sw * .035, 0); camera.lookAt(-6 + Math.sin(t * .06) * 1.5, 1.7 + sw2 * .05, -40); camera.rotation.z += sw * .003;
        rod.layout(rbase.clone().add(new V3(0, sw * .035, 0)), rdir, .22 + Math.sin(t * 1.4) * .018, 0, .62); rod.tip(tip);
        pts.length = 0; const end = new V3(-9, .03, -26); for (let i = 0; i < 28; i++) { const u = i / 27; pts.push(new V3(lerp(tip.x, end.x, u), lerp(tip.y, end.y, u) - Math.sin(u * Math.PI) * .9 * (1 - u * .5) * 0 - (1 - (1 - u) * (1 - u)) * .0 + Math.sin(u * Math.PI) * .6, lerp(tip.z, end.z, u))); }
        line.userData.set(pts, camera); },
      resize(w, h) { camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.tan(27 * Math.PI / 180) * Math.max(1, (16 / 9) / (w / h))) * 180 / Math.PI; camera.updateProjectionMatrix(); } };
    return api;
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Sea = Sea;
