'use strict';

const VoyageHarbor = (() => {
  const { rng, noise3 } = PG;
  const styles = {
    pine:   { walls: [0xeee1cb, 0xd8d5c7, 0xe1d3bd, 0xc7bfaa], frame: 0x58392b, base: 0x797b74, roof: .37, shop: '山茶行' },
    dune:   { walls: [0xffffff, 0xfff4d8, 0xf4efe6, 0xf6e1c3], frame: 0x27638c, base: 0xc1a185, roof: 0, shop: '花盐铺' },
    snow:   { walls: [0xb44b3d, 0x873939, 0xc8995a, 0x5c777a], frame: 0xf4e8d0, base: 0x71777d, roof: .86, shop: '松绒铺' },
    basalt: { walls: [0xba7854, 0x9f8977, 0x796965, 0x995c46], frame: 0x51382d, base: 0x5a5350, roof: .47, shop: '窑瓷坊' },
    palm:   { walls: [0xc49558, 0xcaab70, 0x9c7045, 0xdeb971], frame: 0x62432c, base: 0x71533c, roof: .64, shop: '椰糖铺' }
  };
  function surface(kind) {
    return Gfx.tex(256, 256, (ctx, size) => {
      const random = rng(1285), pixels = ctx.createImageData(size, size);
      const blocks = kind === 'masonry', tiles = kind === 'tiles', boards = kind === 'boards', straw = kind === 'thatch';
      const rows = blocks ? 8 : 16, pitch = size / rows;
      const values = Array.from({ length: rows * 16 }, () => random());
      for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
        const offset = (row * size + column) * 4, line = Math.floor(row / pitch), height = row % pitch;
        const vein = noise3(column * .043, row * .048, 2), grain = noise3(column * .23, row * .18, 7);
        let lum = 199 + 38 * vein + 29 * grain + 21 * (random() - .5);
        if (blocks || tiles) {
          const width = blocks ? 64 : 16, across = column + (blocks && line % 2 ? 32 : 0), edge = across % width;
          const variant = values[line * 16 + Math.floor(across / width) % 16];
          lum -= (blocks ? 48 : 24) * variant;
          if (tiles) lum -= 31 * (.5 + .5 * Math.cos(edge * Math.PI / 8));
          if (edge < 1 || height < 1 + vein * .62) lum *= .56;
          else if (height < 3) lum += 31;
          else if (height >= pitch - 2 || edge > width - 2) lum *= .77;
        } else if (boards) {
          lum -= 38 * values[line] + 14 * Math.sin(row * 1.65 + column * .022 + 2 * grain);
          if (!height) lum *= .49; else if (height === 1) lum += 41;
        } else if (straw) {
          lum -= 62 * values[column] + 33 * Math.sin(row * Math.PI / 32 + vein * 2) + 35 * grain;
        } else lum -= 31 * (1 - vein) ** 3 + random() ** 31 * 62;
        pixels.data[offset] = lum; pixels.data[offset + 1] = lum;
        pixels.data[offset + 2] = lum - 3; pixels.data[offset + 3] = 255;
      }
      ctx.putImageData(pixels, 0, 0);
    }, { aniso: 4 });
  }
  function create({ batch, material, timber, steel }) {
    const finishes = new Map();
    function finish(kind) {
      if (!finishes.has(kind)) {
        const map = surface(kind);
        finishes.set(kind, material({ map, normalMap: Gfx.at(1) ? Gfx.normalTex(map.image, .96) : null,
          side: kind === 'tiles' || kind === 'thatch' ? THREE.DoubleSide : THREE.FrontSide }));
      }
      return finishes.get(kind);
    }
    function plaque(group, title, across, level, south, yaw, width, height) {
      const map = Gfx.tex(256, 64, (ctx, wide, tall) => {
        ctx.fillStyle = '#203c3a'; ctx.fillRect(0, 0, wide, tall);
        ctx.lineWidth = 2; ctx.strokeStyle = '#ae9b72'; ctx.strokeRect(5, 5, wide - 10, tall - 10);
        ctx.fillStyle = '#f9e6be'; ctx.font = 'bold 37px serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
        ctx.fillText(title.split('').join(' '), wide / 2, tall / 2 + 2);
      }, { clamp: true });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
      sign.material.userData.sign = true; sign.position.set(across, level, south); sign.rotation.y = yaw; group.add(sign);
    }
    function shell(land, group) {
      const { biome, houses, paint } = land, style = styles[biome];
      const tall = biome === 'palm', snow = biome === 'snow', kiln = biome === 'basalt', tea = biome === 'pine';
      const walls = batch(3.65, 3.05), rock = batch(4.6, 2.64), roof = batch(3.7, 4), beams = batch(2.4, .72);
      const random = rng(land.seed * 512);
      houses.forEach((house, index) => {
        const { width, depth, floors } = house, front = depth / 2, side = width / 2;
        for (const part of [walls, rock, roof, beams]) part.frame(house.x, house.level, house.z - land.rz, house.yaw);
        const floor = tall ? 1.07 : .28, top = floor + floors * 3.05, color = style.walls[Math.floor(random() * 4)];
        if (tall) {
          for (const offset of [-1, 0, 1]) for (const facing of [-1, 1]) {
            beams.block(style.frame, offset * (side - .22), .2, facing * (front - .18), .31, 1.91, .31);
          }
          beams.block(0x99623d, 0, floor - .11, 0, width + .25, .29, depth + .35);
        } else rock.block(style.base, 0, -.68, 0, width + .26, 2.02, depth + .26);
        walls.block(color, 0, (floor + top) / 2, 0, width, top - floor, depth);
        for (let storey = 0; storey <= floors; storey++) {
          const trim = storey === 0 && !tall ? style.base : style.frame;
          beams.block(trim, 0, floor + storey * 3.05 + .034, 0, width + .19, storey === 0 ? .3 : .185, depth + .19);
        }
        const slope = style.roof * (.88 + .24 * random());
        if (!slope) {
          walls.block(0xffefd0, 0, top + .18, 0, width + .31, .27, depth + .31);
          for (const sign of [-1, 1]) {
            walls.block(color, side * sign, top + .52, 0, .2, .57, depth);
            walls.block(color, 0, top + .52, front * sign, width + .19, .57, .2);
          }
          if (index % 3 === 1) {
            walls.block(0xfffce0, -.85, top + .64, -.74, 3.29, 1.3, 2.81);
            beams.block(paint, -.85, top + 1.33, -.74, 3.38, .16, 2.96);
          }
          return;
        }
        const overhang = tall ? .8 : tea ? .67 : .39, wide = side + overhang, length = front + overhang;
        const ridge = wide - (tall ? front * .73 : tea ? .89 : 0), peak = top + .14 + slope * length, eave = top + .14;
        const tint = tall ? 0xe0b570 : snow && index % 3 !== 0 ? 0xebf5ff : index % 4 === 2 && !tea ? 0x925540 : land.roof;
        for (const sign of [-1, 1]) {
          const start = [-sign * wide, eave, sign * length], end = [sign * wide, eave, sign * length];
          const crest = [sign * ridge, peak, 0], back = [-sign * ridge, peak, 0];
          roof.quad(tint, start, end, crest, back, wide * .54, length * .29);
          if (ridge < wide) roof.quad(tint, end, [sign * wide, eave, -sign * length], crest, crest, length * .49, .95);
          else {
            walls.quad(color, [sign * side, top - .04, sign * front], [sign * side, top - .04, -sign * front],
              [sign * side, peak, 0], [sign * side, peak, 0], depth / 3.65, (peak - top) / 3.05);
            beams.block(style.frame, sign * (side + .02), (top + peak) * .5, 0, .17, peak - top, .16);
          }
          beams.block(style.frame, 0, eave - .065, length * sign, wide * 2 + .06, tall ? .26 : .15, .18);
          for (const endSign of [-1, 1]) {
            const tip = [sign * wide, eave, length * endSign];
            beams.tube(tea ? 0x596061 : style.frame, tip, crest, tea ? .133 : .091, .102, 5);
          }
        }
        beams.block(tea ? 0x535b59 : tint, 0, peak + .046, 0, ridge * 2 + .39, .205, .286);
        if (tea) for (const sign of [-1, 1]) beams.block(0x585e5c, sign * (ridge + .24), peak + .14, 0, .58, .204, .296, 0, 0, sign * .39);
        if (kiln || snow || !tall && index % 4 === 0) {
          const across = (index % 2 ? 1 : -1) * (side - 1.27), height = kiln && house.style === 'works' ? 4.56 : .8 + random() * .97;
          rock.block(kiln ? 0x754533 : 0x95816b, across, top + (peak - top + height) * .5, -.9, .71, peak - top + height, .72);
          rock.block(0x585047, across, peak + height, -.9, .9, .24, .91);
        }
      });
      walls.mesh(group, finish(tall || snow ? 'boards' : kiln ? 'masonry' : 'lime'));
      if (!tall) rock.mesh(group, finish('masonry'));
      if (style.roof) roof.mesh(group, finish(tall ? 'thatch' : 'tiles'));
      beams.mesh(group, timber);
    }
    function panel(part, color, center, base, south, width, height, shade = 1) {
      const left = center - width / 2, right = center + width / 2;
      part.quad(color, [left, base, south], [right, base, south], [right, base + height, south, shade], [left, base + height, south, shade]);
    }
    function details(land, group, lights) {
      const { biome, paint } = land, style = styles[biome], tall = biome === 'palm', tea = biome === 'pine';
      const frame = style.frame, trim = biome === 'snow' ? 0xfaf4dc : biome === 'dune' ? paint : 0x7f573d;
      const windows = batch(), steps = batch(4, 2.4), fabrics = batch(), random = rng(land.seed * 374);
      let wood = batch(2, .57);
      function windowAt(across, level, south, shutters) {
        panel(wood, frame, across, level - .13, south + .027, 1.41, 1.65);
        panel(windows, random() < .6 ? 0x25424b : 0x3c545a, across, level, south + .045, 1.15, 1.42, .32);
        panel(wood, trim, across, level, south + .058, .067, 1.42);
        panel(wood, trim, across, level + .87, south + .064, 1.18, .085);
        wood.block(frame, across, level - .068, south + .127, 1.58, .139, .265);
        if (shutters) for (const sign of [-1, 1]) {
          const edge = across + sign * .943;
          wood.block(paint, edge, level + .68, south + .091, .462, 1.6, .114, 0, -.075 * sign);
          for (let slat = 0; slat < 7; slat++) panel(wood, 0x382e24, edge, level + slat * .193 + .1, south + .176, .41, .022);
        }
      }
      land.houses.forEach((house, index) => {
        if (index && index % 10 === 0) { wood.mesh(group, timber); wood = batch(2, .57); }
        const { x: across, width, depth, floors, yaw, level, style: business } = house, south = house.z - land.rz;
        const front = depth * .5, side = width * .5, floor = tall ? 1.07 : .28, store = business !== 'home';
        const balcony = floors > 1 && (store || tall || index % 3 !== 1), rails = Math.floor(width * 1.56);
        for (let face = 0; face < 4; face++) {
          const angle = yaw + Math.PI * .5 * face, edge = face % 2 ? side : front, span = face % 2 ? front : side;
          for (const part of [wood, windows]) part.frame(across, level, south, angle);
          wood.block(frame, -span + .025, floor + floors * 1.525, edge - .025, .195, floors * 3.05, .195);
          for (let storey = 0; storey < floors; storey++) {
            const base = floor + 3.05 * storey;
            for (const sign of [-1, 1]) windowAt(sign * span * .57, base + .795, edge, face === 0 && !tea && (store || index % 2 === 0));
            if (storey && !face) windowAt(0, base + .795, edge, false);
          }
        }
        for (const part of [wood, steps, fabrics, windows]) part.frame(across, level, south, yaw);
        const door = business === 'yard' || business === 'works' ? 2.53 : 1.55;
        panel(wood, 0x33291f, 0, floor, front + .033, door + .24, 2.48);
        for (let plank = 0; plank < 8; plank++) {
          panel(wood, store ? paint : 0x805638, (plank - 3.5) * door / 8, floor + .04, front + .056, door / 8 - .014, 2.26, .56);
        }
        for (const sign of [-1, 1]) {
          wood.block(frame, sign * (door / 2 + .08), floor + 1.15, front + .09, .143, 2.39, .198);
          wood.block(0x3b3c34, sign * .13, floor + 1.13, front + .143, .059, .22, .12);
          wood.block(0x49392b, 0, floor + 1.14 + sign * .84, front + .099, door, .123, .083);
        }
        wood.block(frame, 0, floor + 2.405, front + .096, door + .46, .195, .257);
        const count = tall ? 6 : 2;
        for (let step = 0; step < count; step++) {
          const level = floor * (1 - step / count);
          (tall ? wood : steps).block(tall ? 0x996237 : 0xaaa499, 0, level - .18, front + .18 + .306 * step, 2.04, .36, .335);
        }
        if (balcony) {
          wood.block(frame, 0, floor + 3.03, front + .565, width - .32, .193, 1.23);
          for (let bar = 0; bar <= rails; bar++) {
            const across = (bar / rails - .5) * (width - .47);
            wood.block(trim, across, floor + 3.57, front + 1.091, .075, .97, .083);
            if (bar % 3 === 0) wood.block(frame, across, floor + 2.66, front + .47, .129, .124, 1.134, -.63);
          }
          for (const sign of [-1, 1]) {
            wood.block(frame, 0, floor + 3.69 + sign * .347, front + 1.09, width - .27, .121, .119);
            wood.block(frame, sign * (side - .23), floor + 4.035, front + .54, .126, .12, 1.1);
          }
        }
        if (store || !balcony && index % 3 === 1) {
          const accent = index % 3 ? paint : 0xa55138, extent = store ? side - .36 : 1.61;
          for (const sign of [-1, 1]) {
            wood.block(frame, sign * extent, floor + 2.744, front + .76, .102, .124, 1.6, .26);
            wood.block(frame, sign * extent, floor + 2.318, front + .62, .09, .086, 1.44, -.43);
          }
          for (let panelId = 0; panelId < 8; panelId++) {
            const center = (panelId - 3.5) * extent / 4, color = panelId % 2 ? accent : new THREE.Color(accent).multiplyScalar(.81);
            fabrics.block(color, center, floor + 2.786, front + .76, extent / 4 + .005, .041, 1.63, .26);
            panel(fabrics, color, center, floor + 2.31, front + 1.534, extent / 4 - .016, .284, .58);
          }
        }
        if (business === 'inn' || business === 'yard' || business === 'guild' || business === 'store' && index === 3) {
          const title = business === 'inn' ? '海风酒馆' : business === 'yard' ? '造船工坊' : business === 'guild' ? '航海行会' : style.shop;
          const height = floor + (balcony ? 3.551 : 2.928), offset = front + (balcony ? 1.2 : .94);
          wood.block(0x674734, 0, height, offset, 2.74, .782, .129);
          plaque(group, title, across + Math.sin(yaw) * (offset + .074), level + height, south + Math.cos(yaw) * (offset + .074), yaw, 2.56, .64);
        }
      });
      wood.mesh(group, timber); fabrics.mesh(group); windows.mesh(group, lights, false);
      if (!tall) steps.mesh(group, finish('masonry'));
    }
    function town(land, group, lights, close) {
      if (close) details(land, group, lights); else shell(land, group);
    }
    function quay(land, group, lights) {
      const wood = batch(1.7, .51), iron = batch(), lamps = batch();
      wood.frame(13, 1.28, -8.1);
      for (const sign of [-1, 1]) {
        wood.block(0x76523b, 1.14 * sign, .199, 0, .17, .43, 1.67);
        wood.block(0x876444, 1.14 * sign, .48, 0, .18, .22, 1.79);
      }
      const last = [];
      for (let rib = -5; rib <= 5; rib++) {
        const across = rib * .34, taper = 1 - .037 * rib ** 2, height = 1.38 + .015 * rib ** 2;
        const keel = [across, .58 + (1 - taper) * .37, 0];
        for (const sign of [-1, 1]) {
          const bend = [across, keel[1] + .26, sign * .47 * taper], edge = [across, height, sign * .76 * taper];
          wood.tube(0xc39860, keel, bend, .064, .064, 5); wood.tube(0xc39860, bend, edge, .064, .048, 5);
          if (last[sign]) wood.tube(0x945f39, last[sign], edge, .056, .056, 5);
          last[sign] = edge;
        }
        if (last[0]) wood.tube(0x794224, last[0], keel, .114, .114, 5);
        last[0] = keel;
      }
      // 造船工坊木吊机与滑轮缆绳、铁砧工作台（对标写实船厂实景）
      wood.tube(0x5c3f29, [1.55, 0, -1.1], [1.45, 3.85, -1.0], .12, .095, 8);
      wood.tube(0x66472f, [1.45, 3.65, -1.0], [-.35, 3.65, .2], .09, .075, 8);
      wood.tube(0x5a3e28, [1.45, 2.65, -1.0], [.55, 3.65, -.4], .065, .065, 6);
      iron.oval(0x3a3e40, -.15, 3.25, .08, .12, .18, .09);
      wood.tube(0xbba070, [-.15, 3.62, .08], [-.15, 1.55, .08], .02, .02, 5);
      wood.frame();
      for (const [across, along] of [[-4.3,-19.88], [4.3,-19.5], [-5.58,-12.34], [17.9,-8.18]]) {
        wood.tube(0x885a38, [across,1.255,along], [across,1.685,along], .287, .352, 10);
        wood.tube(0x90643f, [across,1.685,along], [across,2.11,along], .352, .287, 10);
        for (const sign of [-1, 1]) iron.ring(0x464842, across, 1.687 + sign * .266, along, .317, .029, Math.PI / 2);
      }
      for (const sign of [-1, 1]) {
        const across = 1.89 * sign;
        wood.block(0x664a35, across, 2.63, -5, .16, 2.4, .16);
        iron.block(0x2d3839, across + sign * .26, 3.76, -5, .89, .094, .087);
        const edge = across + sign * .59;
        iron.tube(0x2e3b3b, [edge,3.33,-5], [edge,3.79,-5], .021);
        lamps.tube(0xffdfa4, [edge,2.9,-5], [edge,3.36,-5], .132, .18, 6);
        iron.tube(0x293431, [edge,3.34,-5], [edge,3.49,-5], .246, .058, 6);
        iron.tube(0x293431, [edge,2.82,-5], [edge,2.91,-5], .116, .179, 6);
      }
      iron.mesh(group, steel); wood.mesh(group, timber); lamps.mesh(group, lights, false);
    }
    return { town, quay };
  }
  return { create };
})();

GameGlobal.VoyageHarbor = VoyageHarbor;
