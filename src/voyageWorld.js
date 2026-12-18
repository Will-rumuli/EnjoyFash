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
  const goods = { tea: ['岩茶', 48], salt: ['花盐', 27], wool: ['松绒', 57], glaze: ['窑瓷', 72], fruit: ['椰糖', 36],
    driftwood: ['船板', 33], coconut: ['野椰', 23], rope: ['麻绳', 41] };
  const items = Object.assign({}, fish, goods);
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
  function areaAt(point) {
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
    const plain = strand + foothills + peak + (rough - .5) * .19 * sm(0, 3, shore);
    if (land === haven) {
      const caveRim = Math.max(Math.abs(across - 12) - 4.8, Math.abs(localZ - 14) - 4.8);
      return PG.lerp(4.3, plain, sm(0, 7, caveRim));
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
  function navigable(point) {
    if (!inside(point) || nearCoast(point, 4)) return false;
    for (const land of ports) {
      if (distance(point, land.dock) < 25) {
        const spot = local(land, point);
        if (Math.abs(spot.x) < 5.8 && spot.z - land.rz < 18) return false;
      }
    }
    return true;
  }
  const onPier = (land, spot) => land.port && Math.abs(spot.x) < 1.56 && spot.z >= land.rz - 7 && spot.z < land.rz + 13.7;
  const cell = (across, localZ) => Math.floor(across / 8) + 256 * Math.floor(localZ / 8);
  function obstacle(land, across, localZ, halfX, halfZ, yaw = 0) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw), block = { x: across, z: localZ, halfX, halfZ, cos, sin };
    const reachX = Math.abs(cos) * halfX + Math.abs(sin) * halfZ, reachZ = Math.abs(sin) * halfX + Math.abs(cos) * halfZ;
    for (let east = Math.floor((across - reachX) / 8); east <= (across + reachX) / 8; east++) {
      for (let south = Math.floor((localZ - reachZ) / 8); south <= (localZ + reachZ) / 8; south++) {
        const key = east + 256 * south;
        if (!land.blocks.has(key)) land.blocks.set(key, []);
        land.blocks.get(key).push(block);
      }
    }
  }
  function blocked(land, across, localZ) {
    const blocks = land.blocks.get(cell(across, localZ));
    if (!blocks) return false;
    for (const block of blocks) {
      const east = across - block.x, south = localZ - block.z;
      if (Math.abs(east * block.cos - south * block.sin) < block.halfX && Math.abs(east * block.sin + south * block.cos) < block.halfZ) return true;
    }
    return false;
  }
  function walkable(land, point) {
    const spot = local(land, point);
    if (onPier(land, spot)) return true;
    if (land.port && Math.abs(spot.x) < 2.2 && spot.z > land.rz - 5.36) return false;
    if (ground(land, spot.x, spot.z) < .41) return false;
    populate(land);
    return !blocked(land, spot.x, spot.z);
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
  function findAt(profile) {
    if (!profile.foot || profile.foot.island !== haven.id) return null;
    return haven.finds.find(find => distance(profile.foot, find.point) < (find.id === 'relic' ? 2.5 : 3.1) && available(profile, find));
  }
  const districts = {
    lamp:  [[-34, -22, 22, 33], [-38, -28, -15, -6, 6, 15, 28, 39], [-40, -20, -8, 8, 26, 37], [-25, -10, 11, 23]],
    salt:  [[-34, -21, 24, 34], [-38, -27, -14, -5.8, 8, 29, 39], [-38, -18, -7, 9, 29], [-16, 12, 29]],
    frost: [[-32, -22, 21, 31], [-36, -26, -14, -5.4, 6, 15, 29, 38], [-39, -21, -11, 8, 26, 37], [-23, -7, 8, 26]],
    kiln:  [[-32, -21, 22, 33], [-39, -27, -13, -5, 7, 15, 29, 39], [-39, -20, -9, 9, 27], [-22, 8, 20, 34]],
    palm:  [[-31, -21, 22, 32], [-37, -27, -13, 7, 16, 29], [-39, -17, -6, 10, 29], [-19, 10, 24]]
  };
  for (const land of ports) {
    const point = (across, inland) => world(land, across, land.rz - inland);
    const block = (across, inland, halfX, halfZ, yaw) => obstacle(land, across, land.rz - inland, halfX, halfZ, yaw);
    land.dock = point(0, -9); land.berth = point(-15, -21); land.entry = point(0, 7);
    land.market = point(0, 19); land.light = point(42, 13); land.site = point(-31, 52);
    land.yard = point(13, 13);
    block(0, 21, 3.85, 1.88); block(42, 13, 3, 3); block(-31, 52, 1.52, 1.54);
    block(-13, 8.4, 3.16, .42); block(13, 8.1, 1.85, .95);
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
      const width = (tier === 0 ? 8.3 : tier === 1 ? 6.7 : 7) + random() * 1.05;
      const depth = 5.5 + random() * 1.2, yaw = (random() - .5) * (tier < 2 ? .15 : .38);
      const inland = [17.9, 32, 52.95, 72][tier] + (random() - .5) * (tier < 2 ? 1.05 : 2.1);
      const floors = tier === 0 ? 1 : (tier === 2 && index === 2 ? 3 : random() > .48 || tier === 1 && Math.abs(across) < 10 ? 2 : 1);
      house(across, inland, width, depth, yaw, floors, special ? 'works' : tier === 0 ? 'store' : 'home');
    }));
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
    if (land.port) for (const [across, inland, size] of [[-6.7, 9.1, 8], [7.2, 12.2, 7.6], [-17, 22.8, 8.5], [33, 8.6, 9.5], [-38, 17, 8.1],
        [37, 22, 9.7], [18, 23, 6.2], [-18, 39, 9.4], [12, 42, 8], [31, 42, 10], [-35, 43, 7.5], [-27, 55, 9.8]]) {
      if (!blocked(land, across, land.rz - inland)) tree(across, land.rz - inland, size, land.biome === 'pine' ? 'leaf' : kind(), random() * TAU);
    }
    const reserved = (across, localZ) => land.port && Math.abs(across) < 45 && localZ > land.rz - 79 || land === haven &&
      (Math.abs(across) < 21 && localZ > 22 || Math.abs(across - 12) < 6.3 && localZ > 7 && localZ <= 22 ||
       land.finds.some(find => Math.hypot(find.x - across, find.z - localZ) < 1.65));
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
    .map(([east, south]) => ({ x: east, z: south })).filter(navigable);
  const schoolAt = point => shoals.find(spot => distance(spot, point) < 24);
  const count = hold => Object.values(hold).reduce((total, value) => total + value, 0);
  const capacity = profile => profile.vessel === 'skiff' ? 12 : 18 + profile.hold * 12;
  function price(land, id) {
    const base = items[id][1];
    if (goods[id]) return Math.round(base * (land.want === id ? 1.95 : land.good === id ? .72 : 1.14));
    return Math.round(base * (land.bid === id ? 1.75 : areaAt(land.dock).pool.includes(id) ? 1 : 1.22));
  }
  function fishAt(area, hour, rain, net, school) {
    const active = Math.abs(hour - 6) < 2 || Math.abs(hour - 18) < 2;
    const choice = Math.random();
    const rare = net ? 0 : .065 + (active ? .09 : 0) + rain * .065 + (school ? .07 : 0);
    return area.pool[choice < rare ? 3 : choice < rare + (net ? .1 : .26) ? 2 : choice < (net ? .44 : .72) ? 1 : 0];
  }
  function climate(clock, area, point) {
    const hour = (clock % day) * 24 / day;
    const phase = clock / 64 + area.index * 1.733;
    const front = .5 + .32 * Math.sin(phase * 1.87) + .23 * Math.sin(phase * 3.47 + 2.1);
    const threat = area.stars, inTrench = area === trench;
    const shelter = portAt(point, 55);
    const storm = clamp((front - .34) * 1.35 + (threat - 1) * .105 + (inTrench ? .39 : 0), .025, 1);
    const rain = sm(.54, .93, storm), seaFog = area.id === 'cold' ? .34 : 0;
    const fog = clamp(seaFog + sm(.76, 1, Math.sin(phase * 1.21 + .4)) * .7 + .21 * rain) * (1 - .45 * rain);
    const amp = (.55 + .22 * (threat - 1) + 1.35 * storm) * (shelter ? .68 : 1);
    const swell = shelter || nearCoast(point, 29) ? .053 : .11 + (threat - 1) * .089 + storm ** 2 * .87;
    const vortex = inTrench ? 1 - sm(9, 124, distance(point, area)) : 0;
    const tide = Math.sin(clock / day * TAU * 2) * .2;
    const wind = (threat * 1.2 + storm * 10.6 + Math.sin(clock * .26) * .7) * (shelter ? .64 : 1);
    const name = rain > .84 ? '雷暴' : rain > .06 ? '阵雨' : fog > .42 ? '海雾' : storm > .33 ? '阴天' : storm > .15 ? '多云' : '晴';
    const damage = shelter ? 0 : threat === 5 ? 2.4 + rain * 2.65 + vortex * 4 : threat === 4 ? .58 + rain * 1.83 : threat === 3 ? rain * .65 : 0;
    return { hour, name, storm, rain, fog, amp, tide, wind, shelter, swell, vortex, damage };
  }
  return { width, height, day, distance, angle, bearing, ahead, inside, fish, goods, items, lands, byId, ports, home, haven, areas, areaAt, trench,
    diary, available, findAt, populate, blocked,
    world, local, outline, depth, ground, altitude, nearCoast, navigable, onPier, walkable, portAt, landing, shoals, schoolAt, count, capacity, price, fishAt, climate };
})();

GameGlobal.VoyageWorld = VoyageWorld;
