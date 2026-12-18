'use strict';

const VoyageActors = (() => {
  const world = VoyageWorld, { TAU, clamp, lerp, sm, rng, noise3, surface } = PG;
  const V3 = THREE.Vector3;
  const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

  function makeTextures() {
    const skinCanvas = Platform.createCanvas(256, 256), sg = skinCanvas.getContext('2d');
    const sImg = sg.createImageData(256, 256), sd = sImg.data, sr = rng(4411);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const pore = noise3(x * .35, y * .35, 2.1), blotch = noise3(x * .06, y * .06, 5.7);
      const crease = Math.sin(y * .42 + blotch * 3.2) * .5 + .5;
      const base = 204 + (blotch - .5) * 26 + (pore - .5) * 14 - crease * 5 + (sr() - .5) * 7;
      sd[i] = clamp(base + 8, 0, 255);
      sd[i + 1] = clamp(base - 8, 0, 255);
      sd[i + 2] = clamp(base - 20, 0, 255);
      sd[i + 3] = 255;
    }
    sg.putImageData(sImg, 0, 0);
    const skinMap = new THREE.CanvasTexture(skinCanvas);
    skinMap.colorSpace = THREE.SRGBColorSpace; skinMap.wrapS = skinMap.wrapT = THREE.RepeatWrapping;
    const skinNrm = Gfx.at(1) ? Gfx.normalTex(skinCanvas, .85) : null;

    const clothCanvas = Platform.createCanvas(256, 256), cg = clothCanvas.getContext('2d');
    const cImg = cg.createImageData(256, 256), cd = cImg.data, cr = rng(8821);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const warp = (x & 3) < 2 ? 7 : -7, weft = (y & 3) < 2 ? 6 : -6;
      const fold = Math.sin(x * TAU / 32 + noise3(x * .04, y * .03, 1.3) * 2.8) * 18;
      const wear = (noise3(x * .05, y * .05, 8.4) - .5) * 34;
      const v = clamp(194 + warp * .55 + weft * .55 + fold + wear + (cr() - .5) * 10, 80, 248);
      cd[i] = v; cd[i + 1] = v - 2; cd[i + 2] = v - 5; cd[i + 3] = 255;
    }
    cg.putImageData(cImg, 0, 0);
    const clothMap = new THREE.CanvasTexture(clothCanvas);
    clothMap.colorSpace = THREE.SRGBColorSpace; clothMap.wrapS = clothMap.wrapT = THREE.RepeatWrapping;
    const clothNrm = Gfx.at(1) ? Gfx.normalTex(clothCanvas, 1.45) : null;

    const leatherCanvas = Platform.createCanvas(256, 256), lg = leatherCanvas.getContext('2d');
    const lImg = lg.createImageData(256, 256), ld = lImg.data, lr = rng(3197);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const grain = noise3(x * .22, y * .22, 4.1), mott = noise3(x * .045, y * .045, 9.2);
      const scratch = Math.pow(noise3(x * .09 + y * .02, y * .31, 6.4), 6) * 42;
      const v = clamp(176 + (mott - .5) * 46 + (grain - .5) * 22 + scratch + (lr() - .5) * 8, 68, 245);
      ld[i] = v + 6; ld[i + 1] = v - 4; ld[i + 2] = v - 14; ld[i + 3] = 255;
    }
    lg.putImageData(lImg, 0, 0);
    const leatherMap = new THREE.CanvasTexture(leatherCanvas);
    leatherMap.colorSpace = THREE.SRGBColorSpace; leatherMap.wrapS = leatherMap.wrapT = THREE.RepeatWrapping;
    const leatherNrm = Gfx.at(1) ? Gfx.normalTex(leatherCanvas, 1.65) : null;

    const sailCanvas = Platform.createCanvas(512, 512), fg = sailCanvas.getContext('2d');
    fg.fillStyle = '#ddd2bc'; fg.fillRect(0, 0, 512, 512);
    const fr = rng(5509);
    for (let s = 1; s < 8; s++) {
      const x = s * 64;
      fg.strokeStyle = 'rgba(78,62,42,.38)'; fg.lineWidth = 2;
      fg.beginPath(); fg.moveTo(x, 0); fg.lineTo(x, 512); fg.stroke();
      fg.strokeStyle = 'rgba(255,248,232,.28)'; fg.lineWidth = 1;
      fg.beginPath(); fg.moveTo(x + 2, 0); fg.lineTo(x + 2, 512); fg.stroke();
    }
    for (let k = 0; k < 1200; k++) {
      const x = fr() * 512, y = fr() * 512, r = 6 + fr() * 28;
      fg.fillStyle = k % 3 ? 'rgba(92,74,50,.028)' : 'rgba(250,244,228,.032)';
      fg.beginPath(); fg.arc(x, y, r, 0, TAU); fg.fill();
    }
    const gr = fg.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, 'rgba(70,56,38,.18)'); gr.addColorStop(.35, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(58,48,34,.28)');
    fg.fillStyle = gr; fg.fillRect(0, 0, 512, 512);
    const sailMap = new THREE.CanvasTexture(sailCanvas);
    sailMap.colorSpace = THREE.SRGBColorSpace; sailMap.wrapS = sailMap.wrapT = THREE.RepeatWrapping;
    const sailNrm = Gfx.at(1) ? Gfx.normalTex(sailCanvas, 1.1) : null;

    return { skinMap, skinNrm, clothMap, clothNrm, leatherMap, leatherNrm, sailMap, sailNrm };
  }

  // 解剖级写实人头与颈部参数化网格（含颅顶、眉弓、内陷眼窝、高鼻梁、颧骨、下颌线与胸锁乳突肌颈部）
  function buildHeadGeometry() {
    const geo = surface((u, v, out) => {
      const th = (u - .5) * TAU; // th = 0 正面 (+z), ±PI 脑后 (-z)
      const front = Math.max(0, Math.cos(th)), side = Math.sin(th), back = Math.max(0, -Math.cos(th));
      let rx, rz, y;
      if (v < .22) {
        // 颈部到底座锁骨过渡
        const t = v / .22;
        y = lerp(-.09, .01, t);
        rx = lerp(.068, .054, t);
        rz = lerp(.072, .058, t);
        const scm = Math.exp(-((Math.abs(th) - .65) ** 2) / .12) * .005 * (1 - t);
        out.set(side * (rx + scm), y, Math.cos(th) * rz - .008 * t);
        return;
      }
      const hv = (v - .22) / .78; // 0 = 下巴底, 1 = 颅顶
      y = .01 + hv * .225;
      const dome = Math.sin(clamp(hv, .02, .995) * Math.PI);
      rx = .074 * Math.pow(dome, .58) * (hv < .35 ? lerp(.64, 1, hv / .35) : 1);
      rz = .088 * Math.pow(dome, .54) * (hv < .3 ? lerp(.72, 1, hv / .3) : 1);
      let r = 1 / Math.hypot(side / Math.max(rx, .006), Math.cos(th) / Math.max(rz, .006));
      // 颧骨与下颌角写实起伏
      const cheek = Math.exp(-((hv - .46) ** 2) / .018) * Math.exp(-((Math.abs(th) - .62) ** 2) / .11) * .009;
      const jaw = Math.exp(-((hv - .20) ** 2) / .012) * Math.exp(-((Math.abs(th) - .78) ** 2) / .14) * .006;
      const chin = Math.exp(-((hv - .09) ** 2) / .008) * Math.pow(front, 6) * .012;
      // 眉弓突出 + 眼窝内陷
      const brow = Math.exp(-((hv - .61) ** 2) / .0035) * Math.pow(front, 4) * .009;
      const eyeSocket = -Math.exp(-((hv - .535) ** 2) / .0032) * Math.exp(-((Math.abs(th) - .34) ** 2) / .028) * .013;
      // 鼻梁与鼻尖雕塑
      const noseBridge = Math.exp(-(th * th) / .016) * sm(.36, .58, hv) * (1 - sm(.59, .68, hv)) * .021;
      const noseTip = Math.exp(-(th * th) / .022) * Math.exp(-((hv - .41) ** 2) / .0028) * .014;
      // 唇部微凸与枕骨饱满度
      const lips = Math.exp(-(th * th) / .045) * Math.exp(-((hv - .25) ** 2) / .0022) * .006;
      const occiput = Math.exp(-((hv - .58) ** 2) / .045) * Math.pow(back, 2) * .011;
      r += cheek + jaw + chin + brow + eyeSocket + noseBridge + noseTip + lips + occiput;
      out.set(side * r, y, Math.cos(th) * r);
    }, 28, 22);
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const socketShade = z > .04 && Math.abs(y - .13) < .018 && Math.abs(Math.abs(x) - .028) < .018 ? .74 : 1;
      const underJaw = y < .032 && z > 0 ? .82 : 1;
      const warmth = z > .05 && y > .08 && y < .14 ? 1.04 : 1;
      const s = socketShade * underJaw;
      colors[i * 3] = s * warmth; colors[i * 3 + 1] = s * .97; colors[i * 3 + 2] = s * .94;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  // 写实人体躯干与自然垂坠衣袍曲面
  function buildTorsoGeometry(longRobe, broad) {
    const geo = surface((u, v, out) => {
      const th = (u - .5) * TAU;
      const y = longRobe ? lerp(-.58, .54, v) : lerp(-.12, .54, v);
      const normY = (y + .12) / .66; // 0 = 胯部, 1 = 肩颈
      let wx, wz;
      if (y < -.12) {
        const skirtT = (-y - .12) / .46;
        wx = lerp(.185, .255, skirtT) * broad;
        wz = lerp(.132, .185, skirtT);
      } else {
        const chest = sm(.15, .82, normY) * (1 - sm(.88, 1, normY) * .48);
        const waistDip = Math.exp(-((normY - .24) ** 2) / .035) * .026;
        wx = (.168 + chest * .058 - waistDip) * broad;
        wz = .112 + chest * .032 - waistDip * .5;
      }
      // 衣料自然垂直褶皱
      const fold = (1 - sm(.65, .98, normY)) * (Math.sin(th * 7 + y * 5.5) * .007 + Math.cos(th * 11 - y * 3.2) * .004);
      const lapel = Math.cos(th) > .55 && y > .12 ? Math.exp(-((Math.abs(th) - .22) ** 2) / .04) * .008 : 0;
      const r = 1 / Math.hypot(Math.sin(th) / wx, Math.cos(th) / wz) + fold + lapel;
      // 背部微弓与胸廓前倾写实姿态
      const spineZ = y > .1 ? -.012 * ((y - .1) / .44) : 0;
      out.set(Math.sin(th) * r, y, Math.cos(th) * r + spineZ);
    }, 24, longRobe ? 18 : 13);
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), x = pos.getX(i), z = pos.getZ(i);
      const hemAO = longRobe ? lerp(.68, 1, sm(-.58, -.2, y)) : lerp(.82, 1, sm(-.12, .1, y));
      const foldAO = .91 + .09 * Math.sin(Math.atan2(x, z) * 7 + y * 5.5);
      const v = hemAO * foldAO;
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = v;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  function buildLimbGeometry(rTop, rMid, rBot, len, cuff = 0) {
    const geo = surface((u, v, out) => {
      const th = u * TAU;
      const r = v < .5 ? lerp(rTop, rMid, v * 2) : lerp(rMid, rBot, (v - .5) * 2);
      const flare = cuff ? cuff * sm(.72, .9, v) * (1 - sm(.94, 1, v)) : 0;
      const crease = Math.sin(v * Math.PI * 5 + Math.cos(th) * 2) * .003 + Math.sin(th * 3 + v * 14) * .0022;
      out.set(Math.sin(th) * (r + crease + flare), -v * len, Math.cos(th) * (r * .92 + crease + flare));
    }, 12, 10);
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = -pos.getY(i) / len;
      const seam = 1 - .1 * Math.exp(-((y - .5) ** 2) / .006) - .09 * sm(.7, .96, y);
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = clamp(seam, .72, 1.02);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  const ARCHETYPES = {
    scholar:    { height: 1.75, broad: .94, robe: true,  skin: 0xd8b094, coat: 0x3b4d59, inner: 0x627782, pants: 0x2a333b, hair: 0x8e9296, beard: 'goatee', glasses: true,  prop: 'spyglass' },
    shipwright: { height: 1.79, broad: 1.09, robe: false, skin: 0xc7926e, coat: 0x33475c, inner: 0x8f8372, pants: 0x3a3733, hair: 0x5c554e, beard: 'full',   apron: 0x7c4e29, headband: 0x8d7b63, prop: 'mallet' },
    elder:      { height: 1.73, broad: .96, robe: true,  skin: 0x996647, coat: 0x6e6245, inner: 0x564c37, pants: 0x3d362b, hair: 0xdcdad2, beard: 'none',   cape: true, shells: true, prop: 'staff' },
    captain:    { height: 1.77, broad: 1.05, robe: false, skin: 0xc28c6b, coat: 0xa67f28, inner: 0x3a474d, pants: 0x3c3a35, hair: 0x76746f, beard: 'full',   hat: 'souwester', prop: 'pipe' },
    innkeeper:  { height: 1.66, broad: .89, robe: false, skin: 0xdab296, coat: 0x456078, inner: 0xcfc7b8, pants: 0x333944, hair: 0x2c2927, beard: 'none',   apron: 0x64472c, towel: true, prop: 'kettle' },
    merchant:   { height: 1.74, broad: 1.06, robe: false, skin: 0xcfa07d, coat: 0x435a6e, inner: 0x8e8373, pants: 0x34322e, hair: 0x322d29, beard: 'trim',   sack: true, abacus: true, prop: 'abacus' },
    guild:      { height: 1.76, broad: .95, robe: true,  skin: 0xdcb69a, coat: 0x2d4a4e, inner: 0xd5cfc2, pants: 0x252c30, hair: 0x262423, beard: 'none',   glasses: true, prop: 'ledger' },
    fishmonger: { height: 1.75, broad: 1.04, robe: false, skin: 0xc8936f, coat: 0x3f5866, inner: 0x9b8e7b, pants: 0x32383e, hair: 0x332e2a, beard: 'trim',   apron: 0x5c4b39, prop: 'cleaver' },
    sailor:     { height: 1.74, broad: 1.02, robe: false, skin: 0xc48d68, coat: 0x4d5e66, inner: 0xa49782, pants: 0x353b40, hair: 0x2f2b27, beard: 'none',   hat: 'straw', prop: 'rope' }
  };

  function create(kit) {
    const { batch, material, timber, steel } = kit;
    const tex = makeTextures();
    const skinBase = new THREE.MeshStandardMaterial({
      map: tex.skinMap, normalMap: tex.skinNrm, normalScale: new THREE.Vector2(.35, .35),
      vertexColors: true, roughness: .64, metalness: .02
    });
    const clothBase = new THREE.MeshStandardMaterial({
      map: tex.clothMap, normalMap: tex.clothNrm, normalScale: new THREE.Vector2(.75, .75),
      vertexColors: true, roughness: .88, metalness: .01
    });
    const leatherBase = new THREE.MeshStandardMaterial({
      map: tex.leatherMap, normalMap: tex.leatherNrm, normalScale: new THREE.Vector2(.85, .85),
      vertexColors: true, roughness: .54, metalness: .06
    });
    const brassMat = material({ color: 0xc69d52, roughness: .32, metalness: .78 });
    const hairMat = material({ roughness: .84, metalness: .04 });
    const eyeMat = material({ roughness: .18, metalness: .08 });
    const sailMat = new THREE.MeshStandardMaterial({
      map: tex.sailMap, normalMap: tex.sailNrm, normalScale: new THREE.Vector2(.55, .55),
      roughness: .82, side: THREE.DoubleSide
    });
    const glowPearl = new THREE.MeshStandardMaterial({
      color: 0xfff0d4, emissive: 0xffcf86, emissiveIntensity: .65, roughness: .22
    });
    const stoneMat = material({ roughness: .94 });
    const netMat = new THREE.MeshStandardMaterial({
      map: Gfx.tex(128, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(70,56,38,.94)'; ctx.lineWidth = 2.4;
        for (let i = -h; i < w + h; i += 16) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); ctx.stroke();
        }
      }),
      transparent: true, alphaTest: .3, side: THREE.DoubleSide, roughness: .92
    });
    const gullBodyMat = new THREE.MeshStandardMaterial({ color: 0x6f787a, roughness: .86 });
    const gullWingMat = new THREE.MeshStandardMaterial({ color: 0xd2d9d6, roughness: .82, side: THREE.DoubleSide });
    const gullBodyGeo = new THREE.SphereGeometry(.09, 7, 5);
    const gullWingGeo = (() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .15, .56, .03, .03, .48, .035, -.13, 0, 0, -.08], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
      return g;
    })();
    const shared = {
      head: buildHeadGeometry(),
      torsoShort: buildTorsoGeometry(false, 1),
      torsoRobe: buildTorsoGeometry(true, .96),
      arm: buildLimbGeometry(.058, .048, .038, .54, .017),
      leg: buildLimbGeometry(.078, .062, .048, .76),
      boot: new THREE.BoxGeometry(.096, .105, .215)
    };

    function tintGeo(src, hex) {
      const g = src.clone(), c = new THREE.Color(hex);
      const count = g.attributes.position.count;
      const base = g.attributes.color;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const br = base ? base.getX(i) : 1, bg = base ? base.getY(i) : 1, bb = base ? base.getZ(i) : 1;
        arr[i * 3] = c.r * br; arr[i * 3 + 1] = c.g * bg; arr[i * 3 + 2] = c.b * bb;
      }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return g;
    }

    // 构建一尊解剖比例写实、衣纹细节丰富的 3D 人物
    function buildHuman(archetypeKey, seed = 1, accentColor, biome = 'pine') {
      const cfg = ARCHETYPES[archetypeKey] || ARCHETYPES.sailor;
      const root = new THREE.Group();
      const scaleH = cfg.height / 1.75;
      root.scale.set(scaleH * cfg.broad, scaleH, scaleH);

      const bodyPivot = new THREE.Group();
      bodyPivot.position.y = .88;
      root.add(bodyPivot);

      // 下肢、绑腿与旧皮靴：独立髋关节枢轴，支持待机重心微移与行走摆动
      const legPivots = [];
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * .096, 0, 0);
        bodyPivot.add(pivot);
        legPivots.push(pivot);
        if (!cfg.robe) {
          const legMesh = new THREE.Mesh(tintGeo(shared.leg, cfg.pants), clothBase);
          legMesh.rotation.x = side > 0 ? .03 : -.02;
          legMesh.castShadow = legMesh.receiveShadow = true;
          pivot.add(legMesh);
        }
        const boot = new THREE.Mesh(tintGeo(shared.boot, 0x3a2a1e), leatherBase);
        boot.position.set(0, -.825, .036);
        boot.castShadow = true;
        pivot.add(boot);
        const sole = new THREE.Mesh(tintGeo(shared.boot, 0x221810), leatherBase);
        sole.position.set(0, -.866, .04); sole.scale.set(1.05, .3, 1.05);
        pivot.add(sole);
      }

      // 躯干与衣襟、腰带、围裙/披肩
      const coatColor = accentColor && archetypeKey === 'fishmonger' ? accentColor : cfg.coat;
      const torsoGeo = tintGeo(cfg.robe ? shared.torsoRobe : shared.torsoShort, coatColor);
      const torsoMesh = new THREE.Mesh(torsoGeo, cfg.hat === 'souwester' ? leatherBase : clothBase);
      torsoMesh.castShadow = torsoMesh.receiveShadow = true;
      bodyPivot.add(torsoMesh);

      const accent = accentColor || cfg.inner;
      const garment = batch(), leather = batch(), metal = batch();
      // 交领中衣领口与腰封
      garment.tube(cfg.inner, [-.055, .49, .062], [.018, .33, .122], .028, .022, 6);
      garment.tube(cfg.inner, [.055, .49, .062], [-.018, .33, .122], .028, .022, 6);
      leather.tube(0x3f2d1e, [0, .035, 0], [0, .095, 0], .178, .175, 16);
      metal.block(0xb8934b, 0, .065, .168, .052, .048, .018);
      // 肩线、短褂层叠下摆与长袍前襟滚边
      for (const s of [-1, 1]) garment.oval(shade(coatColor, .9), s * .176, .472, .004, .076, .052, .088, 0, 0, s * .26);
      if (cfg.robe) {
        garment.tube(shade(accent, .86), [.012, .08, .139], [.018, -.5, .186], .012, .016, 6);
      } else {
        garment.tube(coatColor, [0, .025, 0], [0, -.235, 0], .177, .217, 16);
        garment.tube(shade(coatColor, .72), [0, -.235, 0], [0, -.262, 0], .215, .222, 16);
        for (let b = 0; b < 3; b++) metal.oval(0xc19a52, .012, .395 - b * .092, .139, .012, .012, .008);
      }
      // 港埠色布腰带结与垂穗
      garment.tube(accent, [0, .01, 0], [0, .05, 0], .183, .181, 16);
      garment.oval(shade(accent, .92), .118, .022, .143, .034, .03, .026);
      garment.tube(shade(accent, .88), [.118, .01, .148], [.086, -.2, .158], .026, .017, 6);
      garment.tube(shade(accent, .8), [.098, .012, .152], [.128, -.15, .16], .021, .014, 6);
      // 地域服饰层次：雪港毛领、沙洲披巾、椰岛草饰、窑港皮肩
      if (biome === 'snow') {
        garment.oval(0xd4cec0, 0, .49, -.01, .228, .062, .15);
        garment.tube(0xd9d3c6, [.12, .45, .09], [.17, .1, .09], .05, .032, 6);
      } else if (biome === 'dune') {
        garment.block(0xe9e0c9, 0, .465, -.005, .28, .13, .15, .05);
      } else if (biome === 'palm' && archetypeKey !== 'elder') {
        garment.oval(0x8e8a56, .17, .46, .02, .07, .05, .08);
      } else if (biome === 'basalt') {
        for (const s of [-1, 1]) leather.oval(0x5a402a, s * .188, .468, .002, .066, .045, .082, 0, 0, s * .24);
      }

      if (cfg.apron) {
        // 写实皮质/粗布工匠围裙
        leather.block(cfg.apron, 0, .24, .134, .24, .34, .024, -.04);
        leather.block(cfg.apron, 0, -.18, .138, .28, .48, .024, .03);
        for (const s of [-1, 1]) leather.tube(0x4a311c, [s * .09, .41, .12], [s * .08, .53, .04], .014, .014, 5);
      }
      if (cfg.towel) {
        garment.block(0xdcd5c5, .135, .43, .07, .078, .26, .12, .12, 0, -.15);
        metal.ring(0xc39c4e, .095, .04, .165, .026, .005);
      }
      if (cfg.sack) {
        garment.oval(0x8e7959, .19, .08, -.05, .11, .17, .12, .18, 0, -.22);
        leather.tube(0x5c4228, [-.12, .51, .06], [.18, .18, -.04], .018, .018, 6);
      }
      if (cfg.abacus) {
        leather.block(0x5a3b20, -.14, .01, .145, .11, .085, .022, 0, -.35);
        metal.block(0xc8a153, -.14, .01, .156, .092, .068, .008, 0, -.35);
      }
      if (cfg.cape) {
        // 部落长老草编层叠披肩与贝壳项圈
        for (let i = 0; i < 16; i++) {
          const a = (i / 16 - .5) * TAU;
          const sx = Math.sin(a) * .19, sz = Math.cos(a) * .14;
          garment.tube(i % 2 ? 0x7c6f4b : 0x63573b, [sx * .78, .49, sz * .78], [sx * 1.28, .19, sz * 1.25], .028, .014, 5);
        }
        if (cfg.shells) {
          for (let i = -4; i <= 4; i++) {
            const a = i * .22;
            garment.oval(0xf0e7d5, Math.sin(a) * .115, .44 - Math.cos(a) * .04, Math.cos(a) * .125, .014, .021, .011);
          }
        }
      }
      if (archetypeKey === 'scholar') {
        // 斜挎黄铜单筒望远镜与书囊
        leather.tube(0x4e3521, [-.13, .51, .06], [.17, .06, -.08], .016, .016, 6);
        metal.tube(0xc69e4e, [-.08, .38, .135], [.11, .16, .142], .026, .021, 10);
        leather.oval(0x5b3f27, -.18, -.02, -.04, .055, .11, .095);
      }
      if (archetypeKey === 'captain') {
        // 腰间双陶酒壶
        for (const s of [-1, 1]) leather.oval(0x5e4633, s * .15, -.02, .11, .052, .068, .048);
      }
      garment.mesh(bodyPivot, clothBase);
      leather.mesh(bodyPivot, leatherBase);
      metal.mesh(bodyPivot, brassMat);

      // 头部枢轴（支持自然转头注视玩家）
      const headPivot = new THREE.Group();
      headPivot.position.set(0, .555, 0);
      bodyPivot.add(headPivot);

      const headMesh = new THREE.Mesh(tintGeo(shared.head, cfg.skin), skinBase);
      headMesh.castShadow = headMesh.receiveShadow = true;
      headPivot.add(headMesh);

      const faceFeatures = batch(), hairBatch = batch(), headGear = batch();
      // 双耳
      for (const s of [-1, 1]) {
        faceFeatures.oval(cfg.skin, s * .073, .118, -.006, .012, .026, .018, 0, s * .22);
        // 内陷眼窝中的写实巩膜与深褐虹膜（非凸出黑豆）
        faceFeatures.oval(0xede6dc, s * .027, .131, .071, .0105, .0065, .006);
        faceFeatures.oval(0x241913, s * .027, .131, .0755, .0058, .0058, .004);
        // 写实眉脊毛发
        hairBatch.block(cfg.hair, s * .028, .146, .077, .024, .0055, .008, 0, 0, -s * .08);
      }
      // 颅发与发髻 / 编发 / 胡须
      hairBatch.oval(cfg.hair, 0, .156, -.014, .076, .078, .089);
      const kerchief = archetypeKey === 'fishmonger' || archetypeKey === 'innkeeper';
      if (cfg.cape) {
        // 部落长老白发编辫
        for (let i = -3; i <= 3; i++) {
          const a = i * .36 + Math.PI;
          hairBatch.tube(cfg.hair, [Math.sin(a) * .068, .15, Math.cos(a) * .074], [Math.sin(a) * .088, -.02, Math.cos(a) * .082], .013, .008, 6);
        }
      } else if (!kerchief) {
        // 束发发髻与学者木簪
        hairBatch.oval(cfg.hair, 0, .238, -.028, .032, .028, .034);
        headGear.ring(0x5e4a35, 0, .218, -.026, .028, .006, Math.PI / 2);
        if (archetypeKey === 'scholar') headGear.tube(0x9b7a45, [-.082, .238, -.028], [.082, .242, -.028], .007, .006, 6);
      } else {
        // 酒馆掌柜与鱼贩的旧布包头巾
        headGear.oval(shade(accentColor || 0x8d7b63, .95), 0, .168, -.032, .084, .078, .092);
        headGear.tube(shade(accentColor || 0x8d7b63, .82), [0, .205, -.038], [0, .236, -.05], .048, .022, 10);
      }
      if (cfg.beard === 'full') {
        hairBatch.oval(cfg.hair, 0, .052, .052, .056, .052, .048);
        hairBatch.block(cfg.hair, 0, .074, .078, .042, .012, .016);
      } else if (cfg.beard === 'goatee' || cfg.beard === 'trim') {
        hairBatch.tube(cfg.hair, [0, .062, .074], [0, .012, .078], .018, .006, 6);
        hairBatch.block(cfg.hair, 0, .075, .081, .036, .008, .012);
      }
      if (cfg.glasses) {
        const specs = batch();
        for (const s of [-1, 1]) specs.ring(0xc59d4f, s * .027, .131, .082, .014, .0022);
        specs.block(0xc59d4f, 0, .133, .083, .016, .0025, .003);
        specs.mesh(headPivot, brassMat, false);
      }
      if (cfg.headband) {
        headGear.tube(cfg.headband, [0, .172, -.006], [0, .196, -.006], .078, .076, 16);
      }
      if (cfg.hat === 'souwester') {
        // 老船长宽檐油布防水帽
        headGear.oval(0x8e6b22, 0, .195, -.008, .084, .058, .096);
        headGear.tube(0x7c5c1b, [0, .168, -.012], [0, .182, -.008], .165, .088, 18);
      } else if (cfg.hat === 'straw') {
        // 渔工竹编斗笠
        headGear.tube(0xb2925c, [0, .175, 0], [0, .255, 0], .205, .024, 18);
      }
      faceFeatures.mesh(headPivot, eyeMat, false);
      hairBatch.mesh(headPivot, hairMat);
      headGear.mesh(headPivot, cfg.hat === 'souwester' ? leatherBase : clothBase);

      // 双臂枢轴与写实手掌、手持器物
      const armL = new THREE.Group(), armR = new THREE.Group();
      armL.position.set(-.205, .485, 0);
      armR.position.set(.205, .485, 0);
      bodyPivot.add(armL, armR);

      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        const sleeve = new THREE.Mesh(tintGeo(shared.arm, coatColor), cfg.hat === 'souwester' ? leatherBase : clothBase);
        sleeve.castShadow = true;
        arm.add(sleeve);
        // 写实手掌：掌骨 + 四指 + 拇指，合批为单网格
        const hb = batch();
        hb.oval(cfg.skin, 0, -.004, .004, .042, .052, .025);
        for (let f = 0; f < 4; f++) {
          const fx = (f - 1.5) * .0205;
          hb.tube(cfg.skin, [fx, -.04, .008], [fx * 1.16, -.092 - (f === 1 || f === 2 ? .007 : 0), .02], .0092, .0066, 5);
        }
        hb.tube(cfg.skin, [side * .032, -.012, .01], [side * .058, -.054, .026], .0105, .007, 5);
        const hand = hb.mesh(arm, skinBase);
        hand.position.set(0, -.545, .006);
        hand.rotation.x = -.14;
        hand.castShadow = true;
      }

      // 角色手持写实道具
      const prop = batch();
      if (cfg.prop === 'mallet') {
        armR.rotation.set(-.58, 0, -.12);
        prop.tube(0x6e4b2c, [0, -.56, -.08], [0, -.56, .28], .016, .018, 8);
        prop.block(0x474c50, 0, -.56, .25, .062, .135, .058);
        prop.mesh(armR, steel);
      } else if (cfg.prop === 'staff') {
        armL.rotation.set(-.45, 0, .12);
        const staffWood = batch();
        staffWood.tube(0x695036, [0, -1.36, .16], [.02, .38, .16], .024, .019, 8);
        staffWood.tube(0x785d3f, [.02, .38, .16], [-.02, .56, .18], .028, .036, 8);
        staffWood.mesh(armL, timber);
        const conch = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 10), glowPearl);
        conch.position.set(-.01, .57, .18);
        armL.add(conch);
      } else if (cfg.prop === 'ledger') {
        armL.rotation.set(-.68, .28, .14); armR.rotation.set(-.52, -.22, -.12);
        prop.block(0x283a47, .05, -.54, .09, .16, .21, .034, .35);
        prop.block(0xe8dec6, .05, -.54, .094, .148, .198, .026, .35);
        prop.mesh(armL, clothBase);
      } else if (cfg.prop === 'spyglass') {
        armR.rotation.set(-.44, -.18, -.1);
        prop.tube(0xc59d4f, [0, -.56, .02], [0, -.52, .24], .022, .016, 10);
        prop.mesh(armR, brassMat);
      } else if (cfg.prop === 'pipe') {
        armR.rotation.set(-.72, -.26, -.12);
        prop.tube(0x4d331f, [0, -.55, .04], [0, -.51, .16], .009, .012, 6);
        prop.oval(0x3a2415, 0, -.495, .17, .018, .024, .018);
        prop.mesh(armR, leatherBase);
      } else if (cfg.prop === 'rope') {
        armR.rotation.set(-.38, 0, -.12);
        prop.ring(0xbba071, 0, -.58, .06, .095, .022, Math.PI / 2);
        prop.mesh(armR, clothBase);
      } else {
        armL.rotation.set(-.14, 0, .08); armR.rotation.set(-.22, 0, -.09);
      }

      return {
        group: root, bodyPivot, headPivot, armL, armR, legL: legPivots[0], legR: legPivots[1], seed, prop: cfg.prop,
        baseYaw: 0
      };
    }

    // 构建港口各个交互街区的写实陈设（酒馆外廊桌席、杂货商货摊、行会告示栏、部落圣火）
    function populateHarborLife(land, marketGroup, floorFn, lightsMat) {
      const group = new THREE.Group();
      marketGroup.add(group);
      const wood = batch(), wares = batch(), iron = batch(), glow = batch(), stone = batch();
      const yAt = (ax, inland) => floorFn ? floorFn(ax, land.rz - inland) : world.ground(land, ax, land.rz - inland);
      const setFrame = (ax, inland, yaw = 0) => {
        const y = yAt(ax, inland);
        for (const b of [wood, wares, iron, glow, stone]) b.frame(ax, y, -inland, yaw);
        return y;
      };
      const resetFrames = () => { for (const b of [wood, wares, iron, glow, stone]) b.frame(); };
      function barrel(color, x, z, y, r = .3, h = .84) {
        wood.tube(color, [x, y, z], [x, y + h * .5, z], r * .84, r, 10);
        wood.tube(shade(color, .92), [x, y + h * .5, z], [x, y + h, z], r, r * .8, 10);
        iron.ring(0x3f3a31, x, y + h * .27, z, r * .93, .022, Math.PI / 2);
        iron.ring(0x3f3a31, x, y + h * .73, z, r * .93, .022, Math.PI / 2);
        wares.oval(shade(color, .68), x, y + h + .01, z, r * .78, .025, r * .78);
      }
      function crate(color, x, z, y, w = .62, h = .52, d = .56) {
        wood.block(color, x, y + h * .5, z, w, h, d);
        for (const s of [-1, 1]) {
          wood.block(shade(color, .84), x + s * (w / 2 - .022), y + h * .5, z, .05, h + .03, d + .04);
          wood.block(shade(color, .9), x, y + h * .5, z + s * (d / 2 - .022), w + .04, h + .02, .05);
        }
        wood.block(shade(color, .76), x, y + h - .025, z, w + .05, .05, d + .05);
      }

      // 1. 酒馆外廊木桌、海图、黄铜罗盘与陶酒坛
      {
        const tx = -7.25, tz = -14.3, ty = yAt(tx, 14.3);
        wood.frame(tx, ty, tz, .08); wares.frame(tx, ty, tz, .08); iron.frame(tx, ty, tz, .08);
        wood.block(0x5b3e28, 0, .76, 0, 1.24, .07, .88);
        for (const sx of [-.52, .52]) for (const sz of [-.34, .34]) wood.block(0x47301e, sx, .38, sz, .085, .76, .085);
        wares.block(0xe2d4b5, -.05, .802, .02, .74, .012, .54, 0, .09);
        iron.tube(0xc69d50, [.22, .805, -.08], [.22, .845, -.08], .075, .072, 12);
        wares.oval(0x7c482b, -.42, .91, -.22, .11, .15, .11);
        wares.oval(0xcbbda2, -.22, .84, .24, .055, .042, .055);
        glow.oval(0xffcb78, .44, .92, .22, .07, .11, .07);
        iron.ring(0x30383b, .44, 1.04, .22, .05, .008);
      }

      // 2. 商行杂货铺：竹筐茶叶/海盐/香料、青铜天平、潜水铜盔展示架
      {
        const sx = land.storeX + 1.5, sz = -12.3, sy = yAt(sx, 12.3);
        wood.frame(sx, sy, sz); wares.frame(sx, sy, sz); iron.frame(sx, sy, sz);
        wood.block(0x6b4b32, 0, .44, 0, 1.85, .88, .78);
        for (let b = -1; b <= 1; b++) {
          wares.tube(0x9c7a49, [b * .52, .88, .06], [b * .52, 1.12, .06], .21, .24, 12);
          wares.oval(b === 0 ? 0xf2eee4 : b < 0 ? 0x5c6e46 : 0xb87e42, b * .52, 1.11, .06, .19, .08, .19);
        }
        // 铜盔潜水装具展示
        iron.oval(0xb88642, -.68, 1.06, -.18, .14, .16, .14);
        iron.ring(0x4b3b28, -.68, 1.06, -.04, .065, .014);
      }

      // 3. 航海行会：木制悬赏委托榜、羊皮卷告示与航钟
      {
        const gx = land.guildX + 2.8, gz = -12.6, gy = yAt(gx, 12.6);
        wood.frame(gx, gy, gz, -.12); wares.frame(gx, gy, gz, -.12); iron.frame(gx, gy, gz, -.12);
        for (const s of [-.72, .72]) wood.block(0x523925, s, 1.05, 0, .12, 2.1, .12);
        wood.block(0x694930, 0, 1.48, 0, 1.58, .96, .09);
        wood.block(0x4b3321, 0, 2.02, 0, 1.78, .12, .36, .18);
        for (const [px, py, pw, ph] of [[-.44, 1.58, .38, .46], [.04, 1.52, .42, .52], [.48, 1.6, .34, .42]]) {
          wares.block(0xe8dcc0, px, py, .055, pw, ph, .012, 0, 0, px * .08);
          wares.oval(0xa8382b, px + pw * .24, py - ph * .3, .064, .026, .026, .008);
        }
        iron.tube(0xc69d50, [.88, 1.72, .08], [.88, 1.52, .08], .03, .11, 12);
      }

      // 4. 月牙洲海滩部落圣火堆与图腾木桩
      if (land.id === 'palm') {
        const fx = 26.4, fz = -8.4, fy = yAt(fx, 8.4);
        wood.frame(fx, fy, fz); wares.frame(fx, fy, fz); glow.frame(fx, fy, fz);
        for (let i = 0; i < 10; i++) {
          const a = i * TAU / 10;
          wares.rock(0x57524c, Math.cos(a) * .56, .08, Math.sin(a) * .56, .18, .14, .17, a);
          if (i % 2 === 0) wood.tube(0x4a3421, [Math.cos(a) * .42, .08, Math.sin(a) * .42], [0, .42, 0], .055, .04, 6);
        }
        glow.oval(0xff9638, 0, .32, 0, .24, .34, .24);
        glow.oval(0xffe08a, 0, .44, 0, .13, .24, .13);
      }

      // 5. 集市木轮货车：车厢、六辐木轮、麻袋与货箱
      {
        setFrame(5.7, 16.6, .42);
        wood.block(0x765233, 0, .58, 0, 1.52, .12, .94);
        wood.block(0x845c39, 0, .32, 0, 1.36, .36, .8);
        for (const s of [-1, 1]) {
          wood.block(0x5a3e28, s * .8, .62, 0, .085, .96, 1);
          const wx = s * 1.07, wy = .47, wz = -.05;
          iron.ring(0x3d3328, wx, wy, wz, .45, .055, 0, Math.PI / 2);
          iron.tube(0x3b2c20, [wx, wy, wz], [wx + .06, wy, wz], .06, .055, 6);
          for (let k = 0; k < 6; k++) {
            const a = k * TAU / 6;
            iron.tube(0x4e3a2a, [wx, wy, wz], [wx, wy + Math.sin(a) * .42, wz + Math.cos(a) * .42], .024, .02, 5);
          }
          wood.tube(0x63452d, [s * .38, .62, .48], [s * .34, .56, 1.34], .036, .03, 6);
        }
        crate(0x8a6644, -.34, .26, .64, .62, .34, .46);
        crate(0x82603f, .38, .24, .64, .56, .34, .44);
        wares.oval(0x9a8763, -.36, .83, -.2, .22, .24, .19);
        barrel(0x6d4b2e, .42, -.24, .64, .19, .54);
      }

      // 6. 渔网晾晒架：木桩、麻绳与垂坠网面
      {
        const ax = -6.2, inland = 21.9, yaw = .12;
        setFrame(ax, inland, yaw);
        for (const s of [-1, 1]) {
          wood.tube(0x5f452e, [s * 1.18, 0, 0], [s * 1.14, 2.08, 0], .06, .045, 8);
          wood.tube(0x5a402a, [s * 1.18, 1.02, 0], [s * 1.14, 2.02, 0], .022, .02, 5);
          stone.rock(0x6f6a60, s * 1.18, .04, 0, .22, .12, .2, s * .3);
          for (let f = 0; f < 3; f++) wares.oval(f % 2 ? 0xb1553a : 0xcbb78b, s * (1.04 - f * .07), .62 - f * .02, -.12 - f * .05, .055, .07, .055);
        }
        wood.tube(0x684c32, [-1.32, 2.04, 0], [1.32, 2.04, 0], .046, .042, 8);
        const net = PG.surface((u, v, out) => out.set((u - .5) * 2.25, 1.98 - v * 1.42, -Math.sin(v * Math.PI) * .16), 8, 6);
        const nuv = net.attributes.uv;
        for (let i = 0; i < nuv.count; i++) nuv.setXY(i, nuv.getX(i) * 5.2, nuv.getY(i) * 3.1);
        const netMesh = new THREE.Mesh(net, netMat);
        netMesh.position.set(ax, yAt(ax, inland), -inland); netMesh.rotation.y = yaw;
        group.add(netMesh);
      }

      // 7. 酒馆侧门酒桶、货箱堆与码头缆绳浮标
      for (const [ax, inland, list] of [
        [-6.55, 15.4, [[0, 0, .32, .92, 0x6b4a2d], [.52, .14, .28, .78, 0x725032], [-.36, .58, .26, .72, 0x5f4128]]],
        [5.8, 20.4, [[0, 0, .3, .86, 0x69482c], [.52, .18, .26, .72, 0x745233], [1, -.1, .3, .88, 0x60432a]]]
      ]) {
        setFrame(ax, inland, .2);
        for (const [x, z, r, h, c] of list) barrel(c, x, z, 0, r, h);
      }
      {
        setFrame(9.2, 8.3, -.2);
        crate(0x8b6645, 0, 0, 0, .68, .5, .58);
        crate(0x8b6645, .06, .04, .5, .58, .42, .5);
        crate(0x7b5a3c, .82, .1, 0, .6, .46, .54);
        wares.tube(0xb49b6b, [-.3, .02, .7], [.36, .3, .82], .035, .03, 6);
      }
      {
        setFrame(-5.8, 8.6, .5);
        iron.tube(0x3a3d3c, [0, .08, 0], [0, 1.46, 0], .06, .075, 8);
        iron.ring(0x3a3d3c, 0, 1.56, 0, .11, .028);
        iron.tube(0x313433, [-.46, 1.12, 0], [.46, 1.12, 0], .042, .042, 7);
        for (const s of [-1, 1]) {
          iron.tube(0x333635, [0, .1, 0], [s * .44, .36, 0], .06, .048, 7);
          iron.tube(0x2e3130, [s * .44, .36, 0], [s * .58, .5, 0], .075, .03, 6);
        }
        for (const [bx, bz, c] of [[.8, .3, 0xc25a3a], [1.25, .58, 0xd8c9a4], [1.55, .1, land.paint]]) {
          wares.oval(c, bx, .16, bz, .17, .22, .17);
          wares.tube(0x4a3a2a, [bx, .34, bz], [bx + .05, .5, bz], .045, .015, 5);
        }
        wares.ring(0xa08c66, -.55, .06, .52, .36, .055, Math.PI / 2);
        wares.ring(0xa08c66, -.55, .12, .52, .3, .05, Math.PI / 2);
      }

      // 8. 晾衣绳
      {
        setFrame(-9.3, 23.4, .05);
        for (const s of [-1, 1]) wood.tube(0x5d422c, [s * 1.35, 0, 0], [s * 1.3, 2.3, 0], .05, .038, 8);
        wood.tube(0x54412f, [-1.35, 2.25, 0], [1.35, 2.25, 0], .02, .02, 5);
        const laundry = [0xd9d2c0, land.paint, 0xb9a98a, 0xe4dccb, 0x6f858c];
        for (let i = 0; i < 5; i++) {
          wares.block(laundry[i % laundry.length], -.94 + i * .46, 1.9 + (i % 2) * .1, .02, .36, .72 + (i % 3) * .08, .018, .1, i * .13);
        }
      }

      // 9. 鱼市角落的航钟
      {
        const bx = land.id === 'palm' ? 4.7 : 4.55, inland = 23.6;
        setFrame(bx, inland, -.12);
        wood.block(0x5c412c, 0, 1.3, 0, .17, 2.6, .17);
        wood.block(0x66482f, .24, 2.42, 0, .62, .11, .13);
        iron.tube(0xb98d42, [.44, 2.38, 0], [.44, 2.24, 0], .12, .24, 12);
        iron.ring(0xc39a4e, .44, 2.06, 0, .09, .016);
        wares.oval(0x3d3125, .44, 2.22, 0, .06, .08, .06);
        wood.tube(0xa28c64, [.44, 2.42, 0], [.42, 1.72, .06], .015, .013, 5);
        stone.rock(0x716b60, 0, .08, 0, .26, .16, .24, .4);
      }

      // 10. 酒馆外廊剧目木牌
      {
        const menuMap = Gfx.tex(256, 160, (ctx, w, h) => {
          ctx.fillStyle = '#2c2218'; ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#a98a5b'; ctx.lineWidth = 5; ctx.strokeRect(6, 6, w - 12, h - 12);
          ctx.fillStyle = '#f2e3c2'; ctx.textAlign = 'center'; ctx.font = 'bold 26px serif';
          ctx.fillText('海风酒馆', w / 2, 40);
          ctx.font = '18px serif'; ctx.fillStyle = '#d9c7a4';
          ctx.fillText('热鱼汤 · 麦酒 · 烤饼', w / 2, 78);
          ctx.fillText('潮船靠岸 头一盏半价', w / 2, 108);
          ctx.fillStyle = '#b9563f'; ctx.fillText('今夜：老船长讲沉船旧事', w / 2, 136);
        }, { clamp: true });
        const menu = new THREE.Mesh(new THREE.PlaneGeometry(.78, .5), new THREE.MeshBasicMaterial({ map: menuMap }));
        menu.position.set(-9.15, yAt(-9.15, 14.0) + 1.15, -13.98); menu.rotation.y = .2;
        group.add(menu);
        setFrame(-9.15, 14.05, .2);
        for (const s of [-1, 1]) wood.tube(0x5c4029, [s * .34, 0, 0], [s * .34, 1.38, 0], .03, .024, 6);
      }

      // 11. 游方学者的书案与浑天仪（有学者的港口）
      if (land.scholarSpot) {
        setFrame(-3.7, 25.6, .25);
        wood.block(0x5a3e28, 0, .72, 0, .9, .07, .62);
        for (const sx of [-.36, .36]) for (const sz of [-.24, .24]) wood.block(0x46301e, sx, .36, sz, .07, .72, .07);
        wares.block(0xe6dabe, -.08, .762, 0, .52, .012, .42, 0, .06);
        for (let s = 0; s < 3; s++) wares.tube(0xe9dfc6, [-.24 + s * .06, .79, .12 - s * .06], [.1 + s * .04, .79, .12 - s * .06], .022, .022, 6);
        wares.block(0x273a44, -.24, .81, -.14, .22, .04, .17, .08);
        wares.block(0x6d3a2c, .22, .8, -.13, .19, .035, .15, -.12);
        iron.ring(0xc49a4e, .18, .9, .08, .1, .01, 0, .4);
        iron.ring(0xc49a4e, .18, .9, .08, .1, .01, 1.1, -.3);
        iron.tube(0xc49a4e, [.18, .78, .08], [.18, .98, .08], .012, .008, 5);
        glow.oval(0xffd27f, -.36, .86, -.16, .045, .07, .045);
      }

      // 12. 月牙洲部落图腾木桩
      if (land.id === 'palm') {
        for (const [ax, inland, yaw] of [[25, 12, .2], [30.7, 11.6, -.3]]) {
          setFrame(ax, inland, yaw);
          wood.tube(0x5c4630, [0, 0, 0], [0, 2.5, .05], .09, .07, 8);
          for (let f = 0; f < 2; f++) {
            wares.oval(0x7d6a4f, 0, .9 + f * .76, .11, .115, .14, .06);
            wares.oval(0x2b2620, -.045, 1 + f * .76, .155, .022, .014, .012);
            wares.oval(0x2b2620, .045, 1 + f * .76, .155, .022, .014, .012);
            wares.block(0x2b2620, 0, .86 + f * .76, .158, .09, .016, .012);
            wares.tube(0x8d7650, [-.16, 1.45 + f * .76, 0], [.16, 1.45 + f * .76, 0], .03, .025, 6);
          }
          for (const s of [-1, 1]) wares.tube(0xd4c9ad, [s * .08, 2.15, .09], [s * .13, 1.92, .13], .026, .016, 5);
          stone.rock(0x5c574f, 0, .07, 0, .24, .14, .22, .5);
        }
      }

      resetFrames();
      wood.mesh(group, timber);
      wares.mesh(group, clothBase);
      iron.mesh(group, brassMat);
      stone.mesh(group, stoneMat);
      glow.mesh(group, lightsMat || new THREE.MeshBasicMaterial({ vertexColors: true }), false);

      // 生成全港口写实 3D NPC 实例
      const actors = (land.npcs || []).map((npc, idx) => {
        const rig = buildHuman(npc.archetype, idx + land.seed * 13, land.paint, land.biome);
        const ny = yAt(npc.lx, land.rz - npc.lz);
        rig.group.position.set(npc.lx, ny, npc.lz - land.rz);
        rig.baseYaw = npc.yaw;
        rig.group.rotation.y = npc.yaw;
        rig.npc = npc;
        group.add(rig.group);
        return rig;
      });

      // 沿横街往返搬运的水手，让港口有人间烟火气
      {
        const walker = buildHuman('sailor', 73 + land.seed * 7, land.paint, land.biome);
        const inland = 13.55, x0 = -17, x1 = 17;
        walker.group.position.set(x0, yAt(x0, inland), -inland);
        walker.walk = { x0, x1, inland, speed: .68 + (land.seed % 1) * .16, offset: land.seed * 5.3 };
        walker.floorFn = yAt;
        group.add(walker.group);
        actors.push(walker);
      }

      // 盘旋的海鸥
      for (let i = 0; i < 4; i++) {
        const gull = new THREE.Group();
        const body = new THREE.Mesh(gullBodyGeo, gullBodyMat);
        body.scale.set(.62, .55, 1.55);
        body.castShadow = false;
        const wingR = new THREE.Mesh(gullWingGeo, gullWingMat);
        const wingL = new THREE.Mesh(gullWingGeo, gullWingMat);
        wingL.scale.x = -1;
        gull.add(body, wingL, wingR);
        group.add(gull);
        actors.push({
          gull: true, group: gull, wingL, wingR, seed: i + land.seed,
          cx: (i % 2 ? 1 : -1) * (6 + i * 3.5), cz: -13 - (i % 3) * 4.5,
          cy: 10.5 + i * 1.8, rx: 13 + i * 3.2, rz: 8 + i * 2.6,
          speed: .2 + i * .035, phase: land.seed + i * 1.7
        });
      }

      return { group, actors };
    }

    // 动画更新港口写实人物（自然呼吸、衣摆微动、工匠锤击与平滑转头注视玩家）
    function updateActors(actors, land, playerPos, time) {
      if (!actors) return;
      for (const rig of actors) {
        if (rig.gull) {
          const a = time * rig.speed + rig.phase;
          const x = rig.cx + Math.cos(a) * rig.rx, z = rig.cz + Math.sin(a) * rig.rz;
          rig.group.position.set(x, rig.cy + Math.sin(time * .68 + rig.phase) * 1.5, z);
          rig.group.rotation.y = Math.atan2(-Math.sin(a) * rig.rx, Math.cos(a) * rig.rz);
          rig.group.rotation.z = Math.sin(time * 1.15 + rig.phase) * .16;
          const flap = Math.sin(time * 7.2 + rig.phase) * .52;
          rig.wingR.rotation.z = .14 + flap;
          rig.wingL.rotation.z = -.14 - flap;
          continue;
        }
        if (rig.walk) {
          const { x0, x1, inland, speed, offset } = rig.walk;
          const span = x1 - x0, lap = (time * speed + offset) % (span * 2);
          const dir = lap < span ? 1 : -1;
          const x = x0 + (dir > 0 ? lap : span * 2 - lap);
          rig.group.position.set(x, rig.floorFn(x, inland), -inland);
          rig.group.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          const pace = time * 4.4 * speed + rig.seed;
          const stride = Math.sin(pace);
          rig.bodyPivot.position.y = .88 + Math.abs(Math.cos(pace)) * .016;
          rig.bodyPivot.rotation.z = Math.sin(pace) * .03;
          if (rig.legL) rig.legL.rotation.x = stride * .4;
          if (rig.legR) rig.legR.rotation.x = -stride * .4;
          rig.armL.rotation.x = -.14 - stride * .28;
          rig.armR.rotation.x = -.2 + stride * .28;
          rig.headPivot.rotation.y = Math.sin(pace * .5) * .12;
          rig.headPivot.rotation.x = 0;
          continue;
        }
        const t = time * 1.9 + rig.seed;
        rig.bodyPivot.position.y = .88 + Math.sin(t) * .009;
        rig.bodyPivot.rotation.z = Math.sin(t * .5) * .014;
        if (rig.prop === 'mallet') {
          rig.armR.rotation.x = -.58 + Math.sin(time * 3.8 + rig.seed) * .28;
        } else if (rig.prop === 'staff') {
          rig.armR.rotation.x = -.18 + Math.sin(t * .7) * .06;
        } else {
          rig.armL.rotation.x = -.16 + Math.sin(t * .8) * .045;
          rig.armR.rotation.x = -.24 - Math.sin(t * .8) * .045;
        }
        let targetHeadYaw = Math.sin(t * .35) * .14;
        if (playerPos && rig.npc) {
          const dist = world.distance(playerPos, rig.npc.point);
          if (dist < 7.5) {
            const worldToPlayer = Math.atan2(playerPos.x - rig.npc.point.x, playerPos.z - rig.npc.point.z);
            const localToPlayer = world.angle(worldToPlayer - land.face - rig.baseYaw);
            if (Math.abs(localToPlayer) < 1.25) targetHeadYaw = clamp(localToPlayer * .72, -.82, .82);
          }
        }
        rig.headPivot.rotation.y = lerp(rig.headPivot.rotation.y, targetHeadYaw, .14);
        rig.headPivot.rotation.x = Math.sin(t * .6) * .03;
      }
    }

    // 建造写实远洋双桅帆船 (caravel) 与三桅重型盖伦帆船 (galleon) 及海上 NPC 船只
    function buildSailingVessel(kind, opts = {}) {
      const isGalleon = kind === 'galleon';
      const isPirate = opts.pirate === true;
      const isNPC = opts.npc === true;
      const L = isGalleon ? 13.6 : 10.2;
      const W = isGalleon ? 4.35 : 3.45;
      const H = isGalleon ? 2.15 : 1.72;
      const group = new THREE.Group();
      const hull = batch(), deck = batch(), iron = batch(), trim = batch();

      // 1. 船壳曲肋放样（龙骨 → 水线防污铜黑漆 → 橡木外板 → 护舷木 → 船尾高艉楼）
      const nu = isNPC ? 16 : 24, nv = 10;
      const hullPos = [], hullCol = [], hullUV = [], hullIdx = [];
      const cBottom = new THREE.Color(isPirate ? 0x1b1918 : 0x26221e);
      const cPlank1 = new THREE.Color(isPirate ? 0x342823 : 0x5c3e28);
      const cPlank2 = new THREE.Color(isPirate ? 0x473129 : 0x765136);
      const cStripe = new THREE.Color(isPirate ? 0x7a241d : isGalleon ? 0x8e6b32 : 0x2c5258);
      const tmpC = new THREE.Color();

      for (let side of [-1, 1]) {
        const baseV = hullPos.length / 3;
        for (let i = 0; i <= nu; i++) {
          const u = i / nu; // 0 = 船尾 (+z), 1 = 船首 (-z)
          const z = (.5 - u) * L;
          const fullness = u < .5
            ? .68 + .32 * Math.sin(u * Math.PI)
            : Math.pow(Math.cos((u - .5) * Math.PI * .98), .66);
          const sternRaise = Math.pow(Math.max(0, .34 - u) / .34, 1.7) * (isGalleon ? 1.45 : .95);
          const bowRaise = Math.pow(Math.max(0, u - .68) / .32, 1.8) * (isGalleon ? .92 : .68);
          const sheer = H + sternRaise + bowRaise;
          for (let j = 0; j <= nv; j++) {
            const v = j / nv; // 0 = 龙骨, 1 = 舷顶
            const flare = Math.pow(v, .52) * (.86 + .18 * v);
            const tumblehome = isGalleon && v > .72 ? (v - .72) * .28 : 0;
            const x = side * W * .5 * fullness * Math.max(.04, flare - tumblehome);
            const y = -.85 + v * (sheer + .85);
            hullPos.push(x, y, z);
            hullUV.push(u * 6, v * 3);
            if (v < .28) tmpC.copy(cBottom);
            else if (v > .76 && v < .88) tmpC.copy(cStripe);
            else tmpC.copy((j & 1) ? cPlank1 : cPlank2);
            const ao = .66 + .34 * v;
            hullCol.push(tmpC.r * ao, tmpC.g * ao, tmpC.b * ao);
          }
        }
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
          const a = baseV + i * (nv + 1) + j, b = a + nv + 1;
          if (side > 0) hullIdx.push(a, a + 1, b, a + 1, b + 1, b);
          else hullIdx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const hullGeo = new THREE.BufferGeometry();
      hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullPos, 3));
      hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(hullCol, 3));
      hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hullUV, 2));
      hullGeo.setIndex(hullIdx);
      hullGeo.computeVertexNormals();
      const hullMesh = new THREE.Mesh(hullGeo, timber);
      hullMesh.castShadow = hullMesh.receiveShadow = true;
      group.add(hullMesh);

      // 船尾封板、龙骨与斜桅杆 (Bowsprit)
      const sternY = H + (isGalleon ? 1.45 : .95);
      hull.block(isPirate ? 0x32241f : 0x5c3e28, 0, (sternY - .5) * .5, L * .5, W * .66, sternY + .5, .22, .14);
      // 船尾雕花黄铜舷窗与艉灯
      for (const sx of [-.65, 0, .65]) {
        iron.block(0xc49c4e, sx * (isGalleon ? 1.15 : .85), sternY - .55, L * .5 + .12, .34, .44, .08);
      }
      deck.tube(0x6c4a2f, [0, H + .45, -L * .42], [0, H + 1.35, -L * .72], .13, .065, 10);

      // 主甲板与高艉楼甲板 (Quarterdeck)
      const qDeckY = isGalleon ? 2.02 : 1.56;
      const mDeckY = isGalleon ? 1.24 : .98;
      const qLen = L * .34;
      const qZ = L * .5 - qLen * .5;
      deck.block(0x886241, 0, mDeckY, -L * .08, W * .84, .12, L * .72);
      deck.block(0x946b47, 0, qDeckY, qZ, W * .78, .14, qLen);
      // 舱口格栅、木桶与船首铁锚
      deck.block(0x5a3e28, 0, mDeckY + .14, -.65, 1.45, .18, 1.75);
      for (const s of [-1, 1]) {
        iron.ring(0x3a3f42, s * W * .38, H + .42, -L * .39, .24, .042, 0, Math.PI / 2);
        iron.block(0x32373a, s * W * .39, H + .12, -L * .39, .08, .58, .08);
        // 艉楼木栏杆立柱
        for (let p = 0; p <= 6; p++) {
          const pz = L * .5 - p * (qLen / 6);
          deck.block(0x6d4b30, s * W * .37, qDeckY + .46, pz, .08, .78, .08);
        }
        deck.tube(0x8b623f, [s * W * .37, qDeckY + .86, L * .5], [s * W * .37, qDeckY + .86, L * .5 - qLen], .055, .055, 8);
      }
      deck.tube(0x8b623f, [-W * .36, qDeckY + .86, L * .5 - qLen], [W * .36, qDeckY + .86, L * .5 - qLen], .052, .052, 8);

      // 第一人称驾驶台：硬木雕花舵轮 + 黄铜罗经柜 (Binnacle)
      let wheel = null, compass = null;
      if (!isNPC) {
        const helmZ = -world.vessels[kind].helmZ; // ship local +z is aft!
        deck.block(0x593c26, 0, qDeckY + .52, helmZ - .18, .32, .96, .28);
        iron.tube(0xc59d4e, [0, qDeckY + .55, helmZ - .58], [0, qDeckY + 1.06, helmZ - .58], .13, .11, 14);
        const rose = Gfx.tex(128, 128, ctx => {
          ctx.fillStyle = '#12262e'; ctx.fillRect(0, 0, 128, 128); ctx.translate(64, 64);
          ctx.strokeStyle = '#d8c596'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 56, 0, TAU); ctx.stroke();
          ctx.fillStyle = '#e56b55'; ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(9, 0); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#cbd8d2'; ctx.beginPath(); ctx.moveTo(0, 48); ctx.lineTo(8, 0); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
        }, { clamp: true });
        compass = new THREE.Mesh(new THREE.CircleGeometry(.102, 24), new THREE.MeshBasicMaterial({ map: rose }));
        compass.rotation.x = -1.18;
        compass.position.set(0, qDeckY + 1.08, helmZ - .58);
        group.add(compass);

        const spokes = batch();
        spokes.ring(0x6e482b, 0, 0, 0, .42, .036);
        spokes.ring(0xc69d4f, 0, 0, .005, .14, .016);
        for (let k = 0; k < 8; k++) {
          const a = k * TAU / 8;
          spokes.tube(0x855936, [0, 0, 0], [Math.sin(a) * .51, Math.cos(a) * .51, 0], .022, .014, 8);
          spokes.oval(0xc69d4f, Math.sin(a) * .52, Math.cos(a) * .52, 0, .024, .024, .024);
        }
        wheel = spokes.mesh(group, timber);
        wheel.position.set(0, qDeckY + .92, helmZ - .03);
      }

      // 桅杆、横桁与可鼓风曲张帆布（帆底高于驾驶视线，绝不遮挡第一人称正前方视野！）
      const masts = isGalleon
        ? [[-L * .27, 9.6, 3.6], [0, 11.2, 4.3], [L * .24, 8.4, 3.0]]
        : [[-L * .21, 8.6, 3.2], [L * .12, 9.6, 3.6]];
      const sails = [];
      masts.forEach(([mz, mh, sw], mi) => {
        const baseY = mz > L * .15 ? qDeckY : mDeckY;
        deck.tube(0x6c4a2e, [0, baseY, mz], [0, baseY + mh, mz], isGalleon ? .17 : .14, .075, 10);
        // 瞭望斗桅盘
        deck.tube(0x523823, [0, baseY + mh * .68, mz], [0, baseY + mh * .71, mz], .48, .56, 10);
        // 两侧桅支索 (Shrouds)
        for (const s of [-1, 1]) {
          iron.tube(0x473e33, [s * W * .41, baseY + .45, mz + .35], [0, baseY + mh * .68, mz], .018, .012, 5);
          iron.tube(0x473e33, [s * W * .41, baseY + .45, mz - .35], [0, baseY + mh * .68, mz], .018, .012, 5);
        }
        const yardTop = baseY + mh * .86;
        const yardBot = baseY + (isNPC ? 1.85 : 2.55); // 第一人称视线以上留足通透视野
        deck.tube(0x745033, [-sw * .54, yardTop, mz], [sw * .54, yardTop, mz], .065, .045, 8);
        deck.tube(0x745033, [-sw * .5, yardBot, mz], [sw * .5, yardBot, mz], .055, .04, 8);

        const sailGeo = surface((u, v, out) => {
          const x = (u - .5) * sw * lerp(.94, 1.0, v);
          const y = lerp(yardBot, yardTop, v);
          const belly = Math.sin(v * Math.PI) * Math.cos((u - .5) * Math.PI) * -.58;
          out.set(x, y, mz + belly);
        }, 12, 10);
        const sMat = isPirate
          ? new THREE.MeshStandardMaterial({ map: tex.sailMap, normalMap: tex.sailNrm, color: 0x3b3532, roughness: .88, side: THREE.DoubleSide })
          : sailMat;
        const sailMesh = new THREE.Mesh(sailGeo, sMat);
        sailMesh.castShadow = !isNPC;
        sailMesh.userData.yardTop = yardTop;
        sailMesh.userData.yardBot = yardBot;
        group.add(sailMesh);
        sails.push(sailMesh);

        // 桅顶风向旗帜
        trim.block(isPirate ? 0x8e221b : isGalleon ? 0xc89a42 : 0x2b7a78, 0, baseY + mh + .12, mz + .42, .03, .26, .84);
      });

      hull.mesh(group, timber);
      deck.mesh(group, timber);
      iron.mesh(group, steel);
      trim.mesh(group, clothBase, false);

      function trimSails(speed, helm, time) {
        const open = isNPC ? 1 : helm ? clamp(.35 + Math.abs(speed) / 14, .35, 1) : .18;
        sails.forEach((s, idx) => {
          s.scale.y = lerp(.16, 1, open);
          s.position.y = s.userData.yardTop * (1 - s.scale.y);
          s.rotation.y = Math.sin(time * 1.4 + idx) * .035 * open;
        });
      }
      return { group, wheel, compass, trimSails };
    }

    // 42 米写实巨型远古海石拱门（双柱海蚀岩体 + 顶梁石拱 + 远古青铜符环）
    function buildSeaArch(stoneMat) {
      const group = new THREE.Group();
      const arch = world.seaArch;
      group.position.set(arch.x, 0, arch.z);
      group.rotation.y = -arch.yaw;
      const rock = batch(), carving = batch();
      const r = rng(7719);
      const blob = new THREE.DodecahedronGeometry(1, 1);
      const pos = blob.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const k = .82 + .34 * noise3(x * 2.2, y * 2.2, z * 2.2 + 4);
        pos.setXYZ(i, x * k, y * k, z * k);
      }
      blob.computeVertexNormals();

      for (const side of [-1, 1]) {
        const px = side * arch.halfSpan;
        for (let tier = 0; tier < 9; tier++) {
          const h = -2.5 + tier * 4.4;
          const taper = 1 - tier * .055;
          const rad = (5.4 - tier * .24) * taper;
          const lean = side * (tier > 5 ? -(tier - 5) * 1.65 : -tier * .22);
          rock.stamp(blob, tier < 2 ? 0x484d49 : 0x6c7068, px + lean, h, (r() - .5) * .9, rad, 3.4, rad * .92, (r() - .5) * .18, r() * TAU, side * .06);
        }
      }
      // 横跨海面的巨型天然石拱顶梁
      for (let step = -4; step <= 4; step++) {
        const u = step / 4;
        const ax = u * (arch.halfSpan - 3.2);
        const ay = 35.5 + (1 - u * u) * 4.8;
        rock.stamp(blob, 0x686d64, ax, ay, 0, 4.2, 2.9, 4.0, .08 * u, step * .7, u * .24);
      }
      // 拱门内壁远古亚特兰蒂斯青铜导航浮雕环
      carving.ring(0x8e9c7a, 0, 32.8, 0, 2.4, .22);
      rock.mesh(group, stoneMat);
      carving.mesh(group, brassMat);
      return group;
    }

    // 迷雾核心海面断柱与沉没巨像遗迹 + 海上沉船残骸 + 漂流货箱 + 沧溟巨鲸
    function buildOceanWorld(scene, stoneMat) {
      const root = new THREE.Group();
      scene.add(root);

      // 1. 海中巨型石拱门
      const archMesh = buildSeaArch(stoneMat);
      root.add(archMesh);

      // 2. 亚特兰蒂斯古海核心露出水面的断折大理石廊柱与巨像残躯
      const atlantisGroup = new THREE.Group();
      atlantisGroup.position.set(world.abyss.x, 0, world.abyss.z);
      const ruinStone = batch(), ruinGold = batch();
      for (let i = 0; i < 8; i++) {
        const th = i * TAU / 8 + .42;
        if (Math.abs(Math.sin(th - 2.35)) < .38) continue;
        const rx = Math.cos(th) * 35.5, rz = Math.sin(th) * 35.5;
        const tall = 5.5 + (i % 3) * 3.4;
        ruinStone.tube(0xbec4be, [rx, -6, rz], [rx + (i % 2 ? .4 : -.3), tall, rz], 1.65, 1.42, 14);
        ruinStone.block(0xcfd4cc, rx, tall + .45, rz, 3.6, .85, 3.6, .08 * (i % 3 - 1), th);
        ruinGold.ring(0xc69e4e, rx, tall * .62, rz, 1.56, .11, Math.PI / 2);
      }
      // 水下隐约可见的沉没环形圣殿阶梯与发光核心光晕
      ruinStone.tube(0x527a82, [0, -8.5, 0], [0, -5.2, 0], 18, 13, 24);
      ruinGold.ring(0x6fe8dc, 0, -4.6, 0, 8.5, .42, Math.PI / 2);
      ruinStone.mesh(atlantisGroup, stoneMat);
      ruinGold.mesh(atlantisGroup, new THREE.MeshBasicMaterial({ vertexColors: true }), false);
      root.add(atlantisGroup);

      // 3. 沉船打捞点：倾斜折断的桅杆与露出水面的木船肋骨
      const wrecks = world.diveSites.filter(s => s.kind === 'wreck').map(site => {
        const wg = new THREE.Group(), wb = batch();
        wg.position.set(site.x, 0, site.z);
        wb.tube(0x543b27, [-1.2, -2.6, -.8], [1.4, 3.6, .6], .16, .07, 8);
        wb.tube(0x4b3422, [-1.8, .9, -.4], [2.1, 2.2, .5], .08, .05, 6);
        for (let r = -2; r <= 2; r++) {
          wb.tube(0x432f20, [r * .85, -1.2, -.9], [r * .85 + .3, .65 - Math.abs(r) * .12, -.9], .09, .06, 6);
        }
        wb.mesh(wg, timber);
        root.add(wg);
        return { site, mesh: wg };
      });

      // 4. 海上漂流货箱与木桶
      const crateTemplate = (() => {
        const g = new THREE.Group(), b = batch(), ir = batch();
        b.block(0x8e643d, 0, .08, 0, 1.15, .82, .92, .08, .22, -.06);
        b.tube(0x744d2e, [.85, -.12, .45], [.85, .58, .45], .32, .36, 10);
        ir.ring(0x3a3f42, .85, .36, .45, .35, .025, Math.PI / 2);
        b.mesh(g, timber); ir.mesh(g, steel);
        return g;
      })();
      const flotsams = world.flotsamSpots.map(spot => {
        const mesh = crateTemplate.clone();
        mesh.position.set(spot.x, 0, spot.z);
        root.add(mesh);
        return { spot, mesh };
      });

      // 5. 动态海上商船、海盗船与迷雾深海巨兽
      const dynActors = world.seaRoutes.map(route => {
        let model;
        if (route.kind === 'beast') {
          const bg = new THREE.Group(), bb = batch();
          bb.oval(0x2a454e, 0, -.35, 0, 2.1, 1.55, 5.8);
          bb.oval(0x6e857a, 0, .52, -.8, 1.25, .62, 3.2);
          for (let k = -2; k <= 2; k++) bb.block(0x8fa89a, 0, 1.05 - Math.abs(k) * .12, k * 1.1, .18, .65, .58, -.28);
          for (const s of [-1, 1]) bb.oval(0x233b44, s * 1.65, -.15, 5.2, 1.45, .18, .75, 0, s * .38);
          bb.mesh(bg, stoneMat);
          model = { group: bg, beast: true };
        } else {
          model = buildSailingVessel(route.power >= 2 ? 'galleon' : 'caravel', { npc: true, pirate: route.kind === 'pirate' });
        }
        root.add(model.group);
        return { route, model };
      });

      return { root, archMesh, atlantisGroup, wrecks, flotsams, dynActors };
    }

    // 无人岛古神庙、可修复古灯塔、黑曜石古祭坛实景模型
    function buildWildLandmark(land, floorFn, parent) {
      const ws = land.wildSite;
      if (!ws) return null;
      const group = new THREE.Group();
      const y = floorFn(ws.lx, ws.lz);
      group.position.set(ws.lx, y, ws.lz);
      parent.add(group);
      const stone = batch(), wood = batch(), gold = batch();
      let beacon = null;

      if (ws.kind === 'ruin') {
        // 背灯屿远古沉城石庙：石台、残损沟槽石柱、沉城浮雕碑与青铜宝箱
        stone.block(0x888b80, 0, .24, -.8, 7.2, .52, 6.4);
        for (const sx of [-2.8, 2.8]) for (const sz of [-2.2, .8]) {
          const h = sx > 0 && sz > 0 ? 2.4 : 4.2;
          stone.tube(0x9ea296, [sx, .48, sz], [sx, .48 + h, sz], .44, .38, 12);
          stone.block(0xadb0a4, sx, .48, sz, 1.08, .28, 1.08);
        }
        stone.block(0x95998d, 0, 4.85, -2.2, 6.6, .58, 1.15);
        // 沉城浮雕壁画石碑
        stone.block(0x747970, 0, 2.05, -2.55, 2.9, 2.8, .46);
        gold.ring(0xb8964c, 0, 2.25, -2.28, .78, .065);
        gold.ring(0x5fa89e, 0, 2.25, -2.28, .42, .048);
        // 远古青铜箱
        gold.block(0x6e8268, 0, .74, -.95, .92, .56, .62);
      } else if (ws.kind === 'lighthouse') {
        // 断角屿废弃海岸古灯塔
        for (let tier = 0; tier < 4; tier++) {
          const by = tier * 2.85;
          stone.tube(tier % 2 ? 0x8e8a80 : 0xc6c1b4, [0, by, -3.1], [0, by + 2.85, -3.1], 2.05 - tier * .18, 1.87 - tier * .18, 16);
        }
        gold.tube(0x3a4346, [0, 11.4, -3.1], [0, 13.1, -3.1], 1.18, 1.18, 12);
        stone.tube(0x5a463a, [0, 13.1, -3.1], [0, 14.3, -3.1], 1.55, .22, 14);
        // 修缮木脚手架
        for (const s of [-1, 1]) wood.tube(0x6d4e34, [s * 1.95, 0, -1.2], [s * 1.65, 6.2, -1.6], .08, .07, 6);
        beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(.92, .92, 1.45, 12),
          new THREE.MeshBasicMaterial({ color: 0xffe4a0 })
        );
        beacon.position.set(0, 12.2, -3.1);
        beacon.visible = false;
        group.add(beacon);
      } else if (ws.kind === 'altar') {
        // 玄武海蚀黑曜石祭坛
        stone.block(0x3d393a, 0, .28, -2.3, 3.4, .56, 2.8);
        for (const [ox, oz, oh, tilt] of [[-1.1, -2.5, 2.8, -.12], [0, -2.7, 3.5, .05], [1.15, -2.4, 2.5, .14]]) {
          gold.tube(0x1b222b, [ox, .4, oz], [ox + tilt * 2, oh, oz], .42, .16, 6);
        }
      } else if (ws.kind === 'reefPool') {
        for (let i = 0; i < 9; i++) {
          const a = i * TAU / 9;
          stone.rock(i % 2 ? 0xb58d7c : 0x7aa69a, Math.cos(a) * 1.8, .12, Math.sin(a) * 1.8, .48, .28, .44, a);
        }
        gold.oval(0xf5efe2, 0, .22, 0, .22, .16, .22);
      }
      stone.mesh(group, timber);
      wood.mesh(group, timber);
      gold.mesh(group, brassMat);
      return { group, beacon, ws };
    }

    return {
      buildHuman,
      populateHarborLife,
      updateActors,
      buildSailingVessel,
      buildOceanWorld,
      buildWildLandmark
    };
  }

  return { create };
})();

GameGlobal.VoyageActors = VoyageActors;
