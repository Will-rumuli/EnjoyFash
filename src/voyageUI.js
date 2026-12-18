'use strict';

const VoyageUI = (() => {
  const world = VoyageWorld, { TAU, clamp } = PG;
  const ink = '#0b2630', pearl = '#f0f7f4', mist = '#b3cbd0', mint = '#7ce5d0', coral = '#ff9681';
  const hairline = 'rgba(202,233,232,.27)', clear = 'rgba(5,24,34,.77)';
  const pad = () => ({ x: 143 + UI.safeL, y: UI.H - UI.safeB - 134, radius: 86 });
  const label = (text, left, top, size = 19, color = pearl, align = 'left', weight = '600') =>
    UI.text(String(text), left, top, { size, color, align, weight, shadow: false });
  const middle = (text, left, top, size, color, weight) => label(text, left, top, size, color, 'center', weight);
  const grad = (top, height, from, to) => UI.vgrad(top, height, from, to);
  const degrees = value => (Math.round(value / Math.PI * 180) + 360) % 360;
  const two = value => ('0' + Math.floor(value)).slice(-2);
  const clock = hour => two(hour) + ':' + two(hour * 60 % 60);
  const range = length => length < 1000 ? Math.round(length) + ' m' : (length / 1000).toFixed(2) + ' km';
  const alignAngle = (mode, target) => world.angle(world.bearing(mode.pos, target) - mode.yaw);
  let transform = null;
  function line(points, color, width = 1.5, close = false, fill) {
    const ctx = UI.ctx;
    ctx.beginPath(); ctx.moveTo(points[0], points[1]);
    for (let at = 2; at < points.length; at += 2) ctx.lineTo(points[at], points[at + 1]);
    if (close) ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (color) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); }
  }
  function circle(left, top, radius, fill, color, width = 1.5, from = 0, to = TAU) {
    const ctx = UI.ctx;
    ctx.beginPath(); ctx.arc(left, top, radius, from, to);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (color) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); }
  }
  function icon(name, left, top, size, color = pearl) {
    const ctx = UI.ctx;
    ctx.save(); ctx.translate(left, top); ctx.scale(size / 32, size / 32); ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = color; ctx.fillStyle = color;
    const path = (...points) => line(points, color, 2.1);
    const ring = (east, north, radius) => circle(east, north, radius, null, color, 2.1);
    if (name === 'chart') {
      path(-13, -9, -5, -13, 5, -9, 13, -13, 13, 9, 5, 13, -5, 9, -13, 13, -13, -9); path(-5, -12, -5, 9); path(5, -9, 5, 12);
    } else if (name === 'log') {
      UI.rr(-11, -13, 22, 26, 3); ctx.stroke(); path(-5, -12, -5, 12); path(-1, -6, 6, -6); path(-1, 0, 5, 0);
    } else if (name === 'pause') {
      UI.fillRR(-9, -11, 6, 22, 2, color); UI.fillRR(3, -11, 6, 22, 2, color);
    } else if (name === 'wheel') {
      ring(0, 0, 11); ring(0, 0, 3);
      for (let index = 0; index < 8; index++) { ctx.rotate(TAU / 8); path(0, -3.1, 0, -15); }
    } else if (name === 'anchor') {
      ring(0, -10, 3.5); path(0, -6, 0, 13); path(-6, -3, 6, -3);
      path(-13, 4, -10, 9, 0, 14, 10, 9, 13, 4); path(-13, 9, -13, 3, -8, 5); path(13, 9, 13, 3, 8, 5);
    } else if (name === 'rod') {
      path(-13, 13, -3, -5, 3, -11, 10, -12); path(10, -12, 10, 4); ring(-5, 5, 3.1);
      circle(6, 6, 4, null, color, 2.1, 0, Math.PI * 1.1); path(10, 3, 10, 6);
    } else if (name === 'net') {
      path(-14, -9, -9, 7, 0, 13, 9, 7, 14, -9, 0, -5, -14, -9);
      path(-7, -7, 7, 8); path(-13, -6, 0, 10); path(7, -7, -7, 8); path(13, -6, 0, 10); path(1, -5, -9, 4); path(-1, -5, 9, 4);
      for (const across of [-12, 0, 12]) circle(across, across ? -9 : -5, 2.4, color);
    } else if (name === 'boat') {
      path(-14, 2, 0, -3, 14, 2, 9, 10, -9, 10, -14, 2); path(-8, 0, -8, -8, 8, -8, 8, 0); path(0, -8, 0, -13); path(0, -3, 0, 9);
    } else if (name === 'shop') {
      path(-13, -3, -9, -12, 9, -12, 13, -3, -13, -3); path(-10, 1, -10, 12, 10, 12, 10, 1); path(-3, 12, -3, 4, 3, 4, 3, 12);
      path(-3, -11, -5, -4); path(3, -11, 5, -4);
    } else if (name === 'shore') {
      path(-12, 12, -12, -12, 9, -8, -12, -2); path(-15, 13, 13, 13); path(1, 2, 13, 2, 8, -3); path(13, 2, 8, 7);
    } else if (name === 'cargo') {
      path(-12, -7, 0, -13, 12, -7, 12, 7, 0, 13, -12, 7, -12, -7, 0, -1, 12, -7); path(0, -1, 0, 13); path(-6, -10, 6, -4);
    } else if (name === 'sun') {
      ring(0, 0, 6); for (let index = 0; index < 8; index++) { ctx.rotate(TAU / 8); path(0, -10, 0, -14); }
    } else if (name === 'wind') {
      path(-13, -5, 3, -5, 7, -9, 4, -12, 0, -11); path(-10, 1, 10, 1, 13, -2, 12, -5); path(-12, 7, 4, 7, 6, 11, 2, 13);
    } else if (name === 'close') { path(-8, -8, 8, 8); path(-8, 8, 8, -8); }
    else if (name === 'back') path(5, -10, -6, 0, 5, 10);
    else if (name === 'next') path(-5, -10, 6, 0, -5, 10);
    else if (name === 'aim') { ring(0, 0, 10); path(-14, 0, -6, 0); path(14, 0, 6, 0); path(0, -14, 0, -6); path(0, 14, 0, 6); }
    else if (name === 'reel') { ring(-2, 0, 10); ring(-2, 0, 6); path(-2, 0, 11, -6); circle(11, -6, 3, color); }
    ctx.restore();
  }
  function region(mode, id, left, top, width, height, tap, hold) {
    const generation = mode.generation, frame = transform;
    const valid = () => mode.active && !Game.modal && mode.generation === generation;
    const ratio = frame ? frame.scale : 1, offX = frame ? frame.left : 0, offY = frame ? frame.top : 0;
    UI.region(offX + left * ratio, offY + top * ratio, width * ratio, height * ratio, {
      __id: id,
      down: () => { if (hold && valid()) hold(true); },
      up: () => { if (hold && valid()) hold(false); },
      tap: (touchX, touchY) => { if (!tap || !valid()) return; tap((touchX - offX) / ratio, (touchY - offY) / ratio); }
    });
  }
  function key(mode, id, left, top, width, height, title, action, glyph, style = '') {
    const pressed = UI.pressed(id), bright = style === 'primary', bad = style === 'danger';
    const foreground = bright ? ink : bad ? coral : action ? pearl : '#89a4aa';
    const color = bright ? grad(top, height, '#acf0df', '#5dc7b7') : pressed ? '#294e58' : grad(top, height, 'rgba(32,62,73,.94)', 'rgba(10,35,46,.94)');
    const offset = pressed ? 2 : 0, radius = Math.min(16, height * .3);
    UI.fillRR(left, top + 3, width, height, radius, 'rgba(2,12,19,.6)');
    UI.fillRR(left, top + offset, width, height, radius, color, bright ? '#d5fff4' : bad ? '#b7665c' : hairline, 1.3);
    const centerX = left + width / 2, centerY = top + height / 2 + offset;
    if (glyph) icon(glyph, title ? centerX - UI.measure(title, 20, '700') * .5 - 10 : centerX, centerY, title ? 25 : 27, foreground);
    if (title) middle(title, centerX + (glyph ? 17 : 0), centerY + .5, height > 54 ? 21 : 19, foreground, '700');
    if (action) region(mode, id, left, top, width, height, action);
  }
  function wheelKey(mode, id, left, top, title, glyph, action, hold) {
    const pressed = UI.pressed(id), center = top + (pressed ? 3 : 0);
    circle(left, top + 5, 72, 'rgba(2,17,26,.54)');
    circle(left, center, 71, grad(center - 72, 144, '#e2efed', '#688d91'), '#203c45', 2);
    circle(left, center, 66, '#163a43', '#244853', 2);
    circle(left, center, 61, grad(center - 60, 120, pressed ? '#45a899' : '#84e4d0', '#239a92'), '#99e9d8', 2);
    circle(left, center, 55, null, 'rgba(228,255,251,.5)', 1.25, -2.69, -.47);
    icon(glyph, left, center - 13, 39, '#0c3038'); middle(title, left, center + 26, 23, '#0d3036', '800');
    region(mode, id, left - 71, top - 71, 142, 142, action, hold);
  }
  function stars(left, top, amount, size = 14, slots = 5) {
    const gap = size * 1.23, tint = amount >= 4 ? coral : mint;
    for (let index = 0; index < slots; index++) {
      const points = [];
      for (let corner = 0; corner < 10; corner++) {
        const theta = corner * TAU / 10, radius = size * (corner % 2 ? .24 : .52);
        points.push(left + index * gap + Math.sin(theta) * radius, top - Math.cos(theta) * radius);
      }
      line(points, null, 0, true, index < amount ? tint : 'rgba(205,231,231,.24)');
    }
  }
  function joystick(mode) {
    const { x: left, y: top, radius } = pad(), ctx = UI.ctx;
    circle(left, top, radius + 12, 'rgba(6,23,32,.32)', 'rgba(205,235,237,.39)', 1.6);
    circle(left, top, radius, 'rgba(8,32,42,.29)', 'rgba(232,241,241,.3)');
    ctx.save(); ctx.translate(left, top);
    for (let index = 0; index < 32; index++) {
      ctx.rotate(TAU / 32);
      if (index % 8 === 7) line([-6, -72, 0, -79, 6, -72], pearl, 2.7);
      else line([0, -90, 0, -94], 'rgba(226,248,245,.55)', 1.8);
    }
    ctx.restore();
    const knobX = left + mode.stick.x * 66, knobY = top - mode.stick.y * 66;
    circle(knobX, knobY + 4, 42, 'rgba(8,24,28,.5)');
    circle(knobX, knobY, 42, grad(knobY - 40, 80, '#689299', '#173841'), '#c4dcdb', 2);
    circle(knobX, knobY, 34, grad(knobY - 36, 72, '#30555c', '#0e2935'), '#54777e', 1.8);
    circle(knobX, knobY, 13, null, mint, 2); circle(knobX, knobY, 4, mint);
  }
  function compass(mode, center, width) {
    const yaw = degrees(mode.yaw), ctx = UI.ctx;
    ctx.save(); ctx.beginPath(); ctx.rect(center - width / 2, 12, width, 65); ctx.clip();
    const names = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    for (let step = -41; step <= 41; step++) {
      const heading = (yaw + step + 360) % 360, across = center + step * 5;
      if (heading % 5) continue;
      ctx.globalAlpha = 1 - Math.min(1, Math.abs(step) / (width / 10)) ** 3;
      line([across, 21, across, heading % 15 ? 26 : 32], pearl, heading % 15 ? 1.2 : 2);
      if (!(heading % 45) && Math.abs(step) > 9) middle(names[heading / 45], across, 49, 18, pearl);
    }
    ctx.restore();
    line([center - 5, 18, center, 27, center + 5, 18], null, 0, true, mint);
    UI.fillRR(center - 43, 34, 86, 34, 9, clear, hairline);
    middle(('00' + yaw).slice(-3) + '°', center, 51, 22, pearl, '700');
    region(mode, 'vBearing', center - width / 2, 8, width, 66, () => { if (!mode.gear) { mode.look = 0; mode.pitch = -.115; } });
  }
  function status(mode, left, right) {
    const ctx = UI.ctx, { profile, area, weather } = mode;
    ctx.fillStyle = grad(0, 132, 'rgba(5,24,38,.66)', 'rgba(3,24,42,0)'); ctx.fillRect(0, 0, UI.W, 132);
    key(mode, 'vPause', left, 25, 60, 60, '', () => mode.open('pause'), 'pause');
    const name = mode.land ? mode.land.port || mode.land.name : (area === world.abyss && weather.abyssEye ? area.innerName : area.name);
    label(name, left + 78, 35, 25, pearl, 'left', '700');
    stars(left + 93 + UI.measure(name, 25, '700'), 35, weather.abyssEye ? 1 : area.stars, 13);
    const compassExtra = !mode.land && profile.explorer.compassGear ? '   水深 ' + Math.round(12 + area.stars * 8) + 'm' : '';
    label(clock(weather.hour) + '   ' + weather.name + '   ' + weather.wind.toFixed(1) + ' m/s' + compassExtra, left + 78, 67, 18, '#edf5f4');
    const narrow = right - left < 860, buttonWidth = narrow ? 61 : 112;
    key(mode, 'vChart', right - buttonWidth * 2 - 12, 25, buttonWidth, 56, narrow ? '' : '海图', () => mode.open('chart'), 'chart');
    const logTitle = narrow ? '' : (profile.quests.length ? '航志·' + profile.quests.length : '航志');
    key(mode, 'vLog', right - buttonWidth, 25, buttonWidth, 56, logTitle, () => mode.open('log'), 'log');
    const low = left + 299, high = right - buttonWidth * 2 - 32;
    const width = Math.min(384, high - low);
    if (width > 103) compass(mode, clamp(UI.W / 2, low + width / 2, high - width / 2), width);
    const bottom = UI.H - UI.safeB - 28, middleX = UI.W * .5;
    if (!mode.gear) {
      UI.fillRR(middleX - 216, bottom - 45, 432, 43, 14, clear, hairline);
      icon('boat', middleX - 188, bottom - 24, 24, profile.hull < 34 ? coral : mint);
      label(Math.ceil(profile.hull) + '%', middleX - 166, bottom - 23, 19, profile.hull < 34 ? coral : pearl);
      UI.fillRR(middleX - 110, bottom - 27, 54, 7, 3.5, '#47636c');
      UI.fillRR(middleX - 110, bottom - 27, 54 * profile.hull / 100, 7, 3.5, profile.hull < 34 ? coral : mint);
      line([middleX - 42, bottom - 36, middleX - 42, bottom - 12], hairline);
      icon('cargo', middleX - 18, bottom - 24, 22, mist);
      label(world.count(profile.cargo) + '/' + world.capacity(profile), middleX + 2, bottom - 23, 19, pearl);
      line([middleX + 82, bottom - 36, middleX + 82, bottom - 12], hairline);
      label(profile.coins + ' 币', middleX + 148, bottom - 23, 18, mint, 'center', '700');
      region(mode, 'vHold', middleX - 216, bottom - 49, 432, 53, () => mode.open('log'));
    }
  }
  function navigation(mode) {
    if (mode.gear) return;
    const { pos, profile, land } = mode;
    let target = profile.mark, title = '航标', glyph = 'shore';
    if (!target && land) {
      if (land.site && !profile.notes.includes(land.id) && (mode.nearBoat || Math.abs(alignAngle(mode, land.site)) < 1.1)) {
        target = land.site; title = '旧观测台'; glyph = 'log';
      } else if (land.port && !mode.shop && Math.abs(alignAngle(mode, land.market)) < .94) {
        target = land.market; title = '鱼市'; glyph = 'shop';
      } else if (!mode.nearBoat) { target = pos.entry; title = '返船'; glyph = 'boat'; }
    } else if (!target && !mode.landing) {
      const port = world.portAt(pos, 320);
      if (port && Math.abs(alignAngle(mode, port.dock)) < 1.23) { target = port.berth; title = port.port; }
    }
    if (!target) return;
    const delta = alignAngle(mode, target), edge = Math.min(UI.W * .34, 447), center = UI.W / 2;
    const across = center + clamp(delta / 1.15, -1, 1) * edge, top = mode.risk ? 171 : 130;
    const text = title + '  ' + range(world.distance(pos, target)), width = UI.measure(text, 18, '600') + 53;
    UI.fillRR(across - width / 2, top - 18, width, 38, 19, clear, hairline);
    icon(Math.abs(delta) > 1.15 ? delta < 0 ? 'back' : 'next' : glyph, across - width / 2 + 21, top, 21, mint);
    label(text, across - width / 2 + 38, top + 1, 18);
    if (Math.abs(delta) < .96) line([across - 5, top + 25, across, top + 31, across + 5, top + 25], mint, 2);
  }
  function badge(text, center, top, warning) {
    const width = UI.measure(text, 19, '600') + 43;
    UI.fillRR(center - width * .5, top - 21, width, 42, 14, warning ? 'rgba(81,26,29,.93)' : 'rgba(6,32,42,.9)', warning ? 'rgba(247,145,119,.73)' : hairline);
    middle(text, center, top, 19, warning ? '#ffd2c6' : pearl);
  }
  function fishing(mode, right, bottom) {
    const gear = mode.gear, phase = gear.phase, center = UI.W / 2;
    const left = center - 201, top = bottom - 108, meter = top + 65;
    let title = '抛投中', button = '等待', glyph = 'rod', tap, hold;
    if (phase === 'wait') title = '等鱼咬钩  ·  漂沉时提竿';
    if (phase === 'bite') { title = '咬钩了！'; button = '提竿'; tap = () => mode.hook(); }
    if (phase === 'net') { title = '指针到青色区时收网'; button = '收网'; glyph = 'net'; tap = () => mode.haul(); }
    if (phase === 'haul') { title = '起网中'; button = '起网'; glyph = 'net'; }
    if (phase === 'fight') {
      title = gear.tension > .74 ? '拉力过高，松手放线' : gear.run ? '鱼在挣扎，注意拉力' : '按住收线，拉力高时松手';
      button = '收线'; glyph = 'reel'; hold = value => { mode.reeling = value; };
    }
    UI.fillRR(left, top, 402, 96, 19, clear, hairline);
    middle(title, center, top + 28, 21, gear.tension > .74 ? coral : pearl, '700');
    if (phase === 'fight') {
      label('拉力', left + 22, meter, 17, mist);
      UI.fillRR(left + 70, meter - 6, 311, 12, 6, '#435862');
      if (gear.tension > 0) UI.fillRR(left + 70, meter - 6, 311 * gear.tension, 12, 6, gear.tension > .74 ? coral : mint);
      circle(right - 75, bottom - 76, 79, null, mint, 5, -TAU * .25, -TAU * .25 + TAU * clamp(gear.progress));
    } else if (phase === 'net') {
      UI.fillRR(left + 23, meter - 6, 356, 12, 6, '#4a6672');
      UI.fillRR(center - 64, meter - 6, 128, 12, 6, mint);
      UI.fillRR(left + 19 + gear.sweep * 356, meter - 14, 8, 28, 4, '#fff');
    } else if (phase === 'bite') {
      UI.fillRR(left + 23, meter - 6, 356 * (1 - gear.time / 2.7), 12, 6, coral);
    } else middle(gear.school ? '鱼群活跃' : gear.area.name, center, meter, 19, mint);
    if (phase !== 'haul') key(mode, 'vCancel', right - 150, bottom - 227, 150, 54, gear.kind === 'net' ? '撤网' : '收竿', () => mode.release());
    wheelKey(mode, 'vReel' + phase, right - 75, bottom - 76, button, glyph, tap, hold);
  }
  function controls(mode) {
    const left = UI.safeL + 24, inset = Math.max(26, UI.safeL + 8, UI.safeR - UI.safeW + 8);
    const right = UI.W - inset, bottom = UI.H - UI.safeB - 36, center = UI.W / 2, padPos = pad();
    status(mode, left, UI.W - Math.max(24, UI.safeR + UI.gameButtonW + 12)); navigation(mode);
    if (mode.hurt > 0 && mode.profile.hull < 36) {
      const ctx = UI.ctx;
      ctx.fillStyle = grad(0, 140, 'rgba(194,55,35,.39)', 'rgba(182,53,32,0)'); ctx.fillRect(0, 0, UI.W, 140);
    }
    if (mode.risk) badge('海损  ·  船况 ' + Math.ceil(mode.profile.hull) + '%   请驶离' + mode.area.name, center, 101, true);
    else if (mode.helm && mode.speed > 2) {
      const ahead = world.areaAt(world.ahead(mode.pos, mode.pos.yaw, Math.min(126, mode.speed * 7)));
      if (ahead.stars >= 4 && ahead !== mode.area) badge('前方 ' + ahead.stars + ' 星险区  ·  ' + ahead.name, center, 101, true);
    }
    if (mode.gear) { fishing(mode, right, bottom); return; }
    joystick(mode);
    const caption = mode.land ? '步行' : mode.helm ? (mode.cruise ? '定速  ' : '') + Math.abs(mode.speed * 1.944).toFixed(1) + ' 节' : '已抛锚';
    const width = Math.max(101, UI.measure(caption, 19, '600') + 40);
    UI.fillRR(padPos.x - width / 2, padPos.y - 154, width, 37, 16, clear, hairline);
    middle(caption, padPos.x, padPos.y - 135, 19, pearl);
    if (mode.land) {
      if (mode.nearBoat) wheelKey(mode, 'vBoard', right - 75, bottom - 76, '登船', 'boat', () => mode.board());
      let row = bottom - (mode.nearBoat ? 228 : 86), countAct = 0;
      const shownPanels = new Set();
      function action(id, title, callback, glyph, panelTag) {
        if (countAct >= 4) return;
        if (panelTag && shownPanels.has(panelTag)) return;
        if (panelTag) shownPanels.add(panelTag);
        key(mode, id, right - 196, row, 196, 62, title, callback, glyph, 'primary');
        row -= 72; countAct++;
      }
      if (mode.find) {
        const id = mode.find.id;
        const name = id === 'camp' ? mode.profile.camp ? '营地休息' : '搭建营地' : id === 'relic' ? '查看遗物' : '拾取' + world.items[id][0];
        action('vGather', name, () => mode.gather(), id === 'relic' ? 'log' : 'cargo');
      }
      if (mode.nearBoat && mode.rowing && mode.profile.hull < 100 && (mode.profile.cargo.driftwood || mode.profile.cargo.rope)) {
        action('vPatch', '修补木船', () => mode.patchHull(), 'boat');
      }
      if (mode.wildSite) {
        const ws = mode.wildSite;
        const labelWs = ws.kind === 'lighthouse' ? (mode.profile.repairedLight ? '查看古灯塔' : '修缮古灯塔')
          : ws.kind === 'ruin' ? '探索古石庙' : ws.kind === 'altar' ? '勘察黑曜坛' : '采集珠母池';
        action('vWild', labelWs, () => mode.interactWild(), 'shore');
      }
      if (mode.nearNpc) {
        const npc = mode.nearNpc;
        const panelTag = npc.role === 'fisher' ? 'market' : npc.role === 'captain' ? 'tavern' : npc.role;
        action('vNpc', '交谈 · ' + npc.name, () => mode.talkNpc(), npc.role === 'yard' ? 'boat' : npc.role === 'guild' || npc.role === 'scholar' ? 'log' : 'shop', panelTag);
      }
      if (mode.tavernSpot) action('vTavern', '进海风酒馆', () => mode.open('tavern'), 'sun', 'tavern');
      if (mode.merchantSpot) action('vMerch', '逛' + mode.land.shopTitle, () => mode.open('merchant'), 'shop', 'merchant');
      if (mode.guildSpot) action('vGuild', '航海行会', () => mode.open('guild'), 'log', 'guild');
      if (mode.shipyard) action('vShipyard', '进船厂', () => mode.open('yard'), 'boat', 'yard');
      if (mode.shop) action('vShop', '逛鱼市', () => mode.open('market'), 'shop', 'market');
      if (mode.nearSite) action('vRead', '看铭牌', () => mode.inspect(), 'log');
      if (!mode.nearBoat && countAct === 0) key(mode, 'vFind', right - 152, bottom - 67, 152, 61, '面向船只', () => { mode.pos.yaw = world.bearing(mode.pos, mode.pos.entry); mode.pitch = -.13; }, 'aim');
    } else {
      const vSpec = world.vessels[mode.profile.vessel] || world.vessels.skiff;
      wheelKey(mode, 'vSail', right - 75, bottom - 76, mode.helm ? '抛锚' : mode.rowing ? '划船' : vSpec.sails ? '扬帆' : '开船', mode.helm ? 'anchor' : mode.rowing ? 'boat' : 'wheel', () => mode.toggleHelm());
      let seaTop = bottom - 229;
      if (mode.landing) { key(mode, 'vLand', right - 168, seaTop, 168, 60, mode.landing.port ? '靠港' : '上岸', () => mode.goAshore(), 'shore', 'primary'); seaTop -= 70; }
      if (mode.flotsam) { key(mode, 'vFlot', right - 168, seaTop, 168, 60, '打捞漂流箱', () => mode.salvageFlotsam(), 'cargo', 'primary'); seaTop -= 70; }
      if (mode.encounter) {
        const shortName = mode.encounter.kind === 'beast' ? '沧溟巨兽' : mode.encounter.kind === 'pirate' ? '黑帆海盗' : '海上商船';
        key(mode, 'vEnc', right - 168, seaTop, 168, 60, '应对' + shortName, () => mode.open('encounter'), 'boat', 'primary'); seaTop -= 70;
      }
      if (mode.diveSpot && !mode.helm) {
        key(mode, 'vDive', right - 168, seaTop, 168, 60, '下潜探索', () => mode.startDive(), 'anchor', 'primary'); seaTop -= 70;
      }
      if (mode.profile.hull < 88 && (mode.profile.explorer.repairKit || 0) > 0) {
        key(mode, 'vQuickFix', right - 306, bottom - (mode.helm ? 157 : 233), 135, 58, '抢修×' + mode.profile.explorer.repairKit, () => mode.useRepairKit(), 'boat');
      } else if (Math.abs(mode.look) > .34) {
        key(mode, 'vCenter', right - 306, bottom - (mode.helm ? 157 : 233), 135, 62, '看船首', () => { mode.look = 0; mode.pitch = mode.rowing ? -.21 : -.115; }, 'aim');
      }
      if (mode.helm) {
        key(mode, 'vCruise', right - 306, bottom - 81, 135, 62, mode.cruise ? '手动' : '定速', () => { mode.cruise = !mode.cruise; }, 'wheel');
      } else {
        const cooldown = Math.ceil(mode.profile.nextNet - mode.profile.clock);
        key(mode, 'vLine', right - 306, bottom - 157, 135, 62, '垂钓', () => mode.cast('line'), 'rod');
        key(mode, 'vNet', right - 306, bottom - 81, 135, 62, cooldown > 0 ? cooldown + ' 秒' : '撒网', cooldown > 0 ? null : () => mode.cast('net'), 'net');
        circle(center, UI.H / 2, 3, 'rgba(245,255,255,.8)', 'rgba(23,47,50,.65)');
      }
      if (mode.diveSpot && !mode.notice) badge('水下发现：' + mode.diveSpot.name, center, bottom - 102);
      else if (mode.school && !mode.notice) badge('附近有鱼群', center, bottom - 102);
    }
    if (mode.notice) badge(mode.notice.text, center, mode.prize ? UI.H * .29 : bottom - 102, mode.notice.warning);
    if (mode.error) badge('本机保存失败，请检查存储空间', center, 203, true);
  }
  function paragraph(text, left, top, width, size = 19, color = mist, gap = 29) {
    let current = '', used = 0, next = top;
    for (const ch of text) {
      const advance = ch.charCodeAt(0) < 128 ? size * .58 : size;
      if (used + advance > width) { label(current, left, next, size, color, 'left', '500'); current = ''; used = 0; next += gap; }
      current += ch; used += advance;
    }
    if (current) label(current, left, next, size, color, 'left', '500');
    return next + gap;
  }
  function panel(mode, title, width, height, paint, back) {
    UI.block();
    const ctx = UI.ctx, side = Math.max(20, UI.safeL + 8, UI.safeR - UI.safeW + 10);
    const ratio = Math.min(1.12, (UI.W - 2 * side) / width, (UI.H - UI.safeB - 44) / height);
    const top = (UI.H - UI.safeB - height * ratio) / 2, left = (UI.W - width * ratio) / 2;
    ctx.fillStyle = 'rgba(0,14,24,.52)'; ctx.fillRect(0, 0, UI.W, UI.H);
    transform = { scale: ratio, left, top }; ctx.save(); ctx.translate(left, top); ctx.scale(ratio, ratio);
    UI.fillRR(0, 7, width, height, 28, 'rgba(1,10,19,.46)');
    UI.fillRR(0, 0, width, height, 28, grad(0, height, 'rgba(20,53,65,.987)', 'rgba(7,28,39,.99)'), '#62818a', 1.7);
    line([27, 77, width - 27, 77], hairline);
    if (mode.panel !== 'wreck') key(mode, 'vBack', 22, 14, 53, 48, '', back || (() => mode.open(null)), 'back');
    label(title, mode.panel === 'wreck' ? 31 : 95, 39, 28, pearl, 'left', '700');
    paint(width, height);
    ctx.restore(); transform = null;
  }
  const mapWidth = 688, mapHeight = mapWidth * world.height / world.width, mapScale = mapWidth / (2 * world.width);
  const chartX = point => (point.x + world.width) * mapScale;
  const chartY = point => (point.z + world.height) * mapScale;
  const areaLabels = [[-210, -67], [218, -236], [546, 27], [-152, 434], [-687, 63], [-61, -509], [688, -544], [658, 495]];
  const portLabels = [[-58, -18], [-49, -14], [-14, -28], [33, -32], [-1, 37]];
  let mapSheet, detailed;
  function drawSheet(full) {
    const sheet = Platform.createCanvas(Math.ceil(mapWidth * 1.6), Math.ceil(mapHeight * 1.6)), ctx = sheet.getContext('2d');
    ctx.scale(sheet.width / mapWidth, sheet.height / mapHeight);
    UI.withCtx(ctx, () => {
      ctx.fillStyle = grad(0, mapHeight, '#224c60', '#0e384e'); ctx.fillRect(0, 0, mapWidth, mapHeight);
      for (const land of world.lands) {
        if (!full && !land.port && land !== world.haven) continue;
        for (const size of [1.46, 1.25, 1.1, 1, .86, .61, .34]) {
          const contour = [];
          for (let index = 0; index < 96; index++) {
            const point = world.outline(land, index * TAU / 96, size);
            contour.push(chartX(point), chartY(point));
          }
          const shoal = size > 1, landColor = land.biome === 'snow' ? '#a8bfb9' : land.biome === 'dune' ? '#b9ad89' : '#86a991';
          line(contour, size === 1 ? '#e1d9ac' : 'rgba(207,232,207,.2)', size === 1 ? 1.6 : .8, true,
            shoal ? 'rgba(46,167,165,.14)' : size === 1 ? landColor : 'rgba(12,55,56,.17)');
        }
      }
      for (let across = 0; across < mapWidth; across += mapWidth / 10) line([across, 0, across, mapHeight], 'rgba(203,237,238,.1)', 1);
      for (let row = 0; row < mapHeight; row += mapWidth / 10) line([0, row, mapWidth, row], 'rgba(203,237,238,.1)', 1);
      for (const area of world.areas) {
        if (area.rx) {
          const tint = area.stars >= 4 ? '#ff927e' : '#8be0d5';
          ctx.save(); ctx.translate(chartX(area), chartY(area)); ctx.scale(1, area.rz / area.rx);
          const radius = area.rx * mapScale;
          circle(0, 0, radius, area.stars >= 4 ? 'rgba(168,51,56,.37)' : 'rgba(41,166,166,.18)', tint, 1.35);
          if (area.stars === 5) {
            for (let index = 0; index < 4; index++) circle(0, 0, radius * (.33 + .15 * index), null, 'rgba(255,146,126,.35)', 1.3, index * 2, index * 2 + 4.6);
          }
          ctx.restore();
        }
      }
      if (full) for (const school of world.shoals) {
        const left = chartX(school), top = chartY(school);
        for (const offset of [-3, 3]) circle(left + offset, top + offset * .55, 1.7, '#7ce5d0');
      }
      for (const area of world.areas) {
        const pos = areaLabels[area.index], across = chartX({ x: pos[0] }), north = chartY({ z: pos[1] });
        UI.text(area.name, across, north - 6, { size: 17, color: pearl, weight: '700', align: 'center', stroke: '#17323d', sw: 3.5, shadow: false });
        stars(across - (area.stars - 1) * 7, north + 14, area.stars, 11.4, area.stars);
      }
      world.ports.forEach((port, index) => {
        const across = chartX(port.dock), north = chartY(port.dock), off = portLabels[index];
        circle(across, north, 8, ink, '#f0e5bd'); icon('anchor', across, north, 12, '#fff6cc');
        UI.text(port.port, across + off[0], north + off[1], { align: 'center', size: 17, color: '#fff2cc', stroke: '#203637', sw: 3, weight: '700', shadow: false });
      });
      middle('北', 35, 22, 17, pearl);
      line([28, 61, 35, 36, 42, 61, 35, 56], null, 0, true, '#e6efe7');
      line([25, mapHeight - 30, 25, mapHeight - 24, 25 + mapWidth / 10, mapHeight - 24, 25 + mapWidth / 10, mapHeight - 30], pearl, 2);
      label('200 m', 102, mapHeight - 26, 17);
    });
    return sheet;
  }
  function chart(mode) {
    const profile = mode.profile, full = profile.journal || mode.classic;
    const clueRatio = world.clueProgress(profile);
    const showAbyss = profile.abyssFound || clueRatio >= .25;
    const radar = profile.shipGear.lookout || profile.ending === 'power';
    panel(mode, full ? '旧航海图' : '沿岸海图', 1080, 605, () => {
      const ctx = UI.ctx, pos = mode.pos, target = mode.chosen;
      const rawArea = world.areaAt(target);
      const area = (rawArea === world.abyss && !showAbyss) ? world.areas[7] : rawArea;
      const port = world.portAt(target, 28), forecast = world.climate(profile.clock, area, target, profile);
      label('点选海面或港口设置航标  ·  无强制航线，四海皆可自由远航', 281, 40, 18, mist);
      const left = 24, top = 98;
      if (!mapSheet || detailed !== full) { mapSheet = drawSheet(full); detailed = full; }
      ctx.save(); ctx.translate(left, top); UI.rr(0, 0, mapWidth, mapHeight, 15); ctx.clip();
      ctx.drawImage(mapSheet, 0, 0, mapWidth, mapHeight);
      if (!full) for (const land of world.lands) {
        if (land.port || land === world.haven || world.distance(land, pos) > 240) continue;
        const outline = [];
        for (let index = 0; index < 42; index++) {
          const point = world.outline(land, index * TAU / 42); outline.push(chartX(point), chartY(point));
        }
        line(outline, '#e1d9ac', 1.4, true, '#759889');
      }
      // 随线索拼凑或亲身抵达才在海图浮现的未知迷雾海域（严格遵循剧本：寻常海图不记载，收集残片后浮现）
      if (showAbyss) {
        const ax = chartX(world.abyss), ay = chartY(world.abyss), ar = world.abyss.rx * mapScale * (1.28 - .28 * clueRatio);
        ctx.save();
        if (ctx.setLineDash) ctx.setLineDash([6, 5]);
        circle(ax, ay, ar, 'rgba(165,204,210,.22)', 'rgba(218,248,246,.78)', 1.7);
        ctx.restore();
        middle(profile.abyssFound || clueRatio >= .75 ? '亚特兰蒂斯迷雾带' : '未知迷雾海域？', ax, ay - 4, 15, '#e6f9f6', '700');
      }
      if (profile.clues.includes('seaArch') || radar) {
        circle(chartX(world.seaArch), chartY(world.seaArch), 4.2, '#f5d996', ink, 1.2);
      }
      if (radar) {
        for (const ds of world.diveSites) {
          if (ds.id === 'sanctum' && !showAbyss) continue;
          circle(chartX(ds), chartY(ds), 3.6, '#6be8ff', ink, 1);
        }
        for (const actor of (mode.traffic || [])) {
          if (!actor.active) continue;
          circle(chartX(actor), chartY(actor), 3.8, actor.kind === 'pirate' ? coral : '#ffe08a', ink, 1);
        }
      }
      label('无名岛', chartX(world.haven), chartY(world.haven) - 26, 15, pearl, 'center');
      const hereX = chartX(pos), hereY = chartY(pos), pickX = chartX(target), pickY = chartY(target);
      if (world.distance(pos, target) > 4) {
        ctx.save(); if (ctx.setLineDash) ctx.setLineDash([5, 6]); line([hereX, hereY, pickX, pickY], '#cdebdc', 1.7); ctx.restore();
        circle(pickX, pickY, 11, 'rgba(10,47,57,.57)', '#e3fff3', 2); circle(pickX, pickY, 3.5, mint);
      }
      if (mode.land) { const boat = profile.ship; circle(chartX(boat), chartY(boat), 6, ink, mint, 2); }
      ctx.translate(hereX, hereY); ctx.rotate(pos.yaw);
      circle(0, 0, 15, 'rgba(56,207,187,.24)', 'rgba(137,255,244,.46)');
      line([0, -13, 8, 9, 0, 5, -8, 9], ink, 1.8, true, '#b3fff0'); ctx.restore();
      region(mode, 'vPick', left, top, mapWidth, mapHeight, (touchX, touchY) => {
        const spotX = touchX - left, spotY = touchY - top;
        const selected = world.ports.find((land, index) => {
          const deltaX = spotX - chartX(land.dock), deltaY = spotY - chartY(land.dock);
          return Math.hypot(deltaX, deltaY) < 21 || Math.abs(deltaX - portLabels[index][0]) < 34 && Math.abs(deltaY - portLabels[index][1]) < 13;
        });
        mode.chosen = selected ? selected.berth : { x: clamp(spotX / mapScale - world.width, 1 - world.width, world.width - 1), z: clamp(spotY / mapScale - world.height, 1 - world.height, world.height - 1) };
      });
      const right = 739, wide = 313;
      label(port ? port.port : area.name, right, 124, 29, pearl, 'left', '700');
      label(range(world.distance(pos, target)), 1051, 126, 19, mint, 'right');
      stars(right + 8, 166, area.stars, 16); label(forecast.name + '   ' + forecast.wind.toFixed(1) + ' m/s', right + 125, 166, 18, mist);
      label(area.sea, right, 204, 21, area.stars > 3 ? coral : pearl);
      line([right, 230, 1051, 230], hairline);
      label('当地鱼种', right, 256, 18, mint);
      paragraph(area.pool.map(id => world.fish[id][0]).join('  /  '), right, 289, wide, 19, pearl, 27);
      if (port) {
        label('出产 ' + world.goods[port.good][0] + '   ·   高价收 ' + world.goods[port.want][0], right, 365, 19, mint);
        paragraph(port.culture, right, 399, wide, 18, mist, 26);
      } else {
        label(radar ? '瞭望台海况图例' : '海图符号', right, 366, 18, mint);
        paragraph(radar
          ? '青点为水下沉船/秘境潜点，金点为商船，红点为海盗。已集线索 ' + profile.clues.length + ' 份。'
          : (full ? '绿点是鱼群，锚是港口。收集散落各处的传闻石刻或安装洋流探测仪，可测算未知迷雾海域。' : '锚是港口，红圈是险区。近岸小岛随航行显现，无名岛西北方是潮风港。'), right, 400, wide, 18, mist, 25);
      }
      const destination = port ? port.berth : target;
      const canMark = world.distance(destination, pos) > 12;
      key(mode, 'vMark', right, 493, wide, 57, canMark ? '设为航标' : '你在这里', canMark ? () => mode.pin(destination) : null, 'shore', canMark ? 'primary' : '');
      if (profile.mark) {
        middle('清除航标', right + wide / 2, 578, 18, mint); region(mode, 'vUnpin', right, 555, wide, 42, () => mode.pin(null));
      } else middle('虚线只指方向，请绕开陆地与暗礁', right + wide / 2, 577, 17, mist);
    });
  }
  function pagination(mode, left, top, total, perPage) {
    const pages = Math.max(1, Math.ceil(total / perPage));
    mode.page = Math.min(mode.page, pages - 1);
    if (pages < 2) return;
    key(mode, 'vPrev', left, top, 55, 46, '', mode.page ? () => mode.page-- : null, 'back');
    middle((mode.page + 1) + ' / ' + pages, left + 105, top + 24, 19, mist);
    key(mode, 'vNext', left + 155, top, 55, 46, '', mode.page < pages - 1 ? () => mode.page++ : null, 'next');
  }
  function market(mode) {
    const port = mode.portRef(), profile = mode.profile;
    panel(mode, port.port + '鱼市', 1080, 612, () => {
      const ids = Object.keys(profile.cargo), count = world.count(profile.cargo);
      label('海币  ' + profile.coins, 380, 40, 23, mint, 'left', '700');
      label('货舱  ' + count + ' / ' + world.capacity(profile), 603, 40, 21, pearl);
      line([582, 98, 582, 584], hairline);
      label('渔获与货物', 34, 116, 23);
      label('高价收 ' + world.fish[port.bid][0] + '、' + world.goods[port.want][0], 551, 116, 19, mint, 'right');
      pagination(mode, 34, 529, ids.length, 5);
      ids.slice(mode.page * 5, mode.page * 5 + 5).forEach((id, index) => {
        const top = 151 + index * 69, amount = profile.cargo[id], unit = world.price(port, id);
        UI.fillRR(32, top, 523, 61, 12, 'rgba(119,175,178,.1)');
        label(world.items[id][0] + ' ×' + amount, 49, top + 31, 20, pearl);
        label(unit + ' / 件', 263, top + 31, 18, mist);
        key(mode, 'sell' + id, 366, top + 6, 179, 47, '卖出  +' + unit * amount, () => mode.sell(id));
      });
      if (!ids.length) {
        icon('cargo', 292, 270, 59, '#789ba2'); middle('货舱空着，去海上试试运气', 292, 343, 21, mist);
        middle('也可以去商行进货、去行会接自由委托', 292, 380, 18, mist);
      }
      const total = ids.reduce((value, id) => value + (world.fish[id] ? profile.cargo[id] * world.price(port, id) : 0), 0);
      key(mode, 'vFishSale', 274, 523, 279, 60, '卖光渔获' + (total ? '  +' + total : ''), total ? () => mode.sell() : null, null, total ? 'primary' : '');
      const left = 608, item = world.goods[port.good], other = world.ports.find(dest => dest.want === port.good);
      label('当地特产', left, 115, 23);
      label(item[0] + '   ' + item[1] + ' 海币', left, 161, 21, mint);
      key(mode, 'vGoods', 798, 133, 122, 52, '买 ×1', mode.room ? () => mode.buy('goods') : null);
      key(mode, 'vGoods5', 930, 133, 118, 52, '买 ×5', mode.room ? () => mode.buyTrade(port.good, 5) : null);
      label(other.port + '收购价  ' + world.price(other, port.good) + ' / 件', left, 206, 18, mist);
      line([left, 233, 1046, 233], hairline); label('港镇街区快捷前往', left, 266, 21);
      paragraph(port === world.home && profile.journal ? '周掌柜：“想打听古海传闻去西侧【海风酒馆】找老韩；买潜水服和罗盘去【' + port.shopTitle + '】；想接跑商悬赏去东街【航海行会】。”' : port.culture, left, 304, 434, 18, mist, 27);
      key(mode, 'vToMerch', left, 436, 212, 54, port.shopTitle + '·装备', () => mode.open('merchant'), 'shop');
      key(mode, 'vToGuild', left + 226, 436, 212, 54, '航海行会·委托', () => mode.open('guild'), 'log');
      key(mode, 'vYard', left, 508, 438, 64, '造船工坊  ·  换大船与远洋改装', () => mode.open('yard'), 'boat', 'primary');
      if (mode.notice && (mode.notice.warning || mode.notice.text.indexOf('入账') === 0 || mode.notice.text.indexOf('购入') === 0)) badge(mode.notice.text, 537, 87, mode.notice.warning);
    });
  }
  function merchant(mode) {
    const port = mode.portRef(), profile = mode.profile;
    panel(mode, port.port + ' · ' + port.shopTitle, 1080, 612, () => {
      label('海币  ' + profile.coins, 420, 40, 23, mint, 'left', '700');
      label('货舱  ' + world.count(profile.cargo) + ' / ' + world.capacity(profile), 650, 40, 21, pearl);
      line([548, 98, 548, 584], hairline);
      label('大宗商货与海产奇珍', 34, 114, 22);
      const tradeIds = [port.good, 'driftwood', 'rope', 'pearl', 'obsidian', 'ambergris', 'relicBronze'];
      const uniqueTrade = tradeIds.filter((v, i) => tradeIds.indexOf(v) === i).slice(0, 6);
      uniqueTrade.forEach((id, idx) => {
        const top = 144 + idx * 71, have = profile.cargo[id] || 0;
        const canBuy = id === port.good || id === 'driftwood' || id === 'rope';
        const buyPrice = id === port.good ? world.goods[id][1] : Math.round(world.goods[id][1] * 1.15);
        const sellPrice = world.price(port, id);
        UI.fillRR(30, top, 496, 62, 12, 'rgba(119,175,178,.1)');
        label(world.items[id][0] + (have ? ' ×' + have : ''), 46, top + 22, 19, pearl);
        label(canBuy ? '进价 ' + buyPrice + '  /  售 ' + sellPrice : '稀有奇珍  ·  收购价 ' + sellPrice, 46, top + 46, 17, id === port.want ? mint : mist);
        if (canBuy) {
          key(mode, 'mBuy1_' + id, 286, top + 8, 74, 46, '+1', mode.room ? () => mode.buyTrade(id, 1) : null);
          key(mode, 'mBuy5_' + id, 366, top + 8, 74, 46, '满/5', mode.room ? () => mode.buyTrade(id, Math.min(5, mode.room)) : null);
        }
        key(mode, 'mSell_' + id, 446, top + 8, 72, 46, '卖', have ? () => mode.sellTrade(id, have) : null, null, have ? 'primary' : '');
      });

      const rx = 574;
      label('远航生存与深潜装具（林行商）', rx, 114, 22);
      Object.keys(world.explorerGear).forEach((keyId, idx) => {
        const spec = world.explorerGear[keyId], cur = profile.explorer[keyId] || 0;
        const top = 150 + idx * 104, maxed = cur >= spec.max;
        const cost = spec.stack ? spec.cost : spec.cost * (cur + 1);
        UI.fillRR(rx, top, 474, 92, 13, 'rgba(110,168,175,.11)');
        label(spec.name + (spec.stack ? '（持有 ' + cur + '）' : '  Lv.' + cur + '/' + spec.max), rx + 18, top + 28, 20, pearl, 'left', '700');
        label(spec.desc, rx + 18, top + 62, 17, mist);
        key(mode, 'vExp_' + keyId, rx + 324, top + 18, 136, 54, maxed ? '已满配' : '购置 ' + cost, !maxed ? () => mode.buyExplorer(keyId) : null, null, !maxed ? 'primary' : '');
      });
      if (mode.notice) badge(mode.notice.text, 540, 84, mode.notice.warning);
    });
  }
  function yard(mode) {
    const port = mode.portRef(), profile = mode.profile, cost = Math.ceil(100 - profile.hull);
    const curSpec = world.vessels[profile.vessel] || world.vessels.skiff;
    panel(mode, port.port + '造船工坊 · 鲁大匠', 1060, 608, () => {
      key(mode, 'yTab0', 415, 16, 172, 46, '船体建造换乘', () => { mode.yardTab = 0; }, null, mode.yardTab === 0 ? 'primary' : '');
      key(mode, 'yTab1', 599, 16, 172, 46, '远洋改装设备', () => { mode.yardTab = 1; }, null, mode.yardTab === 1 ? 'primary' : '');
      label('海币  ' + profile.coins, 1022, 40, 22, mint, 'right', '700');

      // 左侧当前座舰状态与船体维修
      label('当前停泊座舰', 36, 112, 18, mist);
      label(curSpec.name, 36, 150, 28, pearl, 'left', '700');
      label(curSpec.sub, 36, 184, 17, mist);
      label('船况 ' + Math.ceil(profile.hull) + '%   ·   总舱位 ' + world.capacity(profile), 36, 222, 20, mint);
      key(mode, 'vRepair', 36, 256, 284, 54, cost ? '全面检修船体 · ' + cost : '船体完好如新', cost ? () => mode.buy('repair') : null, 'boat', cost ? 'primary' : '');
      line([36, 334, 320, 334], hairline);
      paragraph('鲁大匠：“近海捕鱼用旧木船或机动船足矣；若想穿过双柱海石拱门、闯进东南深海的迷雾乱流，最好换上远洋双桅帆船或三桅重型盖伦船，再装上稳定帆与潜水舱。”', 36, 362, 284, 17, mist, 26);
      line([348, 98, 348, 578], hairline);

      if (mode.yardTab === 0) {
        label('四阶写实船只（已购船只可随时免费换乘，独立保留船况与改装）', 376, 114, 20, pearl);
        world.vesselOrder.forEach((vId, idx) => {
          const spec = world.vessels[vId], top = 146 + idx * 106;
          const owned = profile.ownedVessels.includes(vId), active = profile.vessel === vId;
          UI.fillRR(374, top, 652, 94, 14, active ? 'rgba(92,198,182,.18)' : 'rgba(112,168,174,.1)');
          label(spec.name + '  ·  ' + spec.sub, 394, top + 28, 21, active ? mint : pearl, 'left', '700');
          label('基础舱位 ' + spec.cargo + '   ·   航速 ' + spec.speed + ' m/s   ·   护甲减伤 ' + Math.round(spec.armor * 100) + '%', 394, top + 64, 17, mist);
          const btnTitle = active ? '当前驾驶' : owned ? '免费换乘' : '建造 · ' + spec.cost;
          key(mode, 'vSel_' + vId, 846, top + 20, 162, 54, btnTitle, active ? null : () => mode.selectVessel(vId), 'boat', !active && owned ? 'primary' : !active ? 'primary' : '');
        });
      } else {
        label('船体强化（换船通用）', 376, 114, 20, pearl);
        Object.keys(mode.upgrades).forEach((id, idx) => {
          const top = 144 + idx * 72, lv = profile[id], up = mode.upgrades[id];
          UI.fillRR(374, top, 652, 62, 12, 'rgba(112,168,174,.1)');
          label(up.name + '  Lv.' + lv + '/3   ·   ' + up.desc, 392, top + 31, 18, pearl);
          key(mode, 'vBuy' + id, 852, top + 8, 158, 46, lv < 3 ? '升级 ' + up.cost * (lv + 1) : '已满级', lv < 3 && !mode.rowing ? () => mode.buy(id) : null);
        });
        label('远洋深海特种设备（闯入迷雾环流与深渊圣殿利器）', 376, 376, 20, mint);
        Object.keys(world.shipGear).forEach((gk, idx) => {
          const spec = world.shipGear[gk], owned = profile.shipGear[gk];
          const gx = 374 + (idx % 2) * 330, gy = 404 + Math.floor(idx / 2) * 88;
          UI.fillRR(gx, gy, 322, 78, 12, 'rgba(112,168,174,.1)');
          label(spec.name, gx + 14, gy + 24, 19, owned ? mint : pearl, 'left', '700');
          label(spec.desc.slice(0, 15) + '…', gx + 14, gy + 54, 17, mist);
          key(mode, 'vSG_' + gk, gx + 206, gy + 15, 106, 48, owned ? '已装' : String(spec.cost), !owned && !mode.rowing ? () => mode.buyShipGear(gk) : null, null, !owned && !mode.rowing ? 'primary' : '');
        });
      }
      if (mode.notice) badge(mode.notice.text, 530, 82, mode.notice.warning);
    }, () => mode.open(mode.shop ? 'market' : null));
  }
  function tavern(mode) {
    const port = mode.portRef(), profile = mode.profile;
    const gotClue = profile.clues.includes('starMist');
    panel(mode, port.port + ' · 海风酒馆', 920, 548, () => {
      label('海币  ' + profile.coins + '   ·   航海声望  ' + profile.rep, 882, 40, 20, mint, 'right');
      UI.fillRR(34, 104, 412, 408, 16, 'rgba(110,165,172,.1)');
      label('酒馆掌柜 · 顾娘子', 56, 142, 23, pearl, 'left', '700');
      paragraph('灯火摇曳，咸湿的海风混着热鱼汤与麦酒香气。顾娘子擦着木桌笑道：“远航辛苦了，喝碗热汤歇歇脚，顺便听听水手们带回来的新风声吧。”', 56, 184, 368, 18, mist, 29);
      key(mode, 'tMeal', 56, 356, 368, 58, '热食歇脚六小时  ·  18 海币', () => mode.tavernAct('meal'), 'sun', 'primary');
      key(mode, 'tRumor', 56, 430, 368, 56, '向水手打听近期海况传闻（免费）', () => mode.tavernAct('rumor'), 'wind');

      UI.fillRR(472, 104, 414, 408, 16, 'rgba(110,165,172,.1)');
      label('退伍老船长 · 独眼老韩', 494, 142, 23, mint, 'left', '700');
      paragraph(gotClue
        ? '老韩叼着木烟斗指了指桌上的旧罗盘：“东南外洋的灰白海雾会随双潮星象裂开缺口。那不是神话，我亲眼见过雾里立着比桅杆还高的古石柱。”'
        : '披着黄油布风衣的老船长正对着残图出神：“亚特兰蒂斯？寻常水手只当是哄孩子的瞎话……不过你要是肯拿两尾新鲜【大黄鱼】下酒，或者请一坛 120 海币的老酒，我倒可以把当年撞见雾墙的航海日志念给你听。”', 494, 184, 370, 18, pearl, 29);
      key(mode, 'tCapt', 494, 430, 370, 56, gotClue ? '重温星象海雾旧闻' : '请酒换取传闻（大黄鱼×2 或 120币）', () => mode.tavernAct('captain'), 'log', gotClue ? '' : 'primary');
      if (mode.notice) badge(mode.notice.text, 460, 82, mode.notice.warning);
    });
  }
  function guild(mode) {
    const port = mode.portRef(), profile = mode.profile;
    const dayIdx = Math.floor(profile.clock / world.day);
    const boardList = world.commissionsFor(port, dayIdx);
    panel(mode, port.port + ' · 航海行会（自由委托）', 1060, 608, () => {
      label('海币 ' + profile.coins + '   ·   声望 ' + profile.rep + '   ·   进行中 ' + profile.quests.length + '/3（随时可放弃）', 1024, 40, 19, mint, 'right');
      label('本港悬赏委托榜 · 裴执事', 34, 112, 22, pearl);
      boardList.forEach((q, idx) => {
        const top = 142 + idx * 106;
        const activeQ = profile.quests.find(item => item.id === q.id);
        const cooling = profile.doneQuests[q.id] > profile.clock;
        UI.fillRR(32, top, 616, 94, 13, 'rgba(112,172,178,.11)');
        label(q.title + '   ·   赏金 +' + q.reward + ' 海币', 50, top + 27, 20, activeQ ? mint : pearl, 'left', '700');
        label(q.desc, 50, top + 62, 17, mist);
        if (activeQ) {
          const ready = mode.canTurnInQuest(activeQ, port);
          key(mode, 'gAct_' + idx, 488, top + 20, 144, 52, ready ? '交付领赏' : '已接取', ready ? () => mode.turnInQuest(activeQ.id) : null, null, ready ? 'primary' : '');
        } else {
          key(mode, 'gAcc_' + idx, 488, top + 20, 144, 52, cooling ? '今日已完' : '自由接取', !cooling ? () => mode.acceptQuest(q) : null, null, !cooling ? 'primary' : '');
        }
      });

      line([668, 98, 668, 580], hairline);
      label('手头已接委托（可随时交割或无损放弃）', 690, 112, 20, mint);
      if (!profile.quests.length) {
        middle('当前一身轻松，未接任何委托', 860, 290, 19, mist);
        middle('无论是捕鱼、跑商还是探索遗迹，全凭心意', 860, 326, 17, mist);
      }
      profile.quests.forEach((q, idx) => {
        const top = 146 + idx * 138;
        const ready = mode.canTurnInQuest(q, port);
        UI.fillRR(688, top, 342, 124, 13, 'rgba(112,172,178,.11)');
        label(q.title, 704, top + 26, 19, pearl, 'left', '700');
        const prog = q.kind === 'sea' ? (q.done ? '已完成目标' : '待前往目标海域')
          : '持有 ' + (profile.cargo[q.item] || 0) + ' / ' + q.need;
        label(prog + (q.targetPort ? ' · 交割港:' + world.byId[q.targetPort].port : ''), 704, top + 56, 17, ready ? mint : mist);
        key(mode, 'gSub_' + idx, 704, top + 76, 152, 40, ready ? '立即交割' : '设航标', () => {
          if (ready) mode.turnInQuest(q.id);
          else if (q.targetPort) mode.pin(world.byId[q.targetPort].berth);
        }, null, ready ? 'primary' : '');
        key(mode, 'gDrop_' + idx, 868, top + 76, 146, 40, '放弃委托', () => mode.abandonQuest(q.id), null, 'danger');
      });
      if (mode.notice) badge(mode.notice.text, 530, 82, mode.notice.warning);
    });
  }
  function scholar(mode) {
    const profile = mode.profile;
    const rawClues = profile.clues.filter(id => id !== 'scholarCodex');
    const hasCodex = profile.clues.includes('scholarCodex');
    const bronzes = profile.cargo.relicBronze || 0;
    panel(mode, '流浪古籍学者 · 沈墨', 880, 520, () => {
      label('已收集古海独立线索  ' + rawClues.length + ' 份', 840, 40, 19, mint, 'right');
      paragraph('戴着圆框铜镜的老学者正俯身校勘竹简与海图残卷：“世人皆以为亚特兰蒂斯只是贪婪者的藏宝图，却不知那是一座因能量失控而主动沉入深渊的远古文明。你若在四海寻得碑刻、日记或口传古训，不妨拿来与我参详。”', 42, 118, 796, 19, pearl, 31);
      UI.fillRR(42, 248, 796, 126, 14, 'rgba(110,172,176,.11)');
      label(hasCodex ? '【古籍学者考据总卷】已编纂完成' : '线索考据整合（需至少 3 份不同来源的线索道具）', 64, 282, 21, mint, 'left', '700');
      paragraph(hasCodex
        ? '沈墨已为你去伪存真，不仅在海图上锁定了迷雾之阈的方位，更破译了重启中央圣殿三道远古封印的完整铭文。'
        : '当前已觅得：' + (rawClues.length ? rawClues.map(id => world.clues[id].name).join('、') : '尚无线索（可随缘探索荒岛山洞、酒馆老船长、部落长老、沉船与古石庙）'), 64, 318, 750, 17, mist, 26);
      key(mode, 'sRelic', 42, 412, 382, 62, bronzes ? '转让远古青铜器 ×' + bronzes + '（+' + bronzes * 360 + '币）' : '暂无远古青铜器可鉴定', bronzes ? () => mode.scholarAct('relic') : null);
      key(mode, 'sCodex', 456, 412, 382, 62, hasCodex ? '查阅考据总卷要义' : '请沈墨整合古海线索', () => mode.scholarAct('codex'), 'log', 'primary');
      if (mode.notice) badge(mode.notice.text, 440, 82, mode.notice.warning);
    });
  }
  function elder(mode) {
    const profile = mode.profile, got = profile.clues.includes('seaArch');
    panel(mode, '月牙洲圣火 · 阿图瓦长老', 860, 480, () => {
      paragraph('海风拂动长老银白的编发与草编披肩，海湾东北方的薄雾里，两根高达四十米的远古巨石拱门正静静矗立在碧波之上。', 42, 120, 776, 19, mist, 31);
      paragraph(got
        ? '阿图瓦长老手持海螺木杖缓声道：“双柱石拱门是先民留给大洋的门户。驾大船穿过拱门继续向东南航行，当罗盘微颤、白雾合拢之时，沉睡的圣城便在脚下。”'
        : '阿图瓦长老凝视着篝火：“我们世代守望海中的巨石拱门。远来的航海者，你若能凭本事钓起琉璃海的【东星斑】或外海的【旗鱼】献予海神圣火，我便将先祖流传的古海门户之训告知于你。”', 42, 206, 776, 20, pearl, 33);
      key(mode, 'eAct', 42, 378, 520, 62, got ? '聆听石拱门古训' : '献上稀有海鱼（东星斑或旗鱼 ×1）', () => mode.elderAct(), 'shore', 'primary');
      key(mode, 'eClose', 586, 378, 232, 62, '辞别长老', () => mode.open(null));
      if (mode.notice) badge(mode.notice.text, 430, 82, mode.notice.warning);
    });
  }
  function encounter(mode) {
    const enc = mode.encounter, profile = mode.profile;
    if (!enc) { mode.open(null); return; }
    panel(mode, '海上遭遇  ·  ' + enc.name, 860, 492, () => {
      label('船况 ' + Math.ceil(profile.hull) + '%   ·   海币 ' + profile.coins + '   ·   声望 ' + profile.rep, 820, 40, 19, mint, 'right');
      paragraph(enc.desc, 42, 124, 776, 21, pearl, 34);
      if (enc.kind === 'merchant' && enc.distress) {
        paragraph('你可以仗义出手相助获得丰厚谢礼与罗盘配件；也可以置之不理直接驶离；若趁火打劫搜刮货舱，则会令各港航海声望受损。', 42, 218, 776, 18, mist, 29);
        key(mode, 'eHelp', 42, 326, 376, 62, '仗义援手（工具箱×1 或 船板×2）', () => mode.resolveEncounter('help'), 'boat', 'primary');
        key(mode, 'eLoot', 442, 326, 376, 62, '趁乱捞货（降低港口声望）', () => mode.resolveEncounter('loot'), 'cargo', 'danger');
        key(mode, 'eLeave', 42, 404, 776, 54, '不介入此事，调转航向离开', () => mode.resolveEncounter('leave'));
      } else if (enc.kind === 'merchant') {
        paragraph('远洋商船船长向你挥帽致意，海上可直接补充应急修船工具箱或平价采购当地商货。', 42, 218, 776, 18, mist, 29);
        key(mode, 'eKit', 42, 336, 376, 62, '购修船工具箱 ×1（55 海币）', () => mode.resolveEncounter('kit'), 'boat', 'primary');
        key(mode, 'eGood', 442, 336, 376, 62, '采购 ' + world.items[enc.good][0] + ' ×1', () => mode.resolveEncounter('cargo'), 'cargo');
        key(mode, 'eLeave2', 42, 412, 776, 50, '道别驶离', () => mode.resolveEncounter('leave'));
      } else if (enc.kind === 'pirate') {
        paragraph('黑帆船正逼近航道！驾驶远洋帆船/盖伦船并加固龙骨可正面重创海盗夺取赏金；船小力弱时也可破财免灾或全速脱离。', 42, 218, 776, 18, mist, 29);
        key(mode, 'eFight', 42, 332, 376, 62, '迎战击退（赏金 +' + enc.bounty + '）', () => mode.resolveEncounter('fight'), 'wheel', 'primary');
        key(mode, 'eBribe', 442, 332, 376, 62, '掷币周旋免战（' + (85 * enc.power) + ' 币）', () => mode.resolveEncounter('bribe'));
        key(mode, 'eRun', 42, 410, 776, 50, '趁风脱离接触', () => mode.resolveEncounter('leave'));
      } else {
        paragraph('迷雾边缘巨浪翻涌，身披古铜骨甲的深海巨兽正在巡游。你可以悄然避开，或凭坚固远洋巨舰与之周旋以获取珍稀【龙涎香】。', 42, 218, 776, 18, mist, 29);
        key(mode, 'eHunt', 42, 352, 460, 64, '驾远洋船迎战巨兽（赏金 +' + enc.bounty + '）', () => mode.resolveEncounter('hunt'), 'wheel', 'primary');
        key(mode, 'eAvoid', 522, 352, 296, 64, '屏息规避驶离', () => mode.resolveEncounter('leave'));
      }
      if (mode.notice) badge(mode.notice.text, 430, 82, mode.notice.warning);
    });
  }
  function dive(mode) {
    const d = mode.diving, profile = mode.profile;
    if (!d) { mode.open(null); return; }
    const site = d.site, oxyRatio = clamp(d.oxy / d.maxOxy);
    const stageNames = ['第一层 · 外围沉迹', '第二层 · 潮汐符印回廊', site.id === 'sanctum' ? '第三层 · 亚特兰蒂斯中央圣殿' : '第三层 · 密室宝库'];
    UI.block();
    const w = 980, h = site.id === 'sanctum' && d.stage >= 2 && !profile.ending ? 430 : 340;
    const left = (UI.W - w) / 2, top = UI.H - UI.safeB - h - 22;
    UI.fillRR(left, top, w, h, 24, 'rgba(5,26,36,.88)', '#5897a4', 1.6);
    label(site.name + '   ·   ' + stageNames[d.stage], left + 30, top + 34, 23, pearl, 'left', '700');
    label('水深 ' + (site.depth + d.stage * 8) + ' m', left + w - 30, top + 34, 19, mint, 'right');

    // 实时氧气与水压计
    label('氧气 ' + Math.ceil(d.oxy) + 's', left + 30, top + 74, 18, oxyRatio < .28 ? coral : mint);
    UI.fillRR(left + 135, top + 67, w - 165, 13, 6.5, '#274854');
    UI.fillRR(left + 135, top + 67, (w - 165) * oxyRatio, 13, 6.5, oxyRatio < .28 ? coral : mint);

    if (d.stage === 1 && !d.unlocked) {
      paragraph('三座远古潮汐水压石碑封锁了去路。点击拨动符印，使三枚导流刻度全部归为【潮平 · 0】即可开启石门：', left + 30, top + 112, w - 60, 18, mist, 27);
      const runeNames = ['潮汐碑', '水压碑', '光棱碑'], states = ['潮平 · 0', '暗涌 · I', '逆流 · II'];
      for (let i = 0; i < 3; i++) {
        const bx = left + 30 + i * 238;
        const ok = d.dials[i] === 0;
        key(mode, 'dRune' + i, bx, top + 168, 220, 64, runeNames[i] + '：' + states[d.dials[i]], () => mode.diveAction('dial', i), null, ok ? 'primary' : '');
      }
      key(mode, 'dSurf1', left + 754, top + 168, 196, 64, '上浮返船', () => mode.diveAction('surface'), 'shore');
    } else if (site.id === 'sanctum' && d.stage >= 2 && !profile.ending) {
      paragraph('穿过宏伟的海底神殿回廊，亚特兰蒂斯最深处的中央圣殿豁然展现——悬浮的能量宝核仍在脉动。你的抉择将书写这段传说的终章（结局后开放世界依旧完整保留）：', left + 30, top + 110, w - 60, 18, pearl, 27);
      key(mode, 'endReturn', left + 30, top + 186, 294, 68, '远渡归航（取古物不触核心）', () => mode.chooseEnding('return'), 'boat', 'primary');
      key(mode, 'endPower', left + 343, top + 186, 294, 68, '承墟之力（执掌洋流核心）', () => mode.chooseEnding('power'), 'sun', 'primary');
      const canSeal = profile.clues.includes('scholarCodex');
      key(mode, 'endSeal', left + 656, top + 186, 294, 68, canSeal ? '永沉归寂（重铸远古封印）' : '永沉归寂（需学者考据卷）', () => mode.chooseEnding('seal'), 'log', canSeal ? 'primary' : '');
      paragraph('· 远渡归航：获 1280 海币与青铜古物，古城继续安眠   · 承墟之力：平息海域风暴并全图感知鱼群沉船   · 永沉归寂：需完成沈墨考据支线，永久封印失控力量', left + 30, top + 278, w - 60, 17, mist, 25);
      key(mode, 'dSurfEnd', left + 30, top + 354, 240, 54, '暂不抉择，上浮返船', () => mode.diveAction('surface'), 'shore');
    } else {
      paragraph(d.stage < 2
        ? site.desc + ' 注意氧气余量，可继续深入下层遗迹或随时安全上浮。'
        : '已抵达' + site.name + '最深处，古铜宝箱与石刻遗物就在眼前！', left + 30, top + 116, w - 60, 19, pearl, 30);
      if (d.stage < 2) {
        key(mode, 'dDeep', left + 30, top + 252, 340, 62, '继续下潜探索深层', () => mode.diveAction('deeper'), 'anchor', 'primary');
        key(mode, 'dSurf2', left + 392, top + 252, 260, 62, '安全上浮返船', () => mode.diveAction('surface'), 'shore');
      } else {
        key(mode, 'dLoot', left + 30, top + 252, 420, 62, '打捞宝藏与石刻并上浮', () => mode.diveAction('salvage'), 'cargo', 'primary');
        key(mode, 'dSurf3', left + 474, top + 252, 240, 62, '直接上浮', () => mode.diveAction('surface'), 'shore');
      }
    }
    if (mode.notice) badge(mode.notice.text, UI.W / 2, top - 34, mode.notice.warning);
  }
  function ending(mode) {
    const info = mode.endingInfo || { title: '沧海寻墟 · 远航纪事', sub: '', body: '' };
    panel(mode, info.title, 860, 490, () => {
      label(info.sub, 44, 126, 21, mint, 'left', '700');
      paragraph(info.body, 44, 176, 772, 20, pearl, 34);
      key(mode, 'vEndCont', 44, 392, 772, 66, '继续自由远航（开放世界永久保留）', () => mode.open(null), 'boat', 'primary');
    });
  }
  function diary(mode) {
    const current = mode.profile.leaf, last = current === world.diary.length - 1;
    panel(mode, '远航者日记', 830, 532, () => {
      label('无名岛   /   浸水的皮革笔记', 786, 39, 18, mist, 'right');
      const ctx = UI.ctx;
      UI.fillRR(32, 97, 766, 311, 10, grad(97, 311, '#e7d9b9', '#cfc3a5'), '#856f50', 2);
      for (let row = 0; row < 7; row++) line([67, 161 + row * 36, 762, 161 + row * 36], 'rgba(54,63,47,.14)', 1);
      ctx.save(); ctx.globalAlpha = .12; circle(734, 352, 31, null, '#5b513e', 4); ctx.restore();
      label(last ? '最后一行' : '第 ' + (current + 1) + ' 页', 72, 140, 23, '#504437');
      paragraph(world.diary[current], 72, 184, 673, 21, '#312e26', 36);
      key(mode, 'vPrevLeaf', 34, 439, 137, 56, '上一页', current ? () => mode.turnPage(-1) : null, 'back');
      key(mode, 'vNextLeaf', 190, 439, 137, 56, '下一页', !last ? () => mode.turnPage(1) : null, 'next');
      key(mode, 'vOldChart', 544, 439, 251, 56, '展开旧航海图', () => mode.open('chart'), 'chart', 'primary');
    });
  }
  function journal(mode) {
    const profile = mode.profile;
    panel(mode, '航志', 1060, 605, () => {
      const pages = [['log', '货舱装具'], ['quests', '自由委托'], ['clues', '古海线索'], ['stories', '灯塔手记'], ['book', '海鱼图谱']];
      pages.forEach(([id, title], index) => key(mode, 'vTab' + id, 192 + index * 168, 15, 156, 46, title, () => mode.open(id), null, mode.panel === id ? 'primary' : ''));
      label('航程 ' + range(profile.sailed), 36, 112, 18, mint);
      label('港口 ' + profile.ports.length + '/' + world.ports.length, 218, 112, 18, mist);
      label('声望 ' + profile.rep, 366, 112, 18, mist);
      label('工具箱 ×' + (profile.explorer.repairKit || 0) + '  ·  潜水 Lv.' + (profile.explorer.diveSuit || 0), 495, 112, 18, mist);
      label('海币 ' + profile.coins, 1022, 112, 20, mint, 'right', '700');

      if (mode.panel === 'quests') {
        if (!profile.quests.length) {
          icon('log', 530, 268, 62, mist);
          middle('当前没有接取任何委托（全地图无强制主线）', 530, 348, 22, pearl);
          middle('可前往任意港口的【航海行会】自由接单赚钱，也可随时放弃', 530, 390, 18, mist);
          return;
        }
        profile.quests.forEach((q, idx) => {
          const top = 152 + idx * 124;
          UI.fillRR(34, top, 992, 108, 14, 'rgba(110,168,174,.11)');
          label(q.title + '   ·   赏金 +' + q.reward + ' 海币', 56, top + 30, 21, pearl, 'left', '700');
          label(q.desc, 56, top + 68, 18, mist);
          if (q.targetPort) key(mode, 'jqPin' + idx, 688, top + 28, 154, 50, '标记目标港', () => mode.pin(world.byId[q.targetPort].berth), 'shore', 'primary');
          key(mode, 'jqDrop' + idx, 856, top + 28, 150, 50, '随时放弃', () => mode.abandonQuest(q.id), null, 'danger');
        });
        return;
      }
      if (mode.panel === 'clues') {
        const list = profile.clues;
        if (!list.length) {
          icon('log', 530, 268, 62, mist);
          middle('线索囊空空如也  ·  传说只待有心人随缘拾取', 530, 348, 22, pearl);
          middle('荒岛山洞、酒馆老船长、月牙洲长老、海底沉船与古石庙中或许藏着旧事', 530, 390, 18, mist);
          return;
        }
        pagination(mode, 810, 536, list.length, 4);
        list.slice(mode.page * 4, mode.page * 4 + 4).forEach((cid, idx) => {
          const c = world.clues[cid], top = 146 + idx * 94;
          UI.fillRR(34, top, 992, 84, 12, 'rgba(112,175,180,.11)');
          label('【' + c.name + '】  ·  来源：' + c.origin, 52, top + 25, 19, mint, 'left', '700');
          label(c.text.length > 54 ? c.text.slice(0, 54) + '…' : c.text, 52, top + 58, 17, pearl);
          if (cid === 'journal') key(mode, 'vReadDiary', 862, top + 18, 146, 46, '翻阅原页', () => mode.open('diary'));
        });
        label('提示：所有线索均为自由收集品，集齐 3 份可找古籍学者沈墨考据真伪，不收集也完全不影响航海经商。', 36, 558, 17, mist);
        return;
      }
      if (mode.panel === 'stories') {
        const complete = profile.notes.length === world.ports.length;
        world.ports.forEach((port, index) => {
          const top = 150 + index * 73, solved = profile.notes.includes(port.id);
          UI.fillRR(32, top, 996, 64, 12, 'rgba(110,162,168,.11)');
          label(port.port, 54, top + 32, 22, pearl);
          label(solved ? port.story.slice(0, 25) + '…' : '登岸后寻找山坡上的铜环观测台', 243, top + 32, 18, solved ? mint : mist);
          key(mode, 'vNote' + port.id, 836, top + 7, 177, 48, solved ? '翻阅手记' : '标记港口', () => {
            if (!solved) { mode.pin(port.berth); return; }
            mode.reading = port; mode.open('archive');
          });
        });
        middle(complete ? '五座塔连成了洄游的航线。失踪的守灯人没有遇难，他在引鱼群回家。' : '潮汐旧事  ·  已拓印 ' + profile.notes.length + ' / 5 块铭牌', 530, 554, 20, mint);
        return;
      }
      const book = mode.panel === 'book';
      const ids = book ? Object.keys(world.fish) : Object.keys(profile.cargo);
      pagination(mode, 810, 528, ids.length, 10);
      ids.slice(mode.page * 10, mode.page * 10 + 10).forEach((id, index) => {
        const left = 32 + index % 2 * 504, top = 153 + Math.floor(index / 2) * 72;
        const entry = world.items[id], amount = (book ? profile.book : profile.cargo)[id];
        UI.fillRR(left, top, 488, 61, 12, 'rgba(112,179,182,.11)');
        const iconColor = world.goods[id] ? '#c7dfc1' : '#' + ('000000' + entry[2].toString(16)).slice(-6);
        if (world.goods[id]) icon('cargo', left + 36, top + 30, 29, iconColor);
        else {
          const ctx = UI.ctx; ctx.save(); ctx.translate(left + 37, top + 31);
          line([-19, -9, -9, -3, 0, -9, 12, -7, 21, 0, 11, 8, 0, 9, -9, 3, -19, 9, -16, 0], '#acccd2', 1.1, true, amount ? iconColor : '#39515a');
          circle(11, -2, 1.7, ink); ctx.restore();
        }
        label(entry[0], left + 74, top + 31, 20, amount ? pearl : mist);
        if (book) {
          const foundArea = world.areas.find(area => area.pool.includes(id)) || world.abyss;
          label(foundArea.name, left + 216, top + 31, 17, mist);
          label(amount ? amount + ' 尾' : '未钓获', left + 462, top + 31, 18, amount ? mint : mist, 'right');
        } else {
          label('× ' + amount, left + 235, top + 31, 20, mint);
          label('基价  ' + entry[1], left + 462, top + 31, 19, mist, 'right');
        }
      });
      if (!ids.length) {
        icon('cargo', 530, 275, 68, mist); middle('货舱目前空置', 530, 357, 24, pearl);
        middle('可在海上垂钓打捞，或去港口商行购入各地特产跑商', 530, 402, 20, mist);
      }
      const curShipName = (world.vessels[profile.vessel] || world.vessels.skiff).name;
      label(book ? '已记录  ' + Object.keys(profile.book).length + ' / ' + ids.length + '  种海鱼' : '舱位  ' + world.count(profile.cargo) + ' / ' + world.capacity(profile), 41, 552, 21, mint);
      label(book ? '清晨与傍晚大鱼最活跃，精锻钓具更易钓起巨物' : curShipName + (profile.ending ? '  ·  已见证沉城终章' : '  ·  可在五大港口自由跑商与改装'), 305, 552, 18, mist);
    });
  }
  function note(mode) {
    const archive = mode.panel === 'archive', port = archive ? mode.reading : mode.land;
    panel(mode, port.port + '的旧铭牌', 724, 438, () => {
      label(port.name + '   /   ' + port.port, 44, 127, 20, mint);
      paragraph(port.culture, 44, 172, 623, 20, mist, 32);
      paragraph(port.story, 44, 265, 623, 23, pearl, 37);
      label('已拓印 ' + mode.profile.notes.length + ' / 5', 44, 381, 19, mist);
      key(mode, 'vStories', 465, 351, 219, 58, '灯塔手记', () => mode.open('stories'), 'log', 'primary');
    }, () => mode.open(archive ? 'stories' : null));
  }
  function pause(mode) {
    const canRest = !mode.helm && !mode.gear && (mode.land || mode.weather.shelter);
    panel(mode, '沧海寻墟', 771, 582, () => {
      const place = mode.land ? mode.land.port || mode.land.name : mode.area.name;
      label('第 ' + (Math.floor(mode.profile.clock / world.day) + 1) + ' 天   ' + clock(mode.weather.hour) + '   /   ' + place, 42, 121, 24);
      key(mode, 'vSteady', 505, 94, 224, 52, mode.profile.steady ? '稳定视角：开' : '稳定视角：关', () => {
        mode.profile.steady = !mode.profile.steady; mode.save();
      }, 'aim', mode.profile.steady ? 'primary' : '');
      const warning = mode.notice && mode.notice.warning && mode.notice.text.indexOf('片头') === 0;
      label(mode.error ? '本机保存失败，请检查空间。关闭小游戏可能丢失本次进度。' : warning ? mode.notice.text : '进度已保存到本机', 43, 164, 18, mode.error || warning ? coral : mint);
      paragraph(mode.land === world.haven ? '左侧轮盘行走，滑动空白处环顾。潮水会带来可拾取的船板和绳索。旧木船还能出海，往西北可到潮风港。' : mode.land ? '左侧轮盘行走，滑动空白处转身。靠近鱼市可交易，在登岸点附近可以登船。' :
        '左侧轮盘控制船速和方向，滑动海面环顾。抛锚后可钓鱼或撒网。险区停船仍会受损，沉船会失去货物和一成海币。', 43, 221, 685, 19, mist, 30);
      key(mode, 'vContinue', 41, 326, 331, 67, '继续探索', () => mode.open(null), null, 'primary');
      if (mode.error) key(mode, 'vRetry', 398, 326, 331, 67, '重试保存', () => mode.save());
      else key(mode, 'vSleep', 398, 326, 331, 67, canRest ? '休息六小时' : '靠港抛锚后可休息', canRest ? () => mode.rest() : null);
      if (mode.land) key(mode, 'vBeach', 41, 421, 331, 67, '回到登岸点', () => mode.backToBeach(), 'shore');
      else key(mode, 'vToChart', 41, 421, 331, 67, '打开海图', () => mode.open('chart'), 'chart');
      key(mode, 'vQuit', 398, 421, 331, 67, mode.error ? '仅暂存，返回大厅' : '保存并返回大厅', () => Game.setMode('menu'), null, mode.error ? 'danger' : '');
      key(mode, 'vOpening', 41, 514, 331, 44, '重看序章', () => mode.playOpening());
      if (mode.hasClassic) key(mode, 'vJourney', 398, 514, 331, 44, mode.classic ? '返回沧海寻墟存档' : '切换到旧航程存档', () => mode.switchJourney());
    });
  }
  function wreck(mode) {
    const info = mode.wreck;
    panel(mode, info.area + '  /  船只沉没', 697, 390, () => {
      label('抢救失败，本次航行结束。', 38, 132, 24, coral);
      label('损失 ' + info.lost + ' 件货物，拖救与换船花费 ' + info.cost + ' 海币。', 38, 187, 21, pearl);
      label('海图、手记、鱼谱和船厂升级已保留。', 38, 232, 19, mist);
      key(mode, 'vRecover', 37, 286, 623, 65, '从' + info.port + '重新起航', () => mode.open(null), 'boat', 'primary');
    });
  }
  function opening(mode) {
    UI.block(); UI.ctx.fillStyle = '#000'; UI.ctx.fillRect(0, 0, UI.W, UI.H);
    // 视频真的开始播放后，画布只保留纯黑：万一原生视频层先消失，也不会再闪出标题页
    if (mode.openingQuiet) return;
    middle('沧海寻墟', UI.W / 2, UI.H / 2 - 20, 37, pearl);
    middle('序章   /   风暴落礁', UI.W / 2, UI.H / 2 + 34, 19, mist);
    const left = UI.W - Math.max(26, UI.safeR - UI.safeW + 8) - 152;
    region(mode, 'vSkipIntro', left, UI.H - 63, 152, 63, () => { if (mode.movie) mode.movie.skip(); });
  }
  const pages = {
    opening, diary, yard, chart,
    log: journal, quests: journal, clues: journal, stories: journal, book: journal,
    market, merchant, tavern, guild, scholar, elder, encounter, dive, ending,
    note, archive: note, pause, wreck
  };
  function draw(mode) {
    if (mode.panel) { pages[mode.panel](mode); return; }
    controls(mode);
    // 片头结束：从黑场渐出，直接过渡到游戏画面（不再先闪一段没有 HUD 的过场画面）
    if (mode.waking > 0) {
      const alpha = PG.sm(1.1, 2.25, mode.waking);
      if (alpha > 0) { UI.ctx.fillStyle = 'rgba(0,0,0,' + alpha.toFixed(3) + ')'; UI.ctx.fillRect(0, 0, UI.W, UI.H); }
    }
  }
  return { draw, pad };
})();

GameGlobal.VoyageUI = VoyageUI;
