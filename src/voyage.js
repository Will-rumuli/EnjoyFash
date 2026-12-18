'use strict';

const Voyage = (() => {
  const world = VoyageWorld, { clamp, sm } = PG;
  const upgrades = {
    hold: { name: '扩充货舱', desc: '再装 12~14 件', cost: 175 },
    engine: { name: '推进与帆装', desc: '航速与逆风效率提升', cost: 240 },
    keel: { name: '铜皮加固龙骨', desc: '大幅降低暗礁与海损', cost: 310 }
  };
  const rig = port => ({ x: port.berth.x, z: port.berth.z, yaw: world.angle(Math.PI / 2 - port.face + .03) });
  function strand(profile) {
    const haven = world.haven, entry = haven.beach;
    profile.ship = { ...haven.skiff }; profile.beached = true;
    profile.foot = { x: entry.x, z: entry.z, entry, island: haven.id, yaw: haven.view };
  }
  function addClue(profile, id) {
    if (!world.clues[id]) return false;
    if (!profile.clues.includes(id)) {
      profile.clues.push(id);
      return true;
    }
    return false;
  }
  function fresh() {
    const profile = {
      version: 2, revision: 0, clock: 236, lastPort: null, introSeen: false,
      vessel: 'skiff', ownsCutter: false, ownedVessels: ['skiff'],
      vesselHulls: { skiff: 66, cutter: 100, caravel: 100, galleon: 100 },
      shipGear: { stormSail: false, currentProbe: false, divingBell: false, lookout: false },
      explorer: { repairKit: 0, compassGear: 0, proRod: 0, diveSuit: 0 },
      camp: false, gathered: {}, partial: {}, journal: false, leaf: 0,
      coins: 0, hull: 66, drydock: 100, hold: 0, engine: 0, keel: 0,
      cargo: {}, book: {}, notes: [], clues: [], quests: [], doneQuests: {},
      rep: 0, salvaged: {}, seaEvents: {}, dives: {}, wild: {},
      repairedLight: false, abyssFound: false, ending: null,
      ports: [], waters: [world.areaAt(world.haven.beach).id], wrecks: 0, sailed: 0, nextNet: 0, mark: null, steady: false
    };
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
    const owned = unique(data.ownedVessels, world.vesselOrder);
    if (!owned.includes('skiff')) owned.unshift('skiff');
    if ((data.version === 1 || data.ownsCutter === true) && !owned.includes('cutter')) owned.push('cutter');
    profile.ownedVessels = owned;
    profile.ownsCutter = owned.includes('cutter');
    profile.vessel = owned.includes(data.vessel) ? data.vessel : (profile.ownsCutter && data.vessel !== 'skiff' ? 'cutter' : 'skiff');
    profile.camp = data.camp === true; profile.journal = data.journal === true;
    profile.leaf = Math.floor(number(data.leaf, 0, world.diary.length - 1));
    for (const find of world.haven.finds) {
      const next = number(data.gathered && data.gathered[find.index], 0, profile.clock + world.day);
      if (next > profile.clock) profile.gathered[find.index] = next;
      const rem = Math.floor(number(data.partial && data.partial[find.index], 0, find.amount));
      if (rem > 0 && rem < find.amount) profile.partial[find.index] = rem;
    }
    profile.nextNet = number(data.nextNet, 0, profile.clock + 10);
    profile.wrecks = Math.floor(number(data.wrecks, 0, 1e8));
    profile.coins = Math.floor(number(data.coins, 90, 1e12));
    profile.sailed = number(data.sailed, 0, 1e12);
    profile.hull = Math.max(.01, number(data.hull, 100, 100));
    profile.drydock = Math.max(.01, number(data.drydock, 100, 100));
    for (const vk of world.vesselOrder) {
      const vh = data.vesselHulls && Number.isFinite(data.vesselHulls[vk]) ? clamp(data.vesselHulls[vk], .01, 100) : (vk === profile.vessel ? profile.hull : vk === 'cutter' ? profile.drydock : 100);
      profile.vesselHulls[vk] = vh;
    }
    profile.vesselHulls[profile.vessel] = profile.hull;
    for (const gk of Object.keys(world.shipGear)) profile.shipGear[gk] = !!(data.shipGear && data.shipGear[gk]);
    for (const ek of Object.keys(world.explorerGear)) {
      profile.explorer[ek] = Math.floor(number(data.explorer && data.explorer[ek], 0, world.explorerGear[ek].max));
    }
    const portIds = world.ports.map(port => port.id);
    profile.ports = unique(data.ports, portIds);
    profile.notes = unique(data.notes, portIds);
    profile.clues = unique(data.clues, Object.keys(world.clues));
    if (profile.journal && !profile.clues.includes('journal')) profile.clues.unshift('journal');
    const allAreaIds = world.areas.map(area => area.id).concat(['abyss']);
    profile.waters = unique(data.waters, allAreaIds);
    if (portIds.includes(data.lastPort)) profile.lastPort = data.lastPort;
    profile.rep = Math.round(clamp(Number.isFinite(data.rep) ? data.rep : 0, -50, 999));
    profile.repairedLight = data.repairedLight === true;
    profile.abyssFound = data.abyssFound === true || profile.waters.includes('abyss');
    if (['return', 'power', 'seal'].includes(data.ending)) profile.ending = data.ending;
    if (data.salvaged && typeof data.salvaged === 'object') {
      for (const fl of world.flotsamSpots) {
        const next = number(data.salvaged[fl.index], 0, profile.clock + world.day);
        if (next > profile.clock) profile.salvaged[fl.index] = next;
      }
    }
    if (data.seaEvents && typeof data.seaEvents === 'object') {
      for (const r of world.seaRoutes) {
        const next = number(data.seaEvents[r.id], 0, profile.clock + world.day * 2);
        if (next > profile.clock) profile.seaEvents[r.id] = next;
      }
    }
    if (data.dives && typeof data.dives === 'object') {
      for (const ds of world.diveSites) {
        const next = number(data.dives[ds.id], 0, profile.clock + world.day * 2);
        if (next > profile.clock) profile.dives[ds.id] = next;
      }
    }
    if (data.wild && typeof data.wild === 'object') {
      for (const ws of world.wildSites) {
        const next = number(data.wild[ws.id], 0, profile.clock + world.day * 2);
        if (next > profile.clock) profile.wild[ws.id] = next;
      }
    }
    if (Array.isArray(data.quests)) {
      for (const q of data.quests.slice(0, 3)) {
        if (q && typeof q.id === 'string' && typeof q.title === 'string' && Number.isFinite(q.need) && Number.isFinite(q.reward)) {
          profile.quests.push({
            id: q.id, portId: q.portId, targetPort: q.targetPort || null, kind: q.kind,
            title: q.title, item: q.item || null, targetEvent: q.targetEvent || null,
            need: Math.max(1, Math.floor(q.need)), done: Math.max(0, Math.floor(q.done || 0)),
            reward: Math.max(1, Math.floor(q.reward)), rep: Math.floor(q.rep || 1),
            bonusGear: q.bonusGear || null, desc: String(q.desc || '')
          });
        }
      }
    }
    if (data.doneQuests && typeof data.doneQuests === 'object') {
      for (const k of Object.keys(data.doneQuests)) {
        const until = number(data.doneQuests[k], 0, profile.clock + world.day * 2);
        if (until > profile.clock) profile.doneQuests[k] = until;
      }
    }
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
    } else if (validPoint(data.ship) && world.navigable(data.ship, 3.5)) {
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
    } else if (profile.lastPort || profile.ownsCutter || profile.ownedVessels.length > 1) {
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
      diving: null, traffic: [], shake: 0, compassJitter: 0, yardTab: 0, endingInfo: null,
      get frozen() { return !!this.panel && this.panel !== 'dive'; },
      get pos() { return this.profile.foot || this.profile.ship; },
      get land() { return this.profile.foot ? world.byId[this.profile.foot.island] : null; },
      get yaw() { return world.angle(this.pos.yaw + this.look); },
      get room() { return world.capacity(this.profile) - world.count(this.profile.cargo); },
      get rowing() { return this.profile.vessel === 'skiff'; },
      get shop() { return this.land && this.land.port && world.distance(this.pos, this.land.market) < 12.6 ? this.land : null; },
      get shipyard() { return this.land && this.land.port && world.distance(this.pos, this.land.yard) < 7.2 ? this.land : null; },
      get tavernSpot() { return this.land && this.land.port && world.distance(this.pos, this.land.tavern) < 6.4 ? this.land : null; },
      get merchantSpot() { return this.land && this.land.port && world.distance(this.pos, this.land.merchant) < 6.4 ? this.land : null; },
      get guildSpot() { return this.land && this.land.port && world.distance(this.pos, this.land.guild) < 6.4 ? this.land : null; },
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
        this.active = true; this.panel = null; this.page = 0; this.yardTab = 0; this.error = false; this.wreck = null; this.notice = null;
        this.gear = null; this.prize = null; this.diving = null; this.endingInfo = null;
        this.flash = 0; this.steps = 0; this.hurt = 0; this.shake = 0; this.compassJitter = 0;
        this.speed = 0; this.helm = false; this.cruise = false; this.look = 0;
        this.pitch = this.profile.beached ? -.22 : this.land ? -.073 : this.rowing ? -.21 : -.115; this.chosen = null;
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
        profile.vesselHulls[profile.vessel] = profile.hull;
        profile.ownsCutter = profile.ownedVessels.includes('cutter');
        profile.revision++; elapsed = 0;
        this.error = !Platform.save(slot + '.' + (profile.revision % 2), profile);
        if (this.error) { pending[slot] = profile; profile.revision--; }
        else delete pending[slot];
      },
      exit() {
        if (this.movie) { this.movie.stop(); this.movie = null; }
        this.diving = null;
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
      tell(text, time = 3.2, warning = false) { this.notice = { text, time, warning }; UI.dirty(); },
      portRef() {
        return this.land && this.land.port ? this.land : null;
      },
      open(panel) {
        if (!this.active || this.movie) return;
        const port = this.portRef();
        if ((panel === 'market' && !this.shop && !(this.nearNpc && (this.nearNpc.role === 'market' || this.nearNpc.role === 'fisher'))) ||
            (panel === 'yard' && !this.shipyard && !this.shop && !(this.nearNpc && this.nearNpc.role === 'yard')) ||
            (panel === 'tavern' && !port) || (panel === 'merchant' && !port) || (panel === 'guild' && !port) ||
            (panel === 'scholar' && !(this.nearNpc && this.nearNpc.role === 'scholar')) ||
            (panel === 'elder' && !(this.nearNpc && this.nearNpc.role === 'elder'))) return;
        if (panel !== 'dive') this.diving = null;
        this.clearHands(); this.panel = panel; this.page = 0;
        if (panel) Sfx.mix({ drive: 0 });
        if (panel === 'chart') this.chosen = this.profile.mark || this.pos;
        if (panel === 'pause') this.save();
        UI.dirty();
      },
      talkNpc() {
        const npc = this.nearNpc;
        if (!npc || this.panel) return;
        if (npc.role === 'market' || npc.role === 'fisher') this.open('market');
        else if (npc.role === 'yard') this.open('yard');
        else if (npc.role === 'tavern' || npc.role === 'captain') this.open('tavern');
        else if (npc.role === 'merchant') this.open('merchant');
        else if (npc.role === 'guild') this.open('guild');
        else if (npc.role === 'scholar') this.open('scholar');
        else if (npc.role === 'elder') this.open('elder');
      },
      pin(point) {
        if (point && !world.inside(point)) return;
        this.profile.mark = point && { x: point.x, z: point.z };
        this.save(); this.open(null);
      },
      updateLocation() {
        this.traffic = world.seaTraffic(this.profile);
        this.area = world.areaAt(this.pos);
        this.weather = world.climate(this.profile.clock, this.area, this.pos, this.profile);
        this.risk = this.land || this.diving ? 0 : this.weather.damage;
        this.landing = !this.land && !this.gear && !this.diving ? world.landing(this.pos) : null;
        this.school = !this.land && world.schoolAt(this.pos);
        this.find = world.findAt(this.profile);
        this.nearNpc = this.land ? world.npcAt(this.land, this.pos) : null;
        this.wildSite = this.land ? world.wildSiteAt(this.land, this.pos) : null;
        this.flotsam = !this.land && !this.gear ? world.flotsamAt(this.profile, this.pos) : null;
        this.diveSpot = !this.land && !this.helm && !this.gear ? world.diveAt(this.pos) : null;
        this.encounter = !this.land && !this.gear ? world.encounterAt(this.profile, this.pos, this.traffic) : null;
        if (this.area === world.abyss && !this.profile.abyssFound) {
          this.profile.abyssFound = true;
        }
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
        this.tell(site.port ? site.land.port + '  ·  鱼市、商行、酒馆与行会均已开门' : site.land.name + '  ·  登岸自由探索');
        this.visit(); this.save(); Sfx.play('stepWood');
      },
      visit() {
        const port = this.portRef() && (this.shop || this.shipyard || this.tavernSpot || this.merchantSpot || this.guildSpot);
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
        if (!this.profile.notes.includes(this.land.id)) {
          this.profile.notes.push(this.land.id);
          if (this.profile.notes.length >= 3) addClue(this.profile, 'prismNote');
          this.save(); Sfx.play('rare');
        }
        this.open('note');
      },
      gather() {
        const profile = this.profile, find = world.findAt(profile);
        if (!find || this.panel) return;
        if (find.id === 'relic') {
          profile.journal = true; profile.leaf = 0;
          addClue(profile, 'journal');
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
          if (!this.room) return this.tell('船舱已满，可先上船或靠港整理', 2.7, true);
          const left = world.findLeft(profile, find);
          const amount = Math.min(this.room, left);
          profile.cargo[find.id] = (profile.cargo[find.id] || 0) + amount;
          if (amount < left) {
            profile.partial[find.index] = left - amount;
            this.tell(world.items[find.id][0] + ' ×' + amount + '  ·  余下 ' + (left - amount) + ' 件留在原地');
          } else {
            delete profile.partial[find.index];
            profile.gathered[find.index] = profile.clock + world.day;
            this.tell(world.items[find.id][0] + '  ×' + amount);
          }
          Sfx.play('stepWood');
        }
        this.updateLocation(); this.save(); UI.dirty();
      },
      interactWild() {
        const ws = this.wildSite, profile = this.profile;
        if (!ws || this.panel) return;
        if (ws.kind === 'lighthouse') {
          if (profile.repairedLight) {
            addClue(profile, 'prismNote');
            return this.tell('断角屿古灯塔已重燃，夜航光束正守望折帆海峡');
          }
          const hasMat = (profile.cargo.driftwood || 0) >= 2 && (profile.cargo.glaze || 0) >= 1;
          if (!hasMat && profile.coins < 260) {
            return this.tell('修缮古灯塔需 船板 ×2 + 窑瓷 ×1（或 260 海币购材）', 3.4, true);
          }
          if (hasMat) {
            profile.cargo.driftwood -= 2; if (!profile.cargo.driftwood) delete profile.cargo.driftwood;
            profile.cargo.glaze -= 1; if (!profile.cargo.glaze) delete profile.cargo.glaze;
          } else profile.coins -= 260;
          profile.repairedLight = true; profile.rep += 2;
          addClue(profile, 'prismNote');
          Sfx.play('rare');
          this.tell('古灯塔重燃！获得【守灯人棱镜手记】，近海夜航更安全', 4);
          this.updateLocation(); this.save(); return;
        }
        const cooling = profile.wild[ws.id] > profile.clock;
        if (ws.clue && addClue(profile, ws.clue)) {
          Sfx.play('rare');
          if (ws.item && this.room > 0) {
            const take = Math.min(this.room, ws.amount || 1);
            profile.cargo[ws.item] = (profile.cargo[ws.item] || 0) + take;
            profile.wild[ws.id] = profile.clock + world.day;
            this.tell('拓得【' + world.clues[ws.clue].name + '】，并获 ' + world.items[ws.item][0] + ' ×' + take, 4);
          } else {
            this.tell('拓得远古线索：【' + world.clues[ws.clue].name + '】（已收入航志线索栏）', 4);
          }
          this.save(); return;
        }
        if (cooling) return this.tell(ws.name + ' 今日已搜寻过，待潮水退落再来', 2.8);
        if (ws.item) {
          if (!this.room) return this.tell('货舱已满，请先腾出舱位', 2.6, true);
          const take = Math.min(this.room, ws.amount || 1);
          profile.cargo[ws.item] = (profile.cargo[ws.item] || 0) + take;
          profile.wild[ws.id] = profile.clock + world.day;
          Sfx.play('rare');
          this.tell('采集获得 ' + world.items[ws.item][0] + ' ×' + take, 3.2);
          this.save();
        }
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
        this.profile.hull = Math.min(100, this.profile.hull + 45);
        this.profile.vesselHulls.skiff = this.profile.hull;
        this.tell('补好船缝，船况 ' + Math.ceil(this.profile.hull) + '%'); this.save();
      },
      useRepairKit() {
        const profile = this.profile;
        if (profile.hull >= 99.5 || !(profile.explorer.repairKit > 0)) return;
        profile.explorer.repairKit--;
        profile.hull = Math.min(100, profile.hull + 35);
        profile.vesselHulls[profile.vessel] = profile.hull;
        Sfx.play('stepWood');
        this.tell('紧急抢修完成，船况恢复至 ' + Math.ceil(profile.hull) + '%');
        this.save();
      },
      turnPage(delta) {
        if (this.panel !== 'diary' || !this.profile.journal) return;
        this.profile.leaf = clamp(this.profile.leaf + delta, 0, world.diary.length - 1); this.save(); UI.dirty();
      },
      rest() {
        if (this.panel !== 'pause' && this.panel !== 'tavern' || this.helm || this.gear || !this.land && !this.weather.shelter) return;
        this.profile.clock += world.day * .25;
        this.updateLocation(); this.open(null); view.update(this, 0, true); this.save();
      },
      sell(id) {
        const port = this.portRef();
        if ((this.panel !== 'market' && this.panel !== 'merchant') || !port) return;
        let profit = 0;
        const cargo = this.profile.cargo;
        for (const key of Object.keys(cargo)) {
          if (id ? key !== id : !world.fish[key]) continue;
          profit += cargo[key] * world.price(port, key); delete cargo[key];
        }
        if (profit) { this.profile.coins += profit; this.save(); Sfx.play('coin'); this.tell('入账 ' + profit + ' 海币'); }
      },
      buyTrade(goodId, qty = 1) {
        const port = this.portRef(), profile = this.profile;
        if (!port || !world.goods[goodId]) return;
        if (!this.room) return this.tell('货舱已满', 2.2, true);
        const unit = goodId === port.good ? world.goods[goodId][1] : Math.round(world.goods[goodId][1] * 1.15);
        const canAfford = Math.floor(profile.coins / unit);
        if (canAfford <= 0) return this.tell('还差 ' + (unit - profile.coins) + ' 海币', 2.2, true);
        const amount = Math.min(qty, this.room, canAfford);
        profile.coins -= amount * unit;
        profile.cargo[goodId] = (profile.cargo[goodId] || 0) + amount;
        this.save(); Sfx.play('coin');
        this.tell('购入 ' + world.goods[goodId][0] + ' ×' + amount);
      },
      sellTrade(goodId, qty = 1) {
        const port = this.portRef(), profile = this.profile;
        const have = profile.cargo[goodId] || 0;
        if (!port || !have) return;
        const amount = Math.min(qty, have), unit = world.price(port, goodId);
        profile.cargo[goodId] -= amount;
        if (!profile.cargo[goodId]) delete profile.cargo[goodId];
        profile.coins += amount * unit;
        this.save(); Sfx.play('coin');
        this.tell('售出 ' + world.items[goodId][0] + ' ×' + amount + '  +' + (amount * unit) + ' 海币');
      },
      buyExplorer(key) {
        const port = this.portRef(), profile = this.profile, spec = world.explorerGear[key];
        if (!port || !spec) return;
        const cur = profile.explorer[key] || 0;
        if (cur >= spec.max) return this.tell('该装备已达上限', 2);
        const cost = spec.stack ? spec.cost : spec.cost * (cur + 1);
        if (profile.coins < cost) return this.tell('还差 ' + (cost - profile.coins) + ' 海币', 2.2, true);
        profile.coins -= cost;
        profile.explorer[key] = cur + 1;
        this.save(); Sfx.play('coin');
        this.tell('已购置 ' + spec.name + (spec.stack ? ' ×' + profile.explorer[key] : ' Lv.' + profile.explorer[key]));
      },
      selectVessel(targetId) {
        const port = this.portRef(), profile = this.profile, spec = world.vessels[targetId];
        if (!port || !spec || this.panel !== 'yard') return;
        const owned = profile.ownedVessels.includes(targetId);
        const newCap = targetId === 'skiff' ? 12 : spec.cargo + profile.hold * (targetId === 'galleon' ? 14 : 12);
        if (world.count(profile.cargo) > newCap) {
          return this.tell(spec.name + '最多装载 ' + newCap + ' 件，请先出售部分货物', 3, true);
        }
        const cost = owned ? 0 : spec.cost;
        if (profile.coins < cost) return this.tell('还差 ' + (cost - profile.coins) + ' 海币', 2.4, true);
        profile.coins -= cost;
        if (!owned) profile.ownedVessels.push(targetId);
        profile.ownsCutter = profile.ownedVessels.includes('cutter');
        profile.vesselHulls[profile.vessel] = profile.hull;
        if (profile.vessel === 'cutter') profile.drydock = profile.hull;
        profile.vessel = targetId;
        profile.hull = profile.vesselHulls[targetId] || 100;
        if (targetId === 'cutter') profile.drydock = profile.hull;
        profile.ship = rig(port); profile.beached = false;
        if (profile.foot) profile.foot.entry = port.entry;
        this.visit();
        this.tell(spec.name + '已停泊于栈桥旁，随时可登船远航');
        view.update(this, 0, true);
        this.save(); Sfx.play('coin');
      },
      buyShipGear(key) {
        const port = this.portRef(), profile = this.profile, spec = world.shipGear[key];
        if (!port || !spec || this.panel !== 'yard') return;
        if (this.rowing) return this.tell('旧木船无法加装远洋设备，请先换乘大船', 2.8, true);
        if (profile.shipGear[key]) return;
        if (profile.coins < spec.cost) return this.tell('还差 ' + (spec.cost - profile.coins) + ' 海币', 2.2, true);
        profile.coins -= spec.cost;
        profile.shipGear[key] = true;
        this.save(); Sfx.play('rare');
        this.tell('已为船队加装【' + spec.name + '】');
      },
      buy(key) {
        const port = this.portRef(), profile = this.profile;
        if (!port || this.panel !== (key === 'goods' ? 'market' : 'yard')) return;
        if (key === 'goods') return this.buyTrade(port.good, 1);
        if (key === 'vessel') return this.selectVessel(this.rowing ? 'cutter' : 'skiff');
        if (key === 'repair') {
          if (profile.hull >= 100) return;
          const cost = Math.ceil(100 - profile.hull);
          if (profile.coins < cost) return this.tell('还差 ' + (cost - profile.coins) + ' 海币', 2, true);
          profile.coins -= cost; profile.hull = 100; profile.vesselHulls[profile.vessel] = 100;
          this.save(); Sfx.play('coin'); this.tell('船体已全面检修如新'); return;
        }
        if (this.rowing || !upgrades[key] || profile[key] >= 3) return;
        const cost = upgrades[key].cost * (1 + profile[key]);
        if (profile.coins < cost) return this.tell('还差 ' + (cost - profile.coins) + ' 海币', 2, true);
        profile.coins -= cost; profile[key]++;
        this.save(); Sfx.play('coin');
      },
      tavernAct(kind) {
        const port = this.portRef(), profile = this.profile;
        if (!port || this.panel !== 'tavern') return;
        if (kind === 'meal') {
          if (profile.coins < 18) return this.tell('热食茶水需 18 海币', 2.2, true);
          profile.coins -= 18; profile.clock += world.day * .25;
          this.updateLocation(); view.update(this, 0, true); this.save(); Sfx.play('coin');
          this.tell('在海风酒馆饱餐歇息了六小时，精力充沛');
        } else if (kind === 'rumor') {
          const idx = Math.floor(profile.clock / 90) % 4;
          const tips = [
            '水手闲谈：双桩海峡与琉璃海交界处常有木箱随潮漂浮，瞭望台一眼就能望见。',
            '渔夫低语：清晨六点与傍晚六点前后海鱼最活跃，精锻钓竿能拉起三百斤的蓝鳍金枪鱼。',
            '商船风声：白汀的花盐运去雾松与赤岬、潮风的岩茶运往赤岬窑港，利润最为丰厚。',
            '老舵手摇头：亚特兰蒂斯？有人说月牙洲东北的海中巨石拱门外，东南深海藏着终年不散的怪雾。'
          ];
          this.tell(tips[idx], 4.5);
        } else if (kind === 'captain') {
          if (profile.clues.includes('starMist')) {
            return this.tell('独眼老韩：星象偏南、双潮交汇时雾墙最薄，记住别拿小木舢板硬闯乱流。', 4.2);
          }
          const hasFish = (profile.cargo.croaker || 0) >= 2;
          if (!hasFish && profile.coins < 120) {
            return this.tell('老船长想讨两尾【大黄鱼】下酒，或 120 海币请一坛陈酿', 3.4, true);
          }
          if (hasFish) {
            profile.cargo.croaker -= 2; if (!profile.cargo.croaker) delete profile.cargo.croaker;
          } else profile.coins -= 120;
          addClue(profile, 'starMist');
          this.save(); Sfx.play('rare');
          this.tell('老船长压低嗓音讲出旧事，获得线索【星象海雾口述录】', 4.2);
        }
      },
      scholarAct(kind) {
        const profile = this.profile;
        if (this.panel !== 'scholar') return;
        if (kind === 'relic') {
          const n = profile.cargo.relicBronze || 0;
          if (!n) return this.tell('货舱里暂无远古青铜器可供考据', 2.4, true);
          const pay = n * 360;
          delete profile.cargo.relicBronze;
          profile.coins += pay; profile.rep += n;
          this.save(); Sfx.play('coin');
          this.tell('沈墨欣喜收录青铜遗物，赠予考据酬金 +' + pay + ' 海币');
        } else if (kind === 'codex') {
          if (profile.clues.includes('scholarCodex')) {
            return this.tell('沈墨：考据总卷已成，迷雾核心圣殿的古老封印次序尽在其中。', 4);
          }
          const rawCount = profile.clues.filter(id => id !== 'scholarCodex').length;
          if (rawCount < 3) {
            return this.tell('沈墨：目前仅有 ' + rawCount + ' 份独立线索，至少集齐 3 份方能比对真伪（绝非强制）', 3.8, true);
          }
          addClue(profile, 'scholarCodex');
          this.save(); Sfx.play('rare');
          this.tell('沈墨将零散传闻去伪存真，撰成【古籍学者考据总卷】！海图已标定迷雾之阈', 4.6);
        }
      },
      elderAct() {
        const profile = this.profile;
        if (this.panel !== 'elder') return;
        if (profile.clues.includes('seaArch')) {
          return this.tell('阿图瓦长老：穿过东北方海中的双柱石拱门，顺东南暖流便可触及先民沉睡的迷雾。', 4.2);
        }
        const offer = profile.cargo.grouper ? 'grouper' : profile.cargo.sail ? 'sail' : null;
        if (!offer) {
          return this.tell('长老望着圣火：若能献上一尾琉璃海的【东星斑】或深海【旗鱼】，便以古训相赠', 3.8, true);
        }
        profile.cargo[offer]--; if (!profile.cargo[offer]) delete profile.cargo[offer];
        addClue(profile, 'seaArch'); profile.rep += 2;
        this.save(); Sfx.play('rare');
        this.tell('长老吟诵远古海歌，获得线索【海石拱门古训】！', 4.2);
      },
      acceptQuest(quest) {
        const profile = this.profile;
        if (profile.quests.some(q => q.id === quest.id)) return;
        if (profile.quests.length >= 3) return this.tell('最多同时接取 3 份自由委托，可随时放弃旧单', 3, true);
        profile.quests.push(Object.assign({}, quest, { done: quest.kind === 'sea' ? 0 : 0 }));
        this.save(); Sfx.play('uiTap');
        this.tell('已接取自由委托：' + quest.title + '（可随时在航志或行会放弃）');
      },
      abandonQuest(questId) {
        const profile = this.profile;
        const idx = profile.quests.findIndex(q => q.id === questId);
        if (idx < 0) return;
        const removed = profile.quests.splice(idx, 1)[0];
        this.save(); Sfx.play('uiBack');
        this.tell('已放弃委托：' + removed.title + '（无任何惩罚）');
      },
      canTurnInQuest(quest, port) {
        if (!port) return false;
        if (quest.targetPort && quest.targetPort !== port.id) return false;
        if (quest.kind === 'sea') return quest.done >= quest.need;
        return (this.profile.cargo[quest.item] || 0) >= quest.need;
      },
      turnInQuest(questId) {
        const port = this.portRef(), profile = this.profile;
        const idx = profile.quests.findIndex(q => q.id === questId);
        if (idx < 0 || !port) return;
        const q = profile.quests[idx];
        if (!this.canTurnInQuest(q, port)) {
          return this.tell(q.targetPort && q.targetPort !== port.id
            ? '需前往【' + world.byId[q.targetPort].port + '】行会交割'
            : '尚未备齐委托所需目标', 2.8, true);
        }
        if (q.kind !== 'sea') {
          profile.cargo[q.item] -= q.need;
          if (!profile.cargo[q.item]) delete profile.cargo[q.item];
        }
        profile.quests.splice(idx, 1);
        profile.doneQuests[q.id] = profile.clock + world.day;
        profile.coins += q.reward;
        profile.rep += q.rep || 1;
        if (q.bonusGear === 'repairKit') {
          profile.explorer.repairKit = Math.min(12, (profile.explorer.repairKit || 0) + 1);
        }
        this.save(); Sfx.play('rare');
        this.tell('委托圆满交付！入账 +' + q.reward + ' 海币' + (q.bonusGear ? '，获赠修船工具箱' : ''), 3.8);
      },
      salvageFlotsam() {
        const box = this.flotsam, profile = this.profile;
        if (!box || this.panel) return;
        if (!this.room) return this.tell('货舱已满，无法打捞漂流木箱', 2.6, true);
        const take = Math.min(this.room, box.amount);
        profile.cargo[box.item] = (profile.cargo[box.item] || 0) + take;
        const bonusCoins = 28 + box.index * 9;
        profile.coins += bonusCoins;
        profile.salvaged[box.index] = profile.clock + world.day;
        Sfx.play('splash');
        this.tell('捞起漂流货箱：' + world.items[box.item][0] + ' ×' + take + '、海币 +' + bonusCoins, 3.6);
        this.updateLocation(); this.save();
      },
      resolveEncounter(choice) {
        const enc = this.encounter, profile = this.profile;
        if (!enc || this.panel !== 'encounter') return;
        const markQuest = eventId => {
          for (const q of profile.quests) if (q.kind === 'sea' && q.targetEvent === eventId) q.done = q.need;
        };
        if (enc.kind === 'merchant' && enc.distress) {
          if (choice === 'help') {
            const useKit = profile.explorer.repairKit > 0;
            const useWood = (profile.cargo.driftwood || 0) >= 2;
            if (!useKit && !useWood) return this.tell('需要 修船工具箱 ×1 或 船板 ×2 协助抢修', 3, true);
            if (useKit) profile.explorer.repairKit--;
            else { profile.cargo.driftwood -= 2; if (!profile.cargo.driftwood) delete profile.cargo.driftwood; }
            profile.coins += 320; profile.rep += 3;
            profile.explorer.compassGear = Math.max(profile.explorer.compassGear, 1);
            profile.seaEvents[enc.id] = profile.clock + world.day;
            markQuest(enc.id);
            Sfx.play('rare');
            this.open(null); this.updateLocation(); this.save();
            this.tell('成功救援【顺风号】！船长赠予 320 海币与黄铜罗盘，声望提升', 4.2);
          } else if (choice === 'loot') {
            if (!this.room) return this.tell('货舱已满', 2.2, true);
            const take = Math.min(this.room, 3);
            profile.cargo[enc.good] = (profile.cargo[enc.good] || 0) + take;
            profile.rep -= 3;
            profile.seaEvents[enc.id] = profile.clock + world.day;
            Sfx.play('coin');
            this.open(null); this.updateLocation(); this.save();
            this.tell('趁乱捞取 ' + world.items[enc.good][0] + ' ×' + take + '（各港航海声望下降）', 3.6, true);
          } else this.open(null);
        } else if (enc.kind === 'merchant') {
          if (choice === 'kit') {
            if (profile.coins < 55) return this.tell('需要 55 海币', 2.2, true);
            if (profile.explorer.repairKit >= 12) return this.tell('修船工具箱已带满', 2.2);
            profile.coins -= 55; profile.explorer.repairKit++;
            Sfx.play('coin'); this.save(); this.tell('向海上商船补给 修船工具箱 ×1');
          } else if (choice === 'cargo') {
            if (!this.room) return this.tell('货舱已满', 2.2, true);
            const cost = world.goods[enc.good][1];
            if (profile.coins < cost) return this.tell('海币不足', 2.2, true);
            profile.coins -= cost; profile.cargo[enc.good] = (profile.cargo[enc.good] || 0) + 1;
            Sfx.play('coin'); this.save(); this.tell('海上直购 ' + world.items[enc.good][0] + ' ×1');
          } else this.open(null);
        } else if (enc.kind === 'pirate') {
          if (choice === 'fight') {
            const spec = world.vessels[profile.vessel] || world.vessels.skiff;
            const combatPower = (spec.sails + (spec.motor ? 1 : 0)) * 1.2 + profile.keel * .6 + profile.engine * .4;
            const hullLoss = Math.max(6, Math.round((enc.power * 22) / Math.max(1, combatPower)));
            if (profile.hull <= hullLoss + 4) {
              return this.tell('当前船况过低（需至少 ' + (hullLoss + 5) + '% 船况方敢接战），建议先修船或换大船', 3.5, true);
            }
            profile.hull -= hullLoss;
            profile.coins += enc.bounty; profile.rep += 2;
            if (this.room > 0 && enc.loot) profile.cargo[enc.loot] = (profile.cargo[enc.loot] || 0) + 1;
            const gotClue = enc.clue && addClue(profile, enc.clue);
            profile.seaEvents[enc.id] = profile.clock + world.day;
            markQuest(enc.id);
            Sfx.play('rare');
            this.open(null); this.updateLocation(); this.save();
            this.tell('击溃' + enc.name + '！缴获赏金 +' + enc.bounty + (gotClue ? ' 及【异常洋流残图】' : ''), 4.4);
          } else if (choice === 'bribe') {
            const toll = Math.min(profile.coins, 85 * enc.power);
            profile.coins -= toll;
            profile.seaEvents[enc.id] = profile.clock + world.day * .35;
            this.open(null); this.updateLocation(); this.save();
            this.tell('掷出 ' + toll + ' 海币买路，黑帆船调转船头离去', 3.2);
          } else this.open(null);
        } else if (enc.kind === 'beast') {
          if (choice === 'hunt') {
            if (this.rowing || profile.hull < 45) {
              return this.tell('小船难以正面抗衡深海巨兽，需远洋船体且船况充足', 3.5, true);
            }
            const loss = Math.max(10, 32 - profile.keel * 6 - (profile.vessel === 'galleon' ? 10 : 0));
            profile.hull = Math.max(8, profile.hull - loss);
            profile.coins += enc.bounty;
            if (this.room > 0) {
              const take = Math.min(this.room, 2);
              profile.cargo.ambergris = (profile.cargo.ambergris || 0) + take;
            }
            profile.seaEvents[enc.id] = profile.clock + world.day * 1.5;
            Sfx.play('rare');
            this.open(null); this.updateLocation(); this.save();
            this.tell('历经惊涛骇浪逼退沧溟巨兽！收获【龙涎香】与 ' + enc.bounty + ' 海币', 4.4);
          } else this.open(null);
        }
      },
      startDive() {
        const site = this.diveSpot, profile = this.profile;
        if (!site || this.panel || this.helm || this.land) return;
        const suit = profile.explorer.diveSuit || 0;
        const bell = profile.shipGear.divingBell ? 1 : 0;
        if (site.tier >= 2 && suit < 1 && !bell) {
          return this.tell('深渊水压极高，请先在港口商行购置【铜盔潜水装具】或船厂加装【深海潜水舱】', 3.8, true);
        }
        const maxOxy = 48 + suit * 42 + bell * 65;
        this.diving = {
          site, stage: 0, maxOxy, oxy: maxOxy,
          dials: site.puzzle ? [1, 2, 0] : [0, 0, 0],
          unlocked: !site.puzzle
        };
        Sfx.play('splash');
        this.open('dive');
      },
      diveAction(act, dialIdx) {
        const d = this.diving, profile = this.profile;
        if (!d || this.panel !== 'dive') return;
        const site = d.site;
        if (act === 'surface') {
          this.diving = null; this.open(null); Sfx.play('splash'); return;
        }
        const pressureCost = Math.max(4, site.tier * 9 - (profile.explorer.diveSuit || 0) * 3 - (profile.shipGear.divingBell ? 5 : 0));
        if (act === 'dial') {
          d.dials[dialIdx] = (d.dials[dialIdx] + 1) % 3;
          d.oxy = Math.max(0, d.oxy - 3.5);
          d.unlocked = d.dials[0] === 0 && d.dials[1] === 0 && d.dials[2] === 0;
          Sfx.play(d.unlocked ? 'rare' : 'tick');
          if (d.unlocked) this.tell('三道潮汐水压符印共鸣对齐，尘封石门缓缓开启！', 3.4);
        } else if (act === 'deeper') {
          if (d.stage === 1 && !d.unlocked) return this.tell('前方石门被潮汐机关封锁，请先拨动三枚符印至对齐态', 3, true);
          d.stage = Math.min(2, d.stage + 1);
          d.oxy = Math.max(0, d.oxy - pressureCost);
          Sfx.play('plop');
        } else if (act === 'salvage') {
          if (site.kind === 'sanctum' && d.stage >= 2 && !profile.ending) {
            return; // 圣殿核心由三种结局按钮触发
          }
          const cooling = profile.dives[site.id] > profile.clock;
          const gotClue = site.clue && addClue(profile, site.clue);
          if (!cooling) {
            profile.coins += site.coins;
            for (const [itemId, amt] of site.rewards) {
              if (this.room > 0) {
                const take = Math.min(this.room, amt);
                profile.cargo[itemId] = (profile.cargo[itemId] || 0) + take;
              }
            }
            profile.dives[site.id] = profile.clock + world.day;
          }
          this.diving = null; this.open(null);
          Sfx.play('rare'); this.save();
          this.tell((cooling ? '再次勘探了' + site.name : '打捞成功！海币 +' + site.coins) + (gotClue ? '，获【' + world.clues[site.clue].name + '】' : ''), 4.2);
          return;
        }
        if (d.oxy <= 0) {
          this.diving = null; this.open(null);
          this.damage(14); Sfx.play('splash');
          this.tell('氧气耗尽紧急上浮，水压冲击造成轻微损血/船损', 3.6, true);
        }
        UI.dirty();
      },
      chooseEnding(kind) {
        const profile = this.profile;
        if (!this.diving || this.diving.site.id !== 'sanctum') return;
        if (kind === 'seal' && !profile.clues.includes('scholarCodex')) {
          return this.tell('需先与古籍学者沈墨整理出【古籍学者考据总卷】，方知晓重启远古封印的铭文', 4, true);
        }
        profile.ending = kind;
        profile.dives.sanctum = profile.clock + world.day;
        if (kind === 'return') {
          profile.coins += 1280;
          profile.rep += 5;
          if (this.room > 0) profile.cargo.relicBronze = (profile.cargo.relicBronze || 0) + Math.min(this.room, 2);
          this.endingInfo = {
            title: '结局一  ·  远渡归航',
            sub: '不触碰圣殿核心，携古物与远古航海图籍从容返航',
            body: '你带走了散落在神殿回廊的古铜珍宝与失传海图，却未惊动圣殿中央沉睡的能量宝核。亚特兰蒂斯依旧静卧深渊，留给后世水手无尽遐想；而你的名字已成为四海传颂的远航传奇。大洋依旧辽阔，你可随时继续捕鱼、经商与探索。'
          };
        } else if (kind === 'power') {
          profile.coins += 960;
          profile.rep += 3;
          this.endingInfo = {
            title: '结局二  ·  承墟之力',
            sub: '激活并执掌亚特兰蒂斯宝核，驾驭洋流与风暴',
            body: '你伸手握住了圣殿中央跃动的以太晶核。古老的潮汐之力随船骨蔓延——从此风暴与黑脊乱流在你面前平息，海图亦能感知四海鱼群与海底沉船的脉动。各港水手与学者望向你的目光充满敬畏，整片开放大洋仍任你驰骋。'
          };
        } else {
          profile.coins += 1500;
          profile.rep += 8;
          this.endingInfo = {
            title: '结局三  ·  永沉归寂',
            sub: '依考据总卷重启三道远古符印，令深渊之力永久安眠',
            body: '你读懂了亚特兰蒂斯先民昔日的敬畏与悔恨，按沈墨考据出的铭文次序重铸圣殿封印。刺目的光芒化作温和的深海微澜，足以撕裂大洋的失控能量彻底归于沉寂。传说画上了最安宁的句号，而人间烟火的航程仍在继续。'
          };
        }
        this.diving = null;
        Sfx.play('result');
        this.open('ending');
        this.updateLocation();
        this.save();
      },
      walk(dt) {
        const foot = this.pos, land = this.land, sin = Math.sin(foot.yaw), cos = Math.cos(foot.yaw);
        const stride = dt * (3.2 + 2.2 * sm(.65, 1, Math.hypot(this.stick.x, this.stick.y)));
        const stepX = (this.stick.x * cos + this.stick.y * sin) * stride;
        const stepZ = (this.stick.x * sin - this.stick.y * cos) * stride;
        if (stepX === 0 && stepZ === 0) return;
        const fromX = foot.x, fromZ = foot.z;
        const resolved = world.resolveFoot(land, foot, stepX, stepZ, this.profile.beached);
        foot.x = resolved.x; foot.z = resolved.z;
        this.steps += Math.hypot(foot.x - fromX, foot.z - fromZ);
        if (this.steps - footstep > 1.8 || this.steps < footstep) {
          Sfx.play(world.onPier(land, world.local(land, foot)) ? 'stepWood' : 'stepGravel', { gain: .21 }); footstep = this.steps;
        }
        if (this.visit()) this.save();
      },
      sail(dt) {
        const profile = this.profile, ship = this.pos;
        const spec = world.vessels[profile.vessel] || world.vessels.skiff;
        const stormDrag = profile.shipGear.stormSail ? .09 : .2;
        const sailWindBonus = spec.sails ? clamp(this.weather.wind * .12, 0, 1.8) : 0;
        const speedMax = (this.rowing ? spec.speed : spec.speed + profile.engine * 3.6 + sailWindBonus);
        const throttle = this.cruise ? Math.max(.82, this.stick.y) : this.stick.y;
        const reverseMax = this.rowing ? 2.45 : 5.4;
        const target = throttle * (throttle < 0 ? reverseMax : speedMax) * (1 - this.weather.storm * stormDrag);
        this.speed += (target - this.speed) * (1 - Math.exp(-dt * (Math.abs(target) < Math.abs(this.speed) ? 2.4 : 1.1)));
        const turnRate = spec.turn * (1 - .42 * Math.abs(this.speed) / Math.max(speedMax, 1));
        ship.yaw = world.angle(ship.yaw + this.stick.x * dt * turnRate);

        const next = world.ahead(ship, ship.yaw, this.speed * dt);
        const driftScale = (this.weather.shelter || Math.abs(this.speed) < .8 ? 0 : dt * (.5 + this.weather.storm)) * (profile.shipGear.stormSail ? .55 : 1);
        next.x += this.area.flow[0] * driftScale;
        next.z += this.area.flow[1] * driftScale;
        if (this.weather.vortex > 0) {
          const center = this.area === world.abyss ? world.abyss : world.trench;
          const pull = world.bearing(ship, center) + (this.area === world.abyss ? 1.42 : 1.16);
          const vForce = this.weather.vortex * (profile.shipGear.stormSail ? 3.1 : 5.6) * dt;
          next.x += Math.sin(pull) * vForce;
          next.z -= Math.cos(pull) * vForce;
        }
        const hit = world.shipCollide(next, ship.yaw, profile.vessel, this.traffic);
        if (!hit) {
          this.profile.sailed += world.distance(ship, next);
          Object.assign(ship, next);
          return;
        }
        const moveX = next.x - ship.x, moveZ = next.z - ship.z;
        const headDot = -(Math.sin(ship.yaw) * hit.nx + (-Math.cos(ship.yaw)) * hit.nz);
        // 斜角擦碰：沿障碍物切线平滑偏转滑行，避免擦到岸边或船只就僵硬卡死
        if (hit.reason !== 'edge' && headDot < .74) {
          const proj = moveX * hit.nx + moveZ * hit.nz;
          const slide = {
            x: ship.x + (moveX - proj * hit.nx) * .82 + hit.nx * .08,
            z: ship.z + (moveZ - proj * hit.nz) * .82 + hit.nz * .08
          };
          if (!world.shipCollide(slide, ship.yaw, profile.vessel, this.traffic)) {
            this.profile.sailed += world.distance(ship, slide);
            Object.assign(ship, slide);
            this.speed *= .84;
            const cross = Math.sin(ship.yaw) * hit.nz - (-Math.cos(ship.yaw)) * hit.nx;
            ship.yaw = world.angle(ship.yaw + Math.sign(cross || 1) * dt * .95);
            if (knock <= 0 && Math.abs(this.speed) > 7.5) {
              knock = 1.4; this.shake = .18;
              this.damage((Math.abs(this.speed) - 6.5) * .85);
              Sfx.play('stepWood');
            }
            return;
          }
        }
        const impact = Math.abs(this.speed);
        this.speed = 0; this.cruise = false; this.shake = .32;
        const pushOut = { x: ship.x + hit.nx * .22, z: ship.z + hit.nz * .22 };
        if (world.inside(pushOut) && !world.shipCollide(pushOut, ship.yaw, profile.vessel, this.traffic)) {
          Object.assign(ship, pushOut);
        }
        if (knock <= 0) {
          knock = 1.8;
          const msg = hit.reason === 'edge' ? '已到已知海图外缘，请调转船首'
            : hit.reason === 'ship' ? '与海上船只擦撞，请保持航道间距'
            : hit.reason === 'pier' ? '船舷抵近栈桥，可抛锚靠港或倒船'
            : impact > 6 ? '触礁受损！请倒船脱浅或登岸' : '水浅近岸，可抛锚上岸或倒船';
          this.tell(msg, 2.6, true);
          if (hit.reason !== 'edge' && impact > 6) { this.damage((impact - 4) * 1.85); Sfx.play('splash'); }
        }
      },
      damage(amount) {
        const profile = this.profile;
        const spec = world.vessels[profile.vessel] || world.vessels.skiff;
        const armorMult = this.rowing ? 1.26 : Math.max(.28, (1 - spec.armor) * (1 - profile.keel * .16));
        profile.hull -= amount * armorMult;
        profile.vesselHulls[profile.vessel] = Math.max(.01, profile.hull);
        this.hurt = .4;
        if (profile.hull > 0) return;
        const port = world.byId[profile.lastPort];
        this.wreck = { lost: world.count(profile.cargo), cost: Math.ceil(profile.coins * .1), port: port ? port.port : world.haven.name, area: this.area.name };
        profile.wrecks++; profile.cargo = {}; profile.coins -= this.wreck.cost; profile.hull = 100;
        profile.vesselHulls[profile.vessel] = 100;
        profile.mark = null;
        if (port) { profile.ship = rig(port); profile.foot = null; profile.beached = false; }
        else { strand(profile); profile.hull = 66; profile.vesselHulls.skiff = 66; }
        this.gear = null; this.prize = null; this.diving = null; this.helm = false; this.cruise = false; this.speed = 0; this.look = 0; this.pitch = -.115;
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
        gear.phase = 'fight'; gear.time = 0; gear.tension = .24; gear.progress = .09;
        const rodLv = this.profile.explorer.proRod || 0;
        gear.id = world.fishAt(gear.area, this.weather.hour, this.weather.rain, false, gear.school, rodLv);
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
        const rodLv = profile.explorer.proRod || 0;
        for (let index = 0; index < amount; index++) {
          const id = net ? world.fishAt(gear.area, this.weather.hour, this.weather.rain, true, gear.school, rodLv) : gear.id;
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
        const rodLv = this.profile.explorer.proRod || 0;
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
        } else if (gear.phase === 'bite' && gear.time > 2.7 + rodLv * .45) this.release('鱼松口了，见漂下沉就提竿');
        else if (gear.phase === 'fight') {
          const force = clamp(world.fish[gear.id][1] / 270);
          gear.run = Math.sin(gear.time * 3.5) > .54;
          const strainResist = 1 - rodLv * .14;
          gear.tension = Math.max(0, gear.tension + dt * (this.reeling ? (.28 + force * .14 + (gear.run ? .38 : 0)) * strainResist : -.62));
          gear.progress += dt * (this.reeling ? (.41 + rodLv * .05 - force * .1) * (gear.run ? .52 : 1) : -.06);
          if (this.reeling && lastReel <= 0) { Sfx.play('reel', { gain: .4 }); lastReel = .56; }
          if (gear.tension >= 1) { Sfx.play('lineSnap'); this.release('鱼线断了，拉力过高时松手'); }
          else if (gear.time > 22 || gear.progress < -.12) this.release('鱼脱钩了');
          else if (gear.progress >= 1) this.landCatch();
        }
      },
      update(dt) {
        if (!this.active || dt <= 0) return;
        if (this.notice && (this.notice.time -= dt) <= 0) { this.notice = null; if (this.panel) UI.dirty(); }
        if (this.panel === 'dive' && this.diving) {
          const suit = this.profile.explorer.diveSuit || 0;
          const drain = 1 + Math.max(0, this.diving.site.tier * .45 - suit * .22 - (this.profile.shipGear.divingBell ? .35 : 0));
          this.diving.oxy = Math.max(0, this.diving.oxy - dt * drain);
          this.profile.clock += dt * .35;
          view.update(this, dt, false);
          UI.dirty();
          if (this.diving.oxy <= 0) {
            this.diving = null; this.open(null);
            this.damage(12); Sfx.play('splash');
            this.tell('氧气耗尽紧急浮出水面！', 3.4, true);
          }
          return;
        }
        if (this.panel) return;
        const profile = this.profile;
        this.waking = Math.max(0, this.waking - dt);
        if (this.waking > 0) UI.dirty();
        elapsed += dt; profile.clock += dt; knock -= dt; lastReel -= dt;
        this.shake = Math.max(0, this.shake - dt * 1.4);
        if (this.prize && (this.helm || (this.prize.time -= dt) <= 0)) this.prize = null;
        this.hurt = Math.max(0, this.hurt - dt); this.flash = Math.max(0, this.flash - dt * 3.8);
        if (this.land) this.walk(dt);
        else if (this.helm) this.sail(dt);
        else if (this.gear) this.fish(dt);
        this.updateLocation();
        const area = this.area, weather = this.weather;
        const steadyCompass = profile.shipGear.currentProbe || profile.explorer.compassGear || profile.clues.includes('scholarCodex');
        this.compassJitter = (!steadyCompass && weather.fog > .55)
          ? Math.sin(profile.clock * 2.3) * .38 * weather.fog + Math.cos(profile.clock * 3.7) * .21 * weather.fog
          : 0;
        if (!profile.waters.includes(area.id)) {
          profile.waters.push(area.id); this.save();
          const label = area === world.abyss && weather.abyssEye ? area.innerName : area.name;
          this.tell(label + '  ·  ' + (weather.abyssEye ? area.innerSea : area.sea), 3.8, area.stars >= 4 && !weather.abyssEye);
        }
        if (profile.mark && world.distance(this.pos, profile.mark) < 13) {
          profile.mark = null; this.tell('已抵达航标'); this.save();
        }
        if (weather.rain > .8 && this.flash === 0 && Math.random() < dt * .13) { this.flash = 1; Sfx.play('thunder'); }
        if (this.risk && !this.panel) this.damage(this.risk * dt * (this.helm ? 1 : 1.12));
        if (elapsed >= (this.risk ? 4 : 9)) this.save();
        view.update(this, dt, this.panel === 'wreck');
        const spec = world.vessels[profile.vessel] || world.vessels.skiff;
        const drive = spec.motor && this.helm && !this.panel ? .08 + .92 * clamp(Math.abs(this.speed) / 26) : 0;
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
