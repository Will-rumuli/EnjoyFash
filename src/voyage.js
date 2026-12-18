'use strict';

const Voyage = (() => {
  const world = VoyageWorld, { clamp, sm } = PG;
  const upgrades = {
    hold: { name: '扩充货舱', desc: '再装 12 件', cost: 175 },
    engine: { name: '更换主机', desc: '极速 +4 米/秒', cost: 240 },
    keel: { name: '加固龙骨', desc: '降低海损', cost: 310 }
  };
  const rig = port => ({ x: port.berth.x, z: port.berth.z, yaw: world.angle(Math.PI / 2 - port.face + .03) });
  function strand(profile) {
    const haven = world.haven, entry = haven.beach;
    profile.ship = { ...haven.skiff }; profile.beached = true;
    profile.foot = { x: entry.x, z: entry.z, entry, island: haven.id, yaw: haven.view };
  }
  function fresh() {
    const profile = { version: 2, revision: 0, clock: 236, lastPort: null, introSeen: false, vessel: 'skiff', ownsCutter: false,
      camp: false, gathered: {}, journal: false, leaf: 0, coins: 0, hull: 66, drydock: 100, hold: 0, engine: 0, keel: 0, cargo: {}, book: {}, notes: [], ports: [],
      waters: [world.areaAt(world.haven.beach).id], wrecks: 0, sailed: 0, nextNet: 0, mark: null, steady: false };
    strand(profile); return profile;
  }
  function restore(data) {
    if (!data || ![1, 2].includes(data.version) || !Number.isSafeInteger(data.revision) || !Number.isFinite(data.clock)) return null;
    const profile = fresh();
    const validPoint = point => point && Number.isFinite(point.x) && Number.isFinite(point.z) && world.inside(point);
    const number = (value, fallback, limit) => Number.isFinite(value) ? clamp(value, 0, limit) : fallback;
    const unique = (list, ids) => Array.isArray(list) ? ids.filter(id => list.includes(id)) : [];
    for (const key of Object.keys(upgrades)) profile[key] = Math.floor(number(data[key], 0, 3));
    profile.revision = Math.floor(number(data.revision, 0, 1e12));
    profile.steady = data.steady === true;
    profile.clock = number(data.clock, 247, 1e9);
    profile.introSeen = data.version === 1 || data.introSeen === true;
    profile.ownsCutter = data.version === 1 || data.ownsCutter === true;
    profile.vessel = profile.ownsCutter && data.vessel !== 'skiff' ? 'cutter' : 'skiff';
    profile.camp = data.camp === true; profile.journal = data.journal === true;
    profile.leaf = Math.floor(number(data.leaf, 0, world.diary.length - 1));
    for (const find of world.haven.finds) {
      const next = number(data.gathered && data.gathered[find.index], 0, profile.clock + world.day);
      if (next > profile.clock) profile.gathered[find.index] = next;
    }
    profile.nextNet = number(data.nextNet, 0, profile.clock + 10);
    profile.wrecks = Math.floor(number(data.wrecks, 0, 1e8));
    profile.coins = Math.floor(number(data.coins, 90, 1e12));
    profile.sailed = number(data.sailed, 0, 1e12);
    profile.hull = Math.max(.01, number(data.hull, 100, 100));
    profile.drydock = Math.max(.01, number(data.drydock, 100, 100));
    const portIds = world.ports.map(port => port.id);
    profile.ports = unique(data.ports, portIds);
    profile.notes = unique(data.notes, portIds);
    profile.waters = unique(data.waters, world.areas.map(area => area.id));
    if (portIds.includes(data.lastPort)) profile.lastPort = data.lastPort;
    for (const id of Object.keys(world.items)) {
      const amount = Math.floor(number(data.cargo && data.cargo[id], 0, world.capacity(profile) - world.count(profile.cargo)));
      if (amount) profile.cargo[id] = amount;
      const caught = Math.floor(number(data.book && data.book[id], 0, 1e9));
      if (caught && world.fish[id]) profile.book[id] = caught;
    }
    if (validPoint(data.mark)) profile.mark = { x: data.mark.x, z: data.mark.z };
    if (data.beached === true && profile.vessel === 'skiff') {
      const foot = data.foot;
      if (foot && foot.island === world.haven.id && validPoint(foot) && world.walkable(world.haven, foot)) {
        profile.foot.x = foot.x; profile.foot.z = foot.z;
        if (Number.isFinite(foot.yaw)) profile.foot.yaw = world.angle(foot.yaw);
      }
    } else if (validPoint(data.ship) && world.navigable(data.ship)) {
      profile.foot = null; profile.beached = false;
      profile.ship = { x: data.ship.x, z: data.ship.z, yaw: Number.isFinite(data.ship.yaw) ? world.angle(data.ship.yaw) : 0 };
      const foot = data.foot, land = foot && world.byId[foot.island];
      if (land && validPoint(foot.entry) && world.distance(foot.entry, profile.ship) < 48) {
        const landing = world.landing(profile.ship);
        const entry = world.walkable(land, foot.entry) ? foot.entry : landing && landing.land === land && landing.foot;
        const place = validPoint(foot) && world.walkable(land, foot) ? foot : entry;
        if (entry) profile.foot = { island: land.id, x: place.x, z: place.z, yaw: Number.isFinite(foot.yaw) ? world.angle(foot.yaw) : 0,
          entry: { x: entry.x, z: entry.z } };
      }
    } else if (profile.lastPort || profile.ownsCutter) {
      profile.beached = false; profile.foot = null; profile.ship = rig(world.byId[profile.lastPort] || world.home);
    }
    return profile;
  }
  function create() {
    const view = VoyageScene.create();
    let slot, elapsed = 0, footstep = 0, lastReel = 0, knock = 0;
    let stickId = null, lookId = null, lookX = 0, lookY = 0, cssScale = 1;
    const pending = Object.create(null);
    function readSlot(name) {
      const copies = [pending[name], restore(Platform.load(name + '.0', null)), restore(Platform.load(name + '.1', null))].filter(Boolean);
      return copies.length ? copies.reduce((best, copy) => copy.revision > best.revision ? copy : best) : null;
    }
    const mode = {
      scene: view.scene, camera: view.camera, exposure: .87, bloom: .32, sat: 1.04,
      active: false, generation: 0, upgrades, cutterCost: 360, stick: { x: 0, y: 0 },
      get frozen() { return !!this.panel; },
      get pos() { return this.profile.foot || this.profile.ship; },
      get land() { return this.profile.foot ? world.byId[this.profile.foot.island] : null; },
      get yaw() { return world.angle(this.pos.yaw + this.look); },
      get room() { return world.capacity(this.profile) - world.count(this.profile.cargo); },
      get rowing() { return this.profile.vessel === 'skiff'; },
      get shop() { return this.land && this.land.port && world.distance(this.pos, this.land.market) < 12.6 ? this.land : null; },
      get shipyard() { return this.land && this.land.port && world.distance(this.pos, this.land.yard) < 5.8 ? this.land : null; },
      get nearBoat() {
        if (!this.land) return false;
        if (this.profile.beached) return world.distance(this.pos, this.profile.ship) < 8.4;
        return world.distance(this.pos, this.pos.entry) < 13 || (!!this.land.port && world.distance(this.pos, this.land.dock) < 8 && world.portAt(this.profile.ship, 26) === this.land);
      },
      get nearSite() { return this.land && this.land.site && world.distance(this.pos, this.land.site) < 6; },
      enter() {
        const identity = Save.current() === 'account' ? 'player.' + Save.accountUuid() : 'guest';
        const current = 'canghai.v2.' + identity;
        const previous = readSlot(current + '.classic') || readSlot('voyage.v1.' + identity);
        this.selector = current + '.old'; this.hasClassic = !!previous;
        this.classic = this.hasClassic && Platform.load(this.selector, false) === true;
        slot = current + (this.classic ? '.classic' : '');
        const saved = this.classic ? previous : readSlot(slot);
        this.profile = saved || fresh(); this.waking = 0;
        this.openingQuiet = false;
        this.active = true; this.panel = null; this.page = 0; this.error = false; this.wreck = null; this.notice = null;
        this.gear = null; this.prize = null; this.flash = 0; this.steps = 0; this.hurt = 0; this.speed = 0; this.helm = false;
        this.cruise = false; this.look = 0; this.pitch = this.profile.beached ? -.22 : this.land ? -.073 : this.rowing ? -.21 : -.115; this.chosen = null;
        elapsed = 0; footstep = 0; knock = 0; lastReel = 0;
        UI.resetInput(); this.clearHands(); this.updateLocation();
        const screen = Platform.screen(); this.resize(screen.w, screen.h);
        Sfx.scene('voyage'); view.update(this, 0, true);
        if (!saved || pending[slot]) this.save();
        if (!this.profile.introSeen) this.playOpening();
      },
      switchJourney() {
        if (this.panel !== 'pause' || !this.hasClassic) return;
        this.save();
        if (this.error || !Platform.save(this.selector, !this.classic)) { this.error = true; return; }
        this.enter(); UI.dirty();
      },
      playOpening() {
        if (!this.active || this.movie) return;
        const replay = this.panel === 'pause';
        this.openingQuiet = false;
        this.open('opening'); Sfx.mix({ w: 0, wi: 0, r: 0, drive: 0, night: 0 });
        this.movie = Platform.playOpening(Save.d.sound !== false, result => {
          this.movie = null;
          if (!this.active || this.panel !== 'opening') return;
          this.profile.introSeen = true;
          if (!replay && this.profile.beached && result === 'ended' && !this.profile.steady) this.waking = 2.25;
          UI.resetInput(); this.open(replay ? 'pause' : null);
          if (result === 'error') this.tell('片头暂不可用，可在暂停页重看', 4, true);
          if (!replay) this.save();
          view.update(this, 0, true); UI.dirty();
        }, () => { this.openingQuiet = true; UI.dirty(); });
      },
      save() {
        if (!this.active) return;
        const profile = this.profile;
        profile.revision++; elapsed = 0;
        this.error = !Platform.save(slot + '.' + (profile.revision % 2), profile);
        if (this.error) { pending[slot] = profile; profile.revision--; }
        else delete pending[slot];
      },
      exit() {
        if (this.movie) { this.movie.stop(); this.movie = null; }
        if (this.panel !== 'pause' || this.error) this.save();
        UI.resetInput(); this.clearHands(); this.active = false; this.gear = null; this.panel = null;
        Sfx.scene('menu'); Sfx.mix({ w: 1, r: 0, wi: .04, night: 0, drive: 0 });
      },
      resize(width, height) {
        if (this.movie) this.movie.resize();
        this.camera.aspect = width / height; this.camera.updateProjectionMatrix(); cssScale = UI.W / width;
        this.clearHands();
      },
      draw() { VoyageUI.draw(this); },
      clearHands() {
        this.generation++; stickId = null; lookId = null; this.reeling = false;
        this.stick.x = 0; this.stick.y = 0;
      },
      pointer(type, id, screenX, screenY) {
        if (!this.active || this.panel || Game.modal) return;
        const pointX = screenX * cssScale, pointY = screenY * cssScale;
        if (type === 'up') {
          if (id === stickId) { stickId = null; this.stick.x = 0; this.stick.y = 0; }
          if (id === lookId) lookId = null;
          return;
        }
        const pad = VoyageUI.pad();
        if (type === 'down') {
          if (this.gear) return;
          this.waking = 0;
          if (Math.hypot(pointX - pad.x, pointY - pad.y) <= pad.radius + 35 && stickId === null) stickId = id;
          else if (lookId === null) { lookId = id; lookX = pointX; lookY = pointY; }
        }
        if (id === stickId) {
          const deltaX = pointX - pad.x, deltaY = pad.y - pointY, length = Math.hypot(deltaX, deltaY);
          const strength = clamp((length - 9) / (pad.radius - 16)) / Math.max(length, .001);
          this.stick.x = deltaX * strength; this.stick.y = deltaY * strength;
          if (!this.land && !this.helm && length > 23) { this.helm = true; this.cruise = false; this.look = 0; }
          if (this.stick.y < -.25) this.cruise = false;
        } else if (id === lookId) {
          const turn = (pointX - lookX) * .0047;
          if (this.land) this.pos.yaw = world.angle(this.pos.yaw + turn);
          else this.look = world.angle(this.look + turn);
          this.pitch = clamp(this.pitch - (pointY - lookY) * .00355, -1.15, .97);
          lookX = pointX; lookY = pointY;
        }
      },
      tell(text, time = 3.2, warning = false) { this.notice = { text, time, warning }; },
      open(panel) {
        if (!this.active || this.movie || (panel === 'market' && !this.shop) || (panel === 'yard' && !this.shipyard && !this.shop)) return;
        this.clearHands(); this.panel = panel; this.page = 0;
        if (panel) Sfx.mix({ drive: 0 });
        if (panel === 'chart') this.chosen = this.profile.mark || this.pos;
        if (panel === 'pause') this.save();
        UI.dirty();
      },
      pin(point) {
        if (point && !world.inside(point)) return;
        this.profile.mark = point && { x: point.x, z: point.z };
        this.save(); this.open(null);
      },
      updateLocation() {
        this.area = world.areaAt(this.pos); this.weather = world.climate(this.profile.clock, this.area, this.pos);
        this.risk = this.land ? 0 : this.weather.damage;
        this.landing = !this.land && !this.gear ? world.landing(this.pos) : null;
        this.school = !this.land && world.schoolAt(this.pos);
        this.find = world.findAt(this.profile);
      },
      toggleHelm() {
        if (this.land || this.gear || this.panel) return;
        this.clearHands(); this.helm = !this.helm; this.cruise = this.helm; this.speed = 0;
        if (this.helm) { this.look = 0; this.pitch = this.rowing ? -.21 : -.115; }
        else this.save();
      },
      goAshore() {
        if (this.land || this.gear || this.panel) return;
        const site = world.landing(this.pos);
        if (!site) return;
        this.helm = false; this.cruise = false; this.speed = 0; this.look = 0; this.pitch = -.055;
        this.profile.foot = { x: site.foot.x, z: site.foot.z, yaw: site.yaw, entry: site.foot, island: site.land.id };
        if (site.port && this.profile.mark && world.portAt(this.profile.mark, 28) === site.land) this.profile.mark = null;
        this.steps = 0; this.prize = null; this.clearHands(); this.updateLocation();
        this.tell(site.port ? site.land.port + '  ·  前方是鱼市' : site.land.name + '  ·  沙滩登陆');
        this.visit(); this.save(); Sfx.play('stepWood');
      },
      visit() {
        const port = this.shop || this.shipyard;
        if (!port || port.id === this.profile.lastPort && this.profile.ports.includes(port.id)) return;
        this.profile.lastPort = port.id;
        if (!this.profile.ports.includes(port.id)) { this.profile.ports.push(port.id); this.tell('新港口  ·  ' + port.port); }
        return true;
      },
      board() {
        if (!this.nearBoat || this.panel) return;
        if (this.profile.beached) { this.profile.ship = { ...world.haven.launch }; this.profile.beached = false; }
        this.waking = 0; this.profile.foot = null; this.look = 0; this.pitch = this.rowing ? -.21 : -.115; this.steps = 0;
        if (!world.navigable(world.ahead(this.pos, this.pos.yaw, 10))) this.pos.yaw = world.angle(this.pos.yaw + Math.PI);
        this.clearHands(); this.updateLocation(); this.save(); Sfx.play('stepWood');
      },
      backToBeach() {
        if (!this.land || this.panel !== 'pause') return;
        Object.assign(this.pos, this.pos.entry); this.pos.yaw = world.bearing(this.pos, this.profile.ship);
        this.pitch = -.09; this.open(null); this.updateLocation(); this.save();
      },
      inspect() {
        if (!this.nearSite || this.panel) return;
        if (!this.profile.notes.includes(this.land.id)) { this.profile.notes.push(this.land.id); this.save(); Sfx.play('rare'); }
        this.open('note');
      },
      gather() {
        const profile = this.profile, find = world.findAt(profile);
        if (!find || this.panel) return;
        if (find.id === 'relic') {
          profile.journal = true; profile.leaf = 0;
          Sfx.play('rare'); this.open('diary');
        } else if (find.id === 'camp') {
          if (profile.camp) {
            profile.clock += world.day * .25;
            this.tell('在营地休息了六小时');
          } else {
            if (!this.craft(3)) return;
            profile.camp = true; this.tell('营地搭好了，可以在这里歇脚');
          }
        } else {
          if (!this.room) return this.tell('木舱已满，可在鱼市卖掉物资', 2.7, true);
          const amount = Math.min(this.room, find.amount);
          profile.cargo[find.id] = (profile.cargo[find.id] || 0) + amount;
          profile.gathered[find.index] = profile.clock + world.day;
          this.tell(world.items[find.id][0] + '  ×' + amount); Sfx.play('stepWood');
        }
        this.updateLocation(); this.save(); UI.dirty();
      },
      craft(boards) {
        const cargo = this.profile.cargo;
        if (!(cargo.driftwood >= boards) || !cargo.rope) {
          this.tell('需要船板 ×' + boards + '、麻绳 ×1', 3, true); return false;
        }
        cargo.driftwood -= boards; cargo.rope--;
        if (!cargo.driftwood) delete cargo.driftwood;
        if (!cargo.rope) delete cargo.rope;
        Sfx.play('stepWood'); return true;
      },
      patchHull() {
        if (this.panel || !this.nearBoat || !this.rowing || this.profile.hull >= 100 || !this.craft(2)) return;
        this.profile.hull = Math.min(100, this.profile.hull + 45); this.tell('补好船缝，船况 ' + Math.ceil(this.profile.hull) + '%'); this.save();
      },
      turnPage(delta) {
        if (this.panel !== 'diary' || !this.profile.journal) return;
        this.profile.leaf = clamp(this.profile.leaf + delta, 0, world.diary.length - 1); this.save(); UI.dirty();
      },
      rest() {
        if (this.panel !== 'pause' || this.helm || this.gear || !this.land && !this.weather.shelter) return;
        this.profile.clock += world.day * .25;
        this.updateLocation(); this.open(null); view.update(this, 0, true); this.save();
      },
      sell(id) {
        const port = this.shop;
        if (this.panel !== 'market' || !port) return;
        let profit = 0;
        const cargo = this.profile.cargo;
        for (const key of Object.keys(cargo)) {
          if (id ? key !== id : !world.fish[key]) continue;
          profit += cargo[key] * world.price(port, key); delete cargo[key];
        }
        if (profit) { this.profile.coins += profit; this.save(); Sfx.play('coin'); this.tell('入账 ' + profit + ' 海币'); }
      },
      buy(key) {
        const port = this.shop || this.shipyard, profile = this.profile;
        if (!port || this.panel !== (key === 'goods' ? 'market' : 'yard')) return;
        let cost;
        if (key === 'goods') {
          if (!this.room) return this.tell('货舱已满', 2, true);
          cost = world.goods[port.good][1];
        } else if (key === 'vessel') {
          if (!this.rowing && world.count(profile.cargo) > 12) return this.tell('小木船只能装 12 件，请先卸货', 3, true);
          cost = profile.ownsCutter ? 0 : this.cutterCost;
        } else if (key === 'repair') {
          if (profile.hull >= 100) return;
          cost = Math.ceil(100 - profile.hull);
        } else {
          if (this.rowing || !upgrades[key] || profile[key] >= 3) return;
          cost = upgrades[key].cost * (1 + profile[key]);
        }
        if (profile.coins < cost) return this.tell('还差 ' + (cost - profile.coins) + ' 海币', 2, true);
        profile.coins -= cost;
        if (key === 'goods') profile.cargo[port.good] = (profile.cargo[port.good] || 0) + 1;
        else if (key === 'vessel') {
          profile.ownsCutter = true; profile.vessel = this.rowing ? 'cutter' : 'skiff';
          [profile.hull, profile.drydock] = [profile.drydock, profile.hull];
          profile.ship = rig(port); profile.beached = false; profile.foot.entry = port.entry;
          this.visit(); this.tell((this.rowing ? '旧木船' : '机动渔船') + '已停靠在栈桥旁');
          view.update(this, 0, true);
        }
        else if (key === 'repair') profile.hull = 100;
        else profile[key]++;
        this.save(); Sfx.play('coin');
      },
      walk(dt) {
        const foot = this.pos, land = this.land, sin = Math.sin(foot.yaw), cos = Math.cos(foot.yaw);
        const stride = dt * (3.2 + 2.2 * sm(.65, 1, Math.hypot(this.stick.x, this.stick.y)));
        const stepX = (this.stick.x * cos + this.stick.y * sin) * stride;
        const stepZ = (this.stick.x * sin - this.stick.y * cos) * stride;
        if (stepX === 0 && stepZ === 0) return;
        const fromX = foot.x, fromZ = foot.z, next = { x: foot.x + stepX, z: foot.z };
        if (world.inside(next) && world.walkable(land, next)) foot.x = next.x;
        next.x = foot.x; next.z += stepZ;
        if (world.inside(next) && world.walkable(land, next)) foot.z = next.z;
        this.steps += Math.hypot(foot.x - fromX, foot.z - fromZ);
        if (this.steps - footstep > 1.8 || this.steps < footstep) {
          Sfx.play(world.onPier(land, world.local(land, foot)) ? 'stepWood' : 'stepGravel', { gain: .21 }); footstep = this.steps;
        }
        if (this.visit()) this.save();
      },
      sail(dt) {
        const ship = this.pos, speedMax = this.rowing ? 5.6 : 14 + this.profile.engine * 4;
        const throttle = this.cruise ? Math.max(.82, this.stick.y) : this.stick.y;
        const target = throttle * (throttle < 0 ? this.rowing ? 2.45 : 5.4 : speedMax) * (1 - this.weather.storm * .2);
        this.speed += (target - this.speed) * (1 - Math.exp(-dt * (Math.abs(target) < Math.abs(this.speed) ? 2.4 : 1.1)));
        ship.yaw = world.angle(ship.yaw + this.stick.x * dt * (1.48 - .54 * Math.abs(this.speed) / speedMax));
        const next = world.ahead(ship, ship.yaw, this.speed * dt);
        const drift = this.weather.shelter || Math.abs(this.speed) < 1 ? 0 : dt * (.5 + this.weather.storm);
        next.x += this.area.flow[0] * drift; next.z += this.area.flow[1] * drift;
        if (this.weather.vortex > 0) {
          const pull = world.bearing(ship, world.trench) + 1.16;
          next.x += Math.sin(pull) * this.weather.vortex * 5.8 * dt;
          next.z -= Math.cos(pull) * this.weather.vortex * 5.8 * dt;
        }
        if (world.navigable(next)) {
          this.profile.sailed += world.distance(ship, next); Object.assign(ship, next);
        } else {
          const impact = Math.abs(this.speed);
          this.speed = 0; this.cruise = false;
          if (knock <= 0) {
            knock = 1.8;
            const edge = !world.inside(next);
            this.tell(edge ? '已到海图边缘，请调转航向' : impact > 6 ? '触礁受损，倒船或上岸' : '已近岸，倒船或上岸', 2.6, true);
            if (!edge && impact > 6) { this.damage((impact - 4) * 1.85); Sfx.play('splash'); }
          }
        }
      },
      damage(amount) {
        const profile = this.profile;
        profile.hull -= amount * (this.rowing ? 1.26 : 1 - profile.keel * .18); this.hurt = .4;
        if (profile.hull > 0) return;
        const port = world.byId[profile.lastPort];
        this.wreck = { lost: world.count(profile.cargo), cost: Math.ceil(profile.coins * .1), port: port ? port.port : world.haven.name, area: this.area.name };
        profile.wrecks++; profile.cargo = {}; profile.coins -= this.wreck.cost; profile.hull = 100;
        profile.mark = null;
        if (port) { profile.ship = rig(port); profile.foot = null; profile.beached = false; }
        else { strand(profile); profile.hull = 66; }
        this.gear = null; this.prize = null; this.helm = false; this.cruise = false; this.speed = 0; this.look = 0; this.pitch = -.115;
        this.notice = null; this.hurt = 0; this.open('wreck'); this.updateLocation(); this.save(); Sfx.play('fail');
      },
      cast(kind) {
        if (this.panel || this.gear || this.helm || this.land) return;
        if (!this.room) return this.tell('货舱已满，靠港卖鱼后再下竿', 3, true);
        const net = kind === 'net', clock = this.profile.clock;
        if (net && clock < this.profile.nextNet) return;
        let target = world.ahead(this.pos, this.yaw, net ? 9 : 15);
        if (this.school && world.distance(this.pos, this.school) > 5 && Math.abs(world.angle(world.bearing(this.pos, this.school) - this.yaw)) < .62) {
          target = world.ahead(this.pos, world.bearing(this.pos, this.school), Math.min(world.distance(this.pos, this.school), net ? 12 : 19));
        }
        const yaw = world.bearing(this.pos, target);
        for (let step = 1; step <= 5; step++) {
          if (!world.navigable(world.ahead(this.pos, yaw, world.distance(this.pos, target) * step / 5))) return this.tell('前方有礁石或栈桥，转向开阔水面', 3, true);
        }
        const school = world.schoolAt(target);
        this.clearHands(); this.look = world.angle(yaw - this.pos.yaw); this.pitch = net ? -.27 : -.19;
        this.gear = { kind, yaw, target, phase: 'cast', time: 0, age: 0, school: !!school,
          area: world.areaAt(target), wait: 2.1 + Math.random() * 2.4 - (school ? .85 : 0), tension: 0, progress: 0, sweep: 0 };
        this.notice = null; this.prize = null; Sfx.play('cast');
      },
      release(message) {
        if (!this.gear) return;
        this.gear = null; this.pitch = -.115; this.clearHands();
        if (message) { this.tell(message, 2.6, true); Sfx.play('empty'); }
      },
      hook() {
        const gear = this.gear;
        if (this.panel || !gear || gear.phase !== 'bite') return;
        gear.phase = 'fight'; gear.time = 0; gear.tension = .26; gear.progress = .09;
        gear.id = world.fishAt(gear.area, this.weather.hour, this.weather.rain, false, gear.school);
        this.clearHands(); Sfx.play('reel');
      },
      haul() {
        const gear = this.gear;
        if (this.panel || !gear || gear.phase !== 'net') return;
        const good = Math.abs(gear.sweep - .5) <= .18;
        gear.quantity = good ? (gear.school ? 6 : 3) : (gear.school ? 2 : 1);
        gear.phase = 'haul'; gear.time = 0; this.profile.nextNet = this.profile.clock + 6.5;
        Sfx.play('splash');
      },
      landCatch() {
        const gear = this.gear, profile = this.profile, net = gear.kind === 'net';
        const amount = Math.min(gear.quantity || 1, this.room), got = {};
        for (let index = 0; index < amount; index++) {
          const id = net ? world.fishAt(gear.area, this.weather.hour, this.weather.rain, true, gear.school) : gear.id;
          got[id] = (got[id] || 0) + 1;
          profile.cargo[id] = (profile.cargo[id] || 0) + 1; profile.book[id] = (profile.book[id] || 0) + 1;
        }
        const ids = Object.keys(got).sort((left, right) => world.fish[right][1] - world.fish[left][1]);
        this.prize = { id: ids[0], time: 2.65 };
        this.tell(ids.map(id => world.fish[id][0] + ' ×' + got[id]).join('   ') + (this.room ? '' : '  ·  满舱'), 3.4);
        Sfx.play(world.fish[ids[0]][1] >= 100 ? 'rare' : 'catch');
        this.release(); this.save();
      },
      fish(dt) {
        const gear = this.gear;
        gear.age += dt; gear.time += dt;
        if (gear.phase === 'cast' && gear.time >= .76) {
          gear.phase = gear.kind === 'net' ? 'net' : 'wait'; gear.time = 0;
          view.ripple(gear.target, gear.kind === 'net' ? 2 : .9); Sfx.play('plop');
        } else if (gear.phase === 'net') {
          gear.sweep = .5 - .5 * Math.cos(gear.time * 2.22);
          if (gear.time > 7) this.release('鱼群游走了，再试一次');
        } else if (gear.phase === 'haul' && gear.time >= 1.1) this.landCatch();
        else if (gear.phase === 'wait' && gear.time >= gear.wait) {
          gear.phase = 'bite'; gear.time = 0; view.ripple(gear.target, 1.2); Sfx.play('bite'); Platform.vibrate(false);
        } else if (gear.phase === 'bite' && gear.time > 2.7) this.release('鱼松口了，见漂下沉就提竿');
        else if (gear.phase === 'fight') {
          const force = clamp(world.fish[gear.id][1] / 270);
          gear.run = Math.sin(gear.time * 3.5) > .54;
          gear.tension = Math.max(0, gear.tension + dt * (this.reeling ? .28 + force * .14 + (gear.run ? .38 : 0) : -.6));
          gear.progress += dt * (this.reeling ? (.41 - force * .1) * (gear.run ? .52 : 1) : -.06);
          if (this.reeling && lastReel <= 0) { Sfx.play('reel', { gain: .4 }); lastReel = .56; }
          if (gear.tension >= 1) { Sfx.play('lineSnap'); this.release('鱼线断了，拉力过高时松手'); }
          else if (gear.time > 22 || gear.progress < -.12) this.release('鱼脱钩了');
          else if (gear.progress >= 1) this.landCatch();
        }
      },
      update(dt) {
        if (!this.active || dt <= 0) return;
        if (this.notice && (this.notice.time -= dt) <= 0) { this.notice = null; if (this.panel) UI.dirty(); }
        if (this.panel) return;
        const profile = this.profile;
        this.waking = Math.max(0, this.waking - dt);
        if (this.waking > 0) UI.dirty();
        elapsed += dt; profile.clock += dt; knock -= dt; lastReel -= dt;
        if (this.prize && (this.helm || (this.prize.time -= dt) <= 0)) this.prize = null;
        this.hurt = Math.max(0, this.hurt - dt); this.flash = Math.max(0, this.flash - dt * 3.8);
        if (this.land) this.walk(dt);
        else if (this.helm) this.sail(dt);
        else if (this.gear) this.fish(dt);
        this.updateLocation();
        const area = this.area, weather = this.weather;
        if (!profile.waters.includes(area.id)) {
          profile.waters.push(area.id); this.save();
          this.tell(area.name + '  ·  ' + area.sea, 3.5, area.stars >= 4);
        }
        if (profile.mark && world.distance(this.pos, profile.mark) < 13) {
          profile.mark = null; this.tell('已抵达航标'); this.save();
        }
        if (weather.rain > .8 && this.flash === 0 && Math.random() < dt * .13) { this.flash = 1; Sfx.play('thunder'); }
        if (this.risk && !this.panel) this.damage(this.risk * dt * (this.helm ? 1 : 1.12));
        if (elapsed >= (this.risk ? 4 : 9)) this.save();
        view.update(this, dt, this.panel === 'wreck');
        const drive = !this.rowing && this.helm && !this.panel ? .08 + .92 * clamp(Math.abs(this.speed) / 26) : 0;
        Sfx.mix({ w: .86, r: this.weather.rain, wi: this.weather.wind / 15, drive, night: this.land && (this.weather.hour < 6 || this.weather.hour > 19) ? 1 : 0 });
        Sfx.tick(dt, { gull: this.land ? .65 : .4, bird: this.land ? .9 : 0, wave: 1 }, this.camera);
      }
    };
    Platform.onHide(() => {
      if (!mode.active) return;
      UI.resetInput();
      if (mode.movie) { mode.save(); return; }
      if (!mode.panel) mode.open('pause');
      else { mode.clearHands(); mode.save(); }
    });
    return mode;
  }
  return { create };
})();

GameGlobal.Voyage = Voyage;
