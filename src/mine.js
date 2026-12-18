'use strict';
// mine.js — 玩法一「摸鱼」: a photoreal cutaway of a flooded underground cavern. Swinging hook on a winch above ground,
// tap to cast the line down a shaft into dark water, snag fish (or a mouse scurrying across the rock bridge: -5 s). 3 minutes.
const ModeA = (() => {
  const V3 = THREE.Vector3, lerp = PG.lerp, clamp = PG.clamp, SD = PG.SD;
  const Y_WATER = -3.3, PIV = new V3(0, -1.45, .3), LMAX = 40, BRIDGE_Y = -2.55, ZONE_Y = [[-4.1, -5.2], [-5.3, -6.7], [-6.8, -8.2]];
  const lin = (r, g, b) => Util.lin(r, g, b);
  // 时段按真实时钟推算到 0~1（quests.js：清晨 [.2,.35) / 白天 [.35,.65) / 傍晚 [.65,.8) / 夜晚其余），与垂钓模式口径一致
  const realTod = () => { const d = new Date(); return clamp((d.getHours() + d.getMinutes() / 60) / 24, .02, .98); };

  // ---------- procedural textures ----------
  function soilTex() {
    const W = 512, H = 128, c = Platform.createCanvas(W, H), g = c.getContext('2d'), img = g.createImageData(W, H), hg = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, vv = v + (PG.fbm(u * 8, 3, 1, 3) - .5) * .2, n = PG.fbm(u * 60, v * 22, 1, 3), cx = Math.floor(u * 46), cy = Math.floor(v * 11); let peb = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const px = cx + i + .2 + .6 * hash(cx + i, cy + j, 1), py = cy + j + .2 + .6 * hash(cx + i, cy + j, 2), d = Math.hypot(u * 46 - px, (v * 11 - py) * 1.6); const r = .14 + .22 * hash(cx + i, cy + j, 3); if (vv > .25 && d < r) peb = Math.max(peb, 1 - d / r); }
      let col = vv < .3 ? [58, 40, 26] : vv < .62 ? [118, 80, 48] : [100, 92, 82]; if (vv < .05) col = [44, 70, 28]; const k = .7 + .6 * n;
      let r = col[0] * k, gg = col[1] * k, b = col[2] * k; if (peb > 0) { const pc = 110 + 70 * hash(cx, cy, 4); r = lerp(r, pc, .85); gg = lerp(gg, pc * .96, .85); b = lerp(b, pc * .9, .85); }
      const i = (y * W + x) * 4; img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255; hg[y * W + x] = n * .5 + peb * 1.2;
    }
    g.putImageData(img, 0, 0); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping;
    const nd = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const at = (xx, yy) => hg[Math.max(0, Math.min(H - 1, yy)) * W + (xx + W) % W], dx = (at(x + 1, y) - at(x - 1, y)) * 3, dy = (at(x, y + 1) - at(x, y - 1)) * 3, il = 1 / Math.hypot(dx, dy, 1), i = (y * W + x) * 4; nd[i] = (-dx * il * .5 + .5) * 255; nd[i + 1] = (dy * il * .5 + .5) * 255; nd[i + 2] = (il * .5 + .5) * 255; nd[i + 3] = 255; }
    const nm = new THREE.DataTexture(nd, W, H, THREE.RGBAFormat); nm.wrapS = THREE.RepeatWrapping; nm.needsUpdate = true; nm.magFilter = THREE.LinearFilter; nm.minFilter = THREE.LinearFilter; return { map, nm };
  }
  function hash(a, b, c) { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function woodTex() { const c = Platform.createCanvas(128, 128), g = c.getContext('2d'), R = PG.rng(4); g.fillStyle = '#6b4a2c'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${R() < .5 ? '30,18,8' : '150,110,70'},${.1 + R() * .25})`; g.lineWidth = .6 + R() * 1.6; g.beginPath(); const y = R() * 128; g.moveTo(0, y); g.bezierCurveTo(40, y + R() * 6 - 3, 90, y + R() * 6 - 3, 128, y + R() * 4 - 2); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

  function create(renderer) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 16 / 9, .5, 500), R = PG.rng(77);
    const sky = PG.sky({ uSun: { value: new V3(.55, .42, -.5).normalize() } }); scene.add(sky.mesh);
    try { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), sky.mesh.material)); scene.environment = pm.fromScene(es, 0, .1, 100).texture; scene.environmentIntensity = .35; pm.dispose(); } catch (e) { }
    scene.fog = new THREE.FogExp2(0xbfe0f0, .003);   // 换成 FogExp2 才吃得到 atmo 的高度雾补丁；矿井提亮后雾也改成浅色水汽
    // ---- lights ----
    const sun = new THREE.DirectionalLight(0xfff0dc, 3.4); sun.position.set(14, 12, 12); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(0x9fc8d8, 0x3a4a52, 1.4); scene.add(hemi);
    const spot = new THREE.SpotLight(0xdfeeff, 300, 0, .5, .9, 1.6); spot.position.set(0, -1.2, 4); spot.target.position.set(0, -7, 0); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0005; scene.add(spot, spot.target);
    const fill = new THREE.PointLight(0x7fd8e8, 160, 0, 1.8); fill.position.set(0, -6, 6); scene.add(fill);
    const flash = new THREE.PointLight(0xffe0a0, 0, 20, 1.6); scene.add(flash);
    // 聚光体积光：一个套住光锥的加色圆锥面，片元里沿视线往里步进 8 次，每次都去查 spot 的阴影贴图（没被岩石挡住才发光）+ 白噪声抖动消掉分层
    const vDir = new V3(0, -7, 0).sub(spot.position).normalize(), vU = { uShadow: { value: null }, uSM: { value: spot.shadow.matrix }, uSP: { value: spot.position }, uSD: { value: vDir }, uCos: { value: Math.cos(.5) }, uT: { value: 0 }, uK: { value: .12 } };
    const vGeo = new THREE.ConeGeometry(Math.tan(.5) * 13, 13, 40, 1, true).translate(0, -6.5, 0).applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), vDir)));   // 顶点在灯的位置，沿光线方向张开
    const vol = new THREE.Mesh(vGeo, new THREE.ShaderMaterial({ uniforms: vU, transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `#include <packing>
        uniform sampler2D uShadow; uniform mat4 uSM; uniform vec3 uSP, uSD; uniform float uCos, uK, uT; varying vec3 vW;
        void main(){ vec3 rd = normalize(vW - cameraPosition); float jit = fract(sin(dot(gl_FragCoord.xy + uT, vec2(12.9898, 78.233))) * 43758.5453), acc = 0.;
          for (int i = 0; i < 8; i++) { vec3 p = vW + rd * (float(i) + jit) * 1.1, lp = p - uSP; float d = length(lp); lp /= max(d, 1e-3);
            float cone = smoothstep(uCos, uCos + .12, dot(lp, uSD));
            if (cone > 0.) { vec4 sc = uSM * vec4(p, 1.); sc.xyz /= sc.w;
              acc += cone * step(sc.z - .002, unpackRGBAToDepth(texture2D(uShadow, sc.xy))) * step(0., sc.x) * step(sc.x, 1.) * step(0., sc.y) * step(sc.y, 1.) / (1. + d * d * .12); } }
          gl_FragColor = vec4(vec3(.78, .9, 1.) * acc * uK * 1.1, 1.); }` }));
    vol.renderOrder = 6; vol.frustumCulled = false; scene.add(vol);

    // ---- earth: soil slab with shaft, grass top ----
    const soil = soilTex(), world = new THREE.Group(); scene.add(world);
    const soilMat = (w) => { const m = new THREE.MeshStandardMaterial({ map: soil.map.clone(), normalMap: soil.nm.clone(), roughness: .95 }); m.map.repeat.set(w / 7, 1); m.normalMap.repeat.set(w / 7, 1); m.map.needsUpdate = m.normalMap.needsUpdate = true; return m; };
    const grassMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.14, .32, .09), roughness: 1 }), darkMat = new THREE.MeshStandardMaterial({ color: 0x3a2c20, roughness: 1 });
    const slab = (x0, x1) => { const w = x1 - x0, m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.5, 8.5), [darkMat, darkMat, grassMat, darkMat, soilMat(w), darkMat]); m.position.set((x0 + x1) / 2, -.75, -2.5); m.receiveShadow = m.castShadow = true; world.add(m); };
    slab(-16, -.62); slab(.62, 16);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, .2), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 1 })); shaft.position.set(0, -.75, -1.6); world.add(shaft);
    // wooden shaft frame + stone collar
    const wt = woodTex(), woodM = new THREE.MeshStandardMaterial({ map: wt, roughness: .8 }); const box = (w, h, d, x, y, z, m = woodM) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; world.add(b); return b; };
    box(.16, 1.5, .5, -.66, -.75, 1.25); box(.16, 1.5, .5, .66, -.75, 1.25); box(1.5, .2, .5, 0, -.12, 1.25); box(1.4, .14, .4, 0, -1.4, 1.25);
    // ---- cavern rock (single SD solid: side cliffs + floor, cut flat at the front plane) ----
    const cliff = (x, y, z) => 9.2 + 1.3 * Math.sin(y * .55 + z * .3) + 1.6 * PG.fbm(y * .45, z * .5, 3, 3) - Math.abs(x);       // <0 inside rock
    const floorD = (x, y, z) => y - (-9.4 + .55 * Math.sin(x * .8) + 1.4 * PG.fbm(x * .35, z * .6, 7, 3) - .8 * Math.max(0, 1 - Math.abs(x) / 9));
    const rockF = SD.bump((x, y, z) => Math.min(cliff(x, y, z), floorD(x, y, z)), .22, 1.9, 3);
    const rockGeo = SD.mesh((x, y, z) => Math.max(rockF(x, y, z), z - 1.6, y + 1.4, -6.4 - z), [-17, -10.8, -6.5, 17, -1.2, 1.7], 150);
    { const p = rockGeo.attributes.position, n = rockGeo.attributes.normal, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = n.getY(i), k = .52 + .85 * PG.fbm(x * 1.4, y * 3.2, z * 1.4, 3), st = .84 + .32 * Math.sin(y * 10 + PG.fbm(x * .3, y, z * .3, 2) * 5);
        // 湿润灰岩 + 洞口/朝上石台的青苔（更接近封面的海蚀洞口质感）
        let c = [.33 * k * st, .31 * k * st, .28 * k * st];
        const up = clamp((ny - .12) * 2.4), moss = clamp((PG.fbm(x * .8, y * 1.6, z * .8, 3) - .32) * 2.4) * up;
        c = [lerp(c[0], .08 * k, moss * .82), lerp(c[1], .19 * k, moss * .82), lerp(c[2], .065 * k, moss * .82)];
        if (y < Y_WATER) { const w = clamp((Y_WATER - y) / 1.4); c = [c[0] * (1 - .46 * w), c[1] * (1 - .22 * w) + .025 * w, c[2] * (1 - .18 * w) + .03 * w]; if (ny > .35) { const al = .55 * w; c = [lerp(c[0], .05 * k, al), lerp(c[1], .17 * k, al), lerp(c[2], .14 * k, al)]; } }
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; } rockGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const rk = Scenes.rockTex('#e2d8cc', 31);   // 灰度裂纹 + 法线；三平面投影，贴水一段再压暗提亮（湿的）
    const rock = new THREE.Mesh(rockGeo, Gfx.tri(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), { map: rk.map, nrm: rk.nrm, scale: .42, dust: .15, wet: [Y_WATER, 1.2] })); rock.castShadow = rock.receiveShadow = true; world.add(rock);
    // back wall (displaced plane) + dark water silt
    { const g = new THREE.PlaneGeometry(44, 18, 170, 70), p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) - 5.5, h = (PG.fbm(x * .3, y * .3, 2, 4) - .5) * 2.2 + (PG.fbm(x * 1.4, y * 1.4, 5, 3) - .5) * .5; p.setXYZ(i, x, y, h); const k = .6 + .8 * PG.fbm(x * 1.2, y * 2.4, 9, 3), wet = clamp((Y_WATER - y) / 2); col[i * 3] = .22 * k * (1 - .5 * wet); col[i * 3 + 1] = .20 * k * (1 - .35 * wet) + .03 * wet; col[i * 3 + 2] = .18 * k * (1 - .3 * wet) + .02 * wet; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, Gfx.tri(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), { map: rk.map, nrm: rk.nrm, scale: .34, dust: .08 })); m.position.z = -6.4; m.receiveShadow = true; world.add(m); }
    // natural stone bridge across the air gap (mice run on top)
    { const f = SD.bump((x, y, z) => { const top = BRIDGE_Y - .1, bot = BRIDGE_Y - .6 + .3 * Math.pow(Math.abs(x) / 10, 2) - .15 * Math.sin(x * .9); return Math.max(y - top, bot - y, Math.abs(z + .85) - .75, Math.abs(x) - 10.2); }, .1, 2.4, 3);
      const g = SD.mesh(f, [-10.5, -3.9, -1.7, 10.5, -2.3, .0], 190), p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = .6 + .8 * PG.fbm(p.getX(i) * 1.6, p.getY(i) * 3, p.getZ(i) * 1.6, 3), up = n.getY(i) > .5; col[i * 3] = (up ? .14 : .24) * k; col[i * 3 + 1] = (up ? .22 : .20) * k; col[i * 3 + 2] = (up ? .10 : .18) * k; } g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, Gfx.tri(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), { map: rk.map, nrm: rk.nrm, scale: .7, dust: .2 })); m.castShadow = m.receiveShadow = true; world.add(m); }
    // ---- 洞顶垂根/藤蔓 + 水底卵石/青苔：补足真实洞穴层次（呼应封面洞口垂植与清水底） ----
    { const rootMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.26, .18, .11).convertSRGBToLinear(), roughness: .95 });
      const vineMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.17, .27, .09).convertSRGBToLinear(), roughness: .85 });
      const leafMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.20, .36, .11).convertSRGBToLinear(), roughness: .8, side: THREE.DoubleSide });
      for (let i = 0; i < 26; i++) {
        const x = (i % 2 ? 1 : -1) * (1.1 + R() * 7.5), z = -1.9 + R() * 2.6, top = -1.34 + R() * .18, len = .7 + R() * 2.4, seg = 5, pts = [];
        for (let j = 0; j <= seg; j++) { const u = j / seg; pts.push(new V3(x + Math.sin(u * 3.2 + i) * .07 * u, top - len * u, z + Math.cos(u * 2.4 + i) * .06 * u)); }
        const root = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, .016 + R() * .024, 5), R() < .45 ? vineMat : rootMat);
        root.castShadow = true; world.add(root);
        for (let j = 1; j <= 3; j++) if (R() < .55) { const lf = new THREE.Mesh(new THREE.SphereGeometry(.07 + R() * .06, 6, 5), leafMat); lf.scale.set(.55, 1.5, .35); lf.position.copy(pts[Math.min(seg, j + 2)]).add(new V3((R() - .5) * .12, (R() - .5) * .15, (R() - .5) * .1)); world.add(lf); }
      }
    }
    { const floorY = (x, z) => -9.4 + .55 * Math.sin(x * .8) + 1.4 * PG.fbm(x * .35, z * .6, 7, 3) - .8 * Math.max(0, 1 - Math.abs(x) / 9);
      const sg = new THREE.IcosahedronGeometry(1, 2); sg.scale(1, .62, 1);
      const sm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.4, .38, .33).convertSRGBToLinear(), roughness: .92 });
      const stones = new THREE.InstancedMesh(sg, sm, Math.round(34 * Gfx.f(.5, 1, 1))), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), cc = new THREE.Color();
      for (let i = 0; i < stones.count; i++) {
        const x = (R() - .5) * 18, z = -3.2 + R() * 4.2, s = .18 + R() * .55;
        mm.compose(new V3(x, floorY(x, z) + s * .2, z), q.setFromEuler(new THREE.Euler(R() * .4, R() * 6.3, R() * .4)), new V3(s * (1 + R() * .6), s, s * (.8 + R() * .5)));
        stones.setMatrixAt(i, mm); const k = .65 + R() * .5; cc.setRGB(k, k * .96, k * .88); stones.setColorAt(i, cc);
      }
      stones.receiveShadow = true; world.add(stones);
      const mg = new THREE.IcosahedronGeometry(1, 1); mg.scale(1, .32, 1);
      const mm2 = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.16, .30, .10).convertSRGBToLinear(), roughness: 1 });
      const moss = new THREE.InstancedMesh(mg, mm2, Math.round(46 * Gfx.f(.5, 1, 1)));
      for (let i = 0; i < moss.count; i++) {
        const x = (R() - .5) * 17, z = -3.1 + R() * 4.2, s = .14 + R() * .34;
        mm.compose(new V3(x, floorY(x, z) + .02, z), q.setFromEuler(new THREE.Euler(0, R() * 6.3, 0)), new V3(s * (1 + R() * .8), s, s));
        moss.setMatrixAt(i, mm);
      }
      world.add(moss);
    }
    // ---- surface world: hills, trees, grass ----
    { const g = new THREE.PlaneGeometry(900, 120, 180, 24), p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), h = 30 + 60 * Math.pow(PG.fbm(x * .006, 3, 1, 4), 1.5) + (y + 60) * .2; p.setXYZ(i, x, Math.max(h * (y + 60) / 120, 0) - 2, -230 - (60 - y) * .4); const k = .5 + .6 * PG.fbm(x * .05, y * .05, 4, 3), hz = clamp(h / 90); col[i * 3] = lerp(.12, .50, hz) * k; col[i * 3 + 1] = lerp(.22, .62, hz) * (.8 + .3 * k); col[i * 3 + 2] = lerp(.10, .78, hz); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))); }
    { Gfx.setHf(null); const vars = Trees.variants('broadleaf', 2, 31, { cards: 500, h: 9 }); [[-12.5, -3, 1.0], [-8.5, -5, .9], [9.5, -3.5, 1.1], [13.5, -2, 1.0], [-15, -5.5, 1.2], [6, -6, .9], [-5.2, -4.4, .66], [2.8, -5.6, .58], [10.8, -5.4, .72], [-11.5, -5.2, .76]].forEach(([x, z, s], i) => { const t = Trees.single(vars[i % 2], s); t.position.set(x, 0, z); t.rotation.y = i; scene.add(t); }); }
    { const blade = new THREE.BufferGeometry(), bp = [], bi = []; for (let i = 0; i <= 3; i++) { const t = i / 3, w = .035 * (1 - t * .85); bp.push(-w, t, 0, w, t, 0); } for (let i = 0; i < 3; i++) { const a = i * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); blade.setIndex(bi); blade.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(.18, .38, .10), side: THREE.DoubleSide, roughness: .9 }), U = { uT: { value: 0 } }; m.onBeforeCompile = sh => { sh.uniforms.uT = U.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec4 ip = instanceMatrix * vec4(0.,0.,0.,1.);\n#else\nvec4 ip = modelMatrix * vec4(0.,0.,0.,1.);\n#endif\ntransformed.x += sin(uT*1.6+ip.x*.8+ip.z)*position.y*position.y*.12;'); }; m.customProgramCacheKey = () => 'g1';
      const N = 5000, im = new THREE.InstancedMesh(blade, m, N), m4 = new THREE.Matrix4(), c = new THREE.Color(); for (let i = 0; i < N; i++) { const x = (R() - .5) * 32, z = -4 + R() * 5.2; if (Math.abs(x) < .9 && z > .3) { m4.identity(); m4.makeScale(0, 0, 0); } else m4.compose(new V3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6.3, 0)), new V3(1, .25 + R() * .45, 1)); im.setMatrixAt(i, m4); c.setRGB(.7 + R() * .6, .8 + R() * .3, .5 + R() * .3); im.setColorAt(i, c); }
      scene.add(im); world._grass = U; }
    // ---- 岸边野花、石块：让地表不只是草地，更有真实河岸野趣 ----
    { const fg = new THREE.SphereGeometry(.035, 6, 4), fm = new THREE.MeshStandardMaterial({ roughness: .8 });
      const im = new THREE.InstancedMesh(fg, fm, 120), m4 = new THREE.Matrix4(), c = new THREE.Color(), cols = [[1, .92, .55], [1, 1, 1], [.95, .72, .8], [.98, .85, .35]];
      for (let i = 0; i < 120; i++) { const x = (R() - .5) * 31, z = -6.4 + R() * 7.4; m4.compose(new V3(x, .045 + R() * .07, z), new THREE.Quaternion(), new V3(1, .72, 1)); im.setMatrixAt(i, m4); const cc = cols[(R() * cols.length) | 0], k = .8 + R() * .35; c.setRGB(cc[0] * k, cc[1] * k, cc[2] * k); im.setColorAt(i, c); }
      scene.add(im); }
    { const rg = new THREE.IcosahedronGeometry(.25, 1), rm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.36, .35, .31).convertSRGBToLinear(), roughness: .95 });
      const im = new THREE.InstancedMesh(rg, rm, 24), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      for (let i = 0; i < 24; i++) { let x = (R() - .5) * 30; const z = -6 + R() * 7; if (Math.abs(x) < 2 && z > -.5) x += 3 * (x >= 0 ? 1 : -1); const s = .3 + R() * .9; m4.compose(new V3(x, .05 + s * .15, z), q.setFromEuler(new THREE.Euler(R() * .3, R() * 6.3, R() * .3)), new V3(s * (1 + R() * .7), s * .6, s)); im.setMatrixAt(i, m4); const k = .75 + R() * .4; im.setColorAt(i, c.setRGB(k, k * .96, k * .88)); }
      im.castShadow = im.receiveShadow = true; scene.add(im); }
    // ---- aquatic plants + stones on the cave floor ----
    { const blade = new THREE.BufferGeometry(), bp = [], bi = []; for (let i = 0; i <= 5; i++) { const t = i / 5, w = .05 * (1 - t * .7); bp.push(-w, t, 0, w, t, 0); } for (let i = 0; i < 5; i++) { const a = i * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); blade.setIndex(bi); blade.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(.10, .34, .14), side: THREE.DoubleSide, roughness: .7 }), U = { uT: { value: 0 } }; m.onBeforeCompile = sh => { sh.uniforms.uT = U.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec4 ip = instanceMatrix * vec4(0.,0.,0.,1.);\n#else\nvec4 ip = modelMatrix * vec4(0.,0.,0.,1.);\n#endif\ntransformed.x += sin(uT*.9+ip.x*.5+position.y*1.5)*position.y*position.y*.18; transformed.z += cos(uT*.7+ip.x)*position.y*position.y*.08;'); }; m.customProgramCacheKey = () => 'weed';
      const N = 900, im = new THREE.InstancedMesh(blade, m, N), m4 = new THREE.Matrix4(), c = new THREE.Color(); for (let i = 0; i < N; i++) { const x = (R() - .5) * 17, z = -3 + R() * 3.8, y = -9.4 + .55 * Math.sin(x * .8) + 1.4 * PG.fbm(x * .35, z * .6, 7, 3) - .8 * Math.max(0, 1 - Math.abs(x) / 9); m4.compose(new V3(x, y - .1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6.3, 0)), new V3(1, .6 + R() * 1.3, 1)); im.setMatrixAt(i, m4); c.setRGB(.5 + R(), .7 + R() * .5, .5 + R() * .4); im.setColorAt(i, c); } scene.add(im); world._weed = U; }
    // ---- winch, well collar, fisherman, basket ----
    const rig = new THREE.Group(); scene.add(rig);
    const ironM = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.16, .17, .18).convertSRGBToLinear(), metalness: .8, roughness: .42 });
    const stoneM = Gfx.tri(new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.72, .69, .62).convertSRGBToLinear(), roughness: .95 }), { map: rk.map, nrm: rk.nrm, scale: 1.5, dust: .25 });
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .7, 24), new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.62, .48, .3).convertSRGBToLinear(), roughness: .9 })); drum.rotation.x = Math.PI / 2; drum.position.set(0, 1.3, .3); rig.add(drum);
    const drumRope = new THREE.Mesh(new THREE.CylinderGeometry(.215, .215, .5, 24), new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.76, .68, .5).convertSRGBToLinear(), roughness: 1 })); drumRope.rotation.x = Math.PI / 2; drumRope.position.copy(drum.position); rig.add(drumRope);
    // 绳索缠绕层次
    for (let i = -2; i <= 2; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.222, .018, 5, 22), new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.66, .58, .42).convertSRGBToLinear(), roughness: 1 })); ring.position.set(0, 1.3, .3 + i * .095); rig.add(ring); }
    const post = (x, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(.13, 1.64, .13), woodM); b.position.set(x, .82, z); b.castShadow = true; rig.add(b); const br = new THREE.Mesh(new THREE.BoxGeometry(.1, .9, .09), woodM); br.position.set(x + (x > 0 ? .25 : -.25), .55, z); br.rotation.z = x > 0 ? .6 : -.6; rig.add(br); const band = new THREE.Mesh(new THREE.BoxGeometry(.16, .07, .16), ironM); band.position.set(x, .95, z); rig.add(band); };
    post(-.5, .1); post(.5, .1); post(-.5, .5); post(.5, .5); const beam = new THREE.Mesh(new THREE.BoxGeometry(1.36, .13, .13), woodM); beam.position.set(0, 1.64, .3); rig.add(beam);
    for (const sx of [-.55, .55]) { const cap = new THREE.Mesh(new THREE.BoxGeometry(.14, .15, .15), ironM); cap.position.set(sx, 1.64, .3); rig.add(cap); }
    const crank = new THREE.Group(); crank.position.set(0, 1.3, .85); const cb = new THREE.Mesh(new THREE.BoxGeometry(.2, .05, .05), ironM); cb.position.x = .1; crank.add(cb); const ch = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, .22, 10), new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.5, .38, .23).convertSRGBToLinear(), roughness: .8 })); ch.rotation.x = Math.PI / 2; ch.position.set(.2, 0, .11); crank.add(ch); rig.add(crank);
    const stone = new THREE.Mesh(new THREE.BoxGeometry(2.1, .28, 1.6), stoneM); stone.position.set(0, .14, .62); stone.receiveShadow = stone.castShadow = true; rig.add(stone);
    for (const sx of [-1, 1]) { const curb = new THREE.Mesh(new THREE.BoxGeometry(.26, .12, 1.5), stoneM); curb.position.set(sx * .94, .34, .62); curb.castShadow = curb.receiveShadow = true; rig.add(curb); }
    // 石台上的木桶、绳盘、提灯（暖光点缀）
    { const bucket = new THREE.Group(); const bm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.34, .30, .24).convertSRGBToLinear(), metalness: .35, roughness: .55, side: THREE.DoubleSide });
      const bk = new THREE.Mesh(new THREE.CylinderGeometry(.15, .125, .26, 18, 1, true), bm), bb = new THREE.Mesh(new THREE.CylinderGeometry(.125, .125, .02, 18), bm); bb.position.y = -.125; bucket.add(bk, bb);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(.148, .012, 6, 20), ironM); hoop.rotation.x = Math.PI / 2; hoop.position.y = .07; bucket.add(hoop);
      const hd = new THREE.Mesh(new THREE.TorusGeometry(.15, .009, 6, 18, Math.PI), ironM); hd.position.y = .13; hd.rotation.y = Math.PI / 2; bucket.add(hd);
      bucket.position.set(.84, .42, .82); bucket.traverse(o => { if (o.isMesh) o.castShadow = true; }); rig.add(bucket); }
    { const rm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.74, .66, .48).convertSRGBToLinear(), roughness: 1 });
      for (let i = 0; i < 3; i++) { const coil = new THREE.Mesh(new THREE.TorusGeometry(.17 - i * .03, .035, 7, 22), rm); coil.rotation.x = Math.PI / 2; coil.position.set(-.80, .315 + i * .06, .76); coil.castShadow = true; rig.add(coil); } }
    const lantern = new THREE.Group(); lantern.position.set(-.82, .39, .18);
    { const lf = new THREE.Mesh(new THREE.CylinderGeometry(.065, .075, .16, 10, 1, true), new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.32, .24, .14).convertSRGBToLinear(), metalness: .5, roughness: .5, side: THREE.DoubleSide })); const lc = new THREE.Mesh(new THREE.SphereGeometry(.044, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffcf80 })); const lt = new THREE.Mesh(new THREE.ConeGeometry(.085, .06, 10), ironM); lt.position.y = .11; const lb = new THREE.Mesh(new THREE.CylinderGeometry(.078, .078, .02, 10), ironM); lb.position.y = -.09; const lh = new THREE.Mesh(new THREE.TorusGeometry(.04, .007, 5, 12, Math.PI), ironM); lh.position.y = .088; lantern.add(lf, lc, lt, lb, lh); rig.add(lantern); }
    const lanternLight = new THREE.PointLight(0xffbf6a, 5, 4.4, 2); lanternLight.position.set(-.78, .52, .34); rig.add(lanternLight);
    // 渔夫：写实比例低模（长裤、旧帆布外套、腰带铜扣、五官胡须、草编斗笠）
    const man = new THREE.Group(); man.position.set(-.18, .28, 1.08); rig.add(man);
    { const mM = (r, g, b, o) => new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color().setRGB(r, g, b).convertSRGBToLinear(), roughness: .86 }, o || {}));
      const pants = mM(.15, .17, .21), boots = mM(.09, .075, .06, { roughness: .65 }), jacket = mM(.29, .32, .17), jacketD = mM(.21, .24, .12), skinM = mM(.74, .52, .40, { roughness: .55 }), hairM = mM(.17, .12, .08, { roughness: .9 }), belt = mM(.11, .075, .045, { roughness: .55 }), brass = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.74, .58, .28).convertSRGBToLinear(), metalness: .7, roughness: .32 });
      for (const z of [-.095, .095]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.068, .54, 5, 12), pants); leg.position.set(0, .52, z); man.add(leg);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.072, .078, .2, 12), boots); shaft.position.set(0, .18, z); man.add(shaft);
        const foot = new THREE.Mesh(new THREE.SphereGeometry(.085, 14, 10), boots); foot.scale.set(1.65, .62, .92); foot.position.set(.06, .06, z); man.add(foot);
      }
      const hip = new THREE.Mesh(new THREE.CylinderGeometry(.185, .18, .22, 18), pants); hip.scale.z = .82; hip.position.set(0, .92, 0); man.add(hip);
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(.195, .205, .54, 20, 2), jacket); torso.scale.z = .76; torso.position.set(0, 1.22, 0); man.add(torso);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(.115, .032, 8, 20), jacketD); collar.rotation.x = Math.PI / 2; collar.position.set(0, 1.475, 0); man.add(collar);
      const placket = new THREE.Mesh(new THREE.BoxGeometry(.022, .44, .05), jacketD); placket.position.set(.165, 1.21, 0); man.add(placket);
      const beltM = new THREE.Mesh(new THREE.CylinderGeometry(.204, .204, .06, 20), belt); beltM.scale.z = .78; beltM.position.set(0, 1.0, 0); man.add(beltM);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(.025, .06, .065), brass); buckle.position.set(.17, 1.0, 0); man.add(buckle);
      for (let i = 0; i < 4; i++) { const btn = new THREE.Mesh(new THREE.SphereGeometry(.015, 8, 6), brass); btn.position.set(.18, 1.12 + i * .075, 0); man.add(btn); }
      for (const z of [-.13, .13]) { const sh = new THREE.Mesh(new THREE.SphereGeometry(.08, 12, 10), jacket); sh.position.set(0, 1.42, z); sh.scale.set(.95, .85, .9); man.add(sh); }
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(.052, .06, .12, 12), skinM); neck.position.set(.01, 1.53, 0); man.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.115, 20, 16), skinM); head.scale.set(.95, 1.07, .92); head.position.set(.02, 1.66, 0); man.add(head);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(.028, 10, 8), skinM); nose.scale.set(1.15, 1, .9); nose.position.set(.128, 1.64, 0); man.add(nose);
      for (const z of [-.042, .042]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.015, 8, 6), hairM); eye.position.set(.105, 1.69, z); man.add(eye); const brow = new THREE.Mesh(new THREE.BoxGeometry(.022, .012, .048), hairM); brow.position.set(.108, 1.722, z); brow.rotation.z = -.1; man.add(brow); }
      for (const z of [-.108, .108]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(.028, 8, 6), skinM); ear.scale.set(.6, 1, .8); ear.position.set(.02, 1.65, z); man.add(ear); }
      const beard = new THREE.Mesh(new THREE.SphereGeometry(.105, 14, 10), hairM); beard.scale.set(.68, .62, .92); beard.position.set(.065, 1.545, 0); man.add(beard);
      const moust = new THREE.Mesh(new THREE.BoxGeometry(.025, .02, .075), hairM); moust.position.set(.118, 1.592, 0); man.add(moust);
      const sc = Platform.createCanvas(64, 64), sg = sc.getContext('2d'); sg.fillStyle = '#c99c54'; sg.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 22; i++) { sg.strokeStyle = i % 2 ? 'rgba(120,80,30,.32)' : 'rgba(255,230,160,.26)'; sg.lineWidth = 1 + (i % 3) * .5; sg.beginPath(); sg.moveTo(i * 3, 0); sg.lineTo(i * 3 + 5, 64); sg.stroke(); }
      for (let j = 0; j < 7; j++) { sg.strokeStyle = 'rgba(90,60,25,.22)'; sg.lineWidth = 1; sg.beginPath(); sg.moveTo(0, j * 10 + 2); sg.lineTo(64, j * 10 + 6); sg.stroke(); }
      const straw = new THREE.CanvasTexture(sc); straw.colorSpace = THREE.SRGBColorSpace; straw.wrapS = straw.wrapT = THREE.RepeatWrapping; straw.repeat.set(4, 2);
      const hat = new THREE.Mesh(PG.lathe([[0, .17], [.07, .15], [.12, .1], [.25, .04], [.37, .005], [.385, -.012], [.365, -.024], [.26, .012], [.115, .082], [0, .12]], 28), new THREE.MeshStandardMaterial({ map: straw, roughness: .96, side: THREE.DoubleSide }));
      hat.position.set(.02, 1.775, 0); hat.rotation.z = -.09; man.add(hat);
      man.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    }
    const jm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.29, .32, .17).convertSRGBToLinear(), roughness: .86 }), skin = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.74, .52, .40).convertSRGBToLinear(), roughness: .55 });
    const arms = [1.21, .95].map(z => { const up = new THREE.Mesh(new THREE.CapsuleGeometry(.058, .24, 4, 10), jm), lo = new THREE.Mesh(new THREE.CapsuleGeometry(.048, .25, 4, 10), jm), hd = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 10), skin); up.castShadow = lo.castShadow = hd.castShadow = true; hd.scale.set(1, .92, 1.12); rig.add(up, lo, hd); return { up, lo, hd, z, sh: new V3() }; });
    const L1 = .36, L2 = .35, tmp = new V3(), tmp2 = new V3(), yAx = new V3(0, 1, 0);
    function limb(mesh, a, b) { mesh.position.copy(a).add(b).multiplyScalar(.5); tmp.subVectors(b, a); mesh.scale.y = tmp.length() / (mesh.geometry.parameters.length + mesh.geometry.parameters.radius * 2); mesh.quaternion.setFromUnitVectors(yAx, tmp.normalize()); }
    function solveArm(A, target) { const S = tmp2.set(man.position.x + .04, man.position.y + 1.42, A.z); A.sh.copy(S); const d = Math.max(.12, Math.min(L1 + L2 - .01, S.distanceTo(target))), a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), dir = target.clone().sub(S).normalize();
      const perp = new V3(dir.y, -dir.x, 0); if (perp.y > 0 || (Math.abs(perp.y) < .2 && perp.x > 0)) perp.negate(); const elbow = S.clone().addScaledVector(dir, Math.cos(a) * L1).addScaledVector(perp, Math.sin(a) * L1); A.hd.position.copy(target); limb(A.up, S, elbow); limb(A.lo, elbow, target); }
    const basket = Util.basket(); basket.scale.setScalar(.9); basket.position.set(-3.5, 0, 1.0); rig.add(basket);
    // ---- water overlay (tint by depth, caustics, light shafts, waterline) ----
    const ovU = { uTime: { value: 0 }, uFlash: { value: 0 } };
    const overlay = new THREE.Mesh(new THREE.PlaneGeometry(40, 9), new THREE.ShaderMaterial({ uniforms: ovU, transparent: true, depthWrite: false, premultipliedAlpha: true,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime, uFlash; varying vec3 vW; ${PG.GLSL_NOISE}
        float caus(vec2 p){ float a = vn(vec3(p * 1.3 + vec2(uTime * .15, 0.), uTime * .25)), b = vn(vec3(p * 2.1 - vec2(0., uTime * .2), uTime * .3 + 4.)); return pow(1. - abs(a + b - 1.), 6.); }
        void main(){ float d = clamp((${Y_WATER.toFixed(2)} - vW.y) / 5.6, 0., 1.); float inWater = step(vW.y, ${Y_WATER.toFixed(2)});
          // 浅水透亮的青绿色到深处墨蓝，接近封面海蚀洞里的清水
          vec3 tint = mix(vec3(.025,.30,.31), vec3(.004,.045,.085), pow(d, .62)); float a = inWater * (.24 + .34 * d);
          float c = caus(vW.xy) * (1. - d) * .62 + caus(vW.xy * 1.7 + 3.) * (1. - d) * .32;
          float shaft = smoothstep(3.0, 0., abs(vW.x + (vW.y + 1.4) * .06 * sin(uTime * .3))) * (.35 + .65 * vn(vec3(vW.x * 1.5, vW.y * .3 - uTime * .2, 2.))) * smoothstep(-9., ${Y_WATER.toFixed(2)}, vW.y);
          vec3 L = vec3(.58, .9, .98) * (c + shaft * .62) * inWater * .24 * (1. + uFlash * 2.5);
          // 水面折射波光：靠近水面的一层细碎高光
          float sp = pow(max(0., vn(vec3(vW.x * 3.6 + uTime * .12, vW.y * 5.4 - uTime * .3, 11.)) - .56) * 1.7, 2.);
          L += vec3(1., .97, .86) * sp * (1. - d) * inWater * .55;
          float line = exp(-pow((vW.y - ${Y_WATER.toFixed(2)} - .015 * sin(vW.x * 3. + uTime * 1.6)) * 55., 2.)); L += vec3(.75, .94, 1.) * line * .6; a = max(a, line * .16);
          gl_FragColor = vec4(tint * a + L, a); }` }));
    overlay.position.set(0, -7.8, 3.2); overlay.scale.set(1, 1, 1); overlay.renderOrder = 4; scene.add(overlay);
    // ---- particles ----
    const splash = PG.spray({ n: 500, spread: .8, speed: 5.5, life: 1.3, gravity: 11, size: .022, len: .1, drag: .6, color0: new THREE.Color(.9, .95, 1), color1: new THREE.Color(.6, .75, .85), box: new V3(.3, .05, .3) });
    const bubbles = PG.particles({ n: 140, origin: new V3(0, -9.2, -.5), dir: new V3(0, 1, 0), spread: .05, speed: 1.4, life: 6, gravity: -.2, size: .05, drag: .1, loop: true, dur: 6, additive: true, color0: new THREE.Color(.35, .5, .55), color1: new THREE.Color(.5, .7, .75), box: new V3(16, .5, 3) });
    const motes = PG.particles({ n: 260, origin: new V3(0, -5.5, 0), dir: new V3(0, 1, 0), spread: 1.5, speed: .14, life: 9, gravity: 0, size: .03, drag: .05, loop: true, dur: 9, additive: true, color0: new THREE.Color(.5, .6, .6), color1: new THREE.Color(.3, .45, .45), box: new V3(15, 4, 4) });
    const dust = PG.particles({ n: 200, origin: new V3(0, 2, 0), dir: new V3(1, .2, 0), spread: .5, speed: .6, life: 8, gravity: 0, size: .035, drag: .05, loop: true, dur: 8, additive: true, color0: new THREE.Color(1, .9, .7), color1: new THREE.Color(.8, .7, .5), box: new V3(18, 4, 4) });
    scene.add(splash.points, bubbles.points, motes.points, dust.points);

    // ---- hook & rope ----
    const hookG = new THREE.Group(), hookG2 = new THREE.Group(); let hookId = '';
    function ensureHook() { const id = Save.d.hook; if (id === hookId) return; hookId = id; for (const G of [hookG, hookG2]) { while (G.children.length) G.remove(G.children[0]); const h = Items3D.hook(id); h.traverse(o => { o.castShadow = true; }); G.add(h); G.scale.setScalar(1.0); } }
    ensureHook();
    scene.add(hookG); hookG2.visible = false; scene.add(hookG2);
    const rope = PG.ribbon(2, .045, 0xcdbf98), rope2 = PG.ribbon(2, .045, 0xcdbf98), rope3 = PG.ribbon(2, .045, 0xcdbf98); scene.add(rope, rope2); rope3.visible = false; scene.add(rope3);
    // ---- 水中道具（发光可拾取，钓上来即生效） ----
    const glowTex = Util.glowTex();
    function makeProp(type) {
      const D = PROPS[type], g = new THREE.Group(), core = new THREE.Group();
      const em = new THREE.MeshStandardMaterial({ color: D.hex, emissive: D.hex, emissiveIntensity: 1.15, roughness: .25, metalness: .35 }),
        trim = new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: D.hex, emissiveIntensity: .55, roughness: .25, metalness: .2 }),
        ring = new THREE.Mesh(new THREE.TorusGeometry(.35, .012, 8, 40), trim), ring2 = new THREE.Mesh(new THREE.TorusGeometry(.35, .008, 8, 40), trim);
      ring.rotation.x = Math.PI / 2; ring2.rotation.set(Math.PI / 2, 0, .65); core.add(ring, ring2);
      if (type === 'spd') {
        // 闪电核：挤出闪电 + 外层线框晶体
        const sh = new THREE.Shape(); sh.moveTo(.07, .27); sh.lineTo(-.14, .01); sh.lineTo(-.02, .01); sh.lineTo(-.07, -.27); sh.lineTo(.15, .03); sh.lineTo(.03, .03); sh.closePath();
        const geo = new THREE.ExtrudeGeometry(sh, { depth: .07, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 1 }); geo.center();
        core.add(new THREE.Mesh(geo, em), new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 0), new THREE.MeshBasicMaterial({ color: D.hex, wireframe: true, transparent: true, opacity: .22 })));
      } else if (type === 'split') {
        // 交叉双钩 + 光环底片
        for (const s of [-1, 1]) { const h = Items3D.hook('iron'); h.scale.setScalar(.42); h.rotation.z = s * .55; h.position.set(s * .1, s * -.03, 0); core.add(h); }
        const disc = new THREE.Mesh(new THREE.CircleGeometry(.28, 26), new THREE.MeshBasicMaterial({ color: D.hex, transparent: true, opacity: .2, side: THREE.DoubleSide })); disc.position.z = -.09; core.add(disc);
      } else {
        // 四叶草护符
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, leaf = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 10), em); leaf.scale.set(1, .7, .45); leaf.position.set(Math.cos(a) * .19, Math.sin(a) * .19, 0); leaf.rotation.z = a + Math.PI / 2; core.add(leaf); }
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(.012, .02, .24, 6), trim); stem.position.set(.04, -.4, 0); stem.rotation.z = .3; core.add(stem);
      }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: D.hex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .5, fog: false })); sp.scale.setScalar(1.6);
      g.add(core, sp); g.userData.core = core; g.userData.gl = sp;
      return g;
    }

    // ---- mouse ----
    const mouseGeo = (() => { const f = SD.SU(.03, SD.ell(0, 0, 0, .19, .1, .09), SD.ell(.2, .02, 0, .09, .07, .065), SD.cone(.26, .0, 0, .34, -.015, 0, .04, .012), SD.ell(.15, .095, .055, .035, .045, .012), SD.ell(.15, .095, -.055, .035, .045, .012)); const g = SD.mesh(f, [-.3, -.13, -.13, .4, .2, .13], 40), p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), c = y > .07 && x < .2 ? lin(.7, .4, .4) : x > .32 ? lin(.8, .45, .45) : y < -.04 ? lin(.5, .45, .4) : lin(.26 * (.8 + .4 * PG.noise3(x * 40, y * 40, 1)), .21, .17); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; })();
    const tailGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(-.17, 0, 0), new V3(-.32, -.02, .02), new V3(-.46, .03, -.03), new V3(-.58, .0, .02)]), 12, .014, 5), mouseMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), tailMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(.8, .5, .5).convertSRGBToLinear(), roughness: .7 });
    function makeMouse() { const g = new THREE.Group(), b = new THREE.Mesh(mouseGeo, mouseMat); b.castShadow = true; g.add(b, new THREE.Mesh(tailGeo, tailMat)); const eyeG = new THREE.SphereGeometry(.016, 8, 6), eyeM = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .1 }), eye = new THREE.Mesh(eyeG, eyeM); for (const s of [-1, 1]) { const e = eye.clone(); e.position.set(.25, .06, s * .05); g.add(e); } g.userData.own = [eyeG, eyeM]; return g; }
    // 移除对象时释放本次新建的资源：鱼实例的材质是每次 create 新建的（Fish3D 的几何与贴图按鱼种共享缓存，不能 dispose）；
    // 老鼠只有眼睛的几何/材质是每只新建的（身体、尾巴的几何与材质是共享的，不能 dispose）
    function dropObj(o, kind) { if (!o) return; if (o.parent) o.parent.remove(o); if (kind === 'fish') o.traverse(c => { if (c.material) c.material.dispose(); }); else { const own = o.userData.own; if (own) { own[0].dispose(); own[1].dispose(); } } }

    // ---- game state ----
    // 两个钩位：s1 常态；s2 只在「双钩」生效并出钩时启用，各自独立咬钩、独立收线
    const slotNew = () => ({ len: .4, hold: null, back: false, done: true });
    // level/conf/kings/caughtAt/lvCleared：无尽摸鱼的分关状态（每关独立计时与鱼群，通关后原地开下一关）
    const S = { fish: [], mice: [], props: [], state: 'idle', hs: 'swing', ang: 0, swingT: 0, time: 180, clock: 0, ph: 0, mouseAt: 6, cd: 0, shake: 0, pen: [], banner: null, paused: false, flying: [], tipPrev: 0, crankA: 0, reelTick: 0, rod: 1, hookR: 1, boost: 1, pw: { spd: 0, split: 0, lucky: 0 }, propAt: 9, toast: null, s1: slotNew(), s2: slotNew(), level: 1, conf: null, kings: 0, caughtAt: 0, cleared: false, hourglass: false };
    const OM = 1.15, OMEGA = 1.55, SPLIT_A = .075;
    // 水中道具：加速（出钩/收线更快）、双钩（下一次出钩分裂两枚钩）、幸运（鱼更大、品质更好）
    const PROPS = {
      spd: { name: '加速', sec: 10, hex: 0x4fe0c0, css: '#4fe0c0', desc: '出钩 / 收线速度 ×1.7' },
      split: { name: '双钩', sec: 10, hex: 0x7fb2ff, css: '#7fb2ff', desc: '下一次出钩分裂为双钩' },
      lucky: { name: '幸运', sec: 10, hex: 0xffc94d, css: '#ffc94d', desc: '鱼更肥，品质判定更高' }
    };
    const zoneFish = z => Data.FISH.filter(f => f.zone === z && !f.excl);
    const KING_POOL = Data.FISH.filter(f => !f.excl && f.rarity >= 2);   // 鱼王从稀有以上鱼种里抽
    function pickSpecies(zone) { const list = zoneFish(zone), ws = list.map(f => f.w * (1 + (S.boost - 1) * f.rarity)); let r = R() * ws.reduce((a, b) => a + b, 0); for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; } return list[0]; }
    function spawnFish(zone, anywhere, king) {
      const sp = king ? KING_POOL[(R() * KING_POOL.length) | 0] : pickSpecies(zone), inst = Fish3D.create(sp.id);
      const len = sp.len * (king ? 1.5 + R() * .25 : .88 + R() * .25), dir = R() < .5 ? 1 : -1, yb = lerp(ZONE_Y[zone][0], ZONE_Y[zone][1], R()), spdMul = S.conf ? S.conf.speed : 1;
      const f = { inst, sp, len, dir, x: anywhere ? (R() - .5) * 16 : -dir * 9.2, yb, y: yb, speed: (.55 + R() * .8) * (1.5 / (len + .6)) * spdMul * (king ? .55 : 1), ph: R() * 6, rot: dir > 0 ? 0 : Math.PI, state: 'swim', z: -1.2 + R() * 1.4, king: !!king };
      inst.group.scale.setScalar(len); scene.add(inst.group);
      // 鱼王脚下挂一圈暖金光晕，远远就能认出来
      if (king) { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc94d, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .4, fog: false })); gl.scale.setScalar(.85); gl.position.y = -.05; inst.group.add(gl); }
      S.fish.push(f); return f;
    }
    function populate(counts) { for (const f of S.fish) dropObj(f.inst.group, 'fish'); S.fish.length = 0; const c = counts || [6, 5, 4]; for (let z = 0; z < 3; z++) for (let i = 0; i < c[z]; i++) spawnFish(z, true); }
    function spawnMouse() { const dir = R() < .5 ? 1 : -1, g = makeMouse(); const m = { g, dir, x: -dir * 10.6, speed: 2.1 + R() * 1.1, state: 'run', ph: R() * 6 }; g.scale.setScalar(1.15); g.rotation.y = dir > 0 ? 0 : Math.PI; scene.add(g); S.mice.push(m); }
    function hookPos(out, ang, len) { return out.set(PIV.x + Math.sin(ang) * len, PIV.y - Math.cos(ang) * len, .3); }
    function spawnProp() {
      const keys = ['spd', 'split', 'lucky'], type = keys[(R() * keys.length) | 0], zone = (R() * 3) | 0;
      const x = (R() - .5) * 13, y = lerp(ZONE_Y[zone][0], ZONE_Y[zone][1], .3 + R() * .45), g = makeProp(type);
      g.position.set(x, y, -.6); scene.add(g);
      S.props.push({ g, type, x, y, z: -.6, ph: R() * 6, t: 0, state: 'swim', slot: 0 });
    }
    // 钩到东西：鱼 / 老鼠 / 道具；slot 0=主钩 1=分钩；命中后该钩开始独立收线
    function grab(tp, slot) {
      const s = slot ? S.s2 : S.s1; if (s.hold) return false;
      for (const f of S.fish) { if (f.state !== 'swim') continue; const hx = f.x + f.dir * f.len * .42, d = Math.hypot(tp.x - hx, (tp.y - .1) - f.y); if (d < .3 * S.hookR + f.len * .2) { f.state = 'hooked'; f.slot = slot; const kg = f.sp.kg; const w = f.king ? +(kg[1] * (1.4 + R() * .5)).toFixed(2) : +(kg[0] + Math.pow(R(), S.pw.lucky > 0 ? .35 : 1) * (kg[1] - kg[0])).toFixed(2); s.hold = { kind: 'fish', f, sp: f.sp, obj: f.inst.group, w: w, len: f.len, king: !!f.king }; s.back = true; Sfx.play(f.king ? 'rare' : 'plop', { send: .3, gain: f.king ? .6 : 1 }); return true; } }
      for (const m of S.mice) { if (m.state !== 'run') continue; const d = Math.hypot(tp.x - m.x, tp.y - (BRIDGE_Y + .2)); if (d < .52 * S.hookR + .12) { m.state = 'hooked'; m.slot = slot; s.hold = { kind: 'mouse', m, obj: m.g, w: .2 }; s.back = true; Sfx.play('squeak', { send: .2 }); return true; } }
      for (const p of S.props) { if (p.state !== 'swim') continue; const d = Math.hypot(tp.x - p.x, tp.y - p.y); if (d < .5 * S.hookR) { p.state = 'hooked'; p.slot = slot; s.hold = { kind: 'prop', p, obj: p.g }; s.back = true; Sfx.play('rare', { gain: .35, send: .3 }); return true; } }
      return false;
    }
    // 收线速度：鱼越大越慢；加速道具和道具本体收得更快
    function retractV(h) {
      const w = h && h.kind === 'fish' ? h.w : 0, ln = h && h.kind === 'fish' ? h.len : 0;
      let v = Math.max(1.1, 6.8 * S.rod / (1 + w * .12 + ln * 1.1));
      if (h && h.king) v = Math.max(.95, v * .6);   // 鱼王：收线明显更慢（有滑钩风险但不至于卡死）
      return v * (S.pw.spd > 0 ? 1.7 : 1) * (h && h.kind === 'prop' ? 1.4 : 1);
    }
    function stepSlot(s, slot, ang, ex, dt) {
      if (s.done) return; const tp = slot ? tip2 : tip;
      if (!s.back) { if (!s.hold) s.len += ex; hookPos(tp, ang, s.len); if (!s.hold) grab(tp, slot); if (!s.hold && (s.len >= LMAX || rockF(tp.x, tp.y, .3) < .04 || rockF(tp.x, tp.y - .75, .3) < .04)) s.back = true; }
      else { s.len -= retractV(s.hold) * dt; hookPos(tp, ang, s.len); if (s.len <= .45) { s.len = .4; const h = s.hold; s.hold = null; s.done = true; deliver(h, tp); } }
    }

    // 无尽摸鱼：关卡越高 —— 鱼更多、游得更快、老鼠更密、时间略增；第 2 关起可能出现鱼王（每 3 关必出）
    function levelConf(lv) {
      const k = lv - 1;
      return {
        time: Math.min(300, Data.CFG.timeA + k * 18),
        fish: [6, 5, 4].map(n => Math.min(11, n + Math.round(k * .9))),
        speed: 1 + Math.min(.55, k * .05),
        mouse: Math.max(2.2, 6.6 - k * .45),
        king: lv >= 2 && (lv % 3 === 0 || R() < .35)
      };
    }
    const runTotal = () => { const c = Game.run && Game.run.caught; let n = 0; for (const k in c) n += c[k] || 0; return n; };
    // 开一关：重置本关鱼群 / 老鼠 / 道具与计时，保留整局的渔获与累计数据
    function beginLevel(lv) {
      const cf = S.conf = levelConf(lv); S.level = lv; S.kings = 0; S.cleared = false;
      S.time = cf.time + (S.hourglass ? 45 : 0);   // 沙漏整局生效：每一关都 +45 秒
      S.state = 'ready'; S.cd = 1.6; S.hs = 'swing'; S.ang = 0; S.swingT = 0; S.paused = false;
      S.pen = []; S.banner = null; S.toast = null; S.shake = 0;
      S.s1 = slotNew(); S.s1.done = false; S.s2 = slotNew();   // s2 默认 done=true（隐藏），只在双钩生效出钩时才出现
      S.pw.spd = S.pw.split = S.pw.lucky = 0; S.propAt = 10 + R() * 5;
      for (const m of S.mice) dropObj(m.g, 'mouse'); S.mice.length = 0;
      for (const p of S.props) dropObj(p.g, 'prop'); S.props.length = 0;
      for (const f of S.flying) dropObj(f.obj, f.kind); S.flying.length = 0;
      populate(cf.fish); if (cf.king) spawnFish(1, true, true);
      S.mouseAt = 3 + R() * 3; S.caughtAt = Game.run ? runTotal() : 0;
      if (Game.run) Game.run.level = lv;
      UI.dirty();
    }
    // 本关清空 = 通关：写入最高关卡并弹出「继续 / 退出」；时间耗尽则直接结算整局
    function finishLevel() {
      S.state = 'levelend'; S.lvCleared = S.level;
      const r = Game.run; if (r) { r.level = S.level; r.levelDone = Math.max(r.levelDone || 0, S.level); }
      if (S.level > (Save.d.bestLv || 0)) Save.d.bestLv = S.level;
      Save.commit(); if (Save.flushNow) Save.flushNow();
      Sfx.play('result'); UI.dirty();
    }
    function reset(run) {
      // 饵不在开局预扣（延后到玩家第一次放线，见 pointer）；但鱼群在 reset 时就固定、中途不会补鱼，
      // 所以稀有度加成必须在这里就确定：按「当前装备且有库存的饵」应用加成
      const bn = Save.bait(); S.rod = Save.rod().power; S.hookR = Save.hook().radius; S.boost = run && bn && (Save.d.baits[bn.id] || 0) > 0 ? bn.boost : 1;
      S.hourglass = !!(run && run.hourglass); S.level = (run && run.level) || 1; S.levelDone = 0; S.clock = 0;
      beginLevel(S.level);
    }
    function deliver(h, from) {
      if (!h) return; const fl = { obj: h.obj, t: 0, kind: h.kind, f: h, from: from.clone() }; S.flying.push(fl);
      if (h.kind === 'fish') {
        const sp = h.sp, king = !!h.king, kg = +(h.w || (sp.kg[0] + sp.kg[1]) / 2 || 1).toFixed(2);
        Game.run.caught[sp.id] = (Game.run.caught[sp.id] || 0) + 1;
        const ql = typeof Quests !== 'undefined' ? Quests.rollQuality(sp, kg, S.pw.lucky > 0 ? 'perfect' : 'late', king) : 0;
        Game.run.log = Game.run.log || []; Game.run.log.push({ id: sp.id, kg: kg, ql: ql, king: king });
        Save.d.seen[sp.id] = true;
        // 鱼王：本关计数 + 整局额外奖励（结算时并入 bonus）
        if (king) { S.kings++; Game.run.kings = (Game.run.kings || 0) + 1; Game.run.bonus = (Game.run.bonus || 0) + Math.round(sp.price * 3); }
        // 摸鱼也是正式玩法：渔获同样计入每日任务、成就、图鉴重量与品质统计
        // 但不上报 scene / wx：摸鱼不是钓场、也没有天气，quests.js 里 `if (p.scene)` / `if (p.wx)` 会把任何真值都记成
        // 「踏遍山水」「风雨无阻」的进度，所以这两个字段留空（排除摸鱼），只上报真实时段 tod
        if (typeof Quests !== 'undefined') Quests.event('catch', { id: sp.id, kg: kg, q: S.pw.lucky > 0 ? 'perfect' : 'late', king: king, tod: realTod(), quality: ql });
        S.banner = { sp, t: 0, king: king };
        if (king) { Sfx.play('rare', { send: .3 }); flash.intensity = 700; UI.pushToast('鱼王入篓！奖励 +' + Math.round(sp.price * 3) + ' 金币', '#cdefff'); }
        else if (sp.rarity >= 2) { Sfx.play('rare', { send: .3 }); flash.intensity = 400; }
        Platform.vibrate(false);
      }
      else if (h.kind === 'mouse') { S.time -= Data.CFG.penaltyMouse; Game.run.mice++; S.pen.push({ t: 0 }); S.shake = .5; Sfx.play('squeak', { send: .2 }); Platform.vibrate(true); }
      else { const D = PROPS[h.p.type]; S.pw[h.p.type] = Math.max(S.pw[h.p.type], D.sec); S.toast = { t: 0, name: D.name, sec: D.sec, css: D.css }; Platform.vibrate(false); }
    }
    const tip = new V3(), tip2 = new V3();
    function update(dt, t) {
      if (S.paused) { dt = 0; } ensureHook(); S.rod = Save.rod().power; S.hookR = Save.hook().radius; S.clock += dt; const c = S.clock;
      Trees.setWind(c, .22); ovU.uTime.value = c; world._grass.uT.value = c; world._weed.uT.value = c; flash.intensity *= Math.exp(-dt * 6); ovU.uFlash.value = flash.intensity / 400; sky.U.uTime.value = c * .5;
      if (S.state === 'ready') { S.cd -= dt; if (S.cd <= 0) S.state = 'play'; }
      else if (S.state === 'play') { S.time -= dt; if (S.time <= 0) { S.time = 0; S.state = 'over'; S.cd = 1.6; Sfx.play('tick'); } }
      else if (S.state === 'over') { S.cd -= dt; if (S.cd <= 0) { if (S.cleared) finishLevel(); else { S.state = 'done'; Game.endRun(); } } }
      const live = S.state === 'play' || S.state === 'ready' || S.state === 'over' || S.state === 'levelend';
      // 道具计时
      S.pw.spd = Math.max(0, S.pw.spd - dt); S.pw.split = Math.max(0, S.pw.split - dt); S.pw.lucky = Math.max(0, S.pw.lucky - dt);
      // hook logic：主钩 / 分钩各自独立伸出、咬钩、收线
      if (S.state === 'play' || S.state === 'ready') {
        if (S.hs === 'swing') { S.swingT += dt; S.ang = OM * Math.sin(OMEGA * S.swingT); S.s1.len = S.s2.len = .4; }
        else {
          const ex = 9.2 * S.rod * (S.pw.spd > 0 ? 1.7 : 1) * dt;
          stepSlot(S.s1, 0, S.ang - SPLIT_A, ex, dt); stepSlot(S.s2, 1, S.ang + SPLIT_A, ex, dt);
          if (S.s1.done && S.s2.done) { S.hs = 'swing'; S.swingT = Math.asin(clamp(S.ang / OM, -1, 1)) / OMEGA; if (typeof Tutorial !== 'undefined') Tutorial.event('A', 'cycle'); }
          else S.hs = (!S.s1.done && !S.s1.back) || (!S.s2.done && !S.s2.back) ? 'extend' : 'retract';
        }
      }
      const a1 = S.ang - SPLIT_A, a2 = S.ang + SPLIT_A;
      hookPos(tip, a1, S.s1.len); hookPos(tip2, a2, S.s2.len);
      // 钩子始终顺着鱼线方向；摆动时带一点滞后的轻晃，收线时被鱼拽得发抖
      hookG.position.copy(tip); hookG.rotation.z = a1 + (S.hs === 'swing' ? Math.sin(c * 1.8) * .035 : S.s1.hold ? Math.sin(c * 10) * .05 : 0);
      const two = !S.s2.done; hookG2.visible = two; rope3.visible = two;
      if (two) { hookG2.position.copy(tip2); hookG2.rotation.z = a2 + (S.hs === 'swing' ? Math.sin(c * 1.8 + 1.3) * .035 : S.s2.hold ? Math.sin(c * 10) * .05 : 0); }
      // 线头系在钩眼上：随钩子一起偏转，不能固定在钩尖正上方
      rope.userData.set([PIV.clone(), new V3(tip.x + Math.sin(a1) * .09, tip.y + Math.cos(a1) * .09, .3)], camera); rope2.userData.set([new V3(0, 1.3, .3), PIV.clone()], camera);
      if (two) rope3.userData.set([PIV.clone(), new V3(tip2.x + Math.sin(a2) * .09, tip2.y + Math.cos(a2) * .09, .3)], camera);
      // splash when crossing the waterline
      if ((S.tipPrev > Y_WATER) !== (tip.y > Y_WATER) && S.s1.len > 1) { splash.burst(c, tip.x, Y_WATER + .02, .3); Sfx.play('splash', { gain: S.hs === 'extend' ? .8 : .5, send: .5 }); } S.tipPrev = tip.y;
      if (S.hs !== 'swing' && Math.max(S.s1.len, S.s2.len) > .6) { S.reelTick -= dt; if (S.reelTick <= 0) { S.reelTick = S.hs === 'extend' ? .06 : .09; Sfx.play('reel', { gain: .5, rate: .9 + Math.random() * .2, send: 0 }); } }
      // crank + arms（加速道具生效时摇得更快）
      const smul = S.pw.spd > 0 ? 1.5 : 1;
      S.crankA += (S.hs === 'extend' ? 12 : S.hs === 'retract' ? -9 : 0) * dt * smul; crank.rotation.z = S.crankA; drum.rotation.y = -S.crankA; drumRope.rotation.y = -S.crankA;
      const hand = new V3(Math.cos(S.crankA) * .2, 1.3 + Math.sin(S.crankA) * .2, .97); solveArm(arms[0], hand); solveArm(arms[1], new V3(-.08 + Math.cos(S.crankA * .5) * .02, 1.38, .98));
      man.position.y = .28 + Math.sin(c * 1.6) * .004;
      lanternLight.intensity = 5 + Math.sin(c * 7.3) * .5 + Math.sin(c * 13.7) * .35;
      // fish
      for (const f of S.fish) {
        const g = f.inst.group;
        if (f.state === 'swim') { f.x += f.dir * f.speed * dt; if (f.x > 9.4) f.dir = -1; else if (f.x < -9.4) f.dir = 1; f.y = f.yb + Math.sin(c * .7 + f.ph) * .2; const tr = f.dir > 0 ? 0 : Math.PI; f.rot += (tr - f.rot) * Math.min(1, dt * 2.5); g.position.set(f.x, f.y, f.z); g.rotation.set(0, f.rot, Math.sin(c * .9 + f.ph) * .06 * f.dir); Fish3D.update(f.inst, c * (.5 + f.speed * .9), .1 + f.speed * .05); }
        else if (f.state === 'hooked') { const tp = f.slot ? tip2 : tip, an = f.slot ? a2 : a1; g.position.set(tp.x + .05, tp.y - f.len * .45 - .3, .3); g.rotation.set(0, 0, Math.PI / 2 + Math.sin(c * 13) * .22 + an * .3); Fish3D.update(f.inst, c * 3, .28); }
      }
      for (let i = S.fish.length - 1; i >= 0; i--) if (S.fish[i].state === 'gone') { dropObj(S.fish[i].inst.group, 'fish'); S.fish.splice(i, 1); }
      // keep the population topped up
      if (S.state === 'play' && !S.fish.length && !S.s1.hold && !S.s2.hold && !S.flying.length && S.hs === 'swing') { S.state = 'over'; S.cleared = true; S.cd = 1.8; Sfx.play('rare'); }
      // mice
      if (S.state === 'play') { S.mouseAt -= dt; if (S.mouseAt <= 0) { spawnMouse(); S.mouseAt = (S.conf ? S.conf.mouse : 6) * (.75 + R() * .6); } }
      for (let i = S.mice.length - 1; i >= 0; i--) { const m = S.mice[i]; if (m.state === 'run') { m.x += m.dir * m.speed * dt; m.g.position.set(m.x, BRIDGE_Y + .03 + Math.abs(Math.sin(c * 16 + m.ph)) * .03, -.5); m.g.rotation.z = Math.sin(c * 16 + m.ph) * .05; const st = Math.sin(c * 16 + m.ph); if (st < 0 && (m.st || 0) >= 0) Sfx.playAt('stepWood', m.g.position, camera, { gain: .6, send: .3 }); m.st = st;   // 每落一次脚响一下，位置在桥上 → 有声像
          if (Math.abs(m.x) > 10.8) { dropObj(m.g, 'mouse'); S.mice.splice(i, 1); } }
        else if (m.state === 'hooked') { const tp = m.slot ? tip2 : tip; m.g.position.set(tp.x, tp.y - .35, .3); m.g.rotation.set(0, 0, Math.PI / 2 + Math.sin(c * 20) * .4); } else if (m.state === 'gone') { dropObj(m.g, 'mouse'); S.mice.splice(i, 1); } }
      // 道具：漂在水里发光，限时消失；被钩住后跟着钩尖上来
      if (S.state === 'play') { S.propAt -= dt; if (S.propAt <= 0) { if (S.props.length < 2) spawnProp(); S.propAt = 18 + R() * 10; } }
      for (let i = S.props.length - 1; i >= 0; i--) { const p = S.props[i];
        if (p.state === 'hooked') { const tp = p.slot ? tip2 : tip; p.g.position.set(tp.x, tp.y - .32, .3); p.g.rotation.y += dt * 7; }
        else if (p.state === 'gone') { dropObj(p.g, 'prop'); S.props.splice(i, 1); }
        else { p.t += dt; const sc = Math.min(1, p.t * 4) * (p.t > 23 ? Math.max(0, 1 - (p.t - 23) / 3) : 1);
          p.g.position.set(p.x, p.y + Math.sin(c * 1.2 + p.ph) * .1, p.z);
          p.g.rotation.y = Math.sin(c * 1.1 + p.ph) * .35; p.g.rotation.z = Math.sin(c * .85 + p.ph) * .08;
          const co = p.g.userData.core; if (co) co.rotation.z += dt * .5;
          const gl = p.g.userData.gl; if (gl) gl.material.opacity = .4 + Math.sin(c * 2.2 + p.ph) * .13;
          p.g.scale.setScalar(sc); if (p.t > 26) { dropObj(p.g, 'prop'); S.props.splice(i, 1); } } }
      // delivered items fly to the basket
      for (let i = S.flying.length - 1; i >= 0; i--) { const fl = S.flying[i]; fl.t += dt; const u = Math.min(1, fl.t / .75), a = fl.from, b = new V3(-3.5, .9, .9); fl.obj.position.set(lerp(a.x, b.x, u), lerp(a.y, b.y, u) + Math.sin(u * Math.PI) * 1.6, lerp(a.z, b.z, u)); fl.obj.rotation.z += dt * 8; fl.obj.scale.setScalar((fl.kind === 'fish' ? fl.f.len : fl.kind === 'mouse' ? 1.15 : 1.0) * (1 - .6 * u));
        if (u >= 1) { if (fl.kind === 'fish') fl.f.f.state = 'gone'; else if (fl.kind === 'mouse') fl.f.m.state = 'gone'; else fl.f.p.state = 'gone'; dropObj(fl.obj, fl.kind); S.flying.splice(i, 1); } }
      // camera with trauma shake
      S.shake = Math.max(0, S.shake - dt * 1.4); const sh = S.shake * S.shake * .35; camera.position.set(Math.sin(c * .25) * .15 + Math.sin(c * 47) * sh, -3.35 + Math.sin(c * .31) * .08 + Math.cos(c * 53) * sh, 21.3); camera.lookAt(0, -3.3, 0); camera.rotation.z += Math.sin(c * 40) * sh * .02;
      const sp = splash; sp.update(c, renderer.domElement.height); bubbles.update(c, renderer.domElement.height); motes.update(c, renderer.domElement.height); dust.update(c, renderer.domElement.height);
      spot.position.set(Math.sin(c * .4) * .3, -1.2, 4); Sfx.scene('mine'); Sfx.mix({ w: .8, r: 0, wi: .02 });
      vol.position.copy(spot.position); vU.uT.value = c % 10; vU.uShadow.value = spot.shadow.map ? spot.shadow.map.texture : null; vol.visible = !!vU.uShadow.value;   // 阴影贴图第一帧渲染完才有
    }
    // ---------- HUD ----------
    const hud = {
      draw(dt) {
        const W = UI.W, H = UI.H, g = UI.ctx, C = UI.C, SZ = UI.SIZE, mm = Math.floor(S.time / 60), ss = Math.floor(S.time % 60), low = S.time < 20;
        // 顶部浅色渐隐：保证顶部深色文字在 3D 画面上可读
        g.fillStyle = UI.vgrad(0, 150, 'rgba(255,255,255,.72)', 'rgba(255,255,255,0)'); g.fillRect(0, 0, W, 150);
        // 计时牌（玻璃胶囊）
        UI.fillRR(20, 18, 214, 62, 31, UI.vgrad(18, 62, 'rgba(255,255,255,.94)', 'rgba(236,247,253,.9)'), C.lineHi, 1.6); UI.icon('clock', 52, 49, 30, low ? C.coral : C.fire);
        UI.text(`${mm}:${('0' + ss).slice(-2)}`, 78, 49, { size: SZ.title, weight: '800', color: low ? C.coral : C.text, stroke: 'rgba(255,255,255,.92)', sw: 6, ink: true });
        // 无尽关卡牌：当前关数 + 本关是否有鱼王
        UI.fillRR(244, 18, 136, 62, 31, UI.vgrad(18, 62, 'rgba(255,255,255,.94)', 'rgba(236,247,253,.9)'), C.lineHi, 1.6);
        if (S.conf && S.conf.king) {
          UI.text('第 ' + S.level + ' 关', 312, 42, { size: SZ.head, weight: '800', align: 'center', color: C.text });
          UI.text('鱼王出没', 312, 66, { size: SZ.cap, weight: '800', align: 'center', color: '#c9821a' });
        } else UI.text('第 ' + S.level + ' 关', 312, 50, { size: SZ.head, weight: '800', align: 'center', color: C.text });
        // 渔获计数 + 老鼠计数
        const n = Object.values(Game.run.caught).reduce((a, b) => a + b, 0);
        UI.fillRR(20, 92, 248, 48, 24, 'rgba(255,255,255,.85)', C.line, 1.4); UI.art('basket', 48, 116, 40); UI.text(String(n), 76, 116, { size: SZ.head, weight: '800', color: C.text, stroke: 'rgba(255,255,255,.92)', sw: 5, ink: true }); UI.icon('mouse', 142, 116, 26, Game.run.mice ? C.coral : 'rgba(16,50,74,.55)'); UI.text('×' + Game.run.mice, 164, 116, { size: SZ.head, weight: '800', color: Game.run.mice ? C.coral : C.text, stroke: 'rgba(255,255,255,.92)', sw: 5, ink: true });
        UI.button(W - 84 - UI.safeR, 20, 54, 54, null, 'blue', () => { if (S.state === 'play' || S.state === 'ready') S.paused = true; }, { icon: 'pause', iconSize: 22, r: 27 }); UI.button(W - 150 - UI.safeR, 20, 54, 54, null, 'fire', () => Game.open('warehouse'), { art: 'basket', iconSize: 44, r: 27 });
        // 左侧「河底道具」说明窗：常驻介绍三种道具，生效中高亮并实时显示剩余秒数
        { const px = 20, py = 150, pw = 258, ph = 176, keys = ['spd', 'split', 'lucky'], ics = ['bolt', 'hook', 'star'];
          UI.panel(px, py, pw, ph, { r: 20 });
          UI.text('河底道具', px + 16, py + 23, { size: SZ.label, weight: '800', color: C.text });
          UI.text('钩中即生效', px + pw - 16, py + 23, { size: SZ.cap, weight: '600', align: 'right', color: C.dim });
          keys.forEach((k, i) => { const D = PROPS[k], on = S.pw[k] > 0, ry = py + 40 + i * 44;
            if (on) { g.globalAlpha = .15; UI.fillRR(px + 8, ry, pw - 16, 42, 12, D.css); g.globalAlpha = 1; g.fillStyle = D.css; g.fillRect(px + 8, ry + 10, 3, 22); }
            UI.icon(ics[i], px + 30, ry + 21, 22, on ? D.css : 'rgba(16,50,74,.55)');
            UI.text(D.name, px + 50, ry + 13, { size: SZ.cap, weight: '800', color: on ? D.css : C.text });
            UI.text(on ? Math.ceil(S.pw[k]) + 's' : D.sec + 's', px + pw - 16, ry + 13, { size: SZ.cap, weight: '800', align: 'right', color: on ? D.css : C.dim });
            UI.text(D.desc, px + 50, ry + 31, { size: SZ.cap, weight: '400', color: on ? 'rgba(16,50,74,.8)' : C.dim }); }); }
        // 生效中的道具
        const fx = []; if (S.pw.spd > 0) fx.push(['bolt', '加速', S.pw.spd, C.jade]); if (S.pw.split > 0) fx.push(['hook', '双钩', S.pw.split, '#7fb2ff']); if (S.pw.lucky > 0) fx.push(['star', '幸运', S.pw.lucky, C.fire]);
        if (fx.length) { const gap = 10, ws = fx.map(f => 56 + UI.measure(f[1], SZ.cap, '800') + 30), tw = ws.reduce((a, b) => a + b, 0) + gap * (fx.length - 1); let x = W / 2 - tw / 2; fx.forEach((f, i) => { const w = ws[i]; UI.fillRR(x, 20, w, 46, 23, 'rgba(255,255,255,.88)', f[3], 1.4); UI.icon(f[0], x + 25, 43, 24, f[3]); UI.text(f[1], x + 44, 43, { size: SZ.cap, weight: '800', color: f[3], ink: true }); UI.text(Math.ceil(f[2]) + 's', x + w - 14, 43, { size: SZ.cap, weight: '800', align: 'right', color: C.text, ink: true }); x += w + gap; }); }
        if (S.toast) { S.toast.t += dt; const u = S.toast.t; if (u > 1.8) S.toast = null; else { g.globalAlpha = Math.min(1, u * 5, (1.8 - u) * 2.5); UI.text('+ ' + S.toast.name + '  ' + S.toast.sec + 's', W / 2, 112 - u * 12, { size: SZ.title, weight: '800', align: 'center', ls: 3, color: S.toast.css, stroke: 'rgba(255,255,255,.95)', sw: 8 }); g.globalAlpha = 1; } }
        if (S.state === 'ready') { const u = Math.max(0, S.cd); g.globalAlpha = Math.min(1, u); UI.text('READY', W / 2, 320, { size: SZ.display, weight: '800', align: 'center', ls: 10, color: C.fire, stroke: 'rgba(255,255,255,.95)', sw: 10 }); g.globalAlpha = 1; }
        if (S.state === 'over') UI.text(S.cleared ? 'ALL CAUGHT' : 'TIME UP', W / 2, 320, { size: SZ.display, weight: '800', align: 'center', ls: 8, color: S.cleared ? C.jade : C.fire, stroke: 'rgba(255,255,255,.95)', sw: 10 });
        if (S.banner) { S.banner.t += dt; const b = S.banner, a = Math.min(1, b.t * 4, (2.2 - b.t) * 2); if (b.t > 2.2) S.banner = null; else { g.globalAlpha = a; const x = W / 2 - 240, y = 150; UI.panel(x, y, 480, 108, { r: 24 }); UI.image(Fish3D.thumb(Game.renderer, b.sp.id, 192), x + 12, y + 14, 160, 80); UI.text(b.sp.name, x + 186, y + 34, { size: SZ.head, weight: '800' }); UI.text((b.king ? '鱼王 · ' : '') + Data.RARITY[b.sp.rarity].name, x + 186, y + 68, { size: SZ.cap, color: b.king ? '#c9821a' : C.fire, weight: '800', ls: 3 }); UI.art('coin', x + 344, y + 54, 30); UI.text(String(b.sp.price), x + 366, y + 54, { size: SZ.body, color: C.fire, weight: '800', ink: true }); g.globalAlpha = 1; } }
        // 钓到老鼠的罚时飘字
        for (let i = S.pen.length - 1; i >= 0; i--) { const p = S.pen[i]; p.t += dt; if (p.t > 1.6) { S.pen.splice(i, 1); continue; } g.globalAlpha = 1 - p.t / 1.6; UI.text(`-${Data.CFG.penaltyMouse}s`, 250, 50 + p.t * 12, { size: SZ.title, color: C.coral, weight: '800', stroke: 'rgba(255,255,255,.95)', sw: 7 }); g.globalAlpha = 1; }
        // 通关面板：直接浮在场景上（不做整屏遮罩），玩家选择继续闯关或退出结算
        if (S.state === 'levelend') {
          UI.block();
          const pw = 560, ph = 292, px = W / 2 - pw / 2, py = H / 2 - ph / 2;
          UI.panel(px, py, pw, ph, { r: 28 }); UI.ribbon(W / 2, py - 74, '第 ' + S.level + ' 关通关');
          const tot = runTotal(), lvN = Math.max(0, tot - (S.caughtAt || 0));
          UI.text('本关渔获 ' + lvN + ' 条' + (S.kings ? ' · 鱼王 ' + S.kings + ' 只' : ''), W / 2, py + 52, { size: SZ.head, weight: '800', align: 'center', color: C.text });
          UI.text('累计 ' + tot + ' 条 · 最高第 ' + Math.max(Save.d.bestLv || 0, S.level) + ' 关', W / 2, py + 92, { size: SZ.body, weight: '600', align: 'center', color: C.dim });
          UI.button(px + 40, py + 168, 220, 64, '退出 · 结算', 'blue', () => { if (S.state === 'levelend') { S.state = 'done'; Game.endRun(); } }, { size: SZ.body, ls: 2 });
          UI.button(px + 300, py + 168, 220, 64, '继续第 ' + (S.level + 1) + ' 关', 'fire', () => { if (S.state === 'levelend') beginLevel(S.level + 1); }, { size: SZ.body, ls: 2 });
        }
        if (S.paused) { g.fillStyle = 'rgba(198,226,242,.72)'; g.fillRect(0, 0, W, H); UI.block(); UI.panel(W / 2 - 240, 180, 480, 320, { r: 30 }); UI.ribbon(W / 2, 104, '已暂停'); UI.button(W / 2 - 170, 262, 340, 62, '继续', 'fire', () => { S.paused = false; }, { size: SZ.head, ls: 8 }); UI.button(W / 2 - 170, 354, 340, 62, '结束并结算', 'blue', () => { S.paused = false; S.state = 'done'; Game.endRun(); }, { size: SZ.body, ls: 4 }); }
      }
    };    function resize(w, h) { const a = w / h, base = 16 * Math.PI / 180; camera.fov = 2 * Math.atan(Math.tan(base) * Math.max(1, (16 / 9) / a)) * 180 / Math.PI; camera.aspect = a; camera.updateProjectionMatrix(); }
    const api = {
      scene, camera, enter(run) { reset(run); mySun(); resize(...(() => { const s = Platform.screen(); return [s.w, s.h]; })()); Sfx.scene('mine'); Sfx.mix({ w: .8, wi: .02, r: 0 }); },
      exit() { }, update, draw: hud.draw, resize,
      // 饵在玩家第一次真正放线时才扣（main.js start 不再预扣）：开局就退出/闪退不会白扣饵；只要放过线就一定扣，不会免费玩
      pointer(kind, id, x, y) { if (kind === 'down' && S.state === 'play' && S.hs === 'swing' && !S.paused) { const r = Game.run; if (r && r.mode === 'A' && !r.baitTaken) { r.baitTaken = true; r.bait = Save.useBait(); } S.s1 = slotNew(); S.s1.done = false; S.s2 = slotNew(); S.s2.done = S.pw.split <= 0; S.hs = 'extend'; Sfx.play('whoosh', { gain: .6, send: .2 }); if (typeof Tutorial !== 'undefined') Tutorial.event('A', 'cast'); } },
      poster() { reset(null); S.state = 'idle'; S.ang = .55; S.s1.len = 3.8; for (let i = 0; i < 6; i++) update(.05, i); camera.fov = 40; camera.updateProjectionMatrix(); camera.position.set(1.8, -3.4, 19); camera.lookAt(.2, -3.6, 0); return scene; }, S
    };
    const mySun = () => Atmo.sun(new V3(.55, .42, -.5).normalize(), new THREE.Color(1, .94, .86));   // 矿井自己的太阳方向（别的场景留在共享 uniform 里的会串过来），进场景时重新广播
    resize(1600, 900); populate(); mySun(); Atmo.apply(scene);   // 给所有带雾材质注入共享的大气 uniform
    return api;
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.ModeA = ModeA;
