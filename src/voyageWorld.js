'use strict';

const VoyageWorld = (() => {
  const { clamp, sm, TAU, rng } = PG;
  const width = 1000, height = 700, day = 720;
  const distance = (from, to) => Math.hypot(to.x - from.x, to.z - from.z);
  const angle = value => Math.atan2(Math.sin(value), Math.cos(value));
  const bearing = (from, to) => Math.atan2(to.x - from.x, from.z - to.z);
  const ahead = (from, yaw, length) => ({ x: from.x + Math.sin(yaw) * length, z: from.z - Math.cos(yaw) * length });
  const inside = point => Math.abs(point.x) < width && Math.abs(point.z) < height;
  const fish = {
    sprat: ['青鳞鱼', 12, 0x689493], mullet: ['鲻鱼', 21, 0x708590], bass: ['花鲈', 39, 0x75816a],
    bream: ['真鲷', 62, 0xd97f72], croaker: ['大黄鱼', 85, 0xcfa44e], cutlass: ['带鱼', 43, 0x7dacbd],
    cod: ['鳕鱼', 46, 0x858e74], herring: ['鲱鱼', 25, 0x53789d], halibut: ['大比目鱼', 108, 0x777459],
    snapper: ['红笛鲷', 54, 0xc85342], grouper: ['东星斑', 120, 0xd5624e], pompano: ['金鲳鱼', 34, 0xe0b84f],
    bonito: ['鲣鱼', 78, 0x48759a], tuna: ['蓝鳍金枪鱼', 266, 0x344b78], sail: ['旗鱼', 395, 0x3f5f9c],
    mackerel: ['鲐鱼', 31, 0x3d8582], amber: ['黄条鰤', 131, 0x769b7e], sword: ['剑鱼', 320, 0x415c80]
  };
  const goods = {
    tea: ['岩茶', 48], salt: ['花盐', 27], wool: ['松绒', 57], glaze: ['窑瓷', 72], fruit: ['椰糖', 36],
    driftwood: ['船板', 33], coconut: ['野椰', 23], rope: ['麻绳', 41],
    pearl: ['深海珍珠', 148], obsidian: ['黑曜晶石', 118], ambergris: ['龙涎香', 215], relicBronze: ['远古青铜器', 290]
  };
  const items = Object.assign({}, fish, goods);
  const vessels = {
    skiff: { id: 'skiff', name: '旧木船', sub: '双桨拼板敞舱木艇', cost: 0, cargo: 12, speed: 5.6, turn: 1.48, armor: 0,
      halfL: 2.35, halfW: .92, margin: 3.8, eyeY: 1.37, helmZ: -.94, castZ: .88, oars: true, sails: 0 },
    cutter: { id: 'cutter', name: '机动渔船', sub: '近海柴油机舵轮渔船', cost: 360, cargo: 18, speed: 14, turn: 1.44, armor: .12,
      halfL: 3.55, halfW: 1.34, margin: 4.3, eyeY: 2.3, helmZ: -1.48, castZ: 1.69, motor: true, sails: 0 },
    caravel: { id: 'caravel', name: '远洋双桅帆船', sub: '硬木纵帆远洋商猎船', cost: 980, cargo: 30, speed: 16.8, turn: 1.24, armor: .28,
      halfL: 5.15, halfW: 1.78, margin: 5.1, eyeY: 2.86, helmZ: -2.42, castZ: 2.18, sails: 2 },
    galleon: { id: 'galleon', name: '远航盖伦帆船', sub: '三桅重型深海远征船', cost: 2380, cargo: 48, speed: 19.2, turn: 1.06, armor: .44,
      halfL: 6.85, halfW: 2.28, margin: 6.1, eyeY: 3.52, helmZ: -3.48, castZ: 2.86, sails: 3 }
  };
  const vesselOrder = ['skiff', 'cutter', 'caravel', 'galleon'];
  const shipGear = {
    stormSail: { id: 'stormSail', name: '风暴稳定帆', cost: 420, desc: '风暴航速损失减半，大幅抑制横摇与乱流偏移' },
    currentProbe: { id: 'currentProbe', name: '洋流探测仪', cost: 560, desc: '稳定迷雾罗盘，结合线索锁定迷雾环流安全航道' },
    divingBell: { id: 'divingBell', name: '深海潜水舱', cost: 780, desc: '下潜氧气 +65 秒，抵御深渊遗迹高压环境' },
    lookout: { id: 'lookout', name: '远距瞭望台', cost: 380, desc: '扩展海图视野，远距标示鱼群、沉船、漂流箱与船队' }
  };
  const explorerGear = {
    repairKit: { id: 'repairKit', name: '修船工具箱', cost: 65, stack: true, max: 12, desc: '海上随时紧急抢修船体 +35%，不占货舱' },
    compassGear: { id: 'compassGear', name: '黄铜航海罗盘', cost: 190, max: 1, desc: '校准浓雾偏航，实时测算海底水深与暗礁' },
    proRod: { id: 'proRod', name: '精锻海钓具', cost: 260, max: 2, desc: '提升稀有大鱼咬钩率，鱼线抗拉强度显著增强' },
    diveSuit: { id: 'diveSuit', name: '铜盔潜水装具', cost: 320, max: 2, desc: '解锁海底沉船、珊瑚秘境与沉城遗迹下潜探索' }
  };
  const clues = {
    journal: { id: 'journal', name: '远航者日记', origin: '无名岛隐秘山洞',
      text: '前人留下的浸水皮质笔记：亚特兰蒂斯不在已知大陆任一侧，藏在大洋东南深处被浓雾与环形乱流包裹的未知海域。' },
    starMist: { id: 'starMist', name: '星象海雾口述录', origin: '海风酒馆老船长',
      text: '老船长年轻时曾在琉璃海东南见过一面终年不散的灰白雾墙；每逢双潮交替、星象偏南时，外围雾障会裂开一道缓流缺口。' },
    seaArch: { id: 'seaArch', name: '海石拱门古训', origin: '月牙洲部落长老',
      text: '原住民世代口传：琉璃海东北矗立着远古先民留下的海中巨型石拱门，穿过双柱门户继续向东南远航，便会踏入神明沉睡之海。' },
    currentShard: { id: 'currentShard', name: '异常洋流残图', origin: '海底沉船铁箱',
      text: '残破的羊皮局部海图，绘着珊瑚洲以南、月牙洲以东的一片逆时针环形暗流带，水下标注着散落的古代石柱。' },
    ruinFresco: { id: 'ruinFresco', name: '沉城浮雕拓片', origin: '背灯屿远古石庙',
      text: '古庙石壁浮雕描绘着三环同心的宏伟海上城邦，中央圣殿悬浮着耀眼晶核，下方波涛吞没石柱，铭文警示“勿纵深渊之核”。' },
    prismNote: { id: 'prismNote', name: '守灯人棱镜手记', origin: '海岸古灯塔与观测台',
      text: '五港灯塔的古铜棱镜原仿自远古航海信标，断角屿老灯塔的折射角直指东南外洋坐标（东经 848 · 南纬 535）。' },
    outpostSlab: { id: 'outpostSlab', name: '亚特兰蒂斯哨站石刻', origin: '迷雾外围水下哨站',
      text: '先民并非亡于外敌，而是以太核心过载引发海床崩陷。大祭司在城沉前降下三道潮汐符印封存核心，以防失控力量撕裂大洋。' },
    scholarCodex: { id: 'scholarCodex', name: '古籍学者考据总卷', origin: '古籍学者沈墨整理',
      text: '沈墨比对多方遗物后剔除了伪造海图，确认迷雾环流中心即亚特兰蒂斯主城，并推演出重启圣殿古老封印的完整铭文次序。' }
  };
  const diary = [
    '我是一名远航者，追寻一个代代相传的古老传说。世人称呼那片海域为亚特兰蒂斯海域。那里沉睡着一座失落的城邦，藏有无尽宝藏，还有远古先民遗失的智慧。',
    '没有人知道它的确切位置。我走遍了无数岛屿，询问过水手、部落长老、港口商人，只拼凑出零星传言：它不在已知大陆的任何一侧，藏在大洋深处被迷雾与乱流包裹的海域。寻常海图不会记载它。',
    '这张海图，是我目前能画出的全部。它只标记了已知的大陆、群岛、港湾航线，没有亚特兰蒂斯。我找不到通往那里的路。风暴摧毁了我的船，我被困在这里。如果后来有人捡到这本日记，愿大海指引你。不要轻易奔赴那片海域，乱流、深海巨兽、诡异海雾，足以吞噬一切航船。',
    '线索不在一张图上，散落在世间各处。'
  ];
  const lands = [], byId = Object.create(null);
  function island(id, name, centerX, centerZ, radiusX, radiusZ, peak, face, biome, info) {
    const land = Object.assign({ id, name, x: centerX, z: centerZ, rx: radiusX, rz: radiusZ, peak, face, biome,
      cos: Math.cos(face), sin: Math.sin(face), seed: 3.7 * (lands.length + 1), span: Math.min(radiusX, radiusZ),
      houses: [], trees: [], rocks: [], blocks: new Map() }, info);
    lands.push(land); byId[id] = land;
    return land;
  }
  const home = island('lamp', '潮风半岛', -390, 285, 169, 147, 45, Math.PI / 2, 'pine', {
    port: '潮风港', good: 'tea', want: 'salt', bid: 'croaker', paint: 0x366c67, roof: 0x414d51,
    culture: '石墙青瓦，茶商等着头班潮船。穿过鱼市，船匠在东边的船台收船。',
    story: '灯塔的旧铜牌只刻了半张图。背面有一行小字：灯灭时，看鱼往哪儿游。'
  });
  island('salt', '白汀大陆', -799, -139, 325, 200, 93, Math.PI / 2, 'dune', {
    port: '白汀埠', good: 'salt', want: 'glaze', bid: 'bass', paint: 0x307db2, roof: 0xb35738,
    culture: '盐池一格格铺向山脚。白墙涂着蓝边，晒盐人按潮高报时。',
    story: '盐田账簿记着一笔奇怪的运费：送五块透镜上船，收件人是北方的守灯人。'
  });
  island('frost', '雪汊半岛', -287, -529, 183, 126, 85, 0, 'snow', {
    port: '雾松港', good: 'wool', want: 'fruit', bid: 'snapper', paint: 0xb24337, roof: 0x434753,
    culture: '陡顶红房一律朝南。鳕鱼挂在屋外风干，入夜后只听得见海钟。',
    story: '雪松下压着一张旧底片：五道光交会在黑脊，海面上没有一艘船。'
  });
  island('kiln', '赤岬', 471, -483, 185, 135, 98, 0, 'basalt', {
    port: '赤岬窑港', good: 'glaze', want: 'tea', bid: 'halibut', paint: 0xb8653b, roof: 0x493c39,
    culture: '黑岩垒成窑，火山灰入釉。开窑那天，家家都把旧碗放上窗台。',
    story: '窑工留下的碎玻璃里有鱼鳞。原来守灯人磨的不是透镜，是引鱼回湾的棱镜。'
  });
  island('palm', '月牙洲', 416, 485, 190, 129, 54, Math.PI, 'palm', {
    port: '椰帆集', good: 'fruit', want: 'wool', bid: 'cod', paint: 0x119a8e, roof: 0xb48448,
    culture: '椰叶编帆，屋子架在木桩上。码头用一把椰糖换第一尾上岸的鱼。',
    story: '一条旧帆缝着五种颜色的线。把它朝海摊开，线头恰好指向五座灯塔。'
  });
  island('west', '西桩礁', -314, -64, 51, 77, 39, 0, 'basalt');
  island('east', '东桩礁', -110, -79, 52, 72, 33, 0, 'pine');
  island('lee', '背灯屿', 50, 149, 87, 69, 31, 0, 'pine');
  island('cape', '断角屿', 95, -359, 65, 92, 51, 0, 'snow');
  const haven = island('gull', '无名岛', -45, 534, 76, 39, 15, 0, 'palm');
  island('black', '玄武列岛', 801, -169, 65, 98, 69, 0, 'basalt');
  island('flint', '火石礁', 723, -66, 33, 41, 21, 0, 'basalt');
  island('coral', '珊瑚洲', 729, 307, 79, 46, 29, 0, 'palm');
  const ports = lands.filter(land => land.port);
  const areas = [
    ['twin', '双桩海峡', -211, -66, 3, '窄口横流', [0.95, 0.28], 0x198593, ['mackerel', 'cutlass', 'bream', 'amber'], 93, 165],
    ['gale', '折帆海峡', 258, -296, 4, '峡风与急浪', [-1.6, 0.8], 0x20627b, ['mackerel', 'bonito', 'amber', 'sword'], 112, 219],
    ['trench', '黑脊海沟', 557, 25, 5, '风暴眼 · 持续破船', [1.1, -1.45], 0x103c63, ['bonito', 'amber', 'tuna', 'sail'], 219, 219],
    ['bay', '回潮湾', -220, 303, 1, '避风内湾', [0.08, -0.06], 0x1a9b99, ['sprat', 'mullet', 'bass', 'croaker']],
    ['shoal', '白汀浅滩', -631, 5, 1, '沙洲缓潮', [0.2, -0.16], 0x46b3ae, ['mullet', 'sprat', 'bream', 'croaker']],
    ['cold', '雾松冷湾', -174, -442, 2, '冷涌与海雾', [0.32, 0.12], 0x45849b, ['herring', 'cod', 'cutlass', 'halibut']],
    ['lava', '赤岬外海', 650, -446, 3, '涌浪推向岩岸', [-0.7, 0.36], 0x1a617f, ['mackerel', 'snapper', 'bonito', 'tuna']],
    ['lagoon', '琉璃海', 353, 433, 2, '暖流珊瑚礁', [-0.24, -0.21], 0x08adac, ['pompano', 'snapper', 'bream', 'grouper']]
  ].map(([id, name, centerX, centerZ, stars, sea, flow, color, pool, radiusX, radiusZ], index) => ({
    id, name, x: centerX, z: centerZ, stars, sea, flow, color, pool, rx: radiusX, rz: radiusZ, index
  }));
  const trench = areas.find(area => area.id === 'trench');
  const abyss = {
    id: 'abyss', name: '迷雾之阈', innerName: '亚特兰蒂斯古海', x: 848, z: 535, stars: 5,
    sea: '浓雾环流 · 沉城之阈', innerSea: '迷雾核心 · 水下古城遗迹',
    flow: [-.92, 1.12], color: 0x0e5b6b, pool: ['bonito', 'tuna', 'sword', 'sail'],
    rx: 114, rz: 106, eyeR: 42, index: 8
  };
  function inAbyss(point) {
    const dx = (point.x - abyss.x) / abyss.rx, dz = (point.z - abyss.z) / abyss.rz;
    return dx * dx + dz * dz <= 1;
  }
  function inAbyssEye(point) {
    return distance(point, abyss) < abyss.eyeR;
  }
  function areaAt(point) {
    if (inAbyss(point)) return abyss;
    let best, nearest = Infinity;
    for (const area of areas) {
      const deltaX = point.x - area.x, deltaZ = point.z - area.z;
      if (area.rx) {
        if ((deltaX / area.rx) ** 2 + (deltaZ / area.rz) ** 2 <= 1) return area;
      } else {
        const squared = deltaX * deltaX + deltaZ * deltaZ;
        if (squared < nearest) { best = area; nearest = squared; }
      }
    }
    return best;
  }
  function world(land, across, localZ) {
    return { x: land.x + across * land.cos + localZ * land.sin, z: land.z - across * land.sin + localZ * land.cos };
  }
  function local(land, point) {
    const deltaX = point.x - land.x, deltaZ = point.z - land.z;
    return { x: land.cos * deltaX - land.sin * deltaZ, z: land.sin * deltaX + land.cos * deltaZ };
  }
  const rim = (land, theta) => {
    const seed = land.seed;
    const folds = Math.sin(theta * 3 + seed) * .106 + Math.cos(theta * 7 - seed) * .058 + Math.sin(theta * 13 + seed) * .021 + Math.cos(theta * 21 - seed) * .009;
    return 1 + folds * (land.port ? sm(.055, .205, 1 - Math.cos(theta)) : 1);
  };
  function outline(land, theta, scale = 1) {
    const radius = rim(land, theta) * scale;
    return world(land, Math.sin(theta) * radius * land.rx, Math.cos(theta) * radius * land.rz);
  }
  function depth(land, across, localZ) {
    const east = across / land.rx, south = localZ / land.rz;
    return (rim(land, Math.atan2(east, south)) - Math.sqrt(east * east + south * south)) * land.span;
  }
  function ground(land, across, localZ) {
    const shore = depth(land, across, localZ);
    if (shore <= 0) return Math.max(-9, shore * (.18 + .19 * sm(0, 6, -shore)));
    const inland = land.rz - localZ, tropical = land.biome === 'palm', seed = land.seed;
    const wild = land.port ? sm(0, 26, Math.max(Math.abs(across) - 46, inland - 79)) : 1;
    const strand = Math.min(1.28, shore * (tropical ? .142 : .192));
    const platform = Math.min(1.28, shore * .24) + sm(35.8, 46, inland) * 2.65 + sm(57, 68, inland) * 3.4;
    if (!wild) return platform;
    const rough = PG.noise3(across * .127, localZ * .143, seed);
    const folds = PG.noise3(across * .046, localZ * .041, seed + 7);
    const ridge = Math.abs(2 * PG.noise3(across * .019, localZ * .023, seed + 5) - 1);
    const rise = sm(tropical ? 6 : 3.6, land.span * .91, shore);
    const foothills = sm(4, 15, shore) * (.33 + .57 * rough + .28 * Math.sin(localZ * .38 + across * .29));
    const peak = land.peak * rise * (.52 + .38 * ridge + .34 * folds + .12 * rough);
    let plain = strand + foothills + peak + (rough - .5) * .19 * sm(0, 3, shore);
    if (land === haven) {
      const caveRim = Math.max(Math.abs(across - 12) - 4.8, Math.abs(localZ - 14) - 4.8);
      plain = PG.lerp(4.3, plain, sm(0, 7, caveRim));
      const campRim = Math.max(Math.abs(across + 7) - 3.3, Math.abs(localZ - 23.2) - 3.2);
      plain = PG.lerp(1.86, plain, sm(0, 4.4, campRim));
    } else if (land.sitePad) {
      const pad = land.sitePad;
      const d = Math.hypot(across - pad.x, localZ - pad.z) - pad.r;
      plain = PG.lerp(pad.y, plain, sm(0, 5.5, d));
    }
    return PG.lerp(platform, plain, wild);
  }
  function altitude(land, point) {
    const spot = local(land, point);
    return ground(land, spot.x, spot.z);
  }
  function nearCoast(point, margin) {
    let nearest = null, deepest = -margin;
    for (const land of lands) {
      if (Math.max(Math.abs(land.x - point.x), Math.abs(land.z - point.z)) > Math.max(land.rx, land.rz) * 1.25 + margin * 2) continue;
      const spot = local(land, point), shore = depth(land, spot.x, spot.z);
      if (shore > deepest) { nearest = land; deepest = shore; }
    }
    return nearest;
  }
  const seaArch = { x: 568, z: 305, yaw: .38, halfSpan: 13.8, pillarR: 5.1, height: 42 };
  const seaObstacles = (() => {
    const list = [];
    const cos = Math.cos(seaArch.yaw), sin = Math.sin(seaArch.yaw);
    for (const side of [-1, 1]) {
      list.push({
        kind: 'archPillar',
        x: seaArch.x + cos * seaArch.halfSpan * side,
        z: seaArch.z + sin * seaArch.halfSpan * side,
        r: seaArch.pillarR
      });
    }
    for (let i = 0; i < 6; i++) {
      const th = i * TAU / 6 + .42;
      if (Math.abs(Math.sin(th - 2.35)) < .45) continue; // 留出进出迷雾核心的开阔水道
      list.push({
        kind: 'atlantisPillar',
        x: abyss.x + Math.cos(th) * 35.5,
        z: abyss.z + Math.sin(th) * 35.5,
        r: 2.9
      });
    }
    return list;
  })();
  function seaHit(point, extra = 0) {
    for (const obs of seaObstacles) {
      const dx = point.x - obs.x, dz = point.z - obs.z, r = obs.r + extra;
      if (dx * dx + dz * dz < r * r) return obs;
    }
    return null;
  }
  function navigable(point, margin = 4) {
    if (!inside(point) || nearCoast(point, margin) || seaHit(point, .6)) return false;
    for (const land of ports) {
      if (distance(point, land.dock) < 25) {
        const spot = local(land, point);
        if (Math.abs(spot.x) < 5.8 && spot.z - land.rz < 18) return false;
      }
    }
    return true;
  }
  function shipCollide(point, yaw, vesselKey, traffic) {
    const spec = vessels[vesselKey] || vessels.skiff;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const samples = [
      [0, 0],
      [0, spec.halfL * .92],
      [0, -spec.halfL * .88],
      [-spec.halfW * .92, spec.halfL * .25],
      [spec.halfW * .92, spec.halfL * .25],
      [-spec.halfW * .88, -spec.halfL * .35],
      [spec.halfW * .88, -spec.halfL * .35]
    ];
    for (const [across, forward] of samples) {
      const px = point.x + across * cos + forward * sin;
      const pz = point.z + across * sin - forward * cos;
      const sample = { x: px, z: pz };
      if (!inside(sample)) return { reason: 'edge', nx: px > width - 2 ? -1 : px < 2 - width ? 1 : 0, nz: pz > height - 2 ? -1 : pz < 2 - height ? 1 : 0 };
      const obs = seaHit(sample, .55);
      if (obs) {
        const dx = point.x - obs.x, dz = point.z - obs.z, len = Math.hypot(dx, dz) || 1;
        return { reason: 'rock', nx: dx / len, nz: dz / len };
      }
      for (const land of ports) {
        if (distance(sample, land.dock) < 26) {
          const spot = local(land, sample);
          if (Math.abs(spot.x) < 5.8 && spot.z - land.rz < 18) {
            const out = world(land, spot.x < 0 ? -7 : 7, Math.max(spot.z, land.rz + 18.5));
            const dx = out.x - sample.x, dz = out.z - sample.z, len = Math.hypot(dx, dz) || 1;
            return { reason: 'pier', nx: dx / len, nz: dz / len };
          }
        }
      }
      const hitLand = nearCoast(sample, spec.margin);
      if (hitLand) {
        const spot = local(hitLand, sample), eps = 2.2;
        const gx = depth(hitLand, spot.x + eps, spot.z) - depth(hitLand, spot.x - eps, spot.z);
        const gz = depth(hitLand, spot.x, spot.z + eps) - depth(hitLand, spot.x, spot.z - eps);
        const wx = -(gx * hitLand.cos + gz * hitLand.sin);
        const wz = -(-gx * hitLand.sin + gz * hitLand.cos);
        const len = Math.hypot(wx, wz) || 1;
        return { reason: 'coast', land: hitLand, nx: wx / len, nz: wz / len };
      }
    }
    if (traffic) {
      for (const other of traffic) {
        if (!other.active) continue;
        const minR = spec.halfW + (other.radius || 2.4);
        const dx = point.x - other.x, dz = point.z - other.z, d = Math.hypot(dx, dz);
        if (d < minR) {
          const len = d || 1;
          return { reason: 'ship', other, nx: dx / len, nz: dz / len };
        }
      }
    }
    return null;
  }
  const onPier = (land, spot) => land.port && Math.abs(spot.x) < 1.56 && spot.z >= land.rz - 7 && spot.z < land.rz + 13.7;
  const cell = (across, localZ) => Math.floor(across / 8) + 256 * Math.floor(localZ / 8);
  function obstacle(land, across, localZ, halfX, halfZ, yaw = 0) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw), block = { x: across, z: localZ, halfX, halfZ, cos, sin };
    const reachX = Math.abs(cos) * halfX + Math.abs(sin) * halfZ + .6, reachZ = Math.abs(sin) * halfX + Math.abs(cos) * halfZ + .6;
    for (let east = Math.floor((across - reachX) / 8); east <= (across + reachX) / 8; east++) {
      for (let south = Math.floor((localZ - reachZ) / 8); south <= (localZ + reachZ) / 8; south++) {
        const key = east + 256 * south;
        if (!land.blocks.has(key)) land.blocks.set(key, []);
        land.blocks.get(key).push(block);
      }
    }
  }
  function blocked(land, across, localZ, radius = 0) {
    const blocks = land.blocks.get(cell(across, localZ));
    if (!blocks) return false;
    for (const block of blocks) {
      const east = across - block.x, south = localZ - block.z;
      const lx = Math.abs(east * block.cos - south * block.sin) - block.halfX;
      const lz = Math.abs(east * block.sin + south * block.cos) - block.halfZ;
      if (radius <= 0) {
        if (lx < 0 && lz < 0) return true;
      } else {
        const cx = Math.max(lx, 0), cz = Math.max(lz, 0);
        if (lx < 0 && lz < 0 || cx * cx + cz * cz < radius * radius) return true;
      }
    }
    return false;
  }
  function pushOutBlocks(land, spot, radius) {
    const seen = new Set();
    let ax = spot.x, az = spot.z;
    for (let pass = 0; pass < 3; pass++) {
      seen.clear();
      const cx0 = Math.floor(ax / 8), cz0 = Math.floor(az / 8);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const list = land.blocks.get((cx0 + dx) + 256 * (cz0 + dz));
        if (!list) continue;
        for (const block of list) {
          if (seen.has(block)) continue;
          seen.add(block);
          const east = ax - block.x, south = az - block.z;
          const rx = east * block.cos - south * block.sin;
          const rz = east * block.sin + south * block.cos;
          const qx = clamp(rx, -block.halfX, block.halfX);
          const qz = clamp(rz, -block.halfZ, block.halfZ);
          let vx = rx - qx, vz = rz - qz;
          const dist2 = vx * vx + vz * vz;
          if (dist2 >= radius * radius) continue;
          if (dist2 > 1e-6) {
            const dist = Math.sqrt(dist2), push = radius - dist;
            vx = vx / dist * push; vz = vz / dist * push;
          } else {
            const px = block.halfX + radius - Math.abs(rx);
            const pz = block.halfZ + radius - Math.abs(rz);
            if (px < pz) { vx = (rx >= 0 ? 1 : -1) * px; vz = 0; }
            else { vx = 0; vz = (rz >= 0 ? 1 : -1) * pz; }
          }
          ax += vx * block.cos + vz * block.sin;
          az += -vx * block.sin + vz * block.cos;
        }
      }
      if (land.npcs) {
        for (const npc of land.npcs) {
          const ex = ax - npc.lx, ez = az - npc.lz, d = Math.hypot(ex, ez), minD = radius + .36;
          if (d < minD) {
            const push = minD - d, ux = d > 1e-4 ? ex / d : 0, uz = d > 1e-4 ? ez / d : 1;
            ax += ux * push; az += uz * push;
          }
        }
      }
    }
    return { x: ax, z: az };
  }
  function walkable(land, point, radius = 0) {
    const spot = local(land, point);
    if (onPier(land, spot)) return !blocked(land, spot.x, spot.z, radius * .5);
    if (land.port && Math.abs(spot.x) < 2.2 && spot.z > land.rz - 5.36) return false;
    const h = ground(land, spot.x, spot.z);
    if (h < .41) return false;
    populate(land);
    return !blocked(land, spot.x, spot.z, radius);
  }
  function resolveFoot(land, from, stepX, stepZ, beached) {
    populate(land);
    const radius = .35;
    const target = { x: from.x + stepX, z: from.z + stepZ };
    if (!inside(target)) return from;
    const curLocal = local(land, from);
    let nextLocal = local(land, target);
    nextLocal = pushOutBlocks(land, nextLocal, radius);
    if (beached && land === haven) {
      const skiffLocal = local(haven, haven.skiff);
      const cos = Math.cos(haven.skiff.yaw), sin = Math.sin(haven.skiff.yaw);
      const ex = nextLocal.x - skiffLocal.x, ez = nextLocal.z - skiffLocal.z;
      const rx = ex * cos - ez * sin, rz = ex * sin + ez * cos;
      const qx = clamp(rx, -.98, .98), qz = clamp(rz, -2.42, 2.42);
      const vx = rx - qx, vz = rz - qz, d2 = vx * vx + vz * vz;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2) || 1e-3, push = radius - d;
        const px = vx / d * push, pz = vz / d * push;
        nextLocal.x += px * cos + pz * sin;
        nextLocal.z += -px * sin + pz * cos;
      }
    }
    const candidate = world(land, nextLocal.x, nextLocal.z);
    if (inside(candidate) && canStep(land, curLocal, nextLocal, radius)) return candidate;
    // 分轴滑移兜底（海岸线、栈桥边缘与陡坡）
    for (const alt of [
      local(land, { x: from.x + stepX, z: from.z }),
      local(land, { x: from.x, z: from.z + stepZ })
    ]) {
      const pushed = pushOutBlocks(land, alt, radius);
      const w = world(land, pushed.x, pushed.z);
      if (inside(w) && canStep(land, curLocal, pushed, radius)) return w;
    }
    return from;
  }
  function canStep(land, prevSpot, spot, radius) {
    if (onPier(land, spot)) return true;
    if (land.port && Math.abs(spot.x) < 2.15 && spot.z > land.rz - 5.36) return false;
    const h = ground(land, spot.x, spot.z);
    if (h < .41) return false;
    const prevH = onPier(land, prevSpot) ? 1.31 : ground(land, prevSpot.x, prevSpot.z);
    const dist = Math.hypot(spot.x - prevSpot.x, spot.z - prevSpot.z);
    if (dist > 1e-4 && h > prevH && (h - prevH) / dist > 1.38) return false; // 峭壁陡坡阻挡
    return !blocked(land, spot.x, spot.z, radius * .85);
  }
  function portAt(point, radius) { return ports.find(land => distance(point, land.dock) < radius); }
  function landing(point) {
    const port = portAt(point, 26);
    if (port) return { land: port, foot: port.entry, yaw: -port.face, port: true };
    const land = nearCoast(point, 14);
    if (!land) return null;
    const spot = local(land, point), theta = Math.atan2(spot.x / land.rx, spot.z / land.rz);
    for (const advance of [6, 4, 9, 12]) for (const offset of [0, 2, -2, 4, -4, 7, -7, 10, -10]) {
      const foot = outline(land, theta + offset / land.span, 1 - advance / land.span);
      if (inside(foot) && distance(foot, point) < 47 && walkable(land, foot)) return { land, foot, yaw: bearing(point, foot), port: false };
    }
    return null;
  }
  haven.beach = world(haven, 1.85, 33.3);
  haven.skiff = Object.assign(world(haven, 0, 38.87), { yaw: -1.23 });
  haven.view = bearing(haven.beach, haven.skiff) - .148;
  haven.launch = Object.assign(world(haven, -.8, 43.5), { yaw: -2.02 });
  haven.finds = [
    ['driftwood', -2.9, 33.2, 2], ['rope', 5.5, 31.5, 1], ['coconut', -10, 28.3, 3], ['driftwood', 15, 32, 2],
    ['rope', -18.5, 30.9, 2], ['coconut', 22.2, 26.4, 3], ['driftwood', -26, 23.4, 3], ['coconut', 2.3, 22.5, 2],
    ['coconut', -16, 12, 2], ['rope', 31, 12, 1], ['driftwood', 36, 29, 2], ['driftwood', -34, -21, 3],
    ['camp', -7, 23.5, 0], ['relic', 12, 12.9, 0]
  ].map(([id, across, localZ, amount], index) => ({ id, index, x: across, z: localZ, amount, point: world(haven, across, localZ) }));
  haven.cave = { x: 12, z: 14 };
  const available = (profile, find) => find.id === 'relic' ? !profile.journal : find.id === 'camp' || !(profile.gathered[find.index] > profile.clock);
  const findLeft = (profile, find) => (profile.partial && profile.partial[find.index] > 0) ? profile.partial[find.index] : find.amount;
  function findAt(profile) {
    if (!profile.foot || profile.foot.island !== haven.id) return null;
    return haven.finds.find(find => distance(profile.foot, find.point) < (find.id === 'relic' ? 2.5 : 3.1) && available(profile, find));
  }
  byId.lee.sitePad = { x: 0, z: 36, r: 5.2, y: 5.4 };
  byId.lee.wildSite = { id: 'leeRuin', kind: 'ruin', name: '背灯屿远古石庙', lx: 0, lz: 36, point: world(byId.lee, 0, 36), clue: 'ruinFresco', item: 'relicBronze', amount: 1 };
  byId.cape.sitePad = { x: 0, z: 66, r: 4.8, y: 5.8 };
  byId.cape.wildSite = { id: 'capeLight', kind: 'lighthouse', name: '断角屿废弃古灯塔', lx: 0, lz: 66, point: world(byId.cape, 0, 66), clue: 'prismNote' };
  byId.black.sitePad = { x: -10, z: 72, r: 4.4, y: 4.8 };
  byId.black.wildSite = { id: 'blackAltar', kind: 'altar', name: '玄武海蚀黑曜祭坛', lx: -10, lz: 72, point: world(byId.black, -10, 72), item: 'obsidian', amount: 2 };
  byId.coral.sitePad = { x: 12, z: 29, r: 4.6, y: 1.9 };
  byId.coral.wildSite = { id: 'coralPool', kind: 'reefPool', name: '珊瑚洲珠母浅池', lx: 12, lz: 29, point: world(byId.coral, 12, 29), item: 'pearl', amount: 2 };
  const wildSites = [byId.lee.wildSite, byId.cape.wildSite, byId.black.wildSite, byId.coral.wildSite];
  const districts = {
    lamp:  [[-34, -22, 22, 33], [-38, -28, -15, -6, 6, 15, 28, 39], [-40, -20, -8, 8, 26, 37], [-25, -10, 11, 23]],
    salt:  [[-34, -21, 24, 34], [-38, -27, -14, -5.8, 8, 29, 39], [-38, -18, -7, 9, 29], [-16, 12, 29]],
    frost: [[-32, -22, 21, 31], [-36, -26, -14, -5.4, 6, 15, 29, 38], [-39, -21, -11, 8, 26, 37], [-23, -7, 8, 26]],
    kiln:  [[-32, -21, 22, 33], [-39, -27, -13, -5, 7, 15, 29, 39], [-39, -20, -9, 9, 27], [-22, 8, 20, 34]],
    palm:  [[-31, -21, 22, 32], [-37, -27, -13, 7, 16, 29], [-39, -17, -6, 10, 29], [-19, 10, 24]]
  };
  const shopNames = { pine: '山茶行', dune: '花盐铺', snow: '松绒铺', basalt: '窑瓷坊', palm: '椰糖铺' };
  for (const land of ports) {
    const point = (across, inland) => world(land, across, land.rz - inland);
    const block = (across, inland, halfX, halfZ, yaw) => obstacle(land, across, land.rz - inland, halfX, halfZ, yaw);
    const storeX = districts[land.id][0][1], guildX = districts[land.id][0][2];
    land.storeX = storeX; land.guildX = guildX; land.shopTitle = shopNames[land.biome];
    land.dock = point(0, -9); land.berth = point(-15, -21); land.entry = point(0, 7);
    land.market = point(0, 19); land.light = point(42, 13); land.site = point(-31, 52);
    land.yard = point(13, 13);
    land.tavern = point(-5.4, 17.4);
    land.merchant = point(storeX, 11.4);
    land.guild = point(guildX, 11.4);
    land.scholarSpot = ['lamp', 'frost', 'kiln'].includes(land.id) ? point(-4.8, 26.4) : null;
    land.elderSpot = land.id === 'palm' ? point(27.5, 9.8) : null;
    block(0, 21, 3.85, 1.88); block(42, 13, 3, 3); block(-31, 52, 1.52, 1.54);
    block(-13, 8.4, 3.16, .42); block(13, 8.1, 1.85, .95);
    block(-7.25, 14.3, .62, .46); // 酒馆外廊海图木桌
    block(guildX + 2.8, 12.6, .82, .32); // 航海行会悬赏木牌
    if (land.id === 'palm') block(26.4, 8.4, .62, .62); // 部落圣火堆
    land.crates = [[-5.2,-20], [-5.35,-21.3], [4.9,-18.8], [5,-20.2], [6.3,-20.2], [-6.1,-12.4], [17.4,-8.2], [18.7,-8.2]];
    for (const [across, along] of land.crates) block(across, -along, .75, .68);
    land.lanes = [
      [4.2, [0, 5], [0, 24], [0, 37], [-1.1, 47], [0, 56], [2, 67], [0, 76]],
      [3.2, [-38, 13], [-21, 10.6], [-8, 10.6], [9, 10.6], [27, 11], [41, 13]],
      [3.8, [-43, 25], [-23, 25.7], [4, 25.6], [23, 25.7], [42, 23.9]],
      [2.7, [-21, 25], [-21, 37], [-26, 46], [-31, 50.5]], [2.8, [22, 11], [22, 37], [18, 47], [18, 61]],
      [3.1, [-40, 47], [-24, 46.5], [4, 46.9], [24, 46.3], [41, 47.6]],
      [2.4, [-30, 51], [-30, 60], [-16, 61], [0, 61], [19, 61], [31, 59]]
    ];
    const random = rng(423 * land.seed);
    function house(across, inland, width, depth, yaw, floors, style) {
      const localZ = land.rz - inland;
      land.houses.push({ x: across, z: localZ, width, depth, yaw, floors, style, level: ground(land, across, localZ) });
      block(across, inland, width * .5 + .23, depth * .5 + .25, yaw);
      const reach = depth * .5 + (land.biome === 'palm' ? .98 : .38);
      block(across + Math.sin(yaw) * reach, inland - Math.cos(yaw) * reach, 1.13, land.biome === 'palm' ? 1.07 : .49, yaw);
    }
    for (const side of [-1, 1]) house(side * 11.65, 17.8, 8.6, 6.25, -side * 1.54, 2, side < 0 ? 'inn' : 'yard');
    districts[land.id].forEach((row, tier) => row.forEach((across, index) => {
      const special = tier === 1 && across < -25 && index === 0;
      const guildHall = tier === 0 && index === 2;
      const mainShop = tier === 0 && index === 1;
      const width = (tier === 0 ? 8.3 : tier === 1 ? 6.7 : 7) + random() * 1.05;
      const depth = 5.5 + random() * 1.2, yaw = (guildHall || mainShop) ? 0 : (random() - .5) * (tier < 2 ? .15 : .38);
      const inland = (guildHall || mainShop) ? 17.9 : [17.9, 32, 52.95, 72][tier] + (random() - .5) * (tier < 2 ? 1.05 : 2.1);
      const floors = tier === 0 ? (guildHall ? 2 : 1) : (tier === 2 && index === 2 ? 3 : random() > .48 || tier === 1 && Math.abs(across) < 10 ? 2 : 1);
      house(across, inland, width, depth, yaw, floors, special ? 'works' : guildHall ? 'guild' : tier === 0 ? 'store' : 'home');
    }));
    const addNpc = (role, name, title, across, inland, yaw, archetype) => {
      const lz = land.rz - inland, p = world(land, across, lz);
      return { id: land.id + '.' + role, role, name, title, lx: across, lz, yaw, point: p, archetype };
    };
    land.npcs = [
      addNpc('market', '周掌柜', land.port + '鱼市东家', -1.85, 18.0, .12, 'fishmonger'),
      addNpc('fisher', '阿海', '老渔工', 2.35, 18.05, -.24, 'sailor'),
      addNpc('tavern', '顾娘子', '海风酒馆掌柜', -5.55, 16.4, 1.48, 'innkeeper'),
      addNpc('captain', '独眼老韩', '远洋退伍船长', -5.75, 14.3, 1.32, 'captain'),
      addNpc('yard', '鲁大匠', '造船工坊主匠', 10.6, 11.4, -.52, 'shipwright'),
      addNpc('merchant', '林行商', land.shopTitle + '大掌柜', storeX - 1.35, 11.9, -.08, 'merchant'),
      addNpc('guild', '裴执事', '航海行会主事', guildX - 1.35, 11.9, .12, 'guild')
    ];
    if (land.scholarSpot) land.npcs.push(addNpc('scholar', '沈墨', '流浪古籍学者', -5.15, 26.2, .38, 'scholar'));
    if (land.elderSpot) land.npcs.push(addNpc('elder', '阿图瓦长老', '月牙洲守海长老', 28.5, 9.6, 2.55, 'elder'));
  }
  function npcAt(land, pos) {
    if (!land || !land.npcs) return null;
    let best = null, near = 3.6;
    for (const npc of land.npcs) {
      const d = distance(pos, npc.point);
      if (d < near) { best = npc; near = d; }
    }
    return best;
  }
  function wildSiteAt(land, pos) {
    if (!land || !land.wildSite) return null;
    return distance(pos, land.wildSite.point) < 5.4 ? land.wildSite : null;
  }
  function populate(land) {
    if (land.ready) return;
    land.ready = true;
    const random = rng(land.seed * 369), palm = land.biome === 'palm', dry = land.biome === 'dune' || land.biome === 'basalt';
    const kind = () => land.biome === 'snow' ? 'fir' : palm || land.biome === 'dune' ? 'palm' : land.biome === 'pine' && random() > .58 ? 'leaf' : 'fir';
    function tree(across, localZ, size, type, yaw) {
      land.trees.push({ x: across, z: localZ, size, kind: type, yaw });
      const radius = .22 + size * .025;
      obstacle(land, across, localZ, radius, radius);
    }
    function rock(across, localZ, size, tall = size * (.34 + .48 * random())) {
      const width = size * (.55 + .28 * random()), yaw = random() * TAU;
      land.rocks.push({ x: across, z: localZ, size, tall, width, yaw });
      if (tall > .56) obstacle(land, across, localZ, size * .84, width * .84, yaw);
    }
    if (land === haven) {
      obstacle(land, 8.18, 14, 1.63, 5.1); obstacle(land, 15.82, 14, 1.63, 5.1);
      obstacle(land, 12, 10.55, 4.25, 1.54); obstacle(land, 12, 12.8, 1.34, .65);
      obstacle(land, -7, 23.5, .58, .58); // 营地篝火石圈碰撞
      obstacle(land, -7, 20.6, 1.85, .95); // 营地斜棚碰撞
      for (const [across, localZ, size, yaw] of [[6.3, 30.1, 9.5, -.34], [9.7, 30.6, 12.2, -.14], [13.6, 28.9, 8.3, .49], [19, 29.7, 10.7, -.57],
          [-6.4, 29.5, 8.9, .53], [-11, 30.5, 11.4, .17], [-14.5, 28, 7, -.35], [-19.6, 27, 9.2, .48], [-2.8, 24.6, 9.1, .63], [4.1, 23.8, 11, -.28]]) {
        tree(across, localZ, size, 'palm', yaw);
      }
      for (const [across, localZ, size] of [[5.7, 36.2, 1.35], [8.2, 36.9, 2.05], [10, 36.2, 1.3], [11.3, 37.1, 1.2], [8.8, 33.5, 1.25],
          [-5.3, 35.2, .96], [-8.1, 34.9, 1.53], [-8.8, 37.8, 2.1], [-11, 36.8, 1.47], [-15.4, 33, 1.44], [-20.4, 34.7, 2.5], [21, 36, 2.43]]) {
        rock(across, localZ, size, size * .5);
        for (let piece = 0; piece < 5; piece++) rock(across + random() * 3.6 - 1.8, localZ + random() * 3 - 1.5, .13 + random() * .72);
      }
    }
    if (land.wildSite) {
      const ws = land.wildSite;
      if (ws.kind === 'ruin') {
        obstacle(land, ws.lx - 3.1, ws.lz, .65, 2.8); obstacle(land, ws.lx + 3.1, ws.lz, .65, 2.8);
        obstacle(land, ws.lx, ws.lz - 2.6, 2.8, .75);
      } else if (ws.kind === 'lighthouse') {
        obstacle(land, ws.lx, ws.lz - 3.1, 2.05, 2.05);
      } else if (ws.kind === 'altar') {
        obstacle(land, ws.lx, ws.lz - 2.3, 1.45, 1.2);
      }
    }
    if (land.port) for (const [across, inland, size] of [[-6.7, 9.1, 8], [7.2, 12.2, 7.6], [-17, 22.8, 8.5], [33, 8.6, 9.5], [-38, 17, 8.1],
        [37, 22, 9.7], [18, 23, 6.2], [-18, 39, 9.4], [12, 42, 8], [31, 42, 10], [-35, 43, 7.5], [-27, 55, 9.8]]) {
      if (!blocked(land, across, land.rz - inland)) tree(across, land.rz - inland, size, land.biome === 'pine' ? 'leaf' : kind(), random() * TAU);
    }
    const reserved = (across, localZ) => land.port && Math.abs(across) < 45 && localZ > land.rz - 79 ||
      land.sitePad && Math.hypot(across - land.sitePad.x, localZ - land.sitePad.z) < land.sitePad.r + 3.2 ||
      land === haven && (Math.abs(across) < 21 && localZ > 19.5 || Math.abs(across - 12) < 6.3 && localZ > 7 && localZ <= 22 ||
       land.finds.some(find => Math.hypot(find.x - across, find.z - localZ) < 2.2));
    const stands = Math.min(1150, Math.ceil(land.rx * land.rz * (palm ? .103 : .046))) * (dry ? .31 : 1);
    for (let index = 0; index < stands; index++) {
      const theta = random() * TAU, radius = Math.sqrt(random()) * .995;
      const across = Math.sin(theta) * land.rx * radius, localZ = Math.cos(theta) * land.rz * radius;
      if (reserved(across, localZ) || blocked(land, across, localZ)) continue;
      const shore = depth(land, across, localZ);
      if (shore < (palm ? 6.5 : 4.7) || ground(land, across, localZ) > land.peak * (palm ? 1.05 : .77)) continue;
      const type = palm && shore > 11 && random() < .47 ? 'leaf' : kind();
      const size = (4.9 + random() * 6.9) * (dry ? .78 : 1);
      tree(across, localZ, size, type, type === 'palm' ? theta + random() * 1.7 - .85 : random() * TAU);
    }
    for (let index = 0; index < Math.min(82, land.span * .73); index++) {
      const theta = random() * TAU, center = local(land, outline(land, theta, .88 + random() * .128));
      for (let count = 0; count < 4; count++) {
        const across = center.x + (random() - .5) * 5.4, localZ = center.z + (random() - .5) * 5.4;
        if (reserved(across, localZ) || depth(land, across, localZ) < -1 || blocked(land, across, localZ)) continue;
        rock(across, localZ, .27 + random() ** 2 * (land.biome === 'basalt' ? 2.64 : 1.83));
      }
    }
  }
  const shoals = [[-217, 276], [-180, 212], [-268, 454], [-501, 71], [-524, -202], [-212, -31], [-219, -155], [-329, -344], [5, -246], [246, -289], [476, -257], [870, -431], [521, 28], [689, 131], [366, 301], [525, 366], [643, 562], [90, 413], [15, 25], [-129, 97]]
    .map(([east, south]) => ({ x: east, z: south })).filter(p => navigable(p));
  const schoolAt = point => shoals.find(spot => distance(spot, point) < 24);
  const diveSites = [
    { id: 'wreckBay', kind: 'wreck', name: '回潮湾古商船沉骸', x: -148, z: 238, depth: 14, tier: 0, clue: 'currentShard',
      desc: '半埋在海床沙脊里的双桅木船肋骨，舱底铁箍木箱依稀完好。',
      rewards: [['relicBronze', 1], ['driftwood', 2]], coins: 165 },
    { id: 'wreckTwin', kind: 'wreck', name: '双桩海峡折戟沉船', x: -236, z: -116, depth: 24, tier: 1,
      desc: '暗流撞碎的远洋货船，散落着青花瓷瓮与铜锚。',
      rewards: [['relicBronze', 1], ['glaze', 2]], coins: 260 },
    { id: 'coralVault', kind: 'reef', name: '琉璃海荧光珊瑚秘窟', x: 632, z: 336, depth: 18, tier: 1,
      desc: '暖流滋养的海底珊瑚拱廊，巨型砗磲与龙涎香静卧岩缝。',
      rewards: [['pearl', 2], ['ambergris', 1]], coins: 220 },
    { id: 'outpost', kind: 'ruin', name: '亚特兰蒂斯外围水下哨站', x: 758, z: 486, depth: 32, tier: 1, clue: 'outpostSlab', puzzle: true,
      desc: '迷雾边缘海底耸立的八角石砌哨塔，三座潮汐导流碑环绕着石刻铭文。',
      rewards: [['relicBronze', 2], ['pearl', 2]], coins: 380 },
    { id: 'sanctum', kind: 'sanctum', name: '亚特兰蒂斯沉没主城 · 核心圣殿', x: 848, z: 535, depth: 48, tier: 2, puzzle: true,
      desc: '层层环廊拱卫的海底宏伟王城：外围哨岗、沉没市集、神殿回廊直抵深渊中央的远古宝核。',
      rewards: [['relicBronze', 3], ['ambergris', 2], ['pearl', 2]], coins: 920 }
  ];
  const diveAt = point => diveSites.find(site => distance(site, point) < 24);
  const flotsamSpots = [
    [-172, 245, 'driftwood', 3], [-442, -32, 'salt', 2], [-84, -296, 'wool', 2], [192, 224, 'rope', 2],
    [318, -142, 'tea', 2], [586, -264, 'obsidian', 1], [486, 268, 'fruit', 3], [708, 432, 'ambergris', 1]
  ].map(([x, z, item, amount], index) => ({ id: 'float' + index, index, x, z, item, amount }));
  function flotsamAt(profile, point) {
    return flotsamSpots.find(box => !(profile.salvaged && profile.salvaged[box.index] > profile.clock) && distance(box, point) < 16);
  }
  const seaRoutes = [
    { id: 'merchSouth', kind: 'merchant', name: '潮风商船 · 顺风号', cx: -65, cz: 315, rx: 145, rz: 42, speed: .011, phase: .3, radius: 3.1, distress: true,
      areaId: 'bay', good: 'tea', desc: '船帆被暗流与海盗冷炮撕裂，船长正挂旗求援（需船板 ×2 或修船工具箱 ×1）。' },
    { id: 'merchNorth', kind: 'merchant', name: '北洋盐船 · 白鸥号', cx: -410, cz: -245, rx: 110, rz: 58, speed: .009, phase: 2.1, radius: 3.1, distress: false,
      areaId: 'cold', good: 'salt', desc: '满载花盐与干粮的远洋商船，可在海上直接互通补给与特产。' },
    { id: 'pirateTwin', kind: 'pirate', name: '黑帆劫掠船 · 断锚号', cx: -212, cz: -66, rx: 24, rz: 48, speed: .016, phase: 1.2, radius: 3.2, power: 1,
      areaId: 'twin', bounty: 320, loot: 'glaze', desc: '游弋在双桩海峡劫掠过往货船的快帆海盗。' },
    { id: 'pirateCove', kind: 'pirate', name: '火石礁海盗旗舰 · 赤鲨号', cx: 652, cz: -104, rx: 24, rz: 22, speed: .012, phase: 3.8, radius: 3.6, power: 2,
      areaId: 'lava', bounty: 580, loot: 'relicBronze', clue: 'currentShard', desc: '盘踞在火石礁隐秘海湾的海盗首领座舰，舱中囤积着劫来的古物。' },
    { id: 'leviathan', kind: 'beast', name: '迷雾深海巨兽 · 沧溟巨鲸', cx: 742, cz: 566, rx: 36, rz: 30, speed: .014, phase: 4.5, radius: 4.2, power: 3,
      areaId: 'abyss', bounty: 760, loot: 'ambergris', desc: '栖息在迷雾之阈外围的远古巨型海兽，背覆青铜色骨甲。' }
  ];
  function seaTraffic(profile) {
    const t = profile ? profile.clock : 0;
    return seaRoutes.map(route => {
      const cooldown = profile && profile.seaEvents && profile.seaEvents[route.id] || 0;
      const cleared = cooldown > t;
      const move = route.distress ? 0 : t * route.speed;
      const th = route.phase + move;
      const x = route.cx + Math.cos(th) * route.rx;
      const z = route.cz + Math.sin(th) * route.rz;
      const dx = -Math.sin(th) * route.rx, dz = Math.cos(th) * route.rz;
      const yaw = Math.atan2(dx, -dz);
      return Object.assign({}, route, { x, z, yaw, active: !(route.kind !== 'merchant' && cleared), assisted: route.distress && cleared });
    });
  }
  function encounterAt(profile, point, traffic) {
    const list = traffic || seaTraffic(profile);
    let best = null, near = 24;
    for (const actor of list) {
      if (!actor.active) continue;
      const d = distance(actor, point);
      if (d < near) { best = actor; near = d; }
    }
    return best;
  }
  function commissionsFor(port, dayIndex = 0) {
    const other = ports[(ports.indexOf(port) + 1 + (dayIndex % (ports.length - 1))) % ports.length];
    const localArea = areaAt(port.dock);
    const targetFish = port.bid;
    const migrateFish = localArea.pool[3] || localArea.pool[2];
    return [
      {
        id: port.id + '.fish.' + targetFish,
        portId: port.id,
        kind: 'fish',
        title: port.port + '鲜鱼急单',
        item: targetFish,
        need: 3,
        reward: price(port, targetFish) * 3 + 135,
        rep: 1,
        desc: '向' + port.port + '行会交付 ' + fish[targetFish][0] + ' ×3，犒赏高于市价。'
      },
      {
        id: port.id + '.trade.' + other.id,
        portId: port.id,
        targetPort: other.id,
        kind: 'trade',
        title: '远洋商路调运 · ' + other.port,
        item: port.good,
        need: 3,
        reward: price(other, port.good) * 3 + 160,
        rep: 1,
        desc: '将 ' + goods[port.good][0] + ' ×3 运抵【' + other.port + '】航海行会交割。'
      },
      {
        id: port.id + '.migrate.' + migrateFish,
        portId: port.id,
        kind: 'fish',
        title: '洄游鱼群追踪 · ' + localArea.name,
        item: migrateFish,
        need: 2,
        reward: price(port, migrateFish) * 2 + 210,
        rep: 2,
        bonusGear: 'repairKit',
        desc: '渔场执事委托：在' + localArea.name + '一带钓获稀有 ' + fish[migrateFish][0] + ' ×2（加赠修船工具箱）。'
      },
      {
        id: port.id + '.patrol',
        portId: port.id,
        kind: 'sea',
        title: port.id === 'lamp' || port.id === 'palm' ? '救助遇险商船' : '清剿航道海盗',
        targetEvent: port.id === 'lamp' || port.id === 'palm' ? 'merchSouth' : port.id === 'kiln' ? 'pirateCove' : 'pirateTwin',
        need: 1,
        reward: 420,
        rep: 2,
        desc: port.id === 'lamp' || port.id === 'palm'
          ? '前往回潮湾东南航线援助遇险的【顺风号】商船，护住商路。'
          : '前往海峡或火石礁击退劫掠航线的黑帆海盗船，保卫渔船往来。'
      }
    ];
  }
  const count = hold => Object.values(hold).reduce((total, value) => total + value, 0);
  function capacity(profile) {
    const spec = vessels[profile.vessel] || vessels.skiff;
    if (spec.id === 'skiff') return 12;
    const perLevel = spec.id === 'galleon' ? 14 : 12;
    return spec.cargo + (profile.hold || 0) * perLevel;
  }
  function price(land, id) {
    const base = items[id][1];
    if (id === 'pearl') return Math.round(base * (land.id === 'lamp' || land.id === 'salt' ? 1.45 : 1.15));
    if (id === 'obsidian') return Math.round(base * (land.id === 'frost' || land.id === 'lamp' ? 1.48 : 1.12));
    if (id === 'ambergris' || id === 'relicBronze') return Math.round(base * (land.id === 'lamp' ? 1.38 : 1.24));
    if (goods[id]) return Math.round(base * (land.want === id ? 1.95 : land.good === id ? .72 : 1.14));
    return Math.round(base * (land.bid === id ? 1.75 : areaAt(land.dock).pool.includes(id) ? 1 : 1.22));
  }
  function fishAt(area, hour, rain, net, school, rodBoost = 0) {
    const active = Math.abs(hour - 6) < 2 || Math.abs(hour - 18) < 2;
    const choice = Math.random();
    const rare = net ? 0 : .065 + (active ? .09 : 0) + rain * .065 + (school ? .07 : 0) + rodBoost * .06;
    return area.pool[choice < rare ? 3 : choice < rare + (net ? .1 : .26 + rodBoost * .05) ? 2 : choice < (net ? .44 : .72) ? 1 : 0];
  }
  function clueProgress(profile) {
    if (!profile) return 0;
    const list = profile.clues || [];
    let score = (profile.journal ? 1 : 0) + list.length + (profile.notes ? Math.min(2, Math.floor(profile.notes.length / 2)) : 0);
    if (list.includes('scholarCodex')) score += 3;
    if (profile.shipGear && profile.shipGear.currentProbe) score += 2;
    return clamp(score / 7, 0, 1);
  }
  function climate(clock, area, point, profile) {
    const hour = (clock % day) * 24 / day;
    const phase = clock / 64 + area.index * 1.733;
    const front = .5 + .32 * Math.sin(phase * 1.87) + .23 * Math.sin(phase * 3.47 + 2.1);
    const capeLit = profile && profile.repairedLight && distance(point, byId.cape.wildSite.point) < 210;
    if (area === abyss) {
      const dist = distance(point, abyss), eye = dist < abyss.eyeR;
      const starWindow = .5 + .5 * Math.sin(clock / day * TAU);
      const guided = profile ? clueProgress(profile) : 0;
      const calmCore = 1 - sm(abyss.eyeR - 8, abyss.eyeR + 14, dist);
      const mist = eye ? .14 : clamp((.9 - .24 * starWindow - .18 * guided) * (1 - calmCore), .22, .92);
      const storm = eye ? .12 : clamp(.48 - .16 * guided + .18 * Math.sin(phase), .18, .82);
      const rain = eye ? 0 : sm(.68, .95, storm) * .45;
      const tide = Math.sin(clock / day * TAU * 2) * .2;
      const swell = eye ? .065 : .28 + .46 * storm;
      const amp = eye ? .45 : .95 + .85 * storm;
      const gyre = eye ? 0 : (1 - calmCore) * (.85 - .38 * guided);
      const wind = eye ? 2.4 : 6.2 + storm * 6.5;
      const name = eye ? '沉城晴空' : starWindow > .78 ? '雾隙微开' : '迷雾乱流';
      const powerCalm = profile && profile.ending === 'power' ? .35 : 1;
      const damage = eye ? 0 : (1.95 - 1.05 * guided) * powerCalm;
      return { hour, name, storm, rain, fog: mist, amp, tide, wind, shelter: eye, swell, vortex: gyre, damage, abyssEye: eye };
    }
    const threat = area.stars, inTrench = area === trench;
    const shelter = portAt(point, 55) || (capeLit && threat <= 4 ? byId.cape : null);
    const powerCalm = profile && profile.ending === 'power' ? .55 : 1;
    const storm = clamp(((front - .34) * 1.35 + (threat - 1) * .105 + (inTrench ? .39 : 0)) * (profile && profile.ending === 'power' ? .78 : 1), .025, 1);
    const rain = sm(.54, .93, storm), seaFog = area.id === 'cold' ? .34 : 0;
    const fog = clamp(seaFog + sm(.76, 1, Math.sin(phase * 1.21 + .4)) * .7 + .21 * rain) * (1 - .45 * rain);
    const amp = (.55 + .22 * (threat - 1) + 1.35 * storm) * (shelter ? .68 : 1);
    const swell = shelter || nearCoast(point, 29) ? .053 : .11 + (threat - 1) * .089 + storm ** 2 * .87;
    const vortex = inTrench ? (1 - sm(9, 124, distance(point, area))) * powerCalm : 0;
    const tide = Math.sin(clock / day * TAU * 2) * .2;
    const wind = (threat * 1.2 + storm * 10.6 + Math.sin(clock * .26) * .7) * (shelter ? .64 : 1);
    const name = rain > .84 ? '雷暴' : rain > .06 ? '阵雨' : fog > .42 ? '海雾' : storm > .33 ? '阴天' : storm > .15 ? '多云' : '晴';
    const damage = shelter ? 0 : (threat === 5 ? 2.4 + rain * 2.65 + vortex * 4 : threat === 4 ? .58 + rain * 1.83 : threat === 3 ? rain * .65 : 0) * powerCalm;
    return { hour, name, storm, rain, fog, amp, tide, wind, shelter, swell, vortex, damage, abyssEye: false };
  }
  return {
    width, height, day, distance, angle, bearing, ahead, inside,
    fish, goods, items, vessels, vesselOrder, shipGear, explorerGear, clues,
    lands, byId, ports, home, haven, areas, abyss, inAbyss, inAbyssEye, areaAt, trench,
    diary, available, findLeft, findAt, populate, blocked, resolveFoot, shipCollide,
    seaArch, seaObstacles, diveSites, diveAt, flotsamSpots, flotsamAt, seaRoutes, seaTraffic, encounterAt,
    npcAt, wildSites, wildSiteAt, commissionsFor, clueProgress,
    world, local, outline, depth, ground, altitude, nearCoast, navigable, onPier, walkable, portAt, landing,
    shoals, schoolAt, count, capacity, price, fishAt, climate
  };
})();

GameGlobal.VoyageWorld = VoyageWorld;
