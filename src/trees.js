'use strict';
// trees.js — procedural, realistic vegetation with no assets.
//  • Broadleaf trees: tapered tube trunk + forked branches, crown of alpha-tested leaf-cluster cards (painted leaf texture) shaded with
//    crown-radial normals (volumetric look) and baked ambient occlusion; translucent glow via emissiveMap.
//  • Palms: curved ringed trunk + arching fronds whose leaflets are painted into a strip texture.
//  • Everything sways in the vertex shader: whole-tree gust bend (∝ height²) + per-card leaf flutter, driven by Trees.U (time + wind).
const Trees = (() => {
  const V3 = THREE.Vector3, lerp = PG.lerp, clamp = PG.clamp;
  const U = { uT: { value: 0 }, uWind: { value: .25 } };

  // ---------- textures ----------
  function canvasTex(w, h, draw, repeat) { const c = Platform.createCanvas(w, h), g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
  let _leaf, _frond, _bark, _ring, _tree, _lnrm;
  function leafTex() {
    return _leaf || (_leaf = canvasTex(256, 256, (g, W, H) => {
      const R = PG.rng(5); g.clearRect(0, 0, W, H);
      g.strokeStyle = 'rgb(60,44,26)'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 250); g.quadraticCurveTo(120, 160, 128, 40); g.stroke();
      const leaf = (x, y, ang, L, Wd, k) => { g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(Wd, -L * .25, Wd * .8, -L * .75, 0, -L); g.bezierCurveTo(-Wd * .8, -L * .75, -Wd, -L * .25, 0, 0); g.closePath();
        const gr = g.createLinearGradient(-Wd, 0, Wd, 0); gr.addColorStop(0, `rgb(${34 * k | 0},${86 * k | 0},${24 * k | 0})`); gr.addColorStop(.5, `rgb(${74 * k | 0},${138 * k | 0},${42 * k | 0})`); gr.addColorStop(1, `rgb(${40 * k | 0},${98 * k | 0},${28 * k | 0})`); g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(20,50,14,.7)'; g.lineWidth = 1.2; g.stroke();
        g.strokeStyle = 'rgba(190,220,120,.55)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * .94); g.stroke(); g.lineWidth = .8; for (let v = 1; v < 6; v++) { const yy = -L * v / 6.5; g.beginPath(); g.moveTo(0, yy); g.lineTo(Wd * .72 * (1 - v / 8), yy - L * .1); g.moveTo(0, yy); g.lineTo(-Wd * .72 * (1 - v / 8), yy - L * .1); g.stroke(); } g.restore(); };
      for (let i = 0; i < 34; i++) { const t = R(), side = R() < .5 ? -1 : 1, y = 230 - t * 190, x = 128 + side * (4 + R() * 6), ang = side * (.5 + R() * .9) + (R() - .5) * .3, L = 42 + 34 * R() + 14 * (1 - t), Wd = 12 + 8 * R(); leaf(x, y, ang, L, Wd, .75 + .5 * R()); }
      leaf(128, 60, (R() - .5) * .2, 60, 17, 1.0);
    }));
  }
  function frondTex() {
    return _frond || (_frond = canvasTex(128, 256, (g, W, H) => {
      g.clearRect(0, 0, W, H); const R = PG.rng(8);
      for (let i = 0; i < 46; i++) { const t = i / 45, y = H - 6 - t * (H - 14), len = 58 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05 + .06)), .55) * (1 - .15 * t);
        for (const s of [-1, 1]) { const x0 = 64, y0 = y, x1 = 64 + s * len, y1 = y - len * (.32 + .1 * R()) + 6 * t; g.beginPath(); g.moveTo(x0, y0 + 1.5); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 9, x1, y1 + 7); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 3, x0, y0 - 1.5); g.closePath();
          const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgb(70,128,36)'); gr.addColorStop(1, `rgb(${50 + 20 * R() | 0},${112 + 24 * R() | 0},30)`); g.fillStyle = gr; g.fill(); } }
      g.strokeStyle = 'rgb(130,150,60)'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, H); g.lineTo(64, 4); g.stroke();
    }));
  }
  // 远景整树剪影：一团带明暗的叶团 + 枝干，3 张交叉卡就能撑起一棵远树（比 640 张叶片卡便宜两个数量级）
  function treeTex() {
    return _tree || (_tree = canvasTex(256, 256, (g, W, H) => {
      const R = PG.rng(21); g.clearRect(0, 0, W, H);
      g.fillStyle = '#3b2d20'; g.beginPath(); g.moveTo(117, 256); g.lineTo(122, 150); g.lineTo(134, 150); g.lineTo(139, 256); g.closePath(); g.fill();
      for (let i = 0; i < 46; i++) { g.strokeStyle = '#3b2d20'; g.lineWidth = 2 + R() * 3; g.beginPath(); g.moveTo(128, 175 + R() * 40); g.lineTo(128 + (R() - .5) * 150, 60 + R() * 90); g.stroke(); }
      for (let i = 0; i < 700; i++) { const a = R() * 6.28, rr = Math.pow(R(), .6), x = 128 + Math.cos(a) * rr * 104, y = 100 + Math.sin(a) * rr * 82, k = (.62 + .5 * R()) * (1.12 - rr * .45) * (.8 + .45 * clamp((100 - y) / 80)); g.fillStyle = `rgb(${60 * k | 0},${120 * k | 0},${38 * k | 0})`; g.beginPath(); g.ellipse(x, y, 7 + R() * 7, 4 + R() * 4, R() * 3.14, 0, 6.3); g.fill(); }
    }));
  }
  function leafNrm() { return _lnrm || (_lnrm = Gfx.normalTex(leafTex().image, 6)); }   // 叶脉与叶缘的起伏（贴图亮度当高度）
  function barkTex(rings) {
    if (rings && _ring) return _ring; if (!rings && _bark) return _bark;
    const t = canvasTex(128, 256, (g, W, H) => {
      const R = PG.rng(rings ? 3 : 2); g.fillStyle = rings ? '#8a7656' : '#4d3b2b'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 220; i++) { const x = R() * W, y = R() * H, l = rings ? 6 : 20 + R() * 60; g.strokeStyle = R() < .55 ? `rgba(20,12,6,${.15 + R() * .3})` : `rgba(190,170,140,${.06 + R() * .14})`; g.lineWidth = .8 + R() * 2.2; g.beginPath(); g.moveTo(x, y); for (let k = 1; k <= 4; k++) g.lineTo(x + (R() - .5) * 4, y + (rings ? (R() - .5) * 3 : k * l / 4)); g.stroke(); }
      if (rings) for (let y = 0; y < H; y += 14) { g.fillStyle = 'rgba(40,28,14,.5)'; g.fillRect(0, y, W, 3); g.fillStyle = 'rgba(210,190,150,.18)'; g.fillRect(0, y + 3, W, 3); }
    }, true);
    if (rings) _ring = t; else _bark = t; return t;
  }

  // ---------- sway shader injected into any standard material ----------
  function swayify(mat, key) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uT = U.uT; sh.uniforms.uWind = U.uWind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSw; uniform float uT, uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
        vec3 ip = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
        #endif
        float sw = aSw.x, ph = aSw.y + ip.x * .37 + ip.z * .23;
        float gust = sin(uT * .9 + ip.x * .05 + ip.z * .04) * .5 + .5;
        float bend = sin(uT * (1.25 + uWind * .9) + ph * 6.283) * (.45 + .55 * gust);
        transformed.x += (bend * (.05 + .30 * uWind) + gust * uWind * .28) * sw * sw;
        transformed.z += cos(uT * (1. + uWind * .6) + ph * 5.) * (.03 + .16 * uWind) * sw * sw;
        transformed += aSw.z * vec3(sin(uT * (6. + uWind * 5.) + ph * 40.), cos(uT * (5.3 + uWind * 4.) + ph * 31.), sin(uT * (4.7 + uWind * 4.) + ph * 23.)) * (.012 + .07 * uWind);`);
    };
    mat.customProgramCacheKey = () => 'sway' + key; return mat;
  }
  // 叶片材质补丁：① 去掉背面法线翻转（树冠用的是球面法线，翻转会让背光卡片发黑）② 逆光透射（叶片背对太阳时透过来的黄绿光，
  // 替代原来用 emissiveMap 假装的透光）。补丁必须在 hfShadow 之后打：Gfx.patch 后打的代码紧跟 include 之后执行，
  // 这样透射光也会被高度场阴影压暗
  const NFB = THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('tbn[0] *= faceDirection;', '').replace('tbn[1] *= faceDirection;', '');
  function foliate(mat, key) {
    return Gfx.patch(mat, 'fol' + key, sh => {
      sh.uniforms.uSun = Gfx.U.uSun; sh.uniforms.uSunC = Gfx.U.uSunC;   // uSun / uSunC 已由 atmo 的雾补丁在 fog_pars_fragment 里声明（USE_FOG 下），这里只补不开雾时的那一份，重复声明会编译失败
      sh.fragmentShader = '#ifndef USE_FOG\nuniform vec3 uSun, uSunC;\n#endif\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', NFB).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 sv = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float bk = pow(max(dot(-normalize(vViewPosition), sv), 0.), 3.) + max(dot(-normal, sv), 0.) * .35;
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.15, 1.3, .45) * bk;     // bk 第二项：光从叶片背面透过来（不看视角），整棵背光树冠都有透光
          reflectedLight.indirectDiffuse *= 1.45; }   // 叶丛互相遮挡不该按朗伯体算死：环境光加成一点，背光面才不是死黑`);
    });
  }
  const mats = {};
  function material(kind) {
    if (mats[kind]) return mats[kind];
    let m;
    if (kind === 'bark') m = new THREE.MeshStandardMaterial({ map: barkTex(false), roughness: .96 });
    else if (kind === 'palmbark') m = new THREE.MeshStandardMaterial({ map: barkTex(true), roughness: .92 });
    else if (kind === 'leaf') m = new THREE.MeshStandardMaterial({ map: leafTex(), normalMap: Gfx.at(1) ? leafNrm() : null, normalScale: new THREE.Vector2(.6, .6), vertexColors: true, alphaTest: .45, side: THREE.DoubleSide, roughness: .62 });
    else if (kind === 'far') m = new THREE.MeshStandardMaterial({ map: treeTex(), vertexColors: true, alphaTest: .45, side: THREE.DoubleSide, roughness: .7 });
    else m = new THREE.MeshStandardMaterial({ map: frondTex(), alphaTest: .4, side: THREE.DoubleSide, roughness: .6 });
    swayify(m, kind); Gfx.hfShadow(m, true);   // 树与地形共用同一份高度场：坡在阴影里时树也跟着暗
    return mats[kind] = kind === 'bark' || kind === 'palmbark' ? m : foliate(m, kind);
  }

  // ---------- geometry accumulation ----------
  const acc = () => ({ p: [], n: [], uv: [], c: [], s: [], i: [] });
  function toGeo(a) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2)); g.setAttribute('aSw', new THREE.Float32BufferAttribute(a.s, 3)); if (a.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(a.c, 3));
    g.setIndex(a.i); if (a.n.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(a.n, 3)); else g.computeVertexNormals(); return g;
  }
  function tube(a, pts, radii, sides, H, y0) {
    const n = pts.length, base = a.p.length / 3, T = new V3(), N = new V3(), B = new V3(); let len = 0;
    T.subVectors(pts[1], pts[0]).normalize(); N.set(Math.abs(T.y) > .9 ? 1 : 0, Math.abs(T.y) > .9 ? 0 : 1, 0).addScaledVector(T, -N.dot(T)); N.normalize();
    for (let i = 0; i < n; i++) {
      const A = pts[Math.max(0, i - 1)], C = pts[Math.min(n - 1, i + 1)]; T.subVectors(C, A).normalize(); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); if (i) len += pts[i].distanceTo(pts[i - 1]);
      const w = clamp((pts[i].y - y0) / H);
      for (let j = 0; j <= sides; j++) { const ang = j / sides * Math.PI * 2, d = new V3().addScaledVector(N, Math.cos(ang)).addScaledVector(B, Math.sin(ang)); const r = radii[i];
        a.p.push(pts[i].x + d.x * r, pts[i].y + d.y * r, pts[i].z + d.z * r); a.n.push(d.x, d.y, d.z); a.uv.push(j / sides * Math.max(1, Math.round(r * 9)), len * .55); a.s.push(w, 0, 0); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const p0 = base + i * (sides + 1) + j, p1 = p0 + sides + 1; a.i.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1); }
  }

  // ---------- broadleaf ----------
  function broadleaf(seed, o = {}) {
    const R = PG.rng(seed), H = o.h || 9 + R() * 3.5, cards = o.cards || 640, cs = o.cs || 1.0, wood = acc(), leaf = acc(), anchors = [];
    const th = H * .6, lean = new V3((R() - .5) * 1.0, 0, (R() - .5) * 1.0), TN = 9, tp = [], tr = [];
    for (let i = 0; i <= TN; i++) { const t = i / TN; tp.push(new V3(lean.x * t * t + Math.sin(t * 4 + seed) * .15 * t, t * th, lean.z * t * t + Math.cos(t * 3 + seed) * .12 * t)); tr.push((.34 - .22 * t) * (H / 10) * (i === 0 ? 1.25 : 1) * (1 + .03 * Math.sin(i * 2))); }
    tube(wood, tp, tr, 9, H, 0);
    const branch = (start, dir, L, r0, depth) => {
      const pts = [], rad = [], K = 6; for (let k = 0; k <= K; k++) { const u = k / K; pts.push(new V3().copy(start).addScaledVector(dir, u * L).add(new V3(0, u * u * L * .22, 0)).add(new V3((R() - .5) * .08, 0, (R() - .5) * .08).multiplyScalar(L * u))); rad.push(Math.max(.012, r0 * (1 - u * .85))); }
      tube(wood, pts, rad, 6, H, 0); for (let k = 2; k <= K; k++) anchors.push(pts[k]);
      if (depth > 0) for (const k of [2, 3, 4]) { const d2 = new V3(dir.x + (R() - .5) * 1.4, dir.y * .6 + .25 + R() * .3, dir.z + (R() - .5) * 1.4).normalize(); branch(pts[k], d2, L * (.5 - .06 * k + .1 * R()), rad[k] * .6, depth - 1); }
    };
    const nb = o.branches || 8;
    for (let b = 0; b < nb; b++) { const t = lerp(.38, .98, b / (nb - 1)), idx = Math.min(TN, Math.round(t * TN)), az = b * 2.399 + R() * .4, el = lerp(1.15, .55, t) + (R() - .5) * .2; const dir = new V3(Math.cos(az) * Math.sin(el), Math.cos(el), Math.sin(az) * Math.sin(el)); branch(tp[idx], dir, H * (.3 + .2 * (1 - t)) * (.8 + .4 * R()), tr[idx] * .62, o.sparse ? 0 : 1); }
    branch(tp[TN], new V3(.1, 1, .05).normalize(), H * .22, tr[TN] * .7, 1);
    const ctr = new V3(); for (const p of anchors) ctr.add(p); ctr.multiplyScalar(1 / anchors.length); const crownR = H * .46;
    for (let i = 0; i < cards; i++) {
      const an = anchors[(R() * anchors.length) | 0], c = new V3((R() - .5) * 2, (R() - .5) * 1.6, (R() - .5) * 2).multiplyScalar(1.0 + R() * .4).add(an), s = cs * (.85 + .6 * R());
      const nrm = new V3(R() - .5, R() - .5, R() - .5).normalize(), t1 = new V3().crossVectors(nrm, Math.abs(nrm.y) > .9 ? new V3(1, 0, 0) : new V3(0, 1, 0)).normalize(), t2 = new V3().crossVectors(nrm, t1), ca = R() * 6.28;
      const a1 = new V3().addScaledVector(t1, Math.cos(ca)).addScaledVector(t2, Math.sin(ca)).multiplyScalar(s * .5), a2 = new V3().crossVectors(nrm, a1).normalize().multiplyScalar(s * .5);
      const out = c.clone().sub(ctr), dist = clamp(out.length() / crownR), sn = out.clone().multiplyScalar(1 / crownR).add(new V3(0, .45, 0)).normalize(), ao = lerp(.32, 1, Math.pow(dist, .8)) * (.82 + .3 * clamp((c.y - th * .6) / (H * .5))), tint = [.88 + .26 * R(), .92 + .18 * R(), .8 + .3 * R()];
      const base = leaf.p.length / 3, w = clamp(c.y / H), ph = R(), cs4 = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
      for (const [sx, sy, u, v] of cs4) { leaf.p.push(c.x + a1.x * sx + a2.x * sy, c.y + a1.y * sx + a2.y * sy, c.z + a1.z * sx + a2.z * sy); leaf.n.push(sn.x, sn.y, sn.z); leaf.uv.push(u, v); leaf.c.push(tint[0] * ao, tint[1] * ao, tint[2] * ao); leaf.s.push(w, ph, 1); }
      leaf.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return { wood: toGeo(wood), canopy: toGeo(leaf), woodMat: 'bark', canopyMat: 'leaf', height: H };
  }
  // ---------- palm ----------
  function palm(seed, o = {}) {
    const R = PG.rng(seed), H = o.h || 6 + R() * 3, wood = acc(), fr = acc(), TN = 12, tp = [], tr = [], bend = new V3(Math.cos(seed * 2.1), 0, Math.sin(seed * 2.1)).multiplyScalar(.9 + R() * 1.2);
    for (let i = 0; i <= TN; i++) { const t = i / TN; tp.push(o.lean ? new V3(.18 * Math.sin(t * 4.8 + seed) * t, t * H, o.lean * H * t * (1.52 - .52 * t)) : new V3(bend.x * t * t * H * .22, t * H, bend.z * t * t * H * .22)); tr.push((.17 + .09 * Math.pow(1 - t, 3) + .12 * Math.pow(1 - t, 12)) * (1 + .04 * Math.sin(i * 3))); }
    tube(wood, tp, tr, 10, H, 0);
    const top = tp[TN].clone(), nf = o.fronds || 14;
    for (let f = 0; f < nf; f++) {
      const az = f * 2.399 + R() * .3, e = lerp(.95, -.1, f / nf) + (R() - .5) * .2, L = 2.5 + R() * .9, arch = .35 + R() * .3, dr = .45 + R() * .5, h = new V3(Math.cos(az), 0, Math.sin(az)), side = new V3(-Math.sin(az), 0, Math.cos(az)), NU = o.steps || 14, base = fr.p.length / 3, WF = .78 + R() * .2;
      for (let iu = 0; iu <= NU; iu++) { const u = iu / NU, P = top.clone().addScaledVector(h, u * L * Math.cos(Math.max(0, e))).add(new V3(0, Math.sin(e) * u * L * .6 + Math.sin(u * Math.PI * .55) * arch * L * .35 - dr * u * u * L * .5, 0));
        const wdt = WF * (.35 + .65 * Math.sin(Math.min(1, u * 1.15 + .12) * Math.PI * .9));
        for (const v of [-1, 0, 1]) { fr.p.push(P.x + side.x * v * wdt, P.y + side.y * v * wdt - Math.abs(v) * wdt * .42 * (.4 + u), P.z + side.z * v * wdt); fr.uv.push(v * .5 + .5, u); fr.s.push(1.0 + .25 * u, f * .13, .4 + u * u); } }
      for (let iu = 0; iu < NU; iu++) for (let j = 0; j < 2; j++) { const p0 = base + iu * 3 + j, p1 = p0 + 3; fr.i.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1); }
    }
    return { wood: toGeo(wood), canopy: toGeo(fr), woodMat: 'palmbark', canopyMat: 'frond', height: H };
  }

  // ---------- 远景 LOD：3 张交叉卡 + 整树剪影贴图 ----------
  function broadleafFar(seed, o = {}) {
    const R = PG.rng(seed), H = o.h || 9 + R() * 3.5, a = acc(), Wd = H * .95, cs4 = [[-1, 0, 0, 0], [1, 0, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
    for (let k = 0; k < 3; k++) { const an = k * Math.PI / 3, cx = Math.cos(an) * Wd * .5, cz = Math.sin(an) * Wd * .5, base = a.p.length / 3;
      for (const [sx, sy, u, v] of cs4) { const x = cx * sx, y = sy * H * 1.08, z = cz * sx, l = Math.hypot(x, .55 * H, z); a.p.push(x, y, z); a.n.push(x / l, .55 * H / l, z / l); a.uv.push(u, v); a.c.push(1, 1, 1); a.s.push(clamp(y / H), k * .37, 0); }
      a.i.push(base, base + 1, base + 2, base, base + 2, base + 3); }
    return { wood: null, canopy: toGeo(a), woodMat: 'bark', canopyMat: 'far', height: H };
  }

  // ---------- instancing / placement ----------
  function variants(kind, n, seed0, o) { const out = []; for (let i = 0; i < n; i++) { const sd = seed0 + i * 17, v = kind === 'palm' ? palm(sd, o) : broadleaf(sd, o); v.seed = sd; v.o = o; out.push(v); } return out; }
  // places: [{x,y,z,s,ry}] — distributed round-robin over the variants, one InstancedMesh pair per variant.
  // 离相机 60m 外的树换用 3 张交叉卡的远景 LOD（相机站位固定在 z≈7.4，所以按到站位的距离静态分组就够）
  function forest(parent, vars, places, shadow) {
    const g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), far = p => Math.hypot(p.x, p.z - 7.4) >= 60;
    const put = (geo, mk, list, sh) => { if (!geo || !list.length) return; const im = new THREE.InstancedMesh(geo, material(mk), list.length); im.frustumCulled = false; im.castShadow = !!sh; if (mk !== 'bark' && mk !== 'palmbark') im.layers.enable(1);   // 树冠单独一层：阴影相机只多渲这一层就能给树冠投影
      list.forEach((p, i) => { q.setFromEuler(e.set(0, p.ry || 0, 0)); m4.compose(new V3(p.x, p.y, p.z), q, new V3(p.s, p.s, p.s)); im.setMatrixAt(i, m4); }); g.add(im); };
    vars.forEach((v, vi) => { const list = places.filter((_, i) => i % vars.length === vi); if (!list.length) return;
      const can = v.canopyMat === 'leaf', nearL = can ? list.filter(p => !far(p)) : list, farL = can ? list.filter(far) : [];   // 只有阔叶树有远景卡；棕榈整棵都用近景几何，否则远处的会被整棵丢掉
      put(v.wood, v.woodMat, nearL, shadow); put(v.canopy, v.canopyMat, nearL, shadow);
      if (farL.length) put((v.far || (v.far = broadleafFar(v.seed, v.o))).canopy, 'far', farL, shadow); });
    parent.add(g); return g;
  }
  function single(v, scale = 1) { const g = new THREE.Group(); g.add(new THREE.Mesh(v.wood, material(v.woodMat)), new THREE.Mesh(v.canopy, material(v.canopyMat))); g.scale.setScalar(scale); g.children.forEach(c => c.frustumCulled = false); return g; }
  return { U, broadleaf, palm, variants, forest, single, material, setWind(t, w) { U.uT.value = t; U.uWind.value = w; } };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Trees = Trees;
