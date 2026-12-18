'use strict';

const VoyageScene = (() => {
  const world = VoyageWorld, { clamp, lerp, sm, TAU } = PG;
  function coastline() {
    const size = Gfx.f(384, 512, 768), data = new Uint8Array(size * size * 4);
    const stepX = world.width * 2 / size, stepZ = world.height * 2 / size;
    for (const land of world.lands) {
      const rangeX = (Math.abs(land.cos) * land.rx + Math.abs(land.sin) * land.rz) * (1.21 + 32 / land.span);
      const rangeZ = (Math.abs(land.sin) * land.rx + Math.abs(land.cos) * land.rz) * (1.21 + 32 / land.span);
      const left = Math.max(0, Math.floor((land.x - rangeX + world.width) / stepX));
      const right = Math.min(size, Math.ceil((land.x + rangeX + world.width) / stepX));
      const north = Math.max(0, Math.floor((land.z - rangeZ + world.height) / stepZ));
      const south = Math.min(size, Math.ceil((land.z + rangeZ + world.height) / stepZ));
      for (let row = north; row < south; row++) {
        const deltaZ = (row + .5) * stepZ - world.height - land.z;
        for (let column = left; column < right; column++) {
          const deltaX = (column + .5) * stepX - world.width - land.x;
          const shore = world.depth(land, deltaX * land.cos - deltaZ * land.sin, deltaX * land.sin + deltaZ * land.cos);
          const offset = (row * size + column) * 4;
          data[offset] = Math.max(data[offset], Math.round(clamp((shore + 32) / 36) * 255));
        }
      }
    }
    const texture = new THREE.DataTexture(data, size, size);
    texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
    return texture;
  }
  function ocean() {
    const water = PG.water(2, Gfx.f(76, 110, 154), 1, {
      uCoast: { value: coastline() }, uChartScale: { value: new THREE.Vector2(.5 / world.width, .5 / world.height) }, uSwell: { value: 0 },
      uSkiff: { value: new THREE.Vector4() }, uStrand: { value: new THREE.Vector2() }
    });
    const positions = water.mesh.geometry.attributes.position;
    const stretch = fraction => fraction * (22 + 1690 * fraction ** 8);
    for (let index = 0; index < positions.count; index++) {
      positions.setXYZ(index, stretch(positions.getX(index)), 0, stretch(positions.getZ(index)));
    }
    water.U.uAbsorb.value = .76;
    return water;
  }
  function starfield(scene) {
    const random = PG.rng(826), geo = new THREE.BufferGeometry(), coords = [], colors = [];
    for (let index = 0; index < 1150; index++) {
      const theta = random() * TAU, lift = .083 + .917 * random(), radius = Math.sqrt(1 - lift * lift);
      coords.push(Math.sin(theta) * radius * 1250, lift * 1250, Math.cos(theta) * radius * 1250);
      const brightness = .31 + 1.12 * random() ** 3;
      colors.push(brightness * .79, brightness * .88, brightness);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.55, sizeAttenuation: false, vertexColors: true,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    stars.renderOrder = -3; scene.add(stars); return stars;
  }
  function create() {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, .055, 1550);
    const models = VoyageModels.create(), boat = models.boat(), skiff = models.rowboat(), caravel = models.caravel(), galleon = models.galleon();
    const sky = PG.sky(), water = ocean();
    const vessel = new THREE.Group(); vessel.add(boat.group, skiff.group, caravel.group, galleon.group);
    const sun = new THREE.DirectionalLight(0xfff0cc, 2.8), hemi = new THREE.HemisphereLight(0xb7cdd8, 0x58696f, 1);
    scene.fog = new THREE.FogExp2(0x94bece, .00165);
    scene.add(camera, sky.mesh, water.mesh, sun, sun.target, hemi, vessel);
    const oceanProps = models.oceanWorld(scene);
    Game.prepScene(vessel); Game.prepScene(oceanProps.root);
    const shadow = sun.shadow, lens = shadow.camera, side = Gfx.f(512, 768, 1024);
    shadow.mapSize.set(side, side); shadow.bias = -.00036; shadow.normalBias = .027;
    Object.assign(lens, { left: -31, right: 31, top: 31, bottom: -31, near: 1, far: 224 }); lens.updateProjectionMatrix();
    const env = Env.bind({ sky, waters: [water], scene, sun, hemi, fogDen: .0018, fogBase: .0019 });
    const stars = starfield(scene), glowMap = Util.glowTex(), rain = PG.rain(Gfx.f(720, 1400, 2200));
    const rainGeo = rain.mesh.geometry;
    rainGeo.setIndex(new THREE.BufferAttribute(new Uint16Array(rainGeo.index.array), 1));
    scene.add(rain.mesh);
    function halo(tint, size) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: tint, fog: false,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      sprite.scale.setScalar(size); scene.add(sprite); return sprite;
    }
    const beamGeometry = new THREE.CylinderGeometry(.79, 7.8, 133, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, -66.5);
    const beamMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { brightness: { value: 0 } },
      vertexShader: `varying float beam;
        void main(){ beam = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying float beam; uniform float brightness;
        void main(){ gl_FragColor = vec4(1., .88, .62, beam * beam * brightness); }`
    });
    const solar = halo(0xffd599, 311); solar.renderOrder = -2;
    const islands = world.lands.map(land => {
      const group = new THREE.Group(), far = models.terrain(land, false);
      group.position.set(land.x, 0, land.z); group.rotation.y = land.face; group.add(far); scene.add(group);
      const lamp = land.port ? halo(0xffe2a6, 12) : null, beam = land.port ? new THREE.Mesh(beamGeometry, beamMaterial) : null;
      if (lamp) { beam.position.set(land.light.x, 19.2, land.light.z); scene.add(beam); }
      return { land, group, far, lamp, beam, village: null, close: null, wood: null };
    });
    const capeSite = world.byId.cape.wildSite.point;
    const capeLamp = halo(0x9ff2e6, 13), capeBeam = new THREE.Mesh(beamGeometry, beamMaterial);
    capeBeam.position.set(capeSite.x, 18.1, capeSite.z - 3.1); capeLamp.visible = capeBeam.visible = false;
    scene.add(capeBeam);
    let time = 0, amplitude = .52, tide = 0, cloud = 0, fog = 0, rainLevel = 0;
    const height = (east, south) => tide + PG.waveH(east, south, time, amplitude) + water.U.uSwell.value * PG.swellH(east, south, time);
    const ripple = (point, amount) => water.spawn(point.x, point.z, time, amount);
    const effects = VoyageFX.create(scene, camera, vessel, models, height, ripple);
    const navy = new THREE.Color(.012, .026, .084), horizon = new THREE.Color(.085, .14, .211);
    const clearZenith = new THREE.Color(.032, .255, .68), clearHorizon = new THREE.Color(.42, .744, .94);
    const hazyBlue = new THREE.Color(.29, .405, .53), whiteMist = new THREE.Color(.83, .846, .83);
    const silverWater = new THREE.Color(.091, .185, .208);
    const silver = new THREE.Color(.31, .51, .97), oceanColor = new THREE.Color(), depths = new THREE.Color();
    const moon = new THREE.Vector3();
    function climate(mode, dt, reset) {
      const weather = mode.weather, hour = weather.hour;
      const atoll = 1 - sm(82, 192, world.distance(mode.pos, world.haven));
      const fade = reset ? 1 : 1 - Math.exp(-dt * .77);
      amplitude = lerp(amplitude, weather.amp, fade); tide = weather.tide;
      cloud = lerp(cloud, weather.storm, fade); fog = lerp(fog, weather.fog, fade); rainLevel = lerp(rainLevel, weather.rain, fade);
      const daylight = sm(4.6, 6.6, hour) * (1 - sm(17.7, 19.9, hour));
      const noon = clamp((hour - 5.52) / 12.98), night = 1 - daylight;
      const sunPath = Math.PI * noon;
      sun.target.position.set(mode.pos.x, 0, mode.pos.z);
      env.set(noon, cloud, fog);
      moon.set(Math.cos((hour - 18) * Math.PI / 12), .32 + .28 * Math.abs(Math.cos(hour * Math.PI / 12)), -.9).normalize();
      const sunDir = env.sunDir;
      sunDir.set(Math.cos(sunPath) * .91, .048 + Math.sin(sunPath) ** 1.4 * .82, .92).normalize().lerp(moon, night).normalize();
      const clear = (1 - cloud) * (1 - fog) * sm(.035, .195, Math.min(noon, 1 - noon));
      env.zen.lerp(clearZenith, clear).lerp(navy, night); env.hor.lerp(clearHorizon, clear * .89).lerp(horizon, night);
      env.zen.lerp(hazyBlue, .38 * atoll * daylight); env.hor.lerp(whiteMist, .42 * atoll * daylight);
      env.sunC.lerp(silver, night).multiplyScalar(1 - night * .45);
      sun.position.copy(sunDir).multiplyScalar(100).add(sun.target.position);
      sun.color.copy(env.sunC); sun.intensity = lerp(sun.intensity, .46 * (1 - cloud * .65), night) + mode.flash * 2.5;
      sun.castShadow = Gfx.at(1);
      hemi.color.lerp(silver, night); hemi.intensity = lerp(hemi.intensity * 1.42, .54, night) + mode.flash;
      if (mode.diving) {
        scene.fog.color.setRGB(.035, .175, .235);
        scene.fog.density = .038;
      } else {
        scene.fog.color.copy(env.hor).multiplyScalar(.93);
        scene.fog.density += .0006 * night + atoll * .0055;
      }
      models.setSea(tide, rainLevel, mode.profile.beached);
      const light = lerp(env.st.light, .19, night) + mode.flash * .53;
      boat.reflect(light, Gfx.at(1) && Game.sea ? Game.sea.scene.environment : null);
      beamMaterial.uniforms.brightness.value = .105 * night + .087 * fog;
      for (const uniforms of [sky.U, water.U]) {
        uniforms.uSun.value.copy(sunDir); uniforms.uSunC.value.copy(env.sunC);
        uniforms.uZen.value.copy(env.zen); uniforms.uHor.value.copy(env.hor);
      }
      Atmo.sun(sunDir, env.sunC); Gfx.U.uTime.value = time;
      Trees.setWind(time, .28 + weather.wind * .067);
      const waterU = water.U;
      const ship = mode.profile.ship;
      waterU.uStrand.value.set(atoll * .58, !mode.land && mode.rowing ? 1 : 0);
      waterU.uSkiff.value.set(mode.rowing ? ship.x : 5000, ship.z, Math.cos(ship.yaw), Math.sin(ship.yaw));
      waterU.uLight.value = light; waterU.uRain.value = rainLevel; waterU.uAmp.value = amplitude;
      waterU.uSwell.value = lerp(waterU.uSwell.value, weather.swell * (1 - .42 * atoll), fade);
      oceanColor.set(mode.area.color).multiplyScalar(1.13).lerp(silverWater, .42 * atoll); depths.copy(oceanColor).multiplyScalar(.32);
      waterU.uShallow.value.lerp(oceanColor, fade); waterU.uDeep.value.lerp(depths, fade);
      waterU.uFlow.value.set(mode.area.flow[0] * .4, mode.area.flow[1] * .4);
      waterU.uFogD.value = .002 + fog * .014 + cloud * .0016 + night * .001 + atoll * .003;
      sky.U.uCloud.value = .27 + cloud * .49 - .115 * atoll; sky.U.uTime.value = time * .48; sky.U.uFlash.value = mode.flash;
      stars.visible = night > .1 && cloud < .86; stars.material.opacity = night * (1 - cloud) ** 2; stars.rotation.y = hour * .09;
      solar.material.color.copy(env.sunC); solar.material.opacity = (.49 - night * .25) * (1 - cloud);
      mode.exposure = .86 + .14 * night + (1 - light) * .07; mode.bloom = .24 + night * .28;
      return light;
    }
    function coast(mode, light) {
      let floor = 0;
      const cutoff = Gfx.f(128, 165, 195), detail = Gfx.f(88, 129, 165);
      for (const entry of islands) {
        const { land, group, lamp, beam } = entry;
        const distance = world.distance(land, mode.pos);
        const portDist = land.port ? world.distance(mode.pos, land.dock) : Infinity;
        if (entry.village && entry.village.market && portDist > detail + 54) {
          models.release(entry.village.market); entry.village.market = entry.village.skiffs = entry.village.actors = null;
        }
        const spot = world.local(land, mode.pos), approach = -world.depth(land, spot.x, spot.z);
        if (entry.close && approach > cutoff + 68) {
          models.release(entry.close); models.release(entry.wood); entry.close = entry.wood = null;
        }
        group.visible = distance < Gfx.f(740, 950, 1140) + Math.max(land.rx, land.rz);
        if (lamp) lamp.visible = beam.visible = group.visible;
        if (!group.visible) continue;
        const nearby = approach < cutoff || mode.land === land;
        if (nearby && !entry.close) {
          entry.close = models.terrain(land, true); entry.wood = models.woodland(land, entry.close.userData.floor);
          group.add(entry.close, entry.wood); Game.prepScene(group);
        }
        entry.far.visible = !nearby;
        if (entry.close) entry.close.visible = entry.wood.visible = nearby;
        if (nearby) entry.wood.userData.update(mode, spot, approach);
        if (mode.land === land) floor = world.onPier(land, spot) ? 1.313 : entry.close.userData.floor(spot.x, spot.z);
        if (!land.port) continue;
        if (!entry.village && portDist < 510) {
          entry.village = models.village(land); group.add(entry.village.group); Game.prepScene(entry.village.group);
        }
        if (entry.village) {
          const village = entry.village;
          village.group.visible = portDist < 510;
          if (!village.market && portDist < detail) {
            Object.assign(village, models.waterfront(land, village, entry.close ? entry.close.userData.floor : null));
            Game.prepScene(village.market);
          }
          if (village.market) village.market.visible = portDist < detail;
          village.lights.emissiveIntensity = .001 + (1 - sm(.18, .52, light)) * .97;
          if (village.market && village.market.visible) {
            models.updateActors(village.actors, land, mode.pos, time);
            for (const { mesh, mooring, side } of village.skiffs) {
              mesh.position.y = height(mooring.x, mooring.z);
              mesh.rotation.set(.027 * Math.cos(1.34 * time + side), side * .055, .052 * Math.sin(1.77 * time + side));
            }
          }
        }
        const sweep = time * 1.62 + land.seed, facing = world.bearing(land.light, mode.pos);
        const pulse = .5 + .5 * Math.cos(sweep - facing);
        beam.visible = portDist < 395 && beamMaterial.uniforms.brightness.value > .013;
        beam.rotation.set(-.066, -sweep, 0, 'YXZ');
        lamp.position.set(land.light.x + Math.sin(facing) * 1.64, 19.26, land.light.z - Math.cos(facing) * 1.64);
        const radius = 7 + Math.min(42, portDist * .07);
        lamp.scale.setScalar(radius); lamp.material.opacity = (.09 + 1.3 * pulse ** 9) * (1.13 - light * .83) * clamp(1.5 - portDist * scene.fog.density * .47);
      }
      return floor;
    }
    function updateOceanEntities(mode, light) {
      const eye = mode.pos;
      // 海中巨型石拱门与亚特兰蒂斯海面断柱按视距裁剪
      oceanProps.archMesh.visible = world.distance(eye, world.seaArch) < 620;
      oceanProps.atlantisGroup.visible = world.distance(eye, world.abyss) < 420;
      for (const w of oceanProps.wrecks) {
        const d = world.distance(eye, w.site);
        w.mesh.visible = d < 320;
        if (w.mesh.visible) {
          w.mesh.position.y = height(w.site.x, w.site.z) - .35;
          w.mesh.rotation.z = .04 * Math.sin(time * 1.1 + w.site.x);
        }
      }
      for (const fl of oceanProps.flotsams) {
        const cooling = mode.profile.salvaged && mode.profile.salvaged[fl.spot.index] > mode.profile.clock;
        const d = world.distance(eye, fl.spot);
        fl.mesh.visible = !cooling && d < 240;
        if (fl.mesh.visible) {
          fl.mesh.position.y = height(fl.spot.x, fl.spot.z) - .08;
          fl.mesh.rotation.set(.12 * Math.sin(time * 1.8 + fl.spot.index), fl.spot.index * 1.3, .14 * Math.cos(time * 1.5 + fl.spot.index));
        }
      }
      const traffic = mode.traffic || world.seaTraffic(mode.profile);
      oceanProps.dynActors.forEach((entry, idx) => {
        const state = traffic[idx];
        const d = state && state.active ? world.distance(eye, state) : Infinity;
        entry.model.group.visible = !!state && state.active && d < 460;
        if (!entry.model.group.visible) return;
        const wy = height(state.x, state.z);
        if (entry.model.beast) {
          const breach = Math.sin(time * 1.15 + idx) * .55;
          entry.model.group.position.set(state.x, wy + breach, state.z);
          entry.model.group.rotation.set(-.12 * Math.cos(time * 1.15 + idx), -state.yaw, .06 * Math.sin(time * .9));
        } else {
          const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
          const fore = height(state.x + sin * 4.2, state.z - cos * 4.2);
          const aft = height(state.x - sin * 4.2, state.z + cos * 4.2);
          entry.model.group.position.set(state.x, .5 * (fore + aft), state.z);
          entry.model.group.rotation.set((fore - aft) * .11, -state.yaw, .06 * Math.sin(time * 1.4 + idx), 'YXZ');
          if (entry.model.trimSails) entry.model.trimSails(state.distress ? 0 : 8, !state.distress, time);
        }
      });

      // 断角屿修复后的古灯塔夜航光束
      const capeDist = world.distance(eye, capeSite);
      const capeOn = !!mode.profile.repairedLight && capeDist < 420;
      capeLamp.visible = capeOn;
      capeBeam.visible = capeOn && beamMaterial.uniforms.brightness.value > .013;
      if (capeOn) {
        const sweep = time * 1.45 + 2.1, facing = world.bearing(capeSite, eye);
        capeBeam.rotation.set(-.06, -sweep, 0, 'YXZ');
        capeLamp.position.set(capeSite.x, 18.2, capeSite.z - 3.1);
        capeLamp.scale.setScalar(8 + Math.min(36, capeDist * .065));
        capeLamp.material.opacity = (.16 + .95 * (.5 + .5 * Math.cos(sweep - facing)) ** 7) * (1.15 - light * .78);
      }
    }
    function pilot(mode, floor, dt, reset) {
      const ship = mode.profile.ship, vKey = mode.profile.vessel || 'skiff';
      const spec = world.vessels[vKey] || world.vessels.skiff;
      const sin = Math.sin(ship.yaw), cos = Math.cos(ship.yaw);
      const probeL = Math.max(2.6, spec.halfL * .78), probeW = Math.max(1, spec.halfW * .82);
      const fore = height(ship.x + sin * probeL, ship.z - cos * probeL), aft = height(ship.x - sin * probeL, ship.z + cos * probeL);
      const port = height(ship.x - cos * probeW, ship.z - sin * probeW), starboard = height(ship.x + cos * probeW, ship.z + sin * probeW);
      const rollSuppress = mode.profile.shipGear && mode.profile.shipGear.stormSail ? .45 : 1;
      const pitch = ((fore - aft) / (probeL * .54)) * .38 + .0022 * mode.speed;
      const roll = ((starboard - port) / (probeW * .9)) * .22 * rollSuppress - .0032 * mode.speed * mode.stick.x;
      const grounded = mode.profile.beached;
      const shipY = grounded ? Math.max(-.055, tide + .052) : .34 * (fore + aft) + .16 * (port + starboard);
      vessel.position.set(ship.x, shipY, ship.z); vessel.rotation.set(grounded ? -.011 : pitch, -ship.yaw, grounded ? -.064 : roll, 'YXZ');
      skiff.group.visible = vKey === 'skiff';
      boat.group.visible = vKey === 'cutter';
      caravel.group.visible = vKey === 'caravel';
      galleon.group.visible = vKey === 'galleon';
      if (vKey === 'skiff') {
        skiff.patch.visible = mode.profile.hull > 75; skiff.row(time * 2.93, mode.speed, grounded);
      } else if (vKey === 'cutter') {
        boat.wheel.rotation.z = lerp(boat.wheel.rotation.z, -mode.stick.x * 2.6, reset ? 1 : 1 - Math.exp(-dt * 11));
        boat.lever.rotation.x = -.038 * mode.speed;
        boat.speed.rotation.z = 2.36 - 4.72 * clamp(Math.abs(mode.speed) * 1.944 / 50);
        boat.strength.rotation.z = 2.36 - 4.72 * mode.profile.hull / 100;
        boat.compass.rotation.z = ship.yaw + (mode.compassJitter || 0);
      } else {
        const tallShip = vKey === 'galleon' ? galleon : caravel;
        if (tallShip.wheel) tallShip.wheel.rotation.z = lerp(tallShip.wheel.rotation.z, -mode.stick.x * 2.8, reset ? 1 : 1 - Math.exp(-dt * 10));
        if (tallShip.compass) tallShip.compass.rotation.z = ship.yaw + (mode.compassJitter || 0);
        tallShip.trimSails(mode.speed, mode.helm, time);
      }
      const motion = mode.profile.steady ? 0 : 1;
      const jolt = (mode.shake || 0) * Math.sin(time * 38) * .045;
      if (mode.diving) {
        const ds = mode.diving.site;
        const depthStep = mode.diving.stage || 0;
        camera.position.set(
          ds.x + Math.sin(time * .45) * 1.8,
          tide - 4.2 - depthStep * 1.8 + Math.sin(time * .9) * .18,
          ds.z + 6.5 - depthStep * 1.6
        );
        camera.rotation.set(-.18 + Math.sin(time * .7) * .02, Math.sin(time * .35) * .12, Math.sin(time * .6) * .018, 'YXZ');
      } else if (mode.land) {
        const eye = mode.pos, walking = Math.hypot(mode.stick.x, mode.stick.y) * motion;
        const rise = sm(0, 2.25, mode.waking);
        camera.position.set(eye.x, floor + 1.683 - rise * .926 + Math.sin(mode.steps * 4.19) * .045 * walking, eye.z);
        camera.rotation.set(mode.pitch + rise * .064, -mode.yaw, .008 * Math.sin(mode.steps * 2.11) * walking, 'YXZ');
      } else {
        const stand = mode.gear ? world.ahead(ship, mode.yaw, spec.castZ) : world.ahead(ship, ship.yaw, spec.helmZ);
        camera.position.set(stand.x, shipY + spec.eyeY - pitch * .69 * motion + jolt, stand.z);
        camera.rotation.set(mode.pitch + pitch * .37 * Math.cos(mode.look) * motion, -mode.yaw, roll * .43 * motion + jolt * .5, 'YXZ');
      }
      const fov = mode.diving ? 58 : mode.gear ? 54 : 62 - sm(0, 2.25, mode.waking) * 12 + clamp(mode.speed * .22, 0, 5) * motion;
      if (Math.abs(camera.fov - fov) > .05) {
        camera.fov = lerp(camera.fov, fov, reset ? 1 : 1 - Math.exp(-dt * 7)); camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    }
    function update(mode, dt, reset) {
      time = mode.profile.clock;
      if (reset) {
        Gfx.setHf(null);
        for (const ring of water.U.uRip.value) ring.set(0, 0, 0, 0);
        for (let index = 0; index < 4; index++) water.spawn(0, 0, time, 0);
      }
      const light = climate(mode, dt, reset), floor = coast(mode, light);
      updateOceanEntities(mode, light);
      sun.position.y += floor; sun.target.position.y = floor;
      const spread = mode.land ? 22 : 34;
      if (lens.right !== spread) {
        Object.assign(lens, { left: -spread, right: spread, top: spread, bottom: -spread }); lens.updateProjectionMatrix();
      }
      pilot(mode, floor, dt, reset);
      water.mesh.visible = !mode.diving;
      water.mesh.position.set(camera.position.x, tide, camera.position.z); water.update(time);
      solar.position.copy(camera.position).addScaledVector(env.sunDir, 1130); stars.position.copy(camera.position);
      rainGeo.setDrawRange(0, Gfx.f(720, 1400, 2200) * 6);
      rain.update(time, camera, mode.diving ? 0 : rainLevel, UI.W, UI.H);
      effects(mode, time, light, dt, reset);
    }
    return { scene, camera, update, ripple };
  }
  return { create };
})();

GameGlobal.VoyageScene = VoyageScene;
