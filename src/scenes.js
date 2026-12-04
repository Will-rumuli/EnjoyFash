'use strict';
// scenes.js — extra 垂钓 locations built from math like everything else: a mountain stream (gravel bank, boulders, forested slopes),
// a deep reservoir (riprap embankment, concrete walkway, intake tower, hills) and a reed marsh (swaying reeds, cattails, lily pads, dead trunks).
// Every builder returns { group, ground } — the camera stands at z≈7.4 on `ground` looking down -z, water level is y = 0.
const Scenes = (() => {
  const V3 = THREE.Vector3, sm = PG.sm, lerp = PG.lerp, clamp = PG.clamp, SW = { uT: { value: 0 } };
  const canvasTex = (w, h, draw, rep) => { const c = Platform.createCanvas(w, h), g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const rockTex = (base, seed, rep) => canvasTex(256, 256, (g, W, H) => { const im = g.createImageData(W, H), c = new THREE.Color(base).convertLinearToSRGB(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = PG.fbm(x * .03 + seed, y * .03, seed, 5), v = .55 + n * .7 + (PG.noise3(x * .25, y * .25, seed) - .5) * .18, i = (y * W + x) * 4; im.data[i] = c.r * 255 * v; im.data[i + 1] = c.g * 255 * v; im.data[i + 2] = c.b * 255 * v * .97; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); g.strokeStyle = 'rgba(20,18,14,.35)'; for (let k = 0; k < 14; k++) { g.beginPath(); let x = Math.random() * W, y = Math.random() * H; g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (Math.random() - .5) * 50; y += (Math.random() - .5) * 50; g.lineTo(x, y); } g.stroke(); } }, rep);
  const noisyRock = (r, amp, seed, detail = 3, flat) => { const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + (PG.fbm(x * 1.6 + seed, y * 1.6, z * 1.6, 3) - .5) * amp; p.setXYZ(i, x * d, y * d * (flat || 1), z * d); } g.computeVertexNormals(); return g; };
  // heightfield with vertex colours
  function terrain(x0, x1, z0, z1, nx, nz, hf, cf, mat) { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = hf(x, z); p.setY(i, y); cf(x, z, y, c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return new THREE.Mesh(g, mat); }
  // distant ridge strip (fogged by the scene fog)
  function ridge(width, h, seed, color, x, y, z, ry = 0) { const N = Math.min(500, Math.round(width / 2.2)), g = new THREE.PlaneGeometry(width, 1, N, 1), p = g.attributes.position; for (let i = 0; i <= N; i++) { const u = i / N, hh = h * (.35 + .65 * PG.fbm(u * 4 + seed, seed, 1.7, 5)) * (.6 + .4 * Math.sin(u * Math.PI)); p.setY(i, hh); p.setY(i + N + 1, -4); } g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; return m; }
  const instanced = (geo, mat, places, tint) => { const im = new THREE.InstancedMesh(geo, mat, places.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); places.forEach((p, i) => { q.setFromEuler(e.set(p.rx || 0, p.ry || 0, p.rz || 0)); m4.compose(new V3(p.x, p.y, p.z), q, new V3(p.sx || p.s || 1, p.sy ? (p.s ? p.sy * p.s : p.sy) : (p.s || 1), p.sz || p.s || 1)); im.setMatrixAt(i, m4); if (tint) { tint(c, i, p); im.setColorAt(i, c); } }); im.frustumCulled = false; return im; };
  function sway(mat, amp) { mat.onBeforeCompile = sh => { sh.uniforms.uSwT = SW.uT; sh.vertexShader = 'uniform float uSwT;\nattribute float aSwayH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .5;
      #else
      float ph = position.x * .7 + position.z * .5;
      #endif
      float hh = aSwayH; transformed.x += sin(uSwT * 1.7 + ph + hh * .9) * ${amp.toFixed(3)} * hh * hh * .22; transformed.z += cos(uSwT * 1.3 + ph * 1.3 + hh) * ${amp.toFixed(3)} * hh * hh * .12;`); }; }
  const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
  const foamTex = () => canvasTex(128, 128, (g, W) => { const gr = g.createRadialGradient(64, 64, 14, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.38, 'rgba(255,255,255,.75)'); gr.addColorStop(.7, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); for (let i = 0; i < 260; i++) { const a = Math.random() * 6.28, r = 24 + Math.random() * 34; g.fillStyle = `rgba(255,255,255,${.15 + Math.random() * .5})`; g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1 + Math.random() * 3, 0, 6.3); g.fill(); } });
  // grass tufts (swaying blades) scattered over a rectangle of bank
  function tufts(R, x0, x1, z0, z1, yAt, n, h0, h1, lo, hi) { const blade = new THREE.PlaneGeometry(.1, 1, 1, 3).translate(0, .5, 0), bp = blade.attributes.position, bc = new Float32Array(bp.count * 3); for (let i = 0; i < bp.count; i++) { const y = bp.getY(i); bp.setX(i, bp.getX(i) + y * y * .18); bc[i * 3] = lerp(lo[0], hi[0], y); bc[i * 3 + 1] = lerp(lo[1], hi[1], y); bc[i * 3 + 2] = lerp(lo[2], hi[2], y); } blade.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    const bh = new Float32Array(bp.count); for (let i = 0; i < bp.count; i++) bh[i] = clamp(bp.getY(i), 0, 1); blade.setAttribute('aSwayH', new THREE.BufferAttribute(bh, 1));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9 }); sway(mat, .8); const pl = []; for (let i = 0; i < n; i++) { const x = lerp(x0, x1, R()), z = lerp(z0, z1, R()); for (let k = 0; k < 3; k++) pl.push({ x: x + (R() - .5) * .2, y: yAt(x, z) - .02, z: z + (R() - .5) * .2, sx: 1, sy: h0 + R() * (h1 - h0), sz: 1, ry: R() * 3.14 }); } return instanced(blade, mat, pl, c => c.setScalar(.8 + R() * .35)); }
  const grassy = (c, base, k) => c.setRGB(base[0] * k, base[1] * k, base[2] * k);

  // ---------- 山涧溪流 ----------
  function stream() {
    const g = new THREE.Group(), R = PG.rng(5), rock = new THREE.MeshStandardMaterial({ map: rockTex('#8a867a', 1.3, [3, 3]), roughness: .92 }), nz = (x, z, s) => PG.fbm(x * s, z * s, 2.2, 4);
    const hf = (x, z) => { const ax = Math.abs(x), n = nz(x, z, .06); const front = sm(4.3, 5.4, z) * (.42 + .1 * n) - (1 - sm(4.3, 5.4, z)) * 1.4, sideT = sm(15, 22, ax), side = sideT * (1.2 + 5 * sm(20, 50, ax) + n * 1.8) - (1 - sideT) * 1.4, far = sm(-46, -86, z) * (9 + n * 5) - (1 - sm(-46, -86, z)) * 1.4; return Math.max(front, side, far); };
    const ground = terrain(-90, 90, -130, 26, 150, 130, hf, (x, z, y, c) => { const n = PG.noise3(x * .4, z * .4, 3), moss = sm(.9, 3, y) * (.7 + .3 * n), k = .75 + .45 * n; if (y < .8) c.setRGB(.26 * k, .24 * k, .2 * k); else c.setRGB(lerp(.45, .17, moss) * k, lerp(.42, .27, moss) * k, lerp(.36, .1, moss) * k); }, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); g.add(ground);
    // boulders in and around the stream
    const bp = []; for (let i = 0; i < 26; i++) { const x = (R() - .5) * 32, z = -2 - R() * 38, s = .5 + R() * 1.3; if (Math.abs(x) < 2 && z > -8) continue; bp.push({ x, y: s * .2 - .15, z, s, ry: R() * 6 }); } for (let i = 0; i < 30; i++) { const side = R() < .5 ? -1 : 1, s = .6 + R() * 1.8; bp.push({ x: side * (14 + R() * 8), y: .2, z: 6 - R() * 60, s, ry: R() * 6 }); }
    // 近景大石：站在岸边就能看到溪流里露头的礁石与浪花
    for (let i = 0; i < 12; i++) { const side = R() < .5 ? -1 : 1, s = 1.15 + R() * 1.6; bp.push({ x: side * (3 + R() * 9), y: s * .12 - .25, z: 2.2 - R() * 12, s, ry: R() * 6 }); }
    for (let i = 0; i < 5; i++) { const side = R() < .5 ? -1 : 1, s = .9 + R() * .9; bp.push({ x: side * (2.2 + R() * 2.2), y: s * .1 - .3, z: -6 - R() * 10, s, ry: R() * 6 }); }
    g.add(instanced(noisyRock(1, .55, 4, 3, .75), rock, bp, (c, i) => c.setScalar(.7 + .5 * R())));
    // collision discs for the bobber/fish + white water around every boulder standing in the stream, trailing downstream
    const obs = bp.filter(b => Math.abs(b.x) < 24 && b.z < 6).map(b => ({ x: b.x, z: b.z, r: b.s * .95 })), fp = []; for (const b of bp) { if (Math.abs(b.x) > 17 || b.z > 4) continue; fp.push({ x: b.x, y: .045, z: b.z, s: b.s * 3.3, ry: 0 }); fp.push({ x: b.x + b.s * 3.4, y: .05, z: b.z, sx: b.s * 6.5, sy: 1, sz: b.s * 2.6, ry: 0 }); }
    const fm = new THREE.MeshBasicMaterial({ map: foamTex(), transparent: true, depthWrite: false, opacity: .8, fog: true }); const foam = instanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fm, fp); foam.renderOrder = 3; g.add(foam);
    // pebbles on the near bank
    const pp = []; for (let i = 0; i < 360; i++) pp.push({ x: (R() - .5) * 24, y: .42, z: 5.3 + R() * 6, s: .06 + R() * .12, ry: R() * 6, sy: .6 }); g.add(instanced(noisyRock(1, .4, 9, 1), new THREE.MeshStandardMaterial({ roughness: .8 }), pp, (c) => c.setRGB(.26 + R() * .22, .24 + R() * .2, .2 + R() * .16)));
    // forested banks
    const places = []; for (let i = 0; i < 90; i++) { const side = R() < .5 ? -1 : 1, x = side * (20 + R() * 34), z = 10 - R() * 90; places.push({ x, y: hf(x, z) - .1, z, s: .9 + R() * 1.1, ry: R() * 6 }); } Trees.forest(g, Trees.variants('broad', 5, 61), places, false);
    g.add(tufts(R, -40, 40, 5.4, 22, (x, z) => hf(x, z), 900, .25, .6, [.16, .24, .08], [.5, .58, .22]));
    // 溪边芦苇/水草与倒木，让山涧更像真实溪流
    const rb = new THREE.PlaneGeometry(.1, 1, 1, 5).translate(0, .5, 0), rbp = rb.attributes.position, rbc = new Float32Array(rbp.count * 3); for (let i = 0; i < rbp.count; i++) { const y = rbp.getY(i); rbp.setX(i, rbp.getX(i) + y * y * .2); rbc[i * 3] = lerp(.18, .55, y); rbc[i * 3 + 1] = lerp(.26, .58, y); rbc[i * 3 + 2] = lerp(.1, .24, y); } rb.setAttribute('color', new THREE.BufferAttribute(rbc, 3));
    const rbh = new Float32Array(rbp.count); for (let i = 0; i < rbp.count; i++) rbh[i] = clamp(rbp.getY(i), 0, 1); rb.setAttribute('aSwayH', new THREE.BufferAttribute(rbh, 1));
    const rmat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9 }); sway(rmat, .7);
    const rp2 = []; for (let i = 0; i < 240; i++) { const side = R() < .5 ? -1 : 1, x = side * (3.4 + R() * 11), z = 4.5 + R() * 10; rp2.push({ x, y: hf(x, z) - .05, z, sx: 1, sy: .8 + R() * 1.3, sz: 1, ry: R() * 3.14, rz: (R() - .5) * .25 }); } g.add(instanced(rb, rmat, rp2, c => c.setScalar(.8 + R() * .3)));
    const bark = new THREE.MeshStandardMaterial({ color: 0x5a4a36, roughness: 1 });
    for (let i = 0; i < 3; i++) { const len = 2.6 + R() * 2.2, lg = new THREE.Mesh(new THREE.CylinderGeometry(.11, .16, len, 8), bark); lg.rotation.set(0, R() * 3.14, Math.PI / 2); lg.position.set((R() < .5 ? -1 : 1) * (6 + R() * 7), .5, 6 + R() * 4); lg.castShadow = true; g.add(lg); }
    g.add(ridge(520, 70, 3, 0x56685c, 0, -6, -230), ridge(420, 46, 8, 0x6c7e72, -20, -6, -170));
    return { group: g, ground: .42, obs };
  }

  // ---------- 深水水库 ----------
  function reservoir() {
    const g = new THREE.Group(), R = PG.rng(11), conc = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c, W, H) => { c.fillStyle = '#9a9b97'; c.fillRect(0, 0, W, H); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${R() < .5 ? 40 : 230},${R() < .5 ? 40 : 230},${R() < .5 ? 40 : 225},${.03 + R() * .08})`; c.fillRect(R() * W, R() * H, 1 + R() * 3, 1 + R() * 3); } c.strokeStyle = 'rgba(30,30,28,.55)'; c.lineWidth = 3; c.strokeRect(0, 0, W, H); for (let k = 0; k < 4; k++) { c.fillStyle = `rgba(60,70,50,${.05 + R() * .08})`; c.fillRect(0, 0, W, H); } }, [10, 2]), roughness: .95 });
    const rock = new THREE.MeshStandardMaterial({ map: rockTex('#b3aea4', 6.1, [2, 2]), roughness: .95, flatShading: true });
    const hf = (x, z) => z < 4.6 ? -1.6 : z < 7.2 ? -1.6 + (z - 4.6) / 2.6 * 2.9 : 1.3;
    g.add(terrain(-70, 70, 4.4, 30, 80, 20, (x, z) => hf(x, z) + (z < 7.2 ? .12 * PG.fbm(x * .5, z * .5, 1, 3) : 0), (x, z, y, c) => c.setScalar(.55 + .2 * PG.noise3(x * .2, z * .2, 1)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
    const walk = new THREE.Mesh(new THREE.BoxGeometry(120, .16, 7), conc); walk.position.set(0, 1.22, 11); g.add(walk); const kerb = new THREE.Mesh(new THREE.BoxGeometry(120, .28, .35), conc); kerb.position.set(0, 1.42, 7.3); g.add(kerb);
    const rp = []; for (let i = 0; i < 620; i++) { const z = 4.2 + R() * 3.4, x = (R() - .5) * 90, s = .32 + R() * .6; rp.push({ x, y: hf(x, z) + s * .25, z, s, ry: R() * 6, rx: R() * 1, sy: .7 }); } g.add(instanced(noisyRock(1, .7, 2, 1, 1), rock, rp, c => c.setScalar(.85 + R() * .45)));
    const steel = new THREE.MeshStandardMaterial({ color: 0x8e979e, metalness: 1, roughness: .38 }), pp = []; for (let x = -50; x <= 50; x += 2.4) pp.push({ x, y: 2.05, z: 7.3, sy: 1 }); g.add(instanced(new THREE.CylinderGeometry(.045, .045, 1.15, 8), steel, pp));
    for (const y of [1.62, 2.1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 110, 8), steel); r.rotation.z = Math.PI / 2; r.position.set(0, y, 7.3); g.add(r); }
    const lamp = new THREE.Group(); lamp.add(new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, 4.4, 10), steel), at(new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff0c8 })), 0, 2.3, 0)); lamp.position.set(-9, 3.4, 7.8); g.add(lamp);
    // intake tower out in the water, and hills all around
    const tw = new THREE.Group(); tw.add(new THREE.Mesh(new THREE.CylinderGeometry(5, 6.2, 46, 24), conc), at(new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 4, 24), conc), 0, 25, 0), at(new THREE.Mesh(new THREE.BoxGeometry(9, 5, 7), conc), 0, 29, 0)); tw.position.set(-70, 2, -150); g.add(tw);
    const br = new THREE.Mesh(new THREE.BoxGeometry(80, 1.4, 2.4), conc); br.position.set(-34, 24, -150); g.add(br);
    g.add(ridge(900, 130, 4, 0x4c5e62, 0, -8, -420), ridge(700, 90, 12, 0x5e7074, -250, -8, -300, .5), ridge(700, 80, 21, 0x5a6c6e, 270, -8, -320, -.5), ridge(500, 36, 31, 0x6e8084, 40, -8, -210));
    return { group: g, ground: 1.3 };
  }

  // ---------- 芦苇沼泽 ----------
  function marsh(ctx) {
    const g = new THREE.Group(), R = PG.rng(23), mud = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    g.add(terrain(-60, 60, 4.8, 40, 60, 24, (x, z) => z < 4.8 ? -1 : .46 + .12 * PG.fbm(x * .3, z * .3, 2, 3) + (z < 5.6 ? (z - 5.6) * .5 : 0), (x, z, y, c) => { const n = PG.noise3(x * .5, z * .5, 4), gr = sm(8, 14, z) * n; c.setRGB(lerp(.22, .26, gr) * (.8 + .4 * n), lerp(.17, .3, gr) * (.8 + .4 * n), lerp(.1, .1, gr)); }, mud));
    if (ctx && ctx.plankTex) { const wt = ctx.plankTex(), N = 16, pw = .26, z0 = 5.9, wood = new THREE.MeshStandardMaterial({ map: wt, color: 0x6a5a48, roughness: .95 }), pl = []; for (let i = 0; i < N; i++) pl.push({ x: (R() - .5) * .05, y: .5 - .045, z: z0 + i * (pw + .02), sx: 1 }); g.add(instanced(new THREE.BoxGeometry(3.4, .09, pw), wood, pl, (c) => c.setScalar(.6 + R() * .4)));
      for (const x of [-1.5, 1.5]) for (const z of [z0, z0 + 3.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, 2.2, 10), new THREE.MeshStandardMaterial({ map: wt, color: 0x3e3226, roughness: 1 })); p.position.set(x, -.4, z); g.add(p); } }
    // reeds + cattails
    const blade = new THREE.PlaneGeometry(.12, 1, 1, 5).translate(0, .5, 0), bp = blade.attributes.position, bc = new Float32Array(bp.count * 3); for (let i = 0; i < bp.count; i++) { const y = bp.getY(i); bp.setX(i, bp.getX(i) + y * y * .22); const k = y; bc[i * 3] = lerp(.2, .72, k); bc[i * 3 + 1] = lerp(.26, .66, k); bc[i * 3 + 2] = lerp(.1, .3, k); } blade.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    const bh = new Float32Array(bp.count); for (let i = 0; i < bp.count; i++) bh[i] = clamp(bp.getY(i), 0, 1); blade.setAttribute('aSwayH', new THREE.BufferAttribute(bh, 1));
    const reedMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85 }); sway(reedMat, 1);
    const rp = [], obs = []; const clump = (cx, cz, rad, n, h0, h1) => { if (cz > -26 && cz < 4.6 && Math.abs(cx) < 34) obs.push({ x: cx, z: cz, r: rad * .72 }); for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * rad, h = h0 + R() * (h1 - h0); rp.push({ x: cx + Math.cos(a) * d, y: -.05, z: cz + Math.sin(a) * d, sx: 1, sy: h, sz: 1, ry: R() * 3.14, rz: (R() - .5) * .2 }); } };
    for (let i = 0; i < 60; i++) { const side = R() < .5 ? -1 : 1, x = side * (6 + R() * 28), z = 3 - R() * 70; if (Math.abs(x) < 8 && z > -14) continue; clump(x, z, 2.4 + R() * 3, 80, 1.8, 3.6); }
    for (let i = 0; i < 30; i++) clump((R() - .5) * 90, -55 - R() * 30, 5, 50, 2.2, 4); for (let i = 0; i < 12; i++) { const side = R() < .5 ? -1 : 1; clump(side * (4 + R() * 6), 7 + R() * 5, 1.6, 30, 1.4, 2.4); }
    // 岸边近景芦苇：保证第一人称视野里就能看到成片的芦草
    for (let i = 0; i < 18; i++) { const side = R() < .5 ? -1 : 1, x = side * (3 + R() * 9), z = 5.5 - R() * 20; if (Math.abs(x) < 3) continue; clump(x, z, 1.4 + R() * 1.8, 70, 1.6, 3.2); }
    g.add(instanced(blade, reedMat, rp, c => c.setScalar(.8 + R() * .3)));
    const stalk = new THREE.CylinderGeometry(.012, .016, 1, 5).translate(0, .5, 0), head = new THREE.CapsuleGeometry(.04, .22, 3, 8), sp = [], hp = []; for (let i = 0; i < 120; i++) { const side = R() < .5 ? -1 : 1, x = side * (4 + R() * 24), z = 2 - R() * 40, h = 1.3 + R() * 1; sp.push({ x, y: -.05, z, sy: h, sx: 1, sz: 1 }); hp.push({ x, y: h - .1, z }); }
    g.add(instanced(stalk, new THREE.MeshStandardMaterial({ color: 0x5a6a30, roughness: .9 }), sp), instanced(head, new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: .85 }), hp));
    // lily pads and a few blossoms
    const pads = []; for (let i = 0; i < 260; i++) { const cx = Math.floor(R() * 5), x = (R() - .5) * 34, z = -2 - R() * 34; if (PG.noise3(x * .12, z * .12, 5) < .52) continue; pads.push({ x, y: .07, z, s: .28 + R() * .3, ry: R() * 6 }); }
    const padGeo = new THREE.CircleGeometry(1, 14, .25, 5.8).rotateX(-Math.PI / 2); g.add(instanced(padGeo, new THREE.MeshStandardMaterial({ color: 0x4f7a34, roughness: .55, side: THREE.DoubleSide }), pads, c => c.setRGB(.7 + R() * .4, .85 + R() * .2, .6 + R() * .3)));
    const fl = []; for (let i = 0; i < pads.length; i += 17) fl.push({ x: pads[i].x, y: .16, z: pads[i].z, s: .12 }); g.add(instanced(new THREE.ConeGeometry(1, 1.4, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8a8c0, roughness: .5, side: THREE.DoubleSide }), fl));
    // dead trunks standing in the shallows
    for (let i = 0; i < 6; i++) { const x = (R() - .5) * 50, z = -10 - R() * 40, h = 2.5 + R() * 3, t = new THREE.Mesh(new THREE.CylinderGeometry(.1, .2, h, 8), new THREE.MeshStandardMaterial({ color: 0x4a4034, roughness: 1 })); t.position.set(x, h / 2 - .4, z); t.rotation.z = (R() - .5) * .2; g.add(t); obs.push({ x, z, r: .34 }); for (let b = 0; b < 3; b++) { const br = new THREE.Mesh(new THREE.CylinderGeometry(.02, .06, 1.3, 6), t.material); br.position.set(x + (b - 1) * .3, h - .6 - b * .3, z); br.rotation.z = (b - 1) * .8; g.add(br); } }
    g.add(tufts(R, -40, 40, 5.0, 18, () => .46, 1100, .3, .8, [.2, .26, .09], [.62, .62, .26]));
    g.add(ridge(700, 28, 6, 0x5c6a58, 0, -6, -150), ridge(520, 18, 14, 0x6c7a68, 60, -6, -110));
    return { group: g, ground: .5, obs };
  }

  const builders = { stream, reservoir, marsh };
  return { build: (id, ctx) => builders[id](ctx), update(t) { SW.uT.value = t; } };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Scenes = Scenes;
