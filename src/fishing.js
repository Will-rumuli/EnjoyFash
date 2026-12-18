'use strict';
// fishing.js — 玩法二「浅水垂钓」: first-person bank fishing in the shared lake world. Joystick steers the bobber, a slider sets
// the line depth, hidden fish roam the pond and bite when they touch the line. Weather drifts between clear / windy overcast / rain
// (rain runs the 10-minute clock at double speed); wind pushes the bobber and roughens the water.
const ModeB = (() => {
  const V3 = THREE.Vector3, lerp = PG.lerp, clamp = PG.clamp, sm = PG.sm;
  const SEAT = new V3(0, 0, 7.4), EYE = 1.25; let SHORE_Z = 5.4;
  // weather states; the sky, sea state, rain, fog and light all follow these numbers (see env.js)
  const WEATHER = { sunny: { storm: 0, wind: .12, rain: 0, fog: 0, icon: 'sun' }, cloudy: { storm: .6, wind: .72, rain: 0, fog: 0, icon: 'wind' }, rain: { storm: .95, wind: .55, rain: 1, fog: 0, icon: 'rain' }, storm: { storm: 1, wind: .95, rain: 1, fog: 0, icon: 'rain' }, fog: { storm: .25, wind: .06, rain: 0, fog: 1, icon: 'cloud' } };
  const NEXT = { sunny: [['sunny', .2], ['cloudy', .4], ['rain', .2], ['fog', .2]], cloudy: [['sunny', .3], ['cloudy', .1], ['rain', .35], ['storm', .1], ['fog', .15]], rain: [['cloudy', .4], ['sunny', .15], ['rain', .15], ['storm', .3]], storm: [['rain', .6], ['cloudy', .4]], fog: [['sunny', .6], ['cloudy', .4]] };
  // ---------- HUD 预计算常量（模块级：HUD 每帧重绘，绘制函数里不新建数组/对象） ----------
  const JOY_DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];   // 摇杆四向箭头
  const SONAR_RINGS = [.33, .66, 1];                      // 探鱼器同心环
  const GEAR_STEP = 118, GEAR_TILE_W = 106, GEAR_TILE_H = 122;   // 钓具坞：格子宽高与步进（图标要够大才看得清）
  // 钓具坞图标：具象物件一律用写实 3D 插图（ill3d.js）；三种口味的窝料各用一张颜色/内容都不同的插图
  const GEAR_ILL = { sonar: 'sonar', baro: 'baro', glasses: 'glasses', g_fish: 'nest_fish', g_wine: 'nest_wine', g_sweet: 'nest_sweet', line: 'line', net: 'net' };
  // 生效中的道具徽标：固定顺序 + 短标签
  const FX_ORDER = ['sonar', 'baro', 'glasses', 'line', 'net'], FX_LABEL = { sonar: '探鱼', baro: '气压', glasses: '偏光', line: '强线', net: '抄网' };
  // 漂相 (float signs): nibble=顿口 (small mouths, repeated taps), lift=顶漂 (float rises), dip=黑漂 (float sinks), drift=横移 (float slides sideways)
  const PAT = { crucian: 'nibble', tilapia: 'nibble', bream: 'nibble', yellowcat: 'nibble', loach: 'nibble', silver: 'lift', bighead: 'lift', carp: 'dip', grass: 'dip', black: 'dip', koi: 'dip', bass: 'drift', snakehead: 'drift', mandarin: 'drift', catfish: 'drift' };
  // fight style: dive=沉底拖拽, run=持续冲刺, leap=跃出翻花, shake=轻快甩头
  const STY = { carp: 'dive', catfish: 'dive', loach: 'dive', yellowcat: 'dive', koi: 'dive', black: 'run', grass: 'run', silver: 'run', bighead: 'run', bass: 'leap', snakehead: 'leap', mandarin: 'leap', crucian: 'shake', tilapia: 'shake', bream: 'shake' };
  const KINGS = ['老龙', '独眼青', '白鳞王', '铁脊', '黑背大将'], KING_SP = ['black', 'koi', 'mandarin', 'carp'], FLAV = ['腥香', '酒香', '酸甜'];
  // 夜行鱼：夜间权重提高；其余鱼夜间降低
  const NOCT = { catfish: 1, eel: 1, yellowcat: 1, loach: 1, snakehead: 1, mandarin: .5 };
  // 调漂三档（灵/钝）：只影响信号灵敏度、杂鱼/假口、稀有鱼权重与钩饵下沉速度；钓深由滑块独立控制
  const TUNE_M = [
    { n: '轻灵', probe: .75, main: .9, fake: 1.35, sink: .75, rare: 1 },
    { n: '标准', probe: 1, main: 1, fake: 1, sink: 1, rare: 1 },
    { n: '重钝', probe: .6, main: 1.15, fake: .6, sink: 1.35, rare: 1.1 }
  ];
  // 鱼群容量：水域越大鱼越多；越难的钓场鱼越少。鱼王按随机时间出现，不占开局。
  const POP = { lake: 14, stream: 12, marsh: 11, reservoir: 10 };
  // 时段按真实时钟推算到 0~1（quests.js：清晨 [.2,.35) / 白天 [.35,.65) / 傍晚 [.65,.8) / 夜晚其余），
  // 这样「清晨」「傍晚」任务变成真实时段任务，玩家可以主动等到那个时间来做，而不是 1/3 概率开局
  const realTod = () => { const d = new Date(); return clamp((d.getHours() + d.getMinutes() / 60) / 24, .02, .98); };

  function create(renderer, lake) {
    const scene = lake.scene, camera = new THREE.PerspectiveCamera(60, 16 / 9, .05, 6000), R = PG.rng(31), tmp = new V3(), tmp2 = new V3(), yAx = new V3(0, 1, 0), SEG = Rod.SEG;
    const rig = new THREE.Group(); camera.add(rig); let SC = Data.byScene.lake;   // current location (data.js SCENES)
    // difficulty comes from the chosen fishing ground: stars → bite window / fish power / catch value
    const DF = () => ({ name: SC.lv, win: SC.win || 1, force: SC.hard, reward: SC.val || 1, assist: SC.stars <= 1 });
    // ---------- rod: built from the equipped model (rod.js); swapping gear in the warehouse swaps this model ----------
    const B = new V3(.34, -.5, -.42); let rodObj = null, rodId = '', rodPts = [];
    function ensureRod() { const id = Save.d.rod; if (rodId === id && rodObj) return; if (rodObj) rig.remove(rodObj.group); rodObj = Rod.build(id); rodId = id; rodPts = rodObj.pts; rig.add(rodObj.group); rodObj.group.traverse(o => { o.frustumCulled = false; }); }
    function layoutRod(pitch, bend, lat) { ensureRod(); rodObj.layout(B, tmp.set(-.05 + lat * .12, .34 + pitch, -1), bend, lat, 1); }    // ---------- bobber & lines ----------
    const bobber = new THREE.Group(); {
      const top = new THREE.Mesh(PG.lathe([[0, .09], [.02, .085], [.032, .05], [.036, .0], [.03, -.03], [0, -.04]], 14), new THREE.MeshStandardMaterial({ color: 0xe23a1e, roughness: .26, emissive: 0x4a0d04, emissiveIntensity: .55 })),
        bot = new THREE.Mesh(PG.lathe([[0, -.04], [.03, -.04], [.034, -.08], [.02, -.12], [0, -.14]], 14), new THREE.MeshStandardMaterial({ color: 0xf7f3e8, roughness: .3 })),
        stem = new THREE.Mesh(new THREE.CylinderGeometry(.0045, .0045, .26, 6), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .5 })),
        band = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .05, 6), new THREE.MeshStandardMaterial({ color: 0xf7f3e8, roughness: .3 })),
        tip = new THREE.Mesh(new THREE.CylinderGeometry(.006, .008, .13, 6), new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: .24, emissive: 0xff3a00, emissiveIntensity: 1.35 }));
      stem.position.y = .22; band.position.y = .28; tip.position.y = .40; bobber.add(top, bot, stem, band, tip); bobber.scale.setScalar(2.0);
    }
    const lineA = PG.ribbon(24, .009, 0xf2f7fa, .9), lineB = PG.ribbon(2, .006, 0xd6e6ee, .6), hookDot = new THREE.Group(); let hookId = ''; hookDot.scale.setScalar(.1);
    function ensureHook() { const id = Save.d.hook; if (id === hookId) return; hookId = id; while (hookDot.children.length) hookDot.remove(hookDot.children[0]); hookDot.add(Items3D.hook(id)); }
    const ripples = { nextAt: 0 };
    const basket = Util.basket(); basket.scale.setScalar(.45);
    const splash = PG.spray({ n: 260, spread: .6, speed: 2.6, life: .9, gravity: 9, size: .012, len: .09, drag: .8, color0: new THREE.Color(1, 1, 1), color1: new THREE.Color(.75, .9, 1), box: new V3(.1, .02, .1), fog: .002 }); scene.add(splash.points);
    const sparks = PG.particles({ n: 90, spread: 1.1, speed: 3.2, life: 1.3, gravity: 2.5, size: .05, drag: 1.4, color0: new THREE.Color(1, .85, .4), color1: new THREE.Color(1, .35, .05), box: new V3(.2, .1, .2) }); scene.add(sparks.points);   // 稀有渔获 / 鱼王出水时的一把金色火花
    const bobGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: Util.glowTex(), color: 0xffc27a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .42, fog: false })); bobGlow.scale.setScalar(1.0); scene.add(bobGlow);   // 浮漂光晕：逆光 / 夜里也能一眼找到漂
    // ---------- 钓位：饵盆、水桶 ----------
    const camp = new THREE.Group(); camp.visible = false; scene.add(camp);
    {
      const mat = (c, r = .8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
      const put = (p, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; p.add(o); return o; };
      const basin = new THREE.Group(); basin.position.set(-.95, 0, 5.55); camp.add(basin);
      put(basin, new THREE.CylinderGeometry(.28, .24, .14, 16), mat(0x36543a, .75), 0, .07, 0);
      put(basin, new THREE.CylinderGeometry(.23, .23, .02, 16), mat(0x1c2a1e, .9), 0, .14, 0);
      put(basin, new THREE.SphereGeometry(.085, 10, 8), mat(0x8a6a3a, 1), .02, .17, 0).scale.set(1, .7, 1);
      const bucket = new THREE.Group(); bucket.position.set(-1.45, 0, 5.6); camp.add(bucket);
      put(bucket, new THREE.CylinderGeometry(.24, .21, .44, 14), mat(0x50626a, .5, .5), 0, .22, 0);
      put(bucket, new THREE.TorusGeometry(.23, .012, 6, 16, Math.PI), mat(0x2a3438, .5, .5), 0, .44, 0);
    }

    // ---------- fish sim (hidden) ----------
    const S = { state: 'idle', t: 0, time: 600, wx: 'sunny', wxT: 40, W: { storm: 0, wind: .12, rain: 0, fog: 0 }, fish: [], bob: new V3(0, 0, -8.5), vel: new V3(), depth: 1.4, depthT: 1.4, stick: { x: 0, y: 0 }, drift: new V3(), phase: 0, bite: null, prompt: 0, reel: null, flash: 0, banner: null, rod: 1, boost: 1, castP: 0, paused: false, cd: 0, bobTarget: new V3(0, 0, -8.5), caught: 0, msgs: [], thunderAt: 0, rodBend: 0, lat: 0, sx: 0, nest: null, nestCd: 0, flavor: 0, fight: null, judge: null, log: [], kingEvent: null, kingAt: 0, kingBanner: null, spawnAt: 0, tempOff: 0, presOff: 0, nextWx: null, mood: 1, temp: 20, pres: 1013, tod: .5 };
    const pondOK = (x, z) => x > -17 && x < 17 && z > -27 && z < SHORE_Z - .6;
    // 鱼群权重：饵料稀有度加成 + 雨天/雾天加成（雨天已平衡）+ 夜行鱼 + 重钝稀有鱼权重
    function pick() {
      const tune = tuneMode(), night = S.tod < .2 || S.tod > .8;
      const ids = Object.keys(SC.fish), ws = ids.map(id => {
        const rar = Data.byId[id].rarity;
        let w = SC.fish[id] * (1 + (S.boost - 1) * rar) * (1 + S.W.rain * .55 * rar) * (1 + S.W.fog * .6 * rar);
        if (tune.rare > 1 && rar >= 2) w *= tune.rare;
        if (night) w *= NOCT[id] ? 1.8 : .7;
        return w;
      });
      let r = R() * ws.reduce((a, b) => a + b, 0);
      for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return Data.byId[ids[i]]; }
      return Data.byId[ids[0]];
    }
    function newFish() { const sp = pick(); return { sp, x: (R() - .5) * 30, z: -2 - R() * 22, y: lerp(sp.depthB[0], sp.depthB[1], R()) * SC.dk, h: R() * 6.28, speed: .3 + R() * .5, turn: 0, cool: 0, len: sp.len, hunger: .45 + R() * .5, wary: 0, fl: Data.FISH.indexOf(sp) % 3 }; }
    // 鱼群不是一次性铺满：开局只放一部分，之后按节奏补鱼；钓走一条就少一条，等下一轮刷新
    function resetFish() { S.fish.length = 0; const cap = POP[SC.id] || 12, n = Math.max(4, Math.round(cap * (.55 + R() * .12))); for (let i = 0; i < n; i++) S.fish.push(newFish()); S.spawnAt = S.t + 2 + R() * 3; S.kingEvent = null; S.kingBanner = null; S.kingAt = S.t + 45 + R() * 30; }
    // 鱼王：不占开局，按随机时间在浮漂附近现身；限时倒计时，咬钩/搏斗时暂停
    function spawnKing() {
      if (S.kingEvent) return; const sp = Data.byId[SC.king.id], a = R() * 6.283, d = 5 + R() * 5;
      const x = clamp(S.bob.x + Math.sin(a) * d, -14, 14), z = clamp(S.bob.z + Math.cos(a) * d, -24, SHORE_Z - 2);
      const f = { sp, x, z, y: lerp(sp.depthB[0], sp.depthB[1], .35 + R() * .4) * SC.dk, h: Math.atan2(S.bob.x - x, -(S.bob.z - z)), speed: .42, turn: 0, cool: 0, len: sp.len * 1.55, hunger: .95, wary: 0, fl: (R() * 3) | 0, king: true, kname: SC.king.name };
      S.fish.push(f); const total = 62 - SC.stars * 4; S.kingEvent = { f, t: total, total, paused: false, fx: 1.6 }; S.kingBanner = { t: 0, name: SC.king.name };
      splash.burst(S.t, x, 0, z); lake.near.spawn(x, z, S.t + 3, 1.1); sparks.burst(S.t, x, .2, z); Sfx.play('rare', { send: .5 });
    }
    function updSpawn() {
      if (S.state === 'over' || S.state === 'done') return; const cap = POP[SC.id] || 12;
      if (S.fish.length < cap) { if (S.t >= S.spawnAt) { S.fish.push(newFish()); S.spawnAt = S.t + (S.fish.length < cap * .5 ? 2.5 + R() * 2 : 4.5 + R() * 4) * (1 + (SC.stars - 1) * .08); } } else S.spawnAt = Math.max(S.spawnAt, S.t + 1);
      if (!S.kingEvent && S.state === 'fishing' && S.t >= S.kingAt) spawnKing();
    }
    function updKing(dt) {
      const E = S.kingEvent; if (!E) return; const f = E.f, B = S.bite, F = S.fight;
      E.paused = S.paused || S.state === 'over' || S.state === 'done' || !!(B && B.f === f) || !!(F && F.f === f);
      if (!E.paused) { E.t -= dt; E.fx -= dt; if (E.fx <= 0) { E.fx = 2.6 + R() * 2.4; splash.burst(S.t, f.x, 0, f.z); lake.near.spawn(f.x, f.z, S.t + 3, .55); if (R() < .5) Sfx.play('plop', { gain: .22, send: .5 }); } }
      if (E.t <= 0) { const i = S.fish.indexOf(f); if (i >= 0) S.fish.splice(i, 1); S.kingEvent = null; S.kingAt = S.t + 110 + R() * 80; judge('鱼王走了', 'bad'); Sfx.play('fail', { gain: .35 }); }
    }
    function updFish(dt) {
      const act = 1 + S.W.rain * .35;
      for (const f of S.fish) {
        if (f.fighting) continue; f.turn += (R() - .5) * 3 * dt; f.turn *= .96; f.h += f.turn * dt; if (S.state === 'fishing' && !S.bite) { const dx = S.bob.x - f.x, dz = S.bob.z - f.z, d = Math.hypot(dx, dz), near = f.king ? 16 : 3.2 + 2.5 * f.hunger; if (d < near && d > .6) { const want = Math.atan2(dx, -dz), df = Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h)); f.h += df * dt * (f.king ? 1.1 : .6); } }
        f.x += Math.sin(f.h) * f.speed * act * dt; f.z += -Math.cos(f.h) * f.speed * act * dt; f.cool -= dt;
        if (!pondOK(f.x, f.z)) { f.h = Math.atan2(0 - f.x, -(-12 - f.z)) + (R() - .5) * .6; f.x = clamp(f.x, -17, 17); f.z = clamp(f.z, -27, SHORE_Z - .7); }
      }
    }
    function tryBite(dt) {
      if (S.state !== 'fishing' || S.bite) return;
      for (const f of S.fish) { if (f.cool > 0 || f.fighting) continue; const d = Math.hypot(S.bob.x - f.x, S.bob.z - f.z);       if (d > (.4 + f.len * .22) * S.hookR) continue; if (fy(f) > S.depth + .5) continue; f.cool = 6;
              const match = (Math.abs(fy(f) - S.depth) < .5 ? .9 : .3) * (S.noBait ? .5 : 1) * (.35 + .9 * f.hunger) * (1 - .75 * f.wary) * S.mood * (1 + nestBoost(f) * 1.2) * (1 + S.W.rain * .6 * (1 - .5 * Math.max(0, S.W.storm - .3))) * (1 + S.W.fog * .35); if (R() < Math.min(.95, match)) { startBite(f); return; } f.wary = Math.min(1, f.wary + .08); }
    }
    // ---------- nest, float signs, fight, conditions ----------
    const judge = (text, tone) => { S.judge = { text, tone: tone || 'info', t: 0 }; };
    // lake bed: shallow near the dock, sloping away, with gentle humps; 钓底 means the line length is about this deep
    const wd = (x, z) => clamp(SC.bed.base + (SHORE_Z - z) * SC.bed.slope + Math.sin(x * .31 + 1) * .22 + Math.sin(z * .43) * .16, SC.bed.lo, SC.bed.hi), fy = f => Math.min(f.y, wd(f.x, f.z) - .1);
    // solid things in the water (boulders, trunks, reed beds): push a point out of every collision disc
    function pushOut(p, r0) { let hit = false; const L = lake.obs; for (let i = 0; i < L.length; i++) { const o = L[i], dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + r0; if (d < m) { if (d > 1e-4) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; } else p.x = o.x + m; hit = true; } } return hit; }
    function bump() { if (pushOut(S.bob, .16) && S.t - (S.lastBump || -9) > .7) { S.lastBump = S.t; S.vel.multiplyScalar(.3); lake.near.spawn(S.bob.x, S.bob.z, S.t + 3, .25); Sfx.play('plop', { gain: .25, send: .3 }); } }
    // 当前调漂档位：0 轻灵 / 1 标准 / 2 重钝（旧档由 Save.norm 迁移）
    function tuneMode() { const T = Save.d.tune, i = (T && typeof T.mode === 'number') ? Math.max(0, Math.min(2, T.mode | 0)) : 1; return TUNE_M[i]; }
    function nestBoost(f) { const n = S.nest; if (!n) return 0; const d = Math.hypot(S.bob.x - n.x, S.bob.z - n.z); if (d > 3.2) return 0; return n.str * (1 - d / 3.2) * (f.king ? 1 : f.fl === n.flavor ? 1 : .35); }
    function throwNest(flavor) {
      if ((S.state !== 'idle' && S.state !== 'fishing') || S.nestCd > 0) return false; const x = clamp(S.bob.x + (R() - .5) * .8, -14, 14), z = clamp(S.bob.z + (R() - .5) * .8, -22, SHORE_Z - 1);
      S.nest = { x, z, flavor, str: 1, age: 0, t0: S.t, tick: 0 }; S.nestCd = 8; splash.burst(S.t, x, 0, z); lake.near.spawn(x, z, S.t + 3, .9); Sfx.play('splash', { gain: .5, send: .6 }); return true;
    }
    // single-use gear: ownership list, current pick, usability and effect
    const ownedGear = () => Data.GEAR.filter(i => (Save.d.items[i.id] || 0) > 0), selGear = () => { const o = ownedGear(); return o.find(i => i.id === S.gear) || o[0] || null; };
    const canUse = id => { const it = Data.byGear[id]; if (!it || S.paused || S.state === 'over' || S.state === 'done') return false; if (it.flavor !== undefined) return (S.state === 'idle' || S.state === 'fishing') && S.nestCd <= 0; if (id === 'sonar' || id === 'baro' || id === 'glasses') return S.fx[id] <= 0 && S.state !== 'fight'; return !S.buff[id] && S.state !== 'fight'; };   // 强力线/抄网只在遛鱼开始前生效：遛鱼途中点用会被扣掉却完全白扣
    function useGear(id) { if (!canUse(id)) return; const it = Data.byGear[id]; if (it.flavor !== undefined) { if (!throwNest(it.flavor)) return; } else if (it.dur) S.fx[id] = it.dur; else S.buff[id] = true; Save.spendItem(id); Quests.event('gear', { id }); judge(it.name, 'info'); Sfx.play('coin', { gain: .35 }); }
    // ---------- 杂物: anglers catch anything. A bite can turn out to be junk (a limp, heavy pull; a few items hide a reward) ----------
    const JUNK = [
      { id: 'boot', name: '破靴子', note: '灌满了水，沉得很。', w: 30 }, { id: 'can', name: '易拉罐', note: '不知谁扔的。', w: 24 }, { id: 'weed', name: '水草团', note: '缠了一大团水草。', w: 26 },
      { id: 'bottle', name: '漂流瓶', note: '瓶里居然有东西。', w: 8, gems: 2 }, { id: 'coin', name: '旧铜钱', note: '泥里翻出来的老物件。', w: 7, coins: 150 }, { id: 'chest', name: '生锈的小箱', note: '撬开一看，里面有宝贝！', w: 2.5, gems: 6, coins: 600, item: 'glasses' }];
    const JRATE = { lake: .09, stream: .06, marsh: .17, reservoir: .1 };
    const pickJunk = () => { let r = R() * JUNK.reduce((a, j) => a + j.w, 0); for (const j of JUNK) { r -= j.w; if (r <= 0) return j; } return JUNK[0]; };
    function junkModel(id) {
      const g = new THREE.Group(), M = (c, r = .8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
      if (id === 'boot') { add(new THREE.CylinderGeometry(.2, .24, .8, 14), M(0x3a2a1e, .95), 0, .4, 0); add(new THREE.BoxGeometry(.9, .26, .38), M(0x2c2018, .95), .26, 0, 0).geometry.translate(0, 0, 0); add(new THREE.SphereGeometry(.22, 12, 8), M(0x2c2018, .95), .66, .02, 0); add(new THREE.CylinderGeometry(.26, .26, .05, 14), M(0x1a140e, 1), 0, .82, 0); g.add(new THREE.Mesh(new THREE.SphereGeometry(.3, 10, 8), M(0x4a6a2a, 1))).position.set(-.1, .1, .12); g.scale.setScalar(.8); }
      else if (id === 'can') { add(new THREE.CylinderGeometry(.22, .22, .6, 18), M(0xb8bcc2, .35, 1)); add(new THREE.CylinderGeometry(.23, .23, .22, 18), M(0xc03a2a, .5, .6), 0, 0, 0); add(new THREE.TorusGeometry(.22, .02, 6, 18), M(0xd0d4d8, .3, 1), 0, .3, 0).rotation.x = Math.PI / 2; g.rotation.z = 1.1; g.scale.setScalar(1.1); }
      else if (id === 'weed') { for (let i = 0; i < 26; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.02, .035, .6 + R() * .6, 5), M(0x3d5a26 + ((R() * 30) | 0) * 256, 1)); c.position.set((R() - .5) * .4, (R() - .5) * .4, (R() - .5) * .4); c.rotation.set(R() * 3, R() * 3, R() * 3); g.add(c); } g.add(new THREE.Mesh(new THREE.SphereGeometry(.24, 10, 8), M(0x4a4030, 1))); g.scale.setScalar(1.1); }
      else if (id === 'bottle') { const gl = new THREE.MeshPhysicalMaterial({ color: 0x6aa078, roughness: .1, transparent: true, opacity: .6 }); add(new THREE.CylinderGeometry(.16, .16, .55, 16), gl); add(new THREE.CylinderGeometry(.06, .16, .2, 16), gl, 0, .37, 0); add(new THREE.CylinderGeometry(.06, .06, .18, 12), gl, 0, .55, 0); add(new THREE.CylinderGeometry(.07, .07, .08, 12), M(0x8a5a2a), 0, .68, 0); add(new THREE.CylinderGeometry(.04, .04, .4, 8), M(0xe8dcc0, 1), 0, -.02, 0); g.rotation.z = 1.2; g.scale.setScalar(1.2); }
      else if (id === 'coin') { const c = add(new THREE.CylinderGeometry(.32, .32, .04, 28), M(0x8a6a30, .55, 1)); c.rotation.x = Math.PI / 2; const h = add(new THREE.BoxGeometry(.13, .13, .06), M(0x2a2218, 1)); g.add(new THREE.Mesh(new THREE.SphereGeometry(.34, 8, 6), M(0x3d4a30, 1))).scale.set(1, 1, .2); g.scale.setScalar(1.3); }
      else { add(new THREE.BoxGeometry(.9, .5, .55), M(0x6a4a2a, .9)); add(new THREE.BoxGeometry(.94, .08, .6), M(0x4a3a30, .6, .8), 0, .26, 0); add(new THREE.BoxGeometry(.94, .08, .6), M(0x4a3a30, .6, .8), 0, -.1, 0); add(new THREE.BoxGeometry(.1, .2, .62), M(0xb08a40, .4, 1), 0, .15, 0); add(new THREE.SphereGeometry(.45, 10, 8), M(0x3f5a32, 1), 0, -.25, 0).scale.set(1.2, .5, .8); }
      return g;
    }
    function startBite(f) {      const tune = tuneMode(), pat = f.king ? 'dip' : (PAT[f.sp.id] || 'dip'), main = Math.max(.22, .62 * S.rod * tune.main * (1 - Math.min(.35, f.sp.rarity * .1)) * DF().win / SC.hard);   // 鱼竿 power 直接缩放窗口；轻灵/重钝再乘档位系数
      const junk = !f.king && R() < (JRATE[SC.id] || .08) * tune.fake ? pickJunk() : null;
      S.bite = { f, junk, t: 0, pat: junk ? 'dip' : pat, probe: (.7 + R() * 1.1) * tune.probe, main, late: .9, stage: 'probe', dir: R() < .5 ? -1 : 1 }; S.state = 'bite'; S.probe = null; lake.near.spawn(S.bob.x, S.bob.z, S.t + 3, .45); Sfx.play('bite', { gain: .3, send: .3 });
    }
    function biteMotion(b) {
      const t = b.t, t1 = b.probe, t2 = t1 + b.main; let dx = 0, dy = 0;
      if (t < t1) dy = -(b.pat === 'nibble' ? .09 : .035) * Math.max(0, Math.sin(t * 8.5)) * Math.min(1, t * 3);
      else { const u = Math.min(t - t1, b.main + .2), fade = t > t2 ? Math.max(0, 1 - (t - t2) / b.late) : 1;
        if (b.pat === 'dip') dy = -.5 * sm(0, .15, u) * fade; else if (b.pat === 'lift') dy = .36 * sm(0, .2, u) * fade;
        else if (b.pat === 'nibble') dy = (-.16 * Math.abs(Math.sin(u * 9)) - .26 * sm(.35, .55, u)) * fade; else { dx = b.dir * 1.05 * sm(0, .5, u) * fade; dy = -.12 * sm(0, .3, u) * fade; } }
      return [dx, dy];
    }
    function updBite(dt) {
      const b = S.bite; b.t += dt; const t1 = b.probe, t2 = t1 + b.main, st = b.t < t1 ? 'probe' : b.t < t2 ? 'main' : b.t < t2 + b.late ? 'late' : 'gone';
      if (st !== b.stage) { b.stage = st; if (st === 'main') { Sfx.play('bite', { gain: .95, send: .35 }); Platform.vibrate(false); Platform.vibrate(false); splash.burst(S.t, S.bob.x, 0, S.bob.z); splash.burst(S.t, S.bob.x, 0, S.bob.z); lake.near.spawn(S.bob.x, S.bob.z, S.t + 3, 1.1); } }
      if (st === 'gone') { b.f.cool = 8; b.f.hunger = Math.max(0, b.f.hunger - .3); S.state = 'fishing'; S.bite = null; judge('鱼跑了', 'bad'); }
    }
    function hookset() {
      const b = S.bite, f = b.f; let q = b.stage === 'probe' ? 'early' : b.stage === 'main' ? ((b.t - b.probe) < b.main * .5 ? 'perfect' : 'good') : 'late';
      if (q === 'early' || (q === 'late' && R() < .5)) { f.wary = Math.min(1, f.wary + (q === 'early' ? .35 : .2)); f.cool = 8; S.bite = null; S.state = 'fishing'; judge(q === 'early' ? '提早了' : '提晚了', 'bad'); Sfx.play('fail', { gain: .5 }); return; }
      judge(q === 'perfect' ? '完美提竿' : q === 'good' ? '提竿' : '险险挂住', q === 'perfect' ? 'good' : 'info'); if (typeof Tutorial !== 'undefined') Tutorial.event('B', 'hookset'); startFight(f, q, b.junk);
    }
    function startFight(f, q, junk) {
      if (junk) { const d0 = clamp(Math.hypot(S.bob.x - SEAT.x, S.bob.z - SEAT.z), 6, 26), st = 3.5 + R() * 2.5; S.fight = { f, sp: { id: 'junk', kg: [1, 1], rarity: 0, price: 0 }, junk, kg: 1, size: .6, stam: st, stamMax: st, stage: 1, stages: 1, dist: d0, dist0: d0, ax: S.bob.x, az: S.bob.z, tension: .3, beh: 'pull', bt: 1.5, dir: R() < .5 ? -1 : 1, hi: 0, reel: false, spike: 0, q, tick: 0, style: 'dive' }; S.state = 'fight'; S.bite = null; f.fighting = true; return; }
      const sp = f.sp, kg = +((sp.kg[0] + R() * (sp.kg[1] - sp.kg[0]) * (f.king ? 1 : .6)) * (f.king ? SC.king.mul : 1)).toFixed(1), size = clamp(Math.sqrt(kg) / 2.2, .35, 2.6), stages = f.king ? 3 : 1;
      const stam = (8 + size * 9) * (f.king ? 1.25 : 1) * (q === 'perfect' ? .85 : q === 'late' ? 1.25 : 1), d0 = clamp(Math.hypot(S.bob.x - SEAT.x, S.bob.z - SEAT.z), 6, 26);
      S.fight = { f, sp, kg, size, stam, stamMax: stam, stage: 1, stages, dist: d0, dist0: d0, ax: S.bob.x, az: S.bob.z, tension: .35, beh: 'pull', bt: 1, dir: R() < .5 ? -1 : 1, hi: 0, reel: false, spike: 0, q, tick: 0, style: f.king ? 'run' : (STY[sp.id] || 'run'), hold: q === 'perfect' ? .93 : q === 'late' ? .55 : .8 };
      if (S.buff.net) { S.fight.stam *= .5; S.fight.stamMax *= .5; S.buff.net = false; } if (S.buff.line) { S.fight.line = true; S.buff.line = false; }
      S.state = 'fight'; S.bite = null; f.fighting = true;
    }
    function updFight(dt) {
      const F = S.fight; F.bt -= dt; const dashSplash = () => { splash.burst(S.t, S.bob.x, 0, S.bob.z); lake.near.spawn(S.bob.x, S.bob.z, S.t + 3, .7); Sfx.play('splash', { gain: .45, send: .5 }); };
      if (F.bt <= 0) { const r = R(), tired = F.stam / F.stamMax < .25, s = F.style;
        F.beh = tired ? (r < .7 ? 'rest' : 'pull') : s === 'dive' ? (r < .5 ? 'dive' : r < .75 ? 'pull' : 'rest') : s === 'run' ? (r < .45 ? 'dash' : r < .75 ? 'pull' : 'rest') : s === 'leap' ? (r < .3 ? 'leap' : r < .6 ? 'dash' : r < .8 ? 'pull' : 'rest') : (r < .4 ? 'pull' : r < .6 ? 'dash' : 'rest');
        F.bt = F.beh === 'dash' ? .9 + R() * .8 : F.beh === 'rest' ? 1 + R() * 1.2 : 1.3 + R() * 1.4; if (F.beh === 'leap') { F.bt = .7; F.spike = 1; dashSplash(); } if (R() < .5) F.dir *= -1; if (F.beh === 'dash') dashSplash(); }
      // 脱钩：提竿偏晚/险险挂住时，鱼在冲刺或跃水甩头时可能把钩甩掉（只跑鱼，不伤竿）
      if ((F.beh === 'dash' || F.beh === 'leap') && R() < dt * (1 - (F.hold || 1)) * .08 * (F.stages > 1 ? 1.3 : 1)) { endFight(false, '脱钩了', false); return; }
      // 难度只乘一次（DF().force 本身就是 SC.hard），并对力道封顶：否则水库大鱼的目标张力会超过 1，
      // 而摇杆最多只抵消 .28，永远压不回安全区 → 体力不下降、距离锁死在 3m，只能等断竿。
      // 封顶 1.55 后：不收线硬扛最高 .895（进红区但不断），只有「鱼发力时还死摇轮」才会把张力顶过 .93 断竿
      const force = Math.min(1.55, ({ rest: .12, pull: .5, dive: .7, dash: .95, leap: .8 })[F.beh] * (.55 + .5 * F.size) * DF().force / (.7 + .3 * S.rod)), counter = clamp(joy.x * F.dir, -1, 1);   // 摇杆顺着鱼冲的方向，张力才降（与贴士「顺着它的方向遛鱼更省力」一致）
      const target = clamp(.12 + force * .5 + (F.reel ? .2 : 0) - counter * .28 * (F.beh === 'rest' ? .3 : 1) + F.spike * .25, .06, 1); F.spike *= Math.exp(-dt * 5); F.tension += (target * (F.line ? .82 : 1) - F.tension) * Math.min(1, dt * 3.5);
      const zone = F.tension > .34 && F.tension < .74, fast = F.beh === 'dash' || F.beh === 'leap';
      if (F.reel) { F.dist -= (zone ? 1.15 : .4) * 1.5 * (fast ? .25 : F.beh === 'dive' ? .5 : 1) * (.8 + .25 * S.rod) * dt; F.tick -= dt; if (F.tick <= 0) { F.tick = .1; Sfx.play('reel', { gain: .3 + .4 * F.tension, rate: .8 + F.tension * .6, send: 0 }); } } else F.dist += (F.beh === 'rest' ? 0 : force * 1.2) * dt * .8;
      F.dist = Math.min(F.dist, F.dist0 + 4);
      if (zone && F.beh !== 'rest') F.stam -= dt * (F.reel ? 1.4 : .8) * (.8 + .3 * S.rod); else if (F.beh === 'rest') F.stam += (F.reel ? -.3 : .35) * dt; F.stam = Math.min(F.stam, F.stamMax);
      if (F.stam <= 0) { if (F.stage < F.stages) { F.stage++; F.stam = F.stamMax * .85; F.beh = 'dash'; F.bt = 1.4; dashSplash(); judge('鱼王发力', 'bad'); } else F.stam = 0; }
      const lockedOut = F.stam > F.stamMax * .3 || F.stage < F.stages; if (lockedOut) F.dist = Math.max(F.dist, 3);
      F.hi = F.tension > .93 ? F.hi + dt : Math.max(0, F.hi - dt * 2);
      const u = clamp(F.dist / F.dist0), lat = F.dir * (fast ? 2.6 : .8) * Math.sin(S.t * (fast ? 7 : 2.4)) * u * (1 - .4 * (F.stage - 1) / 3);
      S.bob.x = clamp(SEAT.x + (F.ax - SEAT.x) * u + lat, -15, 15); S.bob.z = clamp(SEAT.z + (F.az - SEAT.z) * u, -24, SHORE_Z - .5); pushOut(S.bob, .16);
      if (F.hi > .5) { snapRod(); return; } else if (F.dist <= 1.2 && !lockedOut) endFight(true);
    }
    // 收线过猛：张力长时间过高 → 切线跑鱼；没带强力线则可能直接断竿（鱼竿在仓库显示损坏，需到商城修复）
    function snapRod() {
      const F = S.fight;
      // 强力线的第二重价值：顶住一次爆线 —— 切线跑鱼，鱼竿不坏
      if (F && F.line) { endFight(false, '线断了', false); Sfx.play('lineSnap', { gain: .8 }); splash.burst(S.t, S.bob.x, 0, S.bob.z); return; }
      if (F) { S.fight = null; F.f.fighting = false; F.f.cool = 20; F.f.wary = 1; }
      Save.breakRod(Save.d.rod); if (Game.run) Game.run.rodBroken = true;
      S.state = 'over'; S.time = 0; S.cd = 1.8; S.bite = null; bobber.visible = false;
      judge('鱼竿断了！', 'bad'); Sfx.play('lineSnap', { gain: .8 }); Sfx.play('fail', { gain: 1 }); Platform.vibrate(true);
      splash.burst(S.t, S.bob.x, 0, S.bob.z); lake.near.spawn(S.bob.x, S.bob.z, S.t + 3, 1.2);
    }
    // keep=true：时间到时调用，保留调用方已经设好的终态（over），也不播失败音效
    function endFight(win, why, keep) {
      const F = S.fight, f = F.f, sp = F.sp; S.fight = null; f.fighting = false;
      if (!win) { if (!keep) S.state = 'idle'; bobber.visible = false; f.cool = 20; f.wary = .8; judge(why, 'bad'); if (!keep) Sfx.play('fail', { gain: .7 }); return; }
      if (F.junk) { const j = F.junk, grp = junkModel(j.id); scene.add(grp); grp.visible = false; S.state = 'reeling'; S.reel = { t: 0, fish: { group: grp }, len: .5, sp, junk: true }; f.cool = 10; if (j.coins) Save.d.coins += j.coins; if (j.gems) Save.d.gems += j.gems; if (j.item) Save.d.items[j.item] = (Save.d.items[j.item] || 0) + 1; Save.commit(); S.banner = { junk: j, t: 0 }; Sfx.play(j.chest || j.coins || j.gems ? 'coin' : 'plop', { send: .4 }); return; }
      S.state = 'reeling'; const inst = Fish3D.create(sp.id); scene.add(inst.group); inst.group.visible = false; S.reel = { t: 0, fish: inst, len: f.len * .85, sp };
      if (S.baitUsed) Save.useBait(true, S.baitId);   // 按抛竿时记录的饵扣费，防止中途换饵套利
      S.rollUsed = false;   // 这份饵已经用掉，下一次抛竿允许再重排一次鱼群
      const prot = !!sp.protect;
      if (!prot) { Game.run.caught[sp.id] = (Game.run.caught[sp.id] || 0) + 1; S.caught++; }
      Save.d.seen[sp.id] = true; if (f.king) { Game.run.kings = (Game.run.kings || 0) + 1; if (!prot) Game.run.bonus = (Game.run.bonus || 0) + sp.price * 4; }
      const ql = prot ? 0 : Quests.rollQuality(sp, F.kg, F.q, !!f.king);
      if (prot) {
        // 保护物种：只记录图鉴并放生，补偿少量经验与金币，不进入仓库/售价
        Game.run.released = (Game.run.released || 0) + 1; Game.run.bonus = (Game.run.bonus || 0) + 40;
        const rx = Save.expFor(sp.id); Game.run.relXp = (Game.run.relXp || 0) + rx; Save.addExp(rx); judge(`${sp.name}是保护物种，已拍照放生`, 'good');
      }
      S.log.push({ id: sp.id, kg: F.kg, q: F.q, wx: S.wx, tod: +S.tod.toFixed(2), king: !!f.king, ql: ql, released: prot });
      S.banner = { sp, kg: F.kg, t: 0, king: f.king ? f.kname : null, ql: ql }; Quests.event('catch', { id: sp.id, kg: F.kg, q: F.q, king: !!f.king, scene: SC.id, wx: S.wx, tod: S.tod, stars: SC.stars, quality: ql });
      // 普通鱼上岸不再播放“叫声”（用户反馈难听），只有稀有鱼/鱼王保留一声奖励提示音
      if (sp.rarity >= 2 || f.king) { Sfx.play('rare', { send: .4 }); sparks.burst(S.t, S.bob.x, .25, S.bob.z); }
      Platform.vibrate(true); f.hunger = Math.max(0, f.hunger - .5);
      if (f.king) { const i = S.fish.indexOf(f); if (i >= 0) S.fish.splice(i, 1); S.kingEvent = null; S.kingAt = S.t + 110 + R() * 80; S.kingBanner = null; }
      else { const i = S.fish.indexOf(f); if (i >= 0) S.fish.splice(i, 1); S.spawnAt = S.t + 2.5 + R() * 3; }
    }
    function updNest(dt) {
      S.nestCd = Math.max(0, S.nestCd - dt); const n = S.nest; if (!n) return; n.age += dt; n.str = Math.max(0, 1 - n.age / 110); if (n.str <= 0) { S.nest = null; return; }
      n.tick -= dt; if (n.tick <= 0) { n.tick = .9 + R() * .8; const near = S.fish.some(f => Math.hypot(f.x - n.x, f.z - n.z) < 2.6); lake.near.spawn(n.x + (R() - .5) * 1.6, n.z + (R() - .5) * 1.6, S.t + 3, near ? .22 : .06); if (near) splash.burst(S.t, n.x + (R() - .5), 0, n.z + (R() - .5)); }
    }
    function updFishExtra(dt) {
      const n = S.nest;
      for (const f of S.fish) { f.hunger = Math.min(1, f.hunger + dt * .008); f.wary = Math.max(0, f.wary - dt * (.04 + .04 * S.W.fog)); if (f.fighting) continue; for (const o of lake.obs) { const dx = f.x - o.x, dz = f.z - o.z, d = Math.hypot(dx, dz), m = o.r + .35; if (d < m && d > 1e-4) { f.x = o.x + dx / d * m; f.z = o.z + dz / d * m; f.h = Math.atan2(dx, -dz) + (R() - .5) * .8; } }
        if (n && n.str > .05) { const dx = n.x - f.x, dz = n.z - f.z, d = Math.hypot(dx, dz), w = (f.king ? 1 : f.fl === n.flavor ? 1 : .3) * n.str; if (d < 16 && d > 1.4 && w > .2) { const want = Math.atan2(dx, -dz), df = Math.atan2(Math.sin(want - f.h), Math.cos(want - f.h)); f.h += df * dt * 1.4 * w; } }
        if (S.state === 'fishing' && Math.hypot(S.vel.x, S.vel.z) > 1.2 && Math.hypot(S.bob.x - f.x, S.bob.z - f.z) < 4) f.wary = Math.min(1, f.wary + dt * .3);
        if (S.state === 'fishing' && !f.king && Math.hypot(S.bob.x - f.x, S.bob.z - f.z) < 2.2 && Math.random() < dt * .5) lake.near.spawn(f.x, f.z, S.t + 3, .14); }
    }
    // conditions that decide how well the fish bite today: light (dawn/dusk best), water temperature, barometric pressure (falling before rain)
    function updConditions() {
      const mid = 1 - Math.abs(S.tod - .5) * 2, light = 1.3 - .6 * mid; S.temp = 15 + 10 * Math.sin(S.tod * Math.PI) + S.tempOff - S.W.rain * 2 + (S.tod > .6 ? 1.5 : 0);
      const fall = (S.nextWx === 'rain' || S.nextWx === 'storm') && S.wx !== 'rain' && S.wx !== 'storm' ? clamp((100 - S.wxT) / 100, 0, 1) : 0; S.pres = 1016 + S.presOff - S.W.storm * 8 - fall * 7;
      const tf = 1 - clamp(Math.abs(S.temp - 22) - 6, 0, 10) * .04, pf = S.pres < 1009 ? 1.35 : S.pres < 1013 ? 1.12 : S.pres > 1019 ? .85 : 1; S.mood = light * tf * pf;
    }
    // ---------- weather ----------
    function pickWeather(cur) { let r = R(), list = NEXT[cur]; for (const [k, p] of list) { r -= p; if (r <= 0) return k; } return cur; }
    function updWeather(dt) {
      S.wxT -= dt; if (S.wxT <= 0) { S.wx = S.nextWx || S.wx; S.nextWx = pickWeather(S.wx); S.wxT = 35 + R() * 45; }
      const T = WEATHER[S.wx], k = 1 - Math.exp(-dt * .35); S.W.storm += (T.storm - S.W.storm) * k; S.W.wind += (T.wind - S.W.wind) * k; S.W.rain += (T.rain - S.W.rain) * k * 1.4;
      S.W.fog += (T.fog - S.W.fog) * k; S.tod = Math.min(.98, S.tod + dt / 1500); lake.setWeather(S.W.storm, S.W.wind, S.W.rain, S.W.fog); lake.setTod(S.tod);
      if (S.W.storm > .8 && S.W.rain > .6 && S.t > S.thunderAt) { S.thunderAt = S.t + 14 + R() * 20; S.flash = 1; setTimeout(() => Sfx.play('thunder', { gain: .8, send: .8, rate: .85 + Math.random() * .2 }), 500 + Math.random() * 900); }
      S.flash *= Math.exp(-dt * 4.5);
    }
    // ---------- main update ----------
    const tip = new V3(), land = new V3();
    // 每帧复用的临时对象（鱼线 24 点 / 水下线 2 点 / 收鱼动画 3 个 / 抛竿起点），避免每帧新建造成 GC 抖动
    const linePts = []; for (let i = 0; i < 24; i++) linePts.push(new V3());
    const lineBPts = [new V3(), new V3()], reelA = new V3(), reelB = new V3(), reelPos = new V3(), castA = new V3();
    // 移除一次性对象：只 dispose 本次新建的材质（junkModel 的几何也是每次新建，ownGeo 时一并释放）；
    // Fish3D 的几何与贴图是按鱼种共享缓存的，绝不能 dispose。
    function dropGroup(grp, ownGeo) { if (!grp) return; if (grp.parent) grp.parent.remove(grp); grp.traverse(o => { const m = o.material; if (m) { if (Array.isArray(m)) for (const x of m) x.dispose(); else m.dispose(); } if (ownGeo && o.geometry) o.geometry.dispose(); }); }
    function waterY(x, z, t) { return PG.waveH(x, z, t, lake.near.U.uAmp.value); }
    function enter(run) {
      ensureRod(); ensureHook();
      SC = Data.byScene[(run && run.scene) || 'lake'] || Data.byScene.lake; SHORE_Z = SC.shore; if (run) run.scene = SC.id; lake.setScene(SC.id); if (basket.parent) basket.parent.remove(basket); basket.position.set(-1.5, lake.groundY, 8.0); lake.sceneGroup(SC.id).add(basket); camp.position.set(0, lake.groundY, 0); camp.visible = SC.id !== 'reservoir'; if (!bobber.parent) { scene.add(bobber, lineA, lineB, hookDot); } scene.add(camera);
      S.state = 'idle'; S.time = Data.CFG.timeB; S.wx = R() < .7 ? 'sunny' : 'cloudy'; S.wxT = 45 + R() * 30;
      // 每日天气任务可完成保障：当天有未完成的雨天/雾天任务时，开局直接安排对应天气
      const wantWx = (typeof Quests !== 'undefined' && Quests.wantWeather) ? Quests.wantWeather() : '';
      if (wantWx) { S.wx = wantWx === 'fog' ? 'fog' : 'rain'; S.wxT = 35 + R() * 20; }
      S.nextWx = pickWeather(S.wx); S.tempOff = (R() - .5) * 6; S.presOff = (R() - .5) * 8; S.nest = null; S.known = null; S.probe = null; S.fx = { sonar: 0, baro: 0, glasses: 0 }; S.buff = { line: false, net: false }; S.gear = ''; S.gearOpen = false; S.nestCd = 0; S.fight = null; S.judge = null; S.log = []; S.kingEvent = null; S.kingBanner = null; S.spawnAt = 0; S.tod = realTod(); S.W = { storm: 0, wind: .12, rain: 0, fog: 0 }; S.bite = null; S.reel = null; S.banner = null; S.rod = Save.rod().power; S.hookR = Save.hook().radius; S.boost = 1; S.noBait = false; S.rollUsed = false; S.paused = false; S.depth = S.depthT = clamp(1.4, SC.dmin + .1, SC.dmax - .1); S.bob.set(0, 0, -8.5); S.drift.set(0, 0, 0); S.caught = 0; S.msgs = []; S.flash = 0;
      resetFish(); Sfx.scene(SC.id); Sfx.mix({ w: .9, wi: .1, r: 0 });
      camera.position.set(SEAT.x, lake.bankH(0, SEAT.z) + EYE, SEAT.z); camera.rotation.set(-.055, 0, 0, 'YXZ');
    }
    function exit() { if (S.reel && S.reel.fish) { dropGroup(S.reel.fish.group, !!S.reel.junk); S.reel = null; } camp.visible = false; lake.setScene('lake'); lake.bank.visible = false; scene.remove(camera, bobber, lineA, lineB, hookDot); lake.setWeather(0, .12, 0, 0); }
    function update(dt, t) {
      // 弹窗（仓库/商城等）打开时：局内时钟继续走，防止免费暂停；但鱼群、咬钩窗口、遛鱼全部冻结，
      // 避免玩家靠开弹窗拖长咬钩窗口或暂停遛鱼。暂停面板仍然整体停钟。
      ensureRod(); const clockDt = S.paused ? 0 : dt; if (S.paused || Game.modal) dt = 0;
      S.rod = Save.rod().power; S.hookR = Save.hook().radius; S.t += dt; const c = S.t, tw = c; for (const k in S.fx) S.fx[k] = Math.max(0, S.fx[k] - clockDt * (S.W.rain > .5 ? 2 : 1));   // 道具时长按游戏时钟递减：雨天时钟 2 倍速，道具时长也 2 倍速，否则付费道具被砍半
      lake.update(c + 3); ensureHook(); updWeather(dt);
      // 钩深动画：滑块设置目标深度 depthT，钩饵按调漂档位匀速下沉/上提（轻灵慢、重钝快）；咬钩时锁定深度
      if ((S.state === 'fishing' || S.state === 'idle') && Math.abs(S.depthT - S.depth) > .001) { const dd = S.depthT - S.depth, step = 4 * tuneMode().sink * dt; S.depth = Math.abs(dd) <= step ? S.depthT : S.depth + Math.sign(dd) * step; }
      if (S.state !== 'over' && S.state !== 'done') { S.time = Math.max(0, S.time - clockDt * (S.W.rain > .5 ? 2 : 1)); if (S.time <= 0 && !Game.modal) { S.state = 'over'; S.cd = 1.5; if (S.fight) endFight(false, '时间到', true); } }   // 时间到：保留 over 终态，不给空文案横幅、不播失败音效；弹窗关闭后才落终局
      if (S.state === 'over') { S.cd -= dt; if (S.cd <= 0) { S.state = 'done'; finishB(); Game.endRun(); } }
      // camera: seated, gentle breathing, yaw eases toward the bobber
      const gy = lake.bankH(0, SEAT.z) + EYE; S.sx += ((S.bob.x * .018) - S.sx) * Math.min(1, dt * 1.5);
      camera.position.set(Math.sin(c * .5) * .01, gy + Math.sin(c * 1.1) * .008, SEAT.z); camera.rotation.set(-.055 + Math.sin(c * .3) * .004, -S.sx, 0, 'YXZ'); camera.updateMatrixWorld(true);
      // bobber physics: stick + wind drift + wave bob
      const wv = S.W.wind, windV = .12 + 1.1 * wv, wang = c * .05;
      if (S.state === 'fishing' || S.state === 'bite') {
        const sp = 2.6 / (1 + wv * .3); S.vel.x += (S.stick.x * sp - S.vel.x) * Math.min(1, dt * 4); S.vel.z += (S.stick.y * sp - S.vel.z) * Math.min(1, dt * 4);
        S.drift.x = (-.5 + .5 * Math.sin(c * .13 + 1)) * windV * .55 + SC.flow[0] * .35; S.drift.z = (.35 + .35 * Math.sin(c * .17)) * windV * .6;
        if (S.state === 'bite') { S.vel.multiplyScalar(.6); }
        S.bob.x = clamp(S.bob.x + (S.vel.x + S.drift.x) * dt, -15, 15); S.bob.z = clamp(S.bob.z + (S.vel.z + S.drift.z) * dt, -23, SHORE_Z - .5); bump();
      }
      if (S.state === 'bite') updBite(dt); if (S.state === 'fight') updFight(dt); updNest(dt); updConditions(); S.nestCd > 0; if (S.judge) { S.judge.t += dt; if (S.judge.t > 1.8) S.judge = null; }
      let yb = waterY(S.bob.x, S.bob.z, c + 3), dunk = 0, bdx = 0; if (S.state === 'bite') { const m = biteMotion(S.bite); dunk = m[1]; bdx = m[0]; } else if (S.state === 'fight') dunk = -.2 * S.fight.tension; else if (S.state === 'fishing' && tuneMode().sink > 1.2) dunk = -.07 * Math.max(0, Math.sin(c * 3.1)) * Math.max(0, Math.sin(c * .7) * 2 - 1); if (S.state === 'fishing' && S.probe) { const p = S.probe; p.t += dt; const u = p.t / 1.4; dunk -= .22 * Math.sin(Math.min(1, u) * Math.PI); if (u >= 1) { S.known = { x: S.bob.x, z: S.bob.z, d: wd(S.bob.x, S.bob.z) }; S.probe = null; Sfx.play('bite', { gain: .25 }); } }
      if (S.known && Math.hypot(S.known.x - S.bob.x, S.known.z - S.bob.z) > 1.2) S.known = null;
      // casting / reeling animations
      let pitch = 0, bend = .12 + wv * .05, lat = 0, showLine = true; tip.copy(rodPts[SEG]).applyMatrix4(camera.matrixWorld);
      if (S.state === 'idle') { showLine = false; bobber.visible = false; pitch = Math.sin(c * 1.2) * .01; }
      else if (S.state === 'casting') { S.castP += dt / 1.6; const p = S.castP; pitch = p < .3 ? lerp(0, .55, sm(0, .3, p)) : lerp(.55, -.12, sm(.3, .5, p)); bend = p < .3 ? .15 : .55 * (1 - sm(.3, .5, p)) + .1; bobber.visible = p > .38; if (p > .38) { const u = clamp((p - .38) / .6); const a = castA.copy(tip), b = land; bobber.position.set(lerp(a.x, b.x, u), lerp(a.y, b.y, u) + Math.sin(u * Math.PI) * 4.2 * (1 - .4 * (1 - u)), lerp(a.z, b.z, u)); if (u >= 1) { S.state = 'fishing'; S.bob.copy(land); S.vel.set(0, 0, 0); S.bob.y = 0; splash.burst(c, S.bob.x, 0, S.bob.z); lake.near.spawn(S.bob.x, S.bob.z, c + 3, .8); Sfx.play('splash', { gain: .6, send: .6 }); } } else { bobber.position.copy(tip); } if (S.castP >= 1 && S.state === 'casting') S.state = 'fishing'; if (S.state === 'casting') { /* flight */ } }
      else if (S.state === 'fishing' || S.state === 'bite') { bobber.visible = true; bobber.position.set(S.bob.x + bdx, yb + dunk + .06, S.bob.z); const jit = (S.state === 'bite' && S.bite.stage !== 'probe' ? .4 : 0); bend = .1 + wv * .08 + jit; lat = clamp(S.bob.x * .08, -.6, .6); }
      else if (S.state === 'fight') { bobber.visible = true; bobber.position.set(S.bob.x, yb + dunk + .06, S.bob.z); bend = .35 + S.fight.tension * 1.1; lat = clamp(S.fight.dir * .35 + S.bob.x * .05, -.8, .8); pitch = .1 + S.fight.tension * .12; }
      else if (S.state === 'reeling') {
        const r = S.reel; r.t += dt; const p = r.t / 2.8; bobber.visible = p < .45; const u = clamp(p / .45);
        pitch = lerp(0, .55, sm(0, .25, p)) - .1 * sm(.5, 1, p); bend = .9 * (1 - sm(.35, .6, p)) + .15; lat = .3;
        if (p < .45) { const wy = waterY(S.bob.x, S.bob.z, c + 3); bobber.position.set(S.bob.x, wy + .06, S.bob.z); }
        const fp = r.fish.group; fp.visible = p > .3;
        if (p >= .3) { const w = clamp((p - .3) / .7), a = reelA.set(S.bob.x, 0, S.bob.z), b = reelB.set(basket.position.x + .0, basket.position.y + .8, basket.position.z), pos = reelPos.set(lerp(a.x, b.x, w), lerp(a.y, b.y, w) + Math.sin(w * Math.PI) * 2.4, lerp(a.z, b.z, w)); fp.position.copy(pos); fp.rotation.set(0, Math.atan2(-(b.x - a.x), -(b.z - a.z)) + 1.57, Math.sin(w * 18) * .6 + (1 - w) * .4); if (!r.junk) Fish3D.update(r.fish, c * 3, .3 + .2 * (1 - w)); fp.scale.setScalar(r.len * (1 - .5 * sm(.85, 1, w))); }
        if (p >= .3 && !r.splashed) { r.splashed = true; splash.burst(c, S.bob.x, 0, S.bob.z); Sfx.play('splash', { gain: .9, send: .6 }); lake.near.spawn(S.bob.x, S.bob.z, c + 3, 1.3); }
        if (p >= 1) { dropGroup(r.fish.group, !!r.junk); S.state = 'idle'; S.reel = null; bobber.visible = false; }
      }
      S.rodBend += (bend - S.rodBend) * Math.min(1, dt * 8); S.lat = lat;
      layoutRod(pitch, S.rodBend, S.lat); camera.updateMatrixWorld(true); tip.copy(rodPts[SEG]).applyMatrix4(camera.matrixWorld);
      if (S.state === 'casting' && S.castP < .38) bobber.position.copy(tip);
      // lines
      if (showLine && bobber.visible) { const a = tip, b = bobber.position, pts = linePts, d = a.distanceTo(b), sag = clamp(d * .035 * (S.state === 'bite' ? .2 : 1) - S.rodBend * .3, .02, 1.2); for (let i = 0; i < 24; i++) { const u = i / 23; pts[i].set(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - sag * 4 * u * (1 - u), lerp(a.z, b.z, u)); } lineA.userData.set(pts, camera); lineA.visible = true;
        const under = S.state === 'reeling' ? 0 : Math.min(S.depth, wd(S.bob.x, S.bob.z)); lineBPts[0].set(b.x, b.y - .1, b.z); lineBPts[1].set(b.x + Math.sin(c) * .03, b.y - under, b.z); lineB.userData.set(lineBPts, camera); lineB.visible = under > 0; hookDot.position.set(b.x, b.y - under, b.z); hookDot.visible = under > 0; }
      else { lineA.visible = lineB.visible = hookDot.visible = false; }
      if (bobber.visible) { const e = .3, hx = waterY(S.bob.x + e, S.bob.z, c + 3) - waterY(S.bob.x - e, S.bob.z, c + 3), hz = waterY(S.bob.x, S.bob.z + e, c + 3) - waterY(S.bob.x, S.bob.z - e, c + 3); bobber.rotation.set(hz * .8, 0, -hx * .8 - bdx * .55); if (Math.random() < dt * 1.5 && (S.state === 'fishing')) lake.near.spawn(S.bob.x, S.bob.z, c + 3, .12 + wv * .1); }
      updFish(dt); updFishExtra(dt); updSpawn(); updKing(dt); tryBite(dt);
      lake.rain.update(c, camera, S.W.rain, renderer.domElement.width, renderer.domElement.height); splash.update(c); sparks.update(c, renderer.domElement.height);
      bobGlow.visible = bobber.visible; if (bobGlow.visible) { bobGlow.position.set(bobber.position.x, bobber.position.y + .44, bobber.position.z); const bp = S.state === 'bite' ? .22 * Math.sin(S.t * 11) : 0; bobGlow.scale.setScalar(1.06 + bp); bobGlow.material.opacity = S.state === 'bite' ? .72 : .42; }
      lake.U.uT.value = c; api.exposure = .95 - .1 * S.W.storm + S.flash * 2.6; api.bloom = .3 + S.flash * .4;
      const calmK = 1 - .6 * S.W.storm, mood = (1 - S.W.storm) * (1 - .8 * S.W.rain), sid = SC.id; Sfx.scene(sid); Sfx.mix({ w: .9 - .3 * S.W.rain, r: S.W.rain, wi: .06 + Math.pow(S.W.wind, 1.4) * 1.1, night: S.tod < .2 || S.tod > .8 ? 1 : 0 });
      Sfx.tick(dt, { gull: (sid === 'lake' ? .5 : sid === 'reservoir' ? .6 : 0) * mood, bird: (sid === 'stream' ? 1.4 : sid === 'lake' ? 1 : sid === 'reservoir' ? .5 : .3) * mood, frog: sid === 'marsh' ? (1 + S.tod * .8 + (S.tod < .2 ? .5 : 0)) * calmK * (1 - .7 * S.W.rain) : 0, wave: 0 }, camera);
    }
    // ---------- actions ----------
    // 抛竿时只判断“有没有可用鱼饵”并应用稀有度加成；真正上鱼后才扣 1 份，避免空竿反复亏饵。
    // 鱼群重排限制为「一份饵一次」：否则空抛后反复重抛就能免费刷鱼群，等于无成本的探鱼器
    function cast() { if (S.state !== 'idle') return; const b = Save.baitLeft() > 0 ? Save.bait() : null; S.baitUsed = !!b; S.baitId = b ? b.id : ''; S.noBait = !b; S.boost = b ? b.boost : 1; if (b && !S.rollUsed) { S.rollUsed = true; for (let i = 0; i < 5; i++) { const k = (R() * S.fish.length) | 0, fk = S.fish[k]; if (fk && !fk.king) S.fish[k] = newFish(); } }
      S.state = 'casting'; S.castP = 0; land.set(clamp(S.bob.x, -12, 12), 0, clamp(S.bob.z, -20, -4)); if (land.z > -5) land.z = -8.5; pushOut(land, .3); S.bob.copy(land); Sfx.play('cast', { gain: .7, send: .3 }); Sfx.play('lineWhir', { gain: .5, send: .2 }); setTimeout(() => Sfx.play('splash', { gain: .5, send: .5 }), 900); if (typeof Tutorial !== 'undefined') Tutorial.event('B', 'cast'); }
    function pull() {
      if (S.state === 'bite') hookset();
      else if (S.state === 'fishing') { S.state = 'idle'; bobber.visible = false; Sfx.play('whoosh', { gain: .4 }); judge('这次什么都没钓到哦…', 'info'); }
    }
    function finishB() {
      const n = S.caught, kings = Game.run.kings || 0; Game.run.title = kings ? '屠龙勇士' : n >= 10 ? '爆护' : n >= 5 ? '丰收' : n >= 1 ? '半军' : '空军'; Game.run.log = S.log; const d0 = DF(), base = S.log.filter(l => !l.released).reduce((a, l) => a + Data.byId[l.id].price, 0);
      // 品质溢价改为卖鱼时结算（Save.sell → Quests.bonusFor），这里只结算钓场难度奖励，避免重复发放
      Game.run.bonus = (Game.run.bonus || 0) + Math.round(base * (d0.reward - 1)); Game.run.diff = d0.name + ' ×' + d0.reward;
      const d = Save.d.diary || (Save.d.diary = []); d.unshift({ t: Date.now(), n, diff: d0.name, title: Game.run.title, log: S.log.slice(0, 12) }); d.length = Math.min(d.length, 30);
    }
    // 仓库入口：咬钩/遛鱼/收线/抛竿途中不允许开仓库。弹窗时局内时钟照走但鱼群与咬钩冻结，
    // 若此时能开仓库，等于免费延长咬钩窗口、甚至中途换饵，必须挡在门外
    function openBag() {
      if (S.state === 'bite' || S.state === 'fight' || S.state === 'reeling' || S.state === 'casting') { UI.pushToast('先处理眼前的鱼，再看仓库', UI.C.dim); return; }
      Game.open('warehouse');
    }
    // ---------- HUD ----------
    const joy = { x: 0, y: 0, on: false }, JC = { x: 150, y: 560, r: 78 };
    const hud = {
      draw(dt) {
        const W = UI.W, H = UI.H, g = UI.ctx, C = UI.C, SZ = UI.SIZE, m = Math.floor(S.time / 60), s = Math.floor(S.time % 60), raining = S.W.rain > .5, T = WEATHER[S.wx], low = S.time < 60;
        // 顶部浅色渐隐：保证顶部深色文字在 3D 画面上可读
        g.fillStyle = UI.vgrad(0, 150, 'rgba(255,255,255,.72)', 'rgba(255,255,255,0)'); g.fillRect(0, 0, W, 150);
        // 计时牌（玻璃胶囊）+ 渔获计数
        UI.fillRR(20, 18, 214, 62, 31, UI.vgrad(18, 62, 'rgba(255,255,255,.94)', 'rgba(236,247,253,.9)'), C.lineHi, 1.6); UI.icon('clock', 52, 49, 30, low ? C.coral : C.fire);
        UI.text(`${m}:${('0' + s).slice(-2)}`, 78, 49, { size: SZ.title, weight: '800', color: low ? C.coral : C.text, stroke: 'rgba(255,255,255,.92)', sw: 6, ink: true }); if (raining) { UI.fillRR(176, 32, 46, 28, 14, UI.vgrad(32, 28, '#cdedff', '#57b9dd'), 'rgba(255,255,255,.55)', 1.6); UI.text('×2', 199, 46, { size: SZ.label, weight: '800', align: 'center', stroke: 'rgba(255,255,255,.7)', sw: 4, ink: true }); }
        UI.fillRR(20, 92, 150, 48, 24, 'rgba(255,255,255,.85)', C.line, 1.4); UI.icon(T.icon, 46, 116, 26, C.sky); UI.art('basket', 100, 116, 40); UI.text(String(S.caught), 126, 116, { size: SZ.head, weight: '800', color: C.text, stroke: 'rgba(255,255,255,.92)', sw: 5, ink: true });
        UI.button(W - 84 - UI.safeR, 20, 54, 54, null, 'blue', () => { S.paused = true; }, { icon: 'pause', iconSize: 22, r: 27 }); UI.button(W - 150 - UI.safeR, 20, 54, 54, null, 'fire', openBag, { art: 'basket', iconSize: 44, r: 27 });
        // 鱼王：现身提示与限时倒计时共用顶部同一块面板；遛鱼时让位给体力条，不叠加
        if (S.kingEvent && !S.fight) {
          const E = S.kingEvent, kw = 380, kx = W / 2 - kw / 2, ky = 84, kh = 64;
          let b = S.kingBanner, ba = 1; if (b) { b.t += dt; if (b.t > 2.8) S.kingBanner = b = null; else ba = Math.min(1, b.t * 5, (2.8 - b.t) * 2.2); }
          const hot = !!b, bc = E.paused ? C.jade : C.fire;
          g.globalAlpha = hot ? ba : 1;
          if (hot) UI.fillRR(kx - 5, ky - 5, kw + 10, kh + 10, 37, 'rgba(11,107,144,.14)');
          UI.fillRR(kx, ky, kw, kh, 32, UI.vgrad(ky, kh, 'rgba(255,255,255,.95)', 'rgba(236,247,253,.93)'), bc, hot ? 2.6 : 1.8);
          UI.text(hot ? '鱼王现身' : '鱼王 · ' + E.f.kname, kx + 20, ky + 20, { size: hot ? SZ.head : SZ.label, weight: '800', ls: hot ? 6 : 2, color: bc });
          UI.text(hot ? E.f.kname : E.paused ? ((S.bite && S.bite.f === E.f) ? '咬钩 · 暂停' : '暂停') : (Math.ceil(E.t) + 's'), kx + kw - 20, ky + 20, { size: SZ.label, weight: '800', align: 'right', color: hot ? C.text : E.paused ? C.jade : C.text });
          UI.lineBar(kx + 20, ky + 42, kw - 40, clamp(E.t / E.total), { h: 16, jade: E.paused });
          g.globalAlpha = 1;
        }
        // joystick
        const ctl = S.state === 'fishing' || S.state === 'bite' || S.state === 'fight'; g.globalAlpha = ctl ? 1 : .45; g.beginPath(); g.arc(JC.x, JC.y, JC.r, 0, 6.3); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); g.strokeStyle = 'rgba(16,50,74,.45)'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.arc(JC.x, JC.y, JC.r * .55, 0, 6.3); g.strokeStyle = 'rgba(16,50,74,.22)'; g.lineWidth = 1.6; g.stroke();
        for (const [ax, ay] of JOY_DIRS) { g.beginPath(); g.moveTo(JC.x + ax * (JC.r - 16) - ay * 7 - ax * 0, JC.y + ay * (JC.r - 16) + ax * 7); g.lineTo(JC.x + ax * (JC.r - 6), JC.y + ay * (JC.r - 6)); g.lineTo(JC.x + ax * (JC.r - 16) + ay * 7, JC.y + ay * (JC.r - 16) - ax * 7); g.fillStyle = 'rgba(16,50,74,.6)'; g.fill(); }
        // 摇杆帽：立体感用「偏移的半透明色块」代替阴影模糊（HUD 每帧重绘，阴影模糊是真机上最贵的 Canvas2D 操作）
        const kx = JC.x + joy.x * JC.r * .7, ky2 = JC.y + joy.y * JC.r * .7; g.beginPath(); g.arc(kx, ky2 + 4, 30, 0, 6.3); g.fillStyle = 'rgba(20,60,90,.2)'; g.fill(); g.beginPath(); g.arc(kx, ky2, 30, 0, 6.3); g.fillStyle = ctl ? UI.vgrad(ky2 - 30, 60, '#cdedff', '#57b9dd') : UI.vgrad(ky2 - 30, 60, 'rgba(255,255,255,.95)', 'rgba(255,255,255,.7)'); g.fill(); g.lineWidth = 3; g.strokeStyle = C.text; g.beginPath(); g.arc(kx, ky2, 30, 0, 6.3); g.stroke(); g.globalAlpha = 1;
        UI.region(JC.x - JC.r - 30, JC.y - JC.r - 30, JC.r * 2 + 60, JC.r * 2 + 60, { down: (x, y) => setJoy(x, y), move: (x, y) => setJoy(x, y), up: () => { joy.x = joy.y = 0; S.stick.x = S.stick.y = 0; } });
        // depth slider
        const sx = W - 70, y0 = H - 350, y1 = H - 96, dmin = SC.dmin, dmax = SC.dmax, u = (S.depth - dmin) / (dmax - dmin), kyy = lerp(y0, y1, u); g.globalAlpha = ctl || S.state === 'idle' ? 1 : .5;
        UI.fillRR(sx - 20, y0 - 26, 40, y1 - y0 + 52, 20, 'rgba(255,255,255,.7)', C.lineHi, 2.2); for (let i = 0; i <= 6; i++) { const yy = lerp(y0, y1, i / 6); g.fillStyle = 'rgba(16,50,74,.45)'; g.fillRect(sx - 10, yy, i % 2 ? 7 : 14, 2); }
        g.fillStyle = UI.vgrad(y0, ky2 > 0 ? kyy - y0 : 1, C.sky, 'rgba(23,135,201,.35)'); UI.rr(sx - 4, y0 - 4, 8, kyy - y0 + 4, 4); g.fill();
        // 滑块同样用偏移色块代替阴影模糊
        g.beginPath(); g.arc(sx, kyy + 3, 18, 0, 6.3); g.fillStyle = 'rgba(20,60,90,.2)'; g.fill(); g.beginPath(); g.arc(sx, kyy, 18, 0, 6.3); g.fillStyle = UI.vgrad(kyy - 18, 36, '#cdedff', '#57b9dd'); g.fill(); g.lineWidth = 3; g.strokeStyle = C.text; g.beginPath(); g.arc(sx, kyy, 18, 0, 6.3); g.stroke();
        UI.text(`${S.depth.toFixed(1)}m`, sx - 32, kyy, { size: SZ.body, align: 'right', weight: '800', color: C.text, stroke: 'rgba(255,255,255,.92)', sw: 5 }); UI.icon('hook', sx, y0 - 50, 30, C.text); if (S.known) { const ku = (S.known.d - dmin) / (dmax - dmin), ky = lerp(y0, y1, clamp(ku)); g.fillStyle = C.sky; g.fillRect(sx - 26, ky - 1.5, 52, 3); UI.text('底', sx + 34, ky, { size: SZ.cap, weight: '700', color: C.sky, stroke: 'rgba(255,255,255,.92)', sw: 4 }); } g.globalAlpha = 1;
        UI.region(sx - 40, y0 - 30, 80, y1 - y0 + 60, { down: (x, y) => setDepth(y, y0, y1, dmin, dmax), move: (x, y) => setDepth(y, y0, y1, dmin, dmax) });
        // action button + equipped-bait chip (tap to change bait)
        const fight = S.state === 'fight', lab = S.state === 'idle' ? '甩 杆' : S.state === 'bite' ? '提 竿' : S.state === 'fishing' ? '收 线' : '···', hot = S.state === 'bite' && S.bite.stage === 'main' && (DF().assist || S.fx.glasses > 0);
        if (fight) { const F = S.fight, held = F.reel; UI.fillRR(W - 300, H - 148, 134, 134, 67, held ? UI.vgrad(H - 148, 134, '#d9f5ff', '#4aacd2') : 'rgba(255,255,255,.85)', held ? 'rgba(255,255,255,.55)' : C.lineHi, 2.2); UI.text('摇 轮', W - 233, H - 81, { size: SZ.head, align: 'center', weight: '800', ls: 4, color: held ? '#06303f' : C.text }); UI.region(W - 310, H - 158, 154, 154, { down: () => { F.reel = true; }, up: () => { F.reel = false; } }); }
        else UI.button(W - 300, H - 148, 134, 134, lab, 'blue', () => { if (S.state === 'idle') cast(); else pull(); }, { r: 67, size: SZ.head, ls: 4 });
        if (hot) { const f = 1 - (S.bite.t - S.bite.probe) / S.bite.main; g.beginPath(); g.arc(W - 233, H - 81, 78, -Math.PI / 2, -Math.PI / 2 + Math.max(0, f) * 6.283); g.strokeStyle = C.fire; g.lineWidth = 4; g.stroke(); }
        // 钓具坞：圆形槽位显示当前选中的一次性钓具（写实 3D 插图），上方小三角展开已拥有的钓具列表
        { const owned = ownedGear(), sel = selGear(), cx0 = W - 536, cy0 = H - 92, r0 = 42, can = sel && canUse(sel.id);
          g.beginPath(); g.arc(cx0, cy0, r0, 0, 6.3); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill(); g.lineWidth = 2.4; g.strokeStyle = sel ? (can ? C.fire : C.lineHi) : C.line; g.stroke();
          if (sel) { g.globalAlpha = can ? 1 : .45; UI.ill(GEAR_ILL[sel.id], cx0 - 35, cy0 - 35, 70, 70); g.globalAlpha = 1; UI.fillRR(cx0 + 8, cy0 + 14, 40, 24, 12, 'rgba(255,255,255,.92)', C.fire, 1.4); UI.text('×' + Save.d.items[sel.id], cx0 + 28, cy0 + 27, { size: SZ.cap, align: 'center', weight: '700', color: C.fire }); UI.region(cx0 - r0, cy0 - r0, r0 * 2, r0 * 2, { tap: () => useGear(sel.id) }); }
          else UI.text('无道具', cx0, cy0, { size: SZ.cap, align: 'center', color: C.faint, weight: '600' });
          const ty0 = cy0 - r0 - 16; g.beginPath(); g.moveTo(cx0 - 11, ty0 + 6); g.lineTo(cx0 + 11, ty0 + 6); g.lineTo(cx0, ty0 - 7); g.closePath(); g.fillStyle = S.gearOpen ? C.fire : 'rgba(16,50,74,.7)'; g.fill(); UI.region(cx0 - 26, ty0 - 16, 52, 34, { tap: () => { S.gearOpen = !S.gearOpen; } });
          if (S.gearOpen) { const n = Math.max(1, owned.length), pw = Math.max(240, 24 + n * GEAR_STEP), px = Math.max(20, cx0 + 40 - pw), py = ty0 - 162; UI.panel(px, py, pw, 146, { r: 22 });
            if (!owned.length) UI.text('商城可购买钓具', px + pw / 2, py + 73, { size: SZ.label, align: 'center', color: C.dim, weight: '500' });
            UI.region(px, py, pw, 146, {});
            owned.forEach((it, i) => { const ix = px + 12 + i * GEAR_STEP, on = sel && sel.id === it.id; UI.card(ix, py + 12, GEAR_TILE_W, GEAR_TILE_H, on, 16); UI.ill(GEAR_ILL[it.id], ix + 9, py + 16, 88, 88); UI.text(it.name, ix + GEAR_TILE_W / 2, py + 113, { size: SZ.cap, align: 'center', weight: '600' }); UI.fillRR(ix + 64, py + 15, 36, 22, 11, 'rgba(255,255,255,.92)'); UI.text('×' + Save.d.items[it.id], ix + 95, py + 27, { size: SZ.cap, align: 'right', weight: '700', color: C.fire }); UI.region(ix, py + 12, GEAR_TILE_W, GEAR_TILE_H, { tap: () => { S.gear = it.id; S.gearOpen = false; } }); }); }
          // 生效中的道具徽标（顺序固定，不每帧新建数组）
          for (let i = 0; i < FX_ORDER.length; i++) { const id = FX_ORDER[i], t = S.fx[id]; if (!(t > 0) && !S.buff[id]) continue; const bx = cx0 - r0 - 18 - (i + 1) * 96 + 8; UI.fillRR(bx, cy0 - 17, 88, 34, 17, 'rgba(255,255,255,.85)', 'rgba(23,135,201,.55)', 1.4); UI.text(FX_LABEL[id] + (t > 0 ? ' ' + Math.ceil(t) : ''), bx + 44, cy0, { size: SZ.cap, align: 'center', weight: '600', color: C.dim }); } }
        if (S.fx.baro > 0) { const wi = WEATHER[S.nextWx] || WEATHER.sunny; UI.fillRR(150, 200, 118, 44, 22, 'rgba(255,255,255,.85)', 'rgba(23,135,201,.6)', 1.6); UI.icon(wi.icon, 178, 222, 24, C.sky); UI.text(Math.ceil(Math.max(0, S.wxT)) + 's', 214, 222, { size: SZ.label, weight: '600', color: C.text, ink: true }); }
        if (S.fx.sonar > 0) { const sx0 = 112, sy0 = 350, sr = 92, R0 = 10; g.save(); g.beginPath(); g.arc(sx0, sy0, sr, 0, 6.3); g.clip(); g.fillStyle = 'rgba(236,247,253,.94)'; g.fillRect(sx0 - sr, sy0 - sr, sr * 2, sr * 2); g.strokeStyle = 'rgba(23,135,201,.24)'; g.lineWidth = 1; for (const k of SONAR_RINGS) { g.beginPath(); g.arc(sx0, sy0, sr * k, 0, 6.3); g.stroke(); } g.beginPath(); g.moveTo(sx0 - sr, sy0); g.lineTo(sx0 + sr, sy0); g.moveTo(sx0, sy0 - sr); g.lineTo(sx0, sy0 + sr); g.stroke();
          const sw = S.t * 2.2 % 6.283; g.fillStyle = 'rgba(23,135,201,.18)'; g.beginPath(); g.moveTo(sx0, sy0); g.arc(sx0, sy0, sr, sw - .6, sw); g.closePath(); g.fill();
          // 鱼点：鱼王珊瑚红、咬钩层渔火、其余水色
          for (const f of S.fish) { const dx = (f.x - S.bob.x) / R0 * sr, dz = (f.z - S.bob.z) / R0 * sr; if (Math.hypot(dx, dz) > sr - 4) continue; const hit = Math.abs(fy(f) - S.depth) < .5, rr = 3 + f.len * 2.2; g.fillStyle = f.king ? C.coral : hit ? C.fire : C.sky; g.beginPath(); g.arc(sx0 + dx, sy0 + dz, rr, 0, 6.3); g.fill(); if (f.king) { g.strokeStyle = C.coral; g.lineWidth = 1.5; g.beginPath(); g.arc(sx0 + dx, sy0 + dz, rr + 4, 0, 6.3); g.stroke(); } }
          g.fillStyle = C.text; g.beginPath(); g.arc(sx0, sy0, 3, 0, 6.3); g.fill(); g.restore(); g.beginPath(); g.arc(sx0, sy0, sr, 0, 6.3); g.strokeStyle = 'rgba(23,135,201,.8)'; g.lineWidth = 2.4; g.stroke(); UI.text(`水深 ${wd(S.bob.x, S.bob.z).toFixed(1)}m`, sx0, sy0 + sr + 18, { size: SZ.cap, align: 'center', weight: '600', color: C.sky, stroke: 'rgba(255,255,255,.95)', sw: 4 }); }
        if (S.state === 'fishing') { const pr = !!S.probe, kn = !!S.known; UI.fillRR(W - 448, H - 148, 134, 54, 27, 'rgba(255,255,255,.88)', pr ? C.line : C.sky, 1.8); UI.text(pr ? '探底中' : kn ? '已探底' : '探 底', W - 381, H - 120, { size: SZ.body, align: 'center', weight: '700', ls: 3, color: pr ? C.faint : C.sky }); UI.region(W - 448, H - 148, 134, 54, { tap: () => { if (!S.probe) { S.probe = { t: 0 }; if (typeof Tutorial !== 'undefined') Tutorial.event('B', 'probe'); } } }); }
        // 鱼情胶囊：水温、气压、咬口星级
        { const st = clamp(Math.round((S.mood - .4) / .28), 1, 5); UI.fillRR(20, 150, 264, 40, 20, 'rgba(255,255,255,.8)', C.line, 1.4); UI.text(`${Math.round(S.temp)}°C  ${Math.round(S.pres)}hPa`, 34, 171, { size: SZ.cap, weight: '600', color: C.dim }); for (let i = 0; i < 5; i++) UI.icon('star', 190 + i * 17, 171, 15, i < st ? C.fire : 'rgba(16,50,74,.2)'); }
        // 调漂入口（仅在抛竿间隙可点）
        if (S.state === 'idle') { const tune = Save.d.tune, tn = tuneMode().n; UI.fillRR(20, 200, 120, 44, 22, 'rgba(255,255,255,.85)', C.sky, 1.6); UI.text(tune ? tn : '调 漂', 80, 222, { size: SZ.label, align: 'center', weight: '700', ls: tune ? 2 : 4, color: C.sky }); UI.region(20, 200, 120, 44, { tap: () => Game.open('tune') }); }
        if (fight) { const F = S.fight, bw = 420, bx2 = W / 2 - bw / 2, by2 = H - 200;
          // 遛鱼方向提示：摇杆往鱼冲的反向/顺向拉（counter = joy.x × F.dir）
          if (F.beh !== 'rest') { const hint = F.dir > 0 ? '→ 顺着鱼拉' : '← 顺着鱼拉'; UI.text(hint, JC.x, JC.y - JC.r - 12, { size: SZ.label, align: 'center', weight: '800', color: C.fire, stroke: 'rgba(255,255,255,.95)', sw: 5 }); } UI.fillRR(bx2, by2, bw, 22, 11, 'rgba(255,255,255,.85)', C.lineHi, 1.6); g.fillStyle = 'rgba(15,168,140,.28)'; g.fillRect(bx2 + bw * .34, by2 + 3, bw * .4, 16); g.fillStyle = 'rgba(224,75,61,.38)'; g.fillRect(bx2 + bw * .9, by2 + 3, bw * .1 - 4, 16); const mk = bx2 + 6 + (bw - 12) * clamp(F.tension); g.fillStyle = F.tension > .74 ? C.coral : C.fire; g.fillRect(mk - 3, by2 - 4, 6, 30);
          // 张力是「分区量表」（安全区 + 断线区 + 游标），不是进度条，保留自绘；鱼的体力是进度条，统一走鱼线进度条
          UI.lineBar(W / 2 - 180, 96, 360, clamp(F.stam / F.stamMax), { jade: true, h: 22 }); UI.text(`${F.dist.toFixed(1)} m`, W / 2 + 196, 107, { size: SZ.label, weight: '700', color: C.text, stroke: 'rgba(255,255,255,.92)', sw: 4 });
          if (F.stages > 1) { UI.text(F.f.kname + '  ' + '●'.repeat(F.stage) + '○'.repeat(F.stages - F.stage), W / 2, 78, { size: SZ.label, align: 'center', weight: '700', ls: 2, color: C.fire, stroke: 'rgba(255,255,255,.92)', sw: 4 }); } }
        if (S.judge) { const j = S.judge, a = Math.min(1, (1.8 - j.t) * 2.5, j.t * 8 + .2); g.globalAlpha = a; UI.text(j.text, W / 2, 230 - Math.min(12, j.t * 10), { size: SZ.display, align: 'center', weight: '700', ls: 6, color: j.tone === 'bad' ? C.coral : j.tone === 'good' ? C.fire : C.text, stroke: 'rgba(255,255,255,.95)', sw: 8 }); g.globalAlpha = 1; }
        // 鱼饵胶囊（点击进仓库换饵）：具象物件用写实 3D 插图
        const bt = Save.bait(), left = Save.baitLeft(), bx = W - 300, by = H - 216; UI.fillRR(bx, by, 134, 54, 27, 'rgba(255,255,255,.85)', left > 0 ? C.fire : C.lineHi, 2); UI.ill('bait', bx + 6, by + 5, 44, 44);
        if (bt) UI.text('×' + left, bx + 58, by + 27, { size: SZ.head, weight: '800', color: left > 0 ? C.text : C.coral, stroke: 'rgba(255,255,255,.92)', sw: 5, ink: true }); else UI.text('无饵', bx + 60, by + 27, { size: SZ.head, weight: '800', color: C.coral, stroke: 'rgba(255,255,255,.92)', sw: 5, ink: true });
        UI.region(bx, by, 134, 54, { tap: () => { Screens.WH.tab = 3; openBag(); } });
        if (S.banner) { S.banner.t += dt; const b = S.banner; if (b.t > 3.6) S.banner = null; else if (b.junk && b.t > 1.3) { const a = Math.min(1, (b.t - 1.3) * 4, (3.6 - b.t) * 2), x = W / 2 - 240, y = 160, j = b.junk; g.globalAlpha = a; UI.panel(x, y, 480, 124, { r: 24 }); UI.text('钓到了…', x + 28, y + 30, { size: SZ.cap, color: C.dim, weight: '600', ls: 3 }); UI.text(j.name, x + 28, y + 64, { size: SZ.title, weight: '700' }); UI.text(j.note, x + 28, y + 98, { size: SZ.cap, color: C.dim, weight: '500' }); let rx = x + 236; if (j.coins) { UI.art('coin', rx + 14, y + 58, 28); UI.text('+' + j.coins, rx + 34, y + 58, { size: SZ.label, color: C.fire, weight: '700', ink: true }); rx += 84; } if (j.gems) { UI.art('gem', rx + 14, y + 58, 28); UI.text('+' + j.gems, rx + 34, y + 58, { size: SZ.label, color: C.fire, weight: '700', ink: true }); rx += 64; } if (j.item) UI.ill(GEAR_ILL[j.item], rx, y + 40, 36, 36); if (!j.coins && !j.gems) UI.text('没什么用', x + 452, y + 59, { size: SZ.cap, color: C.dim, weight: '600', align: 'right' }); g.globalAlpha = 1; } else if (b.junk) { } else if (b.t > 1.3) { const a = Math.min(1, (b.t - 1.3) * 4, (3.6 - b.t) * 2), x = W / 2 - 240, y = 160; g.globalAlpha = a; UI.panel(x, y, 480, 124, { r: 24 }); UI.image(Fish3D.thumb(Game.renderer, b.sp.id, 192), x + 12, y + 22, 160, 80); UI.text(b.sp.name, x + 186, y + 36, { size: SZ.head, weight: '800' }); UI.text(`${b.kg} kg`, x + 186, y + 70, { size: SZ.label, color: C.dim, weight: '700' }); UI.text(Quests.QNAMES[b.ql], x + 290, y + 70, { size: SZ.cap, color: Quests.QCOL[b.ql], weight: '700', ls: 2 }); if (b.king) UI.text('鱼王 · ' + b.king, x + 186, y + 98, { size: SZ.cap, color: C.fire, weight: '700', ls: 2 }); UI.text(Data.RARITY[b.sp.rarity].name, x + 452, y + 36, { size: SZ.cap, color: C.fire, weight: '800', ls: 3, align: 'right' }); UI.art('coin', x + 350, y + 74, 28); UI.text(String(b.sp.price), x + 370, y + 74, { size: SZ.body, color: C.fire, weight: '800', ink: true }); g.globalAlpha = 1; } }
        if (S.state === 'over') UI.text('TIME UP', W / 2, 300, { size: SZ.display, weight: '800', align: 'center', ls: 8, color: C.fire, stroke: 'rgba(255,255,255,.95)', sw: 10 });
        if (S.paused) { g.fillStyle = 'rgba(198,226,242,.72)'; g.fillRect(0, 0, W, H); UI.block(); UI.panel(W / 2 - 240, 180, 480, 320, { r: 30 }); UI.ribbon(W / 2, 104, '已暂停'); UI.button(W / 2 - 170, 262, 340, 62, '继续', 'fire', () => { S.paused = false; }, { size: SZ.head, ls: 8 }); UI.button(W / 2 - 170, 354, 340, 62, '结束并结算', 'blue', () => { S.paused = false; S.state = 'done'; finishB(); Game.endRun(); }, { size: SZ.body, ls: 4 }); }
      }
    };    function setJoy(x, y) { let dx = (x - JC.x) / JC.r, dy = (y - JC.y) / JC.r; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy.x = dx; joy.y = dy; if (S.state === 'fishing' || S.state === 'bite') { S.stick.x = dx; S.stick.y = dy; } }
    function setDepth(y, y0, y1, dmin, dmax) { if (S.state === 'reeling' || S.state === 'casting' || S.state === 'fight' || S.state === 'bite') return; S.depthT = lerp(dmin, dmax, clamp((y - y0) / (y1 - y0))); if (typeof Tutorial !== 'undefined') Tutorial.event('B', 'depth'); }
    function resize(w, h) { camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.tan(30 * Math.PI / 180) * Math.max(1, (16 / 9) / (w / h))) * 180 / Math.PI; camera.updateProjectionMatrix(); }
    const api = { scene, camera, enter, exit, update, draw: hud.draw, resize, exposure: 1.1, bloom: .4, S, cast, pull, useGear, modalDt: true,
      pointer(kind) { if (kind === 'down' && S.state === 'bite' && !S.paused) pull(); } };
    resize(1600, 900);
    return api;
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.ModeB = ModeB;
