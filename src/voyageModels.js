'use strict';

const VoyageModels = (() => {
  const world = VoyageWorld, { TAU, sm, clamp, rng, lerp, surface } = PG;
  const Vector = THREE.Vector3;
  function create() {
    const box = new THREE.BoxGeometry(), ball = new THREE.SphereGeometry(1, 9, 6), stone = new THREE.DodecahedronGeometry(1);
    const shapes = new Map(), up = new Vector(0, 1, 0), hue = new THREE.Color();
    const transform = new THREE.Matrix4(), normals = new THREE.Matrix3(), location = new Vector(), scale = new Vector();
    const rotation = new THREE.Quaternion(), euler = new THREE.Euler(), vertex = new Vector();
    const material = properties => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: .78 }, properties));
    const finish = material(), steel = material({ metalness: .48, roughness: .27 }), enamel = material({ roughness: .37 });
    const light = new THREE.MeshBasicMaterial({ vertexColors: true });
    const catchMat = material({ roughness: .3, metalness: .08, side: THREE.DoubleSide });
    // 参数化整鱼：纺锤形鱼身 + 背鳍隆起 + 分叉尾鳍 + 烘焙体色渐变、竖纹、眼与鳃盖暗部
    const fishGeo = (() => {
      const geo = surface((u, v, out) => {
        const a = v * TAU, bodyEnd = .84;
        if (u <= bodyEnd) {
          const t = u / bodyEnd;
          const prof = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, .74))), .66);
          const belly = .86 + .14 * Math.exp(-((t - .42) ** 2) / .08);
          const top = Math.max(0, Math.sin(a));
          const rx = .086 * prof * belly, ry = .185 * prof;
          const ridge = Math.exp(-((t - .58) ** 2) / .02) * top * .042 * prof;
          out.set(Math.cos(a) * rx * (1 - .22 * top), Math.sin(a) * ry + ridge, -.5 + u * 1.06);
        } else {
          const s = (u - bodyEnd) / (1 - bodyEnd);
          const lobe = Math.pow(Math.abs(Math.sin(a)), .8);
          out.set(Math.cos(a) * .086 * .24 * (1 - s * .57), Math.sin(a) * (.028 + .22 * lobe * s), -.5 + bodyEnd * 1.06 + s * (.085 + .17 * lobe));
        }
      }, 18, 12);
      const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const top = clamp(y / .18 + .32, 0, 1);
        let shade = lerp(1.12, .5, Math.pow(top, 1.15));
        const bars = .93 + .07 * Math.cos(z * 46 + y * 12);
        const eye = Math.exp(-(((z + .32) ** 2) / .0011 + ((Math.abs(y) - .05) ** 2) / .0009 + ((Math.abs(x) - .05) ** 2) / .0009));
        const gill = Math.exp(-((z + .255) ** 2) / .0003) * sm(.01, .08, Math.abs(y));
        shade *= bars * (1 - .82 * eye) * (1 - .26 * gill);
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = clamp(shade, .18, 1.28);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    })();
    const timber = material({ map: Gfx.tex(256, 64, (ctx, width, height) => {
      const random = rng(821);
      ctx.fillStyle = '#f6f3ee'; ctx.fillRect(0, 0, width, height);
      for (let index = 0; index < 420; index++) {
        const start = random() * width, row = random() * height;
        ctx.strokeStyle = `rgba(85,50,21,${.025 + .11 * random()})`;
        ctx.beginPath(); ctx.moveTo(start, row); ctx.quadraticCurveTo(start - 61, row + random() * 3, start - random() * 180, row); ctx.stroke();
      }
    }) });
    function primitive(key, make) {
      if (!shapes.has(key)) shapes.set(key, make());
      return shapes.get(key);
    }
    function batch(tileX = 0, tileY = tileX) {
      const coords = [], normal = [], colors = [], faces = [], uvs = [];
      const frameMatrix = new THREE.Matrix4(), edge = new Vector(), cross = new Vector();
      let framed = false;
      function frame(east, level, south, yaw = 0) {
        framed = east !== undefined;
        if (framed) frameMatrix.makeRotationY(yaw).setPosition(east, level, south);
      }
      function quad(color, start, right, corner, left, repeatX = 1, repeatY = 1) {
        const offset = coords.length / 3;
        edge.fromArray(right).sub(vertex.fromArray(start)); cross.fromArray(corner).sub(vertex);
        edge.cross(cross).normalize(); if (framed) edge.transformDirection(frameMatrix);
        hue.set(color);
        for (const point of [start, right, corner, left]) {
          vertex.fromArray(point); if (framed) vertex.applyMatrix4(frameMatrix);
          coords.push(vertex.x, vertex.y, vertex.z); normal.push(edge.x, edge.y, edge.z);
          const shade = point[3] === undefined ? 1 : point[3];
          colors.push(hue.r * shade, hue.g * shade, hue.b * shade);
        }
        uvs.push(0, 0, repeatX, 0, repeatX, repeatY, 0, repeatY);
        faces.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
      }
      function stamp(geometry, color, east, level, south, sizeX, sizeY, sizeZ, pitch = 0, yaw = 0, roll = 0) {
        if (pitch !== null) rotation.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ'));
        transform.compose(location.set(east, level, south), rotation, scale.set(sizeX, sizeY, sizeZ));
        if (framed) transform.premultiply(frameMatrix);
        normals.getNormalMatrix(transform); hue.set(color);
        const attrs = geometry.attributes, offset = coords.length / 3;
        for (let index = 0; index < attrs.position.count; index++) {
          vertex.fromBufferAttribute(attrs.position, index).applyMatrix4(transform); coords.push(vertex.x, vertex.y, vertex.z);
          vertex.fromBufferAttribute(attrs.normal, index).applyMatrix3(normals).normalize(); normal.push(vertex.x, vertex.y, vertex.z);
          if (attrs.color) colors.push(hue.r * attrs.color.getX(index), hue.g * attrs.color.getY(index), hue.b * attrs.color.getZ(index));
          else colors.push(hue.r, hue.g, hue.b);
          if (tileX && geometry === box) {
            const wide = attrs.normal.getX(index) ? sizeZ : sizeX, tall = attrs.normal.getY(index) ? sizeZ : sizeY;
            uvs.push(attrs.uv.getX(index) * wide / tileX, attrs.uv.getY(index) * tall / tileY);
          } else if (attrs.uv) uvs.push(attrs.uv.getX(index), attrs.uv.getY(index)); else uvs.push(0, 0);
        }
        const indices = geometry.index;
        for (let index = 0; index < (indices ? indices.count : attrs.position.count); index++) faces.push(offset + (indices ? indices.array[index] : index));
      }
      function tube(color, start, end, radius, top = radius, sides = 8) {
        const ratio = Math.round(top / radius * 100) / 100;
        const shape = primitive('tube' + ratio + ':' + sides, () => new THREE.CylinderGeometry(ratio, 1, 1, sides));
        vertex.set(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
        const length = vertex.length(); rotation.setFromUnitVectors(up, vertex.normalize());
        stamp(shape, color, (start[0] + end[0]) / 2, (start[1] + end[1]) / 2, (start[2] + end[2]) / 2, radius, length, radius, null);
      }
      function ring(color, east, level, south, radius, thick, pitch = 0, yaw = 0) {
        const ratio = Math.round(thick / radius * 1000) / 1000;
        const shape = primitive('loop' + ratio, () => new THREE.TorusGeometry(1, ratio, 7, 32));
        stamp(shape, color, east, level, south, radius, radius, radius, pitch, yaw);
      }
      function mesh(parent, surface = finish, cast = true) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(faces);
        const part = new THREE.Mesh(geo, surface); part.castShadow = cast; part.receiveShadow = true;
        parent.add(part); return part;
      }
      return { frame, quad, stamp, tube, ring, mesh, block: (...args) => stamp(box, ...args), oval: (...args) => stamp(ball, ...args),
        rock: (...args) => stamp(stone, ...args) };
    }
    function dial(parent, offset, title, max) {
      const face = Gfx.tex(128, 128, ctx => {
        ctx.fillStyle = '#0b2028'; ctx.fillRect(0, 0, 128, 128);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#c9eae4';
        ctx.font = 'bold 15px sans-serif'; ctx.fillText(title, 64, 91); ctx.font = 'bold 13px sans-serif';
        for (let tick = 0; tick <= 25; tick++) {
          const theta = -2.36 + tick * 4.72 / 25;
          ctx.save(); ctx.translate(64, 64); ctx.rotate(theta); ctx.fillStyle = tick >= 22 ? '#e06251' : '#c9eae4';
          ctx.fillRect(-1.5, -59, 3, tick % 5 ? 6 : 12); ctx.restore();
          if (!(tick % 5)) ctx.fillText(String(tick * max / 25), 64 + 37 * Math.sin(theta), 64 - 37 * Math.cos(theta));
        }
      }, { clamp: true });
      const mount = new THREE.Group(); parent.add(mount); mount.position.set(offset, 1.646, .001); mount.rotation.x = -.27;
      mount.add(new THREE.Mesh(new THREE.CircleGeometry(.114, 32), new THREE.MeshBasicMaterial({ map: face })));
      const trim = batch(); trim.ring(0xadbcb9, 0, 0, 0, .118, .012); trim.oval(0x3b4a50, 0, 0, .013, .016, .016, .009); trim.mesh(mount, steel);
      const hand = batch(); hand.block(0xff654b, 0, .041, .009, .006, .102, .003);
      return hand.mesh(mount, light, false);
    }
    function binnacle(parent) {
      const mount = new THREE.Group(), surround = batch();
      mount.rotation.x = -.97; mount.position.set(0, 1.868, -.174); parent.add(mount);
      surround.tube(0x1c303a, [0, 0, -.092], [0, 0, .006], .192, .173, 32);
      surround.ring(0xb49d7b, 0, 0, .014, .159, .013);
      surround.block(0xea6753, 0, .143, .028, .012, .042, .006); surround.mesh(mount, steel);
      const rose = Gfx.tex(256, 256, ctx => {
        ctx.fillStyle = '#102e38'; ctx.fillRect(0, 0, 256, 256); ctx.translate(128, 128);
        ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.font = 'bold 32px sans-serif';
        for (let tick = 0; tick < 72; tick++) {
          ctx.fillStyle = tick ? '#c5d7c8' : '#ff8473';
          ctx.fillRect(-1.65, -124, 3.3, tick % 3 ? 8 : 16);
          if (tick % 18 === 0) ctx.fillText(['N', 'E', 'S', 'W'][tick / 18], 0, -81);
          if (tick % 9 === 0) { ctx.beginPath(); ctx.moveTo(0, -53); ctx.lineTo(8, -12); ctx.lineTo(-8, -12); ctx.fill(); }
          ctx.rotate(TAU / 72);
        }
      }, { clamp: true });
      const face = new THREE.Mesh(new THREE.CircleGeometry(.15, 40), new THREE.MeshBasicMaterial({ map: rose }));
      face.position.z = .02; mount.add(face); return face;
    }
    function boat() {
      const group = new THREE.Group(), hull = batch(), wood = batch(), rail = batch(), trim = batch(), gear = batch();
      const stations = [[3.05, 1.16, .99], [2.6, 1.32, .98], [.45, 1.37, .95], [-1.64, 1.29, .98], [-2.64, 1.07, 1.01], [-3.53, .7, 1.06], [-4.26, .22, 1.14], [-4.44, .025, 1.17]];
      const surface = [], color = [];
      function quad(first, second, third, fourth, tint) {
        hue.set(tint);
        for (const point of [first, second, third, first, third, fourth]) { surface.push(...point); color.push(hue.r, hue.g, hue.b); }
      }
      for (const side of [-1, 1]) {
        let prev;
        for (const [front, beam, sheer] of stations) {
          const across = side * beam;
          const section = [[0, -.44, front], [across * .74, -.14, front], [across, .56, front], [across, .68, front], [across, sheer, front], [across * .94, sheer, front], [across * .92, .54, front], [0, .54, front]];
          if (prev) {
            const bands = [0x1c2830, 0x243842, 0x6e3a2c, 0xc8c3b4, 0x9c744e, 0xd2cdc0, 0x5c3e2d];
            for (let index = 0; index < bands.length; index++) quad(prev[index], section[index], section[index + 1], prev[index + 1], bands[index]);
            wood.tube(0xa77750, prev[4], section[4], .058);
            rail.tube(0x263641, [prev[4][0], prev[4][1] - .17, prev[4][2]], [across, sheer - .17, front], .048);
            if (front <= -1.64) {
              const end = [across * .98, sheer + .34, front];
              rail.tube(0xc6d3d0, [prev[4][0] * .98, prev[4][1] + .34, prev[4][2]], end, .023);
              rail.tube(0xc6d3d0, section[4], end, .019);
            }
          }
          prev = section;
        }
        for (const along of [.45, -1.47, -2.66]) {
          const across = side * (along < -2 ? 1.04 : 1.31);
          rail.tube(0xc7d3d5, [across, .96, along], [across * .99, 1.32, along], .023);
          rail.tube(0xc7d3d5, [across - .075, 1.025, along], [across + .075, 1.025, along], .022);
        }
        for (const front of [1.9, -.65]) {
          const across = side * 1.39;
          gear.oval(0x203444, across, .53, front, .14, .36, .14);
          gear.tube(0xb9ad93, [across, .7, front], [side * 1.29, .99, front], .023);
        }
      }
      const shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.Float32BufferAttribute(surface, 3));
      shape.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); shape.computeVertexNormals();
      const skin = new THREE.Mesh(shape, material({ side: THREE.DoubleSide, roughness: .51 }));
      skin.receiveShadow = skin.castShadow = true; group.add(skin);
      for (let board = 0; board < 45; board++) {
        const along = 2.95 - board * .16;
        const width = along > -1.7 ? 2.38 : Math.max(.22, 2.37 - .44 * (-along - 1.7) ** 1.65);
        wood.block([0xb58a64, 0xc4976f, 0xa97a55][board % 3], 0, .565, along, width, .047, .153);
      }
      hull.block(0xd4d9d1, 0, .56, 3.01, 2.34, .86, .12);
      hull.block(0xd5dbcf, 0, .84, -2.38, 1.45, .48, 1.36);
      wood.block(0xa67a52, 0, 1.092, -2.38, 1.52, .066, 1.42);
      for (let board = -3; board <= 3; board++) wood.block(0xc69d75, 0, 1.134, -2.38 + board * .193, 1.44, .015, .182);
      for (const side of [-1, 1]) rail.block(0xa1aba7, side * .44, 1.15, -1.81, .14, .027, .072);
      for (let coil = 0; coil < 5; coil++) wood.ring(0xd6be90, .29, 1.16 + coil * .021, -2.59, .18 + coil * .009, .016, Math.PI / 2);
      gear.ring(0xd84d33, -1.155, .95, -.93, .273, .075, 0, Math.PI / 2);
      for (const side of [-1, 1]) {
        gear.block(0xf3f2dd, -1.155, .95 + .27 * side, -.93, .157, .16, .087);
        gear.block(0xf3f2dd, -1.155, .95, -.93 + .27 * side, .157, .087, .16);
      }
      hull.block(0xdce1da, 0, 1.055, -.32, 1.51, .95, .65);
      hull.block(0x223941, 0, 1.544, -.196, 1.5, .46, .37, -.27);
      trim.block(0x32484e, 0, 1.777, -.19, 1.59, .055, .53, -.032);
      wood.block(0xa07046, 0, 1.777, .078, 1.62, .045, .042);
      for (const side of [-1, 1]) {
        wood.block(0x946945, side * .478, 1.812, -.19, .531, .017, .409, -.032);
        rail.tube(0xafbabb, [side * .322, 1.858, -.364], [side * .689, 1.858, -.364], .013);
        for (const across of [.322, .689]) {
          rail.tube(0xaeb9b7, [side * across, 1.81, -.364], [side * across, 1.86, -.364], .013);
          rail.oval(0xb3bcbb, side * across, 1.833, -.031, .013, .006, .013);
        }
        gear.block(0x0e2229, side * .537, 1.635, .012, .235, .165, .039, -.27);
        for (let switchId = 0; switchId < 3; switchId++) {
          const across = side * .537 + (switchId - 1) * .069;
          trim.block(0x46545a, across, 1.625, .05, .043, .074, .035, -.22);
          rail.block(switchId ? 0xb8964e : 0x9c4836, across, 1.682, .033, .029, .011, .018);
        }
      }
      rail.tube(0x4e6971, [0, 1.63, -.08], [0, 1.612, .344], .068, .042, 20);
      const spokes = batch();
      spokes.ring(0x213039, 0, 0, 0, .261, .025); spokes.ring(0xbec6c0, 0, 0, -.006, .237, .009);
      for (let index = 0; index < 5; index++) {
        const theta = index * TAU / 5 + Math.PI / 5;
        spokes.tube(0xe3ded0, [0, 0, .01], [.247 * Math.sin(theta), .247 * Math.cos(theta), 0], .019, .01);
        spokes.oval(0x23363b, .254 * Math.sin(theta), .254 * Math.cos(theta), .002, .031, .03, .029);
      }
      spokes.oval(0x98a9ac, 0, 0, .012, .072, .072, .038); spokes.ring(0x153641, 0, 0, .042, .038, .007);
      const wheel = spokes.mesh(group, steel); wheel.position.set(0, 1.61, .329);
      const throttle = batch(); throttle.tube(0xbcc3bb, [0, 0, 0], [0, .28, 0], .023);
      throttle.oval(0x382d2a, 0, .28, 0, .055, .046, .065);
      const lever = throttle.mesh(group, steel); lever.position.set(.672, 1.335, .174);
      hull.block(0x2e4044, .672, 1.29, .165, .164, .145, .27);
      wood.block(0x906749, 0, .925, 2.4, 2.43, .102, .55);
      hull.block(0x425966, 0, .95, 3.27, .51, .56, .46); hull.block(0x263643, 0, .52, 3.36, .26, .69, .24);
      hull.mesh(group, enamel); wood.mesh(group, timber); rail.mesh(group, steel); trim.mesh(group); gear.mesh(group, enamel);
      const speed = dial(group, -.234, 'KNOTS', 50), strength = dial(group, .234, 'HULL', 100);
      function reflect(value, environment) {
        if (steel.envMap !== environment) {
          steel.envMap = enamel.envMap = environment;
          steel.needsUpdate = enamel.needsUpdate = true;
        }
        steel.envMapIntensity = .61 * value; enamel.envMapIntensity = .29 * value;
      }
      return { group, wheel, lever, speed, strength, compass: binnacle(group), reflect };
    }
    const kit = { batch, primitive, material, finish, timber, steel };
    const coast = VoyageCoast.create(kit), harbor = VoyageHarbor.create(kit), actors = VoyageActors.create(kit);
    const boards = Gfx.tex(512, 128, (ctx, width, height) => {
      const random = rng(2331), pixels = ctx.createImageData(width, height);
      for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
        const offset = (row * width + column) * 4;
        const knot = PG.noise3(column / 49, row / 21, 10), stain = PG.noise3(column / 16, row / 6, 1);
        const vein = PG.noise3(column / 88, row * .46 + knot * 2.4, 6), edge = Math.min(row, height - row);
        const light = (106 + 84 * vein + 54 * knot + 38 * stain + random() * 32) * (.57 + sm(1, 8, edge) * .43);
        pixels.data[offset] = light; pixels.data[offset + 1] = light - 3; pixels.data[offset + 2] = light - 7; pixels.data[offset + 3] = 255;
      }
      ctx.putImageData(pixels, 0, 0);
      for (let index = 0; index < 630; index++) {
        const across = width * random(), row = height * random();
        ctx.strokeStyle = index % 3 ? 'rgba(53,36,22,.22)' : 'rgba(254,236,202,.54)';
        ctx.lineWidth = random() * 1.37; ctx.beginPath(); ctx.moveTo(across, row);
        ctx.lineTo(across + 75 * random() ** 2, row + random() * 2 - 1); ctx.stroke();
      }
    });
    const planking = material({ map: boards, normalMap: Gfx.at(1) ? Gfx.normalTex(boards.image, 1.19) : null,
      roughness: .46, side: THREE.DoubleSide });
    function rowboat(paint) {
      const group = new THREE.Group(), hull = batch(), frame = batch(), hardware = batch(), repairs = batch();
      const random = rng(2617), oars = [], steps = paint ? 10 : 18;
      const plankColors = [0x473832, 0x53423a, 0x7f6150, 0x9f7963, paint || 0xac876d];
      function point(side, fraction, rise, offset = 0) {
        const taper = Math.pow(Math.max(0, 1 - fraction * fraction), .68), end = fraction ** 2;
        const width = .047 + taper * (.16 + .75 * Math.sqrt(rise)) + offset;
        return [side * width, -.29 + .84 * rise + end * (.53 - rise * .21), fraction * (2.22 + .32 * rise)];
      }
      for (let section = 0; section < steps; section++) {
        const from = section / steps * 2 - 1, to = from + 2 / steps;
        hull.quad(0x423328, point(-1, from, 0, .016), point(1, from, 0, .016), point(1, to, 0, .016), point(-1, to, 0, .016));
      }
      for (const side of [-1, 1]) {
        for (let section = 0; section < steps; section++) {
          const from = (section / steps * 2 - 1) * side, to = ((section + 1) / steps * 2 - 1) * side;
          for (let strake = 0; strake < 5; strake++) {
            const low = strake / 5, high = (strake + 1) / 5;
            hull.quad(plankColors[strake], point(side, to, low, .015), point(side, from, low, .015),
              point(side, from, high), point(side, to, high), .34, 1);
            hull.quad(0x382a25, point(side, from, high), point(side, to, high), point(side, to, high, .016), point(side, from, high, .016));
          }
          frame.tube(0xb89578, point(side, from, 1), point(side, to, 1), .052, .052, 7);
          if (!paint && section % 2 === 0) {
            const nail = point(side, from, .9, .013);
            hardware.oval(0x433d36, ...nail, .018, .018, .018);
          }
        }
        for (let index = -4; index <= 4; index += paint ? 2 : 1) {
          const reach = index / 5;
          let last = point(side, reach, 0, -.046);
          for (const rib of [.23, .55, .99]) {
            const next = point(side, reach, rib, -.047);
            frame.tube(0x5a4133, last, next, .049, .048, 5); last = next;
          }
        }
        frame.tube(0x4f382a, point(0, side, 0), point(0, side, 1.09), .111, .083, 7);
        if (paint) continue;
        for (let knot = 0; knot < 5; knot++) {
          const end = point(0, side, .87 + knot * .032);
          frame.tube(0x827358, [0, end[1], end[2]], [0, end[1] + .019, end[2]], .116, .116, 8);
        }
        frame.tube(0x463322, [side * .932, .55, .47], [side * .932, .69, .47], .039);
        const paddle = batch();
        paddle.tube(0x624533, [-side * .54, 0, 0], [side * 1.74, 0, 0], .032, .049, 8);
        paddle.tube(0x937458, [-side * .62, 0, 0], [-side * .38, 0, 0], .041, .034, 8);
        paddle.oval(0x523928, side * 1.94, 0, 0, .51, .16, .034);
        paddle.tube(0x8b7353, [-side * .084, 0, 0], [side * .09, 0, 0], .054);
        const oar = paddle.mesh(group, timber); oar.position.set(side * .932, .626, .47); oar.rotation.order = 'YXZ';
        oars.push({ oar, side });
      }
      for (let slab = -2; slab <= 2; slab++) frame.block(slab % 2 ? 0x6d503b : 0x7c604a, slab * .191, .05, 0, .182, .064, 3.29 - Math.abs(slab) * .36);
      for (const bench of [-1.33, .75, 1.56]) {
        const span = Math.max(.36, 2 * Math.abs(point(1, bench / 2.38, .71, -.058)[0]));
        frame.block(0x47352a, 0, .31, bench, span, .086, .285);
        frame.block(0x94745b, 0, .386, bench, span - .02, .078, .325);
        if (!paint) for (const side of [-1, 1]) hardware.oval(0x49443a, side * (span / 2 - .09), .43, bench, .021, .009, .021);
      }
      if (paint) { hull.mesh(group, planking); frame.mesh(group, timber); return { group }; }
      for (let coil = 0; coil < 4; coil++) frame.ring(0xb19872, .13, .11 + coil * .042, -.89, .21 + random() * .047, .028, Math.PI / 2);
      for (let strand = 0; strand < 7; strand++) {
        const offset = random() * .22 - .09, end = -2.49 + random() * .12;
        frame.tube(0x6f643e, [offset, .916, end], [offset + .018, .93, -2.67], .022, .033, 5);
        frame.tube(0x4c4c2e, [offset + .018, .93, -2.67], [offset, .58 + .28 * random(), -2.68], .03, .009, 5);
      }
      for (let link = 0; link < 10; link++) frame.tube(0x514738, [0, .91 - link * .102, 2.66], [.01, .802 - link * .102, 2.66], .025, .017, 5);
      hull.mesh(group, planking); frame.mesh(group, timber); hardware.mesh(group, steel, false);
      for (const side of [-1, 1]) {
        repairs.block(0x996c47, side * .911, .36, -.45, .053, .168, .89, -.09, -.115 * side, .42 * side);
        for (const shift of [-.28, .28]) repairs.oval(0x332e2a, side * .953, .36, -.45 + shift, .025, .027, .027);
      }
      const patch = repairs.mesh(group, timber);
      function row(phase, speed, beached) {
        const stroke = clamp(Math.abs(speed) * .42), direction = Math.sign(speed);
        for (const { oar, side } of oars) {
          oar.visible = !beached || side > 0;
          oar.rotation.y = side * (beached ? -1.34 : -.24 + Math.sin(phase) * .59 * stroke * direction);
          oar.rotation.z = -side * (beached ? .14 : .22 + stroke * (.09 + .143 * Math.cos(phase)));
        }
      }
      row(0, 0, true);
      return { group, row, patch };
    }
    function skiff(parent, land, side) {
      const boat = rowboat(side < 0 ? land.paint : 0x965337), mesh = boat.group;
      mesh.position.set(3.25 * side, 0, side < 0 ? 6.32 : 10.9); parent.add(mesh);
      const mooring = world.world(land, mesh.position.x, land.rz + mesh.position.z);
      return { mesh, mooring, side };
    }
    function village(land) {
      const group = new THREE.Group(), walls = batch(), metal = batch(), glass = batch();
      group.position.z = land.rz;
      const { paint, biome } = land, level = 1.28;
      const tower = world.local(land, land.light), beam = tower.x, towerZ = tower.z - land.rz;
      for (let index = 0; index < 5; index++) {
        const base = level + index * 3.28;
        walls.tube(index === 1 || index === 3 ? paint : 0xf1ebd9, [beam, base, towerZ], [beam, base + 3.28, towerZ], 2.68 - index * .24, 2.44 - index * .24, 18);
        walls.block(0x2b434c, beam, base + 1.62, towerZ + 2.5 - index * .24, .48, 1.22, .2);
      }
      walls.tube(0x23343b, [beam, 17.55, towerZ], [beam, 18, towerZ], 2.32, 2.38, 24);
      glass.tube(0xffe0a4, [beam, 18, towerZ], [beam, 20.38, towerZ], 1.31, 1.31, 12);
      walls.tube(paint, [beam, 20.4, towerZ], [beam, 21.86, towerZ], 1.94, .25, 16);
      metal.ring(0x263c45, beam, 19, towerZ, 2.2, .059, Math.PI / 2);
      for (let index = 0; index < 12; index++) {
        const theta = index * TAU / 12, side = Math.sin(theta), front = Math.cos(theta);
        metal.tube(0x263c45, [beam + side * 2.2, 18, towerZ + front * 2.2], [beam + side * 2.2, 19, towerZ + front * 2.2], .037);
        metal.tube(0x263c45, [beam + side * 1.31, 18, towerZ + front * 1.31], [beam + side * 1.31, 20.43, towerZ + front * 1.31], .07);
      }
      const stoneZ = -52, stoneY = world.ground(land, -31, land.rz + stoneZ);
      walls.rock(0x55635c, -31, stoneY + .46, stoneZ, 1.7, 1.42, 1.42);
      walls.block(0xc8c4ad, -31, stoneY + 1.94, stoneZ, 1.37, 2.9, .76);
      metal.ring(0xc49850, -31, stoneY + 3.98, stoneZ, .97, .12);
      metal.ring(0x488379, -31, stoneY + 3.98, stoneZ, .78, .046, -.29, .91);
      metal.tube(0x9c7138, [-31.75, stoneY + 3.53, stoneZ], [-30.25, stoneY + 4.43, stoneZ], .062);
      const lights = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffac55, emissiveIntensity: .08, roughness: .23 });
      walls.mesh(group); metal.mesh(group, steel); glass.mesh(group, lights, false);
      harbor.town(land, group, lights, false);
      return { group, lights };
    }
    function waterfront(land, village, floorFn) {
      const { paint, biome } = land, level = 1.28, { lights, group } = village;
      const cold = biome === 'snow', west = biome === 'dune', kiln = biome === 'basalt';
      const market = new THREE.Group(); group.add(market);
      harbor.town(land, market, lights, true);
      harbor.quay(land, market, lights);
      const planks = batch(), stalls = batch(), fittings = batch(), cloth = batch(), lanterns = batch(), catchPool = batch();
      const plaque = Gfx.tex(512, 128, (ctx, width, height) => {
        ctx.fillStyle = '#153c42'; ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = '#bfd9bd'; ctx.lineWidth = 4; ctx.strokeRect(9, 9, width - 18, height - 18);
        ctx.font = 'bold 62px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f6ebd3';
        ctx.fillText(land.port + '鱼市', 256, 66);
      }, { clamp: true });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(3.56, .89), new THREE.MeshBasicMaterial({ map: plaque }));
      board.material.userData.sign = true; board.position.set(0, 4.61, -18.765); market.add(board);
      planks.block(0x65462f, 0, 4.61, -18.88, 3.74, 1.04, .17);
      for (const side of [-1, 1]) {
        planks.block(0x755036, side * 1.43, 4.56, -19.05, .15, 1.13, .13);
        fittings.tube(0x2c3535, [side * 2.97, 4.17, -18.9], [side * 2.97, 3.29, -18.9], .024);
        lanterns.oval(cold ? 0xf5ce85 : 0xd44e33, side * 2.97, 3.45, -18.9, .23, .36, .23);
        fittings.tube(0x574132, [side * 2.97, 3.09, -18.9], [side * 2.97, 3.15, -18.9], .14);
      }
      for (let plank = -15; plank < 31; plank++) {
        const along = plank * .46;
        planks.block(plank % 3 ? 0x987452 : 0xb58e69, 0, 1.215, along, 3.94, .196, .443);
      }
      for (const side of [-1, 1]) {
        planks.block(0x644837, side * 1.54, 1.013, 3.2, .31, .31, 21.6);
        for (let index = 0; index < 6; index++) {
          const along = -5 + index * 3.66;
          planks.tube(0x685041, [side * 1.89, -1.86, along], [side * 1.89, 1.93, along], .18);
          fittings.tube(0x343f40, [side * 1.89, 1.61, along], [side * 1.89, 1.76, along], .186);
          if (index !== 5) for (const reach of [-1, 1]) planks.tube(0xb7986c, [side * 1.89, 1.8, along + (reach === 1 ? 0 : 3.66)], [side * 1.89, 1.44, along + 1.83], .034);
        }
        for (const front of [-1, 1]) {
          planks.tube(0x75543a, [3.42 * side, level, -21 + front * 1.43], [3.42 * side, level + 3, -21 + front * 1.43], .085);
        }
      }
      planks.block(0x704527, 0, level + .48, -20.3, 6.48, .96, 1.2);
      for (let index = 0; index < 14; index++) {
        const across = -3.575 + .55 * index;
        cloth.block(index % 2 ? 0xe6ddc6 : paint, across, 4.38, -21, .55, .067, 4.2, .13);
        cloth.block(index % 2 ? 0xd5cab0 : paint, across, 3.96, -18.93, .546, .31, .047);
      }
      planks.block(0xca9969, 0, 2.3, -20.28, 6.73, .13, 1.36);
      const speciesPool = [world.fish[land.bid]?.[2] || 0x8ea6ad, 0x9db3b8, 0xc28470, 0xcbb586, 0x7d989c];
      for (let boxId = -2; boxId <= 2; boxId++) {
        const center = boxId * 1.23;
        planks.block(0x69432f, center, 2.48, -20.16, 1.13, .13, .89, .29);
        for (const sign of [-1, 1]) planks.block(0xa4774e, center + sign * .55, 2.54, -20.16, .075, .2, .95, .29);
        fittings.oval(0xe4eeee, center, 2.565, -20.14, .5, .035, .37, .29);
        const count = boxId === 0 ? 1 : 2;
        for (let index = 0; index < count; index++) {
          const tone = speciesPool[(boxId + index + 7) % speciesPool.length];
          const len = index ? .38 : .46 + (boxId & 1 ? .04 : 0);
          catchPool.stamp(fishGeo, tone, center + (count === 1 ? 0 : index ? -.2 : .2), 2.66 + index * .03,
            -20.14 + (index ? .07 : -.02), len * .72, len, len, index ? .1 : -.08, (index ? -.24 : .26) + boxId * .07, index ? .18 : -.12);
        }
        if (boxId === 1) for (let s = 0; s < 7; s++) {
          const a = s * 1.9;
          fittings.oval(s % 2 ? 0x4d5a63 : 0x6a5a4d, center + Math.cos(a) * .24, 2.62 + (s % 3) * .035, -20.14 + Math.sin(a) * .18, .085, .045, .065, 0, a);
        }
      }
      // 棚檐垂挂的鲜鱼串与旧麻绳
      for (const hx of [-2.55, -1.15, 1.2, 2.55]) {
        fittings.tube(0x8b7a5e, [hx, 4.16, -18.96], [hx, 3.36, -18.96], .012);
        for (let k = 0; k < 3; k++) {
          catchPool.stamp(fishGeo, k === 1 ? 0xb47a67 : 0x8fa6ac, hx, 3.92 - k * .2, -18.96, .15, .2, .29, 1.48, k * .35, 0);
        }
      }
      for (const [across, along] of land.crates) {
        if (kiln || west) {
          stalls.tube(kiln ? 0x985643 : 0xd7dfcd, [across, 1.27, along], [across, 2.1, along], .34, .46, 12);
          stalls.tube(kiln ? 0xac6448 : 0xfaf3dd, [across, 2.1, along], [across, 2.31, along], .46, .26, 12);
        } else {
          planks.block(0x9b7049, across, 1.67, along, 1.1, .84, .91);
          for (const end of [-1, 1]) planks.block(0xbb9569, across, 1.67 + end * .317, along, 1.14, .146, .967);
        }
      }
      for (const side of [-1, 1]) planks.tube(0x72553e, [-13 + side * 2.71, 1.26, -8.4], [-13 + side * 2.71, 3.75, -8.4], .066);
      planks.tube(0x834d35, [-15.9, 3.66, -8.4], [-10.1, 3.66, -8.4], .06);
      for (let index = 0; index < 12; index++) {
        const across = -15.48 + index * .45;
        if (cold || biome === 'pine') stalls.oval(0xc1986f, across, 3.24, -8.4, .116, .42, .05, .1, .38, .09);
        else cloth.block(index % 2 ? paint : 0xecc884, across, 3.11, -8.4, .43, 1.11, .04, .14);
      }
      planks.mesh(market, timber); stalls.mesh(market); fittings.mesh(market, steel); cloth.mesh(market);
      catchPool.mesh(market, catchMat);
      lanterns.mesh(market, lights, false);
      const life = actors.populateHarborLife(land, market, floorFn, lights);
      const skiffs = [skiff(market, land, 1), skiff(market, land, -1)];
      return { market, skiffs, actors: life.actors };
    }
    return {
      boat, batch, rowboat,
      caravel: () => actors.buildSailingVessel('caravel'),
      galleon: () => actors.buildSailingVessel('galleon'),
      oceanWorld: scene => actors.buildOceanWorld(scene, coast.stone),
      updateActors: actors.updateActors,
      village, waterfront,
      ...coast,
      woodland: (land, floor) => coast.woodland(land, floor, actors)
    };
  }
  return { create };
})();

GameGlobal.VoyageModels = VoyageModels;
