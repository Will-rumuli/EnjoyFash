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
    coin(g) {
      shadow(g, 64, 118, 40, 7);
      g.beginPath(); g.arc(64, 62, 58, 0, 6.3); g.fillStyle = lg(g, 0, 4, 0, 120, [[0, '#fff0a0'], [.45, '#f7bb26'], [1, '#c4770a']]); g.fill(); g.lineWidth = 5; g.strokeStyle = '#a65f08'; g.stroke();
      g.beginPath(); g.arc(64, 62, 45, 0, 6.3); g.fillStyle = lg(g, 0, 18, 0, 108, [[0, '#ffd957'], [1, '#eea019']]); g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,244,180,.95)'; g.stroke();
      for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; g.beginPath(); g.moveTo(64 + Math.cos(a) * 51, 62 + Math.sin(a) * 51); g.lineTo(64 + Math.cos(a) * 55, 62 + Math.sin(a) * 55); g.strokeStyle = 'rgba(160,95,8,.5)'; g.lineWidth = 2; g.stroke(); }
      g.save(); g.translate(62, 63); fishPath(g, .95); g.fillStyle = lg(g, 0, -22, 0, 22, [[0, '#fffbe0'], [1, '#ffe08a']]); g.fill(); g.lineWidth = 3; g.strokeStyle = '#b8710c'; g.lineJoin = 'round'; g.stroke(); g.beginPath(); g.arc(-14, -3, 3, 0, 6.3); g.fillStyle = '#7a4a06'; g.fill(); g.restore();
      gloss(g, () => { g.beginPath(); g.arc(64, 62, 57, 0, 6.3); });
    },
    gem(g) {
      shadow(g, 64, 120, 38, 6);
      const T = [[34, 22], [94, 22]], G = [[8, 50], [120, 50]], P = [64, 120];
      poly(g, [T[0], T[1], G[1], P, G[0]]); g.fillStyle = lg(g, 0, 20, 0, 120, [[0, '#a8f2ff'], [.5, '#34b4f5'], [1, '#1558c8']]); g.fill();
      poly(g, [T[0], T[1], [82, 50], [46, 50]]); g.fillStyle = lg(g, 0, 22, 0, 50, [[0, '#f0fdff'], [1, '#8fe4ff']]); g.fill();
      poly(g, [T[0], [46, 50], G[0]]); g.fillStyle = '#6fd6ff'; g.fill(); poly(g, [T[1], [82, 50], G[1]]); g.fillStyle = '#2f9be8'; g.fill();
      poly(g, [G[0], [46, 50], P]); g.fillStyle = '#2d86e6'; g.fill(); poly(g, [[46, 50], [82, 50], P]); g.fillStyle = lg(g, 0, 50, 0, 120, [[0, '#3fb0f7'], [1, '#1a5fd0']]); g.fill(); poly(g, [[82, 50], G[1], P]); g.fillStyle = '#1b6ad8'; g.fill();
      poly(g, [T[0], T[1], G[1], P, G[0]]); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#0f4aa8'; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(8, 50); g.lineTo(120, 50); g.moveTo(34, 22); g.lineTo(46, 50); g.moveTo(94, 22); g.lineTo(82, 50); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.moveTo(98, 8); g.lineTo(101, 17); g.lineTo(110, 20); g.lineTo(101, 23); g.lineTo(98, 32); g.lineTo(95, 23); g.lineTo(86, 20); g.lineTo(95, 17); g.closePath(); g.fill();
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
    lockc(g) { g.beginPath(); g.rect(30, 56, 68, 54); g.fillStyle = lg(g, 0, 56, 0, 110, [[0, '#c6d4e0'], [1, '#7f93a6']]); g.fill(); g.lineWidth = 5; g.strokeStyle = '#4e6176'; g.lineJoin = 'round'; g.stroke(); g.beginPath(); g.arc(64, 56, 22, Math.PI, 0); g.lineWidth = 9; g.strokeStyle = '#8ea2b4'; g.stroke(); g.beginPath(); g.arc(64, 82, 8, 0, 6.3); g.fillStyle = '#42566a'; g.fill(); }
  };
  const ROD_STYLES = {
    bamboo: { blank: ['#d6e08a', '#8aa63c'], edge: '#566b1c', grip: ['#c8934e', '#8a5a26'], reel: ['#d9d0b0', '#8a7e58'], guide: '#6b5a2a', nodes: true },
    carbon: { blank: ['#4a5560', '#14181d'], edge: '#05080b', grip: ['#e8574a', '#9a2a22'], reel: ['#dde4ea', '#7f8d99'], guide: '#cfd8e0' },
    titan: { blank: ['#f4f8fc', '#8fa6bc'], edge: '#52687e', grip: ['#4aa8ff', '#1a5fb8'], reel: ['#ffe27a', '#c98a10'], guide: '#ffe27a' }
  };
  const HOOK_STYLES = { iron: { s: .9, edge: '#3a4652', c: ['#e8eef4', '#a8b6c4', '#6c7e90'] }, big: { s: 1.1, edge: '#1f4a86', c: ['#d8ecff', '#6fa6e0', '#3a6cb0'] }, gold: { s: 1.15, edge: '#8a5a06', c: ['#fff3b0', '#f4b92a', '#c07a08'] } };
  const DRAW = { coin: A.coin, gem: A.gem, bolt: A.bolt, basket: A.basket, shop: A.shop, book: A.book, task: A.task, gear: A.gear, lock: A.lockc, worm: A.worm, sweet: A.sweet, secret: A.secret, energy: A.energy, hourglass: A.hourglass, refill: A.refill };
  for (const k in ROD_STYLES) DRAW['rod_' + k] = g => A.rod(g, ROD_STYLES[k]);
  for (const k in HOOK_STYLES) DRAW['hook_' + k] = g => A.hook(g, HOOK_STYLES[k]);
  const cache = {};
  // every icon is slightly desaturated so the whole UI reads calm rather than candy-bright
  function soften(c) { try { const g = c.getContext('2d'), im = g.getImageData(0, 0, 128, 128), d = im.data; for (let i = 0; i < d.length; i += 4) { const l = .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; d[i] = (l + (d[i] - l) * .68) * .96; d[i + 1] = (l + (d[i + 1] - l) * .68) * .96; d[i + 2] = (l + (d[i + 2] - l) * .68) * .97; } g.putImageData(im, 0, 0); } catch (e) { } }
  // real 3D renders (items3d.js) win whenever a model exists; the vector drawings below are only a fallback
  function get(name) { if (cache[name]) return cache[name]; if (typeof Items3D !== 'undefined' && Items3D.has(name)) { const t = Items3D.thumb(name, 192); if (t) return cache[name] = t; } const c = Platform.createCanvas(128, 128), g = c.getContext('2d'); (DRAW[name] || DRAW.coin)(g); soften(c); return cache[name] = c; }
  // art key for a data object (rod/hook/bait/item)
  const keyFor = (kind, it) => kind === 'rod' ? 'rod_' + it.id : kind === 'hook' ? 'hook_' + it.id : it.id;

  // ---- logo: emblem (leaping fish over waves inside a hooked ring) + two-tone heavy title ----
  function logo(w = 560, h = 150, ss = 3) {
    const c = Platform.createCanvas(Math.round(w * ss), Math.round(h * ss)), g = c.getContext('2d'), cx = 78, cy = h / 2;
    g.scale(ss, ss);
    g.save(); g.shadowColor = 'rgba(0,40,90,.45)'; g.shadowBlur = 14; g.shadowOffsetY = 6; g.beginPath(); g.arc(cx, cy, 62, 0, 6.3); g.fillStyle = lg(g, 0, cy - 62, 0, cy + 62, [[0, '#7fe0ff'], [1, '#1a78d8']]); g.fill(); g.restore();
    g.lineWidth = 6; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 60, 0, 6.3); g.stroke(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(0,70,140,.5)'; g.beginPath(); g.arc(cx, cy, 53, 0, 6.3); g.stroke();
    g.save(); g.beginPath(); g.arc(cx, cy, 52, 0, 6.3); g.clip(); g.fillStyle = lg(g, 0, cy - 52, 0, cy + 52, [[0, '#ffe9a8'], [.5, '#ffc66a'], [.52, '#46b8f0'], [1, '#146ad0']]); g.fillRect(cx - 52, cy - 52, 104, 104);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + 22, cy - 28, 11, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - 52, cy + 8 + i * 13); for (let x = 0; x <= 104; x += 8) g.lineTo(cx - 52 + x, cy + 8 + i * 13 + Math.sin(x * .16 + i) * 3); g.stroke(); }
    g.translate(cx - 2, cy - 4); g.rotate(-.5); const s = 1.55; g.beginPath(); g.moveTo(-26 * s, 0); g.quadraticCurveTo(-4 * s, -17 * s, 16 * s, 0); g.quadraticCurveTo(-4 * s, 17 * s, -26 * s, 0); g.moveTo(14 * s, 0); g.lineTo(32 * s, -14 * s); g.quadraticCurveTo(26 * s, 0, 32 * s, 14 * s); g.closePath(); g.fillStyle = lg(g, 0, -26, 0, 26, [[0, '#fff7e0'], [.5, '#ffd35a'], [1, '#f08a1e']]); g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.stroke(); g.beginPath(); g.arc(-18 * s * .6, -3, 3.4, 0, 6.3); g.fillStyle = '#123'; g.fill(); g.restore();
    g.save(); g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx + 44, cy - 58); g.lineTo(cx + 44, cy + 36); g.arc(cx + 30, cy + 36, 14, 0, Math.PI * .95); g.stroke(); g.lineWidth = 2.6; g.strokeStyle = '#a8c4dc'; g.stroke(); g.restore();
    const f = '800 78px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'; g.font = f; g.textBaseline = 'middle'; g.lineJoin = 'round'; const x0 = 158, y0 = cy + 2, w1 = g.measureText('摸会').width;
    g.fillStyle = 'rgba(0,50,100,.35)'; g.fillText('摸会', x0, y0 + 6); g.fillText('鱼儿', x0 + w1, y0 + 6); g.lineWidth = 12; g.strokeStyle = '#0d5cb8'; g.strokeText('摸会', x0, y0); g.strokeText('鱼儿', x0 + w1, y0); g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.strokeText('摸会', x0, y0); g.strokeText('鱼儿', x0 + w1, y0);
    g.fillStyle = lg(g, 0, y0 - 36, 0, y0 + 36, [[0, '#ffffff'], [1, '#cfe9ff']]); g.fillText('摸会', x0, y0); g.fillStyle = lg(g, 0, y0 - 36, 0, y0 + 36, [[0, '#ffe98a'], [1, '#ff9a2a']]); g.fillText('鱼儿', x0 + w1, y0);
    g.font = '700 17px "PingFang SC","Microsoft YaHei",sans-serif'; g.fillStyle = '#e6f6ff'; g.textAlign = 'left'; const sub = 'FRESHWATER ANGLING'; let xx = x0 + 4; for (const ch of sub) { g.fillText(ch, xx, cy + 54); xx += g.measureText(ch).width + 4.5; }
    return c;
  }
  let _logo = null;
  return { get, keyFor, logo: () => _logo || (_logo = logo()), ROD_STYLES, HOOK_STYLES };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Art = Art;
