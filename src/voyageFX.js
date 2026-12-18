'use strict';

const VoyageFX = (() => {
  const world = VoyageWorld, { TAU, clamp, sm, lerp } = PG;
  const Vector = THREE.Vector3;
  function squall(scene) {
    const uniforms = { clock: { value: 0 }, strength: { value: 0 } };
    const column = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 34, 30), new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform float clock; varying vec3 sampleAt; varying float level;
        void main(){
          float turn = uv.x * 6.2831853;
          float high = uv.y, wind = high * 5. - clock * .44;
          float width = 3.4 + 5. * high + 53. * pow(high, 3.8) + 15. * exp(-high * 28.);
          width *= 1. + .09 * sin(5. * turn + high * 8. + clock * 1.8);
          vec3 pos = vec3(cos(turn) * width + 23. * high + 4. * sin(wind), high * 159. - 1.3, sin(turn) * width + 4. * cos(wind));
          sampleAt = vec3(cos(turn + wind * 2.), sin(turn + wind * 2.), high * 7. - clock * .69);
          level = high; gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.);
        }`,
      fragmentShader: `uniform float strength; varying vec3 sampleAt; varying float level;
        ${PG.GLSL_NOISE}
        void main(){
          float density = vn(sampleAt * vec3(4.,4.,1.55)) * .64 + vn(sampleAt * vec3(8.,8.,4.2)) * .36;
          vec3 mist = mix(vec3(.59,.74,.77), vec3(.068,.097,.121), smoothstep(.0,.12,level));
          mist += .19 * density + vec3(.13) * level;
          gl_FragColor = vec4(mist, (.1 + .6 * density) * strength * (1. - smoothstep(.47,1.,level)));
        }`
    }));
    column.position.set(world.trench.x, 0, world.trench.z); column.frustumCulled = false; column.material.forceSinglePass = true; scene.add(column);
    const random = PG.rng(797), trace = [];
    let side = 0;
    for (let index = 0; index < 26; index++) {
      const next = side + (random() - .48) * 12;
      trace.push(side, 155 - index * 6, 0, next, 149 - index * 6, 0);
      if (!(index % 6)) trace.push(side, 155 - index * 6, 0, side - 12, 145 - index * 6, 0, side - 12, 145 - index * 6, 0, side - 17, 132 - index * 6, 0);
      side = next;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(trace, 3));
    const bolt = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(4, 5, 7), transparent: true, fog: false }));
    scene.add(bolt);
    return (mode, time) => {
      const dist = world.distance(mode.pos, world.trench);
      column.visible = dist < 490;
      uniforms.clock.value = time; uniforms.strength.value = (1 - sm(182, 490, dist)) * (.51 + .49 * mode.weather.storm);
      bolt.visible = mode.flash > .07;
      if (mode.flash > .99) {
        const direction = mode.yaw + random() * 1.47 - .735, location = world.ahead(mode.pos, direction, 254);
        bolt.position.set(location.x, 0, location.z); bolt.rotation.y = -direction;
      }
      bolt.material.opacity = mode.flash;
    };
  }
  function buoys(scene, models, height) {
    const markers = [], frame = models.batch();
    frame.tube(0x263439, [0, -.38, 0], [0, .36, 0], .72, .56, 12);
    frame.tube(0xe5b653, [0, .36, 0], [0, .6, 0], .56, .46, 12);
    frame.tube(0x343b39, [0, .57, 0], [0, 1.44, 0], .25, .18);
    frame.tube(0xddd5b2, [0, 1.41, 0], [0, 1.78, 0], .19, .15);
    frame.tube(0xbf5341, [0, 1.78, 0], [0, 2.12, 0], .23, 0);
    const template = frame.mesh(new THREE.Group(), undefined, false), glow = Util.glowTex();
    for (const area of world.areas) {
      if (!area.rx) continue;
      const count = area.stars === 3 ? 4 : 9;
      for (let index = 0; index < count; index++) {
        const theta = index * TAU / count + .18;
        const point = { x: area.x + Math.sin(theta) * area.rx, z: area.z + Math.cos(theta) * area.rz };
        if (!world.navigable(point)) continue;
        const buoy = template.clone(); buoy.position.set(point.x, 0, point.z);
        const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: area.stars === 3 ? 0x6fffd2 : 0xff553f,
          transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
        lamp.position.y = 2.08; buoy.add(lamp); scene.add(buoy); markers.push({ buoy, lamp, theta });
      }
    }
    return (mode, time) => {
      for (const { buoy, lamp, theta } of markers) {
        const point = buoy.position, distance = world.distance(mode.pos, point);
        buoy.visible = distance < 215;
        if (!buoy.visible) continue;
        point.y = height(point.x, point.z); buoy.rotation.z = .14 * Math.sin(time * 1.7 + theta);
        lamp.scale.setScalar(1.3 + .03 * distance); lamp.material.opacity = .25 + .75 * sm(.04, .34, Math.sin(time * 3.7 + theta));
      }
    };
  }
  function spray(parent) {
    const random = PG.rng(333), count = 880, seeds = new Float32Array(count * 3);
    for (let index = 0; index < seeds.length; index++) seeds[index] = random();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    const uniforms = { clock: { value: 0 }, speed: { value: 0 }, size: { value: 1 }, light: { value: 1 } };
    const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms,
      vertexShader: `uniform float clock, speed, size; varying float strength;
        void main(){
          float phase = fract(position.z + clock * (.88 + position.y * .34));
          float side = position.x < .5 ? -1. : 1.;
          float swell = (1. - phase) * phase * 4.;
          vec3 pos = vec3(side * (1.04 + phase * (1. + 2.3 * position.y)),
            .12 + swell * (.21 + speed * position.y * 1.04) - phase * phase * .43,
            -2.8 + phase * (6.5 + 9. * speed) + 1.38 * fract(position.x * 31.));
          vec4 mv = modelViewMatrix * vec4(pos, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(size * (.016 + .072 * position.x) / max(-mv.z, .2), 1., 26.);
          strength = (.4 + position.y * .6) * (1. - phase * phase) * min(1., speed * 2.);
        }`,
      fragmentShader: `uniform float light; varying float strength;
        void main(){ vec2 uv = gl_PointCoord - .5;
          gl_FragColor = vec4(vec3(.81,.95,1.) * light, strength * (1. - smoothstep(.04,.25,dot(uv,uv)))); }`
    });
    const cloud = new THREE.Points(geo, material); cloud.frustumCulled = false; parent.add(cloud);
    return (time, speed, light) => {
      cloud.visible = speed > .75; geo.setDrawRange(0, Gfx.f(240, 510, count));
      uniforms.clock.value = time; uniforms.speed.value = clamp(speed / 14);
      uniforms.size.value = UI.H; uniforms.light.value = light;
    };
  }
  function wake(scene, height) {
    const random = PG.rng(901), limit = 270, life = new Float32Array(limit), drift = new Float32Array(limit * 2);
    const geo = new THREE.BufferGeometry(), positions = new THREE.BufferAttribute(new Float32Array(limit * 3), 3);
    geo.setAttribute('position', positions);
    const material = new THREE.PointsMaterial({ color: 0xd2f4f4, transparent: true, opacity: .52, depthWrite: false, size: .47, map: Util.glowTex() });
    const foam = new THREE.Points(geo, material); foam.frustumCulled = false; scene.add(foam);
    let tail = 0, budget = 0;
    return (mode, dt, reset, light) => {
      const ship = mode.profile.ship, sideX = Math.cos(ship.yaw), sideZ = Math.sin(ship.yaw);
      if (reset) { life.fill(0); budget = 0; }
      budget += Math.abs(mode.speed) * dt * Gfx.f(2.4, 4.3, 6.8) * (mode.rowing ? .42 : 1);
      while (budget >= 1) {
        const side = (random() < .5 ? -1 : 1) * (.6 + random()), behind = (mode.rowing ? 1.38 : 2.44) + random() * .95;
        positions.setXYZ(tail, ship.x + side * sideX - sideZ * behind, .1, ship.z + side * sideZ + sideX * behind);
        drift[tail * 2] = sideX * side; drift[tail * 2 + 1] = sideZ * side;
        life[tail] = .76 + random() * 2.6; tail = (tail + 1) % limit; budget--;
      }
      let any = false;
      for (let index = 0; index < limit; index++) {
        if (life[index] <= 0) { positions.setY(index, -300); continue; }
        any = true; life[index] -= dt;
        const east = positions.getX(index) + drift[index * 2] * dt, south = positions.getZ(index) + drift[index * 2 + 1] * dt;
        positions.setXYZ(index, east, height(east, south) + .064, south);
      }
      material.opacity = light * .57; foam.visible = any; positions.needsUpdate = any;
    };
  }
  function seaLife(scene, models, height, ripple) {
    const shoal = new THREE.Group(), fish = models.batch(); scene.add(shoal);
    fish.oval(0x709ab0, 0, .016, 0, .31, .082, .06); fish.oval(0xd3dfd5, 0, -.019, 0, .29, .065, .059);
    for (const side of [-1, 1]) fish.oval(0x4f6974, -.322, .07 * side, 0, .115, .04, .014, 0, 0, -.81 * side);
    const first = fish.mesh(shoal, undefined, false), school = [first];
    for (let index = 1; index < 7; index++) { const copy = first.clone(); shoal.add(copy); school.push(copy); }
    const wings = new THREE.BufferGeometry(), vertices = new THREE.BufferAttribute(new Float32Array(8 * 18 * 3), 3);
    wings.setAttribute('position', vertices);
    const birds = new THREE.Mesh(wings, new THREE.MeshBasicMaterial({ color: 0xe0e0d5, side: THREE.DoubleSide }));
    birds.frustumCulled = false; scene.add(birds);
    let lastSplash = 0;
    return (mode, time, light) => {
      const eye = mode.pos;
      let nearest = null, near = 122;
      for (const spot of world.shoals) {
        const distance = world.distance(spot, eye);
        if (distance < near) { nearest = spot; near = distance; }
      }
      shoal.visible = !!nearest && near < 82;
      if (shoal.visible) {
        school.forEach((member, index) => {
          const cycle = time * (.62 + .018 * index) + index * .295, fraction = cycle % 1;
          member.visible = fraction < .46 && index < Gfx.f(3, 5, 7);
          if (!member.visible) return;
          const offset = fraction / .46, theta = index * 4.8 + Math.floor(cycle) * 1.77;
          const east = nearest.x + Math.cos(theta) * 3 + offset * 2.1, south = nearest.z + Math.sin(theta) * 3.7;
          member.position.set(east, height(east, south) + Math.sin(Math.PI * offset) * .86 - .17, south);
          member.rotation.z = 1.2 - offset * 2.35;
          if (offset > .87 && Math.abs(time - lastSplash) > .37) { ripple(member.position, .63); lastSplash = time; }
        });
      }
      birds.visible = light > .29 && mode.weather.rain < .64;
      if (!birds.visible) return;
      const flock = nearest || mode.pos;
      let cursor = 0;
      for (let index = 0; index < Gfx.f(3, 5, 8); index++) {
        const theta = time * (.16 + index * .018) + 2.221 * index;
        const sin = Math.sin(theta), cos = Math.cos(theta), radius = nearest ? 11 + index * 1.7 : 46 + index * 3;
        const across = flock.x + cos * radius, level = (nearest ? 6.3 : 16) + index * 2.16 + Math.cos(time * .91 + index * 6.53), south = flock.z + sin * radius;
        const flap = Math.sin(time * 7 + index) * .23 * sm(.27, .98, Math.cos(time * 1.15 + index));
        const point = (side, lift, forward) => vertices.setXYZ(cursor++, across + side * cos - sin * forward, level + lift, south + side * sin + cos * forward);
        for (const side of [-1, 1]) {
          point(0, 0, .21); point(0, 0, -.24); point(side * .43, .13 + flap * .46, .18);
          point(0, 0, -.24); point(side * .46, .13 + flap * .46, -.05); point(side * .43, .13 + flap * .46, .18);
          point(side * .43, .13 + flap * .46, .18); point(side * .46, .13 + flap * .46, -.05); point(side * .92, -.03 + flap, -.22);
        }
      }
      wings.setDrawRange(0, cursor); vertices.needsUpdate = true; birds.material.color.setScalar(.67 * light);
    };
  }
  function netting(models) {
    const group = new THREE.Group(), coords = [], weights = models.batch();
    function knot(index, layer) {
      const theta = (index + (layer % 2) * .5) * TAU / 42, radius = layer / 10;
      coords.push(Math.sin(theta) * radius, (1 - radius) ** 2 * .36, Math.cos(theta) * radius);
    }
    for (let layer = 1; layer <= 10; layer++) {
      for (let index = 0; index < 42; index++) {
        knot(index, layer); knot(index, layer - 1);
        knot(index, layer); knot(index + (layer % 2 ? 1 : -1), layer - 1);
        if (layer === 10) {
          knot(index, layer); knot(index + 1, layer);
          const theta = index * TAU / 42;
          weights.oval(index % 3 ? 0xf4dfbd : 0xe55737, Math.sin(theta), .013, Math.cos(theta), .032, .031, .026);
        }
      }
    }
    weights.mesh(group, undefined, false);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    const mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xe2e4c8, transparent: true, opacity: .62, depthWrite: false }));
    mesh.renderOrder = 2; group.add(mesh); return group;
  }
  function tackle(scene, camera, models, height) {
    const net = netting(models), rod = Rod.build('carbon'), bob = new THREE.Group(), float = models.batch();
    float.tube(0x2c3f44, [0, -.21, 0], [0, .62, 0], .021);
    float.oval(0xffefca, 0, .087, 0, .086, .22, .086);
    float.tube(0xeb4727, [0, .268, 0], [0, .52, 0], .044);
    float.tube(0xf8f185, [0, .52, 0], [0, .66, 0], .044);
    float.mesh(bob, new THREE.MeshBasicMaterial({ vertexColors: true }), false);
    const line = PG.ribbon(17, .009, 0xe4eee6, .8), cord = PG.ribbon(17, .023, 0xd5c49a, .88);
    const path = Array.from({ length: 17 }, () => new Vector());
    camera.add(rod.group); scene.add(net, bob, line, cord);
    const grip = new Vector(.315, -.425, -.2), dir = new Vector(), start = new Vector(), tip = new Vector(), end = new Vector();
    return (mode, time) => {
      const gear = mode.gear, fishing = gear && gear.kind === 'line';
      rod.group.visible = line.visible = bob.visible = !!fishing;
      net.visible = cord.visible = !!gear && !fishing;
      if (!gear) return;
      const casting = clamp(gear.age / .76), pull = gear.phase === 'haul' ? clamp(gear.time / 1.1) : 0;
      const arc = Math.sin(casting * Math.PI), dist = world.distance(mode.pos, gear.target);
      const distance = lerp(2.6, dist, casting) - Math.max(0, gear.progress - .09) * (dist - 4) - pull * (dist - 3);
      const point = world.ahead(mode.pos, gear.yaw, distance);
      if (gear.phase === 'fight') point.x += Math.sin(time * 3.38) * .62;
      const level = height(point.x, point.z) + (1 - casting) * 1.82 + arc * 1.27 + Math.sin(pull * 1.8) * 1.49;
      if (fishing) {
        const struggle = gear.phase === 'fight' ? .58 * gear.tension + .055 * Math.sin(gear.time * 15) : 0;
        dir.set(-.056, .204 + arc * .46 + struggle * .38 + (mode.reeling ? .06 : 0), -1);
        rod.layout(grip, dir, .08 + struggle * .65, .06 * Math.sin(time * 1.9));
        camera.localToWorld(rod.tip(tip)); start.copy(tip);
        bob.position.set(point.x, level + (gear.phase === 'bite' ? -.33 + .24 * Math.sin(gear.time * 14) : 0), point.z);
        bob.rotation.z = Math.sin(time * 5) * .1 + (gear.phase === 'bite' ? .43 : 0);
        end.copy(bob.position); end.y += .42;
      } else {
        net.position.set(point.x, level + .086, point.z);
        const spread = (.47 + 2.74 * sm(0, .96, casting)) * (1 - .82 * pull);
        net.scale.set(spread, 1.34 + pull * 2.5, spread); net.rotation.y = gear.yaw + gear.age * .39;
        camera.localToWorld(start.set(.48, -.51, -.41)); end.copy(net.position); end.y += net.scale.y * .36;
      }
      path.forEach((vertex, index) => {
        const fraction = index / (path.length - 1);
        vertex.lerpVectors(start, end, fraction); vertex.y -= fraction * (1 - fraction) * (gear.phase === 'fight' ? .21 : .99);
      });
      (fishing ? line : cord).userData.set(path, camera);
    };
  }
  function trophies(scene, camera, models) {
    const variants = {}, color = new THREE.Color(), white = new THREE.Color(0xffffff);
    let shown;
    return (prize, time) => {
      if (shown) shown.group.visible = false;
      if (!prize) return;
      const id = prize.id;
      const template = ['pompano', 'bream', 'halibut'].includes(id) ? 'bream' : ['grouper', 'bass', 'cod'].includes(id) ? 'mandarin' : id === 'cutlass' ? 'ganfish' : 'silver';
      if (!variants[template]) {
        const model = Fish3D.create(template), blade = models.batch();
        blade.tube(0x63748c, [.46, 0, 0], [.86, 0, 0], .02, .001);
        model.bill = blade.mesh(model.group, undefined, false);
        camera.add(model.group); Game.prepScene(model.group); variants[template] = model;
      }
      shown = variants[template]; shown.group.visible = true; shown.bill.visible = id === 'sword' || id === 'sail';
      const tint = color.set(world.fish[id][2]).lerp(white, .22).multiplyScalar(1.33);
      shown.group.children[0].material.color.copy(tint); shown.group.children[1].material.color.copy(tint);
      const age = 2.65 - prize.time;
      shown.group.position.set(.012, -.02 - .7 * (1 - sm(0, .26, age)) + .7 * (1 - sm(0, .31, prize.time)), -.94);
      shown.group.rotation.set(.04, .36 * Math.sin(time * 3), .11 + Math.sin(age * 8) * .064);
      const length = .54 + .15 * sm(25, 250, world.fish[id][1]);
      shown.group.scale.set(length, length * (id === 'cutlass' ? .52 : 1), length);
      Fish3D.update(shown, time, .084);
    };
  }
  function create(scene, camera, boat, models, height, ripple) {
    const vortex = squall(scene), markers = buoys(scene, models, height);
    const sprayFX = spray(boat), wakeFX = wake(scene, height), shoalFX = seaLife(scene, models, height, ripple);
    const gearFX = tackle(scene, camera, models, height), prizeFX = trophies(scene, camera, models);
    return (mode, time, light, dt, reset) => {
      vortex(mode, time); markers(mode, time);
      sprayFX(time, mode.rowing ? 0 : Math.abs(mode.speed), light); wakeFX(mode, dt, reset, light); shoalFX(mode, time, light);
      gearFX(mode, time); prizeFX(mode.prize, time);
    };
  }
  return { create };
})();

GameGlobal.VoyageFX = VoyageFX;
