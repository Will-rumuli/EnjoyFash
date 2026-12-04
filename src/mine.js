'use strict';
// mine.js — 玩法一「摸鱼」: a photoreal cutaway of a flooded underground cavern. Swinging hook on a winch above ground,
// tap to cast the line down a shaft into dark water, snag fish (or a mouse scurrying across the rock bridge: -5 s). 3 minutes.
const ModeA = (() => {
  const V3 = THREE.Vector3, lerp = PG.lerp, clamp = PG.clamp, SD = PG.SD;
  const Y_WATER = -3.3, PIV = new V3(0, -1.45, .3), LMAX = 40, BRIDGE_Y = -2.55, ZONE_Y = [[-4.1, -5.2], [-5.3, -6.7], [-6.8, -8.2]];
  const lin = (r, g, b) => Util.lin(r, g, b);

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
    scene.fog = new THREE.Fog(0x7fa3cc, 40, 420);
    // ---- lights ----
    const sun = new THREE.DirectionalLight(0xfff0dc, 3.4); sun.position.set(14, 12, 12); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(0x5f8fa0, 0x141c22, 1.0); scene.add(hemi);
    const spot = new THREE.SpotLight(0xdfeeff, 300, 0, .5, .9, 1.6); spot.position.set(0, -1.2, 4); spot.target.position.set(0, -7, 0); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -.0005; scene.add(spot, spot.target);
    const fill = new THREE.PointLight(0x4fa6b8, 90, 0, 1.8); fill.position.set(0, -6, 6); scene.add(fill);
    const flash = new THREE.PointLight(0xffe0a0, 0, 20, 1.6); scene.add(flash);

    // ---- earth: soil slab with shaft, grass top ----
    const soil = soilTex(), world = new THREE.Group(); scene.add(world);
    const soilMat = (w) => { const m = new THREE.MeshStandardMaterial({ map: soil.map.clone(), normalMap: soil.nm.clone(), roughness: .95 }); m.map.repeat.set(w / 7, 1); m.normalMap.repeat.set(w / 7, 1); m.map.needsUpdate = m.normalMap.needsUpdate = true; return m; };
    const grassMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.06, .16, .035), roughness: 1 }), darkMat = new THREE.MeshStandardMaterial({ color: 0x1a140e, roughness: 1 });
    const slab = (x0, x1) => { const w = x1 - x0, m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.5, 8.5), [darkMat, darkMat, grassMat, darkMat, soilMat(w), darkMat]); m.position.set((x0 + x1) / 2, -.75, -2.5); m.receiveShadow = m.castShadow = true; world.add(m); };
    slab(-16, -.62); slab(.62, 16);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, .2), new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 1 })); shaft.position.set(0, -.75, -1.6); world.add(shaft);
    // wooden shaft frame + stone collar
    const wt = woodTex(), woodM = new THREE.MeshStandardMaterial({ map: wt, roughness: .8 }); const box = (w, h, d, x, y, z, m = woodM) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; world.add(b); return b; };
    box(.16, 1.5, .5, -.66, -.75, 1.25); box(.16, 1.5, .5, .66, -.75, 1.25); box(1.5, .2, .5, 0, -.12, 1.25); box(1.4, .14, .4, 0, -1.4, 1.25);
    // ---- cavern rock (single SD solid: side cliffs + floor, cut flat at the front plane) ----
    const cliff = (x, y, z) => 9.2 + 1.3 * Math.sin(y * .55 + z * .3) + 1.6 * PG.fbm(y * .45, z * .5, 3, 3) - Math.abs(x);       // <0 inside rock
    const floorD = (x, y, z) => y - (-9.4 + .55 * Math.sin(x * .8) + 1.4 * PG.fbm(x * .35, z * .6, 7, 3) - .8 * Math.max(0, 1 - Math.abs(x) / 9));
    const rockF = SD.bump((x, y, z) => Math.min(cliff(x, y, z), floorD(x, y, z)), .22, 1.9, 3);
    const rockGeo = SD.mesh((x, y, z) => Math.max(rockF(x, y, z), z - 1.6, y + 1.4, -6.4 - z), [-17, -10.8, -6.5, 17, -1.2, 1.7], 150);
    { const p = rockGeo.attributes.position, n = rockGeo.attributes.normal, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = n.getY(i), k = .55 + .9 * PG.fbm(x * 1.4, y * 3.2, z * 1.4, 3), st = .85 + .3 * Math.sin(y * 9 + PG.fbm(x * .3, y, z * .3, 2) * 5);
        let c = [.13 * k * st, .11 * k * st, .095 * k * st]; if (y < Y_WATER) { const w = clamp((Y_WATER - y) / 1.2); c = [c[0] * (1 - .45 * w), c[1] * (1 - .3 * w) + .01 * w, c[2] * (1 - .35 * w) + .008 * w]; if (ny > .35) { c[0] = lerp(c[0], .03 * k, .7); c[1] = lerp(c[1], .09 * k, .7); c[2] = lerp(c[2], .04 * k, .7); } } else if (ny > .55) { c = [lerp(c[0], .05 * k, .6), lerp(c[1], .12 * k, .6), lerp(c[2], .03 * k, .6)]; }
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; } rockGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const rock = new THREE.Mesh(rockGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 })); rock.castShadow = rock.receiveShadow = true; world.add(rock);
    // back wall (displaced plane) + dark water silt
    { const g = new THREE.PlaneGeometry(44, 18, 170, 70), p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) - 5.5, h = (PG.fbm(x * .3, y * .3, 2, 4) - .5) * 2.2 + (PG.fbm(x * 1.4, y * 1.4, 5, 3) - .5) * .5; p.setXYZ(i, x, y, h); const k = .6 + .8 * PG.fbm(x * 1.2, y * 2.4, 9, 3), wet = clamp((Y_WATER - y) / 2); col[i * 3] = .1 * k * (1 - .5 * wet); col[i * 3 + 1] = .09 * k * (1 - .35 * wet) + .01 * wet; col[i * 3 + 2] = .08 * k * (1 - .3 * wet) + .01 * wet; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); m.position.z = -6.4; m.receiveShadow = true; world.add(m); }
    // natural stone bridge across the air gap (mice run on top)
    { const f = SD.bump((x, y, z) => { const top = BRIDGE_Y - .1, bot = BRIDGE_Y - .6 + .3 * Math.pow(Math.abs(x) / 10, 2) - .15 * Math.sin(x * .9); return Math.max(y - top, bot - y, Math.abs(z + .85) - .75, Math.abs(x) - 10.2); }, .1, 2.4, 3);
      const g = SD.mesh(f, [-10.5, -3.9, -1.7, 10.5, -2.3, .0], 190), p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = .6 + .8 * PG.fbm(p.getX(i) * 1.6, p.getY(i) * 3, p.getZ(i) * 1.6, 3), up = n.getY(i) > .5; col[i * 3] = (up ? .07 : .12) * k; col[i * 3 + 1] = (up ? .11 : .1) * k; col[i * 3 + 2] = (up ? .05 : .09) * k; } g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); m.castShadow = m.receiveShadow = true; world.add(m); }
    // ---- surface world: hills, trees, grass ----
    { const g = new THREE.PlaneGeometry(900, 120, 180, 24), p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), h = 30 + 60 * Math.pow(PG.fbm(x * .006, 3, 1, 4), 1.5) + (y + 60) * .2; p.setXYZ(i, x, Math.max(h * (y + 60) / 120, 0) - 2, -230 - (60 - y) * .4); const k = .5 + .6 * PG.fbm(x * .05, y * .05, 4, 3), hz = clamp(h / 90); col[i * 3] = lerp(.05, .32, hz) * k; col[i * 3 + 1] = lerp(.1, .44, hz) * (.8 + .3 * k); col[i * 3 + 2] = lerp(.04, .6, hz); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))); }
    { const vars = Trees.variants('broadleaf', 2, 31, { cards: 500, h: 9 }); [[-12.5, -3, 1.0], [-8.5, -5, .9], [9.5, -3.5, 1.1], [13.5, -2, 1.0], [-15, -5.5, 1.2], [6, -6, .9]].forEach(([x, z, s], i) => { const t = Trees.single(vars[i % 2], s); t.position.set(x, 0, z); t.rotation.y = i; scene.add(t); }); }
    { const blade = new THREE.BufferGeometry(), bp = [], bi = []; for (let i = 0; i <= 3; i++) { const t = i / 3, w = .035 * (1 - t * .85); bp.push(-w, t, 0, w, t, 0); } for (let i = 0; i < 3; i++) { const a = i * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); blade.setIndex(bi); blade.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(.1, .24, .05), side: THREE.DoubleSide, roughness: .9 }), U = { uT: { value: 0 } }; m.onBeforeCompile = sh => { sh.uniforms.uT = U.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 ip = instanceMatrix * vec4(0.,0.,0.,1.); transformed.x += sin(uT*1.6+ip.x*.8+ip.z)*position.y*position.y*.12;'); }; m.customProgramCacheKey = () => 'g1';
      const N = 5000, im = new THREE.InstancedMesh(blade, m, N), m4 = new THREE.Matrix4(), c = new THREE.Color(); for (let i = 0; i < N; i++) { const x = (R() - .5) * 32, z = -4 + R() * 5.2; if (Math.abs(x) < .9 && z > .3) { m4.identity(); m4.makeScale(0, 0, 0); } else m4.compose(new V3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6.3, 0)), new V3(1, .25 + R() * .45, 1)); im.setMatrixAt(i, m4); c.setRGB(.7 + R() * .6, .8 + R() * .3, .5 + R() * .3); im.setColorAt(i, c); }
      scene.add(im); world._grass = U; }
    // ---- aquatic plants + stones on the cave floor ----
    { const blade = new THREE.BufferGeometry(), bp = [], bi = []; for (let i = 0; i <= 5; i++) { const t = i / 5, w = .05 * (1 - t * .7); bp.push(-w, t, 0, w, t, 0); } for (let i = 0; i < 5; i++) { const a = i * 2; bi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); blade.setIndex(bi); blade.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(.05, .2, .08), side: THREE.DoubleSide, roughness: .7 }), U = { uT: { value: 0 } }; m.onBeforeCompile = sh => { sh.uniforms.uT = U.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 ip = instanceMatrix * vec4(0.,0.,0.,1.); transformed.x += sin(uT*.9+ip.x*.5+position.y*1.5)*position.y*position.y*.18; transformed.z += cos(uT*.7+ip.x)*position.y*position.y*.08;'); }; m.customProgramCacheKey = () => 'weed';
      const N = 900, im = new THREE.InstancedMesh(blade, m, N), m4 = new THREE.Matrix4(), c = new THREE.Color(); for (let i = 0; i < N; i++) { const x = (R() - .5) * 17, z = -3 + R() * 3.8, y = -9.4 + .55 * Math.sin(x * .8) + 1.4 * PG.fbm(x * .35, z * .6, 7, 3) - .8 * Math.max(0, 1 - Math.abs(x) / 9); m4.compose(new V3(x, y - .1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6.3, 0)), new V3(1, .6 + R() * 1.3, 1)); im.setMatrixAt(i, m4); c.setRGB(.5 + R(), .7 + R() * .5, .5 + R() * .4); im.setColorAt(i, c); } scene.add(im); world._weed = U; }
    // ---- winch, well collar, fisherman, basket ----
    const rig = new THREE.Group(); scene.add(rig);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .7, 20), new THREE.MeshStandardMaterial({ color: 0xb59a6a, roughness: .95 })); drum.rotation.x = Math.PI / 2; drum.position.set(0, 1.15, .3); rig.add(drum);
    const drumRope = new THREE.Mesh(new THREE.CylinderGeometry(.215, .215, .5, 20), new THREE.MeshStandardMaterial({ color: 0xcdbf98, roughness: 1 })); drumRope.rotation.x = Math.PI / 2; drumRope.position.copy(drum.position); rig.add(drumRope);
    const post = (x, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(.13, 1.5, .13), woodM); b.position.set(x, .75, z); b.castShadow = true; rig.add(b); const br = new THREE.Mesh(new THREE.BoxGeometry(.1, .9, .09), woodM); br.position.set(x * 1.0 + (x > 0 ? .25 : -.25), .55, z); br.rotation.z = x > 0 ? .6 : -.6; rig.add(br); };
    post(-.5, .1); post(.5, .1); post(-.5, .5); post(.5, .5); const beam = new THREE.Mesh(new THREE.BoxGeometry(1.3, .12, .12), woodM); beam.position.set(0, 1.5, .3); rig.add(beam);
    const crank = new THREE.Group(); crank.position.set(0, 1.15, .85); const cb = new THREE.Mesh(new THREE.BoxGeometry(.44, .05, .05), new THREE.MeshStandardMaterial({ color: 0x2a2f33, metalness: .8, roughness: .4 })); cb.position.x = .22; crank.add(cb); const ch = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .2, 8), woodM); ch.rotation.x = Math.PI / 2; ch.position.set(.44, 0, .1); crank.add(ch); rig.add(crank);
    const stone = new THREE.Mesh(new THREE.BoxGeometry(1.9, .28, 1.4), new THREE.MeshStandardMaterial({ color: 0x66625a, roughness: .95 })); stone.position.set(0, .14, .6); stone.receiveShadow = stone.castShadow = true; rig.add(stone);
    // fisherman (SD body at rest pose + animated arms)
    const man = new THREE.Group(); man.position.set(-.34, .28, 1.1); rig.add(man);
    { const body = SD.SU(.07, SD.ell(0, 1.25, 0, .2, .33, .16), SD.ell(0, .95, 0, .19, .16, .15), SD.cone(0, 1.5, 0, .02, 1.62, 0, .06), SD.ell(.03, 1.7, 0, .11, .13, .1), SD.cone(-.03, .92, .09, .03, .12, .09, .095, .065), SD.cone(-.03, .92, -.09, .03, .12, -.09, .095, .065), SD.ell(.11, .06, .09, .14, .06, .07), SD.ell(.11, .06, -.09, .14, .06, .07), SD.ell(.14, 1.66, 0, .04, .04, .03));
      const g = SD.mesh(body, [-.4, 0, -.35, .5, 1.95, .35], 70), p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .8 + .4 * PG.noise3(x * 30, y * 30, z * 30); let c; if (y > 1.52 && y < 1.82) c = lin(.78 * k, .56 * k, .45 * k); else if (y > 1.38 && y <= 1.52) c = lin(.7, .5, .4); else if (y < .12) c = lin(.05, .05, .05); else if (y < .92) c = lin(.12 * k, .16 * k, .22 * k); else c = lin(.3 * k, .34 * k, .17 * k); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const bm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); bm.castShadow = true; man.add(bm);
      const hat = new THREE.Mesh(PG.lathe([[0, .13], [.1, .12], [.115, .06], [.28, .0], [.3, -.012], [.28, -.02], [.12, .0], [0, .02]], 24), new THREE.MeshStandardMaterial({ color: new THREE.Color(.5, .36, .17).convertSRGBToLinear(), roughness: .95, side: THREE.DoubleSide })); hat.position.set(.02, 1.76, 0); hat.castShadow = true; man.add(hat); }
    const jm = new THREE.MeshStandardMaterial({ color: new THREE.Color(.3, .34, .17).convertSRGBToLinear(), roughness: .9 }), skin = new THREE.MeshStandardMaterial({ color: new THREE.Color(.78, .56, .45).convertSRGBToLinear(), roughness: .6 });
    const arms = [1.2, 1.0].map(z => { const up = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .28, 4, 10), jm), lo = new THREE.Mesh(new THREE.CapsuleGeometry(.045, .26, 4, 10), jm), hd = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), skin); up.castShadow = lo.castShadow = true; rig.add(up, lo, hd); return { up, lo, hd, z, sh: new V3() }; });
    const L1 = .34, L2 = .33, tmp = new V3(), tmp2 = new V3(), yAx = new V3(0, 1, 0);
    function limb(mesh, a, b) { mesh.position.copy(a).add(b).multiplyScalar(.5); tmp.subVectors(b, a); mesh.scale.y = tmp.length() / (mesh.geometry.parameters.length + mesh.geometry.parameters.radius * 2); mesh.quaternion.setFromUnitVectors(yAx, tmp.normalize()); }
    function solveArm(A, target) { const S = tmp2.set(man.position.x + .02, man.position.y + 1.42, A.z); A.sh.copy(S); const d = Math.max(.12, Math.min(L1 + L2 - .01, S.distanceTo(target))), a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), dir = target.clone().sub(S).normalize();
      const perp = new V3(dir.y, -dir.x, 0); if (perp.y > 0 || (Math.abs(perp.y) < .2 && perp.x > 0)) perp.negate(); const elbow = S.clone().addScaledVector(dir, Math.cos(a) * L1).addScaledVector(perp, Math.sin(a) * L1); A.hd.position.copy(target); limb(A.up, S, elbow); limb(A.lo, elbow, target); }
    const basket = Util.basket(); basket.scale.setScalar(.9); basket.position.set(-3.5, 0, 1.0); rig.add(basket);
    // ---- water overlay (tint by depth, caustics, light shafts, waterline) ----
    const ovU = { uTime: { value: 0 }, uFlash: { value: 0 } };
    const overlay = new THREE.Mesh(new THREE.PlaneGeometry(40, 9), new THREE.ShaderMaterial({ uniforms: ovU, transparent: true, depthWrite: false, premultipliedAlpha: true,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime, uFlash; varying vec3 vW; ${PG.GLSL_NOISE}
        float caus(vec2 p){ float a = vn(vec3(p * 1.3 + vec2(uTime * .15, 0.), uTime * .25)), b = vn(vec3(p * 2.1 - vec2(0., uTime * .2), uTime * .3 + 4.)); return pow(1. - abs(a + b - 1.), 6.); }
        void main(){ float d = clamp((${Y_WATER.toFixed(2)} - vW.y) / 5.6, 0., 1.); float inWater = step(vW.y, ${Y_WATER.toFixed(2)});
          vec3 tint = mix(vec3(.012,.085,.095), vec3(.002,.015,.03), pow(d, .7)); float a = inWater * (.46 + .4 * d);
          vec3 L = vec3(0.); float c = caus(vW.xy) * (1. - d) * .5 + caus(vW.xy * 1.7 + 3.) * (1. - d) * .25;
          float shaft = smoothstep(2.6, 0., abs(vW.x + (vW.y + 1.4) * .06 * sin(uTime * .3))) * (.35 + .65 * vn(vec3(vW.x * 1.5, vW.y * .3 - uTime * .2, 2.))) * smoothstep(-9., ${Y_WATER.toFixed(2)}, vW.y);
          L += vec3(.55, .8, .9) * (c + shaft * .5) * inWater * .16 * (1. + uFlash * 3.);
          float line = exp(-pow((vW.y - ${Y_WATER.toFixed(2)} - .015 * sin(vW.x * 3. + uTime * 1.6)) * 55., 2.)); L += vec3(.7, .9, 1.) * line * .55; a = max(a, line * .15);
          float haze = (1. - inWater) * smoothstep(-1.2, ${Y_WATER.toFixed(2)}, vW.y) * .0; gl_FragColor = vec4(tint * a + L + vec3(.01, .03, .04) * haze, a); }` }));
    overlay.position.set(0, -7.8, 3.2); overlay.scale.set(1, 1, 1); overlay.renderOrder = 4; scene.add(overlay);
    // ---- particles ----
    const splash = PG.particles({ n: 500, origin: new V3(), dir: new V3(0, 1, 0), spread: .8, speed: 5.5, life: 1.3, gravity: 11, size: .08, drag: .6, additive: false, color0: new THREE.Color(.9, .95, 1), color1: new THREE.Color(.6, .75, .85), box: new V3(.3, .05, .3) });
    const bubbles = PG.particles({ n: 140, origin: new V3(0, -9.2, -.5), dir: new V3(0, 1, 0), spread: .05, speed: 1.4, life: 6, gravity: -.2, size: .05, drag: .1, loop: true, dur: 6, additive: true, color0: new THREE.Color(.35, .5, .55), color1: new THREE.Color(.5, .7, .75), box: new V3(16, .5, 3) });
    const motes = PG.particles({ n: 260, origin: new V3(0, -5.5, 0), dir: new V3(0, 1, 0), spread: 1.5, speed: .14, life: 9, gravity: 0, size: .03, drag: .05, loop: true, dur: 9, additive: true, color0: new THREE.Color(.5, .6, .6), color1: new THREE.Color(.3, .45, .45), box: new V3(15, 4, 4) });
    const dust = PG.particles({ n: 200, origin: new V3(0, 2, 0), dir: new V3(1, .2, 0), spread: .5, speed: .6, life: 8, gravity: 0, size: .035, drag: .05, loop: true, dur: 8, additive: true, color0: new THREE.Color(1, .9, .7), color1: new THREE.Color(.8, .7, .5), box: new V3(18, 4, 4) });
    scene.add(splash.points, bubbles.points, motes.points, dust.points);

    // ---- hook & rope ----
    const hookG = new THREE.Group(); let hookId = '';
    function ensureHook() { const id = Save.d.hook; if (id === hookId) return; hookId = id; while (hookG.children.length) hookG.remove(hookG.children[0]); const h = Items3D.hook(id); h.traverse(o => { o.castShadow = true; }); hookG.add(h); hookG.scale.setScalar(1.0); }
    ensureHook();
    scene.add(hookG); const rope = PG.ribbon(2, .045, 0xcdbf98); scene.add(rope); const rope2 = PG.ribbon(2, .045, 0xcdbf98); scene.add(rope2);

    // ---- mouse ----
    const mouseGeo = (() => { const f = SD.SU(.03, SD.ell(0, 0, 0, .19, .1, .09), SD.ell(.2, .02, 0, .09, .07, .065), SD.cone(.26, .0, 0, .34, -.015, 0, .04, .012), SD.ell(.15, .095, .055, .035, .045, .012), SD.ell(.15, .095, -.055, .035, .045, .012)); const g = SD.mesh(f, [-.3, -.13, -.13, .4, .2, .13], 40), p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), c = y > .07 && x < .2 ? lin(.7, .4, .4) : x > .32 ? lin(.8, .45, .45) : y < -.04 ? lin(.5, .45, .4) : lin(.26 * (.8 + .4 * PG.noise3(x * 40, y * 40, 1)), .21, .17); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; })();
    const tailGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(-.17, 0, 0), new V3(-.32, -.02, .02), new V3(-.46, .03, -.03), new V3(-.58, .0, .02)]), 12, .014, 5), mouseMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), tailMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(.8, .5, .5).convertSRGBToLinear(), roughness: .7 });
    function makeMouse() { const g = new THREE.Group(), b = new THREE.Mesh(mouseGeo, mouseMat); b.castShadow = true; g.add(b, new THREE.Mesh(tailGeo, tailMat)); const eye = new THREE.Mesh(new THREE.SphereGeometry(.016, 8, 6), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .1 })); for (const s of [-1, 1]) { const e = eye.clone(); e.position.set(.25, .06, s * .05); g.add(e); } return g; }

    // ---- game state ----
    const S = { fish: [], mice: [], state: 'idle', hs: 'swing', ang: 0, len: .4, swingT: 0, hold: null, time: 180, clock: 0, ph: 0, mouseAt: 6, cd: 0, shake: 0, pen: [], banner: null, paused: false, flying: [], tipPrev: 0, crankA: 0, reelTick: 0, rod: 1, hookR: 1, boost: 1 };
    const OM = 1.15, OMEGA = 1.55;
    const zoneFish = z => Data.FISH.filter(f => f.zone === z && !f.excl);
    function pickSpecies(zone) { const list = zoneFish(zone), ws = list.map(f => f.w * (1 + (S.boost - 1) * f.rarity)); let r = R() * ws.reduce((a, b) => a + b, 0); for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; } return list[0]; }
    function spawnFish(zone, anywhere) { const sp = pickSpecies(zone), inst = Fish3D.create(sp.id), len = sp.len * (.88 + R() * .25), dir = R() < .5 ? 1 : -1, yb = lerp(ZONE_Y[zone][0], ZONE_Y[zone][1], R()), f = { inst, sp, len, dir, x: anywhere ? (R() - .5) * 16 : -dir * 9.2, yb, y: yb, speed: (.55 + R() * .8) * (1.5 / (len + .6)), ph: R() * 6, rot: dir > 0 ? 0 : Math.PI, state: 'swim', z: -1.2 + R() * 1.4 };
      inst.group.scale.setScalar(len); scene.add(inst.group); S.fish.push(f); return f; }
    function populate() { for (const f of S.fish) scene.remove(f.inst.group); S.fish.length = 0; for (let z = 0; z < 3; z++) for (let i = 0; i < [6, 5, 4][z]; i++) spawnFish(z, true); }
    function spawnMouse() { const dir = R() < .5 ? 1 : -1, g = makeMouse(); const m = { g, dir, x: -dir * 10.6, speed: 2.1 + R() * 1.1, state: 'run', ph: R() * 6 }; g.scale.setScalar(1.15); g.rotation.y = dir > 0 ? 0 : Math.PI; scene.add(g); S.mice.push(m); }
    function hookPos(out) { return out.set(PIV.x + Math.sin(S.ang) * S.len, PIV.y - Math.cos(S.ang) * S.len, .3); }

    function reset(run) {
      S.rod = Save.rod().power; S.hookR = Save.hook().radius; S.boost = run && run.bait ? run.bait.boost : 1; S.time = Data.CFG.timeA + (run && run.hourglass ? 20 : 0); S.state = 'ready'; S.ph = 0; S.hs = 'swing'; S.ang = 0; S.len = .4; S.swingT = 0; S.hold = null; S.paused = false; S.pen = []; S.banner = null; S.cd = 1.8;
      for (const m of S.mice) scene.remove(m.g); S.mice.length = 0; for (const f of S.flying) scene.remove(f.obj); S.flying.length = 0; populate(); S.cleared = false; S.mouseAt = 5 + R() * 4;
    }
    function deliver() {
      const h = S.hold; S.hold = null; if (!h) return; const fl = { obj: h.obj, t: 0, kind: h.kind, f: h, from: hookPos(new V3()).clone() }; S.flying.push(fl);
      if (h.kind === 'fish') { const sp = h.sp; Game.run.caught[sp.id] = (Game.run.caught[sp.id] || 0) + 1; S.banner = { sp, t: 0 }; Sfx.play(sp.rarity >= 2 ? 'rare' : 'catch', { send: .3 }); if (sp.rarity >= 2) flash.intensity = 400; Platform.vibrate(false); Save.d.seen[sp.id] = true; }
      else { S.time -= Data.CFG.penaltyMouse; Game.run.mice++; S.pen.push({ t: 0 }); S.shake = .5; Sfx.play('squeak', { send: .2 }); Platform.vibrate(true); }
    }
    const tip = new V3(), mp = new V3();
    function update(dt, t) {
      if (S.paused) { dt = 0; } ensureHook(); S.rod = Save.rod().power; S.hookR = Save.hook().radius; S.clock += dt; const c = S.clock;
      Trees.setWind(c, .22); ovU.uTime.value = c; world._grass.uT.value = c; world._weed.uT.value = c; flash.intensity *= Math.exp(-dt * 6); ovU.uFlash.value = flash.intensity / 400; sky.U.uTime.value = c * .5;
      if (S.state === 'ready') { S.cd -= dt; if (S.cd <= 0) S.state = 'play'; }
      else if (S.state === 'play') { S.time -= dt; if (S.time <= 0) { S.time = 0; S.state = 'over'; S.cd = 1.6; Sfx.play('tick'); } }
      else if (S.state === 'over') { S.cd -= dt; if (S.cd <= 0) { S.state = 'done'; Game.endRun(); } }
      const live = S.state === 'play' || S.state === 'ready' || S.state === 'over';
      // hook logic
      if (S.state === 'play' || S.state === 'ready') {
        if (S.hs === 'swing') { S.swingT += dt; S.ang = OM * Math.sin(OMEGA * S.swingT); S.len = .4 + .0; }
        else if (S.hs === 'extend') { S.len += 9.2 * S.rod * dt; hookPos(tip);
          for (const f of S.fish) { if (f.state !== 'swim') continue; const hx = f.x + f.dir * f.len * .42, hy = f.y, d = Math.hypot(tip.x - hx, (tip.y - .1) - hy); if (d < .3 * S.hookR + f.len * .2 && !S.hold) { f.state = 'hooked'; S.hold = { kind: 'fish', f, sp: f.sp, obj: f.inst.group, w: (f.sp.kg[0] + f.sp.kg[1]) / 2 }; S.hs = 'retract'; Sfx.play('plop', { send: .3 }); break; } }
          if (!S.hold) for (const m of S.mice) { if (m.state !== 'run') continue; const d = Math.hypot(tip.x - m.x, tip.y - (BRIDGE_Y + .2)); if (d < .52 * S.hookR + .12) { m.state = 'hooked'; S.hold = { kind: 'mouse', m, obj: m.g, w: .2 }; S.hs = 'retract'; Sfx.play('squeak', { send: .2 }); break; } }
          if (S.hs === 'extend' && (S.len >= LMAX || rockF(tip.x, tip.y, .3) < .04 || rockF(tip.x, tip.y - .75, .3) < .04)) { S.hs = 'retract'; if (S.len > 1.5) Sfx.play('plop', { gain: .35, send: .4 }); } }   // the line pays out until the hook meets the cavern floor or wall
        else if (S.hs === 'retract') { const w = S.hold ? S.hold.w : 0, v = Math.max(1.7, 6.8 * S.rod / (1 + w * .1)); S.len -= v * dt; if (S.len <= .45) { S.len = .4; S.hs = 'swing'; S.swingT = Math.asin(clamp(S.ang / OM, -1, 1)) / OMEGA; deliver(); } }
      }
      hookPos(tip); hookG.position.copy(tip); hookG.rotation.z = S.hs === 'swing' ? -S.ang * .2 + Math.sin(c * 2) * .03 : -S.ang * .5 + Math.sin(c * 9) * (S.hold ? .08 : .02);
      rope.userData.set([PIV.clone(), tip.clone().add(new V3(0, .08 * 1.9, 0))], camera); rope2.userData.set([new V3(0, 1.0, .3), PIV.clone()], camera);
      // splash when crossing the waterline
      if ((S.tipPrev > Y_WATER) !== (tip.y > Y_WATER) && S.len > 1) { splash.burst(c, tip.x, Y_WATER + .02, .3); Sfx.play('splash', { gain: S.hs === 'extend' ? .8 : .5, send: .5 }); } S.tipPrev = tip.y;
      if (S.hs !== 'swing' && S.len > .6) { S.reelTick -= dt; if (S.reelTick <= 0) { S.reelTick = S.hs === 'extend' ? .06 : .09; Sfx.play('reel', { gain: .5, rate: .9 + Math.random() * .2, send: 0 }); } }
      // crank + arms
      S.crankA += (S.hs === 'extend' ? 12 : S.hs === 'retract' ? -9 : 0) * dt * (S.hs === 'swing' ? 0 : 1); crank.rotation.z = S.crankA; drum.rotation.y = -S.crankA; drumRope.rotation.y = -S.crankA;
      const hand = new V3(Math.cos(S.crankA) * .44, 1.15 + Math.sin(S.crankA) * .44, .97); solveArm(arms[0], hand); solveArm(arms[1], new V3(-.12 + Math.cos(S.crankA * .5) * .03, 1.0, .95));
      man.position.y = .28 + Math.sin(c * 1.6) * .004;
      // fish
      for (const f of S.fish) {
        const g = f.inst.group;
        if (f.state === 'swim') { f.x += f.dir * f.speed * dt; if (f.x > 9.4) f.dir = -1; else if (f.x < -9.4) f.dir = 1; f.y = f.yb + Math.sin(c * .7 + f.ph) * .2; const tr = f.dir > 0 ? 0 : Math.PI; f.rot += (tr - f.rot) * Math.min(1, dt * 2.5); g.position.set(f.x, f.y, f.z); g.rotation.set(0, f.rot, Math.sin(c * .9 + f.ph) * .06 * f.dir); Fish3D.update(f.inst, c * (.5 + f.speed * .9), .1 + f.speed * .05); }
        else if (f.state === 'hooked') { g.position.set(tip.x + (.05), tip.y - f.len * .45 - .3, .3); g.rotation.set(0, 0, Math.PI / 2 + Math.sin(c * 13) * .22 + S.ang * .3); Fish3D.update(f.inst, c * 3, .28); }
      }
      for (let i = S.fish.length - 1; i >= 0; i--) if (S.fish[i].state === 'gone') { scene.remove(S.fish[i].inst.group); S.fish.splice(i, 1); }
      // keep the population topped up
      if (S.state === 'play' && !S.fish.length && !S.hold && !S.flying.length && S.hs === 'swing') { S.state = 'over'; S.cleared = true; S.cd = 1.8; Sfx.play('rare'); }
      // mice
      if (S.state === 'play') { S.mouseAt -= dt; if (S.mouseAt <= 0) { spawnMouse(); S.mouseAt = 6 + R() * 8; } }
      for (let i = S.mice.length - 1; i >= 0; i--) { const m = S.mice[i]; if (m.state === 'run') { m.x += m.dir * m.speed * dt; m.g.position.set(m.x, BRIDGE_Y + .03 + Math.abs(Math.sin(c * 16 + m.ph)) * .03, -.5); m.g.rotation.z = Math.sin(c * 16 + m.ph) * .05; if (Math.abs(m.x) > 10.8) { scene.remove(m.g); S.mice.splice(i, 1); } }
        else if (m.state === 'hooked') { m.g.position.set(tip.x, tip.y - .35, .3); m.g.rotation.set(0, 0, Math.PI / 2 + Math.sin(c * 20) * .4); } else if (m.state === 'gone') { scene.remove(m.g); S.mice.splice(i, 1); } }
      // delivered items fly to the basket
      for (let i = S.flying.length - 1; i >= 0; i--) { const fl = S.flying[i]; fl.t += dt; const u = Math.min(1, fl.t / .75), a = fl.from, b = new V3(-3.5, .9, .9); fl.obj.position.set(lerp(a.x, b.x, u), lerp(a.y, b.y, u) + Math.sin(u * Math.PI) * 1.6, lerp(a.z, b.z, u)); fl.obj.rotation.z += dt * 8; fl.obj.scale.setScalar((fl.kind === 'fish' ? fl.f.len : 1.15) * (1 - .6 * u));
        if (u >= 1) { scene.remove(fl.obj); if (fl.kind === 'fish') fl.f.f.state = 'gone'; else fl.f.m.state = 'gone'; S.flying.splice(i, 1); } }
      // camera with trauma shake
      S.shake = Math.max(0, S.shake - dt * 1.4); const sh = S.shake * S.shake * .35; camera.position.set(Math.sin(c * .25) * .15 + Math.sin(c * 47) * sh, -3.35 + Math.sin(c * .31) * .08 + Math.cos(c * 53) * sh, 21.3); camera.lookAt(0, -3.3, 0); camera.rotation.z += Math.sin(c * 40) * sh * .02;
      const sp = splash; sp.update(c, renderer.domElement.height); bubbles.update(c, renderer.domElement.height); motes.update(c, renderer.domElement.height); dust.update(c, renderer.domElement.height);
      spot.position.set(Math.sin(c * .4) * .3, -1.2, 4); Sfx.scene('mine'); Sfx.mix({ w: .8, r: 0, wi: .02 });
    }
    // ---------- HUD ----------
    const hud = {
      draw(dt) {
        const W = UI.W, H = UI.H, g = UI.ctx, mm = Math.floor(S.time / 60), ss = Math.floor(S.time % 60), low = S.time < 20;
        g.fillStyle = UI.vgrad(0, 150, 'rgba(0,30,70,.45)', 'rgba(0,30,70,0)'); g.fillRect(0, 0, W, 150);
        UI.fillRR(20, 18, 214, 62, 31, UI.vgrad(18, 62, 'rgba(8,16,26,.8)', 'rgba(8,56,110,.65)'), 'rgba(255,255,255,.6)', 2); UI.icon('clock', 52, 49, 30, low ? '#d98a7e' : '#fff');
        UI.text(`${mm}:${('0' + ss).slice(-2)}`, 78, 50, { size: 38, weight: '800', color: low ? '#d98a7e' : '#fff', stroke: 'rgba(0,30,70,.6)', sw: 6 });
        const n = Object.values(Game.run.caught).reduce((a, b) => a + b, 0);
        UI.fillRR(20, 92, 232, 48, 24, 'rgba(8,16,26,.7)', 'rgba(255,255,255,.5)', 1.6); UI.art('basket', 48, 116, 40); UI.text(String(n), 76, 117, { size: 24, weight: '800', stroke: 'rgba(0,30,70,.6)', sw: 5 }); UI.icon('mouse', 130, 116, 26, Game.run.mice ? '#d98a7e' : 'rgba(255,255,255,.7)'); UI.text('×' + Game.run.mice, 152, 117, { size: 22, weight: '800', color: Game.run.mice ? '#d98a7e' : '#fff', stroke: 'rgba(0,30,70,.6)', sw: 5 });
        UI.button(W - 84 - UI.safeR, 20, 54, 54, null, 'blue', () => { S.paused = true; }, { icon: 'pause', iconSize: 22, r: 27 }); UI.button(W - 150 - UI.safeR, 20, 54, 54, null, 'primary', () => Game.open('warehouse'), { art: 'basket', iconSize: 44, r: 27 });
        if (S.state === 'ready') { const u = Math.max(0, S.cd); g.globalAlpha = Math.min(1, u); UI.text('READY', W / 2, 320, { size: 70, weight: '800', align: 'center', ls: 10, stroke: '#1a5cb4', sw: 12, shadow: true }); g.globalAlpha = 1; }
        if (S.state === 'over') UI.text(S.cleared ? 'ALL CAUGHT' : 'TIME UP', W / 2, 320, { size: 70, weight: '800', align: 'center', ls: 8, stroke: '#1a5cb4', sw: 12, shadow: true });
        if (S.banner) { S.banner.t += dt; const b = S.banner, a = Math.min(1, b.t * 4, (2.2 - b.t) * 2); if (b.t > 2.2) S.banner = null; else { g.globalAlpha = a; const x = W / 2 - 220, y = 150; UI.panel(x, y, 440, 100, { r: 24 }); UI.image(Fish3D.thumb(Game.renderer, b.sp.id, 192), x + 10, y + 12, 160, 80); UI.text(b.sp.name, x + 184, y + 32, { size: 28, weight: '800', stroke: 'rgba(0,40,90,.5)', sw: 6 }); UI.text(Data.RARITY[b.sp.rarity].name, x + 184, y + 64, { size: 15, color: '#e8cf8e', weight: '800', ls: 3 }); UI.art('coin', x + 340, y + 52, 30); UI.text(String(b.sp.price), x + 360, y + 53, { size: 21, color: '#e8cf8e', weight: '800' }); g.globalAlpha = 1; } }
        for (let i = S.pen.length - 1; i >= 0; i--) { const p = S.pen[i]; p.t += dt; if (p.t > 1.6) { S.pen.splice(i, 1); continue; } g.globalAlpha = 1 - p.t / 1.6; UI.text(`-${Data.CFG.penaltyMouse}s`, 250, 50 + p.t * 12, { size: 38, color: '#ff7a6a', weight: '800', stroke: 'rgba(60,0,0,.6)', sw: 7 }); g.globalAlpha = 1; }
        if (S.paused) { g.fillStyle = 'rgba(2,8,14,.55)'; g.fillRect(0, 0, W, H); UI.block(); UI.panel(W / 2 - 240, 180, 480, 320, { r: 30 }); UI.ribbon(W / 2, 104, '已暂停'); UI.button(W / 2 - 170, 262, 340, 62, '继续', 'primary', () => { S.paused = false; }, { size: 26, ls: 8 }); UI.button(W / 2 - 170, 354, 340, 62, '结束并结算', 'blue', () => { S.paused = false; S.state = 'done'; Game.endRun(); }, { size: 22, ls: 4 }); }
      }
    };    function resize(w, h) { const a = w / h, base = 16 * Math.PI / 180; camera.fov = 2 * Math.atan(Math.tan(base) * Math.max(1, (16 / 9) / a)) * 180 / Math.PI; camera.aspect = a; camera.updateProjectionMatrix(); }
    const api = {
      scene, camera, enter(run) { reset(run); resize(...(() => { const s = Platform.screen(); return [s.w, s.h]; })()); Sfx.scene('mine'); Sfx.mix({ w: .8, wi: .02, r: 0 }); },
      exit() { }, update, draw: hud.draw, resize,
      pointer(kind, id, x, y) { if (kind === 'down' && S.state === 'play' && S.hs === 'swing' && !S.paused) { S.hs = 'extend'; Sfx.play('whoosh', { gain: .6, send: .2 }); } },
      poster() { reset(null); S.state = 'idle'; S.ang = .55; S.len = 3.8; for (let i = 0; i < 6; i++) update(.05, i); camera.fov = 40; camera.updateProjectionMatrix(); camera.position.set(1.8, -3.4, 19); camera.lookAt(.2, -3.6, 0); return scene; }, S
    };
    resize(1600, 900); populate();
    return api;
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.ModeA = ModeA;
