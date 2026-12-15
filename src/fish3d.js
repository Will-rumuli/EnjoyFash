'use strict';
// fish3d.js — procedural freshwater fish: parametric body (superellipse rings along a profile), painted skin textures,
// ray-textured fins, barbels, eyes; a vertex-shader tail bend does the swimming. Head points to +x, up is +y.
const Fish3D = (() => {
  const { clamp, rng, lerp } = PG;
  const V3 = THREE.Vector3;

  // body profile presets: [t (0 snout .. 1 tail), height fraction]
  const PROF = {
    deep: [[0, 0], [.03, .12], [.1, .38], [.2, .68], [.32, .94], [.42, 1], [.55, .97], [.7, .8], [.85, .58], [1, .44]],
    mid: [[0, 0], [.03, .14], [.1, .4], [.2, .68], [.32, .94], [.44, 1], [.58, .97], [.74, .8], [.88, .6], [1, .46]],
    long: [[0, 0], [.03, .18], [.1, .46], [.22, .76], [.38, .96], [.52, 1], [.7, .96], [.85, .8], [1, .58]],
    eel: [[0, 0], [.03, .5], [.1, .9], [.5, 1], [.9, .88], [1, .66]],
    head: [[0, 0], [.03, .2], [.1, .55], [.22, .88], [.34, 1], [.5, .98], [.7, .8], [.88, .58], [1, .5]],
    cat: [[0, 0], [.03, .24], [.1, .6], [.2, .92], [.3, 1], [.5, .9], [.8, .66], [1, .52]],
    pike: [[0, 0], [.03, .2], [.1, .55], [.24, .86], [.4, .98], [.55, 1], [.78, .94], [1, .72]]
  };
  const crv = ks => t => {     // Catmull-Rom through keys
    t = clamp(t); let i = 0; while (i < ks.length - 2 && t > ks[i + 1][0]) i++;
    const p = j => ks[clamp(j, 0, ks.length - 1)][1], u = (t - ks[i][0]) / (ks[i + 1][0] - ks[i][0]), u2 = u * u, u3 = u2 * u;
    return .5 * ((2 * p(i + 1)) + (-p(i) + p(i + 2)) * u + (2 * p(i) - 5 * p(i + 1) + 4 * p(i + 2) - p(i + 3)) * u2 + (-p(i) + 3 * p(i + 1) - 3 * p(i + 2) + p(i + 3)) * u3);
  };

  // ---- species looks ----
  const L_ = (o) => o;
  const LOOK = {
    crucian: L_({ prof: 'deep', H: .43, wr: .36, dorsal: .56, arch: .58, back: [80, 82, 54], mid: [178, 162, 96], belly: [236, 230, 202], scales: .3, fin: [150, 140, 105],
      dors: [{ t0: .25, t1: .7, h: .16, sweep: .12 }], anal: [{ t0: .7, t1: .82, h: .1 }], caudal: { h: .2, len: .2, fork: .4 }, eye: { t: .09, r: .02 } }),
    tilapia: L_({ prof: 'mid', H: .4, wr: .34, dorsal: .56, arch: .3, back: [92, 98, 92], mid: [168, 164, 146], belly: [228, 214, 204], scales: .16, bars: 7, caudalSpot: 1, fin: [135, 120, 120],
      dors: [{ t0: .24, t1: .78, h: .12, sweep: .16 }], anal: [{ t0: .66, t1: .8, h: .1 }], caudal: { h: .2, len: .17, fork: .1, round: 1 }, eye: { t: .08, r: .022 }, pelv: { t: .3, h: .13 } }),
    bream: L_({ prof: 'deep', H: .55, wr: .22, dorsal: .52, arch: .18, back: [96, 108, 110], mid: [196, 202, 192], belly: [238, 240, 232], scales: .16, sheen: 1, fin: [130, 140, 140],
      dors: [{ t0: .29, t1: .43, h: .2, sweep: .18 }], anal: [{ t0: .5, t1: .88, h: .09 }], caudal: { h: .22, len: .22, fork: .5 }, eye: { t: .08, r: .02 } }),
    silver: L_({ prof: 'mid', H: .34, wr: .3, dorsal: .54, arch: .1, back: [120, 128, 124], mid: [212, 218, 214], belly: [246, 248, 246], scales: .1, sheen: 1, fin: [190, 200, 198],
      dors: [{ t0: .36, t1: .5, h: .14, sweep: .14 }], anal: [{ t0: .52, t1: .86, h: .1 }], caudal: { h: .2, len: .22, fork: .55 }, eye: { t: .065, r: .02, low: 1 } }),
    carp: L_({ prof: 'mid', H: .34, wr: .46, dorsal: .58, arch: .5, back: [94, 76, 40], mid: [192, 150, 68], belly: [232, 208, 142], scales: .32, fin: [176, 112, 62],
      dors: [{ t0: .27, t1: .62, h: .15, sweep: .08, pw: 1 }], anal: [{ t0: .68, t1: .8, h: .1 }], caudal: { h: .2, len: .2, fork: .35 }, eye: { t: .085, r: .02 }, barbels: [.07, .045], pelv: { t: .43, h: .12 } }),
    grass: L_({ prof: 'long', H: .27, wr: .62, dorsal: .56, arch: .2, back: [88, 96, 50], mid: [162, 150, 84], belly: [226, 222, 172], scales: .34, mesh: 1, fin: [112, 112, 92],
      dors: [{ t0: .38, t1: .55, h: .13, sweep: .1 }], anal: [{ t0: .66, t1: .8, h: .09 }], caudal: { h: .17, len: .2, fork: .3 }, eye: { t: .07, r: .018 }, pelv: { t: .46, h: .1 } }),
    bighead: L_({ prof: 'head', H: .38, wr: .48, dorsal: .56, arch: .2, back: [66, 72, 66], mid: [150, 150, 136], belly: [226, 226, 216], scales: .1, clouds: 1, headWide: .45, fin: [90, 92, 88],
      dors: [{ t0: .4, t1: .54, h: .13, sweep: .14 }], anal: [{ t0: .6, t1: .84, h: .1 }], caudal: { h: .2, len: .2, fork: .45 }, eye: { t: .08, r: .026, low: 1 }, pelv: { t: .48, h: .11 } }),
    bass: L_({ prof: 'mid', H: .3, wr: .5, dorsal: .56, arch: .2, back: [52, 92, 42], mid: [136, 152, 76], belly: [226, 226, 188], scales: .22, band: 1, fin: [96, 120, 70],
      dors: [{ t0: .24, t1: .45, h: .1, sweep: .06, spiny: 1 }, { t0: .5, t1: .7, h: .11, sweep: .12 }], anal: [{ t0: .68, t1: .8, h: .09 }], caudal: { h: .2, len: .17, fork: .15 }, eye: { t: .08, r: .026 }, pelv: { t: .34, h: .11 }, mouth: 1 }),
    snakehead: L_({ prof: 'pike', H: .21, wr: .8, dorsal: .55, arch: 0, back: [44, 44, 32], mid: [96, 90, 58], belly: [206, 194, 150], scales: .2, blotch: 1, fin: [84, 70, 48], flatHead: 1,
      dors: [{ t0: .24, t1: .9, h: .075, sweep: .0, pw: .3 }], anal: [{ t0: .46, t1: .9, h: .07, pw: .3 }], caudal: { h: .15, len: .17, fork: 0, round: 1 }, eye: { t: .06, r: .018 }, pelv: { t: .3, h: .08 } }),
    yellowcat: L_({ prof: 'cat', H: .27, wr: .62, dorsal: .56, arch: .1, back: [84, 66, 40], mid: [192, 150, 70], belly: [234, 210, 134], patches: 1, fin: [176, 128, 60],
      dors: [{ t0: .27, t1: .37, h: .13, sweep: .1, spiny: 1 }, { t0: .66, t1: .78, h: .05, sweep: .1 }], anal: [{ t0: .52, t1: .74, h: .09 }], caudal: { h: .17, len: .19, fork: .35 }, eye: { t: .08, r: .016 }, barbels: [.17, .1, .08, .06], pelv: { t: .46, h: .09 }, headWide: .5 }),
    catfish: L_({ prof: 'cat', H: .24, wr: .8, dorsal: .6, arch: 0, back: [36, 42, 32], mid: [84, 88, 62], belly: [172, 172, 142], mottle: 1, fin: [62, 64, 50],
      dors: [{ t0: .24, t1: .3, h: .06, sweep: .1 }], anal: [{ t0: .36, t1: .96, h: .08, pw: .2 }], caudal: { h: .12, len: .11, fork: 0, round: 1 }, eye: { t: .07, r: .012 }, barbels: [.2, .17, .08, .07, .07, .06], pelv: { t: .5, h: .07 }, headWide: .8 }),
    loach: L_({ prof: 'eel', H: .105, wr: .98, dorsal: .54, arch: 0, back: [76, 66, 40], mid: [148, 122, 72], belly: [216, 196, 146], dots: 2, fin: [128, 108, 72],
      dors: [{ t0: .55, t1: .63, h: .045, sweep: .02 }], anal: [{ t0: .71, t1: .78, h: .035 }], caudal: { h: .075, len: .085, fork: 0, round: 1 }, eye: { t: .042, r: .006, low: 1 }, barbels: [.08, .06, .05, .045, .04], pelv: { t: .5, h: .032 } }),
    mandarin: L_({ prof: 'deep', H: .36, wr: .4, dorsal: .56, arch: .3, back: [100, 112, 36], mid: [196, 172, 62], belly: [228, 218, 152], scales: .22, mandarin: 1, fin: [200, 170, 70],
      dors: [{ t0: .24, t1: .5, h: .13, sweep: .0, spiny: 1 }, { t0: .52, t1: .7, h: .1, sweep: .1 }], anal: [{ t0: .68, t1: .8, h: .1 }], caudal: { h: .2, len: .18, fork: .1, round: 1 }, eye: { t: .08, r: .026 }, pelv: { t: .34, h: .11 }, mouth: 1 }),
    black: L_({ prof: 'long', H: .27, wr: .66, dorsal: .56, arch: .1, back: [30, 34, 36], mid: [68, 72, 68], belly: [170, 172, 164], scales: .3, mesh: 1, fin: [60, 62, 62],
      dors: [{ t0: .4, t1: .55, h: .13, sweep: .1 }], anal: [{ t0: .68, t1: .8, h: .09 }], caudal: { h: .18, len: .2, fork: .32 }, eye: { t: .07, r: .017 }, pelv: { t: .46, h: .1 } }),
    koi: L_({ prof: 'mid', H: .33, wr: .46, dorsal: .58, arch: .5, back: [246, 242, 235], mid: [248, 244, 238], belly: [250, 246, 240], scales: .16, koi: 1, fin: [244, 226, 214],
      dors: [{ t0: .27, t1: .62, h: .15, sweep: .08 }], anal: [{ t0: .68, t1: .8, h: .1 }], caudal: { h: .22, len: .24, fork: .35, soft: 1 }, eye: { t: .085, r: .02 }, barbels: [.06, .04], pelv: { t: .43, h: .13 } }),
    mouko: L_({ prof: 'mid', H: .25, wr: .38, dorsal: .56, arch: .1, back: [64, 82, 70], mid: [150, 182, 184], belly: [236, 240, 232], scales: .1, sheen: 1, vbars: 1, fin: [214, 126, 74],
      dors: [{ t0: .4, t1: .52, h: .11, sweep: .12 }], anal: [{ t0: .5, t1: .8, h: .12 }], caudal: { h: .2, len: .19, fork: .45 }, eye: { t: .08, r: .024 }, pelv: { t: .46, h: .1 }, mouth: 1 }),
    rainbow: L_({ prof: 'mid', H: .26, wr: .42, dorsal: .56, arch: .15, back: [60, 88, 66], mid: [160, 166, 150], belly: [238, 238, 226], scales: .08, sheen: 1, stripe: [220, 96, 112], spots: 1, fin: [140, 150, 128],
      dors: [{ t0: .4, t1: .52, h: .12, sweep: .12 }], anal: [{ t0: .64, t1: .76, h: .1 }], caudal: { h: .2, len: .2, fork: .25 }, eye: { t: .07, r: .024 }, pelv: { t: .5, h: .09 }, mouth: 1 }),
    lenok: L_({ prof: 'long', H: .25, wr: .42, dorsal: .56, arch: .1, back: [72, 66, 48], mid: [176, 154, 112], belly: [230, 218, 186], scales: .06, sheen: 1, spots: 1, fin: [200, 124, 70],
      dors: [{ t0: .4, t1: .52, h: .12, sweep: .1 }], anal: [{ t0: .66, t1: .78, h: .1 }], caudal: { h: .2, len: .2, fork: .3 }, eye: { t: .07, r: .02 }, pelv: { t: .5, h: .1 }, mouth: 1 }),
    taimen: L_({ prof: 'pike', H: .2, wr: .62, dorsal: .56, arch: 0, back: [58, 54, 62], mid: [128, 108, 100], belly: [214, 200, 176], scales: .05, spots: 2, fin: [186, 74, 44], flatHead: 1,
      dors: [{ t0: .56, t1: .68, h: .1, sweep: .1 }], anal: [{ t0: .72, t1: .84, h: .09 }], caudal: { h: .2, len: .22, fork: .3, round: 0 }, eye: { t: .06, r: .018 }, pelv: { t: .5, h: .1 }, mouth: 1 }),
    culter: L_({ prof: 'long', H: .22, wr: .34, dorsal: .56, arch: .05, back: [100, 112, 104], mid: [204, 214, 210], belly: [248, 250, 248], scales: .07, sheen: 1, fin: [190, 200, 196],
      dors: [{ t0: .5, t1: .62, h: .1, sweep: .12 }], anal: [{ t0: .5, t1: .9, h: .1 }], caudal: { h: .2, len: .22, fork: .5 }, eye: { t: .06, r: .02 }, pelv: { t: .48, h: .09 }, mouth: 1 }),
    ganfish: L_({ prof: 'pike', H: .18, wr: .56, dorsal: .56, arch: 0, back: [60, 68, 54], mid: [160, 164, 120], belly: [230, 228, 204], scales: .1, sheen: 1, fin: [150, 150, 110], flatHead: 1,
      dors: [{ t0: .58, t1: .68, h: .09, sweep: .1 }], anal: [{ t0: .7, t1: .84, h: .08 }], caudal: { h: .2, len: .24, fork: .5 }, eye: { t: .06, r: .018 }, pelv: { t: .5, h: .08 }, mouth: 1 }),
    eel: L_({ prof: 'eel', H: .09, wr: .95, dorsal: .56, arch: 0, back: [92, 76, 34], mid: [168, 140, 62], belly: [218, 190, 108], patches: 1, dots: 1, fin: [150, 120, 50],
      dors: [{ t0: .5, t1: .98, h: .03, sweep: 0, pw: .2 }], anal: [{ t0: .6, t1: .98, h: .025, pw: .2 }], caudal: { h: .04, len: .05, fork: 0, round: 1 }, eye: { t: .05, r: .008 } })
  };


  const rgb = (c, a = 1, k = 1) => `rgba(${Math.round(clamp(c[0] * k, 0, 255))},${Math.round(clamp(c[1] * k, 0, 255))},${Math.round(clamp(c[2] * k, 0, 255))},${a})`;
  function blob(g, R, x, y, rx, ry, n = 7) { for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse(x + (R() - .5) * rx * .9, y + (R() - .5) * ry * .9, rx * (.35 + R() * .45), ry * (.35 + R() * .45), R() * 3, 0, 6.3); g.fill(); } }

  function paintSkin(id, L) {
    const W = 512, H = 256, c = Platform.createCanvas(W, H), g = c.getContext('2d'), R = rng(id.length * 977 + id.charCodeAt(0));
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, rgb(L.back)); gr.addColorStop(.36, rgb(L.mid)); gr.addColorStop(.7, rgb(L.belly)); gr.addColorStop(1, rgb(L.belly, 1, .98));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (L.sheen) { const s = g.createLinearGradient(0, H * .3, 0, H * .62); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(.5, 'rgba(255,255,255,.28)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, H * .3, W, H * .32); }
    // species marks
    g.fillStyle = 'rgba(0,0,0,.2)';
    if (L.vbars) { g.fillStyle = 'rgba(70,130,160,.38)'; for (let i = 0; i < 11; i++) { const x = W * (.26 + i * .062); g.fillRect(x, H * .1, 9, H * .62); } }
    if (L.stripe) { const s2 = g.createLinearGradient(0, H * .3, 0, H * .58); s2.addColorStop(0, 'rgba(220,96,112,0)'); s2.addColorStop(.5, rgb(L.stripe, .78)); s2.addColorStop(1, 'rgba(220,96,112,0)'); g.fillStyle = s2; g.fillRect(W * .18, H * .28, W * .8, H * .32); }
    if (L.spots) { const n = L.spots === 2 ? 260 : 340; for (let i = 0; i < n; i++) { const x = W * (.2 + R() * .78), y = R() * H * (.62 - .12 * (L.spots === 2)); g.fillStyle = `rgba(14,12,12,${.5 + R() * .4})`; if (L.spots === 2) { g.fillRect(x - 3, y - 1, 6, 2); g.fillRect(x - 1, y - 3, 2, 6); } else { g.beginPath(); g.arc(x, y, 1.2 + R() * 2.2, 0, 6.3); g.fill(); } } }    if (L.bars) for (let i = 0; i < L.bars; i++) { const x = W * (.24 + i * .09); g.fillStyle = 'rgba(40,30,30,.26)'; g.fillRect(x, 0, 16, H * .72); }
    if (L.caudalSpot) { g.fillStyle = 'rgba(16,14,10,.5)'; g.beginPath(); g.ellipse(W * .93, H * .4, 17, 23, 0, 0, 6.3); g.fill(); }
    if (L.band) { g.fillStyle = 'rgba(20,35,15,.85)'; for (let x = W * .12; x < W * .96; x += 12) { g.beginPath(); g.ellipse(x, H * (.44 + .05 * Math.sin(x * .05)), 14, 15 + 5 * R(), 0, 0, 6.3); g.fill(); } }
    if (L.blotch) { g.fillStyle = 'rgba(12,10,6,.72)'; for (let i = 0; i < 7; i++) { const x = W * (.22 + i * .1); blob(g, R, x, H * (.36 + .06 * (i % 2)), 22, 20, 4); blob(g, R, x + 6, H * .62, 16, 12, 3); } }
    if (L.patches) { g.fillStyle = 'rgba(40,24,10,.6)'; blob(g, R, W * .2, H * .28, 40, 34, 6); blob(g, R, W * .56, H * .3, 60, 40, 8); blob(g, R, W * .82, H * .3, 40, 40, 6); }
    if (L.mottle) { for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(10,14,8,${.12 + R() * .3})`; g.beginPath(); g.arc(R() * W, R() * H * .75, 6 + R() * 22, 0, 6.3); g.fill(); } for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(150,160,110,${.06 + R() * .12})`; g.beginPath(); g.arc(R() * W, R() * H * .7, 5 + R() * 12, 0, 6.3); g.fill(); } }
    if (L.clouds) { for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(20,22,20,${.1 + R() * .22})`; g.beginPath(); g.ellipse(W * (.2 + R() * .75), H * (.08 + R() * .5), 12 + R() * 26, 8 + R() * 16, R() * 3, 0, 6.3); g.fill(); } }
    if (L.dots) { const nd = L.dots === 2 ? 720 : 400; for (let i = 0; i < nd; i++) { g.fillStyle = `rgba(26,18,8,${.32 + R() * .42})`; g.beginPath(); g.arc(R() * W, R() * H * (L.dots === 2 ? .8 : .72), 1 + R() * (L.dots === 2 ? 1.7 : 2.4), 0, 6.3); g.fill(); } g.fillStyle = 'rgba(30,22,10,.25)'; g.fillRect(0, H * .43, W, 10); }
    if (L.mandarin) { g.fillStyle = 'rgba(54,34,12,.78)'; g.beginPath(); g.moveTo(W * .0, H * .3); g.lineTo(W * .2, H * .5); g.lineTo(W * .2, H * .62); g.lineTo(0, H * .5); g.fill(); for (let i = 0; i < 5; i++) { const x = W * (.28 + i * .13); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 40, 0); g.lineTo(x + 26 + R() * 16, H * (.5 + R() * .12)); g.lineTo(x - 6, H * .55); g.fill(); } g.fillStyle = 'rgba(54,34,12,.45)'; blob(g, R, W * .5, H * .4, 90, 30, 14); }
    if (L.koi) {
      g.fillStyle = 'rgba(226,58,36,.96)'; blob(g, R, W * .12, H * .12, 30, 26, 4); blob(g, R, W * .38, H * .14, 70, 52, 9); blob(g, R, W * .72, H * .2, 80, 56, 9); g.fillStyle = 'rgba(226,58,36,.85)'; blob(g, R, W * .56, H * .36, 40, 26, 6);
      g.fillStyle = 'rgba(24,24,28,.95)'; blob(g, R, W * .3, H * .22, 22, 18, 4); blob(g, R, W * .62, H * .1, 26, 18, 4); blob(g, R, W * .88, H * .3, 18, 16, 3);
    }
    if (L.scales) {
      const sz = 14 + (L.scales > .25 ? 6 : 0), a = L.scales;
      for (let row = 0, y = 6; y < H * .92; row++, y += sz * .68) for (let x = (row % 2) * sz * .5 + 2; x < W; x += sz) {
        g.strokeStyle = L.mesh ? `rgba(20,20,10,${a * 1.2})` : `rgba(40,30,10,${a})`; g.lineWidth = L.mesh ? 1.6 : 1.2; g.beginPath(); g.arc(x, y, sz * .62, -1.15, 1.15); g.stroke();
        g.fillStyle = `rgba(255,255,255,${a * .26})`; g.beginPath(); g.arc(x - 1.5, y - 1, sz * .26, 0, 6.3); g.fill();
      }
    }
    // belly light, lateral line, head and gill cover
    const bl = g.createLinearGradient(0, H * .7, 0, H); bl.addColorStop(0, 'rgba(255,255,255,0)'); bl.addColorStop(1, 'rgba(255,255,255,.35)'); g.fillStyle = bl; g.fillRect(0, H * .7, W, H * .3);
    g.strokeStyle = 'rgba(40,30,20,.35)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(W * .2, H * .42); g.quadraticCurveTo(W * .5, H * .47, W * .97, H * .44); g.stroke(); g.setLineDash([]);
    const hd = g.createLinearGradient(0, 0, W * .22, 0); hd.addColorStop(0, 'rgba(0,0,0,.28)'); hd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = hd; g.fillRect(0, 0, W * .22, H);
    g.strokeStyle = 'rgba(30,20,10,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(W * .2, H * .08); g.quadraticCurveTo(W * .245, H * .4, W * .2, H * .74); g.stroke();
    g.strokeStyle = 'rgba(20,10,5,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, H * .56); g.lineTo(W * .06, H * .58); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; return t;
  }
  // 鳞片高度图（鳞沟 + 侧线 + 细碎颗粒），转成法线贴图：鱼皮的高光才有鳞片起伏，不再是一张平贴图
  const _snrm = {};
  function skinNrm(id, L) {
    if (_snrm[id]) return _snrm[id];
    const W = 512, H = 256, c = Platform.createCanvas(W, H), g = c.getContext('2d'), R = rng(id.length * 977 + id.charCodeAt(0) + 5);
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
    if (L.scales) { const sz = 14 + (L.scales > .25 ? 6 : 0);
      for (let row = 0, y = 6; y < H * .92; row++, y += sz * .68) for (let x = (row % 2) * sz * .5 + 2; x < W; x += sz) { g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, sz * .62, -1.15, 1.15); g.stroke(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x - 1.5, y - 1, sz * .3, 0, 6.3); g.fill(); } }
    for (let i = 0; i < 1400; i++) { const k = i & 1 ? 255 : 0; g.fillStyle = `rgba(${k},${k},${k},.06)`; g.fillRect(R() * W, R() * H, 2 + R() * 4, 1 + R() * 2); }
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(W * .2, H * .42); g.quadraticCurveTo(W * .5, H * .47, W * .97, H * .44); g.stroke();
    const t = Gfx.normalTex(c, 2.4); t.flipY = false; return _snrm[id] = t;
  }
  let _finTex = null;
  function finTex() {
    if (_finTex) return _finTex;
    const c = Platform.createCanvas(128, 64), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(.7, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,.1)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.6; for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 8, 64); g.lineTo(i * 8, 2); g.stroke(); }
    _finTex = new THREE.CanvasTexture(c); _finTex.colorSpace = THREE.SRGBColorSpace; return _finTex;
  }

  // ---- geometry ----
  const geoCache = {};
  // per-species outline parameters: tm = position of greatest depth, sn = snout taper, ped = peduncle/depth ratio, rp = rear taper
  const SHAPE = {
    crucian: { tm: .40, sn: 0.85, ped: .24, rp: 1.05 }, tilapia: { tm: .42, sn: 0.9, ped: .26, rp: 1.0 }, bream: { tm: .44, sn: 0.72, ped: .16, rp: .95 }, silver: { tm: .40, sn: 0.85, ped: .24, rp: 1.1 },
    carp: { tm: .38, sn: 0.85, ped: .28, rp: 1.05 }, grass: { tm: .44, sn: 1, ped: .32, rp: 1.1 }, bighead: { tm: .32, sn: 0.65, ped: .24, rp: 1.18 }, bass: { tm: .40, sn: 1, ped: .28, rp: 1.1 },
    snakehead: { tm: .52, sn: 0.95, ped: .62, rp: 1.0 }, yellowcat: { tm: .26, sn: 0.8, ped: .3, rp: 1.1 }, catfish: { tm: .24, sn: 0.75, ped: .34, rp: 1.1 }, loach: { tm: .44, sn: 0.62, ped: .85, rp: 1.0 },
    mandarin: { tm: .40, sn: 0.95, ped: .22, rp: 1.0 }, black: { tm: .46, sn: 1, ped: .34, rp: 1.1 }, koi: { tm: .38, sn: 0.85, ped: .28, rp: 1.05 }, mouko: { tm: .38, sn: 1, ped: .22, rp: 1.05 }, rainbow: { tm: .4, sn: 1, ped: .24, rp: 1.05 }, lenok: { tm: .42, sn: 1, ped: .26, rp: 1.05 }, taimen: { tm: .5, sn: .9, ped: .4, rp: 1.0 }, culter: { tm: .46, sn: 1, ped: .22, rp: 1.1 }, ganfish: { tm: .5, sn: .95, ped: .36, rp: 1.0 }, eel: { tm: .5, sn: .95, ped: .9, rp: 1.0 }
  };  function geoFor(id) {
    if (geoCache[id]) return geoCache[id];
    const L = LOOK[id], PP = SHAPE[id], NU = 72, NV = 28, ex = .8;
    // body outline: conical snout (sn) rising to the deepest point (tm), then tapering to a slim caudal peduncle (ped) — as in a real fish silhouette
    const prof = t => { t = clamp(t); if (t < PP.tm) return Math.pow(Math.sin(t / PP.tm * Math.PI / 2), PP.sn); const u = (t - PP.tm) / (1 - PP.tm); return PP.ped + (1 - PP.ped) * Math.pow(Math.cos(u * Math.PI / 2), PP.rp); };
    const cap = t => t > .985 ? Math.sqrt(Math.max(0, (1 - t) / .015)) * .5 + .5 : 1;
    const hAt = t => L.H * prof(t) * cap(t), yc = t => (L.arch || 0) * .1 * L.H * Math.sin(Math.PI * t), top = t => yc(t) + hAt(t) * L.dorsal, bot = t => yc(t) - hAt(t) * (1 - L.dorsal);
    const wAt = t => hAt(t) * L.wr * (1 + (L.headWide || 0) * (1 - PG.sm(0, .3, t))) * (L.flatHead ? 1 : 1);
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= NU; i++) { const t = i / NU; for (let j = 0; j <= NV; j++) { const ph = j / NV * Math.PI * 2, cs = Math.cos(ph), sn = Math.sin(ph);
      const h = hAt(t), y = yc(t) + (cs >= 0 ? h * L.dorsal : h * (1 - L.dorsal)) * Math.sign(cs) * Math.pow(Math.abs(cs), ex), z = wAt(t) * .5 * Math.sign(sn) * Math.pow(Math.abs(sn), ex);
      pos.push(.5 - t, y, z); uv.push(t, Math.acos(cs) / Math.PI); } }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); body.setIndex(idx); body.computeVertexNormals();
    const nr = body.attributes.normal; for (let i = 0; i <= NU; i++) { const a = i * (NV + 1), b = a + NV, x = (nr.getX(a) + nr.getX(b)) / 2, y = (nr.getY(a) + nr.getY(b)) / 2, z = (nr.getZ(a) + nr.getZ(b)) / 2; nr.setXYZ(a, x, y, z); nr.setXYZ(b, x, y, z); }
    const G = { body, fins: [], L, hAt, wAt, top, bot, yc };
    const fin = (baseFn, offFn, nu = 10, nv = 4) => PG.surface((u, v, p) => { const B = baseFn(u), O = offFn(u); p.set(B.x + O.x * v, B.y + O.y * v, B.z + O.z * v); }, nu, nv);
    const shape = (u, pw, spiny) => { const f = Math.pow(Math.max(0, 1 - u), pw === undefined ? .9 : pw) * (.35 + .65 * PG.sm(0, .08, u)); return spiny ? f * (.75 + .25 * Math.abs(Math.sin(u * 28))) : f; };
    for (const d of L.dors || []) G.fins.push(fin(u => { const t = lerp(d.t0, d.t1, u); return new V3(.5 - t, top(t) - .004, 0); }, u => new V3(-(d.sweep || 0) * d.h * 2, d.h * shape(u, d.pw, d.spiny), 0), 14));
    for (const d of L.anal || []) G.fins.push(fin(u => { const t = lerp(d.t0, d.t1, u); return new V3(.5 - t, bot(t) + .004, 0); }, u => new V3(-.1 * d.h, -d.h * shape(u, d.pw !== undefined ? d.pw : 1.1), 0), 12));
    for (const sgn of [-1, 1]) {
      if (L.pelv) { const d = L.pelv; G.fins.push(fin(u => { const t = d.t + u * .035; return new V3(.5 - t, bot(t) + .012, sgn * wAt(t) * .3); }, u => new V3(-d.h * .7, -d.h * .5, sgn * d.h * .5), 4, 3)); }
      const pt = (L.eye.t + .13); G.fins.push(fin(u => { const t = pt + u * .04; return new V3(.5 - t, yc(t) - hAt(t) * .2, sgn * wAt(t) * .48); }, u => new V3(-.12, -.035, sgn * .075), 4, 4));
    }
    const cd = L.caudal, ped = Math.max(hAt(.97), .02), x0 = -.5 + .006, cy = yc(1);
    G.fins.push(PG.surface((u, v, p) => { const s = u * 2 - 1, a = Math.abs(s); const len = cd.round ? cd.len * Math.sqrt(Math.max(0, 1 - Math.pow(a, 2.2) * .85)) + .02 : cd.len * (1 - cd.fork * Math.pow(1 - a, 1.6) * .9) * (cd.soft ? (1 + .3 * Math.sin(a * 3)) : 1);
      p.set(x0 - v * len, cy + s * (ped * .5 + (cd.h - ped * .5) * v), Math.sin(v * 3 + s * 2) * .004); }, 14, 6));
    // barbels
    G.barbels = []; if (L.barbels) { L.barbels.forEach((len, k) => { const side = k % 2 ? -1 : 1, row = Math.floor(k / 2); const o = new V3(.5 - .012 - row * .01, yc(.02) - .01 - row * .008, side * (wAt(.03) * .35 + row * .01));
        const pts = [o, o.clone().add(new V3(len * .35, -len * .1, side * len * .35)), o.clone().add(new V3(len * .55, -len * .38, side * len * .85)), o.clone().add(new V3(len * .3, -len * .7, side * len * 1.0))]; G.barbels.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, .0035 + len * .01, 5)); }); }
    return geoCache[id] = G;
  }

  const eyeGeo = new THREE.SphereGeometry(1, 12, 10);
  function swimify(mat, ctl) {
    mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, ctl);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uPh,uAmp,uSp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat tt = max(.5 - transformed.x, 0.); transformed.z += sin(uT * uSp - tt * 6. + uPh) * uAmp * tt * tt * 1.4;'); };
    mat.customProgramCacheKey = () => 'swim'; return mat;
  }
  const skinCache = {};
  function create(id) {
    const G = geoFor(id), L = G.L, grp = new THREE.Group(), ctl = { uT: { value: 0 }, uPh: { value: Math.random() * 6 }, uAmp: { value: .12 }, uSp: { value: 9 } };
    const skin = skinCache[id] || (skinCache[id] = paintSkin(id, L));
    const bm = swimify(new THREE.MeshStandardMaterial({ map: skin, normalMap: Gfx.at(1) ? skinNrm(id, L) : null, normalScale: new THREE.Vector2(.6, .6), roughness: .32, metalness: .12 }), ctl);   // 鳞片法线 + 湿滑的粗糙度：鱼身才有一格格反光
    grp.add(new THREE.Mesh(G.body, bm));
    const fm = swimify(new THREE.MeshStandardMaterial({ color: new THREE.Color(L.fin[0] / 255, L.fin[1] / 255, L.fin[2] / 255).convertSRGBToLinear(), map: finTex(), transparent: true, side: THREE.DoubleSide, roughness: .6, depthWrite: false, alphaTest: .03 }), ctl);
    for (const f of G.fins) grp.add(new THREE.Mesh(f, fm));
    const bar = swimify(new THREE.MeshStandardMaterial({ color: new THREE.Color(L.fin[0] / 255, L.fin[1] / 255, L.fin[2] / 255).convertSRGBToLinear(), roughness: .6 }), ctl);
    for (const b of G.barbels) grp.add(new THREE.Mesh(b, bar));
    const er = L.eye.r * 1.35, et = L.eye.t, ey = G.yc(et) + G.hAt(et) * (G.L.dorsal * (L.eye.low ? .2 : .5)), ez = G.wAt(et) * .5 * .9;
    for (const sgn of [-1, 1]) {
      const eb = new THREE.Mesh(eyeGeo, new THREE.MeshStandardMaterial({ color: id === 'koi' ? 0x222222 : 0xd8a838, roughness: .15, metalness: .3 })); eb.scale.set(er, er, er * .85); eb.position.set(.5 - et, ey, sgn * ez); grp.add(eb);
      const pu = new THREE.Mesh(eyeGeo, new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .1 })); pu.scale.set(er * .62, er * .62, er * .5); pu.position.set(.5 - et + er * .15, ey, sgn * (ez + er * .5)); grp.add(pu);
    }
    return { group: grp, ctl, id };
  }
  function update(inst, t, amp) { inst.ctl.uT.value = t; if (amp !== undefined) inst.ctl.uAmp.value = amp; }

  // ---- thumbnails: the real 3D fish rendered once to a canvas ("generated images" for codex / warehouse / results) ----
  const thumbs = {};
  function thumb(renderer, id, px = 256) {
    const key = id + px; if (thumbs[key]) return thumbs[key];
    // 真机 MSAA 渲染目标常不可用（读回全黑），缩略图统一用普通 8bit 目标
    const rt = new THREE.WebGLRenderTarget(px * 2, px, { type: THREE.UnsignedByteType }), sc = new THREE.Scene(), inst = create(id); inst.ctl.uAmp.value = .06; inst.ctl.uT.value = .6;
    inst.group.rotation.set(.14, -.58, 0); sc.add(inst.group); sc.add(new THREE.HemisphereLight(0xfff4e6, 0x7d98b0, 1.2)); const dl = new THREE.DirectionalLight(0xfff8ec, 1.6); dl.position.set(1.2, 2, 2.6); sc.add(dl); const rim = new THREE.DirectionalLight(0xbfe4ff, .45); rim.position.set(-1.4, 1.1, -1.6); sc.add(rim);
    const cam = new THREE.OrthographicCamera(-.82, .82, .41, -.41, .1, 10); cam.position.set(0, .02, 3); cam.lookAt(0, .02, 0);
    const pc = renderer.getClearColor(new THREE.Color()), pa = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.setRenderTarget(null); renderer.setClearColor(pc, pa);
    const buf = new Uint8Array(px * 2 * px * 4); renderer.readRenderTargetPixels(rt, 0, 0, px * 2, px, buf);
    const lut = new Uint8Array(256); for (let i = 0; i < 256; i++) { let v = i / 255 * 1.02; v = Math.min(1, v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14)); lut[i] = Math.round(Math.pow(v, 1 / 2.2) * 255); }
    for (let i = 0; i < buf.length; i += 4) { buf[i] = lut[buf[i]]; buf[i + 1] = lut[buf[i + 1]]; buf[i + 2] = lut[buf[i + 2]]; }
    const cv = Platform.createCanvas(px * 2, px), g = cv.getContext('2d'), img = g.createImageData(px * 2, px);
    for (let y = 0; y < px; y++) img.data.set(buf.subarray((px - 1 - y) * px * 8, (px - y) * px * 8), y * px * 8);
    g.putImageData(img, 0, 0); rt.dispose(); inst.group.traverse(o => { if (o.material) o.material.dispose(); });
    return thumbs[key] = cv;
  }
  return { create, update, thumb, LOOK };
})();


// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Fish3D = Fish3D;
