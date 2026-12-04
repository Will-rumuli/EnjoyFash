'use strict';
// util.js — small shared helpers
const Util = (() => {
  const V3 = THREE.Vector3;
  // merge BufferGeometries (all must have position/normal; optional per-geo color tint becomes a vertex color)
  function merge(list) {
    let nv = 0, ni = 0; for (const { g } of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0;
    for (const { g, m, color } of list) {
      const gg = g.clone(); if (m) gg.applyMatrix4(m); const c = gg.attributes.position.count, p = gg.attributes.position.array, n = gg.attributes.normal.array;
      pos.set(p, vo * 3); nor.set(n, vo * 3); for (let i = 0; i < c; i++) { col[(vo + i) * 3] = color[0]; col[(vo + i) * 3 + 1] = color[1]; col[(vo + i) * 3 + 2] = color[2]; }
      if (gg.index) { const ia = gg.index.array; for (let i = 0; i < ia.length; i++) idx[io + i] = ia[i] + vo; io += ia.length; } else { for (let i = 0; i < c; i++) idx[io + i] = vo + i; io += c; }
      vo += c;
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
  }
  const M = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
  const lin = (r, g, b) => [Math.pow(r, 2.2), Math.pow(g, 2.2), Math.pow(b, 2.2)];
  // broadleaf tree: displaced noisy crown blobs with mottled vertex colour (reads as foliage mass), tapered trunk
  function tree(seed, leaf = [.075, .15, .045], detail = 3) {
    const R = PG.rng(seed), L = [];
    L.push({ g: new THREE.CylinderGeometry(.14, .3, 3.0, 7, 3), m: M(0, 1.5, 0), color: [.07, .045, .03] });
    const blobs = [];
    for (let i = 0; i < 6; i++) { const s = 1.5 - i * .1 + R() * .4, a = i * 1.1 + R(); blobs.push([Math.cos(a) * (.4 + R() * .9), 3.2 + R() * 2.2 + i * .15, Math.sin(a) * (.4 + R() * .9), s]); }
    const m = merge(L), parts = [m];
    for (const [x, y, z, s] of blobs) {
      const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, sn = new Float32Array(p.count * 3), c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i); sn[i * 3] = vx; sn[i * 3 + 1] = vy * .6 + .4; sn[i * 3 + 2] = vz; const d = 1 + (PG.fbm(vx * 2 + x, vy * 2 + y, vz * 2 + z, 3) - .5) * .9; p.setXYZ(i, vx * d * s * 1.15 + x, vy * d * s * .85 + y, vz * d * s * 1.15 + z);
        const lit = .55 + .7 * Math.max(0, vy) + .25 * PG.noise3(vx * 6 + x, vy * 6, vz * 6), k = .6 + .8 * PG.noise3(vx * 4 + z, vy * 4, vz * 4 + x); c[i * 3] = leaf[0] * lit * k; c[i * 3 + 1] = leaf[1] * lit * (.85 + .3 * k); c[i * 3 + 2] = leaf[2] * lit * k; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); g.setAttribute('normal', new THREE.BufferAttribute(sn, 3)); parts.push(g);
    }
    // merge trunk + blobs (all have position/normal/color)
    let nv = 0, ni = 0; for (const g of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0;
    for (const g of parts) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, vo * 3); nor.set(g.attributes.normal.array, vo * 3); col.set(g.attributes.color.array, vo * 3);
      if (g.index) { const ia = g.index.array; for (let i = 0; i < ia.length; i++) idx[io + i] = ia[i] + vo; io += ia.length; } else { for (let i = 0; i < c; i++) idx[io + i] = vo + i; io += c; } vo += c; }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
  }
  // pre-baked glow sprite texture
  function glowTex(rgb = '255,255,255') { const c = Platform.createCanvas(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(.4, `rgba(${rgb},.35)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  // wicker fish basket (lathe + torus rim), used in both modes
  function basket() {
    const g = new THREE.Group(), c = Platform.createCanvas(128, 128), x = c.getContext('2d'); x.fillStyle = '#c99750'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#b57e36' : '#dcae64'; x.fillRect(i * 8, 0, 6, 128); } for (let j = 0; j < 16; j++) { x.fillStyle = j % 2 ? 'rgba(80,40,10,.35)' : 'rgba(255,230,170,.25)'; x.fillRect(0, j * 8, 128, 4); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(3, 1);
    const prof = [[.0, 0], [.42, 0], [.5, .08], [.6, .5], [.66, .9], [.6, .92], [.0, .1]];
    const body = new THREE.Mesh(PG.lathe(prof.slice(0, 5), 20), new THREE.MeshStandardMaterial({ map: tx, roughness: .8, side: THREE.DoubleSide })); g.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.63, .035, 6, 24), new THREE.MeshStandardMaterial({ color: 0x8a5a24, roughness: .7 })); rim.rotation.x = Math.PI / 2; rim.position.y = .9; g.add(rim);
    return g;
  }
  return { merge, M, lin, tree, glowTex, basket };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Util = Util;
