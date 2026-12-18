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
    const name = mode.land ? mode.land.port || mode.land.name : area.name;
    label(name, left + 78, 35, 25, pearl, 'left', '700');
    stars(left + 93 + UI.measure(name, 25, '700'), 35, area.stars, 13);
    label(clock(weather.hour) + '   ' + weather.name + '   ' + weather.wind.toFixed(1) + ' m/s', left + 78, 67, 18, '#edf5f4');
    const narrow = right - left < 860, buttonWidth = narrow ? 61 : 112;
    key(mode, 'vChart', right - buttonWidth * 2 - 12, 25, buttonWidth, 56, narrow ? '' : '海图', () => mode.open('chart'), 'chart');
    key(mode, 'vLog', right - buttonWidth, 25, buttonWidth, 56, narrow ? '' : '航志', () => mode.open('log'), 'log');
    const low = left + 299, high = right - buttonWidth * 2 - 32;
    const width = Math.min(384, high - low);
    if (width > 103) compass(mode, clamp(UI.W / 2, low + width / 2, high - width / 2), width);
    const bottom = UI.H - UI.safeB - 28, middleX = UI.W * .5;
    if (!mode.gear) {
      UI.fillRR(middleX - 162, bottom - 45, 324, 43, 14, clear, hairline);
      icon('boat', middleX - 133, bottom - 24, 25, profile.hull < 34 ? coral : mint);
      label(Math.ceil(profile.hull) + '%', middleX - 110, bottom - 23, 19, profile.hull < 34 ? coral : pearl);
      UI.fillRR(middleX - 52, bottom - 27, 57, 7, 3.5, '#47636c');
      UI.fillRR(middleX - 52, bottom - 27, 57 * profile.hull / 100, 7, 3.5, profile.hull < 34 ? coral : mint);
      line([middleX + 22, bottom - 36, middleX + 22, bottom - 12], hairline);
      icon('cargo', middleX + 48, bottom - 24, 23, mist);
      label(world.count(profile.cargo) + ' / ' + world.capacity(profile), middleX + 69, bottom - 23, 19, pearl);
      region(mode, 'vHold', middleX - 162, bottom - 49, 324, 53, () => mode.open('log'));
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
      let row = bottom - (mode.nearBoat ? 231 : 88);
      function action(id, title, callback, glyph) {
        key(mode, id, right - 188, row, 188, 66, title, callback, glyph, 'primary'); row -= 80;
      }
      if (mode.find) {
        const id = mode.find.id;
        const name = id === 'camp' ? mode.profile.camp ? '营地休息' : '搭建营地' : id === 'relic' ? '查看遗物' : '拾取' + world.items[id][0];
        action('vGather', name, () => mode.gather(), id === 'relic' ? 'log' : 'cargo');
      }
      if (mode.nearBoat && mode.rowing && mode.profile.hull < 100 && (mode.profile.cargo.driftwood || mode.profile.cargo.rope)) {
        action('vPatch', '修补木船', () => mode.patchHull(), 'boat');
      }
      if (mode.shipyard) action('vShipyard', '进船厂', () => mode.open('yard'), 'boat');
      if (mode.shop) action('vShop', '逛鱼市', () => mode.open('market'), 'shop');
      if (mode.nearSite) action('vRead', '看铭牌', () => mode.inspect(), 'log');
      if (!mode.nearBoat && row === bottom - 88) key(mode, 'vFind', right - 152, bottom - 67, 152, 61, '面向船只', () => { mode.pos.yaw = world.bearing(mode.pos, mode.pos.entry); mode.pitch = -.13; }, 'aim');
    } else {
      wheelKey(mode, 'vSail', right - 75, bottom - 76, mode.helm ? '抛锚' : mode.rowing ? '划船' : '开船', mode.helm ? 'anchor' : mode.rowing ? 'boat' : 'wheel', () => mode.toggleHelm());
      if (mode.landing) key(mode, 'vLand', right - 151, bottom - 229, 151, 62, mode.landing.port ? '靠港' : '上岸', () => mode.goAshore(), 'shore', 'primary');
      if (mode.helm) {
        key(mode, 'vCruise', right - 306, bottom - 81, 135, 62, mode.cruise ? '手动' : '定速', () => { mode.cruise = !mode.cruise; }, 'wheel');
      } else {
        const cooldown = Math.ceil(mode.profile.nextNet - mode.profile.clock);
        key(mode, 'vLine', right - 306, bottom - 157, 135, 62, '垂钓', () => mode.cast('line'), 'rod');
        key(mode, 'vNet', right - 306, bottom - 81, 135, 62, cooldown > 0 ? cooldown + ' 秒' : '撒网', cooldown > 0 ? null : () => mode.cast('net'), 'net');
        circle(center, UI.H / 2, 3, 'rgba(245,255,255,.8)', 'rgba(23,47,50,.65)');
      }
      if (Math.abs(mode.look) > .34) key(mode, 'vCenter', right - 306, bottom - (mode.helm ? 157 : 233), 135, 62, '看船首', () => { mode.look = 0; mode.pitch = mode.rowing ? -.21 : -.115; }, 'aim');
      if (mode.school && !mode.notice) badge('附近有鱼群', center, bottom - 102);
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
    const full = mode.profile.journal || mode.classic;
    panel(mode, full ? '旧航海图' : '沿岸海图', 1080, 605, () => {
      const ctx = UI.ctx, pos = mode.pos, target = mode.chosen, area = world.areaAt(target);
      const port = world.portAt(target, 28), forecast = world.climate(mode.profile.clock, area, target);
      label('点选海面或港口，设置航标', 281, 40, 18, mist);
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
      label('无名岛', chartX(world.haven), chartY(world.haven) - 26, 15, pearl, 'center');
      const hereX = chartX(pos), hereY = chartY(pos), pickX = chartX(target), pickY = chartY(target);
      if (world.distance(pos, target) > 4) {
        ctx.save(); if (ctx.setLineDash) ctx.setLineDash([5, 6]); line([hereX, hereY, pickX, pickY], '#cdebdc', 1.7); ctx.restore();
        circle(pickX, pickY, 11, 'rgba(10,47,57,.57)', '#e3fff3', 2); circle(pickX, pickY, 3.5, mint);
      }
      if (mode.land) { const boat = mode.profile.ship; circle(chartX(boat), chartY(boat), 6, ink, mint, 2); }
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
        label('出产 ' + world.goods[port.good][0] + '   ·   求购 ' + world.goods[port.want][0], right, 365, 19, mint);
        paragraph(port.culture, right, 399, wide, 18, mist, 26);
      } else {
        label('海图符号', right, 366, 18, mint);
        paragraph(full ? '绿点是鱼群，锚是港口。红圈内即使抛锚也会受损，沉船会丢失整舱货物。' : '锚是港口，红圈是险区。近岸小岛会随航行显现。无名岛西北方是潮风港。', right, 400, wide, 18, mist, 25);
      }
      const destination = port ? port.berth : target;
      const canMark = world.distance(destination, pos) > 12;
      key(mode, 'vMark', right, 493, wide, 57, canMark ? '设为航标' : '你在这里', canMark ? () => mode.pin(destination) : null, 'shore', canMark ? 'primary' : '');
      if (mode.profile.mark) {
        middle('清除航标', right + wide / 2, 578, 18, mint); region(mode, 'vUnpin', right, 555, wide, 42, () => mode.pin(null));
      } else middle('虚线只指方向，请绕开陆地', right + wide / 2, 577, 17, mist);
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
    const port = mode.shop, profile = mode.profile;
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
        middle('也可以带些本地货，运到别处卖', 292, 380, 18, mist);
      }
      const total = ids.reduce((value, id) => value + (world.fish[id] ? profile.cargo[id] * world.price(port, id) : 0), 0);
      key(mode, 'vFishSale', 274, 523, 279, 60, '卖光渔获' + (total ? '  +' + total : ''), total ? () => mode.sell() : null, null, total ? 'primary' : '');
      const left = 608, item = world.goods[port.good], other = world.ports.find(dest => dest.want === port.good);
      label('当地特产', left, 115, 23);
      label(item[0] + '   ' + item[1] + ' 海币', left, 161, 21, mint);
      key(mode, 'vGoods', 876, 133, 172, 52, '买入一件', mode.room ? () => mode.buy('goods') : null);
      label(other.port + '收购价  ' + world.price(other, port.good) + ' / 件', left, 206, 18, mist);
      line([left, 233, 1046, 233], hairline); label('码头见闻', left, 270, 22);
      paragraph(port === world.home && profile.journal ? '“亚特兰蒂斯？那只是老水手用来哄小孩的传说罢了，从来没人真的找到。”' : port.culture, left, 313, 426, 20, mist, 31);
      line([left, 415, 1046, 415], hairline);
      label(mode.rowing ? '旧木船' : '机动渔船', left, 454, 22);
      label('船况  ' + Math.ceil(profile.hull) + '%', 1045, 454, 21, mint, 'right');
      key(mode, 'vYard', left, 508, 438, 64, '前往船厂  ·  购买与修理', () => mode.open('yard'), 'boat', 'primary');
      if (mode.notice && (mode.notice.warning || mode.notice.text.indexOf('入账') === 0)) badge(mode.notice.text, 537, 87, mode.notice.warning);
    });
  }
  function yard(mode) {
    const profile = mode.profile, cost = Math.ceil(100 - profile.hull);
    panel(mode, mode.land.port + '船厂', 912, 555, () => {
      label('海币  ' + profile.coins, 867, 40, 23, mint, 'right');
      label('当前船只', 39, 121, 19, mist);
      label(mode.rowing ? '旧木船' : '机动渔船', 39, 169, 31);
      label('船况 ' + Math.ceil(profile.hull) + '%    ·    舱位 ' + world.capacity(profile), 39, 215, 20, mint);
      key(mode, 'vRepair', 39, 248, 315, 53, cost ? '修复船体  ·  ' + cost : '船体完好', cost ? () => mode.buy('repair') : null);
      line([39, 326, 355, 326], hairline);
      label(mode.rowing ? '机动渔船  /  舵轮驾驶' : '旧木船  /  双桨划行', 39, 363, 22);
      label(mode.rowing ? '基础舱位 18   ·   航速 14 m/s' : '舱位 12   ·   航速 5.6 m/s', 39, 405, 18, mist);
      const order = profile.ownsCutter ? mode.rowing ? '换乘机动渔船' : '换回旧木船' : '购船并换乘  ·  ' + mode.cutterCost;
      key(mode, 'vVessel', 39, 451, 315, 62, order, () => mode.buy('vessel'), 'boat', 'primary');
      line([392, 103, 392, 520], hairline); label('机动渔船改装', 431, 123, 22);
      label(mode.rowing ? '换乘机动渔船后可改装' : '每项最多升级三级，换船保留改装', 431, 167, 18, mist);
      Object.keys(mode.upgrades).forEach((id, index) => {
        const row = 243 + index * 105, level = profile[id], upgrade = mode.upgrades[id];
        label(upgrade.name + '  ' + level + ' / 3', 431, row - 11, 21);
        label(upgrade.desc, 431, row + 19, 17, mist);
        key(mode, 'vBuy' + id, 690, row - 24, 178, 53, level < 3 ? '升级  ' + upgrade.cost * (level + 1) : '已满级', level < 3 && !mode.rowing ? () => mode.buy(id) : null);
      });
      if (mode.notice) badge(mode.notice.text, 462, 79, mode.notice.warning);
    }, () => mode.open(mode.shop ? 'market' : null));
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
    panel(mode, '航志', 1030, 597, () => {
      const pages = [['log', '货舱'], ['book', '鱼谱'], ['stories', '灯塔手记']];
      if (profile.journal) pages.push(['diary', '远航者日记']);
      pages.forEach(([id, title], index) => key(mode, 'vTab' + id, 221 + index * 171, 15, 154, 46, title, () => mode.open(id), null, mode.panel === id ? 'primary' : ''));
      const story = mode.panel === 'stories', book = mode.panel === 'book';
      label('航程 ' + range(profile.sailed), 40, 114, 19, mint);
      label('已访 ' + profile.ports.length + ' / ' + world.ports.length + ' 港', 251, 114, 19, mist);
      label('海域 ' + profile.waters.length + ' / ' + world.areas.length, 455, 114, 19, mist);
      label('沉船 ' + profile.wrecks + ' 次', 634, 114, 19, mist);
      label('海币 ' + profile.coins, 985, 114, 21, mint, 'right');
      if (story) {
        const complete = profile.notes.length === world.ports.length;
        world.ports.forEach((port, index) => {
          const top = 150 + index * 73, solved = profile.notes.includes(port.id);
          UI.fillRR(32, top, 966, 64, 12, 'rgba(110,162,168,.11)');
          label(port.port, 54, top + 32, 22, pearl);
          label(solved ? port.story.slice(0, 23) + '…' : '登岸后寻找山坡上的铜环观测台', 243, top + 32, 18, solved ? mint : mist);
          key(mode, 'vNote' + port.id, 810, top + 7, 177, 48, solved ? '翻阅手记' : '标记港口', () => {
            if (!solved) { mode.pin(port.berth); return; }
            mode.reading = port; mode.open('archive');
          });
        });
        middle(complete ? '五座塔连成了洄游的航线。失踪的守灯人没有遇难，他在引鱼群回家。' : '潮汐旧事  ·  已拓印 ' + profile.notes.length + ' / 5 块铭牌', 515, 554, 20, mint);
        return;
      }
      const ids = book ? Object.keys(world.fish) : Object.keys(profile.cargo);
      pagination(mode, 782, 528, ids.length, 10);
      ids.slice(mode.page * 10, mode.page * 10 + 10).forEach((id, index) => {
        const left = 32 + index % 2 * 492, top = 153 + Math.floor(index / 2) * 72;
        const entry = world.items[id], amount = (book ? profile.book : profile.cargo)[id];
        UI.fillRR(left, top, 474, 61, 12, 'rgba(112,179,182,.11)');
        const iconColor = world.goods[id] ? '#c7dfc1' : '#' + ('000000' + entry[2].toString(16)).slice(-6);
        if (world.goods[id]) icon('cargo', left + 36, top + 30, 29, iconColor);
        else {
          const ctx = UI.ctx; ctx.save(); ctx.translate(left + 37, top + 31);
          line([-19, -9, -9, -3, 0, -9, 12, -7, 21, 0, 11, 8, 0, 9, -9, 3, -19, 9, -16, 0], '#acccd2', 1.1, true, amount ? iconColor : '#39515a');
          circle(11, -2, 1.7, ink); ctx.restore();
        }
        label(entry[0], left + 74, top + 31, 20, amount ? pearl : mist);
        if (book) {
          label(world.areas.find(area => area.pool.includes(id)).name, left + 212, top + 31, 17, mist);
          label(amount ? amount + ' 尾' : '未钓获', left + 448, top + 31, 18, amount ? mint : mist, 'right');
        } else {
          label('× ' + amount, left + 225, top + 31, 20, mint);
          label('基价  ' + entry[1], left + 448, top + 31, 19, mist, 'right');
        }
      });
      if (!ids.length) {
        icon('cargo', 515, 275, 68, mist); middle('还没有货物', 515, 357, 24, pearl);
        middle('在海上抛锚下竿，或进港买些土产', 515, 402, 20, mist);
      }
      label(book ? '已记录  ' + Object.keys(profile.book).length + ' / ' + ids.length + '  种海鱼' : '舱位  ' + world.count(profile.cargo) + ' / ' + world.capacity(profile), 41, 552, 21, mint);
      label(book ? '稀有大鱼要用竿钓' : mode.rowing ? '旧木船  ·  可到港口船厂换船' : '机动渔船  ·  靠港后可在鱼市出售', 314, 552, 18, mist);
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
  const pages = { opening, diary, yard, chart, log: journal, stories: journal, book: journal, market, note, archive: note, pause, wreck };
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
