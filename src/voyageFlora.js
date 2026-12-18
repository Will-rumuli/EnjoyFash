'use strict';

const VoyageFlora = (() => {
  const { TAU, rng } = PG;
  function forestAtlas() {
    return Gfx.tex(1024, 512, ctx => {
      const random = rng(6102);
      function line(color, width, ...points) {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(points[0], points[1]);
        for (let index = 2; index < points.length; index += 2) ctx.lineTo(points[index], points[index + 1]);
        ctx.stroke();
      }
      function leaves(center, height, radius, hue, amount) {
        for (let index = 0; index < amount; index++) {
          const angle = random() * TAU, extent = radius * Math.sqrt(random());
          const across = center + Math.cos(angle) * extent, top = height + Math.sin(angle) * extent * 1.21;
          ctx.fillStyle = hue; ctx.beginPath(); ctx.ellipse(across, top, random() * 7 + 1, 3 + random() * 7, angle, 0, TAU); ctx.fill();
        }
      }
      line('#554335', 10, 127, 512, 131, 318, 123, 205);
      for (let index = 0; index < 46; index++) {
        const across = 128 + (random() - .5) * 154, top = 270 - index * 4.12 + random() * 31;
        line('#463a2b', 4, 128, 365 - index * 2.3, across, top);
        leaves(across, top, 31, index < 19 ? '#264333' : index < 33 ? '#365539' : '#536b3c', 66);
      }
      ctx.translate(256, 0);
      line('#5c4d3e', 9, 128, 512, 130, 280, 126, 119);
      for (let index = 0; index < 18; index++) {
        const side = index % 2 ? -1 : 1, length = (42 + 66 * random()) * side, rise = 62 + 247 * random(), fall = 55 + 135 * random();
        for (let leaflet = 0; leaflet < 25; leaflet++) {
          const fraction = leaflet / 25, across = 127 + fraction * length;
          const top = 124 - rise * fraction * (1 - fraction) + fraction * fraction * fall * .59;
          const tip = 8 + Math.sin(fraction * 2.8) * 38;
          line(index < 8 ? '#213e32' : index % 3 ? '#47683b' : '#5f7746', 3, across, top, across + 5 * side, top + 7, across + side * tip * .28, top + tip);
        }
      }
      ctx.translate(256, 0);
      line('#4a4137', 12, 128, 512, 128, 73);
      for (let tier = 0; tier < 70; tier++) {
        const top = 351 - tier * 4.67, reach = (108 - tier * 1.37) * (.62 + random() * .38);
        for (const side of [-1, 1]) {
          const end = 128 + reach * side;
          line('#253f36', 7, 128, top - 14, end, top + reach * .56);
          for (let branch = 0; branch < 18; branch++) {
            const fraction = branch / 18, start = 128 + fraction * side * reach, height = top + reach * fraction * .54;
            line(tier < 24 ? '#1e392f' : branch % 3 ? '#2d4b3b' : '#486049', 4,
              start, height - 19, start + side * (7 + random() * 9), height + 12 + random() * 21);
          }
        }
      }
      ctx.translate(256, 0);
      for (let blade = 0; blade < 154; blade++) {
        const base = 128 + (random() - .5) * 151, end = 120 + (random() - .5) * 223;
        const tip = 466 - random() * 438, hue = 60 + Math.floor(random() * 82);
        ctx.fillStyle = `rgb(${hue - 21},${hue},${Math.floor(hue * .48)})`;
        ctx.beginPath(); ctx.moveTo(base - 5, 512); ctx.quadraticCurveTo(base, tip + 41, end, tip);
        ctx.quadraticCurveTo(base + 7, tip + 90, base + 7, 512); ctx.fill();
      }
    }, { clamp: true });
  }
  function create({ batch, primitive }) {
    const atlas = new THREE.MeshLambertMaterial({ map: forestAtlas(), vertexColors: true, alphaTest: .36, side: THREE.DoubleSide });
    const leaf = new THREE.MeshStandardMaterial({
      map: Trees.material('frond').map, vertexColors: true, side: THREE.DoubleSide, alphaTest: .33,
      roughness: .62, emissive: 0x1a2b14, emissiveIntensity: .24
    });
    const types = new Map(), renderer = Gfx._r;
    const instances = renderer && (renderer.capabilities.isWebGL2 || renderer.extensions.has('ANGLE_instanced_arrays'));
    function tile(column) {
      return primitive('treeCard' + column, () => {
        const geo = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), uv = geo.attributes.uv;
        for (let index = 0; index < uv.count; index++) {
          geo.attributes.normal.setXYZ(index, uv.getX(index) - .5, .84, .15);
          uv.setX(index, (column + .01 + uv.getX(index) * .98) / 4);
        }
        return geo;
      });
    }
    function fir() {
      const random = rng(716), trunk = new THREE.CylinderGeometry(.037, .17, 7, 7).translate(0, 3.5, 0), needles = batch();
      trunk.setAttribute('aSw', new THREE.Float32BufferAttribute(new Float32Array(trunk.attributes.position.count * 3), 3));
      for (let index = 0; index < 51; index++) {
        const height = 1.3 + index * .112, radius = (1.78 - index * .029) * (.72 + random() * .38);
        const yaw = 2.4 * index + random() * .45, width = .23 + .39 * radius;
        needles.frame(0, height, 0, yaw);
        needles.quad(0x89a994, [-width, .22, 0, .48], [width, .22, 0, .48], [width * .69, -.41, radius], [-width * .69, -.41, radius]);
        needles.quad(0x7f9e8a, [0, -.48, 0, .47], [0, .28, 0, .47], [0, .13, radius], [0, -.56, radius]);
      }
      return [[trunk, Trees.material('bark')], [needles.mesh(new THREE.Group(), leaf).geometry, leaf]];
    }
    function model(kind, variant) {
      const key = kind + variant;
      if (!types.has(key)) {
        if (kind === 'fir') types.set(key, fir());
        else {
          const palm = kind === 'palm';
          const tree = palm ? Trees.palm(144 + 17 * variant, { h: 7, fronds: 15, steps: 8, lean: variant ? .48 : .27 }) :
            Trees.broadleaf(808, { h: 7, branches: 6, cards: 180, cs: 1.65, sparse: true });
          const indices = tree.wood.index.array;
          for (let index = 0; index < indices.length; index += 3) {
            const first = indices[index]; indices[index] = indices[index + 1]; indices[index + 1] = first;
          }
          if (palm) {
            const normals = tree.canopy.attributes.normal;
            for (let index = 0; index < normals.count; index++) if (normals.getY(index) < 0) {
              normals.setXYZ(index, -normals.getX(index), -normals.getY(index), -normals.getZ(index));
            }
          }
          types.set(key, [[tree.wood, Trees.material(tree.woodMat)], [tree.canopy, Trees.material(tree.canopyMat)]]);
        }
      }
      for (const [geo] of types.get(key)) geo.userData.sharedTree = true;
      return types.get(key);
    }
    function forest(land, floor, root) {
      const far = batch(), random = rng(land.seed * 92), place = new THREE.Object3D(), pools = new Map();
      const trees = land.trees.map((tree, index) => {
        const { x: across, z: localZ, size, yaw, kind } = tree, height = floor(across, localZ) - .28;
        const column = kind === 'leaf' ? 0 : kind === 'palm' ? 1 : 2, variant = column === 1 ? index % 2 : 0;
        const shade = new THREE.Color(0xd5e3d5).multiplyScalar(.68 + random() * .48);
        if (land.biome === 'snow' && height > 16) shade.setRGB(2.7, 3.15, 3.4);
        for (const angle of [yaw, yaw + Math.PI / 2]) far.stamp(tile(column), shade, across, height, localZ, size * (column === 2 ? .58 : 1.13), size * 1.19, 1, 0, angle);
        return { ...tree, index, height, variant };
      });
      const impostors = far.mesh(root, atlas, false);
      impostors.name = land.id + '.grove';
      const indices = impostors.geometry.index, original = indices.array.slice();
      const maximum = instances ? 32 : 7;
      function getPool(tree) {
        const key = tree.kind + tree.variant;
        if (pools.has(key)) return pools.get(key);
        const pool = { count: 0, parts: model(tree.kind, tree.variant).map(([geometry, surface]) => {
          const list = [];
          for (let index = 0; index < (instances ? 1 : maximum); index++) {
            const part = instances ? new THREE.InstancedMesh(geometry, surface, maximum) : new THREE.Mesh(geometry, surface);
            part.frustumCulled = false; part.castShadow = part.receiveShadow = true; part.visible = false;
            list.push(part); root.add(part); Game.prepScene(part);
          }
          return list;
        }) };
        pools.set(key, pool); return pool;
      }
      let previousX = Infinity, previousZ = Infinity, quality;
      return spot => {
        const tier = Gfx.q();
        if (tier === quality && (spot.x - previousX) ** 2 + (spot.z - previousZ) ** 2 < 9) return;
        previousX = spot.x; previousZ = spot.z; quality = tier;
        const range = Gfx.f(25, 39, 51), nearby = [];
        for (const tree of trees) {
          tree.distance = (tree.x - spot.x) ** 2 + (tree.z - spot.z) ** 2;
          if (tree.distance < range * range) nearby.push(tree);
        }
        nearby.sort((first, second) => first.distance - second.distance);
        for (const pool of pools.values()) pool.count = 0;
        indices.array.set(original);
        const count = Math.min(maximum, nearby.length, Gfx.f(8, 19, 32));
        for (let index = 0; index < count; index++) {
          const tree = nearby[index], pool = getPool(tree);
          indices.array.fill(0, tree.index * 12, tree.index * 12 + 12);
          place.position.set(tree.x, tree.height, tree.z); place.rotation.y = tree.yaw;
          place.scale.setScalar(tree.size / 7); place.updateMatrix();
          for (const list of pool.parts) {
            if (instances) list[0].setMatrixAt(pool.count, place.matrix);
            else {
              const part = list[pool.count]; part.position.copy(place.position); part.rotation.copy(place.rotation); part.scale.copy(place.scale);
            }
          }
          pool.count++;
        }
        indices.needsUpdate = true;
        for (const pool of pools.values()) for (const list of pool.parts) {
          if (instances) { list[0].visible = pool.count > 0; list[0].count = pool.count; list[0].instanceMatrix.needsUpdate = true; }
          else list.forEach((part, index) => { part.visible = index < pool.count; });
        }
      };
    }
    const frond = new THREE.PlaneGeometry(1, 1, 2, 6);
    const vertices = frond.attributes.position;
    for (let index = 0; index < vertices.count; index++) {
      const across = vertices.getX(index), reach = vertices.getY(index) + .5;
      vertices.setXYZ(index, across * .46, .68 * Math.sin(reach * 2.15) - .28 * reach ** 3 - .24 * Math.abs(across) * reach, reach);
    }
    frond.computeVertexNormals();
    function understory(land, floor, root) {
      const random = rng(land.seed * 731), plants = batch(), grass = batch(), vines = batch();
      const palm = land.biome === 'palm', haven = land === VoyageWorld.haven;
      const palette = palm ? [0xa8c47c, 0x82ab72, 0xb2ca84, 0x6f9e6c] : [0xb0ba98, 0x94a884, 0xc4bc86];
      function fern(across, localZ, size) {
        const level = floor(across, localZ) - .06;
        const blades = Gfx.f(5, 7, 8);
        for (let index = 0; index < blades; index++) {
          const reach = size * (.65 + .57 * random());
          plants.stamp(frond, palette[index % palette.length], across, level, localZ, reach, reach, reach, random() * .32 - .18, index * TAU / blades + size, 0);
        }
      }
      let ferns = 0;
      const fernLimit = haven ? Gfx.f(38, 62, 75) : Gfx.f(22, 36, 45);
      for (const tree of land.trees) {
        const { x: across, z: localZ, size, kind, yaw } = tree;
        if (land.port && Math.abs(across) < 44 && localZ > land.rz - 42) continue;
        if (palm && ferns < fernLimit && (random() < .32 || haven && localZ > 24)) {
          fern(across + random() - .5, localZ + random() - .5, .83 + random() * 1.05); ferns++;
        }
        if (haven && kind === 'palm' && Gfx.at(1) && localZ > 25 && Math.abs(across) < 21) {
          const level = floor(across, localZ);
          const lean = (tree.index || 0) % 2 ? .48 : .27;
          vines.frame(across, level, localZ, yaw);
          for (let strand = 0; strand < 3; strand++) {
            const tH = .42 + strand * .11 + random() * .08;
            const start = size * tH;
            // 锚定在棕榈弯曲树干真实表面，消除藤蔓悬空
            const trunkZ = lean * size * tH * (1.52 - .52 * tH);
            const trunkX = .18 * Math.sin(tH * 4.8 + 144) * tH * (size / 7);
            const drop = Math.min(start - .35, start * (.38 + random() * .34));
            let tip = [trunkX + (strand - 1) * .045, start, trunkZ + .04];
            for (let index = 1; index <= 6; index++) {
              const frac = index / 6;
              const end = [
                tip[0] + Math.sin(index * 1.4 + strand) * .025,
                start - drop * frac,
                trunkZ + .05 + frac * .08 + Math.cos(index * 1.2) * .02
              ];
              vines.tube(0x4d462e, tip, end, .02, .012, 4); tip = end;
            }
          }
        }
      }
      if (haven) {
        const extraFerns = Gfx.f(24, 38, 50);
        for (let index = 0; index < extraFerns; index++) {
          const across = (random() - .5) * 47, localZ = 22 + random() * 7;
          if (Math.abs(across - 12) < 3.2 || Math.abs(across + 7) < 4.2 && Math.abs(localZ - 23) < 4.2 || Math.abs(across) < 1.8) continue;
          fern(across, localZ, .7 + random() * 1.38);
        }
        if (Gfx.at(1)) vines.mesh(root);
      }
      const count = Gfx.f(580, 1280, 1980);
      for (let index = 0; index < count; index++) {
        const range = land.port ? 1.15 : 2;
        const across = (random() - .5) * range * land.rx;
        const localZ = land.port ? land.rz - random() * land.rz * .87 : (random() - .5) * 2 * land.rz;
        const level = floor(across, localZ);
        if (level < 1.14 || level > land.peak * .79 || VoyageWorld.blocked(land, across, localZ)) continue;
        if (land.port && Math.abs(across) < 44 && localZ > land.rz - 75) {
          const inland = land.rz - localZ;
          if (Math.abs(across) < 8 || inland < 36 || Math.abs(inland - 46) < 3 || Math.abs(inland - 61) < 3) continue;
        }
        const size = .25 + random() * (palm ? .72 : .46), tint = land.biome === 'dune' ? 0xffd074 : 0xd5dcb5;
        const yaw = random() * Math.PI;
        for (const angle of [yaw, yaw + 1.61]) grass.stamp(tile(3), tint, across, level - .16, localZ, size * 1.68, size, 1, 0, angle);
      }
      if (palm) plants.mesh(root, leaf, false);
      grass.mesh(root, atlas, false);
    }
    return { forest, understory };
  }
  return { create };
})();

GameGlobal.VoyageFlora = VoyageFlora;
