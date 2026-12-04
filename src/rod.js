'use strict';
// rod.js — realistic fishing rods built from math: tapered blank in 14 segments that bends under load, a lathed cork / EVA grip,
// wire guides on wrapped feet, a spinning reel (body, wound spool, bail, folding handle). Three styles that look and feel different:
//   bamboo  — warm cane with dark nodes, cork grip, brass reel
//   carbon  — woven black carbon (twill texture), red thread wraps, EVA grip, black reel
//   titan   — brushed titanium with blue anodised rings, gold guides and gold reel
// Used by the first-person view, the menu scene and the shop/warehouse thumbnails.
const Rod = (() => {
  const V3 = THREE.Vector3, SEG = 14;
  const STYLE = {
    bamboo: { len: 3.0, r0: .0185, r1: .0045, blank: 0xb9a653, rough: .62, metal: 0, nodes: true, grip: 'cork', guide: 0x9a8a60, gm: .7, wrap: 0x4a2c12, reel: 0xb48a3a, reelM: .9, spool: 0xd6c9a0, ring: 0x7a5a2a },
    carbon: { len: 3.3, r0: .0145, r1: .0035, blank: 0x1a1d21, rough: .3, metal: .35, carbon: true, grip: 'eva', guide: 0xcfd6dc, gm: 1, wrap: 0xa8281f, reel: 0x23272c, reelM: .8, spool: 0x8a9096, ring: 0xa8281f },
    titan: { len: 3.5, r0: .016, r1: .004, blank: 0xd2dae2, rough: .2, metal: 1, grip: 'dark', guide: 0xe4c36a, gm: 1, wrap: 0x2c6fd6, reel: 0xe0b955, reelM: 1, spool: 0xf0e2b0, ring: 0x2c6fd6 }
  };
  const tx = {};
  function canvasTex(w, h, draw, rx, ry) { const c = Platform.createCanvas(w, h), g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = 4; return t; }
  const carbonTex = () => tx.c || (tx.c = canvasTex(64, 64, (g, W, H) => { g.fillStyle = '#15181c'; g.fillRect(0, 0, W, H); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const on = ((x + y) >> 1) & 1; g.fillStyle = on ? '#2c3138' : '#101316'; g.fillRect(x * 4, y * 4, 4, 4); g.strokeStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(x * 4, y * 4 + (on ? 0 : 4)); g.lineTo(x * 4 + 4, y * 4 + (on ? 4 : 0)); g.stroke(); } }, 2, 14));
  const corkTex = () => tx.k || (tx.k = canvasTex(128, 128, (g, W, H) => { g.fillStyle = '#c69a62'; g.fillRect(0, 0, W, H); const R = PG.rng(5); for (let i = 0; i < 900; i++) { g.fillStyle = R() < .5 ? 'rgba(96,58,24,.45)' : 'rgba(240,206,150,.5)'; g.beginPath(); g.arc(R() * W, R() * H, .6 + R() * 2.2, 0, 6.3); g.fill(); } }, 2, 1));
  const evaTex = () => tx.e || (tx.e = canvasTex(64, 64, (g, W, H) => { g.fillStyle = '#17191c'; g.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(0, i * 1.1, W, .5); } }, 1, 1));
  const M = (o) => new THREE.MeshStandardMaterial(o);

  // ---- parts ----
  function lathe(pts, seg = 28) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); }
  function buildReel(S) {                   // forward is -Z, up +Y; ~0.11 m across
    const g = new THREE.Group(), body = M({ color: S.reel, metalness: S.reelM, roughness: .32 }), dark = M({ color: 0x15181b, metalness: .6, roughness: .45 }), steel = M({ color: 0xd8dde2, metalness: 1, roughness: .22 });
    const b = new THREE.Mesh(lathe([[0, .0], [.04, .0], [.052, .012], [.054, .05], [.044, .085], [.02, .095], [0, .095]].map(p => [p[0], p[1] - .05])), body); b.rotation.x = Math.PI / 2; b.scale.set(1, 1, 1); g.add(b);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(.016, .02, .09), dark); foot.position.set(0, .06, -.01); g.add(foot);
    const spool = new THREE.Mesh(lathe([[0, 0], [.058, 0], [.062, .008], [.06, .05], [.046, .056], [.0, .056]], 32), M({ color: S.spool, metalness: S.reelM > .7 ? .9 : .4, roughness: .3 })); spool.rotation.x = -Math.PI / 2; spool.position.set(0, -.012, -.068); g.add(spool);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .036, 28), M({ color: 0xe9f0f2, roughness: .85 })); line.rotation.x = Math.PI / 2; line.position.set(0, -.012, -.092); g.add(line);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .07, 8), steel); arm.rotation.z = Math.PI / 2; arm.position.set(.052, -.01, .0); g.add(arm);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .085, 8), steel); hl.position.set(.088, -.052, 0); g.add(hl);
    const kn = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), dark); kn.position.set(.088, -.098, 0); g.add(kn);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(.06, .0035, 6, 20, Math.PI), steel); bail.position.set(0, -.012, -.105); bail.rotation.z = Math.PI / 2; g.add(bail);
    return g;
  }
  function build(styleId) {
    const S = STYLE[styleId] || STYLE.bamboo, group = new THREE.Group(), pts = []; for (let i = 0; i <= SEG; i++) pts.push(new V3());
    const blankMat = M({ color: S.blank, roughness: S.rough, metalness: S.metal, map: S.carbon ? carbonTex() : null }), segs = [];
    for (let i = 0; i < SEG; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), blankMat); group.add(m); segs.push(m); }
    const gripMat = M({ color: 0xffffff, map: S.grip === 'cork' ? corkTex() : evaTex(), roughness: .9 }), grip = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20), S.grip === 'dark' ? M({ color: 0x15181b, roughness: .5, metalness: .3 }) : gripMat); group.add(grip);
    const capM = M({ color: S.reel, metalness: .9, roughness: .3 }), buttCap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), capM), ferrule = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16), capM); group.add(buttCap, ferrule);
    const nodes = []; if (S.nodes) for (let k = 0; k < 6; k++) { const n = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14), M({ color: 0x5a4018, roughness: .8 })); group.add(n); nodes.push(n); }
    const rings = []; if (!S.nodes) for (let k = 0; k < 4; k++) { const n = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16), M({ color: S.ring, metalness: styleId === 'titan' ? .8 : .1, roughness: .35 })); group.add(n); rings.push(n); }
    const guides = [], gM = M({ color: S.guide, metalness: S.gm, roughness: .22 }), wM = M({ color: S.wrap, roughness: .6 });
    for (const f of [.3, .46, .6, .72, .84, .96]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .13, 6, 18), gM), foot = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 1, 6), gM), wrap = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12), wM); group.add(ring, foot, wrap); guides.push({ f, ring, foot, wrap }); }
    const reel = buildReel(S); group.add(reel);
    const tip = new THREE.Mesh(new THREE.TorusGeometry(.0065, .0016, 6, 14), gM); group.add(tip);
    const up = new V3(0, 1, 0), tmp = new V3(), dirv = new V3(), fwd = new V3(0, 0, -1), zq = new THREE.Quaternion();
    function seg(mesh, a, b, rA, rB) { mesh.position.copy(a).add(b).multiplyScalar(.5); tmp.subVectors(b, a); const L = tmp.length(); mesh.scale.set((rA + rB) / 2, L, (rA + rB) / 2); mesh.quaternion.setFromUnitVectors(up, tmp.normalize()); }
    const at = (f, out) => { const k = f * SEG, i = Math.min(SEG - 1, Math.floor(k)); return out.lerpVectors(pts[i], pts[i + 1], k - i); };
    // base: handle butt, dir: initial direction, bend: tip droop under load, lat: sideways bow
    function layout(base, dir, bend = .12, lat = 0, scale = 1) {
      const L = S.len * scale, d0 = dirv.copy(dir).normalize();
      for (let i = 0; i <= SEG; i++) { const s = i / SEG; pts[i].copy(base).addScaledVector(d0, s * L); pts[i].y -= (bend * s * s * s * 1.2 + bend * s * s * .35) * scale; pts[i].x += lat * s * s * .5 * scale; }
      const gl = 2.2;      // grip occupies the first ~2 segments
      for (let i = 0; i < SEG; i++) { const r0 = THREE.MathUtils.lerp(S.r0, S.r1, i / SEG) * scale, r1 = THREE.MathUtils.lerp(S.r0, S.r1, (i + 1) / SEG) * scale; seg(segs[i], pts[i], pts[i + 1], r0, r1); segs[i].visible = true; }
      at(0, tmp); const gEnd = new V3(); at(gl / SEG, gEnd); const gd = new V3().subVectors(gEnd, pts[0]), gLen = gd.length(), gq = new THREE.Quaternion().setFromUnitVectors(up, gd.clone().normalize());
      grip.position.copy(pts[0]).add(gEnd).multiplyScalar(.5); grip.scale.set(.0235 * scale, gLen, .0235 * scale); grip.quaternion.copy(gq);
      buttCap.position.copy(pts[0]).addScaledVector(gd.normalize(), -.004); buttCap.scale.set(.025 * scale, .02 * scale, .025 * scale);
      ferrule.position.copy(gEnd); ferrule.scale.set(.0225 * scale, .03 * scale, .0225 * scale); ferrule.quaternion.copy(gq);
      segs[0].visible = segs[1].visible = false;   // the grip replaces the first two blank segments
      const p = new V3(), q = new V3(), sd = new V3(), perp = new V3(), qr = new THREE.Quaternion();
      nodes.forEach((n, k) => { const f = .22 + k * .13; at(f, p); at(f + .02, q); sd.subVectors(q, p); n.position.copy(p); n.scale.set((THREE.MathUtils.lerp(S.r0, S.r1, f) * 1.28) * scale, .012 * scale, (THREE.MathUtils.lerp(S.r0, S.r1, f) * 1.28) * scale); n.quaternion.setFromUnitVectors(up, sd.normalize()); });
      rings.forEach((n, k) => { const f = .17 + k * .045; at(f, p); at(f + .02, q); sd.subVectors(q, p); n.position.copy(p); const r = THREE.MathUtils.lerp(S.r0, S.r1, f) * 1.14 * scale; n.scale.set(r, .014 * scale, r); n.quaternion.setFromUnitVectors(up, sd.normalize()); });
      guides.forEach(({ f, ring, foot, wrap }) => { at(f, p); at(f + .012, q); sd.subVectors(q, p).normalize(); const r = THREE.MathUtils.lerp(S.r0, S.r1, f) * scale, h = (.016 + (1 - f) * .018) * scale;
        perp.set(0, 1, 0).addScaledVector(sd, -sd.y).normalize(); ring.position.copy(p).addScaledVector(perp, r + h); ring.scale.setScalar(h * .92); ring.quaternion.setFromUnitVectors(new V3(0, 0, 1), sd);
        foot.position.copy(p).addScaledVector(perp, r + h * .45); foot.scale.set(h * .09, h * 1.1, h * .09); foot.quaternion.setFromUnitVectors(up, perp);
        wrap.position.copy(p); wrap.scale.set(r * 1.2, .03 * scale, r * 1.2); wrap.quaternion.setFromUnitVectors(up, sd); });
      at(1, p); at(.985, q); sd.subVectors(p, q).normalize(); tip.position.copy(p); tip.scale.setScalar(scale); tip.quaternion.setFromUnitVectors(new V3(0, 0, 1), sd);
      // reel hangs under the rod just ahead of the grip
      at(.145, p); at(.165, q); sd.subVectors(q, p).normalize(); reel.position.copy(p).add(new V3(0, -.052 * scale, 0)); reel.scale.setScalar(scale * 1.15); zq.setFromUnitVectors(fwd, sd); reel.quaternion.copy(zq);
    }
    return { group, pts, layout, style: S, tip: out => out.copy(pts[SEG]), reel };
  }
  return { build, STYLE, SEG };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Rod = Rod;
