'use strict';
// art.js — hand-built vector artwork (Canvas2D, no image files): currency, equipment, bait, items, nav icons, logo.
// Every function paints into a 128×128 box; UI.art() caches each one in an offscreen canvas.
// The same art is used in the top bar, shop, warehouse and HUD so icons always match.
const Art = (() => {
  const lg = (g, x0, y0, x1, y1, st) => { const r = g.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, c]) => r.addColorStop(o, c)); return r; };
  const rg = (g, x, y, r0, r1, st) => { const r = g.createRadialGradient(x, y, r0, x, y, r1); st.forEach(([o, c]) => r.addColorStop(o, c)); return r; };
  const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
  const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };
  const shadow = (g, cx, cy, rx, ry) => { g.save(); g.fillStyle = 'rgba(0,30,60,.28)'; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 6.3); g.fill(); g.restore(); };
  const gloss = (g, path) => { g.save(); path(); g.clip(); g.fillStyle = lg(g, 0, 0, 0, 70, [[0, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 128, 70); g.restore(); };

  const fishPath = (g, s) => { g.beginPath(); g.moveTo(-26 * s, 0); g.quadraticCurveTo(-6 * s, -23 * s, 16 * s, 0); g.quadraticCurveTo(-6 * s, 23 * s, -26 * s, 0); g.moveTo(14 * s, 0); g.lineTo(32 * s, -15 * s); g.quadraticCurveTo(26 * s, 0, 32 * s, 15 * s); g.closePath(); };

  const A = {
    // 金币（2D 兜底）：亮金圆币 + 凸起 ￥ + 内圈滚珠
    coin(g) {
      shadow(g, 64, 118, 42, 7);
      g.beginPath(); g.arc(64, 62, 58, 0, 6.3); g.fillStyle = lg(g, 0, 4, 0, 120, [[0, '#fff8c8'], [.45, '#ffc42e'], [1, '#9a5606']]); g.fill(); g.lineWidth = 8; g.strokeStyle = '#6a3a02'; g.stroke();
      g.beginPath(); g.arc(64, 62, 45, 0, 6.3); g.fillStyle = lg(g, 0, 18, 0, 108, [[0, '#ffe98e'], [1, '#f0a812']]); g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,250,210,.9)'; g.stroke();
      g.fillStyle = '#b97208'; for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832; g.beginPath(); g.arc(64 + Math.cos(a) * 50, 62 + Math.sin(a) * 50, 2.6, 0, 6.3); g.fill(); }
      g.strokeStyle = '#8a4c04'; g.lineCap = 'round'; g.lineWidth = 8;
      g.beginPath(); g.moveTo(64, 78); g.lineTo(64, 102); g.moveTo(44, 58); g.lineTo(64, 78); g.moveTo(84, 58); g.lineTo(64, 78); g.stroke();
      g.beginPath(); g.moveTo(46, 84); g.lineTo(82, 84); g.moveTo(46, 94); g.lineTo(82, 94); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.62)'; g.beginPath(); g.ellipse(45, 32, 16, 8, -.6, 0, 6.3); g.fill();
    },
    // 钻石（2D 兜底）：亮青 16 面宝石 + 金色腰圈
    gem(g) {
      shadow(g, 64, 120, 38, 6);
      const T = [[34, 22], [94, 22]], G = [[10, 58], [118, 58]], P = [64, 120];
      poly(g, [T[0], T[1], G[1], P, G[0]]); g.fillStyle = lg(g, 0, 22, 0, 120, [[0, '#c8fbff'], [.38, '#36c8ff'], [1, '#0a4fc0']]); g.fill();
      poly(g, [T[0], T[1], [84, 58], [44, 58]]); g.fillStyle = lg(g, 0, 22, 0, 58, [[0, '#ffffff'], [1, '#a8f0ff']]); g.fill();
      poly(g, [T[0], [44, 58], G[0]]); g.fillStyle = '#5fd8ff'; g.fill(); poly(g, [T[1], [84, 58], G[1]]); g.fillStyle = '#1f86e0'; g.fill();
      poly(g, [G[0], [44, 58], P]); g.fillStyle = '#1a68d0'; g.fill(); poly(g, [[44, 58], [84, 58], P]); g.fillStyle = lg(g, 0, 58, 0, 120, [[0, '#63d4ff'], [1, '#0c3fb8']]); g.fill(); poly(g, [[84, 58], G[1], P]); g.fillStyle = '#0d4cb0'; g.fill();
      poly(g, [T[0], T[1], G[1], P, G[0]]); g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = '#05296e'; g.stroke();
      g.strokeStyle = '#f4c22e'; g.lineWidth = 7; g.beginPath(); g.moveTo(10, 58); g.lineTo(118, 58); g.stroke();
      g.fillStyle = '#e8b02a'; for (const [x, y] of [[18, 66], [110, 66]]) { g.beginPath(); g.arc(x, y, 5, 0, 6.3); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.moveTo(96, 8); g.lineTo(100, 20); g.lineTo(112, 24); g.lineTo(100, 28); g.lineTo(96, 40); g.lineTo(92, 28); g.lineTo(80, 24); g.lineTo(92, 20); g.closePath(); g.fill();
    },
    bolt(g) {
      shadow(g, 64, 121, 30, 6);
      const B = () => { g.beginPath(); g.moveTo(74, 4); g.lineTo(24, 72); g.lineTo(54, 72); g.lineTo(40, 124); g.lineTo(104, 46); g.lineTo(70, 46); g.lineTo(92, 4); g.closePath(); };
      B(); g.fillStyle = lg(g, 0, 4, 0, 124, [[0, '#f3ff7a'], [.45, '#6fe84a'], [1, '#17a84a']]); g.fill(); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#0f7a38'; g.stroke();
      g.save(); B(); g.clip(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(74, 4); g.lineTo(40, 58); g.lineTo(54, 58); g.lineTo(84, 6); g.fill(); g.restore();
    },
    basket(g) {
      shadow(g, 64, 118, 46, 7);
      g.beginPath(); g.moveTo(16, 56); g.lineTo(112, 56); g.lineTo(100, 112); g.quadraticCurveTo(64, 120, 28, 112); g.closePath(); g.fillStyle = lg(g, 0, 56, 0, 116, [[0, '#f3c46a'], [1, '#b8762a']]); g.fill(); g.lineWidth = 4; g.strokeStyle = '#8a531a'; g.lineJoin = 'round'; g.stroke();
      g.strokeStyle = 'rgba(110,60,16,.55)'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { const x = 28 + i * 14; g.beginPath(); g.moveTo(x, 58); g.lineTo(x - (i - 2.5) * 1.6 + 3, 112); g.stroke(); } for (let j = 0; j < 4; j++) { g.beginPath(); g.moveTo(18 + j * 3, 70 + j * 11); g.quadraticCurveTo(64, 76 + j * 11, 110 - j * 3, 70 + j * 11); g.stroke(); }
      g.beginPath(); g.ellipse(64, 56, 48, 10, 0, 0, 6.3); g.fillStyle = '#6a3d12'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#8a531a'; g.stroke();
      g.save(); g.translate(50, 50); g.rotate(-.4); fishPath(g, .8); g.fillStyle = '#7ad0ff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#2a76b8'; g.stroke(); g.restore();
      g.save(); g.translate(82, 48); g.rotate(.3); fishPath(g, .7); g.fillStyle = '#ffb86a'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#c4681a'; g.stroke(); g.restore();
    },
    shop(g) {
      shadow(g, 64, 120, 48, 6);
      g.fillStyle = lg(g, 0, 50, 0, 118, [[0, '#fff6e0'], [1, '#f1d9a6']]); g.beginPath(); g.rect(20, 52, 88, 64); g.fill(); g.lineWidth = 4; g.strokeStyle = '#b8863a'; g.stroke();
      for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(14 + i * 17, 20); g.lineTo(31 + i * 17, 20); g.lineTo(31 + i * 17 + 2, 58); g.quadraticCurveTo(22 + i * 17, 68, 12 + i * 17, 58); g.closePath(); g.fillStyle = i % 2 ? '#fff' : '#ff5d4a'; g.fill(); }
      g.lineWidth = 4; g.strokeStyle = '#c23a2a'; g.beginPath(); g.moveTo(14, 20); g.lineTo(116, 20); g.stroke();
      g.fillStyle = lg(g, 0, 70, 0, 116, [[0, '#6fc8ff'], [1, '#2a86d8']]); g.beginPath(); g.rect(34, 74, 28, 42); g.fill(); g.lineWidth = 3; g.strokeStyle = '#1b5fae'; g.stroke(); g.fillStyle = '#ffd35a'; g.beginPath(); g.arc(80, 90, 9, 0, 6.3); g.fill(); g.strokeStyle = '#c4900a'; g.stroke();
    },
    book(g) {
      shadow(g, 64, 120, 40, 6);
      g.beginPath(); g.moveTo(22, 14); g.lineTo(104, 14); g.quadraticCurveTo(112, 14, 112, 22); g.lineTo(112, 104); g.quadraticCurveTo(112, 112, 104, 112); g.lineTo(22, 112); g.closePath(); g.fillStyle = lg(g, 0, 14, 0, 112, [[0, '#6fd2ff'], [1, '#1f6cd0']]); g.fill(); g.lineWidth = 5; g.strokeStyle = '#124c9e'; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = '#fff6d8'; g.beginPath(); g.rect(30, 20, 74, 86); g.fill(); g.strokeStyle = '#124c9e'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#124c9e'; g.fillRect(14, 14, 12, 98);
      g.save(); g.translate(68, 58); fishPath(g, 1.0); g.fillStyle = '#4fb4ff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#1a62b4'; g.stroke(); g.beginPath(); g.arc(-15, -3, 3.4, 0, 6.3); g.fillStyle = '#123'; g.fill(); g.restore(); g.fillStyle = '#9ac0e0'; g.fillRect(40, 92, 48, 5);
    },
    task(g) {
      shadow(g, 64, 120, 40, 6);
      g.beginPath(); g.moveTo(28, 16); g.lineTo(100, 16); g.quadraticCurveTo(108, 16, 108, 24); g.lineTo(108, 106); g.quadraticCurveTo(108, 114, 100, 114); g.lineTo(28, 114); g.quadraticCurveTo(20, 114, 20, 106); g.lineTo(20, 24); g.quadraticCurveTo(20, 16, 28, 16); g.closePath(); g.fillStyle = lg(g, 0, 16, 0, 114, [[0, '#ffd77a'], [1, '#e8932a']]); g.fill(); g.lineWidth = 5; g.strokeStyle = '#a8620f'; g.lineJoin = 'round'; g.stroke();
      g.fillStyle = '#fff6d8'; g.beginPath(); g.rect(30, 28, 68, 78); g.fill(); g.lineWidth = 3; g.stroke();
      g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const y = 44 + i * 22; g.beginPath(); g.moveTo(37, y); g.lineTo(42, y + 5); g.lineTo(51, y - 6); g.strokeStyle = '#2fa86a'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#c9b98a'; g.fillRect(58, y - 3, 32, 5); }
      g.fillStyle = '#7a4a12'; g.beginPath(); g.rect(46, 8, 36, 16); g.fill(); g.lineWidth = 3; g.strokeStyle = '#4a2c08'; g.stroke();
    },
    gear(g) {
      shadow(g, 64, 120, 40, 6); g.save(); g.translate(64, 62);
      g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.lineTo(Math.cos(a - .2) * 56, Math.sin(a - .2) * 56); g.lineTo(Math.cos(a + .2) * 56, Math.sin(a + .2) * 56); g.lineTo(Math.cos(a + .4) * 44, Math.sin(a + .4) * 44); g.lineTo(Math.cos(a + Math.PI / 4 - .4) * 44, Math.sin(a + Math.PI / 4 - .4) * 44); } g.closePath();
      g.fillStyle = lg(g, 0, -56, 0, 56, [[0, '#e8f0f8'], [.5, '#a8bccc'], [1, '#6c8398']]); g.fill(); g.lineWidth = 5; g.strokeStyle = '#46607a'; g.lineJoin = 'round'; g.stroke(); g.beginPath(); g.arc(0, 0, 20, 0, 6.3); g.fillStyle = '#35506a'; g.fill(); g.beginPath(); g.arc(0, 0, 13, 0, 6.3); g.fillStyle = '#7ea0bc'; g.fill(); g.restore();
    },
    // ---- fishing rods: tapered blank on a quadratic curve, cork grip, reel, guides, trailing line ----
    rod(g, o) {
      shadow(g, 64, 120, 46, 6); g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
      const P0 = [40, 90], P1 = [72, 62], P2 = [112, 14];
      g.beginPath(); g.moveTo(20, 116); g.lineTo(44, 86); g.lineWidth = 15; g.strokeStyle = '#5a3a1a'; g.stroke(); g.lineWidth = 11; g.strokeStyle = lg(g, 20, 116, 44, 86, [[0, o.grip[0]], [1, o.grip[1]]]); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; for (let i = 1; i < 5; i++) { const x = 20 + i * 4.8, y = 116 - i * 6; g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.stroke(); }
      const pts = []; for (let i = 0; i <= 28; i++) { const t = i / 28, u = 1 - t; pts.push([u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0], u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1]]); }
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 28; i++) { const w = 9 - 6.6 * i / 28; g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.lineWidth = pass === 0 ? w + 2.6 : pass === 1 ? w : w * .35; g.strokeStyle = pass === 0 ? o.edge : pass === 1 ? lg(g, 0, 20, 0, 100, [[0, o.blank[0]], [1, o.blank[1]]]) : 'rgba(255,255,255,.55)'; g.stroke(); }
      if (o.nodes) { g.strokeStyle = o.edge; g.lineWidth = 2.5; for (const i of [6, 12, 18, 23]) { const [x, y] = pts[i], [x2, y2] = pts[i + 1], nx = -(y2 - y), ny = x2 - x, l = Math.hypot(nx, ny) || 1, w = 5.5 - 3.4 * i / 28; g.beginPath(); g.moveTo(x - nx / l * w, y - ny / l * w); g.lineTo(x + nx / l * w, y + ny / l * w); g.stroke(); } }
      for (const i of [10, 17, 23, 28]) { const [x, y] = pts[i]; g.beginPath(); g.arc(x, y - 5, 3.4 - i * .05, 0, 6.3); g.lineWidth = 2; g.strokeStyle = o.guide; g.stroke(); }
      g.beginPath(); g.arc(44, 100, 11, 0, 6.3); g.fillStyle = lg(g, 33, 89, 55, 111, [[0, o.reel[0]], [1, o.reel[1]]]); g.fill(); g.lineWidth = 3; g.strokeStyle = o.edge; g.stroke(); g.beginPath(); g.arc(44, 100, 4, 0, 6.3); g.fillStyle = o.grip[1]; g.fill(); g.beginPath(); g.moveTo(54, 100); g.lineTo(64, 106); g.lineWidth = 3; g.strokeStyle = o.reel[1]; g.stroke();
      const e = pts[28]; g.beginPath(); g.moveTo(e[0], e[1] - 4); g.quadraticCurveTo(e[0] + 4, 50, e[0] - 8, 74); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); g.beginPath(); g.arc(e[0] - 8, 78, 3.4, 0, 6.3); g.strokeStyle = '#d8e0e8'; g.lineWidth = 2; g.stroke();
      g.restore();
    },
    // ---- hooks ----
    hook(g, o) {
      shadow(g, 64, 120, 34, 6); g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.translate(64, 64); g.scale(o.s, o.s); g.translate(-64, -64);
      const path = () => { g.beginPath(); g.moveTo(64, 20); g.lineTo(64, 82); g.arc(46, 82, 18, 0, Math.PI * .98); g.lineTo(28, 56); };
      path(); g.lineWidth = 15; g.strokeStyle = o.edge; g.stroke(); path(); g.lineWidth = 10; g.strokeStyle = lg(g, 28, 20, 100, 100, [[0, o.c[0]], [.5, o.c[1]], [1, o.c[2]]]); g.stroke(); path(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.7)'; g.setLineDash([60, 400]); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.moveTo(24, 66); g.lineTo(32, 66); g.lineTo(30, 50); g.closePath(); g.fillStyle = o.c[1]; g.fill(); g.lineWidth = 2; g.strokeStyle = o.edge; g.stroke();
      g.beginPath(); g.arc(64, 14, 9, 0, 6.3); g.lineWidth = 6; g.strokeStyle = o.edge; g.stroke(); g.lineWidth = 3; g.strokeStyle = o.c[0]; g.stroke(); g.restore();
    },
    // ---- feed: 一小把棕色颗粒 ----
    feed(g) {
      shadow(g, 64, 118, 44, 7);
      g.beginPath(); g.ellipse(64, 108, 44, 14, 0, 0, 6.3); g.fillStyle = lg(g, 0, 96, 0, 122, [[0, '#8a5a2e'], [1, '#5a3416']]); g.fill();
      for (const [x, y, r] of [[46, 80, 11], [72, 70, 12], [92, 90, 9], [58, 100, 8], [80, 100, 7], [104, 66, 7], [36, 62, 7]]) {
        g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fillStyle = rg(g, x - r, y - r, 2, r * 2, [[0, '#e0b070'], [1, '#8a5a24']]); g.fill(); g.lineWidth = 2; g.strokeStyle = '#6a4214'; g.stroke();
      }
    },
    // ---- bait ----
    worm(g) {
      shadow(g, 64, 118, 44, 7); g.save();
      g.beginPath(); g.ellipse(64, 108, 46, 14, 0, 0, 6.3); g.fillStyle = lg(g, 0, 96, 0, 122, [[0, '#7a4e2c'], [1, '#4a2c16']]); g.fill();
      const P = [[18, 92], [28, 24], [62, 126], [78, 70]], Q = [[78, 70], [92, 22], [108, 56], [112, 40]], seg = [];
      for (let i = 0; i <= 22; i++) seg.push(bez(P[0], P[1], P[2], P[3], i / 22)); for (let i = 1; i <= 8; i++) seg.push(bez(Q[0], Q[1], Q[2], Q[3], i / 8));
      seg.forEach(([x, y], i) => { const r = 9.5 - 3 * Math.abs(i / seg.length - .5); g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fillStyle = i % 2 ? '#e58585' : '#f0a0a0'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#b05252'; g.stroke(); g.beginPath(); g.arc(x - 2, y - 3, r * .38, 0, 6.3); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); });
      const e = seg[seg.length - 1]; g.beginPath(); g.arc(e[0], e[1], 4, 0, 6.3); g.fillStyle = '#c86a6a'; g.fill(); g.restore();
    },
    sweet(g) {
      shadow(g, 64, 120, 38, 6);
      g.beginPath(); g.moveTo(32, 34); g.lineTo(96, 34); g.quadraticCurveTo(104, 40, 104, 52); g.lineTo(104, 104); g.quadraticCurveTo(104, 116, 92, 116); g.lineTo(36, 116); g.quadraticCurveTo(24, 116, 24, 104); g.lineTo(24, 52); g.quadraticCurveTo(24, 40, 32, 34); g.closePath();
      g.fillStyle = 'rgba(215,240,255,.55)'; g.fill(); g.save(); g.clip(); g.fillStyle = lg(g, 0, 60, 0, 116, [[0, '#ffe58a'], [1, '#e8a22c']]); g.beginPath(); g.moveTo(20, 66); g.quadraticCurveTo(44, 56, 64, 66); g.quadraticCurveTo(86, 76, 110, 62); g.lineTo(110, 120); g.lineTo(20, 120); g.fill();
      g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(30, 40, 9, 70); g.fillStyle = '#c98a1a'; for (const [x, y] of [[50, 86], [72, 98], [84, 80], [58, 106]]) { g.beginPath(); g.arc(x, y, 3.2, 0, 6.3); g.fill(); } g.restore();
      g.lineWidth = 4; g.strokeStyle = '#6a9cc0'; g.stroke();
      g.beginPath(); g.rect(28, 18, 72, 20); g.fillStyle = lg(g, 0, 18, 0, 38, [[0, '#ffb04a'], [1, '#d4701c']]); g.fill(); g.lineWidth = 4; g.strokeStyle = '#a14e0e'; g.lineJoin = 'round'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(32, 22, 64, 5);
    },
    secret(g) {
      shadow(g, 64, 120, 36, 6);
      g.beginPath(); g.arc(64, 82, 36, 0, 6.3); g.fillStyle = rg(g, 52, 70, 4, 44, [[0, '#e6b8ff'], [.5, '#9a4ef0'], [1, '#4a1a9a']]); g.fill(); g.lineWidth = 4; g.strokeStyle = '#341070'; g.stroke();
      g.beginPath(); g.moveTo(52, 52); g.lineTo(52, 30); g.lineTo(76, 30); g.lineTo(76, 52); g.fillStyle = 'rgba(200,170,255,.7)'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#341070'; g.stroke(); g.beginPath(); g.rect(48, 14, 32, 18); g.fillStyle = lg(g, 0, 14, 0, 32, [[0, '#d4a060'], [1, '#8a5a26']]); g.fill(); g.lineWidth = 3; g.strokeStyle = '#5a3612'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(50, 70, 8, 13, -.5, 0, 6.3); g.fill();
      g.fillStyle = '#ffe58a'; for (const [x, y, s] of [[88, 40, 8], [30, 100, 6], [98, 100, 5]]) { g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * .3, y - s * .3); g.lineTo(x + s, y); g.lineTo(x + s * .3, y + s * .3); g.lineTo(x, y + s); g.lineTo(x - s * .3, y + s * .3); g.lineTo(x - s, y); g.lineTo(x - s * .3, y - s * .3); g.closePath(); g.fill(); }
    },
    // ---- items ----
    energy(g) {
      shadow(g, 64, 120, 30, 6);
      g.beginPath(); g.moveTo(50, 8); g.lineTo(78, 8); g.lineTo(78, 34); g.quadraticCurveTo(100, 44, 100, 68); g.lineTo(100, 108); g.quadraticCurveTo(100, 120, 88, 120); g.lineTo(40, 120); g.quadraticCurveTo(28, 120, 28, 108); g.lineTo(28, 68); g.quadraticCurveTo(28, 44, 50, 34); g.closePath();
      g.fillStyle = lg(g, 0, 8, 0, 120, [[0, '#baffd0'], [1, '#2fc46a']]); g.fill(); g.lineWidth = 5; g.strokeStyle = '#13803f'; g.lineJoin = 'round'; g.stroke();
      g.beginPath(); g.rect(46, 0, 36, 14); g.fillStyle = '#ffd35a'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#b8860a'; g.stroke();
      g.save(); g.translate(64, 78); g.scale(.42, .42); g.translate(-64, -64); g.beginPath(); g.moveTo(74, 4); g.lineTo(24, 72); g.lineTo(54, 72); g.lineTo(40, 124); g.lineTo(104, 46); g.lineTo(70, 46); g.lineTo(92, 4); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 9; g.strokeStyle = '#13803f'; g.stroke(); g.fill(); g.restore();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(34, 56, 7, 44);
    },
    hourglass(g) {
      shadow(g, 64, 120, 34, 6);
      g.beginPath(); g.moveTo(34, 18); g.lineTo(94, 18); g.quadraticCurveTo(94, 52, 68, 64); g.quadraticCurveTo(94, 76, 94, 110); g.lineTo(34, 110); g.quadraticCurveTo(34, 76, 60, 64); g.quadraticCurveTo(34, 52, 34, 18); g.closePath(); g.fillStyle = 'rgba(200,236,255,.6)'; g.fill();
      g.save(); g.clip(); g.fillStyle = lg(g, 0, 70, 0, 110, [[0, '#ffe08a'], [1, '#e8a02c']]); g.beginPath(); g.moveTo(34, 112); g.lineTo(94, 112); g.lineTo(80, 88); g.quadraticCurveTo(64, 80, 48, 88); g.fill(); g.fillStyle = '#f0b43a'; g.beginPath(); g.moveTo(44, 24); g.lineTo(84, 24); g.lineTo(68, 48); g.lineTo(60, 48); g.fill(); g.fillRect(63, 48, 3, 26); g.restore();
      g.lineWidth = 4; g.strokeStyle = '#5a82a8'; g.stroke();
      for (const y of [8, 110]) { g.beginPath(); g.rect(24, y, 80, 12); g.fillStyle = lg(g, 0, y, 0, y + 12, [[0, '#d49a5a'], [1, '#8a5a26']]); g.fill(); g.lineWidth = 3; g.strokeStyle = '#5a3612'; g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(40, 26, 5, 28);
    },
    refill(g) {
      shadow(g, 64, 120, 38, 6);
      g.beginPath(); g.arc(64, 62, 52, 0, 6.3); g.fillStyle = rg(g, 50, 44, 6, 62, [[0, '#d6ffe4'], [.55, '#4fe08a'], [1, '#17a04a']]); g.fill(); g.lineWidth = 5; g.strokeStyle = '#0f7a38'; g.stroke();
      g.save(); g.translate(64, 62); g.scale(.62, .62); g.translate(-64, -64); g.beginPath(); g.moveTo(74, 4); g.lineTo(24, 72); g.lineTo(54, 72); g.lineTo(40, 124); g.lineTo(104, 46); g.lineTo(70, 46); g.lineTo(92, 4); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = '#0f7a38'; g.stroke(); g.fill(); g.restore();
      g.fillStyle = '#ffd35a'; g.beginPath(); g.arc(100, 24, 15, 0, 6.3); g.fill(); g.lineWidth = 3; g.strokeStyle = '#b8860a'; g.stroke(); g.fillStyle = '#7a4a00'; g.fillRect(92, 22, 16, 4); g.fillRect(98, 16, 4, 16);
    },
    rank(g) {
      shadow(g, 64, 120, 42, 7);
      g.beginPath(); g.moveTo(26, 18); g.lineTo(102, 18); g.quadraticCurveTo(102, 70, 64, 78); g.quadraticCurveTo(26, 70, 26, 18); g.closePath();
      g.fillStyle = lg(g, 0, 18, 0, 78, [[0, '#fff3b0'], [.45, '#f4c22e'], [1, '#b87208']]); g.fill(); g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#7a4a04'; g.stroke();
      g.beginPath(); g.arc(26, 34, 15, Math.PI * .5, Math.PI * 1.5); g.strokeStyle = '#d89a12'; g.lineWidth = 7; g.stroke();
      g.beginPath(); g.arc(102, 34, 15, Math.PI * 1.5, Math.PI * .5); g.strokeStyle = '#d89a12'; g.lineWidth = 7; g.stroke();
      g.save(); g.beginPath(); g.moveTo(26, 18); g.lineTo(102, 18); g.quadraticCurveTo(102, 70, 64, 78); g.quadraticCurveTo(26, 70, 26, 18); g.closePath(); g.clip();
      g.fillStyle = 'rgba(255,255,255,.42)'; g.fillRect(38, 20, 13, 54); g.restore();
      g.fillStyle = '#c98a10'; g.beginPath(); g.rect(55, 76, 18, 18); g.fill(); g.strokeStyle = '#7a4a04'; g.lineWidth = 3; g.stroke();
      g.beginPath(); g.roundRect ? g.roundRect(32, 94, 64, 14, 5) : g.rect(32, 94, 64, 14); g.fillStyle = lg(g, 0, 94, 0, 108, [[0, '#ffe58a'], [1, '#c98a10']]); g.fill(); g.lineWidth = 3; g.strokeStyle = '#7a4a04'; g.stroke();
      g.beginPath(); g.roundRect ? g.roundRect(24, 108, 80, 12, 5) : g.rect(24, 108, 80, 12); g.fillStyle = lg(g, 0, 108, 0, 120, [[0, '#e8b02a'], [1, '#9a5c06']]); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(44, 30, 8, 14, -.5, 0, 6.3); g.fill();
    },
    lockc(g) { g.beginPath(); g.rect(30, 56, 68, 54); g.fillStyle = lg(g, 0, 56, 0, 110, [[0, '#c6d4e0'], [1, '#7f93a6']]); g.fill(); g.lineWidth = 5; g.strokeStyle = '#4e6176'; g.lineJoin = 'round'; g.stroke(); g.beginPath(); g.arc(64, 56, 22, Math.PI, 0); g.lineWidth = 9; g.strokeStyle = '#8ea2b4'; g.stroke(); g.beginPath(); g.arc(64, 82, 8, 0, 6.3); g.fillStyle = '#42566a'; g.fill(); }
  };
  const ROD_STYLES = {
    bamboo: { blank: ['#d6e08a', '#8aa63c'], edge: '#566b1c', grip: ['#c8934e', '#8a5a26'], reel: ['#d9d0b0', '#8a7e58'], guide: '#6b5a2a', nodes: true },
    carbon: { blank: ['#4a5560', '#14181d'], edge: '#05080b', grip: ['#e8574a', '#9a2a22'], reel: ['#dde4ea', '#7f8d99'], guide: '#cfd8e0' },
    titan: { blank: ['#f4f8fc', '#8fa6bc'], edge: '#52687e', grip: ['#4aa8ff', '#1a5fb8'], reel: ['#ffe27a', '#c98a10'], guide: '#ffe27a' }
  };
  const HOOK_STYLES = { iron: { s: .9, edge: '#3a4652', c: ['#e8eef4', '#a8b6c4', '#6c7e90'] }, big: { s: 1.1, edge: '#1f4a86', c: ['#d8ecff', '#6fa6e0', '#3a6cb0'] }, gold: { s: 1.15, edge: '#8a5a06', c: ['#fff3b0', '#f4b92a', '#c07a08'] } };
  const DRAW = { coin: A.coin, gem: A.gem, bolt: A.bolt, basket: A.basket, shop: A.shop, book: A.book, task: A.task, rank: A.rank, gear: A.gear, lock: A.lockc, worm: A.worm, sweet: A.sweet, secret: A.secret, energy: A.energy, hourglass: A.hourglass, refill: A.refill, feed: A.feed };
  for (const k in ROD_STYLES) DRAW['rod_' + k] = g => A.rod(g, ROD_STYLES[k]);
  for (const k in HOOK_STYLES) DRAW['hook_' + k] = g => A.hook(g, HOOK_STYLES[k]);
  const cache = {}, vecCache = {};
  // every icon is slightly desaturated so the whole UI reads calm rather than candy-bright
  function soften(c) { try { const g = c.getContext('2d'), im = g.getImageData(0, 0, 128, 128), d = im.data; for (let i = 0; i < d.length; i += 4) { const l = .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; d[i] = (l + (d[i] - l) * .68) * .96; d[i + 1] = (l + (d[i + 1] - l) * .68) * .96; d[i + 2] = (l + (d[i + 2] - l) * .68) * .97; } g.putImageData(im, 0, 0); } catch (e) { } }
  // real 3D renders (items3d.js) win whenever a model exists; the vector drawings below are only a fallback
  // vec=true 强制用矢量图标（顶部体力胶囊等白底场景，3D 金属渲染会发白看不清）
  // 图标墨迹重心：每个图标画在 128 方框里，但内容未必居中（鱼粮堆在下方、篮子偏下、宝石偏下），
  // 和数字并排时就会显得「图标在下面、数字在上面」。这里量一次墨迹包围盒中心，UI.art 贴图时按它补正，
  // 保证任何「图标 + 文字」组合都是按视觉重心对齐的。
  const centers = {};
  function inkCenter(c) {
    try {
      const g = c.getContext('2d'), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data;
      let x0 = w, x1 = -1, y0 = h, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) return null;
      return { x: (x0 + x1 + 1) / 2 / w, y: (y0 + y1 + 1) / 2 / h };
    } catch (e) { return null; }
  }
  function get(name, vec) {
    const key = (vec ? 'v:' : '') + name, cc = vec ? vecCache : cache;
    if (cc[name]) return cc[name];
    if (!vec && typeof Items3D !== 'undefined' && Items3D.has(name)) { const t = Items3D.thumb(name, 192); if (t) { const ct = inkCenter(t); if (ct) centers[key] = ct; return cc[name] = t; } }
    const c = Platform.createCanvas(128, 128), g = c.getContext('2d'); (DRAW[name] || DRAW.coin)(g); soften(c);
    const ct = inkCenter(c); if (ct) centers[key] = ct;
    return cc[name] = c;
  }
  // 墨迹中心（0~1，相对图标方框）：UI.art 用它把图标的视觉重心对到给定坐标
  const center = (name, vec) => centers[(vec ? 'v:' : '') + name] || null;
  // art key for a data object (rod/hook/bait/item)
  const keyFor = (kind, it) => kind === 'rod' ? 'rod_' + it.id : kind === 'hook' ? 'hook_' + it.id : it.id;

  // 写实 3D 插图（ill3d.js）：这里只做转发，模型与渲染都在 ill3d.js
  const ill = n => (typeof Ill3D !== 'undefined' ? Ill3D.ill(n) : null);
  const illWide = n => (typeof Ill3D !== 'undefined' ? Ill3D.illWide(n) : null);

  return { get, center, keyFor, ROD_STYLES, HOOK_STYLES, ill, illWide };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Art = Art;
