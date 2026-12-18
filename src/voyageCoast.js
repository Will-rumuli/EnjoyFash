'use strict';

const VoyageCoast = (() => {
  const world = VoyageWorld, { TAU, rng, sm, clamp, noise3 } = PG;
  const biomes = {
    pine: [0xd4ba94, 0x899055, 0x344e36, 0x76776d], dune: [0xf5d6a5, 0xbda363, 0x8e854b, 0xba9274],
    snow: [0xb5ae99, 0x718074, 0x3a5446, 0x626c70], palm: [0xe3c299, 0x839047, 0x264c36, 0x746f63],
    basalt: [0x8d7f72, 0x91704a, 0x554a3d, 0x53494a]
  };
  function grain() {
    return Gfx.tex(256, 256, (ctx, size) => {
      const random = rng(3709), image = ctx.createImageData(size, size);
      for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
        const offset = (row * size + column) * 4;
        const patch = noise3(column / 36, row / 32, 6), vein = noise3(column / 8, row / 8, 7);
        const dust = 175 + 37 * patch + 29 * vein + 46 * (random() - .5) - 95 * random() ** 32;
        const ripple = Math.sin(row * TAU / 16 + 3 * vein + patch * 5);
        image.data[offset] = image.data[offset + 1] = image.data[offset + 2] = dust + ripple * 6;
        image.data[offset + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    });
  }
  function cobbles() {
    return Gfx.tex(512, 512, (ctx, size) => {
      const random = rng(513);
      ctx.fillStyle = '#675e50'; ctx.fillRect(0, 0, size, size);
      for (let row = 0; row < 16; row++) {
        let across = row % 2 ? -31 : 0;
        while (across < size) {
          const width = Math.floor(38 + random() * 48), top = 32 * row, value = 142 + Math.floor(58 * random());
          const fill = ctx.createLinearGradient(0, top, 0, top + 32);
          fill.addColorStop(0, '#ddd4c3'); fill.addColorStop(.17, `rgb(${value + 5},${value},${value - 14})`);
          fill.addColorStop(.89, `rgb(${value},${value - 9},${value - 18})`); fill.addColorStop(1, '#6e655b');
          ctx.fillStyle = fill; ctx.beginPath();
          ctx.moveTo(across + 2, top + 2 + random() * 4); ctx.lineTo(across + 6, top + 1);
          ctx.lineTo(across + width - 4, top + 1); ctx.lineTo(across + width - 1, top + 4);
          ctx.lineTo(across + width - 1, top + 27); ctx.lineTo(across + width - 6, top + 31);
          ctx.lineTo(across + 3, top + 31); ctx.lineTo(across + 1, top + 27); ctx.closePath(); ctx.fill();
          across += width;
        }
      }
      const image = ctx.getImageData(0, 0, size, size);
      for (let offset = 0; offset < image.data.length; offset += 4) {
        const dust = (random() - .5) * 24 + 39 * (noise3((offset / 4 % size) / 10, Math.floor(offset / 4 / size) / 10, 3) - .5);
        for (let channel = 0; channel < 3; channel++) image.data[offset + channel] += dust;
      }
      ctx.putImageData(image, 0, 0);
    });
  }
  function footprint(land, spanX, spanZ) {
    const width = land.port ? Gfx.f(512, 512, 1024) : land === world.haven ? 512 : 256;
    const height = spanZ < spanX * .65 ? width / 2 : width, pixels = new Uint8Array(width * height * 4);
    const unitX = spanX / width, unitZ = spanZ / height;
    function paint(channel, across, localZ, halfX, halfZ, yaw, blur, amount) {
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const extentX = Math.abs(cos) * halfX + Math.abs(sin) * halfZ + blur;
      const extentZ = Math.abs(sin) * halfX + Math.abs(cos) * halfZ + blur;
      const stopX = Math.min(width, (across + extentX) / unitX + width / 2), stopZ = Math.min(height, (localZ + extentZ) / unitZ + height / 2);
      const startX = Math.max(0, Math.floor((across - extentX) / unitX + width / 2));
      for (let row = Math.max(0, Math.floor((localZ - extentZ) / unitZ + height / 2)); row < stopZ; row++) {
        const south = (row + .5 - height / 2) * unitZ - localZ;
        for (let column = startX; column < stopX; column++) {
          const east = (column + .5 - width / 2) * unitX - across;
          const deltaX = Math.max(0, Math.abs(east * cos - south * sin) - halfX);
          const deltaZ = Math.max(0, Math.abs(east * sin + south * cos) - halfZ);
          const fade = 1 - sm(0, blur * blur, deltaX * deltaX + deltaZ * deltaZ), offset = (row * width + column) * 4 + channel;
          pixels[offset] = Math.max(pixels[offset], 255 * amount * fade);
        }
      }
    }
    if (land.port) {
      paint(0, 0, land.rz - 17.7, 7.06, 8.1, 0, 1.5, 1);
      for (const [wide, ...nodes] of land.lanes) for (let index = 1; index < nodes.length; index++) {
        const [first, from] = nodes[index - 1], [second, to] = nodes[index];
        paint(0, (first + second) / 2, land.rz - (from + to) / 2, Math.hypot(second - first, to - from) / 2 + .4,
          wide * .48, Math.atan2(to - from, second - first), 1.18, from > 50 ? .71 : 1);
      }
      for (const house of land.houses) {
        paint(1, house.x, house.z, house.width / 2, house.depth / 2, house.yaw, 2.25, .88);
        paint(0, house.x, house.z, house.width / 2, house.depth / 2, house.yaw, 2.1, .5);
      }
      for (const [across, along] of land.crates) paint(1, across, land.rz + along, .56, .48, 0, .82, .8);
      paint(1, 0, land.rz - 21, 3.46, 1.57, 0, 1.58, .68);
      paint(1, 42, land.rz - 13, 2, 2, 0, 1.5, .72);
    }
    for (const tree of land.trees) paint(1, tree.x, tree.z, .16, .16, 0, .34 * tree.size, .59);
    for (const rock of land.rocks) paint(1, rock.x, rock.z, .64 * rock.size, .6 * rock.width, rock.yaw, .4 + .42 * rock.size, .91);
    if (land === world.haven) {
      paint(1, 12, 14, 4.85, 4.22, 0, 3.9, .91);
      paint(1, -7, 23.5, 1.46, .83, 0, 2.05, .62);
    }
    const texture = new THREE.DataTexture(pixels, width, height);
    texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
    return texture;
  }
  function create(kit) {
    const { batch, primitive, material, timber } = kit;
    const flora = VoyageFlora.create(kit);
    const grit = grain(), normal = Gfx.at(1) ? Gfx.normalTex(grit.image, 1.55) : null;
    const road = cobbles(), roadNormal = Gfx.at(1) ? Gfx.normalTex(road.image, 1.7) : null;
    const climate = { value: new THREE.Vector3() }, mountain = material({ roughness: 1 });
    const mooring = world.haven.skiff;
    const skiff = new THREE.Vector4(mooring.x, mooring.z, Math.cos(mooring.yaw), Math.sin(mooring.yaw));
    function groundSurface(land, spanX, spanZ) {
      const soil = material({ map: grit, normalMap: normal, roughness: .92 });
      const mask = footprint(land, spanX, spanZ);
      soil.userData.mask = mask;
      return Gfx.patch(soil, 'strand' + (land.port ? 'town' : land === world.haven ? 'haven' : 'wild'), shader => {
        Object.assign(shader.uniforms, { uTerrainScale: { value: new THREE.Vector2(1 / spanX, 1 / spanZ) },
          uTrace: { value: mask }, uSeaState: climate, uMooring: { value: skiff }, uPaving: { value: road }, uPaveN: { value: roadNormal } });
        shader.vertexShader = 'uniform vec2 uTerrainScale; varying vec3 vLand;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vLand = vec3(position.xz * uTerrainScale + .5, position.y);`);
        shader.fragmentShader = 'varying vec3 vLand; uniform sampler2D uTrace, uPaving, uPaveN; uniform vec3 uSeaState; uniform vec4 uMooring;\n' + shader.fragmentShader
          .replace('#include <map_fragment>', `
            vec2 trace = texture2D(uTrace, vLand.xy).rg;
            vec2 spot = vMapUv;
            float coarse = texture2D(map, spot.yx * .233 + .13).r;
            float grain = texture2D(map, spot).r;
            float fine = texture2D(map, spot * 3.4 + .09 * coarse).r;
            float wet = max(.71 * uSeaState.y, 1. - smoothstep(.14, .98, vLand.z - uSeaState.x + (coarse - .63) * .49));
            float runnel = sin(spot.y * 26. + .85 * sin(spot.x * 3.) + coarse * 3. + grain * .9);
            float pave = smoothstep(.12, .87, trace.r + (coarse - .65) * .7 + (fine - .65) * .43);
            vec2 pavedUV = spot * vec2(.84, .93) + .019 * vec2(coarse, grain);
            diffuseColor.rgb *= (.34 + .45 * grain + .24 * fine + .25 * coarse) * (1. - wet * (.53 + .126 * runnel));`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            ${land.port ? 'diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uPaving, pavedUV).rgb * (.65 + .33 * coarse), pave);' : ''}
            diffuseColor.rgb *= (1. - .78 * trace.g);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = mix(.92, .21 + .14 * grain, wet);`)
          .replace('#include <normal_fragment_maps>', `
            #ifdef USE_NORMALMAP_TANGENTSPACE
              vec3 bump = texture2D(normalMap, spot).xyz * 2. - 1.;
              bump.xy *= .38 - .28 * wet; bump.y += wet * .022 * runnel;
              ${land.port ? 'bump = mix(bump, texture2D(uPaveN, pavedUV).xyz * 2. - 1., pave * .76);' : ''}
              normal = normalize(tbn * normalize(bump));
            #endif`)
          .replace('#include <opaque_fragment>', `
            #ifdef USE_FOG
              float sheen = pow(1. - max(0., dot(normalize(vViewPosition), normal)), 3.);
              outgoingLight = mix(outgoingLight, fogColor * .64, clamp((.033 + sheen * .74) * wet * wet * (1. - trace.g), 0., .76));
              ${land === world.haven ? `
                vec2 delta = vFogW.xz - uMooring.xy;
                vec2 forward = vec2(-uMooring.w, uMooring.z);
                vec2 hull = vec2(dot(delta,uMooring.zw),dot(delta,forward));
                vec2 mirrored = delta + (vFogW.xz - cameraPosition.xz) * max(.0,.32 + max(uSeaState.x,-.06) - vFogW.y) / max(.16, cameraPosition.y - vFogW.y);
                vec2 projected = vec2(dot(mirrored,uMooring.zw),dot(mirrored,forward));
                projected.x += .102 * runnel + .32 * (grain - .6);
                float reflection = 1. - smoothstep(.52,1.31, length(projected * vec2(1.15,.405)));
                float shadow = 1. - smoothstep(.39,1.21, length(hull * vec2(1.,.397)));
                outgoingLight *= 1. - uSeaState.z * (.59 * shadow + .39 * reflection * wet);
              ` : ''}
            #endif
            #include <opaque_fragment>`);
      });
    }
    function terrain(land, close) {
      if (close) world.populate(land);
      const spanX = land.rx * 2.46, spanZ = land.rz * 2.46;
      const cell = close ? land === world.haven ? Gfx.f(1.68, 1.14, .86) : Gfx.f(4.45, 3.14, 2.48) : Math.max(5.2, land.span / 12);
      const segments = span => clamp(Math.ceil(span / cell), 21, 220);
      const cols = segments(spanX), rows = segments(spanZ);
      const geo = new THREE.PlaneGeometry(spanX, spanZ, cols, rows).rotateX(-Math.PI / 2);
      const positions = geo.attributes.position, uv = geo.attributes.uv, colors = new Float32Array(positions.count * 3);
      const [sand, grass, forest, rock] = biomes[land.biome].map(color => new THREE.Color(color));
      const snow = new THREE.Color(0xf3faff), paint = new THREE.Color();
      for (let index = 0; index < positions.count; index++) {
        const across = positions.getX(index), localZ = positions.getZ(index);
        positions.setY(index, world.ground(land, across, localZ)); uv.setXY(index, across * .286, localZ * .286);
      }
      geo.computeVertexNormals();
      for (let index = 0; index < positions.count; index++) {
        const across = positions.getX(index), localZ = positions.getZ(index), level = positions.getY(index);
        const patch = noise3(across * .085, localZ * .085, land.seed), mottling = noise3(across * .35, localZ * .35, 3);
        const slope = 1 - geo.attributes.normal.getY(index), town = land.port && Math.abs(across) < 46 && localZ > land.rz - 79;
        const coast = level + (patch - .5) * .68;
        paint.copy(sand).lerp(grass, sm(town ? .69 : 1.04, town ? 1.78 : 2.2, coast));
        paint.lerp(forest, sm(1.26, 3 + .19 * land.peak, coast) * (.42 + patch * .58));
        paint.lerp(rock, Math.max(sm(.08, .44, slope + (patch - .45) * .09), sm(.37, .82, level / land.peak + .31 * (patch - .5))));
        if (land.biome === 'snow') paint.lerp(snow, sm(.23, .56, level / land.peak + .15 * patch - .33 * slope));
        paint.multiplyScalar((.58 + .42 * sm(-.4, .38, level)) * (.79 + .45 * patch + .15 * mottling) * (close ? 1.14 : .83));
        paint.toArray(colors, index * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mesh = new THREE.Mesh(geo, close ? groundSurface(land, spanX, spanZ) : mountain);
      mesh.receiveShadow = close; mesh.name = land.id + (close ? '.coast' : '.horizon');
      mesh.userData.floor = (across, localZ) => {
        const column = clamp((across / spanX + .5) * cols, 0, cols - .001), row = clamp((localZ / spanZ + .5) * rows, 0, rows - .001);
        const start = Math.floor(row) * (cols + 1) + Math.floor(column), end = start + cols + 1;
        const mixX = column % 1, mixZ = row % 1;
        const right = positions.getY(start + 1), bottom = positions.getY(end);
        return mixX + mixZ < 1 ? positions.getY(start) * (1 - mixX - mixZ) + right * mixX + bottom * mixZ
          : positions.getY(end + 1) * (mixX + mixZ - 1) + right * (1 - mixZ) + bottom * (1 - mixX);
      };
      return mesh;
    }
    const stone = material({ map: grit, normalMap: normal, normalScale: new THREE.Vector2(.73, .73), roughness: .82 });
    Gfx.patch(stone, 'tideRock', shader => {
      shader.uniforms.uSeaState = climate;
      shader.fragmentShader = 'uniform vec3 uSeaState;\n' + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef USE_FOG
          float wet = max(uSeaState.y, 1. - smoothstep(.19, 1.54, vFogW.y - uSeaState.x));
          roughnessFactor = mix(.86, .22, wet); diffuseColor.rgb *= 1. - wet * .42;
        #endif`);
    });
    function boulder(seed, detailed) {
      return primitive('boulder' + seed + detailed, () => {
        const geo = new THREE.SphereGeometry(1, detailed ? 15 : 8, detailed ? 10 : 5), pos = geo.attributes.position;
        const colors = new Float32Array(pos.count * 3);
        const round = value => Math.sign(value) * Math.abs(value) ** .74;
        for (let index = 0; index < pos.count; index++) {
          const east = pos.getX(index), level = pos.getY(index), south = pos.getZ(index);
          const grain = noise3(east * 3, level * 4, south * 3 + seed), rough = noise3(east + seed, level * 1.5, south * 2);
          const offset = .69 + .42 * rough + .19 * grain;
          pos.setXYZ(index, round(east) * offset + level * .14, round(level) * offset - .18 * east + .15 * grain, round(south) * offset - level * .13);
          const shade = (.64 + .42 * level) * (.52 + grain * .61 + rough * .5);
          colors.set([shade, shade, shade], index * 3);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals(); return geo;
      });
    }
    function shoreRocks(land, floor, group) {
      const random = rng(land.seed * 1047), rocks = batch();
      const palette = land.biome === 'snow' ? [0x929da2, 0x748078, 0x63676b] : [0x655f57, 0x4f5350, 0x575a56, 0x393c3d, 0x817369];
      for (const rock of land.rocks) {
        const { x: across, z: localZ, size, tall, width, yaw } = rock, color = palette[Math.floor(random() * palette.length)];
        const detailed = size > .84 && (land === world.haven || size > 1.75);
        rocks.stamp(boulder(Math.floor(random() * 6), detailed), color, across, floor(across, localZ) - tall * .22, localZ, size, tall, width, random() * .26, yaw, -.11);
      }
      rocks.mesh(group, stone, land === world.haven);
    }
    function tideline(land, floor, group) {
      const random = rng(181 * land.seed), scatter = batch();
      const shell = primitive('scallop', () => {
        const shape = new THREE.SphereGeometry(1, 16, 6, 0, TAU, 0, 1.76), pos = shape.attributes.position;
        const colors = new Float32Array(pos.count * 3);
        for (let index = 0; index < pos.count; index++) {
          const ridge = index % 17 % 2 ? .74 : 1, along = pos.getZ(index);
          pos.setXYZ(index, pos.getX(index) * (.89 + .31 * along), pos.getY(index) * ridge, along);
          colors.set([ridge, ridge, ridge], index * 3);
        }
        shape.computeVertexNormals(); shape.translate(0, -.05, 0); return shape;
      });
      const pebble = primitive('pebble', () => new THREE.SphereGeometry(1, 6, 4));
      const shore = land === world.haven, amount = shore ? Gfx.f(250, 470, 612) : Gfx.f(85, 150, 221);
      const palette = [0xe5d6bf, 0x80695b, 0xcaab8b, 0xffe4c9, 0x8a7672];
      for (let index = 0; index < amount; index++) {
        let across, localZ;
        if (shore && index < amount * .72) {
          across = (random() - .5) * 44; localZ = 29 + random() * 10;
        } else {
          const point = world.local(land, world.outline(land, random() * TAU, .996 - random() * 6 / land.span));
          across = point.x; localZ = point.z;
        }
        const level = floor(across, localZ);
        if (level > 1.2 || level < -.45) continue;
        const scallop = index % 4 === 0, size = scallop ? .034 + random() * .052 : .012 + random() ** 3 * .081;
        const color = scallop ? palette[index % palette.length] : index % 2 ? 0x7f7062 : 0xb69b7c;
        scatter.stamp(scallop ? shell : pebble, color, across, level + .004, localZ, size, size * .54, size * .83, random() * .38, TAU * random(), -.16);
      }
      scatter.mesh(group, kit.finish, false);
    }
    function grotto(land, floor, root) {
      const random = rng(924), stonework = batch(), remnants = batch();
      const { x: across, z: localZ } = land.cave;
      const level = floor(across, localZ);
      stonework.frame(across, level, localZ); remnants.frame(across, level, localZ);
      const basalt = (east, up, south, width, tall, depth, roll = 0) => {
        stonework.stamp(boulder(Math.floor(random() * 5), true), random() < .5 ? 0x787564 : 0x595f50, east, up, south, width, tall, depth, 0, .07, roll);
      };
      for (const side of [-1, 1]) {
        for (let index = 0; index < 5; index++) {
          const along = -4 + index * 2;
          basalt(side * 4.37, 1.32, along, 2.17, 3.35 + random(), 2.56, side * .12);
          basalt(side * 6.04, .53, along, 1.89, 2.45, 1.9);
          basalt(side * 2.79, -.05, along, .95, .34 + random() * .71, 1.14);
        }
        basalt(side * 2.27, 4.38, 3.03, 2.83, 1.78, 2.92, side * .15);
      }
      basalt(0, 4.95, -.85, 5.61, 2.19, 5.1);
      basalt(0, 4.44, 4.44, 3.42, 1.43, 2.13);
      basalt(0, 1.35, -4.48, 4.82, 3.66, 2.25);
      basalt(0, .16, -1.26, 1.54, .61, 1.02);
      for (let index = 0; index < 13; index++) {
        const east = (random() - .5) * 6.6, along = 5.62 + random() * .28;
        remnants.tube(0x42502d, [east, 4.68, along], [east + .13, 2.64 + random() * 1.49, along], .034, .008, 5);
      }
      const pot = primitive('flask', () => new THREE.LatheGeometry([[.14, 0], [.205,.134], [.23,.32], [.113,.46], [.11,.57], [.146,.6]].map(([radius, lift]) => new THREE.Vector2(radius,lift)), 16));
      for (const side of [-1, 1]) {
        remnants.stamp(pot, 0x995b38, side * .82, .68, -1.36, 1, 1, 1);
        remnants.tube(0x654727, [side * .82,1.24,-1.36], [side * .82,1.32,-1.36], .13);
      }
      stonework.mesh(root, stone); remnants.mesh(root, timber);
    }
    function salvage(root, floor) {
      const random = rng(118), land = world.haven;
      grotto(land, floor, root);
      const camp = batch(), shelter = batch();
      const finds = land.finds.map(find => {
        const goods = batch(), { x: across, z: localZ, id } = find, level = floor(across, localZ);
        if (id === 'relic') {
          goods.block(0x532f22, 0, .867, -.11, .56, .142, .431, -.09, -.24);
          goods.block(0xd0b98a, 0, .867, -.095, .54, .093, .437, -.09, -.24);
          goods.block(0xab814b, 0, .949, -.106, .083, .014, .447, -.09, -.24);
          goods.tube(0xe1cfa2, [-.46,.88,.15], [-.31,.945,-.33], .059, .068);
          goods.tube(0x755042, [-.387,.91,-.08], [-.377,.924,-.12], .069);
        } else if (id === 'driftwood') {
          for (let plank = 0; plank < find.amount + 1; plank++) {
            const angle = random() * 1.3 - .65, offset = plank * .19 - .21;
            goods.block(plank % 2 ? 0x79543b : 0x987452, 0, .075 + plank * .062, offset, 1.57 - random() * .42, .109, .25, .07, angle, -.055);
            goods.block(0xb08d65, .21, .16 + plank * .062, offset, .92, .032, .048, .07, angle + .155);
          }
        } else if (id === 'coconut') {
          for (let index = 0; index < find.amount; index++) {
            const east = .21 * Math.cos(index * 2.1), along = .21 * Math.sin(index * 2.1);
            goods.oval(index === 0 ? 0xb89646 : 0x89933b, east, .18, along, .157, .201, .181, random(), 0, .4);
            goods.oval(0x674d24, east - .067, .34, along, .049, .04, .053);
          }
        } else if (id === 'rope') {
          for (let line = 0; line < 6; line++) goods.ring(0xc6a578, .035 * Math.cos(line), .058 + line * .04, .029 * Math.sin(line), .18 + .014 * line, .041, Math.PI / 2 + line * .009);
          goods.tube(0xc6a578, [.02, .09, .2], [.6, -.02, .41], .034);
        } else {
          for (const part of [camp, shelter]) part.frame(across, level, localZ);
          for (let index = 0; index < 11; index++) {
            const angle = index * TAU / 11;
            camp.rock(0x686157, .56 * Math.sin(angle), .08, .56 * Math.cos(angle), .2, .15, .18, angle);
            if (index % 2) camp.tube(0x3f2e20, [.44 * Math.sin(angle), .09, .44 * Math.cos(angle)], [0, .42, 0], .068, .052, 6);
          }
          for (const side of [-1, 1]) {
            shelter.tube(0x885835, [1.85 * side, -.08, -1.7], [1.78 * side, 2.38, -1.7], .098, .076);
            shelter.tube(0x855d37, [1.78 * side, 2.22, -1.7], [1.88 * side, -.06, -4.05], .082);
            shelter.ring(0xbba072, 1.78 * side, 2.22, -1.7, .105, .022, Math.PI / 2);
          }
          shelter.tube(0x583c28, [-2.05, 2.26, -1.7], [2.05, 2.26, -1.7], .07);
          for (let index = -5; index <= 5; index++) shelter.block(index % 2 ? 0x77805a : 0x878454, index * .37, 1.18, -2.86, .39, .095, 2.95, -.74);
          // 架空防潮竹木床铺，不再埋入坡地
          for (const sx of [-1.2, 1.2]) for (const sz of [-1.85, -2.75]) shelter.tube(0x6a492e, [sx, -.04, sz], [sx, .34, sz], .055, .05, 6);
          shelter.block(0xa78a5d, 0, .36, -2.3, 2.68, .11, 1.04);
          camp.mesh(root); return { find, mesh: shelter.mesh(root, timber) };
        }
        const mesh = goods.mesh(root, id === 'driftwood' || id === 'relic' ? timber : kit.finish);
        mesh.position.set(across, level, localZ); mesh.rotation.y = random() * .81 - .4;
        return { find, mesh };
      });
      return profile => {
        for (const { find, mesh } of finds) mesh.visible = find.id === 'camp' ? profile.camp : world.available(profile, find);
      };
    }
    function woodland(land, floor, actors) {
      const root = new THREE.Group(); root.name = land.id + '.shoreline';
      const trees = flora.forest(land, floor, root);
      let undergrowth, items, landmark;
      root.userData.update = (mode, spot, approach) => {
        trees(spot);
        if (approach > 68) { if (undergrowth) undergrowth.visible = false; return; }
        if (!undergrowth) {
          undergrowth = new THREE.Group(); root.add(undergrowth);
          shoreRocks(land, floor, undergrowth); tideline(land, floor, undergrowth);
          flora.understory(land, floor, undergrowth);
          if (land === world.haven) items = salvage(undergrowth, floor);
          if (land.wildSite && actors) landmark = actors.buildWildLandmark(land, floor, undergrowth);
          Game.prepScene(undergrowth);
        }
        undergrowth.visible = true;
        if (items) items(mode.profile);
        if (landmark && landmark.beacon) landmark.beacon.visible = !!mode.profile.repairedLight;
      };
      return root;
    }
    function release(root) {
      root.removeFromParent();
      root.traverse(part => {
        if (part.isInstancedMesh) part.dispose();
        if (part.geometry && !part.geometry.userData.sharedTree) part.geometry.dispose();
        if (part.material && part.material.userData.mask) { part.material.userData.mask.dispose(); part.material.dispose(); }
        if (part.material && part.material.userData.sign) { part.material.map.dispose(); part.material.dispose(); }
      });
    }
    function setSea(tide, rain, beached) { climate.value.set(tide, rain, beached ? 1 : 0); }
    return { terrain, setSea, woodland, release, stone };
  }
  return { create };
})();

GameGlobal.VoyageCoast = VoyageCoast;
