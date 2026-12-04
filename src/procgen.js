'use strict';
// procgen.js — pure-code toolkit on top of a global THREE (r160 global build). Zero assets.
// Rules: seeded RNG only; visuals are pure functions of time; heavy work once at load.
const PG = (() => {
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const TAU = Math.PI * 2;
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const keyed = ks => x => { if (x <= ks[0][0]) return ks[0][1]; for (let i = 1; i < ks.length; i++) if (x <= ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], sm(ks[i - 1][0], ks[i][0], x)); return ks[ks.length - 1][1]; };
  const pulse = (t, t0, att, rel) => t < t0 ? 0 : t < t0 + att ? sm(t0, t0 + att, t) : Math.exp(-(t - t0 - att) / rel);

  const hash3 = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  function noise3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z;
    const u = x * x * (3 - 2 * x), v = y * y * (3 - 2 * y), w = z * z * (3 - 2 * z), h = (a, b, c) => hash3(X + a, Y + b, Z + c);
    return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
  }
  const fbm = (x, y, z, o = 4) => { let a = .5, s = 0, f = 1; for (let i = 0; i < o; i++) { s += a * noise3(x * f, y * f, z * f); f *= 2.03; a *= .5; } return s; };

  // ---------- SDF modelling + surface-nets mesher ----------
  const SD = (() => {
    const sq = Math.sqrt, mx = Math.max, mn = Math.min, ab = Math.abs;
    const smin = (a, b, k) => { const h = mx(k - ab(a - b), 0) / k; return mn(a, b) - h * h * k * .25; };
    const smax = (a, b, k) => -smin(-a, -b, k);
    const sph = (cx, cy, cz, r) => (x, y, z) => sq((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r;
    const cone = (ax, ay, az, bx, by, bz, ra, rb = ra) => {
      const ux = bx - ax, uy = by - ay, uz = bz - az, il = 1 / (ux * ux + uy * uy + uz * uz + 1e-12);
      return (x, y, z) => { x -= ax; y -= ay; z -= az; const h = clamp((x * ux + y * uy + z * uz) * il); x -= ux * h; y -= uy * h; z -= uz * h; return sq(x * x + y * y + z * z) - lerp(ra, rb, h); };
    };
    const box = (cx, cy, cz, hx, hy, hz, r = 0) => (x, y, z) => { const qx = ab(x - cx) - hx + r, qy = ab(y - cy) - hy + r, qz = ab(z - cz) - hz + r; return sq(mx(qx, 0) ** 2 + mx(qy, 0) ** 2 + mx(qz, 0) ** 2) + mn(mx(qx, qy, qz), 0) - r; };
    const ell = (cx, cy, cz, rx, ry, rz) => (x, y, z) => { x = (x - cx) / rx; y = (y - cy) / ry; z = (z - cz) / rz; return (sq(x * x + y * y + z * z) - 1) * mn(rx, ry, rz); };
    const SU = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
    const SUB = (a, b, k = 0) => k ? (x, y, z) => smax(a(x, y, z), -b(x, y, z), k) : (x, y, z) => mx(a(x, y, z), -b(x, y, z));
    const mirX = f => (x, y, z) => f(ab(x), y, z);
    const bump = (f, amp, freq, oct = 3) => (x, y, z) => f(x, y, z) + amp * (fbm(x * freq, y * freq, z * freq, oct) - .5);
    function mesh(f, bb, n) {
      const h = mx(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) / n;
      const nx = Math.ceil((bb[3] - bb[0]) / h) + 2, ny = Math.ceil((bb[4] - bb[1]) / h) + 2, nz = Math.ceil((bb[5] - bb[2]) / h) + 2, nxy = nx * ny;
      const g = new Float32Array(nxy * nz);
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[i + nx * j + nxy * k] = f(bb[0] + i * h, bb[1] + j * h, bb[2] + k * h);
      const vi = new Int32Array(nxy * nz).fill(-1), P = [], I = [];
      const cx = [0, 1, 0, 1, 0, 1, 0, 1], cy = [0, 0, 1, 1, 0, 0, 1, 1], cz = [0, 0, 0, 0, 1, 1, 1, 1], co = cx.map((_, c) => cx[c] + nx * cy[c] + nxy * cz[c]);
      const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
      for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const p = i + nx * j + nxy * k; let m = 0;
        for (let c = 0; c < 8; c++) if (g[p + co[c]] < 0) m |= 1 << c;
        if (m === 0 || m === 255) continue;
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (const [a, b] of E) { const va = g[p + co[a]], vb = g[p + co[b]]; if ((va < 0) === (vb < 0)) continue; const t = va / (va - vb); sx += cx[a] + (cx[b] - cx[a]) * t; sy += cy[a] + (cy[b] - cy[a]) * t; sz += cz[a] + (cz[b] - cz[a]) * t; cnt++; }
        vi[p] = P.length / 3; P.push(bb[0] + (i + sx / cnt) * h, bb[1] + (j + sy / cnt) * h, bb[2] + (k + sz / cnt) * h);
      }
      const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, d, c, a, c, b); else I.push(a, b, c, a, c, d); };
      for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        const p = i + nx * j + nxy * k, a = g[p] < 0;
        if (a !== (g[p + 1] < 0)) quad(vi[p - nx - nxy], vi[p - nxy], vi[p], vi[p - nx], !a);
        if (a !== (g[p + nx] < 0)) quad(vi[p - 1 - nxy], vi[p - nxy], vi[p], vi[p - 1], a);
        if (a !== (g[p + nxy] < 0)) quad(vi[p - 1 - nx], vi[p - nx], vi[p], vi[p - 1], !a);
      }
      const pos = new Float32Array(P), nor = new Float32Array(P.length), e = h * .5;
      for (let q = 0; q < pos.length; q += 3) {
        const x = pos[q], y = pos[q + 1], z = pos[q + 2];
        const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = sq(gx * gx + gy * gy + gz * gz) || 1;
        nor[q] = gx / l; nor[q + 1] = gy / l; nor[q + 2] = gz / l;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(I);
      return geo;
    }
    return { smin, smax, sph, cone, box, ell, SU, SUB, mirX, bump, mesh };
  })();

  // parametric surface: fn(u,v,outVec3), u,v in 0..1
  function surface(fn, nu, nv) {
    const pos = [], uv = [], idx = [], p = new THREE.Vector3();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { fn(i / nu, j / nv, p); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1; idx.push(a, b, c, a, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const lathe = (prof, seg = 32) => new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg);

  // ---------- GLSL ----------
  const GLSL_NOISE = `
    float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x), mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x), f.y),
                 mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x), mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x), f.y), f.z); }
    float fbm3(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`;
  // palette shared by sky and water. Everything comes from uniforms so Env (env.js) can move the scene through dawn / noon / dusk and weather.
  //   uHor / uZen: horizon and zenith colours, uSunC: sun colour, uSun: direction, uStorm: overcast 0..1, uCloud: cloud cover bias
  const GLSL_PAL = `
    uniform float uStorm; uniform vec3 uSun, uHor, uZen, uSunC;
    vec3 palHor(){ return uHor; }
    vec3 skyBase(vec3 d){ float h = max(d.y, 0.), mu = max(dot(d, uSun), 0.);
      vec3 c = mix(uHor, uZen, pow(h, .38));
      c = mix(c, c * vec3(1.02, .96, .9), smoothstep(.0, .5, mu) * (1. - h));
      c += uSunC * (pow(mu, 4.) * .12 + pow(mu, 28.) * .32 + pow(mu, 500.) * 1.3 + smoothstep(.99965, .99985, mu) * 24.) * (1. - uStorm * .93); return c; }`;
  const PAL_DEFAULTS = () => ({ uSun: { value: new THREE.Vector3(.62, .27, -.74).normalize() }, uHor: { value: new THREE.Color(.5, .74, .96) }, uZen: { value: new THREE.Color(.035, .27, .8) }, uSunC: { value: new THREE.Color(1, .88, .66) }, uStorm: { value: 0 } });

  // sky: analytic gradient + two parallax layers of fbm cumulus drifting with the wind, lit from the sun side
  function sky(U) {
    U = Object.assign({ uTime: { value: 0 }, uCloud: { value: .5 }, uFlash: { value: 0 } }, PAL_DEFAULTS(), U);
    const m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `uniform float uTime, uCloud, uFlash; varying vec3 vD; ${GLSL_NOISE} ${GLSL_PAL}
        vec4 layer(vec3 d, float scale, vec2 wind, float seed, float cover){
          float h = max(d.y, 0.); vec2 q = d.xz / (h * .85 + .17) * scale + wind * uTime;
          float w = fbm3(vec3(q * .45, seed)); vec2 qq = q + (w - .5) * 1.6;
          float dens = fbm3(vec3(qq, seed + 1.)) * 1.12;
          float cov = smoothstep(cover, cover + .2, dens);
          vec2 sd = normalize(uSun.xz + 1e-4) * .09;
          float toSun = fbm3(vec3(qq + sd, seed + 1.)) * 1.12;
          float lit = clamp(.62 + (dens - toSun) * 6., 0., 1.);
          float body = smoothstep(cover, cover + .45, dens);
          vec3 shade = mix(uHor * .55 + uZen * .9, uZen * .7 + .03, uStorm), top = mix(uSunC * 1.25 + uHor * .5, uHor * .8 + .04, uStorm);
          vec3 c = mix(shade, top, lit) * (1. - .28 * body * (1. - lit));
          c += uSunC * pow(1. - body, 3.) * cov * .6 * (1. - uStorm);
          return vec4(c, cov * smoothstep(.0, .09, h));
        }
        void main(){ vec3 d = normalize(vD); vec3 col = skyBase(d);
          float cover = mix(.66 - uCloud * .14, .32, uStorm);
          vec4 a = layer(d, .55, vec2(.012, .004), 3., cover + .04), b = layer(d, 1.15, vec2(.03, .008), 9., cover);
          col = mix(col, a.rgb, a.a * .8); col = mix(col, b.rgb, b.a * .92);
          col += vec3(.55, .65, 1.) * uFlash * (.3 + .7 * (a.a + b.a));
          gl_FragColor = vec4(col, 1.); }` });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m); mesh.frustumCulled = false; mesh.renderOrder = -10;
    return { mesh, U };
  }

  // ---------- water: sum of directional deep-water sines (GPU + identical CPU copy) ----------
  const WAVES = [[.25, .55, .10], [-.5, .9, .06], [.9, 1.5, .035], [1.6, 2.4, .015], [-1.15, 3.7, .006], [2.3, 5.3, .004]];   // [dir angle, k, amplitude]
  const waveH = (x, z, t, amp) => { let h = 0; for (const [a, k, A] of WAVES) h += A * amp * Math.sin((x * Math.cos(a) + z * Math.sin(a)) * k - t * Math.sqrt(9.8 * k)); return h; };
  const GLSL_WAVES = `uniform float uAmp; vec3 wsum(vec2 p, float t){ float h = 0.; vec2 g = vec2(0.);
    ${WAVES.map(([a, k, A]) => `{ vec2 d = vec2(${Math.cos(a).toFixed(4)}, ${Math.sin(a).toFixed(4)}); float ph = dot(p, d) * ${k.toFixed(3)} - t * ${Math.sqrt(9.8 * k).toFixed(4)}; h += ${A} * uAmp * sin(ph); g += d * (${(A * k).toFixed(5)} * uAmp * cos(ph)); }`).join('\n')}
    return vec3(h, g); }`;
  function water(size, segs, disp, U) {
    U = Object.assign({ uTime: { value: 0 }, uAmp: { value: .3 }, uRain: { value: 0 }, uDisp: { value: disp }, uRip: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
      uShallow: { value: new THREE.Color(.02, .15, .15) }, uDeep: { value: new THREE.Color(.004, .04, .06) }, uLight: { value: 1 }, uFogD: { value: .0022 }, uFlow: { value: new THREE.Vector2(0, 0) } }, PAL_DEFAULTS(), U);
    const m = new THREE.ShaderMaterial({ uniforms: U,
      vertexShader: `uniform float uTime, uDisp; varying vec3 vW; ${GLSL_WAVES}
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); w.y += wsum(w.xz, uTime).x * uDisp; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uTime, uRain, uLight, uFogD; uniform vec3 uShallow, uDeep; uniform vec2 uFlow; uniform vec4 uRip[4]; varying vec3 vW; ${GLSL_NOISE} ${GLSL_PAL} ${GLSL_WAVES}
        vec2 ring(vec2 p, vec4 r){ if (r.w < .001) return vec2(0.); vec2 q = p - r.xy; float d = length(q) + 1e-3, x = d - r.z, e = exp(-x*x / 1.2);
          return q / d * (r.w * e * (-2. * x / 1.2 * cos(5. * x) - 5. * sin(5. * x)) * (3. / (3. + d))); }
        vec2 drops(vec2 p, float cell){ vec2 q = p / cell, id = floor(q), f = fract(q); float s = h13(vec3(id, 1.)), t = uTime * (.6 + .5 * s) + s * 9., cyc = floor(t), life = fract(t);
          float on = step(h13(vec3(id, cyc)), .1 + .5 * uRain); vec2 c = .2 + .6 * vec2(h13(vec3(id, cyc + 3.)), h13(vec3(id, cyc + 7.)));
          vec2 dv = (f - c) * cell; float d = length(dv), x = (d - life * .3 * cell) / (.01 + .02 * life), r = x * exp(-x*x) * 2.;
          return dv / max(d, 1e-3) * r * (1. - life) * (1. - life) * on; }
        void main(){ vec2 p = vW.xz; vec3 ws = wsum(p, uTime); vec2 g = ws.yz;
          for (int i = 0; i < 4; i++) g += ring(p, uRip[i]);
          g += (drops(p, .8) + drops(p + 17., .45)) * (.55 * uRain);
          vec2 pf = p - uFlow * uTime; float fl = clamp(length(uFlow), 0., 2.);
          g += (vec2(vn(vec3(pf * 5., uTime * .6)), vn(vec3(pf * 5. + 9., uTime * .6))) - .5) * (.05 + .05 * uAmp);
          g += (vec2(vn(vec3(pf * vec2(1.7, 5.5), 3.)), vn(vec3(pf * vec2(1.7, 5.5) + 5., 3.))) - .5) * .24 * fl;
          vec3 N = normalize(vec3(-g.x, 1., -g.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N); R.y = max(R.y, .02);
          float F = .03 + .97 * pow(1. - max(dot(N, V), 0.), 5.);
          float crest = clamp(ws.x / (.16 * uAmp + .02), 0., 1.);
          vec3 body = mix(uDeep, uShallow, .25 + .75 * crest) * (.85 + .3 * vn(vec3(p * .8, uTime * .2))) * (.25 + .75 * uLight);
          body += uShallow * .6 * pow(crest, 3.) * uLight * (1. - uStorm);
          vec3 col = mix(body, skyBase(R), F);
          float sd = max(dot(R, uSun), 0.); col += uSunC * F * (55. * pow(sd, 1200.) + 3. * pow(sd, 120.) + .3 * pow(sd, 12.)) * (1. - uStorm * .85);
          { float dist = length(cameraPosition - vW), fade = 1. / (1. + dist * .004);
            vec2 sp = p * 9.; vec2 jg = vec2(vn(vec3(sp, uTime * 1.3)), vn(vec3(sp + 31., uTime * 1.1))) - .5;
            vec2 jg2 = vec2(vn(vec3(p * 23., uTime * 2.1)), vn(vec3(p * 23. + 7., uTime * 1.9))) - .5;
            vec3 Ng = normalize(vec3(-g.x * 1.6 - jg.x * .55 - jg2.x * .3, 1., -g.y * 1.6 - jg.y * .55 - jg2.y * .3));
            vec3 Rg = reflect(-V, Ng); Rg.y = max(Rg.y, .01);
            float sg = max(dot(normalize(Rg), uSun), 0.);
            float streak = pow(sg, 90.) * .9 + pow(sg, 700.) * 9.;
            float pathW = pow(max(dot(normalize(vec2(R.x, R.z) + 1e-4), normalize(uSun.xz + 1e-4)), 0.), 40.);
            col += uSunC * streak * fade * (.35 + .65 * pathW) * (1. - uStorm * .9) * (1. - .7 * smoothstep(.0, .25, uRain)) * (.5 + .4 * F) * .8; }
          col += vec3(.9) * smoothstep(.74, 1., crest) * clamp(uAmp - .9, 0., 1.) * .5 * uLight;
          float fog = 1. - exp(-length(cameraPosition - vW) * uFogD); col = mix(col, palHor() * .92, fog);
          gl_FragColor = vec4(col, 1.); }` });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, segs, segs).rotateX(-Math.PI / 2), m); mesh.frustumCulled = false;
    const ev = []; let ring = 0;
    return { mesh, U, spawn(x, z, t0, amp = 1) { ev[ring++ & 3] = { x, z, t0, amp }; },
      update(t) { U.uTime.value = t; for (let i = 0; i < 4; i++) { const e = ev[i]; if (!e) continue; const a = t - e.t0; U.uRip.value[i].set(e.x, e.z, Math.max(a, 0) * 3, a < 0 ? 0 : e.amp * .3 * Math.exp(-a / 1.6) * sm(0, .08, a)); } } };
  }
  // ---------- rain streaks in a box riding with the camera (stateless) ----------
  function rain(N = 6000, box = new THREE.Vector3(30, 22, 30)) {
    const R = rng(4242), pos = new Float32Array(N * 12), aq = new Float32Array(N * 8), idx = new Uint32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = R(), y = R(), z = R(); for (let k = 0; k < 4; k++) { pos.set([x, y, z], (i * 4 + k) * 3); aq[(i * 4 + k) * 2] = k >> 1; aq[(i * 4 + k) * 2 + 1] = (k & 1) * 2 - 1; } idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(aq, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const U = { uT: { value: 0 }, uK: { value: 0 }, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(2.5, -11, 1) }, uBox: { value: box }, uRes: { value: new THREE.Vector2(1, 1) } };
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 aQ; uniform float uT, uK; uniform vec3 uCam, uVel, uBox; uniform vec2 uRes; varying float vA;
        void main(){ float h = fract(position.x * 91.7 + position.z * 57.3); vec3 vel = uVel * vec3(1., .8 + .45 * h, 1.);
          vec3 rel = mod(position * uBox + vel * uT - uCam + .5 * uBox, uBox) - .5 * uBox; float dist = length(rel);
          vec3 w0 = uCam + rel, w1 = w0 - vel * .05;
          vec4 c0 = projectionMatrix * viewMatrix * vec4(w0, 1.), c1 = projectionMatrix * viewMatrix * vec4(w1, 1.);
          vA = 0.; gl_Position = vec4(2., 2., 2., 1.);
          if (c0.w > .3 && c1.w > .3) { vec2 dir = (c1.xy / c1.w - c0.xy / c0.w) * uRes; float dl = length(dir); dir = dl > 1e-4 ? dir / dl : vec2(0., 1.);
            vec4 c = aQ.x < .5 ? c0 : c1; c.xy += vec2(-dir.y, dir.x) / uRes * (aQ.y * 1.3 * c.w);
            gl_Position = c; vA = uK * smoothstep(1., 3., dist) * (1. - smoothstep(10., 17., dist)) * (.4 + .6 * h); } }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(.75, .85, 1.) * vA * .45, 1.); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 10;
    return { mesh, update(t, cam, k, w, h) { U.uT.value = t; U.uK.value = k; U.uCam.value.copy(cam.position); U.uRes.value.set(w, h); mesh.visible = k > .01; } };
  }

  // ---------- particles as closed-form functions of time ----------
  function particles(cfg) {
    const c = Object.assign({ n: 500, origin: new THREE.Vector3(), dir: new THREE.Vector3(0, 1, 0), spread: .4, speed: 8, life: 1.5, gravity: 9, size: 8, drag: 1.2, t0: -100, dur: 1, color0: new THREE.Color(1, .9, .5), color1: new THREE.Color(1, .15, 0), seed: 7, loop: false, additive: true }, cfg);
    const R = rng(c.seed), seeds = new Float32Array(c.n * 4);
    for (let i = 0; i < c.n; i++) seeds.set([R(), R(), R(), R()], i * 4);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(seeds, 4));
    const U = { uT: { value: 0 }, uO: { value: c.origin }, uD: { value: c.dir.clone().normalize() }, uC0: { value: c.color0 }, uC1: { value: c.color1 }, uP: { value: new THREE.Vector4(c.spread, c.speed, c.life, c.gravity) }, uQ: { value: new THREE.Vector4(c.size, c.drag, c.t0, c.dur) }, uLoop: { value: c.loop ? 1 : 0 }, uScale: { value: 600 }, uBox: { value: c.box || new THREE.Vector3() } };
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: c.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 aS; uniform float uT, uLoop, uScale; uniform vec3 uO, uD, uBox; uniform vec4 uP, uQ; varying float vL; ${GLSL_NOISE}
        void main(){ float born = uQ.z + aS.w * uQ.w, age = uT - born; if (uLoop > .5) age = mod(age, uP.z + uQ.w);
          vL = age / uP.z; gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.;
          if (age >= 0. && vL < 1.) {
            vec3 t1 = normalize(cross(uD, abs(uD.y) > .9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(uD, t1); float a = aS.x * 6.2832, r = sqrt(aS.y) * uP.x;
            vec3 v = normalize(uD + (t1 * cos(a) + t2 * sin(a)) * r) * uP.y * (.4 + .6 * aS.z);
            float k = max(uQ.y, .001), e = (1. - exp(-k * age)) / k;
            vec3 p = uO + (aS.xyz - .5) * uBox + v * e - vec3(0., uP.w * .5 * age * age, 0.);
            p.x += (vn(vec3(aS.xy * 9., age * 1.5)) - .5) * age * .5;
            vec4 pos = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * pos; gl_PointSize = uQ.x * uScale / -pos.z * sin(3.1416 * clamp(vL, 0., 1.)) * (.5 + aS.z); } }`,
      fragmentShader: `uniform vec3 uC0, uC1; varying float vL; void main(){ vec2 q = gl_PointCoord - .5; float d = dot(q, q) * 4.; if (d > 1.) discard;
        gl_FragColor = vec4(mix(uC0, uC1, vL) * (1. - d), (1. - d) * .9); }` });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5;
    return { points: pts, U, burst(t, x, y, z) { U.uQ.value.z = t; if (x !== undefined) U.uO.value.set(x, y, z); }, update(t, h) { U.uT.value = t; if (h) U.uScale.value = h * .5; } };
  }

  // thin camera-facing ribbon through points (fishing lines, ropes)
  function ribbon(n, width, color, opacity = 1) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 2 * 3), idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
    const t = new THREE.Vector3(), c = new THREE.Vector3(), s = new THREE.Vector3();
    mesh.userData.set = (pts, cam) => {
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], p = pts[i];
        t.subVectors(b, a).normalize(); c.subVectors(cam.position, p).normalize(); s.crossVectors(t, c).normalize().multiplyScalar(width * .5);
        pos.set([p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z], i * 6);
      }
      g.attributes.position.needsUpdate = true;
    };
    return mesh;
  }

  // ---------- audio synthesis (PCM computed once, cached; played through Platform's audio context) ----------
  const Synth = (() => {
    const SR = 44100;
    let ns = 9781; const nz = () => { ns = (Math.imul(ns, 1664525) + 1013904223) | 0; return ns * 4.656612873077393e-10; };
    function bq(type, f, q) { const w = TAU * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), a0 = 1 + al; let b0, b1, b2;
      if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
      const o = { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: -2 * c / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
      o.p = x => { const y = o.b0 * x + o.b1 * o.x1 + o.b2 * o.x2 - o.a1 * o.y1 - o.a2 * o.y2; o.x2 = o.x1; o.x1 = x; o.y2 = o.y1; o.y1 = y; return y; }; return o; }
    const buf = (sec, fn) => { const n = Math.floor(sec * SR), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(i / SR, i); return a; };
    const norm = (a, peak = .9) => { let m = 1e-9; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i])); const k = peak / m; for (let i = 0; i < a.length; i++) a[i] *= k; return a; };
    const sounds = {};
    let ctx = null, master = null, verb = null, enabled = true; const cache = new Map(), rawCache = new Map();
    function start() {
      if (ctx) { if (ctx.state === 'suspended' && ctx.resume) ctx.resume(); return ctx; }
      ctx = Platform.audioContext(SR); master = ctx.createGain(); master.gain.value = enabled ? .85 : 0; master.connect(ctx.destination);
      try { verb = ctx.createConvolver(); const ir = ctx.createBuffer(2, Math.floor(SR * 1.6), SR); const a = buf(1.6, t => nz() * Math.exp(-t * 3.2) * sm(0, .01, t)), b = buf(1.6, t => nz() * Math.exp(-t * 3.2) * sm(0, .01, t));
        ir.copyToChannel ? (ir.copyToChannel(a, 0), ir.copyToChannel(b, 1)) : (ir.getChannelData(0).set(a), ir.getChannelData(1).set(b));
        verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = .3; verb.connect(vg); vg.connect(master); } catch (e) { verb = null; }
      return ctx;
    }
    const keyOf = (name, args) => name + JSON.stringify(args || []);
    // 预生成：不需要 AudioContext，可在加载页里先把耗时的氛围音合成成 PCM 存着，
    // 等真正 start() 后只做一次内存拷贝，避免进游戏后音效要等一两秒才出来。
    function prepare(name, args) { const key = keyOf(name, args); if (!sounds[name] || cache.has(key) || rawCache.has(key)) return; rawCache.set(key, sounds[name](...(args || []))); }
    function getBuf(name, args) { if (!sounds[name]) return null; const key = keyOf(name, args); let b = cache.get(key);
      if (!b) { let a = rawCache.get(key); if (a) rawCache.delete(key); else a = sounds[name](...(args || [])); b = ctx.createBuffer(1, a.length, SR); b.copyToChannel ? b.copyToChannel(a, 0) : b.getChannelData(0).set(a); cache.set(key, b); } return b; }
    function chain(s, o) { const g = ctx.createGain(); g.gain.value = o.gain === undefined ? 1 : o.gain; s.connect(g); let n = g;
      if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; n.connect(p); n = p; }
      n.connect(master); if (verb && (o.send === undefined ? .2 : o.send) > 0) { const sg = ctx.createGain(); sg.gain.value = o.send === undefined ? .2 : o.send; n.connect(sg); sg.connect(verb); } return g; }
    function play(name, o = {}) { if (!ctx || !enabled) return null; const b = getBuf(name, o.args); if (!b) return null; const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1; chain(s, o); s.start(0); return s; }
    function loop(name, o = {}) { if (!ctx) return null; const b = getBuf(name, o.args); if (!b) return null; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; const g = chain(s, Object.assign({ send: 0 }, o)); s.start(0); return { setGain(v) { try { g.gain.setTargetAtTime(v, ctx.currentTime, .2); } catch (e) { g.gain.value = v; } }, stop() { try { s.stop(); } catch (e) { } } }; }
    return { SR, sounds, bq, buf, norm, nz, start, prepare, play, loop, setEnabled(v) { enabled = v; if (master) master.gain.value = v ? .85 : 0; }, get enabled() { return enabled; } };
  })();

  return { clamp, lerp, sm, rng, keyed, pulse, noise3, fbm, SD, surface, lathe, sky, water, waveH, rain, particles, ribbon, Synth, GLSL_NOISE, TAU };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.PG = PG;
