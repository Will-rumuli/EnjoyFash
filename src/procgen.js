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

  // ---------- water: Gerstner swell (GPU + identical CPU copy) ----------
  // [dir angle, k, amplitude]. The same six components drive the vertex displacement, the per-pixel analytic normal and PG.waveH on the CPU.
  const WAVES = [[.25, .55, .10], [-.5, .9, .06], [.9, 1.5, .035], [1.6, 2.4, .015], [-1.15, 3.7, .006], [2.3, 5.3, .004]];
  const WV = WAVES.map(([a, k, A]) => ({ dx: Math.cos(a), dz: Math.sin(a), k, A, w: Math.sqrt(9.8 * k), cap: .9 / (k * WAVES.length) })), NW = WV.length;
  // Gerstner crests bunch up sideways. The sideways travel of each component is capped at .9/(k*N) so the sum can never fold the surface over.
  // waveH must invert that sideways shift (2 fixed-point steps) to answer "how high is the water at world (x,z)" — floats sit on the surface.
  const waveH = (x, z, t, amp) => {
    let px = x, pz = z;
    for (let it = 0; it < 2; it++) { let ox = 0, oz = 0; for (const w of WV) { const ph = (px * w.dx + pz * w.dz) * w.k - t * w.w, a = Math.min(w.A * amp, w.cap), c = Math.cos(ph); ox += w.dx * a * c; oz += w.dz * a * c; } px = x - ox; pz = z - oz; }
    let h = 0; for (const w of WV) h += w.A * amp * Math.sin((px * w.dx + pz * w.dz) * w.k - t * w.w); return h;
  };
  function swellH(east, south, time) {
    const primary = east * .112 + south * .063 - time * 1.127;
    const secondary = south * .089 - east * .067 - time * 1.037;
    return Math.sin(primary) * .76 + Math.sin(secondary) * .42 + Math.sin(2 * primary) * .16;
  }
  const wv = (w, fn) => `{ vec2 D = vec2(${w.dx.toFixed(4)}, ${w.dz.toFixed(4)}); float ph = dot(p, D) * ${w.k.toFixed(3)} - t * ${w.w.toFixed(4)}, a = min(${w.A} * uAmp, ${w.cap.toFixed(5)}), c = cos(ph), s = sin(ph); ${fn} }`;
  const GLSL_WAVES = `uniform float uAmp;
    vec3 wdisp(vec2 p, float t){ vec3 d = vec3(0.);
      ${WV.map(w => wv(w, `d += vec3(D.x * a * c, ${w.A} * uAmp * s, D.y * a * c);`)).join('\n')}
      return d; }
    vec3 wnrm(vec2 p, float t){ vec2 g = vec2(0.); float y = 1.;
      ${WV.map(w => wv(w, `g += D * (${(w.A * w.k).toFixed(5)} * uAmp * c); y -= ${w.k.toFixed(3)} * a * s;`)).join('\n')}
      return vec3(-g.x, y, -g.y); }`;
  // 256² tileable ripple normal map: a sum of sines with integer wave vectors tiles perfectly, so no seams at any scroll offset
  let ripple = null;
  function rippleNormal() {
    if (ripple) return ripple;
    const S = 256, R = rng(90210), cv = Platform.createCanvas(S, S), g = cv.getContext('2d'), img = g.createImageData(S, S), d = img.data, comps = [];
    for (let i = 0; i < 18; i++) { const kx = Math.round((R() * 2 - 1) * 11), ky = Math.round((R() * 2 - 1) * 11), k = Math.hypot(kx, ky); if (k > 1.5) comps.push([kx, ky, R() * 6.2832, 1 / Math.pow(k, 1.3)]); }
    const H = new Float32Array(S * S); let lo = 1e9, hi = -1e9;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let h = 0; for (const [kx, ky, ph, a] of comps) h += a * Math.sin((x * kx + y * ky) * 6.2831853 / S + ph); H[y * S + x] = h; if (h < lo) lo = h; if (h > hi) hi = h; }
    for (let i = 0; i < S * S; i++) { const v = (H[i] - lo) / (hi - lo) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0); ripple = Gfx.normalTex(cv, 5);
    return ripple;
  }
  // disp>0 marks the displaced near layer (transparent, depth-aware); disp===0 is the flat opaque horizon sheet
  function water(size, segs, disp, U) {
    U = Object.assign({ uTime: { value: 0 }, uAmp: { value: .3 }, uRain: { value: 0 }, uDisp: { value: disp }, uRip: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
      uShallow: { value: new THREE.Color(.02, .15, .15) }, uDeep: { value: new THREE.Color(.004, .04, .06) }, uLight: { value: 1 }, uFogD: { value: .0022 }, uFlow: { value: new THREE.Vector2(0, 0) },
      uNrm: { value: rippleNormal() }, uEnv: { value: null }, uEnvK: { value: 0 }, uAbsorb: { value: 1.1 }, uHole: { value: 0 },
      tDepth: Gfx.U.tDepth, uDepthK: Gfx.U.uDepthK, uScr: Gfx.U.uScr }, PAL_DEFAULTS(), U);
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: disp > 0, depthWrite: disp === 0,
      // 近景水面不写深度（深度要留给湖床），所以后处理分不清「水」和「天空」：把水像素的 alpha 抹成 0，屏幕空间光晕据此跳过水面
      blending: disp > 0 ? THREE.CustomBlending : THREE.NormalBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor,
      // PMREM is always 256² per face (4*256 tall cubeUV atlas); setEnv() rewrites these if a generator ever hands over another size
      defines: { ENVMAP_TYPE_CUBE_UV: '', CUBEUV_TEXEL_WIDTH: (1 / 768).toFixed(9), CUBEUV_TEXEL_HEIGHT: (1 / 1024).toFixed(9), CUBEUV_MAX_MIP: '8.0' },
      vertexShader: `uniform float uTime, uDisp; varying vec3 vW; varying vec2 vP0; varying float vH, vZ; ${GLSL_WAVES}
        #ifdef COAST_MAP
          uniform float uSwell; varying vec3 vSwell;
        #endif
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP0 = w.xz; vec3 d = wdisp(w.xz, uTime) * uDisp;
          #ifdef COAST_MAP
            vec2 primary = vec2(.112, .063), secondary = vec2(-.067, .089);
            float first = dot(vP0, primary) - uTime * 1.127, second = dot(vP0, secondary) - uTime * 1.037;
            float swell = .76 * sin(first) + .42 * sin(second) + .16 * sin(2. * first);
            float attenuation = 1. - smoothstep(77., 229., distance(cameraPosition.xz, vP0));
            vSwell = vec3(primary * (.76 * cos(first) + .32 * cos(2. * first)) + secondary * (.42 * cos(second)), swell) * uSwell * attenuation;
            d *= .19 + .81 * attenuation; w.y += vSwell.z;
          #endif
          w.xyz += d; vH = d.y; vW = w.xyz;
          vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime, uRain, uLight, uFogD, uEnvK, uAbsorb, uHole, uDepthK; uniform vec3 uShallow, uDeep; uniform vec2 uFlow, uScr; uniform vec4 uRip[4];
        #ifdef COAST_MAP
          uniform sampler2D uCoast; uniform vec2 uChartScale, uStrand; uniform vec4 uSkiff; varying vec3 vSwell;
        #endif
        uniform sampler2D uNrm, uEnv, tDepth; varying vec3 vW; varying vec2 vP0; varying float vH, vZ; ${GLSL_NOISE} ${GLSL_PAL} ${GLSL_WAVES}
        #include <cube_uv_reflection_fragment>
        vec2 ring(vec2 p, vec4 r){ if (r.w < .001) return vec2(0.); vec2 q = p - r.xy; float d = length(q) + 1e-3, x = d - r.z, e = exp(-x*x / 1.2);
          return q / d * (r.w * e * (-2. * x / 1.2 * cos(5. * x) - 5. * sin(5. * x)) * (3. / (3. + d))); }
        vec2 drops(vec2 p, float cell){ vec2 q = p / cell, id = floor(q), f = fract(q); float s = h13(vec3(id, 1.)), t = uTime * (.6 + .5 * s) + s * 9., cyc = floor(t), life = fract(t);
          float on = step(h13(vec3(id, cyc)), .1 + .5 * uRain); vec2 c = .2 + .6 * vec2(h13(vec3(id, cyc + 3.)), h13(vec3(id, cyc + 7.)));
          vec2 dv = (f - c) * cell; float d = length(dv), x = (d - life * .3 * cell) / (.01 + .02 * life), r = x * exp(-x*x) * 2.;
          return dv / max(d, 1e-3) * r * (1. - life) * (1. - life) * on; }
        void main(){ if (max(abs(vW.x), abs(vW.z)) < uHole) discard;   // the horizon sheet leaves a hole under the near layer so the lake bed shows through
          vec2 p = vW.xz, q = vP0; vec3 N0 = wnrm(q, uTime); vec2 g = -N0.xz / max(N0.y, .2);
          #ifdef COAST_MAP
            vec2 delta = p - uSkiff.xy;
            vec2 skiff = vec2(dot(delta,uSkiff.zw),dot(delta,vec2(-uSkiff.w,uSkiff.z)));
            float keel = dot(skiff * vec2(1.36,.428),skiff * vec2(1.36,.428));
            if (uStrand.y > .5 && keel < 1.) discard;
            g += vSwell.xy;
            g.y += uStrand.x * (.043 * cos(p.y * 4.86 + 2.25 * uTime + sin(p.x * .37)) + .019 * sin(p.y * 9.31 + 3.25 * uTime + q.x));
          #endif
          for (int i = 0; i < 4; i++) g += ring(p, uRip[i]);
          g += (drops(p, .8) + drops(p + 17., .45)) * (.55 * uRain);
          vec2 pf = p - uFlow * uTime; float fl = clamp(length(uFlow), 0., 2.);
          // three scrolling layers of the same ripple map at different scales / speeds replace the old per-pixel value noise
          vec2 n1 = texture2D(uNrm, pf * .043 + vec2(uTime * .011, uTime * .006)).xy * 2. - 1.;
          vec2 n2 = texture2D(uNrm, pf * .117 + vec2(-uTime * .019, uTime * .013)).xy * 2. - 1.;
          vec2 n3 = texture2D(uNrm, pf * vec2(.061, .21) + vec2(uTime * .05, 0.)).xy * 2. - 1.;
          g += (n1 + n2 * .7) * (.05 + .06 * uAmp) + n3 * .2 * fl;
          vec3 N = normalize(vec3(-g.x, 1., -g.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N); R.y = max(R.y, .02);
          float F = .03 + .97 * pow(1. - max(dot(N, V), 0.), 5.);
          float crest = clamp(vH / (.16 * uAmp + .02), 0., 1.);
          vec3 body = mix(uDeep, uShallow, .25 + .75 * crest) * (.85 + .3 * vn(vec3(p * .8, uTime * .2))) * (.25 + .75 * uLight);
          body += uShallow * .6 * pow(crest, 3.) * uLight * (1. - uStorm);
          // reflection: the scene's own PMREM sky (clouds included) once Env has produced it, analytic gradient until then
          vec3 reflection = skyBase(R);
          if (uEnvK > .5) reflection = textureCubeUV(uEnv, R, .035).rgb;
          vec3 col = mix(body, reflection, F);
          float sd = max(dot(R, uSun), 0.); col += uSunC * F * (55. * pow(sd, 1200.) + 3. * pow(sd, 120.) + .3 * pow(sd, 12.)) * (1. - uStorm * .85);
          { float dist = length(cameraPosition - vW), fade = 1. / (1. + dist * .004);
            vec2 jg = texture2D(uNrm, p * .31 + vec2(uTime * .043, uTime * .031)).xy - .5;
            vec2 jg2 = texture2D(uNrm, p * .83 + vec2(-uTime * .06, uTime * .052)).xy - .5;
            vec3 Ng = normalize(vec3(-g.x * 1.6 - jg.x * .55 - jg2.x * .3, 1., -g.y * 1.6 - jg.y * .55 - jg2.y * .3));
            vec3 Rg = reflect(-V, Ng); Rg.y = max(Rg.y, .01);
            float sg = max(dot(normalize(Rg), uSun), 0.);
            float streak = pow(sg, 90.) * .9 + pow(sg, 700.) * 9.;
            float pathW = pow(max(dot(normalize(vec2(R.x, R.z) + 1e-4), normalize(uSun.xz + 1e-4)), 0.), 40.);
            col += uSunC * streak * fade * (.35 + .65 * pathW) * (1. - uStorm * .9) * (1. - .7 * smoothstep(.0, .25, uRain)) * (.5 + .4 * F) * .8; }
          col += vec3(.9) * smoothstep(.74, 1., crest) * clamp(uAmp - .9, 0., 1.) * .5 * uLight;
          float fog = 1. - exp(-length(cameraPosition - vW) * uFogD); col = mix(col, palHor() * .92, fog);
          #ifdef COAST_MAP
          vec2 coastUV = vW.xz * uChartScale + .5;
          vec2 chartEdge = abs(coastUV - .5);
          float coast = 32. - texture2D(uCoast, coastUV).r * 36. * step(max(chartEdge.x,chartEdge.y), .5);
          float dv = max(.0, coast * (.18 + .19 * smoothstep(0., 6., coast)) + vW.y), d = dv + .05;
          float surf = .5 + .5 * vn(vec3(p * 1.86, uTime * .52));
          float foamBand = sin(coast * 1.83 + uTime * 1.52 + n1.x * 1.1 + n2.y + 3. * vW.y);
          float wash = (1. - smoothstep(.0, 1.65, dv)) * smoothstep(.36, .98, foamBand);
          float fo = (1. - smoothstep(.015, .23, dv)) * surf * (.22 + .36 * uAmp);
          fo += wash * smoothstep(.41, .78, surf) * (.42 + .27 * crest);
          col = mix(col, reflection, (.24 + .28 * wash) * (1. - smoothstep(.1, 1.56, dv)));
          fo += smoothstep(.52, 1.24, vSwell.z) * smoothstep(.48, .92, surf + .23 * n2.x) * (.38 + .62 * crest);
          col += uShallow * vec3(.38,.85,.61) * (1. - smoothstep(.4, 7.8, dv)) * (.28 + .72 * uLight) * (1. - fog);
          float sheltered = uStrand.x * (1. - smoothstep(.25,.76,uStorm));
          vec3 quiet = mix(vec3(.033,.061,.076) * uLight, reflection * vec3(.35,.39,.46), clamp(.08 + .67 * F + 1.6 * g.y, .0, 1.));
          quiet += max(col - vec3(.9), vec3(0.)) * .41;
          col = mix(col, quiet, sheltered * (.97 - .9 * smoothstep(56., 270., vZ)));
          col *= .43 + .57 * smoothstep(.64, 3.25, keel);
          fo = clamp(fo * (1. - fog) * (1. - .82 * sheltered), 0., 1.);
          #else
          // water column from the previous frame's linear depth: the view-space gap gives the soft intersection line, the reconstructed
          // bed height (ray through this pixel × depth) gives the real vertical depth — shallow water over a gentle beach stays clear
          float dz = texture2D(tDepth, gl_FragCoord.xy / uScr).r;
          vec3 fw = normalize(vW - cameraPosition); float cs = max(dot(fw, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])), .05);
          float d = uDepthK > .5 ? max(dz - vZ, 0.) : 1e3, dv = uDepthK > .5 ? max(vW.y - (cameraPosition.y + fw.y * dz / cs), 0.) : 1e3;
          float fo = smoothstep(.16, 0., dv) * (.5 + .5 * vn(vec3(p * 2.1, uTime * .4)));
          #endif
          col = mix(col, vec3(.92, .96, 1.) * (.35 + .65 * uLight), fo * .75);
          gl_FragColor = vec4(col, max(smoothstep(0., .05, d) * (1. - exp(-dv * uAbsorb)), fo)); }` });
    if (U.uCoast) m.defines.COAST_MAP = 1;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, segs, segs).rotateX(-Math.PI / 2), m); mesh.frustumCulled = false;
    mesh.renderOrder = -1;   // first among the transparent objects: splashes, rain and the fishing line must still draw on top of the surface
    const ev = []; let ring = 0;
    return { mesh, U, spawn(x, z, t0, amp = 1) { ev[ring++ & 3] = { x, z, t0, amp }; },
      // Env hands over its PMREM texture; the cubeUV lookup needs the atlas size baked in as defines
      setEnv(tex) { U.uEnv.value = tex || null; U.uEnvK.value = tex ? 1 : 0; if (!tex || !tex.image) return; const hh = tex.image.height, mm = Math.log2(hh) - 2, tw = (1 / (3 * Math.max(Math.pow(2, mm), 112))).toFixed(9), th = (1 / hh).toFixed(9), ms = mm.toFixed(1), df = m.defines;
        if (df.CUBEUV_TEXEL_WIDTH !== tw || df.CUBEUV_TEXEL_HEIGHT !== th || df.CUBEUV_MAX_MIP !== ms) { df.CUBEUV_TEXEL_WIDTH = tw; df.CUBEUV_TEXEL_HEIGHT = th; df.CUBEUV_MAX_MIP = ms; m.needsUpdate = true; } },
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
  // 受光云团贴图：rg = 凸起法线、b = 厚度、a = 密度。雾片 / 烟尘靠它才有体积感（原来只是一张平圆片）
  let _puff = null;
  function puffTex() {
    if (_puff) return _puff;
    const S = 128, hs = new Float32Array(S * S), cv = Platform.createCanvas(S, S), g = cv.getContext('2d'), im = g.createImageData(S, S), d = im.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * 2 - 1, v = y / S * 2 - 1, n = fbm(u * 2.4 + 7.3, v * 2.4, 1.7, 4); hs[y * S + x] = clamp((1 - Math.hypot(u, v)) * 1.6 - (1 - n) * 1.1); }
    const H = (x, y) => hs[Math.max(0, Math.min(S - 1, y)) * S + Math.max(0, Math.min(S - 1, x))];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, h = hs[y * S + x], dx = (H(x + 1, y) - H(x - 1, y)) * 3, dy = (H(x, y + 1) - H(x, y - 1)) * 3, l = 1 / Math.hypot(dx, dy, 1);
      d[i] = (-dx * l * .5 + .5) * 255; d[i + 1] = (dy * l * .5 + .5) * 255; d[i + 2] = h * 255; d[i + 3] = sm(0, .45, h) * 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false;   // flipY=false：画布第 0 行对应 gl_PointCoord 顶部，法线 y 方向才和视空间一致
    return _puff = t;
  }
  function particles(cfg) {
    const c = Object.assign({ n: 500, origin: new THREE.Vector3(), dir: new THREE.Vector3(0, 1, 0), spread: .4, speed: 8, life: 1.5, gravity: 9, size: 8, drag: 1.2, t0: -100, dur: 1, color0: new THREE.Color(1, .9, .5), color1: new THREE.Color(1, .15, 0), seed: 7, loop: false, additive: true, lit: false, blink: false, ground: 0, k: 1 }, cfg);
    const R = rng(c.seed), seeds = new Float32Array(c.n * 4);
    for (let i = 0; i < c.n; i++) seeds.set([R(), R(), R(), R()], i * 4);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(seeds, 4));
    const U = { uT: { value: 0 }, uO: { value: c.origin }, uD: { value: c.dir.clone().normalize() }, uC0: { value: c.color0 }, uC1: { value: c.color1 }, uP: { value: new THREE.Vector4(c.spread, c.speed, c.life, c.gravity) }, uQ: { value: new THREE.Vector4(c.size, c.drag, c.t0, c.dur) }, uLoop: { value: c.loop ? 1 : 0 }, uScale: { value: 600 }, uBox: { value: c.box || new THREE.Vector3() }, uBlink: { value: c.blink ? 1 : 0 }, uGrow: { value: c.lit ? 1 : 0 } };
    const vs = `attribute vec4 aS; uniform float uT, uLoop, uScale, uBlink, uGrow; uniform vec3 uO, uD, uBox; uniform vec4 uP, uQ; varying float vL, vB, vS; varying vec3 vW; ${GLSL_NOISE}
        void main(){ float born = uQ.z + aS.w * uQ.w, age = uT - born; if (uLoop > .5) age = mod(age, uP.z + uQ.w);
          vL = age / uP.z; vS = aS.x; vW = vec3(0.); vB = uBlink > .5 ? pow(max(sin(uT * (1.3 + aS.y * 1.7) + aS.x * 40.), 0.), 3.) : 1.;   // 萤火虫：一明一暗
          gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.;
          if (age >= 0. && vL < 1.) {
            vec3 t1 = normalize(cross(uD, abs(uD.y) > .9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(uD, t1); float a = aS.x * 6.2832, r = sqrt(aS.y) * uP.x;
            vec3 v = normalize(uD + (t1 * cos(a) + t2 * sin(a)) * r) * uP.y * (.4 + .6 * aS.z);
            float k = max(uQ.y, .001), e = (1. - exp(-k * age)) / k;
            vec3 p = uO + (aS.xyz - .5) * uBox + v * e - vec3(0., uP.w * .5 * age * age, 0.);
            p.x += (vn(vec3(aS.xy * 9., age * 1.5)) - .5) * age * .5;
            vW = p; vec4 pos = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * pos;
            gl_PointSize = uQ.x * uScale / -pos.z * mix(sin(3.1416 * clamp(vL, 0., 1.)) * (.5 + aS.z), (.55 + .45 * vL) * (.7 + .6 * aS.z), uGrow); } }`;   // 云团随寿命长大而不是先大后小
    // 受光云团：环绕光照 + 逆光前向散射 + 随寿命从边缘侵蚀 + 贴地软接触 + 近镜淡出 + 按场景雾量融进天际色；输出预乘 alpha
    const litFs = `uniform sampler2D uPuff; uniform vec3 uC0, uC1; uniform float uFogD, uGround, uK; varying float vL, vS; varying vec3 vW; ${GLSL_PAL}
        void main(){ float a0 = vS * 6.2832 + vL * (vS - .5) * 1.6, cs = cos(a0), sn = sin(a0); vec2 q = gl_PointCoord - .5; vec2 uv = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) + .5;
          if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) discard;
          vec4 t = texture2D(uPuff, uv); float er = vL * .7, a = smoothstep(er, er + .3, t.a); if (a < .01) discard;
          vec2 nxy = (t.rg * 2. - 1.) * 1.3; vec3 n = normalize(vec3(nxy, sqrt(max(1. - dot(nxy, nxy), .05))));
          vec3 nw = normalize((vec4(n, 0.) * viewMatrix).xyz), V = normalize(vW - cameraPosition);
          float wrap = clamp((dot(nw, uSun) + .45) / 1.45, 0., 1.), back = pow(clamp(dot(V, uSun), 0., 1.), 5.);
          vec3 col = mix(uC0, uC1, vL) * (uHor * .55 + uZen * .25 + uSunC * wrap * .8) + uSunC * back * t.b * .55 * (1. - uStorm);
          float dist = length(vW - cameraPosition); col = mix(col, palHor() * .92, 1. - exp(-dist * uFogD));
          a *= smoothstep(0., .3, vW.y - uGround) * smoothstep(.6, 2.5, dist) * uK;
          gl_FragColor = vec4(col * a, a); }`;
    const m = c.lit ? new THREE.ShaderMaterial({ uniforms: Object.assign(U, { uPuff: { value: puffTex() }, uGround: { value: c.ground }, uK: { value: c.k }, uFogD: { value: c.fog === undefined ? .002 : c.fog } }, c.pal || PAL_DEFAULTS()), transparent: true, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: vs, fragmentShader: litFs })
      : new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: c.additive ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: vs,
        fragmentShader: `uniform vec3 uC0, uC1; varying float vL, vB; void main(){ vec2 q = gl_PointCoord - .5; float d = dot(q, q) * 4.; if (d > 1.) discard;
          gl_FragColor = vec4(mix(uC0, uC1, vL) * (1. - d) * vB, (1. - d) * .9 * vB); }` });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5;
    return { points: pts, U, burst(t, x, y, z) { U.uQ.value.z = t; if (x !== undefined) U.uO.value.set(x, y, z); }, update(t, h) { U.uT.value = t; if (h) U.uScale.value = h * .5; } };
  }

  // ---------- 水花：实例化四边形沿速度方向拉伸（原来是一堆圆点，看不出「溅」的方向）----------
  // 运动公式和 particles 完全一致（闭式解），只是把点精灵换成朝向相机的细长四边形：速度越快拉得越长，落地前自然散成水滴
  function spray(cfg) {
    const c = Object.assign({ n: 300, origin: new THREE.Vector3(), dir: new THREE.Vector3(0, 1, 0), spread: .6, speed: 3, life: .9, gravity: 9, size: .014, len: .08, drag: .8, t0: -100, dur: 1, color0: new THREE.Color(1, 1, 1), color1: new THREE.Color(.8, .9, 1), seed: 11, box: new THREE.Vector3(), fog: 0 }, cfg);
    const R = rng(c.seed), seeds = new Float32Array(c.n * 4); for (let i = 0; i < c.n; i++) seeds.set([R(), R(), R(), R()], i * 4);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(seeds, 4)); g.instanceCount = c.n;
    const U = { uT: { value: 0 }, uO: { value: c.origin }, uD: { value: c.dir.clone().normalize() }, uC0: { value: c.color0 }, uC1: { value: c.color1 }, uP: { value: new THREE.Vector4(c.spread, c.speed, c.life, c.gravity) }, uQ: { value: new THREE.Vector4(c.size, c.drag, c.t0, c.dur) }, uLen: { value: c.len }, uBox: { value: c.box }, uFogD: { value: c.fog }, uSunC: Gfx.U.uSunC };
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 aS; uniform float uT, uLen; uniform vec3 uO, uD, uBox; uniform vec4 uP, uQ; varying vec2 vQ; varying float vL; varying vec3 vW;
        void main(){ float born = uQ.z + aS.w * uQ.w, age = uT - born; vL = age / uP.z; vQ = position.xy; vW = vec3(0.); gl_Position = vec4(2., 2., 2., 1.);
          if (age >= 0. && vL < 1.) {
            vec3 t1 = normalize(cross(uD, abs(uD.y) > .9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(uD, t1); float a = aS.x * 6.2832, r = sqrt(aS.y) * uP.x;
            vec3 v = normalize(uD + (t1 * cos(a) + t2 * sin(a)) * r) * uP.y * (.4 + .6 * aS.z);
            float k = max(uQ.y, .001), e = (1. - exp(-k * age)) / k;
            vec3 p = uO + (aS.xyz - .5) * uBox + v * e - vec3(0., uP.w * .5 * age * age, 0.);
            vec3 vel = v * exp(-k * age) - vec3(0., uP.w * age, 0.);   // 位置对时间求导：带阻力的抛体速度
            vec4 mv = viewMatrix * vec4(p, 1.); vec3 vv = (viewMatrix * vec4(vel, 0.)).xyz; float sp = length(vv);
            vec3 d = sp > 1e-3 ? vv / sp : vec3(0., 1., 0.), sd = normalize(cross(d, normalize(mv.xyz)));
            float w = uQ.x * (.6 + .8 * aS.z), l = w + min(sp * uLen, 1.) * .5;
            mv.xyz += d * position.y * l + sd * position.x * w; vW = p; gl_Position = projectionMatrix * mv; } }`,
      fragmentShader: `uniform vec3 uC0, uC1, uSunC; uniform float uFogD; varying vec2 vQ; varying float vL; varying vec3 vW;
        void main(){ float a = (1. - vQ.x * vQ.x) * smoothstep(1., .2, abs(vQ.y)); if (a < .01) discard;
          vec3 col = mix(uC0, uC1, vL) * (.4 + .8 * uSunC) * (.75 + .25 * (1. - abs(vQ.x)));
          a *= (1. - vL * vL) * exp(-length(vW - cameraPosition) * uFogD) * .9;
          gl_FragColor = vec4(col * a, a); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
    return { points: mesh, U, burst(t, x, y, z) { U.uQ.value.z = t; if (x !== undefined) U.uO.value.set(x, y, z); }, update(t) { U.uT.value = t; } };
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
    let ctx = null, master = null, verb = null, enabled = true, bus = null; const cache = new Map(), rawCache = new Map(), pool = new Map();
    function start() {
      if (ctx) { if (ctx.state === 'suspended' && ctx.resume) ctx.resume(); return ctx; }
      ctx = Platform.audioContext(SR); master = ctx.createGain(); master.gain.value = enabled ? .85 : 0; master.connect(ctx.destination);
      // 分组总线：sfx / amb / bgm / ui 各自一个增益节点挂在 master 上，后面要单独调某一类音量只改一个数
      bus = {}; for (const k of ['sfx', 'amb', 'bgm', 'ui']) { bus[k] = ctx.createGain(); bus[k].connect(master); }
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
    // 节点复用：一次 play 要建 gain / panner / send 三个节点，摇轮每 0.1s 触发一次；同参数的链路放进池里复用，
    // 上一个音源还没播完就临时新建一条（不入会池），播完自动回收
    function chain(s, o) {
      const send = o.send === undefined ? .2 : o.send, key = (o.bus || 'sfx') + '|' + (o.pan || 0) + '|' + send, dst = bus[o.bus] || master; let c = pool.get(key);
      if (!c || c.n > 0) { const g = ctx.createGain(), p = o.pan && ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) { p.pan.value = o.pan; g.connect(p); p.connect(dst); } else g.connect(dst);
        let sg = null; if (verb && send > 0) { sg = ctx.createGain(); sg.gain.value = send; (p || g).connect(sg); sg.connect(verb); }
        c = { g, n: 0 }; if (!pool.has(key)) pool.set(key, c); }
      c.g.gain.value = o.gain === undefined ? 1 : o.gain; c.n++; s.connect(c.g); s.onended = () => { c.n--; }; return c.g; }
    function play(name, o = {}) { if (!ctx || !enabled) return null; const b = getBuf(name, o.args); if (!b) return null; const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1; chain(s, o); s.start(0); return s; }
    // 空间化：按相机右向量算声像、按距离衰减（1/(1+d·0.15)）；声源离相机太近时不做声像
    function playAt(name, pos, cam, o = {}) { if (!ctx || !enabled || !cam) return play(name, o);
      const dx = pos.x - cam.position.x, dy = pos.y - cam.position.y, dz = pos.z - cam.position.z, d = Math.hypot(dx, dy, dz), e = cam.matrixWorld.elements;
      return play(name, Object.assign({}, o, { pan: (o.pan || 0) + (d < .5 ? 0 : Math.max(-1, Math.min(1, (dx * e[0] + dy * e[1] + dz * e[2]) / d))) * .8, gain: (o.gain === undefined ? 1 : o.gain) / (1 + d * .15) })); }
    function loop(name, options = {}) {
      if (!ctx) return null;
      const buffer = getBuf(name, options.args); if (!buffer) return null;
      const source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
      const volume = chain(source, Object.assign({ send: 0, bus: 'amb' }, options)); source.start(0);
      function fade(parameter, value, duration) {
        if (!parameter) return;
        try { parameter.setTargetAtTime(value, ctx.currentTime, duration); } catch (error) { parameter.value = value; }
      }
      return {
        setGain(value) { fade(volume.gain, value, .2); },
        setRate(value) { fade(source.playbackRate, value, .085); },
        stop() { try { source.stop(); } catch (error) { } }
      };
    }
    return { SR, sounds, bq, buf, norm, nz, start, prepare, play, playAt, loop, bus: () => bus, setEnabled(v) { enabled = v; if (master) master.gain.value = v ? .85 : 0; }, get enabled() { return enabled; } };
  })();

  return { clamp, lerp, sm, rng, keyed, pulse, noise3, fbm, SD, surface, lathe, sky, water, waveH, swellH, rain, particles, puffTex, spray, ribbon, Synth, GLSL_NOISE, TAU };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.PG = PG;
