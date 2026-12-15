'use strict';
// ill3d.js — 写实 3D 插图库：空态 / 抬头 / 道具小图全部用真实 PBR 模型渲染一次并缓存（不是卡通矢量）。
// 复用 items3d.js 的现成模型（鱼篓、图鉴册、声呐、气压计、偏光镜、鱼线、抄网、蚯蚓、金钩）与影棚环境；
// 缺的几项（灯笼、浮漂、卷轴、奖杯、云存档、微信气泡、鱼窝、宣纸标签、三个横幅场景）在这里现建。
// 输出：ill(name) → 256×256 透明底 canvas；illWide(name) → 448×252 canvas。渲染器未就绪时返回 null，由 UI.ill 静默跳过。
const Ill3D = (() => {
  const V3 = THREE.Vector3, TAU = Math.PI * 2;
  let R = null; const cache = {}, wcache = {};
  const SM = o => new THREE.MeshStandardMaterial(o), PM = o => new THREE.MeshPhysicalMaterial(o);
  const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
  const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
  const tube = (pts, r, seg = 40, rad = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1], p[2] || 0))), seg, r, rad);
  const ctex = (w, h, draw) => { const c = Platform.createCanvas(w, h), g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const CJK = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const fishShape = (s = 1) => { const sh = new THREE.Shape(); sh.moveTo(-.5 * s, 0); sh.quadraticCurveTo(-.1 * s, .32 * s, .32 * s, 0); sh.lineTo(.55 * s, .24 * s); sh.quadraticCurveTo(.46 * s, 0, .55 * s, -.24 * s); sh.lineTo(.32 * s, 0); sh.quadraticCurveTo(-.1 * s, -.32 * s, -.5 * s, 0); return sh; };
  const fishMesh = (color, belly) => { const g = new THREE.Group(); g.add(M(new THREE.ExtrudeGeometry(fishShape(1), { depth: .12, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 4, curveSegments: 28 }), PM({ color, roughness: .32, clearcoat: .7, metalness: .15 }), 0, 0, -.06));
    if (belly) { const b = M(new THREE.SphereGeometry(.3, 20, 14), PM({ color: belly, roughness: .4 }), -.06, -.08, .02); b.scale.set(1.25, .6, .5); g.add(b); }
    g.add(M(new THREE.SphereGeometry(.045, 12, 10), PM({ color: 0x0c1a22, roughness: .2, clearcoat: 1 }), -.3, .05, .1)); return g; };
  const poly = (pts, depth, mat, bevel = .03) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return M(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }), mat); };

  // ---------- 现建模型 ----------
  const MODEL = {
    // 渔火灯笼：竹竿挑灯，纸面竖骨 + 自发光
    lantern() {
      const g = new THREE.Group(), bamboo = SM({ color: 0x9a7a3e, roughness: .5 });
      g.add(M(tube([[.85, 2.12, 0], [.4, 2.2, 0], [0, 1.98, 0]], .05, 24, 10), bamboo));
      for (const x of [.3, .62]) g.add(M(new THREE.TorusGeometry(.052, .012, 8, 16), SM({ color: 0x6b5226, roughness: .6 }), x, 2.18 - (x - .4) * .04, 0).rotateY(Math.PI / 2));
      g.add(M(new THREE.CylinderGeometry(.012, .012, .26, 8), SM({ color: 0x2a1c10, roughness: .8 }), 0, 1.84, 0));
      const rib = ctex(256, 256, (c, W, H) => { c.fillStyle = '#ffb24a'; c.fillRect(0, 0, W, H); const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,244,200,.6)'); gr.addColorStop(.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(150,56,0,.4)'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(120,50,0,.45)'; c.lineWidth = 3; for (let i = 0; i < 16; i++) { const x = i / 16 * W; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } });
      g.add(M(lathe([[0, 1.62], [.2, 1.6], [.46, 1.42], [.6, 1.1], [.62, .85], [.54, .5], [.34, .2], [.16, .06], [0, .04]], 56), SM({ map: rib, emissive: 0xff8a2a, emissiveMap: rib, emissiveIntensity: 1.3, roughness: .82 })));
      const wood = SM({ color: 0x3a2412, roughness: .6 });
      g.add(M(new THREE.CylinderGeometry(.24, .26, .1, 28), wood, 0, 1.66, 0), M(new THREE.CylinderGeometry(.2, .18, .08, 28), wood, 0, .03, 0));
      g.add(M(new THREE.CylinderGeometry(.02, .02, .16, 8), SM({ color: 0xb8301e, roughness: .7 }), 0, -.08, 0));
      g.add(M(new THREE.ConeGeometry(.11, .44, 20, 1, true), SM({ color: 0xd8402a, roughness: .75, side: THREE.DoubleSide }), 0, -.36, 0));
      g.rotation.set(.12, .35, -.06); g.position.y = -.62; return g;
    },
    // 浮漂：上红下白，立在一圈圈水纹中央
    bobber() {
      const g = new THREE.Group();
      const disc = M(new THREE.CircleGeometry(.78, 72), PM({ color: 0x072534, roughness: .14, metalness: .1, envMapIntensity: .85 })); disc.rotation.x = -Math.PI / 2; g.add(disc);
      const rip = PM({ color: 0x8fd8f0, roughness: .1, transparent: true, opacity: .5 });
      [[.3, .02], [.5, .014], [.7, .01]].forEach(([r, t]) => { const o = M(new THREE.TorusGeometry(r, t, 8, 72), rip); o.rotation.x = Math.PI / 2; o.position.y = .006; g.add(o); });
      const red = PM({ color: 0xd8342a, roughness: .28, clearcoat: .8 }), white = PM({ color: 0xf2f0e8, roughness: .32, clearcoat: .6 });
      const b = new THREE.Group();
      b.add(M(lathe([[0, 1.0], [.1, .96], [.2, .82], [.24, .6], [.2, .34], [.12, .2], [0, .16]], 44), red));
      b.add(M(lathe([[0, .16], [.12, .2], [.2, .34], [.22, .2], [.16, .02], [.06, -.06], [0, -.08]], 44), white));
      b.add(M(new THREE.CylinderGeometry(.014, .014, .5, 8), white, 0, 1.24, 0), M(new THREE.SphereGeometry(.045, 14, 10), red, 0, 1.5, 0));
      b.scale.setScalar(1.25); g.add(b);
      g.rotation.set(.22, .4, 0); g.position.y = -.78; return g;
    },
    // 抄网：铝圈 + 网兜 + 短柄（自建，构图比道具图标更紧）
    net2() {
      const g = new THREE.Group(), alu = PM({ color: 0xb9c2c9, metalness: 1, roughness: .26 }), grip = SM({ color: 0x2a3138, roughness: .7 });
      g.add(M(new THREE.TorusGeometry(.7, .06, 12, 56), alu, 0, .5, 0));
      const bag = new THREE.SphereGeometry(.7, 20, 14, 0, TAU, Math.PI / 2, Math.PI * .5); bag.scale(1, 1.2, 1);
      const wf = new THREE.LineSegments(new THREE.WireframeGeometry(bag), new THREE.LineBasicMaterial({ color: 0xe6f2e8 })); wf.rotation.x = Math.PI; wf.position.set(0, .5, 0); g.add(wf);
      const bg = M(bag, PM({ color: 0xcfe0d0, roughness: .05, transparent: true, opacity: .24, envMapIntensity: 1.6, side: THREE.DoubleSide }), 0, .5, 0); bg.rotation.x = Math.PI; g.add(bg);
      g.add(M(new THREE.CylinderGeometry(.055, .055, 1.3, 14), alu, 0, -.82, 0));
      g.add(M(new THREE.CylinderGeometry(.085, .085, .56, 14), grip, 0, -1.42, 0));
      g.rotation.set(.2, -.5, .42); g.position.y = .3; return g;
    },
    // 空鱼篓：道具图标里的鱼篓自带一条鱼，空态图必须真的是空的，所以这里现编一个
    basket2() {
      const g = new THREE.Group();
      const wv = ctex(256, 256, (c, W, H) => { c.fillStyle = '#b98a4e'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(90,56,20,.55)'; c.lineWidth = 6; for (let i = -8; i < 16; i++) { c.beginPath(); c.moveTo(i * 22, 0); c.lineTo(i * 22 + 40, H); c.stroke(); c.beginPath(); c.moveTo(i * 22 + 40, 0); c.lineTo(i * 22, H); c.stroke(); }
        c.strokeStyle = 'rgba(60,34,10,.35)'; c.lineWidth = 3; for (let j = 0; j < 12; j++) { c.beginPath(); c.moveTo(0, j * 22); c.lineTo(W, j * 22); c.stroke(); } });
      wv.wrapS = wv.wrapT = THREE.RepeatWrapping; wv.repeat.set(3, 2);
      const rattan = SM({ color: 0x8a5a26, roughness: .6 });
      g.add(M(lathe([[.3, .9], [.62, .86], [.78, .5], [.8, 0], [.7, -.5], [.52, -.86], [.3, -.96], [0, -.96]], 56), SM({ map: wv, roughness: .82, side: THREE.DoubleSide })));
      g.add(M(new THREE.TorusGeometry(.3, .05, 10, 36), rattan, 0, .9, 0).rotateX(Math.PI / 2), M(new THREE.TorusGeometry(.66, .05, 10, 44), rattan, 0, .82, 0).rotateX(Math.PI / 2));
      g.add(M(new THREE.TorusGeometry(.64, .035, 10, 40, Math.PI), rattan, 0, .82, 0));
      g.rotation.set(.32, -.4, 0); g.position.y = -.12; return g;
    },
    // 偏光镜：琥珀色镜片（道具图标里那副是深棕的，在深色面板上几乎读不出来）
    shades() {
      const g = new THREE.Group(), frame = PM({ color: 0x2a3138, metalness: .85, roughness: .3 }), lens = PM({ color: 0xd08a2c, metalness: .35, roughness: .12, clearcoat: 1, envMapIntensity: 2.2, transparent: true, opacity: .94 });
      for (const sx of [-1, 1]) {
        const s = new THREE.Shape(); s.absellipse(sx * .46, 0, .38, .3, 0, TAU, false);
        g.add(M(new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 36 }), lens));
        const r = M(new THREE.TorusGeometry(.38, .035, 10, 44), frame, sx * .46, 0, .02); r.scale.set(1, .8, 1); g.add(r);
        g.add(M(tube([[sx * .84, .02, 0], [sx * .96, .04, -.5], [sx * .9, -.02, -1.3]], .03, 20, 8), frame));
      }
      g.add(M(new THREE.BoxGeometry(.2, .05, .05), frame, 0, .04, .02));
      g.rotation.set(.2, -.5, .05); return g;
    },
    // 金钩：单钩（道具图标里的三本钩读起来像船锚，插图改用单钩）
    goldHook() {
      const g = new THREE.Group(), gold = PM({ color: 0xe8b94a, metalness: 1, roughness: .16, clearcoat: .4 });
      const pts = [], sh = 1.15, br = .36;
      for (let i = 0; i <= 14; i++) pts.push(new V3(0, .78 - sh * i / 14, 0));
      for (let i = 1; i <= 28; i++) { const a = -Math.PI * 1.1 * i / 28; pts.push(new V3(-br + Math.cos(a) * br, .78 - sh + Math.sin(a) * br, 0)); }
      const last = pts[pts.length - 1], dir = new V3(0, 1, 0).multiplyScalar(.34);
      for (let i = 1; i <= 8; i++) pts.push(last.clone().addScaledVector(dir, i / 8));
      const radii = pts.map((_, i) => .05 - .034 * Math.pow(i / (pts.length - 1), 1.5));
      g.add(M(Items3D.taperTube(pts, radii, 12), gold));
      g.add(M(new THREE.TorusGeometry(.12, .034, 10, 28), gold, 0, .92, 0));
      const tip = pts[pts.length - 1], barb = M(new THREE.ConeGeometry(.03, .16, 8), gold); barb.position.copy(tip).add(new V3(.03, -.08, 0)); barb.rotation.z = .5; g.add(barb);
      g.rotation.set(.1, -.4, .06); return g;
    },
    // 鱼线：线轴侧面朝前，能看清绕线 + 一截带钩的线
    spool() {
      const g = new THREE.Group(), metal = PM({ color: 0xc8d0d6, metalness: 1, roughness: .25 });
      const wind = ctex(256, 128, (c, W, H) => { c.fillStyle = '#4fae8c'; c.fillRect(0, 0, W, H); for (let i = 0; i < 700; i++) { c.strokeStyle = `rgba(${40 + Math.random() * 70},${160 + Math.random() * 80},${120 + Math.random() * 50},.6)`; c.lineWidth = 1; c.beginPath(); const y = Math.random() * H; c.moveTo(0, y); c.lineTo(W, y + (Math.random() - .5) * 3); c.stroke(); } });
      wind.wrapS = wind.wrapT = THREE.RepeatWrapping; wind.repeat.set(2, 1);
      const sp = new THREE.Group();
      sp.add(M(new THREE.CylinderGeometry(.6, .6, .8, 56), SM({ map: wind, roughness: .45 })));
      for (const y of [.44, -.44]) sp.add(M(lathe([[0, y], [.14, y], [.74, y + .03 * Math.sign(y)], [.78, y + .1 * Math.sign(y)], [.72, y + .12 * Math.sign(y)], [.14, y + .06 * Math.sign(y)], [0, y + .06 * Math.sign(y)]], 48), metal));
      sp.add(M(new THREE.CylinderGeometry(.13, .13, 1.0, 24), PM({ color: 0x2a3138, metalness: .8, roughness: .35 })));
      sp.rotation.set(0, 0, Math.PI / 2); sp.position.y = .25; g.add(sp);
      g.add(M(tube([[.6, .35, 0], [.95, .25, .3], [1.15, -.35, .5], [.95, -.75, .4]], .016, 30, 6), SM({ color: 0x8fe0c0, roughness: .4 })));
      g.add(M(tube([[.95, -.75, .4], [.95, -1.0, .4], [.86, -1.1, .4], [.78, -1.02, .4]], .022, 16, 8), PM({ color: 0xc8d0d6, metalness: 1, roughness: .25 })));
      g.rotation.set(.28, -.42, .05); return g;
    },
    // 空任务卷轴：两根木杆夹一张空白清单
    scroll() {
      const g = new THREE.Group(), wood = SM({ color: 0x7a4a24, roughness: .55 });
      const paper = ctex(256, 320, (c, W, H) => { c.fillStyle = '#f1e8d0'; c.fillRect(0, 0, W, H); const r = PG.rng(7); for (let i = 0; i < 2400; i++) { c.fillStyle = `rgba(120,96,60,${r() * .06})`; c.fillRect(r() * W, r() * H, 2, 1); }
        for (let i = 0; i < 3; i++) { const y = 78 + i * 72; c.strokeStyle = 'rgba(18,53,74,.5)'; c.lineWidth = 4; c.strokeRect(38, y - 18, 36, 36); c.fillStyle = 'rgba(18,53,74,.22)'; c.fillRect(92, y - 7, i === 2 ? 96 : 132, 14); }
        c.save(); c.translate(190, 258); c.rotate(-.18); c.fillStyle = 'rgba(196,48,36,.92)'; c.fillRect(-30, -30, 60, 60); c.fillStyle = '#fff'; c.font = `bold 40px ${CJK}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('空', 0, 3); c.restore(); });
      const geo = new THREE.PlaneGeometry(1.5, 1.9, 16, 16), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(y * 1.5) * .07 + (x * x) * .12); } geo.computeVertexNormals();
      g.add(M(geo, SM({ map: paper, roughness: .92, side: THREE.DoubleSide })));
      for (const y of [1.02, -1.02]) { g.add(M(new THREE.CylinderGeometry(.09, .09, 1.86, 24), wood, 0, y, .06).rotateZ(Math.PI / 2)); for (const x of [-.96, .96]) g.add(M(new THREE.SphereGeometry(.11, 16, 12), PM({ color: 0xc89a48, metalness: 1, roughness: .3 }), x, y, .06)); }
      g.rotation.set(.16, -.34, .05); return g;
    },
    // 奖杯：金杯 + 双耳 + 木座
    trophy() {
      const g = new THREE.Group(), gold = PM({ color: 0xe8b94a, metalness: 1, roughness: .16, clearcoat: .4 });
      g.add(M(lathe([[0, 1.0], [.34, 1.0], [.62, .96], [.7, .9], [.62, .86], [.5, .5], [.34, .14], [.14, .02], [.1, -.1], [.1, -.5], [.16, -.56], [.16, -.62], [0, -.62]], 64), gold));
      g.add(M(new THREE.TorusGeometry(.72, .06, 12, 40), gold, 0, .92, 0).rotateX(Math.PI / 2));
      for (const sx of [-1, 1]) { const c = new THREE.CatmullRomCurve3([new V3(sx * .58, .8, 0), new V3(sx * .98, .74, 0), new V3(sx * 1.0, .3, 0), new V3(sx * .52, .12, 0)]); g.add(M(new THREE.TubeGeometry(c, 28, .055, 10), gold)); }
      g.add(M(new THREE.CylinderGeometry(.42, .5, .16, 40), PM({ color: 0x2c1a0c, roughness: .5, clearcoat: .4 }), 0, -.7, 0));
      g.add(M(new THREE.CylinderGeometry(.56, .6, .14, 40), PM({ color: 0x1e1208, roughness: .5, clearcoat: .4 }), 0, -.84, 0));
      g.rotation.set(.14, -.36, .04); g.position.y = .06; return g;
    },
    // 云端存档：一朵体积云 + 上传箭头 + 三个状态灯
    cloud() {
      const g = new THREE.Group(), puff = SM({ color: 0xf4f8fb, roughness: .95, emissive: 0x2a3a48, emissiveIntensity: .3 });
      [[-.62, -.1, 0, .5], [-.2, .22, .05, .62], [.38, .1, 0, .56], [.72, -.14, .05, .42], [.05, -.22, .1, .5], [-.4, -.24, .12, .4], [.45, -.26, .1, .38]].forEach(([x, y, z, r]) => g.add(M(new THREE.SphereGeometry(r, 28, 20), puff, x, y, z)));
      g.add(poly([[-.12, -.42], [.12, -.42], [.12, .06], [.34, .06], [0, .5], [-.34, .06], [-.12, .06]], .16, PM({ color: 0x2f8fb4, metalness: .35, roughness: .3, clearcoat: .6 }), .03).translateZ(.62).translateY(-.05));
      [[-.34, 0xffb84d], [0, 0x5fd0b8], [.34, 0x6ec6e8]].forEach(([x, c]) => g.add(M(new THREE.SphereGeometry(.07, 16, 12), PM({ color: c, roughness: .25, clearcoat: 1 }), x, -.5, .68)));
      g.rotation.set(.1, -.3, 0); return g;
    },
    // 微信登录：两个高光对话气泡
    wx() {
      const g = new THREE.Group(), green = PM({ color: 0x34a58c, roughness: .22, clearcoat: 1, clearcoatRoughness: .1 }), white = PM({ color: 0xf2efe6, roughness: .25, clearcoat: 1 }), eye = PM({ color: 0x0c1a22, roughness: .2, clearcoat: 1 });
      const bub = (w, h, mat, x, y, z) => { const s = new THREE.Shape(); s.absellipse(0, 0, w, h, 0, TAU, false); return M(new THREE.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 4, curveSegments: 40 }), mat, x, y, z); };
      g.add(bub(.95, .78, green, -.28, .34, -.14), poly([[-.75, -.02], [-1.08, -.62], [-.3, -.3]], .16, green).translateZ(-.14));
      g.add(bub(.86, .7, white, .42, -.3, .12), poly([[.72, -.82], [1.1, -1.3], [.34, -.96]], .16, white).translateZ(.12));
      for (const [x, y, z] of [[-.62, .42, .12], [-.02, .42, .12]]) g.add(M(new THREE.SphereGeometry(.09, 16, 12), eye, x, y, z));
      for (const [x, y, z] of [[.1, -.22, .38], [.7, -.22, .38]]) g.add(M(new THREE.SphereGeometry(.08, 16, 12), eye, x, y, z));
      g.rotation.set(.12, -.28, 0); return g;
    },
    // 鱼窝：水草石堆 + 一条小鱼 + 气泡
    nest() {
      const g = new THREE.Group(), rock = SM({ color: 0x8a9aa4, roughness: .88 });
      [[-.72, -.5, 0, .42], [-.22, -.62, .25, .36], [.3, -.55, -.1, .4], [.78, -.5, .15, .34], [.05, -.3, -.3, .28]].forEach(([x, y, z, r], i) => { const s = M(new THREE.IcosahedronGeometry(r, 3), rock, x, y, z), p = s.geometry.attributes.position;
        for (let k = 0; k < p.count; k++) { const px = p.getX(k), py = p.getY(k), pz = p.getZ(k), d = 1 + (PG.noise3(px * 2 + i * 7, py * 2, pz * 2) - .5) * .5; p.setXYZ(k, px * d, py * d * .8, pz * d); } s.geometry.computeVertexNormals(); g.add(s); });
      const weed = SM({ color: 0x3fa87c, roughness: .55, side: THREE.DoubleSide });
      [[-.92, 1.25, .1], [-.72, .95, -.1], [.86, 1.15, .05], [1.0, .8, -.05], [.5, .65, .3]].forEach(([x, h, z], i) => { const pts = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push([x + Math.sin(u * 3 + i) * .12, -.55 + u * h, z + Math.cos(u * 2 + i) * .08]); } g.add(M(tube(pts, .032, 24, 6), weed)); });
      const f = fishMesh(0xff9a3c, 0xffe0a8); f.position.set(0, .3, .3); f.scale.setScalar(.66); g.add(f);
      const bub = PM({ color: 0xd8f4ff, roughness: .02, transparent: true, opacity: .35, envMapIntensity: 2 });
      [[.5, .7, .09], [.68, .98, .06], [.42, 1.12, .045]].forEach(([x, y, r]) => g.add(M(new THREE.SphereGeometry(r, 16, 12), bub, x, y, .35)));
      g.position.y = -.05; return g;
    },
    // 宣纸标签：一张微卷的纸 + 朱印 + 红绳
    tag() {
      const g = new THREE.Group();
      const tex = ctex(256, 320, (c, W, H) => { c.fillStyle = '#f2e9d2'; c.fillRect(0, 0, W, H); const r = PG.rng(11); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(120,96,60,${r() * .07})`; c.fillRect(r() * W, r() * H, 2, 1); }
        c.fillStyle = 'rgba(18,53,74,.3)'; c.fillRect(48, 96, 160, 10); c.fillRect(48, 132, 116, 10); c.fillRect(48, 168, 138, 10);
        c.fillStyle = '#0b2230'; c.beginPath(); c.arc(128, 44, 13, 0, 6.3); c.fill();
        c.save(); c.translate(182, 250); c.rotate(-.16); c.fillStyle = 'rgba(196,48,36,.92)'; c.fillRect(-30, -30, 60, 60); c.fillStyle = '#fff'; c.font = `bold 40px ${CJK}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('渔', 0, 3); c.restore(); });
      const geo = new THREE.PlaneGeometry(1.1, 1.4, 14, 14), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(y * 1.6) * .06 + (x * x) * .1); } geo.computeVertexNormals();
      g.add(M(geo, SM({ map: tex, roughness: .92, side: THREE.DoubleSide })));
      g.add(M(tube([[0, .7, 0], [.06, .92, .04], [-.04, 1.12, 0], [0, 1.3, -.04]], .012, 20, 6), SM({ color: 0xb8301e, roughness: .7 })));
      g.rotation.set(.05, .32, -.04); g.position.y = -.15; return g;
    },
    // 窝料罐（三种口味共用造型）：玻璃罐 + 软木塞 + 罐内颗粒，靠「颗粒颜色 + 罐身色带 + 靠在罐边的小料」区分
    baitJar(o) {
      const g = new THREE.Group();
      g.add(M(lathe([[0, 1.0], [.46, 1.0], [.56, .92], [.58, .22], [.48, .06], [0, .05]], 48), PM({ color: 0xffffff, roughness: .05, transparent: true, opacity: .3, envMapIntensity: 1.6 })));
      g.add(M(lathe([[0, .84], [.48, .82], [.53, .22], [.44, .1], [0, .1]], 40), SM({ color: o.fill, roughness: .8 })));
      const r = PG.rng(o.seed);
      for (let i = 0; i < 26; i++) { const a = r() * TAU, d = r() * .4; g.add(M(new THREE.SphereGeometry(.07 + r() * .04, 10, 8), SM({ color: o.pellets[i % o.pellets.length], roughness: .7 }), Math.cos(a) * d, .84 + r() * .08, Math.sin(a) * d)); }
      g.add(M(new THREE.CylinderGeometry(.585, .585, .2, 40, 1, true), SM({ color: o.band, roughness: .55, side: THREE.DoubleSide }), 0, .5, 0));
      g.add(M(new THREE.CylinderGeometry(.36, .32, .22, 28), SM({ color: 0xb98a56, roughness: .85 }), 0, 1.1, 0));
      o.side(g); g.rotation.set(.14, .32, 0); g.position.y = -.52; return g;
    },
    // 腥香窝料：深红颗粒 + 一条小鱼
    nest_fish() { return MODEL.baitJar({ seed: 3, fill: 0x7a2f24, pellets: [0x9c3b2c, 0x5c2018, 0xb85a3a], band: 0xd8574a, side: g => { const f = fishMesh(0x9fb6c4, 0xe8f0f4); f.scale.setScalar(.62); f.position.set(.84, .22, .25); f.rotation.set(0, .5, .1); g.add(f); } }); },
    // 甜香窝料：琥珀色颗粒 + 蘸蜜棒
    nest_wine() { return MODEL.baitJar({ seed: 7, fill: 0xc9852a, pellets: [0xe0a23c, 0xb06a1c, 0xf2c86a], band: 0xf0b54a, side: g => { const wood = SM({ color: 0x9a6a3a, roughness: .6 }), d = new THREE.Group(); d.add(M(new THREE.CylinderGeometry(.03, .03, 1.1, 10), wood, 0, .5, 0)); for (let i = 0; i < 4; i++) d.add(M(new THREE.CylinderGeometry(.14, .14, .05, 20), wood, 0, .06 + i * .09, 0)); d.add(M(new THREE.SphereGeometry(.15, 16, 12), SM({ color: 0xf2b84a, roughness: .25, emissive: 0x6a3a00, emissiveIntensity: .4 }), 0, .02, 0)); d.position.set(.88, -.02, .2); d.rotation.set(.1, 0, -.32); g.add(d); } }); },
    // 酸香窝料：青绿颗粒 + 半个青柠
    nest_sweet() { return MODEL.baitJar({ seed: 12, fill: 0x6c9a3a, pellets: [0x86b84a, 0x4f7a2a, 0xa8d05a], band: 0x9ad05a, side: g => { const s = new THREE.Group(), h = M(new THREE.SphereGeometry(.34, 24, 14, 0, TAU, 0, Math.PI / 2), SM({ color: 0x6aa62e, roughness: .55 })); h.rotation.x = Math.PI; s.add(h); s.add(M(new THREE.CircleGeometry(.33, 24), SM({ color: 0xd6ec8a, roughness: .4 }), 0, .01, 0).rotateX(-Math.PI / 2)); s.position.set(.88, .3, .22); s.rotation.set(.25, 0, -.5); g.add(s); } }); },
    // 未解锁的鱼：真实鱼模型（渲染后统一压成暗色剪影）
    silFish() { const inst = Fish3D.create(Data.FISH[0].id); inst.ctl.uAmp.value = .06; inst.ctl.uT.value = .6; inst.group.rotation.set(.14, -.58, 0); return inst.group; }
  };
  const fromItems = n => () => Items3D.model(n);

  // ---------- 渲染：离屏 RT → 读回 → ACES + gamma → 2× 超采样缩小 → 2D 后处理 ----------
  function shoot(build, w, h, o = {}) {
    if (!R) return null;
    const ss = 2, sc = new THREE.Scene(); sc.environment = Items3D.studio; sc.environmentIntensity = o.env || 1.1;
    const root = build(); if (!root) return null; sc.add(root);
    const key = new THREE.DirectionalLight(0xfff0dc, o.key || 2.6); key.position.set(-2, 3, 4); sc.add(key);
    const rim = new THREE.DirectionalLight(0x9cc8ff, o.rim || 1.6); rim.position.set(3, 1.5, -3); sc.add(rim); sc.add(new THREE.AmbientLight(0x8aa4c0, .35));
    const cam = new THREE.PerspectiveCamera(o.fov || 26, w / h, .1, 400);
    if (o.cam) { cam.position.set(o.cam[0], o.cam[1], o.cam[2]); cam.lookAt(o.look[0], o.look[1], o.look[2]); cam.updateProjectionMatrix(); }
    else { const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new V3()), s = box.getBoundingSphere(new THREE.Sphere()), d = s.radius / Math.sin(cam.fov * Math.PI / 360) * (o.pad || 1.04); cam.position.set(c.x, c.y + s.radius * .08, c.z + d); cam.lookAt(c); cam.near = d * .1; cam.far = d * 6; cam.updateProjectionMatrix(); }
    const W = w * ss, H = h * ss, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType });
    const pc = R.getClearColor(new THREE.Color()), pa = R.getClearAlpha(), pt = R.toneMapping;
    R.toneMapping = THREE.NoToneMapping; R.setClearColor(0x000000, 0); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.setRenderTarget(null); R.setClearColor(pc, pa); R.toneMapping = pt;
    const buf = new Uint8Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, buf); rt.dispose();
    const lut = new Uint8Array(256); for (let i = 0; i < 256; i++) { let v = i / 255 * 1.15; v = Math.min(1, v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14)); lut[i] = Math.round(Math.pow(v, 1 / 2.2) * 255); }
    // RT 里半透明像素的颜色是按 alpha 预乘过的，读回来先还原再走色调映射，否则玻璃/水纹会发黑
    for (let i = 0; i < buf.length; i += 4) { const a = buf[i + 3]; if (a > 0 && a < 255) { const k = 255 / a; buf[i] = Math.min(255, buf[i] * k); buf[i + 1] = Math.min(255, buf[i + 1] * k); buf[i + 2] = Math.min(255, buf[i + 2] * k); } buf[i] = lut[buf[i]]; buf[i + 1] = lut[buf[i + 1]]; buf[i + 2] = lut[buf[i + 2]]; }
    const big = Platform.createCanvas(W, H), bg = big.getContext('2d'), img = bg.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    bg.putImageData(img, 0, 0);
    const cv = Platform.createCanvas(w, h), g = cv.getContext('2d');
    if (o.bg) { g.save(); o.bg(g, w, h); g.restore(); }
    if (o.shadow !== false) { const cy = h * (o.shadowY || .9), rx = w * (o.shadowW || .34), ry = h * .05, gr = g.createRadialGradient(w / 2, cy, 0, w / 2, cy, rx); gr.addColorStop(0, 'rgba(20,60,90,.2)'); gr.addColorStop(1, 'rgba(20,60,90,0)');
      g.save(); g.translate(0, cy); g.scale(1, ry / rx); g.translate(0, -cy); g.fillStyle = gr; g.beginPath(); g.arc(w / 2, cy, rx, 0, TAU); g.fill(); g.restore(); }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, w, h);
    if (o.post) { g.save(); o.post(g, w, h); g.restore(); }
    // 满幅场景（水下、三个横幅）裁成圆角，否则在圆角面板里会露出一块方角
    if (o.round) { const r = Math.min(o.round, w / 2, h / 2); g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.closePath(); g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over'; }
    root.traverse(o2 => { if (o2.geometry) o2.geometry.dispose(); if (o2.material) { if (o2.material.map) o2.material.map.dispose(); if (o2.material.normalMap) o2.material.normalMap.dispose(); o2.material.dispose(); } });
    return cv;
  }

  // ---------- 方形插图 ----------
  const water = (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7fc9e4'); gr.addColorStop(1, '#bfe9f7'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 水下光柱：斜向、边缘渐隐，避免像一块贴片
    [[.2, .12], [.44, .09]].forEach(([x, ww]) => { const lg = g.createLinearGradient(w * x, 0, w * (x + ww), 0); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,.1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg; g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * (x + ww), 0); g.lineTo(w * (x + ww + .16), h); g.lineTo(w * (x - .05), h); g.closePath(); g.fill(); }); };
  // 未解锁的鱼：整体压成中明度的钢蓝剪影（纯黑在深色玻璃面板上看不清），中间留一个问号
  const darken = (g, w, h) => { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(226,241,251,.88)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(16,50,74,.5)'; g.font = `800 92px ${CJK}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', w / 2, h / 2 + 4); };
  const BUILD = {
    lantern: MODEL.lantern, bobber: MODEL.bobber, task_empty: MODEL.scroll, trophy: MODEL.trophy, cloud_save: MODEL.cloud, wx: MODEL.wx, nest: MODEL.nest, paper_tag: MODEL.tag,
    fish_silhouette: MODEL.silFish, basket_empty: MODEL.basket2, book_empty: fromItems('book'), sonar: fromItems('sonar'), baro: fromItems('baro'),
    glasses: MODEL.shades, line: MODEL.spool, net: MODEL.net2, bait: fromItems('worm'), hook_gold: MODEL.goldHook,
    nest_fish: MODEL.nest_fish, nest_wine: MODEL.nest_wine, nest_sweet: MODEL.nest_sweet
  };
  const OPT = {
    lantern: { env: .7, key: 1.4, rim: .8, shadow: false, post: (g, w, h) => { const gr = g.createRadialGradient(w / 2, h * .48, 0, w / 2, h * .48, w * .46); gr.addColorStop(0, 'rgba(255,184,77,.34)'); gr.addColorStop(1, 'rgba(255,184,77,0)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(0, 0, w, h); } },
    bobber: { shadow: false, env: .8, pad: .96 }, nest: { shadow: false, bg: water, env: 1.2, round: 22 }, fish_silhouette: { shadow: false, post: darken, pad: .94 },
    cloud_save: { env: 1.0, key: 2.2 }, wx: { env: 1.2 }, trophy: { env: 1.3 }, hook_gold: { env: 1.5, pad: 1.0 }, paper_tag: { shadowY: .95, shadowW: .3, pad: 1.14 },
    glasses: { env: 1.4, pad: .96 }, net: { env: 1.4, pad: 1.0 }, line: { env: 1.3 },
    nest_fish: { env: 1.3, pad: 1.02 }, nest_wine: { env: 1.3, pad: 1.02 }, nest_sweet: { env: 1.3, pad: 1.02 }
  };
  function ill(name) { if (cache[name]) return cache[name]; const b = BUILD[name]; if (!b) return null; const cv = shoot(b, 256, 256, OPT[name] || {}); return cv ? (cache[name] = cv) : null; }

  // ---------- 横幅场景（448×252） ----------
  const ripple = (seed, rep) => { const t = ctex(256, 256, (c, W, H) => { c.fillStyle = '#8080ff'; c.fillRect(0, 0, W, H); const r = PG.rng(seed); for (let i = 0; i < 280; i++) { c.strokeStyle = `rgba(${110 + r() * 30},${110 + r() * 30},255,.55)`; c.lineWidth = 1 + r() * 2.5; c.beginPath(); const y = r() * H, x = r() * W, l = 10 + r() * 30; c.moveTo(x, y); c.lineTo(x + l, y + (r() - .5) * 4); c.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); return t; };
  const ridge = (pts, z, col) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], -2); pts.forEach(([x, y]) => s.lineTo(x, y)); s.lineTo(pts[pts.length - 1][0], -2); s.closePath(); return M(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: col }), 0, 0, z); };
  const lamp = (x, y, z, s = 1) => { const g = new THREE.Group(); g.add(M(new THREE.SphereGeometry(.16 * s, 18, 14), new THREE.MeshBasicMaterial({ color: 0xffc56a }))); g.add(M(new THREE.CylinderGeometry(.02 * s, .02 * s, .9 * s, 8), SM({ color: 0x24160c, roughness: .8 }), 0, -.5 * s, 0)); g.position.set(x, y, z); return g; };
  const hull = (x, z, s = 1) => { const g = new THREE.Group(), h = M(new THREE.SphereGeometry(1, 28, 16, 0, TAU, Math.PI / 2, Math.PI / 2), SM({ color: 0x2a1a10, roughness: .82 })); h.scale.set(1.5 * s, .5 * s, .55 * s); g.add(h);
    g.add(M(new THREE.BoxGeometry(2.4 * s, .06 * s, .9 * s), SM({ color: 0x3a2416, roughness: .8 }), 0, .02 * s, 0)); g.position.set(x, .1 * s, z); return g; };
  const reed = (x, z, h, lean) => M(tube([[x, 0, z], [x + lean * .4, h * .5, z], [x + lean, h, z]], .02, 10, 5), SM({ color: 0x0c1e28, roughness: .9 }));

  function heroLake(kind) {
    const g = new THREE.Group(), dusk = kind === 'menu';
    const wp = M(new THREE.PlaneGeometry(90, 60), PM({ color: dusk ? 0x3f8fb0 : 0x2a7ea6, roughness: .16, metalness: .3, normalMap: ripple(dusk ? 9 : 5, [12, 8]), normalScale: new THREE.Vector2(.5, .5), envMapIntensity: 1.15 }));
    wp.rotation.x = -Math.PI / 2; g.add(wp);
    g.add(ridge([[-44, 2.4], [-32, 5.0], [-20, 3.0], [-9, 5.8], [3, 3.4], [14, 5.2], [25, 2.8], [35, 4.6], [44, 2.6]], -30, dusk ? 0x5d8296 : 0x4e7a90));
    g.add(ridge([[-44, 1.5], [-33, 3.0], [-22, 1.7], [-11, 3.4], [0, 1.9], [11, 3.2], [22, 1.7], [33, 2.8], [44, 1.5]], -20, dusk ? 0x46687c : 0x3d6478));
    if (dusk) {
      // 栈桥 + 钓竿 + 灯笼
      const wood = SM({ color: 0x2a1a10, roughness: .85 });
      for (let i = 0; i < 9; i++) g.add(M(new THREE.BoxGeometry(1.15, .1, 2.2), wood, -7.2 + i * 1.22, .95, 3.2));
      for (const x of [-7.6, -4.4, -1.2, 2.0]) { g.add(M(new THREE.CylinderGeometry(.13, .13, 1.6, 12), wood, x, .2, 2.3)); g.add(M(new THREE.CylinderGeometry(.13, .13, 1.6, 12), wood, x, .2, 4.1)); }
      g.add(M(tube([[-2.6, 1.0, 3.2], [-1.3, 2.9, 2.6], [.3, 3.9, 1.8]], .04, 24, 8), SM({ color: 0x1c2024, roughness: .45, metalness: .5 })));
      g.add(M(tube([[.3, 3.9, 1.8], [1.0, 2.4, 1.3], [1.3, .9, 1.0]], .008, 20, 5), SM({ color: 0xd8e6ee, roughness: .4 })));
      g.add(M(new THREE.SphereGeometry(.07, 14, 10), PM({ color: 0xd8342a, roughness: .3, clearcoat: .8 }), 1.3, .86, 1.0));
      g.add(lamp(-6.4, 2.5, 2.6, 1.1));
      g.add(M(new THREE.CylinderGeometry(.05, .05, 1.6, 10), wood, -6.4, 1.7, 2.6));
    } else {
      const b = hull(-2.4, 2.2, 1); g.add(b); g.add(lamp(-3.0, 1.15, 2.2, .9));
      for (const [x, z, hh, ln] of [[-9, 4, 3.2, .5], [-8.2, 4.6, 2.6, -.3], [-10, 5, 2.9, .2], [8.6, 4.4, 3.0, -.4], [9.4, 5, 2.4, .3], [10.2, 4.2, 2.8, -.2]]) g.add(reed(x, z, hh, ln));
    }
    return g;
  }
  function heroStill() {
    const g = new THREE.Group();
    const wood = ctex(256, 256, (c, W, H) => { c.fillStyle = '#5a3a1e'; c.fillRect(0, 0, W, H); const r = PG.rng(21); for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(${20 + r() * 40},${10 + r() * 20},0,${.1 + r() * .2})`; c.lineWidth = 1 + r() * 3; c.beginPath(); const y = r() * H; c.moveTo(0, y); c.bezierCurveTo(W * .3, y + (r() - .5) * 10, W * .6, y + (r() - .5) * 10, W, y + (r() - .5) * 8); c.stroke(); } });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(4, 3);
    const table = M(new THREE.PlaneGeometry(40, 24), SM({ map: wood, roughness: .62 })); table.rotation.x = -Math.PI / 2; g.add(table);
    g.add(M(new THREE.PlaneGeometry(40, 16), SM({ color: 0x7fb4cc, roughness: .92 }), 0, 7, -7));
    const bk = Items3D.model('basket'); bk.position.set(.5, 0, 0); bk.scale.setScalar(1.25); g.add(bk);
    const lan = MODEL.lantern(); lan.position.set(-2.6, .7, -.5); lan.scale.setScalar(1.05); g.add(lan);
    const f1 = fishMesh(0xff9a3c, 0xffe0a8); f1.position.set(-.7, .5, 1.5); f1.rotation.set(.25, .5, .3); f1.scale.setScalar(.85); g.add(f1);
    const f2 = fishMesh(0x7fb8dc, 0xe8f4ff); f2.position.set(1.0, .34, 1.9); f2.rotation.set(.1, -.4, -.2); f2.scale.setScalar(.72); g.add(f2);
    g.add(M(tube([[2.7, 0, 1.4], [2.92, 1.7, .85], [3.12, 2.9, .35]], .045, 24, 8), SM({ color: 0x2a3138, roughness: .4, metalness: .55 })));
    g.add(M(new THREE.CylinderGeometry(.08, .08, .56, 14), SM({ color: 0x9a6a34, roughness: .7 }), 2.78, .32, 1.26).rotateZ(-.14));
    g.add(M(new THREE.CylinderGeometry(.17, .17, .13, 22), PM({ color: 0xc8d0d6, metalness: 1, roughness: .3 }), 2.88, .74, 1.18).rotateX(Math.PI / 2));
    return g;
  }
  const nightSky = (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#dff1fc'); gr.addColorStop(.5, '#b9e2f7'); gr.addColorStop(.66, '#8fd0ec'); gr.addColorStop(1, '#e8f6fd'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = PG.rng(3); for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${.35 + r() * .6})`; g.beginPath(); g.arc(r() * w, r() * h * .5, .5 + r() * 1.1, 0, TAU); g.fill(); }
    const mx = w * .76, my = h * .22, mg = g.createRadialGradient(mx, my, 0, mx, my, w * .2); mg.addColorStop(0, 'rgba(255,248,214,.75)'); mg.addColorStop(1, 'rgba(255,248,214,0)'); g.fillStyle = mg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6cf'; g.beginPath(); g.arc(mx, my, w * .045, 0, TAU); g.fill(); };
  const duskSky = (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#bfe4f7'); gr.addColorStop(.38, '#e6f4fc'); gr.addColorStop(.6, '#ffd7a0'); gr.addColorStop(.7, '#a9dcf0'); gr.addColorStop(1, '#eef8fd'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const sx = w * .5, sy = h * .56, sg = g.createRadialGradient(sx, sy, 0, sx, sy, w * .26); sg.addColorStop(0, 'rgba(232,135,28,.4)'); sg.addColorStop(1, 'rgba(232,135,28,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6cf'; g.beginPath(); g.arc(sx, sy, w * .055, 0, TAU); g.fill(); };
  const stillBg = (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#cfeaf8'); gr.addColorStop(1, '#eef8fd'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const lg = g.createRadialGradient(w * .26, h * .34, 0, w * .26, h * .34, w * .4); lg.addColorStop(0, 'rgba(232,135,28,.26)'); lg.addColorStop(1, 'rgba(232,135,28,0)'); g.fillStyle = lg; g.fillRect(0, 0, w, h); };
  // 水面倒影：一条柔和的光带 + 一串宽窄不一的碎光（比等宽横线更像真实水面）
  const streak = (g, w, h, x, top, col, seed) => {
    g.globalCompositeOperation = 'lighter';
    const band = g.createLinearGradient(x - w * .09, 0, x + w * .09, 0); band.addColorStop(0, 'rgba(0,0,0,0)'); band.addColorStop(.5, col); band.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.globalAlpha = .32; g.fillStyle = band; g.fillRect(x - w * .09, top, w * .18, h - top); g.restore();
    const r = PG.rng(seed); g.fillStyle = col;
    for (let i = 0; i < 22; i++) { const u = i / 21, y = top + u * (h - top - 2), ww = (5 + r() * 16) * (.5 + u * 1.5), dx = (r() - .5) * w * .05 * (.4 + u); g.globalAlpha = (.75 - u * .5) * (.4 + r() * .6); g.fillRect(x - ww / 2 + dx, y, ww, 1.2 + r() * 1.8); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  };
  const WIDE = {
    hero_night: { build: () => heroLake('night'), bg: nightSky, cam: [0, 1.5, 11], look: [0, 1.3, 0], fov: 30, env: .8, key: 1.2, rim: 1.0, round: 24, post: (g, w, h) => streak(g, w, h, w * .76, h * .68, 'rgba(255,236,170,.34)', 31) },
    hero_menu: { build: () => heroLake('menu'), bg: duskSky, cam: [0, 2.2, 12], look: [0, 1.7, 0], fov: 32, env: .9, key: 1.6, rim: 1.2, round: 24, post: (g, w, h) => streak(g, w, h, w * .5, h * .7, 'rgba(255,184,77,.4)', 47) },
    hero_result: { build: heroStill, bg: stillBg, cam: [0, 2.4, 9], look: [0, 1.3, 0], fov: 30, env: 1.0, key: 2.2, rim: 1.2, round: 24 }
  };
  function illWide(name) { if (wcache[name]) return wcache[name]; const d = WIDE[name]; if (!d) return null; const cv = shoot(d.build, 448, 252, { bg: d.bg, post: d.post, cam: d.cam, look: d.look, fov: d.fov, env: d.env, key: d.key, rim: d.rim, round: d.round, shadow: false }); return cv ? (wcache[name] = cv) : null; }

  return { init(r) { R = r; }, ill, illWide, names: () => Object.keys(BUILD), wideNames: () => Object.keys(WIDE) };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Ill3D = Ill3D;
