'use strict';
// audio.js — every sound is synthesised from math at first use (no audio files). Built on PG.Synth.
const Sfx = (() => {
  const S = PG.Synth, SR = S.SR, TAU = Math.PI * 2, sm = PG.sm, nz = S.nz;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const env = (t, a, r) => Math.min(1, t / a) * Math.exp(-t * r);
  function ksPluck(buf, t0, f, dur, gain) {   // Karplus-Strong string added into buf
    const N = Math.max(2, Math.round(SR / f)), line = new Float32Array(N); for (let i = 0; i < N; i++) line[i] = nz();
    let p = 0, prev = 0; const i0 = Math.round(t0 * SR), n = Math.min(buf.length - i0, Math.round(dur * SR));
    for (let i = 0; i < n; i++) { const a = line[p], b = line[(p + 1) % N]; const v = (a + b) * .5 * .997; line[p] = v; p = (p + 1) % N; const o = a - prev * .3; prev = a; buf[(i0 + i) % buf.length] += o * gain * (1 - Math.pow(i / n, 3)); }
  }
  function pad(buf, t0, notes, dur, gain) {
    const i0 = Math.round(t0 * SR), n = Math.round(dur * SR);
    for (const m of notes) { const f = hz(m); for (let i = 0; i < n; i++) { const t = i / SR, e = sm(0, .5, t) * (1 - sm(dur - .7, dur, t)); buf[(i0 + i) % buf.length] += (Math.sin(TAU * f * t) + .35 * Math.sin(TAU * f * 2.003 * t + 1)) * gain * e; } }
  }
  const sounds = {
    // 金币：闷一点的金属轻碰，两声，不刺耳
    coin() { const bp = S.bq('bp', 1100, 2.2); return S.buf(.34, t => { const a = Math.sin(TAU * 880 * t) * env(t, .002, 22); const u = t - .09, b = u > 0 ? Math.sin(TAU * 1180 * u) * env(u, .002, 20) : 0; return (a + b) * .42 + bp.p(nz()) * env(t, .002, 30) * .12; }); },
    // water entry: a soft low rush, a rising bubble "bloop" (the air cavity closing) and a few droplets falling back — no hard noise burst
    splash(sec = .7) { const lp = S.bq('lp', 1300, .6), hp = S.bq('hp', 160, .7), R = PG.rng(3), dr = []; for (let k = 0; k < 7; k++) dr.push([.1 + R() * .4, 700 + R() * 1500, .05 + R() * .09]); let ph = 0;
      return S.norm(S.buf(sec, t => { ph += TAU * (170 + 430 * (1 - Math.exp(-t * 24))) / SR; let d = 0; for (const [t0, f, g] of dr) { const u = t - t0; if (u > 0 && u < .06) d += Math.sin(TAU * f * u * (1 + 5 * u)) * Math.exp(-u * 80) * g; } return hp.p(lp.p(nz())) * env(t, .008, 11) * .38 + Math.sin(ph) * env(t, .004, 20) * .55 + d; }), .55); },
    plop() { let ph = 0; return S.buf(.3, t => { ph += TAU * (200 + 320 * (1 - Math.exp(-t * 35))) / SR; return Math.sin(ph) * env(t, .003, 18) * .6; }); },
    // 咬钩：一声水下的闷“咕咚”，低频为主、起音柔和，没有尖锐泛音
    bite() { const lp = S.bq('lp', 240, .7); let p1 = 0; return S.norm(S.buf(.55, t => {
      p1 += TAU * (116 + 34 * (1 - Math.exp(-t * 14))) / SR;
      const u = t - .15;
      const body = Math.sin(p1) * Math.exp(-t * 6.5) * sm(0, .016, t) * .6;
      const knock = u > 0 ? Math.sin(TAU * 92 * u) * Math.exp(-u * 8) * sm(0, .012, u) * .2 : 0;
      return body + knock + lp.p(nz()) * Math.exp(-t * 8) * .06; }), .5); },
    // 摇轮：低沉的棘轮“咔”，频繁播放也不刺耳
    reel() { const bp = S.bq('bp', 620, 3.4); return S.buf(.05, t => (bp.p(nz()) * .65 + Math.sin(TAU * 220 * t) * .35) * env(t, .001, 90) * .35); },
    // 老鼠：压低音高的一声短叫，不再用高频啸叫
    squeak() { let ph = 0; const lp = S.bq('lp', 900, .7); return S.buf(.26, t => { ph += TAU * (540 + 130 * Math.sin(t * 24) + 150 * t) / SR; return (Math.sin(ph) * .8 + lp.p(nz()) * .18) * sm(0, .012, t) * Math.exp(-t * 10) * .42; }); },
    // 鱼上岸：水花 + 湿拍打 + 气泡，不是音乐盒
    land() { const lp = S.bq('lp', 2400, .8), lp2 = S.bq('lp', 420, .7), R = PG.rng(9); let ph = 0; const drops = []; for (let k = 0; k < 5; k++) drops.push([.06 + R() * .5, 600 + R() * 900, .05 + R() * .08]);
      return S.buf(.9, t => { ph += TAU * (140 + 180 * (1 - Math.exp(-t * 20))) / SR; const bloop = Math.sin(ph) * env(t, .004, 16) * .55; const u = t - .18, slap = u > 0 ? Math.sin(TAU * 110 * u) * env(u, .002, 24) * .45 : 0; let d = 0; for (const [t0, f, g] of drops) { const v = t - t0; if (v > 0 && v < .07) d += Math.sin(TAU * f * v * (1 + 3 * v)) * env(v, .002, 30) * g; } return bloop + slap + lp.p(nz()) * env(t, .006, 10) * .35 + lp2.p(nz()) * env(t, .02, 5) * .22 + d; }); },
    // 上鱼：两声柔和的木质轻响（G4 → C5），只用低阶泛音，不尖不吵
    catch() { const tone = (t, f, t0, g) => { const u = t - t0; return u > 0 ? Math.sin(TAU * f * u) * Math.exp(-u * 4.2) * sm(0, .016, u) * g : 0; };
      return S.norm(S.buf(.85, t => tone(t, 392, 0, .55) + tone(t, 523.25, .17, .45) + tone(t, 784, 0, .1)), .5); },
    // 稀有鱼：低音木琴式上行，起音柔和、音量压低
    rare() { const b = new Float32Array(Math.floor(SR * 1.6)); [60, 64, 67, 72, 76, 79].forEach((m, i) => { const f = hz(m); for (let k = 0; k < SR * .9; k++) { const t = k / SR; b[Math.round(i * .1 * SR) + k] += (Math.sin(TAU * f * t) + .1 * Math.sin(TAU * f * 2 * t)) * Math.exp(-t * 3.6) * sm(0, .016, t) * .2; } }); return S.norm(b, .55); },
    // 结算：温暖的低音三和弦，起音缓慢，听久了也不腻
    result() { const b = new Float32Array(Math.floor(SR * 1.9)); [48, 55, 64, 67].forEach((m, i) => { const f = hz(m); for (let k = 0; k < SR * 1.5; k++) { const t = k / SR; b[Math.round(i * .07 * SR) + k] += (Math.sin(TAU * f * t) + .1 * Math.sin(TAU * f * 2.002 * t)) * Math.exp(-t * 2.2) * sm(0, .03, t) * .2; } }); return S.norm(b, .5); },
    // 空竿/断线：低沉 line twang + 轻微落水，不再是下滑蜂鸣
    fail() { const lp = S.bq('lp', 900, .8); let ph = 0; return S.buf(.45, t => { ph += TAU * (260 - 90 * t) / SR; const u = t - .12, thud = u > 0 ? Math.sin(TAU * 95 * u) * env(u, .004, 18) * .32 : 0; return Math.sin(ph) * env(t, .005, 10) * .45 + lp.p(nz()) * env(t, .006, 14) * .22 + thud; }); },
    // 空军结算：空钩入水的轻响，音色更低沉，没有失败音的刺耳感
    empty() { const lp = S.bq('lp', 900, .7), lp2 = S.bq('lp', 280, .8), R = PG.rng(17); const drops = []; for (let k = 0; k < 4; k++) drops.push([.1 + R() * .35, 340 + R() * 380, .05 + R() * .06]);
      return S.buf(.8, t => { let d = 0; for (const [t0, f, g] of drops) { const u = t - t0; if (u > 0 && u < .07) d += Math.sin(TAU * f * u * (1 + 2 * u)) * env(u, .006, 24) * g; } const u = t - .18, hollow = u > 0 ? Math.sin(TAU * 150 * u) * env(u, .008, 12) * .22 : 0; return lp.p(nz()) * env(t, .012, 9) * .22 + lp2.p(nz()) * env(t, .02, 5) * .16 + d + hollow; }); },
    whoosh() { const lp = S.bq('lp', 1200, .8); return S.buf(.4, t => lp.p(nz()) * Math.sin(Math.PI * t / .4) * .55); },
    thunder() { const lp = S.bq('lp', 220, .7); return S.norm(S.buf(3.5, t => lp.p(nz()) * (1 + 2 * Math.abs(Math.sin(t * 6))) * env(t, .05, .9)), .8); },
    tick() { return S.buf(.06, t => Math.sin(TAU * 620 * t) * env(t, .002, 70) * .38); },
    ambWater() { const lp = S.bq('lp', 700, .7), lp2 = S.bq('lp', 2200, .8), n = 12 * SR, a = S.buf(14, (t) => lp.p(nz()) * (.55 + .45 * Math.sin(TAU * 7 * t / 12)) + lp2.p(nz()) * .25 * (.5 + .5 * Math.sin(TAU * 14 * t / 12 + 1)));
      return S.norm(loopify(a, n, Math.floor(SR * 1.8)), .5); },
    ambRain() { const hp = S.bq('hp', 1800, .6), lp = S.bq('lp', 9000, .6), n = 8 * SR, a = S.buf(9.5, () => lp.p(hp.p(nz())) * .55), R = PG.rng(2);
      for (let k = 0; k < 950; k++) { const t0 = Math.floor(R() * a.length), f = 2400 + R() * 4200, g = .25 + R() * .6, bp = S.bq('bp', f, 6); for (let i = 0; i < SR * .012 && t0 + i < a.length; i++) a[t0 + i] += bp.p(i === 0 ? 1 : 0) * g * 3 * Math.exp(-i / (SR * .004)); }   // individual drops on leaves / water
      const lo = S.bq('lp', 260, .7); for (let i = 0; i < a.length; i++) a[i] += lo.p(nz()) * .25; return S.norm(loopify(a, n, Math.floor(SR * 1.2)), .5); },
    ambWind() { const bp = S.bq('bp', 380, .9), bp2 = S.bq('bp', 1100, 1.6), lo = S.bq('lp', 160, .7), wh = S.bq('bp', 1700, 9), n = 10 * SR, a = S.buf(12, t => { const g = Math.pow(.5 + .5 * Math.sin(TAU * 7 * t / 10 + Math.sin(TAU * 3 * t / 10) * 2), 1.6), x = nz(); return bp.p(x) * (.25 + .75 * g) + bp2.p(x) * .35 * g * g + lo.p(x) * .6 * (.4 + g) + wh.p(x) * .12 * g * g * g; });
      return S.norm(loopify(a, n, Math.floor(SR * 2)), .5); },
    // ---- place-specific ambience (each loops seamlessly) ----
    ambCalm() { const lp = S.bq('lp', 420, .6), lp2 = S.bq('lp', 1000, .7), n = 12 * SR, a = S.buf(14, t => lp.p(nz()) * (.5 + .5 * Math.sin(TAU * 6 * t / 12)) * .9 + lp2.p(nz()) * .16 * (.5 + .5 * Math.sin(TAU * 16 * t / 12 + 1)) * (.4 + .6 * Math.sin(TAU * 3 * t / 12 + 2) ** 2)); return S.norm(loopify(a, n, Math.floor(SR * 1.8)), .4); },
    ambBrook() { const bp = S.bq('bp', 1100, .7), hp = S.bq('hp', 2500, .7), n = 12 * SR, a = S.buf(14, t => bp.p(nz()) * (.55 + .25 * Math.sin(TAU * 36 * t / 12)) + hp.p(nz()) * .18), R = PG.rng(7);
      for (let k = 0; k < 900; k++) { const t0 = Math.floor(R() * a.length), f = 500 + R() * 1700, g = .08 + R() * .2; let ph = 0; for (let i = 0; i < SR * .03 && t0 + i < a.length; i++) { ph += TAU * f * (1 + 1.2 * i / (SR * .03)) / SR; a[t0 + i] += Math.sin(ph) * g * Math.exp(-i / (SR * .009)); } }
      return S.norm(loopify(a, n, Math.floor(SR * 1.6)), .5); },
    ambInsect() { const n = 8 * SR, a = new Float32Array(10 * SR), R = PG.rng(11); for (let v = 0; v < 4; v++) { const f = Math.round((3900 + v * 330 + R() * 120) * 8) / 8, rate = Math.round((24 + v * 3.5) * 8) / 8, gate = Math.round((.35 + R() * .5) * 4) / 4, ph0 = R() * 6; let ph = 0; for (let i = 0; i < a.length; i++) { const t = i / SR; ph += TAU * f / SR; const burst = Math.pow(Math.max(0, Math.sin(TAU * gate * t + ph0)), .6), am = Math.max(0, Math.sin(TAU * rate * t)); a[i] += Math.sin(ph) * am * burst * .09; } }
      const lp = S.bq('lp', 500, .6); for (let i = 0; i < a.length; i++) a[i] += lp.p(nz()) * .06; return S.norm(loopify(a, n, Math.floor(SR * 1.2)), .35); },
    ambShore() { const lp = S.bq('lp', 1400, .7), hp = S.bq('hp', 900, .7), n = 12 * SR, a = S.buf(14, t => { const p = t % 4, sw = Math.pow(Math.sin(Math.PI * Math.min(1, p / 3)), 2.2) * (.7 + .3 * Math.sin(TAU * 25 * t / 12)), x = nz(); return lp.p(x) * sw * .8 + hp.p(x) * Math.pow(sw, 3) * .35 + lp.p(nz()) * .08; }); return S.norm(loopify(a, n, Math.floor(SR * 1.8)), .5); },
    frog(seed) { const R = PG.rng(Math.floor((seed || 1) * 331)), f0 = 150 + R() * 120, n = 2 + Math.floor(R() * 3), b = new Float32Array(Math.floor(SR * (.16 * n + .2))); for (let j = 0; j < n; j++) { let ph = 0; const ts = j * .16; for (let i = 0; i < SR * .12; i++) { const t = i / SR; ph += TAU * (f0 * (1 + .25 * t / .12)) / SR; const k = Math.floor(ts * SR) + i; if (k < b.length) b[k] += (Math.sin(ph) + .5 * Math.sin(2 * ph)) * Math.sin(Math.PI * t / .12) * (.6 + .4 * Math.sin(TAU * 60 * t)) * .3; } } return b; },
    gull() { let ph = 0; const bp = S.bq('bp', 2600, 1.6), bp2 = S.bq('bp', 4300, 3), notes = [[0, .3, 2350, 1850], [.36, .28, 2450, 1950], [.7, .26, 2300, 1900], [1.02, .62, 2250, 1250]];
      return S.norm(S.buf(1.8, t => { let o = 0; for (const [t0, d, f0, f1] of notes) { if (t < t0 || t > t0 + d) continue; const u = (t - t0) / d, f = (f0 + (f1 - f0) * u) * (1 + .035 * Math.sin(t * 60)); ph += TAU * f / SR; const e = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), .55); o += (Math.sin(ph) + .55 * Math.sin(2 * ph) + .3 * Math.sin(3 * ph) + .12 * Math.sin(5 * ph) + nz() * .22) * e; } return bp.p(o) * .8 + bp2.p(o) * .45; }), .55); },
    wave(sec = 5) { const lp = S.bq('lp', 1300, .7), hp = S.bq('hp', 700, .7); return S.norm(S.buf(sec, t => { const u = t / sec, sw = Math.pow(Math.sin(Math.PI * Math.min(1, u)), 2.4) * (.6 + .4 * Math.sin(t * 2.6 + 1)), x = nz(); return lp.p(x) * sw + hp.p(x) * Math.pow(sw, 3) * .55; }), .6); },
    // a single small-bird call: 2-4 short rising/falling notes, picked per play via args seed
    chirp(seed) { const R = PG.rng(Math.floor((seed || 1) * 977)), n = 2 + Math.floor(R() * 3), f0 = 2600 + R() * 1600, b = new Float32Array(Math.floor(SR * (.18 * n + .15))); for (let j = 0; j < n; j++) { let ph = 0; const ts = j * (.15 + R() * .05), up = R() < .5 ? 1 : -1; for (let i = 0; i < SR * .09; i++) { const t = i / SR; ph += TAU * (f0 + up * 900 * t / .09 + 220 * Math.sin(t * 90)) / SR; const k = Math.floor(ts * SR) + i; if (k < b.length) b[k] += Math.sin(ph) * Math.sin(Math.PI * t / .09) * .22; } } return b; },
    birds() { const b = new Float32Array(SR * 6), R = PG.rng(5); for (let k = 0; k < 9; k++) { const t0 = R() * 5, f0 = 2200 + R() * 1800, n = 3 + Math.floor(R() * 4); for (let j = 0; j < n; j++) { let ph = 0; const ts = t0 + j * .11; for (let i = 0; i < SR * .08; i++) { const t = i / SR; ph += TAU * (f0 + 900 * Math.sin(t * 60 + k)) / SR; b[Math.floor(ts * SR) + i] += Math.sin(ph) * Math.sin(Math.PI * t / .08) * .25; } } } return b; },
    bgm() {   // 8 bars of C - Am - F - G on a C major pentatonic melody, 88 bpm
      const beat = 60 / 88, bars = 8, dur = beat * 4 * bars, b = new Float32Array(Math.round(dur * SR)), R = PG.rng(21);
      const chords = [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]], roots = [36, 33, 29, 31], pent = [60, 62, 64, 67, 69, 72, 74, 76];
      for (let bar = 0; bar < bars; bar++) { const c = bar % 4, t0 = bar * beat * 4; pad(b, t0, chords[c], beat * 4 + .3, .05);
        ksPluck(b, t0, hz(roots[c]), beat * 2, .5); ksPluck(b, t0 + beat * 2, hz(roots[c]), beat * 2, .4);
        let idx = 2 + Math.floor(R() * 3); for (let s = 0; s < 8; s++) { if (R() < .22) continue; idx = Math.max(0, Math.min(pent.length - 1, idx + [-2, -1, 0, 1, 1, 2][Math.floor(R() * 6)])); ksPluck(b, t0 + s * beat / 2, hz(pent[idx]), beat * 1.5, .42); }
        for (let s = 0; s < 8; s++) { const i0 = Math.round((t0 + s * beat / 2 + (s % 2 ? 0 : 0)) * SR); const hp = S.bq('lp', 3000, .7); for (let i = 0; i < SR * .03; i++) b[(i0 + i) % b.length] += hp.p(nz()) * Math.exp(-i / (SR * .01)) * (s % 2 ? .024 : .012); } }
      return S.norm(b, .55);
    }
  };
  // 循环接缝处理：多合成的 x 个样本本来是“循环之后的续音”，把它交叉淡化进开头。
  // 这样 out[n-1]=a[n-1] 与 out[0]≈a[n] 是原始波形里相邻的样本，回到 0 播放时天然连续，
  // 不依赖 AudioBufferSourceNode.loopStart（部分小游戏内核不实现该属性，会留下接缝突变）。
  const loopify = (a, n, x) => {
    x = Math.min(x, Math.max(1, a.length - n));
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = a[i];
    for (let j = 0; j < x; j++) { const w = (j + 1) / (x + 1); out[j] = a[j] * w + a[n + j] * (1 - w); }
    return out;
  };
  Object.assign(S.sounds, sounds);
  let loops = {}, started = false, gT = 14, wT = 2, bT = 9, cur = { w: 0, r: 0, wi: 0, bird: 0, music: 1, scene: 'menu' }, fT = 12;
  // how much of each bed belongs to a place: calm lapping, babbling brook, night insects, waves on rock
  const BEDS = { menu: { calm: .8 }, mine: { calm: .5 }, lake: { calm: .6 }, stream: { brook: 1 }, marsh: { calm: .25, insect: 1 }, reservoir: { shore: 1, calm: .15 } };
  const api = {
    // 加载页调用：把较重的氛围音先合成成 PCM，start() 时无需再现场计算
    prewarm() { ['ambCalm', 'ambBrook', 'ambInsect', 'ambShore', 'ambRain', 'ambWind'].forEach(n => S.prepare(n)); },
    start() { S.start(); if (started) return; started = true;
      loops.calm = S.loop('ambCalm', { gain: 0 }); loops.brook = S.loop('ambBrook', { gain: 0 }); loops.insect = S.loop('ambInsect', { gain: 0 }); loops.shore = S.loop('ambShore', { gain: 0 }); loops.rain = S.loop('ambRain', { gain: 0 }); loops.wind = S.loop('ambWind', { gain: 0 }); applyAmb(); },
    play(n, o) { S.play(n, o); },
    // ambience mix: water 0..1, rain 0..1, wind 0..1, birds 0..1, music 0..1
    mix(o) { Object.assign(cur, o); applyAmb(); },
    scene(id) { if (cur.scene !== id) { cur.scene = id; applyAmb(); } },
    // random one-shots: seagull calls and surf swells; rates scale the average frequency (1 ≈ every ~12 s / ~7 s)
    tick(dt, o) { if (!started || !S.enabled) return; gT -= dt * (o.gull || 0); wT -= dt * (o.wave || 0); bT -= dt * (o.bird || 0); fT -= dt * (o.frog || 0);
      if (fT <= 0) { fT = 7 + Math.random() * 14; S.play('frog', { args: [Math.floor(Math.random() * 10) + 1], gain: .22 + Math.random() * .12, pan: (Math.random() - .5) * 1.6, rate: .9 + Math.random() * .2, send: .5 }); }
      if (bT <= 0) { bT = 25 + Math.random() * 40; S.play('chirp', { args: [Math.floor(Math.random() * 12) + 1], gain: .16 + Math.random() * .1, pan: (Math.random() - .5) * 1.6, rate: .95 + Math.random() * .12, send: .5 }); }
      if (gT <= 0) { gT = 30 + Math.random() * 40; S.play('gull', { gain: .3 + Math.random() * .25, pan: (Math.random() - .5) * 1.6, rate: .92 + Math.random() * .22, send: .55 }); }
      if (wT <= 0) { wT = 4 + Math.random() * 6; S.play('wave', { gain: .22 + Math.random() * .12, pan: (Math.random() - .5) * 1.2, rate: .9 + Math.random() * .2, send: .4, args: [5] }); } },
    setEnabled(v) { S.setEnabled(v); }
  };
  function applyAmb() { const B = BEDS[cur.scene] || BEDS.menu, quiet = 1 - Math.min(1, cur.r * 1.3), w = cur.w; if (loops.calm) loops.calm.setGain(.2 * (B.calm || 0) * w); if (loops.brook) loops.brook.setGain(.3 * (B.brook || 0) * w * (1 - .4 * cur.r)); if (loops.insect) loops.insect.setGain(.2 * (B.insect || 0) * quiet * (1 - .6 * Math.min(1, cur.wi))); if (loops.shore) loops.shore.setGain(.28 * (B.shore || 0) * w * (1 + .6 * cur.wi)); if (loops.rain) loops.rain.setGain(.6 * cur.r); if (loops.wind) loops.wind.setGain(.45 * cur.wi); }
  return api;
})();
// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Sfx = Sfx;
