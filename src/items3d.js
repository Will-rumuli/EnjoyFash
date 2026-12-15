'use strict';
// items3d.js — every inventory / currency icon is a real 3D model built from math and rendered once to a thumbnail
// with PBR materials under a studio environment. No flat vector art: coin (lathed + embossed ¥), prong-set gem, glossy bolt,
// rods (rod.js), forged hooks (J-hook / circle hook / gold treble), live worm, dough bait, glowing vial, drink bottle, hourglass...
const Items3D = (() => {
  const V3 = THREE.Vector3, TAU = Math.PI * 2;
  let R = null, studio = null; const cache = {}, MODEL = {};
  const PM = o => new THREE.MeshPhysicalMaterial(o), SM = o => new THREE.MeshStandardMaterial(o);
  const latheG = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };

  // tube along a polyline with a radius per point (parallel-transport frames) — tapered hook wire, worm, etc.
  function taperTube(pts, radii, radial = 12) {
    const n = pts.length, pos = [], nor = [], idx = [], T = new V3(), N = new V3(), B = new V3(); T.subVectors(pts[1], pts[0]).normalize(); N.set(Math.abs(T.y) > .9 ? 1 : 0, Math.abs(T.y) > .9 ? 0 : 1, 0).addScaledVector(T, -N.dot(T)).normalize();
    for (let i = 0; i < n; i++) { T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
      for (let j = 0; j <= radial; j++) { const a = j / radial * TAU, d = new V3().addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a)); pos.push(pts[i].x + d.x * radii[i], pts[i].y + d.y * radii[i], pts[i].z + d.z * radii[i]); nor.push(d.x, d.y, d.z); } }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
  function noisySphere(r, amp, seed, detail = 4) { const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + (PG.noise3(x * 3 + seed, y * 3, z * 3) - .5) * amp; p.setXYZ(i, x * d, y * d, z * d); } g.computeVertexNormals(); return g; }
  const canvasTex = (w, h, draw) => { const c = Platform.createCanvas(w, h), g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const fishShape = (s = 1) => { const sh = new THREE.Shape(); sh.moveTo(-.5 * s, 0); sh.quadraticCurveTo(-.1 * s, .3 * s, .3 * s, 0); sh.lineTo(.5 * s, .22 * s); sh.quadraticCurveTo(.42 * s, 0, .5 * s, -.22 * s); sh.lineTo(.3 * s, 0); sh.quadraticCurveTo(-.1 * s, -.3 * s, -.5 * s, 0); return sh; };

  // ---------- hooks (eye at origin, hangs down ~1 unit) ----------
  const steel = () => SM({ color: 0xb4bdc6, metalness: 1, roughness: .26 }), blued = () => SM({ color: 0x8c97a3, metalness: 1, roughness: .3 }), goldM = () => SM({ color: 0xe4b445, metalness: 1, roughness: .2 });
  function wireFromCurve(c2d, r0, r1, mat) { const pts = c2d, radii = pts.map((_, i) => r0 + (r1 - r0) * Math.pow(i / (pts.length - 1), 1.4)); return mesh(taperTube(pts, radii, 10), mat); }
  function jCurve(shank, bendR, sweep, tipLen, ox = 0, oy = 0) { const pts = []; for (let i = 0; i <= 14; i++) pts.push(new V3(ox, oy - shank * i / 14, 0)); const cx = ox - bendR, cy = oy - shank; for (let i = 1; i <= 26; i++) { const a = -sweep * i / 26; pts.push(new V3(cx + Math.cos(a) * bendR, cy + Math.sin(a) * bendR, 0)); } const last = pts[pts.length - 1], a = -sweep, tx = -Math.sin(a) * -1, ty = Math.cos(a) * -1; const dir = new V3(-Math.sin(a), Math.cos(a), 0).multiplyScalar(-1).normalize(); for (let i = 1; i <= 8; i++) pts.push(last.clone().addScaledVector(dir.clone().negate(), tipLen * i / 8)); return pts; }
  function barb(group, tip, dirUp, mat, s) { const c = mesh(new THREE.ConeGeometry(.032 * s, .12 * s, 8), mat); c.position.copy(tip); c.quaternion.setFromUnitVectors(new V3(0, 1, 0), dirUp.clone().normalize()); group.add(c); }
  function hook(type) {
    const g = new THREE.Group();
    if (type === 'gold') {          // treble hook
      const m = goldM(), shaft = [], R = .5; for (let i = 0; i <= 10; i++) shaft.push(new V3(0, -.5 * i / 10, 0)); g.add(wireFromCurve(shaft, .03, .028, m));
      for (let k = 0; k < 3; k++) { const pts = [], th = k * TAU / 3, cx = .0; for (let i = 0; i <= 28; i++) { const u = i / 28, a = u * Math.PI * 1.05, rr = .25 * Math.sin(a * .95 + .2) * 1.2 + .02, y = -.5 - .3 * Math.sin(a * .9) - (u > .8 ? -.18 * (u - .8) : 0); pts.push(new V3(Math.cos(th) * (.28 * Math.sin(Math.min(a, 2.1) * .75) + 0), y - 0.0, Math.sin(th) * (.28 * Math.sin(Math.min(a, 2.1) * .75)))); }
        g.add(wireFromCurve(pts, .026, .008, m)); const e = pts[pts.length - 1], d = new V3().subVectors(pts[pts.length - 1], pts[pts.length - 3]).normalize(); barb(g, e.clone().addScaledVector(d, -.04), d, m, 1); }
      const eye = mesh(new THREE.TorusGeometry(.085, .022, 8, 24), m); eye.position.y = .08; g.add(eye); return g;
    }
    const big = type === 'big', m = big ? blued() : steel(), pts = big ? jCurve(.56, .3, Math.PI * 1.1, .34) : jCurve(.62, .2, Math.PI * 1.12, .22);
    g.add(wireFromCurve(pts, big ? .036 : .03, big ? .012 : .009, m)); const e = pts[pts.length - 1], d = new V3().subVectors(pts[pts.length - 1], pts[pts.length - 4]).normalize(); barb(g, e.clone().addScaledVector(d, -.07), d, m, big ? 1.3 : 1);
    const eye = mesh(new THREE.TorusGeometry(big ? .1 : .085, big ? .026 : .022, 8, 24), m); eye.position.y = .09; g.add(eye);
    const bd = mesh(new THREE.CylinderGeometry(.048, .048, .06, 12), m); bd.position.y = -.05; g.add(bd);
    return g;
  }

  // ---------- models ----------
  // 金币：亮金厚币身 + 凸起 ￥ 符号 + 内圈滚珠，和旧版鱼形图案完全区分
  MODEL.coin = () => {
    const g = new THREE.Group(), gold = PM({ color: 0xffc63a, metalness: 1, roughness: .2, clearcoat: .5, clearcoatRoughness: .16 }), face = PM({ color: 0xffe07a, metalness: 1, roughness: .28 }), bronze = PM({ color: 0x8f4e03, metalness: 1, roughness: .34 });
    const body = mesh(latheG([[0, .09], [.72, .09], [.79, .12], [.86, .17], [1.0, .17], [1.04, .13], [1.04, -.13], [1.0, -.17], [.86, -.17], [.79, -.12], [.72, -.09], [0, -.09]], 64), gold);
    const ft = mesh(new THREE.CylinderGeometry(.70, .70, .035, 64), face, 0, .10, 0), fb = mesh(new THREE.CylinderGeometry(.70, .70, .035, 64), face, 0, -.10, 0);
    const ring = mesh(new THREE.TorusGeometry(.715, .022, 10, 64), gold); ring.rotation.x = Math.PI / 2; ring.position.y = .125;
    const rect = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath(); return s; };
    const emb = (w, h, cx, cy, rz) => { const geo = new THREE.ExtrudeGeometry(rect(w, h), { depth: .06, bevelEnabled: true, bevelSize: .012, bevelThickness: .011, bevelSegments: 2 }); geo.rotateZ(rz); geo.rotateX(-Math.PI / 2); geo.translate(cx, .113, -cy); g.add(new THREE.Mesh(geo, bronze)); };
    emb(.13, .80, 0, -.20, 0);                                   // 竖笔
    emb(.13, .50, -.16, .37, .62); emb(.13, .50, .16, .37, -.62); // 两撇
    emb(.66, .11, 0, -.02, 0); emb(.66, .11, 0, -.22, 0);         // 两横
    for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; g.add(mesh(new THREE.SphereGeometry(.030, 10, 8), gold, Math.cos(a) * .80, .12, Math.sin(a) * .80)); }
    g.add(body, ft, fb, ring); g.rotation.set(1.08, .18, .06); return g;
  };
  // 钻石：16 面亮青宝石 + 金色腰圈与四爪镶嵌，轮廓和旧版裸宝石明显不同
  MODEL.gem = () => {
    const g = new THREE.Group(), stone = PM({ color: 0x35ccff, metalness: .06, roughness: .04, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 2.7, emissive: 0x0a5ec8, emissiveIntensity: .5, flatShading: true }), tableM = PM({ color: 0xe6fdff, metalness: 0, roughness: .01, clearcoat: 1, envMapIntensity: 3.4, emissive: 0x3ab0ff, emissiveIntensity: .38 }), bezel = PM({ color: 0xffc63a, metalness: 1, roughness: .2, clearcoat: .5 });
    const crown = mesh(new THREE.CylinderGeometry(.60, 1.0, .36, 16, 1), stone); crown.position.y = .25;
    const table = mesh(new THREE.CircleGeometry(.60, 16), tableM); table.rotation.x = -Math.PI / 2; table.position.y = .431;
    const pav = mesh(new THREE.ConeGeometry(1.0, .96, 16, 1), stone); pav.rotation.x = Math.PI; pav.position.y = -.48;
    const band = mesh(new THREE.CylinderGeometry(1.04, 1.04, .14, 16, 1, true), bezel);
    g.add(crown, table, pav, band);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4, p = mesh(new THREE.BoxGeometry(.11, .30, .11), bezel, Math.cos(a) * .92, .17, Math.sin(a) * .92); p.rotation.y = -a; g.add(p); }
    g.rotation.set(.24, .5, .10); return g;
  };
  MODEL.bolt = () => { const g = new THREE.Group(), sh = new THREE.Shape(); [[.2, 1.05], [-.62, -.12], [-.08, -.12], [-.32, -1.05], [.66, .22], [.06, .22], [.5, 1.05]].forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); sh.closePath();
    const e = new THREE.ExtrudeGeometry(sh, { depth: .28, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 4 }); e.translate(0, 0, -.14); g.add(mesh(e, PM({ color: 0x7fe06a, emissive: 0x2f9a38, emissiveIntensity: .7, roughness: .22, metalness: .1, clearcoat: 1 }))); g.rotation.set(.1, -.4, .1); return g; };
  MODEL.basket = () => { const g = Util.basket(); g.scale.setScalar(1); const h = mesh(new THREE.TorusGeometry(.62, .028, 8, 32, Math.PI), SM({ color: 0x8a5a24, roughness: .8 })); h.position.y = .9; g.add(h);
    try { const f = Fish3D.create('carp'); f.ctl.uAmp.value = .05; f.group.scale.setScalar(.95); f.group.position.set(.0, .98, .1); f.group.rotation.set(0, .5, 1.0); g.add(f.group); } catch (e) { } g.position.y = -.4; return g; };
  MODEL.shop = () => { const g = new THREE.Group(), body = SM({ color: 0x2f4d44, metalness: .45, roughness: .42 }), trim = PM({ color: 0xcfd6db, metalness: 1, roughness: .24 }), gold = PM({ color: 0xe0b447, metalness: 1, roughness: .24 });
    g.add(mesh(new THREE.BoxGeometry(1.7, .62, .95), body, 0, -.2, 0), mesh(new THREE.BoxGeometry(1.74, .24, .99), SM({ color: 0x3a5c52, metalness: .45, roughness: .4 }), 0, .23, 0));
    for (const x of [-.83, .83]) for (const z of [-.46, .46]) g.add(mesh(new THREE.BoxGeometry(.07, .9, .07), trim, x, 0, z)); const hd = mesh(new THREE.TorusGeometry(.34, .03, 8, 24, Math.PI), trim); hd.position.set(0, .36, 0); g.add(hd);
    for (const x of [-.45, .45]) g.add(mesh(new THREE.BoxGeometry(.16, .22, .05), gold, x, .1, .5));
    const lab = canvasTex(256, 128, (c, W, H) => { c.fillStyle = '#e8e2cf'; c.fillRect(0, 0, W, H); c.strokeStyle = '#2f4d44'; c.lineWidth = 6; c.strokeRect(6, 6, W - 12, H - 12); c.fillStyle = '#2f4d44'; c.font = 'bold 60px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TACKLE', W / 2, H / 2); }); const lp = mesh(new THREE.PlaneGeometry(.9, .45), SM({ map: lab, roughness: .6 })); lp.position.set(0, -.2, .481); g.add(lp); g.rotation.set(.3, -.5, 0); return g; };
  MODEL.book = () => { const g = new THREE.Group(), lea = canvasTex(128, 128, (c, W, H) => { c.fillStyle = '#16304e'; c.fillRect(0, 0, W, H); const r = PG.rng(3); for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(255,255,255,${r() * .05})`; c.fillRect(r() * W, r() * H, 2, 1); } }), cov = SM({ map: lea, roughness: .55 }), pages = SM({ color: 0xf0e8d2, roughness: .9 }), gold = PM({ color: 0xe0b447, metalness: 1, roughness: .28 });
    g.add(mesh(new THREE.BoxGeometry(1.2, 1.6, .12), cov, 0, 0, .3), mesh(new THREE.BoxGeometry(1.2, 1.6, .12), cov, 0, 0, -.3), mesh(new THREE.BoxGeometry(.14, 1.6, .72), cov, -.6, 0, 0), mesh(new THREE.BoxGeometry(1.08, 1.5, .5), pages, .03, 0, 0));
    const ex = new THREE.ExtrudeGeometry(fishShape(.8), { depth: .02, bevelEnabled: false }); const f = mesh(ex, gold); f.position.set(.05, .1, .365); g.add(f); g.add(mesh(new THREE.BoxGeometry(.8, .04, .02), gold, .05, -.45, .37)); g.rotation.set(.15, -.7, .08); return g; };
  MODEL.gear = () => { const g = new THREE.Group(), sh = new THREE.Shape(), n = 12; for (let i = 0; i < n; i++) { const a = i / n * TAU, w = TAU / n; [[a - w * .28, .8], [a - w * .14, 1], [a + w * .14, 1], [a + w * .28, .8]].forEach(([th, r], k) => { const x = Math.cos(th) * r, y = Math.sin(th) * r; (i === 0 && k === 0) ? sh.moveTo(x, y) : sh.lineTo(x, y); }); } sh.closePath(); const hole = new THREE.Path(); hole.absarc(0, 0, .32, 0, TAU, true); sh.holes.push(hole);
    g.add(mesh(new THREE.ExtrudeGeometry(sh, { depth: .26, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 3 }), PM({ color: 0xb8c2cc, metalness: 1, roughness: .3, clearcoat: .2 }), 0, 0, -.13)); g.rotation.set(.3, -.45, .1); return g; };
  MODEL.lock = () => { const g = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(-.5, -.35); sh.lineTo(.5, -.35); sh.lineTo(.5, .35); sh.lineTo(-.5, .35); sh.closePath(); g.add(mesh(new THREE.ExtrudeGeometry(sh, { depth: .3, bevelEnabled: true, bevelSize: .07, bevelThickness: .07, bevelSegments: 3 }), PM({ color: 0x8c98a4, metalness: 1, roughness: .32 }), 0, -.2, -.15)); const t = mesh(new THREE.TorusGeometry(.3, .07, 10, 28, Math.PI), PM({ color: 0xc6cfd8, metalness: 1, roughness: .22 })); t.position.set(0, .15, 0); g.add(t); g.rotation.set(.2, -.4, 0); return g; };
  MODEL.worm = () => { const g = new THREE.Group(), curve = new THREE.CatmullRomCurve3([new V3(-.9, .1, .1), new V3(-.5, .35, -.1), new V3(-.1, .08, .12), new V3(.3, .38, -.05), new V3(.62, .12, .1), new V3(.9, .3, 0)]), N = 46, a = SM({ color: 0xd98a84, roughness: .36 }), b = SM({ color: 0xc87068, roughness: .42 }), cl = SM({ color: 0xe8aaa0, roughness: .3 });
    for (let i = 0; i <= N; i++) { const u = i / N, p = curve.getPoint(u), r = .105 * (.55 + .45 * Math.sin(Math.PI * Math.min(1, u * 1.08 + .02))) * (u < .06 ? .8 : 1), s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), (u > .2 && u < .3) ? cl : i % 2 ? a : b); s.position.copy(p); s.scale.set(1.25, 1, 1); g.add(s); }
    const dirt = mesh(noisySphere(.72, .55, 3, 3), SM({ color: 0x4a3322, roughness: 1 }), 0, -.12, 0); dirt.scale.set(1.35, .26, .9); g.add(dirt); for (let i = 0; i < 10; i++) { const p = mesh(noisySphere(.05 + .03 * (i % 3), .4, i, 1), SM({ color: 0x8a8378, roughness: .9 }), -.9 + i * .2, -.02, (i % 2 ? .4 : -.4)); g.add(p); } g.rotation.set(.5, -.2, 0); g.position.y = -.1; return g; };
  const glass = (o) => PM(Object.assign({ color: 0xd6ecf4, metalness: 0, roughness: .04, transparent: true, opacity: .3, envMapIntensity: 1.8, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }, o || {}));
  MODEL.sweet = () => { const g = new THREE.Group(), jar = mesh(latheG([[0, -.6], [.62, -.6], [.7, -.55], [.72, .1], [.66, .3], [.42, .42], [.38, .62], [.4, .66]], 36), glass()); jar.renderOrder = 2;
    const dough = SM({ color: 0xe7c673, roughness: .72 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = i < 6 ? .3 : 0, s = mesh(noisySphere(.24 + .03 * (i % 3), .5, i * 3, 3), dough, Math.cos(a) * r, -.34 + (i < 6 ? 0 : .2) + .06 * (i % 2), Math.sin(a) * r); g.add(s); }
    const lid = mesh(latheG([[0, .0], [.44, 0], [.46, .02], [.46, .16], [.42, .18], [0, .18]], 30), PM({ color: 0xd8a24a, metalness: 1, roughness: .3 })); lid.position.set(.95, -.5, .3); g.add(jar, lid); g.rotation.set(.25, -.4, 0); return g; };
  MODEL.secret = () => { const g = new THREE.Group(), fl = mesh(latheG([[0, -.7], [.5, -.62], [.74, -.2], [.7, .2], [.3, .5], [.18, .74], [.18, 1.0], [.22, 1.04]], 36), glass({ opacity: .28 })); fl.renderOrder = 2;
    const liq = mesh(latheG([[0, -.66], [.46, -.58], [.68, -.2], [.64, .12], [0, .14]], 32), PM({ color: 0x8a42f0, emissive: 0x7a2ee0, emissiveIntensity: 1.1, roughness: .25, clearcoat: 1 })); const cork = mesh(new THREE.CylinderGeometry(.2, .15, .26, 16), SM({ color: 0xb98450, roughness: .9 }), 0, 1.12, 0);
    g.add(fl, liq, cork); for (let i = 0; i < 9; i++) { const s = mesh(new THREE.SphereGeometry(.035 + .02 * (i % 3), 8, 6), new THREE.MeshBasicMaterial({ color: 0xd8b8ff }), Math.cos(i * 2.1) * .35, -.4 + i * .06, Math.sin(i * 2.1) * .3); g.add(s); } g.rotation.set(.1, .3, -.08); g.position.y = -.2; return g; };
  MODEL.energy = () => { const g = new THREE.Group(), lab = canvasTex(256, 128, (c, W, H) => { c.fillStyle = '#12261c'; c.fillRect(0, 0, W, H); c.fillStyle = '#7fe06a'; c.beginPath(); c.moveTo(150, 14); c.lineTo(96, 70); c.lineTo(126, 70); c.lineTo(108, 116); c.lineTo(166, 56); c.lineTo(134, 56); c.lineTo(158, 14); c.fill(); }), body = mesh(latheG([[0, -.9], [.4, -.9], [.46, -.84], [.46, .25], [.36, .5], [.16, .66], [.14, .92], [.17, .95]], 40), glass({ color: 0x4a9a62, opacity: .45 }));
    body.renderOrder = 2; const liq = mesh(latheG([[0, -.86], [.38, -.86], [.43, -.8], [.43, .22], [.3, .42], [0, .44]], 36), PM({ color: 0x8cf08a, emissive: 0x3aa04a, emissiveIntensity: .5, roughness: .2 })); const band = mesh(new THREE.CylinderGeometry(.475, .475, .6, 40, 1, true), SM({ map: lab, roughness: .55, side: THREE.DoubleSide })); band.position.y = -.28;
    const cap = mesh(new THREE.CylinderGeometry(.2, .2, .13, 20), PM({ color: 0xd9b24a, metalness: 1, roughness: .25 }), 0, .99, 0); g.add(liq, body, band, cap); g.rotation.set(.1, 1.0, -.12); g.position.y = -.05; return g; };
  MODEL.hourglass = () => { const g = new THREE.Group(), wood = SM({ color: 0x7a4a24, roughness: .6 }), gl = mesh(latheG([[0, -.95], [.5, -.78], [.56, -.5], [.3, -.12], [.06, -.03], [.06, .03], [.3, .12], [.56, .5], [.5, .78], [0, .95]], 40), glass({ opacity: .26 })); gl.renderOrder = 2;
    const sandM = SM({ color: 0xe6bf6a, roughness: 1 }), top = mesh(latheG([[0, .12], [.28, .3], [.46, .62], [.0, .62]], 28), sandM), bot = mesh(latheG([[0, -.9], [.44, -.78], [.4, -.6], [.2, -.46], [0, -.4]], 28), sandM), fall = mesh(new THREE.CylinderGeometry(.012, .012, .5, 6), sandM, 0, -.2, 0); g.add(gl, top, bot, fall);
    for (const y of [-1.05, 1.05]) g.add(mesh(new THREE.CylinderGeometry(.74, .74, .1, 32), wood, 0, y, 0)); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; g.add(mesh(new THREE.CylinderGeometry(.04, .04, 2.1, 10), PM({ color: 0xc8a050, metalness: .8, roughness: .35 }), Math.cos(a) * .62, 0, Math.sin(a) * .62)); } g.rotation.set(.1, .5, .12); return g; };
  MODEL.refill = () => { const g = new THREE.Group(), body = PM({ color: 0x27343f, metalness: .9, roughness: .35 }), glow = new THREE.MeshBasicMaterial({ color: 0x6fe88a });
    g.add(mesh(new THREE.CylinderGeometry(.6, .6, 1.5, 36), body), mesh(new THREE.CylinderGeometry(.34, .34, .24, 24), PM({ color: 0xd0d6dc, metalness: 1, roughness: .25 }), 0, .87, 0)); for (const y of [-.55, .55]) g.add(mesh(new THREE.TorusGeometry(.605, .03, 8, 40), glow, 0, y, 0).rotateX(Math.PI / 2));
    const sh = new THREE.Shape(); [[.14, .5], [-.3, -.04], [-.04, -.04], [-.18, -.5], [.32, .1], [.04, .1], [.26, .5]].forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); sh.closePath(); const bz = mesh(new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: false }), PM({ color: 0x7fe06a, emissive: 0x3aa83a, emissiveIntensity: 1 })); bz.position.set(0, .0, .6); g.add(bz); g.rotation.set(.15, -.7, 0); return g; };
  MODEL.lockc = MODEL.lock;
  // ---- fishing gear ----
  MODEL.sonar = () => { const g = new THREE.Group(), body = PM({ color: 0x1f2a33, metalness: .55, roughness: .42, clearcoat: .4 }), scr = canvasTex(256, 192, (c, W, H) => { c.fillStyle = '#04141c'; c.fillRect(0, 0, W, H); const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0e4a5e'); gr.addColorStop(1, '#041a24'); c.fillStyle = gr; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(120,230,255,.25)'; c.lineWidth = 1; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(0, i * H / 5); c.lineTo(W, i * H / 5); c.stroke(); }
      c.strokeStyle = '#7fe6ff'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x < W; x += 4) { const y = H * .82 + Math.sin(x * .05) * 8 + Math.sin(x * .13) * 4; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); for (const [x, y, r] of [[70, 80, 9], [150, 60, 6], [190, 110, 11], [110, 120, 5]]) { c.fillStyle = '#ffe28a'; c.beginPath(); c.ellipse(x, y, r * 1.6, r * .7, 0, 0, 6.3); c.fill(); c.fillStyle = 'rgba(255,226,138,.3)'; c.beginPath(); c.ellipse(x, y, r * 2.6, r * 1.2, 0, 0, 6.3); c.fill(); } }),
      rr = (w, h, r, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 4 }); };
    g.add(mesh(rr(1.7, 1.2, .16, .22), body, 0, 0, -.11)); const sc = mesh(new THREE.PlaneGeometry(1.36, .96), new THREE.MeshBasicMaterial({ map: scr }), 0, .0, .2); g.add(sc); g.add(mesh(new THREE.TorusGeometry(.02, .02, 6, 6), body));
    for (let i = 0; i < 3; i++) g.add(mesh(new THREE.CylinderGeometry(.06, .06, .04, 16), PM({ color: 0xd8dde2, metalness: 1, roughness: .3 }), -.5 + i * .5, -.7, .18).rotateX(Math.PI / 2));
    const cable = new THREE.CatmullRomCurve3([new V3(.7, .6, 0), new V3(1.1, .9, .1), new V3(1.5, .3, .2), new V3(1.3, -.5, .3)]); g.add(mesh(new THREE.TubeGeometry(cable, 24, .035, 8), SM({ color: 0x111111, roughness: .6 }))); g.add(mesh(new THREE.SphereGeometry(.17, 20, 14), PM({ color: 0xe0a030, metalness: .4, roughness: .35 }), 1.3, -.58, .3)); g.rotation.set(-.35, .45, 0); g.position.set(-.2, .05, 0); return g; };
  const groundModel = (hex, css) => () => { const g = new THREE.Group(), tin = canvasTex(256, 128, (c, W, H) => { c.fillStyle = css; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,.88)'; c.fillRect(0, 44, W, 40); c.fillStyle = css; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.fillText('BAIT', W * .25, 76); c.fillText('BAIT', W * .75, 76); }),
      wall = mesh(latheG([[0, -.8], [.68, -.8], [.72, -.74], [.72, .7], [.68, .74], [0, .74]], 40), PM({ color: hex, metalness: .5, roughness: .38, clearcoat: .5 })), lab = mesh(new THREE.CylinderGeometry(.735, .735, .8, 48, 1, true), SM({ map: tin, roughness: .5, side: THREE.DoubleSide }), 0, -.02, 0);
    const rim = mesh(new THREE.TorusGeometry(.7, .045, 10, 48), PM({ color: 0xcfd5da, metalness: 1, roughness: .28 }), 0, .76, 0).rotateX(Math.PI / 2); rim.position.y = .76; g.add(wall, lab, rim);
    for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt(i / 46) * .6, s = mesh(noisySphere(.07 + .03 * (i % 3), .5, i, 2), SM({ color: new THREE.Color(hex).offsetHSL((i % 5) * .01, -.1, .15 + (i % 3) * .06), roughness: .9 }), Math.cos(a) * r, .74 + .08 * (1 - r / .6), Math.sin(a) * r); g.add(s); } g.rotation.set(.35, -.5, 0); g.position.y = -.1; return g; };
  MODEL.g_fish = groundModel(0x9a3a2a, '#8a3224'); MODEL.g_wine = groundModel(0xb8872a, '#a8761e'); MODEL.g_sweet = groundModel(0xc9627e, '#b84a68');
  MODEL.baro = () => { const g = new THREE.Group(), brass = PM({ color: 0xc89a48, metalness: 1, roughness: .3, clearcoat: .3 }), face = canvasTex(256, 256, (c, W, H) => { c.fillStyle = '#efe6cf'; c.beginPath(); c.arc(128, 128, 126, 0, 6.3); c.fill(); c.strokeStyle = '#2a2018'; c.fillStyle = '#2a2018'; for (let i = 0; i <= 40; i++) { const a = Math.PI * .8 + i / 40 * Math.PI * 1.4, big = i % 5 === 0, r0 = big ? 92 : 104; c.lineWidth = big ? 3 : 1.5; c.beginPath(); c.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); c.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116); c.stroke(); }
      c.font = 'bold 22px serif'; c.textAlign = 'center'; c.fillText('晴', 128, 70); c.fillText('雨', 128, 206); c.font = '16px serif'; c.fillText('hPa', 128, 168); c.strokeStyle = '#a83a2a'; c.lineWidth = 4; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(-1.0) * 84, 128 + Math.sin(-1.0) * 84); c.stroke(); c.fillStyle = '#2a2018'; c.beginPath(); c.arc(128, 128, 8, 0, 6.3); c.fill(); });
    const disc = mesh(new THREE.CircleGeometry(.96, 48), new THREE.MeshBasicMaterial({ map: face }), 0, 0, .2); g.add(mesh(new THREE.CylinderGeometry(1.08, 1.08, .4, 48), brass).rotateX(Math.PI / 2), mesh(new THREE.TorusGeometry(1.03, .09, 14, 56), brass, 0, 0, .22), disc);
    const dome = mesh(new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, .35), glass({ opacity: .18 }), 0, 0, -.45); dome.rotation.x = Math.PI / 2; dome.scale.set(.98, .5, .98); dome.position.z = .1; dome.renderOrder = 2; g.add(dome, mesh(new THREE.TorusGeometry(.18, .05, 10, 24), brass, 0, 1.2, 0)); g.rotation.set(-.2, .5, 0); return g; };
  MODEL.glasses = () => { const g = new THREE.Group(), frame = PM({ color: 0x15181c, metalness: .3, roughness: .35, clearcoat: .6 }), lens = PM({ color: 0x3a2a14, metalness: .2, roughness: .05, clearcoat: 1, transparent: true, opacity: .82, envMapIntensity: 2.4 });
    for (const sx of [-1, 1]) { const l = mesh(new THREE.SphereGeometry(.62, 36, 20), lens, sx * .78, 0, .06); l.scale.set(1, .78, .14); g.add(l); const f = mesh(new THREE.TorusGeometry(.62, .055, 12, 48), frame, sx * .78, 0, .06); f.scale.set(1, .78, 1); g.add(f);
      const arm = new THREE.CatmullRomCurve3([new V3(sx * 1.38, .12, .02), new V3(sx * 1.46, .08, -.5), new V3(sx * 1.4, -.12, -1.1), new V3(sx * 1.3, -.34, -1.4)]); g.add(mesh(new THREE.TubeGeometry(arm, 20, .045, 8), frame)); }
    const br = new THREE.CatmullRomCurve3([new V3(-.2, .08, .06), new V3(0, .2, .1), new V3(.2, .08, .06)]); g.add(mesh(new THREE.TubeGeometry(br, 12, .05, 8), frame)); g.rotation.set(.25, -.65, 0); g.position.y = -.05; return g; };
  MODEL.line = () => { const g = new THREE.Group(), metal = PM({ color: 0xc8d0d6, metalness: 1, roughness: .25 }), wind = canvasTex(256, 64, (c, W, H) => { c.fillStyle = '#6fd0a8'; c.fillRect(0, 0, W, H); for (let i = 0; i < 400; i++) { c.strokeStyle = `rgba(${40 + Math.random() * 60},${150 + Math.random() * 80},${110 + Math.random() * 50},.55)`; c.lineWidth = 1; c.beginPath(); const y = Math.random() * H; c.moveTo(0, y); c.lineTo(W, y + (Math.random() - .5) * 3); c.stroke(); } });
    wind.wrapS = wind.wrapT = THREE.RepeatWrapping; g.add(mesh(new THREE.CylinderGeometry(.82, .82, .78, 56), SM({ map: wind, roughness: .5 })), mesh(latheG([[0, .4], [.12, .4], [.96, .44], [1.0, .5], [.98, .56], [.14, .5], [0, .5]], 48), metal), mesh(latheG([[0, -.4], [.12, -.4], [.96, -.44], [1.0, -.5], [.98, -.56], [.14, -.5], [0, -.5]], 48), metal), mesh(new THREE.CylinderGeometry(.17, .17, 1.2, 24), PM({ color: 0x2a3138, metalness: .8, roughness: .35 })));
    const tail = new THREE.CatmullRomCurve3([new V3(.82, .1, 0), new V3(1.2, .0, .5), new V3(1.5, -.4, 1.0), new V3(1.2, -.7, 1.4)]); g.add(mesh(new THREE.TubeGeometry(tail, 24, .02, 6), SM({ color: 0x8fe0c0, roughness: .4 }))); g.rotation.set(1.15, .3, .35); return g; };
  MODEL.net = () => { const g = new THREE.Group(), alu = PM({ color: 0xb9c2c9, metalness: 1, roughness: .28 }), grip = SM({ color: 0x1c2024, roughness: .8 });
    const ring = mesh(new THREE.TorusGeometry(.78, .045, 12, 56), alu, 0, 0, 0); g.add(ring); const bag = new THREE.SphereGeometry(.78, 18, 12, 0, TAU, Math.PI / 2, Math.PI * .5); bag.scale(1, 1.15, 1); const wf = new THREE.LineSegments(new THREE.WireframeGeometry(bag), new THREE.LineBasicMaterial({ color: 0xcfe0d0, transparent: true, opacity: .8 })); wf.rotation.x = Math.PI; wf.position.y = 0; g.add(wf);
    const bg = mesh(bag, glass({ color: 0xcfe0d0, opacity: .1 }), 0, 0, 0); bg.rotation.x = Math.PI; g.add(bg); const h = mesh(new THREE.CylinderGeometry(.05, .05, 2.5, 14), alu, 0, 0, 1.9).rotateX(Math.PI / 2); h.position.set(0, 0, .78 + 1.25); g.add(h); const gr = mesh(new THREE.CylinderGeometry(.075, .075, .8, 14), grip).rotateX(Math.PI / 2); gr.position.set(0, 0, 3.2); g.add(gr);
    g.rotation.set(-.9, .5, 0); g.position.set(0, .2, -1.2); return g; };
  for (const k of ['bamboo', 'carbon', 'titan']) MODEL['rod_' + k] = () => { const r = Rod.build(k), g = r.group; r.layout(new V3(-1.0, -.7, 0), new V3(1, .78, .02), .1, 0, .62); g.userData.rod = r; return g; };
  for (const k of ['iron', 'big', 'gold']) MODEL['hook_' + k] = () => { const h = hook(k); h.rotation.set(.1, .5, 0); h.position.y = .5; return h; };

  // ---------- studio lighting + thumbnails ----------
  function makeStudio() {
    const sc = new THREE.Scene(), mk = (w, h, c, i, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: 0x1a2c3c, side: THREE.BackSide })));
    mk(14, 10, 0xffffff, 7, -9, 12, 10); mk(8, 14, 0xcfe6ff, 5, 14, 3, 6); mk(18, 3, 0xffe6c0, 6, 0, -4, 14); mk(10, 10, 0x6fb8ff, 3, 0, 14, -14); mk(6, 8, 0xffffff, 4, 0, 4, -16);
    const pm = new THREE.PMREMGenerator(R), rt = pm.fromScene(sc, .02); pm.dispose(); return rt.texture;
  }
  function fit(model, cam, rad) { const box = new THREE.Box3().setFromObject(model), c = box.getCenter(new V3()), s = box.getBoundingSphere(new THREE.Sphere()); const d = s.radius / Math.sin(cam.fov * Math.PI / 360) * 1.04; cam.position.set(c.x, c.y + s.radius * .08, c.z + d); cam.lookAt(c); cam.near = d * .1; cam.far = d * 4; cam.updateProjectionMatrix(); }
  function thumb(name, px = 192) {
    const key = name + px; if (cache[key]) return cache[key]; if (!R || !MODEL[name]) return null;
    if (!studio) studio = makeStudio();
    const sc = new THREE.Scene(); sc.environment = studio; sc.environmentIntensity = 1.0; const model = MODEL[name](); sc.add(model);
    const k = new THREE.DirectionalLight(0xfff0dc, 2.6); k.position.set(-2, 3, 4); sc.add(k); const rim = new THREE.DirectionalLight(0x9cc8ff, 1.6); rim.position.set(3, 1.5, -3); sc.add(rim); sc.add(new THREE.AmbientLight(0x8aa4c0, .35));
    const cam = new THREE.PerspectiveCamera(26, 1, .1, 100); fit(model, cam);
    const rt = new THREE.WebGLRenderTarget(px, px, { type: THREE.UnsignedByteType }), pc = R.getClearColor(new THREE.Color()), pa = R.getClearAlpha(), pt = R.toneMapping; R.toneMapping = THREE.NoToneMapping; R.setClearColor(0x000000, 0); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.setRenderTarget(null); R.setClearColor(pc, pa); R.toneMapping = pt;
    const buf = new Uint8Array(px * px * 4); R.readRenderTargetPixels(rt, 0, 0, px, px, buf);
    const lut = new Uint8Array(256); for (let i = 0; i < 256; i++) { let v = i / 255 * 1.2; v = Math.min(1, v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14)); lut[i] = Math.round(Math.pow(v, 1 / 2.2) * 255); }
    for (let i = 0; i < buf.length; i += 4) { buf[i] = lut[buf[i]]; buf[i + 1] = lut[buf[i + 1]]; buf[i + 2] = lut[buf[i + 2]]; }
    const cv = Platform.createCanvas(px, px), g = cv.getContext('2d'), img = g.createImageData(px, px); for (let y = 0; y < px; y++) img.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4); g.putImageData(img, 0, 0);
    rt.dispose(); model.traverse(o => { if (o.geometry) o.geometry.dispose(); }); return cache[key] = cv;
  }
  return { init(r) { R = r; }, names: () => Object.keys(MODEL), thumb, has: n => !!MODEL[n], model: n => MODEL[n](), hook, taperTube, MODEL, get studio() { if (!studio && R) studio = makeStudio(); return studio; } };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Items3D = Items3D;
