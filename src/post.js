﻿﻿﻿﻿﻿'use strict';
// post.js — HDR pipeline: scene → half-float MSAA target → bloom (1/4 res) + optional full-frame blur (modal backdrop)
// → ACES filmic tone-map, grade, vignette, film grain → screen. Works on WebGL2 (WeChat supports it) and falls back to no-MSAA.
const Post = (() => {
  function create(renderer) {
    const quadGeo = new THREE.PlaneGeometry(2, 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), quad = new THREE.Mesh(quadGeo); quad.frustumCulled = false; sc.add(quad);
    const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
    const mk = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
    // 循环里采样纹理一律用显式 LOD：隐式导数在循环内会触发 ANGLE X3595 警告（WebGL1 没有 textureLod，退回 texture2D）
    const smp = renderer.capabilities.isWebGL2 ? (n, u) => `textureLod(${n}, ${u}, 0.)` : (n, u) => `texture2D(${n}, ${u})`;
    const bright = mk(`uniform sampler2D tex; uniform float th, thw; varying vec2 vUv; void main(){ vec3 c = texture2D(tex, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th + thw, l), 1.); }`, { tex: { value: null }, th: { value: 1.5 }, thw: { value: 2.2 } });
    const blur = mk(`uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 s = texture2D(tex, vUv).rgb * .227; vec2 d1 = dir * 1.3846, d2 = dir * 3.2308;
      s += (texture2D(tex, vUv + d1).rgb + texture2D(tex, vUv - d1).rgb) * .3162 + (texture2D(tex, vUv + d2).rgb + texture2D(tex, vUv - d2).rgb) * .0703; gl_FragColor = vec4(s, 1.); }`, { tex: { value: null }, dir: { value: new THREE.Vector2() } });
    // ---- 多级 bloom：13-tap 降采样（首级带 Karis 平均抑制萤火虫闪点）+ 3x3 tent 上采样累加 ----
    const down = mk(`uniform sampler2D tex; uniform vec2 px; uniform float karis; varying vec2 vUv;
      vec3 S(float x, float y){ return texture2D(tex, vUv + vec2(x, y) * px).rgb; }
      float kw(vec3 c){ return 1. / (1. + max(c.r, max(c.g, c.b))); }
      void main(){
        vec3 a = S(-2., 2.), b = S(0., 2.), c = S(2., 2.), d = S(-2., 0.), e = S(0., 0.), f = S(2., 0.), g = S(-2., -2.), h = S(0., -2.), i = S(2., -2.);
        vec3 j = S(-1., 1.), k = S(1., 1.), l = S(-1., -1.), m = S(1., -1.), col;
        if (karis > .5) {
          vec3 g0 = (j + k + l + m) * .25, g1 = (a + b + d + e) * .25, g2 = (b + c + e + f) * .25, g3 = (d + e + g + h) * .25, g4 = (e + f + h + i) * .25;
          float w0 = kw(g0) * .5, w1 = kw(g1) * .125, w2 = kw(g2) * .125, w3 = kw(g3) * .125, w4 = kw(g4) * .125;
          col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
        } else col = e * .125 + (a + c + g + i) * .03125 + (b + d + f + h) * .0625 + (j + k + l + m) * .125;
        gl_FragColor = vec4(col, 1.); }`, { tex: { value: null }, px: { value: new THREE.Vector2() }, karis: { value: 0 } });
    const up = mk(`uniform sampler2D tex, tAdd; uniform vec2 px; varying vec2 vUv;
      void main(){ vec2 d = px; vec3 s = texture2D(tex, vUv).rgb * 4.;
        s += (texture2D(tex, vUv + vec2(d.x, 0.)).rgb + texture2D(tex, vUv - vec2(d.x, 0.)).rgb + texture2D(tex, vUv + vec2(0., d.y)).rgb + texture2D(tex, vUv - vec2(0., d.y)).rgb) * 2.;
        s += texture2D(tex, vUv + d).rgb + texture2D(tex, vUv - d).rgb + texture2D(tex, vUv + vec2(d.x, -d.y)).rgb + texture2D(tex, vUv + vec2(-d.x, d.y)).rgb;
        gl_FragColor = vec4(s / 16. + texture2D(tAdd, vUv).rgb, 1.); }`, { tex: { value: null }, tAdd: { value: null }, px: { value: new THREE.Vector2() } });
    // ---- SSAO：半分辨率、8 采样、IGN 抖动、半径随距离自适应；法线用「背离相机」近似（省一次法线重建） ----
    const DEPTH_FN = `uniform float uNear, uFar; float lin(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }`;
    const ssao = mk(`uniform sampler2D tDepth; uniform vec2 px; uniform mat4 uProj; uniform float uRad, uInt, uTime; ${DEPTH_FN} varying vec2 vUv;
      void main(){ float d = texture2D(tDepth, vUv).x; if (d >= .99995) { gl_FragColor = vec4(1.); return; }
        float z = lin(d); vec2 sc = vec2(uProj[0][0], uProj[1][1]); vec3 P = vec3((vUv * 2. - 1.) * z / sc, -z), n = normalize(P);
        vec2 rUv = uRad * sc / (2. * z); float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTime, vec2(.06711056, .00583715)))) * 6.2831853, occ = 0.;
        for (int i = 0; i < 8; i++) { float t = (float(i) + .5) / 8., a = ang + t * 16.41; vec2 suv = vUv + vec2(cos(a), sin(a)) * rUv * sqrt(t);
          float sz = lin(${smp('tDepth', 'suv')}.x); vec3 v = vec3((suv * 2. - 1.) * sz / sc, -sz) - P; float vv = dot(v, v);
          occ += max(0., dot(v, n) - .012 * z) / (vv + .0004) * step(vv, uRad * uRad * 9.) * uRad; }
        gl_FragColor = vec4(pow(clamp(1. - occ * uInt / 8., 0., 1.), 1.4)); }`,
    { tDepth: { value: null }, px: { value: new THREE.Vector2() }, uProj: { value: new THREE.Matrix4() }, uNear: { value: .1 }, uFar: { value: 1000 }, uRad: { value: .9 }, uInt: { value: 1 }, uTime: { value: 0 } });
    const aoBlur = mk(`uniform sampler2D tex, tDepth; uniform vec2 px; ${DEPTH_FN} varying vec2 vUv;
      void main(){ float z0 = lin(texture2D(tDepth, vUv).x), s = 0., w = 0.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)) * px * 1.5; float z = lin(texture2D(tDepth, vUv + o).x);
          float k = max(0., 1. - abs(z - z0) / (.06 * z0 + .04)); s += texture2D(tex, vUv + o).r * k; w += k; }
        gl_FragColor = vec4(w > .001 ? s / w : 1.); }`,
    { tex: { value: null }, tDepth: { value: null }, px: { value: new THREE.Vector2() }, uNear: { value: .1 }, uFar: { value: 1000 } });
    // ---- 屏幕空间光晕：从太阳的屏幕位置向外做径向累加（比在阴影贴图里步进便宜得多，湖海远景也吃得消） ----
    // 只累加天空像素：深度在远平面，且 alpha>0.5（水面把 alpha 抹成 0，否则不写深度的水面会被当成天空，把太阳高光拖成一条光带）
    const rays = mk(`uniform sampler2D tex, tDepth; uniform vec2 uSun; uniform float uK; varying vec2 vUv;
      void main(){ vec2 stp = (uSun - vUv) / 24. * .92, uv = vUv; vec3 acc = vec3(0.); float w = 1.;
        for (int i = 0; i < 24; i++) { vec4 s = ${smp('tex', 'uv')}; acc += s.rgb * w * step(.99995, ${smp('tDepth', 'uv')}.x) * step(.5, s.a); w *= .93; uv += stp; }
        gl_FragColor = vec4(acc / 24. * uK, 1.); }`, { tex: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2(.5, .5) }, uK: { value: 0 } });
    // ---- 自动曝光：把最末级 bloom 降采样成 1x1 的 log2 亮度并与上一帧混合（乒乓），fin 里直接采样，全程不 readPixels ----
    const lum = mk(`uniform sampler2D tex, tPrev; uniform float uMix; varying vec2 vUv;
      void main(){ float s = 0.;
        for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec3 c = texture2D(tex, vec2((float(x) + .5) / 4., (float(y) + .5) / 4.)).rgb; s += log2(max(dot(c, vec3(.2126, .7152, .0722)), 1e-4)); }
        gl_FragColor = vec4(clamp((mix(texture2D(tPrev, vec2(.5)).r, s / 16., uMix) + 12.) / 24., 0., 1.), 0., 0., 1.); }`,
    { tex: { value: null }, tPrev: { value: null }, uMix: { value: 1 } });
    // ---- 线性深度拷贝：水面不能在渲染进 rtS 的同时采样 rtS 自己的深度纹理（WebGL 判定为反馈环），所以把深度拷到一张半分辨率的浮点目标里，
    //      水面读的是「上一帧」的拷贝 —— 相机几乎静止，一帧延迟看不出来，但软岸 / 浅水透明 / 岸线泡沫在所有机型上都能用 ----
    const dcopy = mk(`uniform sampler2D tDepth; ${DEPTH_FN} varying vec2 vUv; void main(){ gl_FragColor = vec4(lin(texture2D(tDepth, vUv).x), 0., 0., 1.); }`, { tDepth: { value: null }, uNear: { value: .1 }, uFar: { value: 1000 } });
    const fin = mk(`uniform sampler2D tScene, tBloom, tBlur, tAO, tRays, tLum; uniform float uExp, uBloom, uBlurK, uVig, uTime, uGrain, uSat, uFade, uAO, uRays, uAuto, uKey, uComp; uniform vec2 uRes; varying vec2 vUv;
      vec3 fit(vec3 v){ vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; return a / b; }
      vec3 aces(vec3 c){   // Stephen Hill 的 ACES 拟合（比 Narkowicz 更少高光发灰）
        const mat3 I = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
        const mat3 O = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
        return clamp(O * fit(I * c), 0., 1.); }
      void main(){ vec2 uv = vUv, c = uv - .5; float r2 = dot(c, c);
        vec3 col = vec3(texture2D(tScene, uv + c * r2 * .0015).r, texture2D(tScene, uv).g, texture2D(tScene, uv - c * r2 * .0015).b);     // faint lateral chromatic aberration
        // AO 只压环境光：直射光已经很亮的像素按亮度淡掉，否则阳光下会出现脏晕
        col *= mix(1., texture2D(tAO, uv).r, uAO * (1. - smoothstep(1.2, 3., max(col.r, max(col.g, col.b)))));
        col += texture2D(tBloom, uv).rgb * uBloom;
        col += texture2D(tRays, uv).rgb * uRays;
        col = mix(col, texture2D(tBlur, uv).rgb * .55, uBlurK);
        float avg = exp2(texture2D(tLum, vec2(.5)).r * 24. - 12.);
        col = aces(col * uExp * mix(1., clamp(pow(uKey / max(avg, .02), .85), .6, 1.8), uAuto));
        float l = dot(col, vec3(.2126, .7152, .0722)); col = mix(vec3(l), col, uSat * .93);
        col = pow(col, vec3(1. / 2.2));
        col += vec3(-.010, .0, .016) * (1. - l) + vec3(.014, .005, -.012) * l;   // 分离色调：暗部偏冷、高光偏暖
        col = (col - .5) * .94 + .5 + .012;          // soft film contrast: lifted blacks, relaxed highlights
        col *= 1. - uVig * smoothstep(.18, .75, r2 * 1.6);
        float n = fract(sin(dot(uv * uRes + uTime, vec2(12.9898, 78.233))) * 43758.5453); col += (n - .5) * uGrain;
        // uComp：微信开发者工具合成画布时会再做一次「sRGB 解码 → 约 3 倍线性曝光 → sRGB 编码」，
        // 所有浅色都被抬成纯白（真机没有这一步）。在输出前做同样的反变换，预览里才和设计稿一致；
        // 真机 uComp=1，这段是恒等变换（pow(c,2.2) 再 pow(...,1/2.2)）。
        gl_FragColor = vec4(pow(pow(clamp(col * uFade, 0., 1.), vec3(2.2)) * uComp, vec3(1. / 2.2)), 1.); }`,
    { tScene: { value: null }, tBloom: { value: null }, tBlur: { value: null }, tAO: { value: null }, tRays: { value: null }, tLum: { value: null }, uExp: { value: 1 }, uBloom: { value: .35 }, uBlurK: { value: 0 }, uVig: { value: .35 }, uTime: { value: 0 }, uGrain: { value: .008 }, uSat: { value: 1 }, uFade: { value: 1 }, uAO: { value: 0 }, uRays: { value: 0 }, uAuto: { value: 0 }, uKey: { value: .18 }, uComp: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) } });
    // ssao / rays / autoExp 默认关：由画质档位决定开不开（main.js 按 Gfx.f 写入），直出路径一律不碰
    // comp：开发者工具预览的显示端补偿（1 = 不补偿）。由 main.js 按 Platform.isDevtools 写入
    const P = { exposure: 1, bloom: .35, blur: 0, vignette: .14, sat: 1, fade: 1, threshold: 1.5, ssao: 0, rays: 0, autoExp: 0, key: .18, depth: false, bloomLevels: 5, water: 0, comp: 1 };
    // 弹窗打开时 3D 场景是静止的（Game.cur.update(0)），没必要每帧重渲染 + 重新生成阴影 + 跑一遍后处理。
    // 把合成后的背景缓存到一张 8bit 目标里，滑动列表时只做一次全屏贴图，GPU 开销从“整场景”降到“一张贴图”。
    const blit = mk(`uniform sampler2D tex; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tex, vUv); }`, { tex: { value: null } });
    let rtS = null, rtB = [], rtF = [], rtBr = null, rtFr = null, rtD = [], rtU = [], rtAO = null, rtAO2 = null, rtRays = null, rtL = [], rtDC = null, w = 1, h = 1, rtOut = null, outReady = false, lumIdx = 0, lumInit = false;
    // 1x1 白/黑占位贴图：某个环节关掉时 fin 仍然要采样这些槽位，绑一张常量贴图比在着色器里加分支便宜
    const whiteTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); whiteTex.needsUpdate = true;
    // 真机兼容：部分机型的多重采样渲染目标（MSAA）不可用，帧缓冲不完整 → 整屏 3D 全黑（UI 直出仍正常）。
    // 小游戏真机统一走 8bit + 无 MSAA 的安全管线；开发者工具与浏览器保留 HDR + MSAA 全画质。
    const gl = renderer.getContext(), caps = renderer.capabilities, ext = renderer.extensions;
    const deviceSafe = Platform.isWx && !Platform.isDevtools;
    // 真机上不可用的是「多重采样」，不是半浮点：保留 HDR 才能让天空/远景不过曝发白。
    // 因此真机也走 HalfFloat，只把 MSAA 关掉；8bit 只作为半浮点确实不可用时的兜底。
    let hdrType = THREE.HalfFloatType, msMax = deviceSafe ? 0 : 4;
    const probeRT = (type, ms) => {
      try {
        const t = new THREE.WebGLRenderTarget(256, 256, { type, samples: ms || 0, depthBuffer: true });
        renderer.setRenderTarget(t); renderer.clear();
        const ok = !gl.checkFramebufferStatus || gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        renderer.setRenderTarget(null); t.dispose(); return ok;
      } catch (e) { return false; }
    };
    if (!caps.isWebGL2) {   // WebGL1 真机：半浮点要能渲染且能线性采样，否则画面全黑
      msMax = 0;
      if (!ext.has('EXT_color_buffer_half_float') || !ext.has('OES_texture_half_float_linear')) hdrType = THREE.UnsignedByteType;
    }
    if (!probeRT(hdrType, Math.min(msMax, 4))) {
      msMax = 0;
      if (!probeRT(hdrType, 0)) hdrType = THREE.UnsignedByteType;
    }
    if (hdrType === THREE.UnsignedByteType) { P.threshold = .82; bright.uniforms.thw.value = .5; }
    P.hdr = hdrType === THREE.HalfFloatType;
    let rebuild = -1, frames = 0, probedGL = false, msCur = -1;
    // 运行时兜底：真机若后处理链路仍输出全黑，自动切换为直出渲染（保留 ACES 色调映射），保证 3D 一定可见。
    let direct = false, guard = 0, blackRun = 0, needTM = false;
    const px = new Uint8Array(4);
    function goDirect(scene) {
      direct = true; P.direct = true; guard = -1;
      try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; } catch (e) { }
      // 色调映射变化需要重新编译材质
      if (scene && scene.traverse) scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); });
      console.log('[Post] 后处理输出异常，已切换直出渲染');
    }
    // 8bit 渲染目标会把 HDR 天空直接裁成白色（后处理再怎么调也救不回来）。
    // 这种情况下跳过整条后处理，改用 ACES 直出，保证颜色与网页版一致。
    if (hdrType === THREE.UnsignedByteType) {
      direct = true; P.direct = true; P.hdr = false;
      try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; } catch (e) { }
      console.log('[Post] 无 HDR 目标，使用 ACES 直出');
    }
    const blackRT = new THREE.WebGLRenderTarget(8, 8, { type: THREE.UnsignedByteType });
    blackRT.texture.minFilter = blackRT.texture.magFilter = THREE.LinearFilter; blackRT.texture.generateMipmaps = false;
    function sampledBlack() {
      // 不再直接读默认帧缓冲：部分微信真机读回的永远是 0（黑），会误判并触发一次可见的直出切换
      try { pass(fin, blackRT); renderer.readRenderTargetPixels(blackRT, 4, 4, 1, 1, px); renderer.setRenderTarget(null); return px[0] + px[1] + px[2] < 12; }
      catch (e) { try { renderer.setRenderTarget(null); } catch (_) { } return false; }
    }
    // 深度纹理探测：SSAO / 光晕都要读 rtS 的深度。MSAA 渲染目标在 r160 里不会把深度 resolve 到纹理上，所以只在 samples===0 时挂
    const probeDepth = () => {
      try {
        if (!caps.isWebGL2 && !ext.has('WEBGL_depth_texture')) return false;
        const t = new THREE.WebGLRenderTarget(16, 16, { type: THREE.UnsignedByteType, depthBuffer: true }), d = new THREE.DepthTexture(16, 16);
        d.type = THREE.UnsignedIntType; d.minFilter = d.magFilter = THREE.NearestFilter; t.depthTexture = d;
        renderer.setRenderTarget(t); renderer.clear();
        const ok = (!gl.checkFramebufferStatus || gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) && (!gl.getError || gl.getError() === gl.NO_ERROR);
        renderer.setRenderTarget(null); t.dispose(); d.dispose(); return ok;
      } catch (e) { try { renderer.setRenderTarget(null); } catch (_) { } return false; }
    };
    const depthOK = !direct && probeDepth(); P.depth = depthOK;
    const mkRT = (ww, hh, ms, depth) => {
      const s = Math.min(ms || 0, msMax), t = new THREE.WebGLRenderTarget(ww, hh, { type: hdrType, samples: s, depthBuffer: true });
      t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; t.texture.generateMipmaps = false;
      if (depth && depthOK && s === 0) { const d = new THREE.DepthTexture(ww, hh); d.type = THREE.UnsignedIntType; d.minFilter = d.magFilter = THREE.NearestFilter; t.depthTexture = d; }
      return t;
    };
    const mk8 = (ww, hh) => { const t = new THREE.WebGLRenderTarget(ww, hh, { type: THREE.UnsignedByteType, depthBuffer: false }); t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; t.texture.generateMipmaps = false; return t; };
    const fboOK = (rt) => {
      try { renderer.setRenderTarget(rt); const ok = !gl.checkFramebufferStatus || gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); return ok; } catch (e) { return false; }
    };
    const kill = t => { if (!t) return; if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); };
    function resize(pw, ph, ms = 4, force) {
      if (!force && pw === w && ph === h && ms === msCur) { return; }
      w = pw; h = ph; msCur = ms; outReady = false; if (direct) return;
      for (const t of [rtS, rtBr, rtFr, rtAO, rtAO2, rtRays, rtDC, ...rtB, ...rtF, ...rtD, ...rtU, ...rtL]) kill(t);
      rtDC = null; rtS = null; if (typeof Gfx !== 'undefined') Gfx.U.uDepthK.value = 0;   // 深度拷贝目标没了，水面先退回不透明
      let sw = w, sh = h;
      rtS = mkRT(sw, sh, ms, true);
      // 小尺寸探测可能通过、全尺寸才失败（显存/驱动限制）：先试半分辨率 HDR，最终再退回 8bit 直出
      if (hdrType === THREE.HalfFloatType && !fboOK(rtS)) {
        kill(rtS);
        sw = Math.max(2, w >> 1); sh = Math.max(2, h >> 1); rtS = mkRT(sw, sh, 0, true);
        if (!fboOK(rtS)) {
          hdrType = THREE.UnsignedByteType; P.threshold = .82; bright.uniforms.thw.value = .5; P.hdr = false;
          direct = true; P.direct = true; needTM = true; guard = -1;
          try { renderer.toneMapping = THREE.ACESFilmicToneMapping; } catch (e) { }
          console.log('[Post] 半浮点目标不可用，已切换 ACES 直出');
          return;
        }
      }
      P.depth = !!rtS.depthTexture;
      fin.uniforms.uRes.value.set(w, h);
      const hw = Math.max(2, sw >> 1), hh = Math.max(2, sh >> 1), qw = Math.max(2, sw >> 2), qh = Math.max(2, sh >> 2), fw = Math.max(2, sw >> 3), fh = Math.max(2, sh >> 3);
      // bloom：1/2 阈值 → 逐级降采样到 1/64 → 逐级 tent 上采样累加回 1/4
      rtBr = mkRT(hw, hh); rtD = []; rtU = [];
      for (let i = 0; i < 5; i++) rtD.push(mkRT(Math.max(2, sw >> (i + 2)), Math.max(2, sh >> (i + 2))));
      for (let i = 0; i < 4; i++) rtU.push(mkRT(Math.max(2, sw >> (i + 2)), Math.max(2, sh >> (i + 2))));
      rtAO = mk8(hw, hh); rtAO2 = mk8(hw, hh); rtRays = mk8(qw, qh); rtL = [mk8(1, 1), mk8(1, 1)]; lumInit = false;
      rtDC = mkRT(hw, hh);   // 线性深度（米）给水面 / 软粒子用；half-float 才够精度，8bit 目标下整条后处理已经走直出，不会走到这里
      // 弹窗背景模糊仍走旧的 1/8 可分离模糊链
      rtFr = mkRT(fw, fh); rtF = [mkRT(fw, fh), mkRT(fw, fh)];
    }
    const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(sc, cam); };
    const _sv = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
    // ---- 画质档位 / 运行时降级 ----
    // ssao / rays / autoExp 默认 0：由 applyQ 按档位写入（main.js 在画质变化时调用）。降级只升不降，新环节出问题时逐级关掉
    let deg = 0;
    function applyQ() {
      const k = typeof Gfx !== 'undefined' && Gfx.q ? Gfx.q() : 1;
      P.ssao = deg < 1 && k >= 2 ? .9 : 0;
      P.rays = deg < 1 ? (k >= 2 ? .45 : k === 1 ? .25 : 0) : 0;
      P.autoExp = deg < 2 && k >= 2 ? .75 : 0;
      P.bloomLevels = deg < 3 ? (k >= 2 ? 5 : k === 1 ? 4 : 3) : 2;
      P.water = deg < 4 && k >= 1 ? 1 : 0;   // 水面软岸 / 浅水透明 / 岸线泡沫（低档位保留不透明水面）
      return P;
    }
    function degrade(n) { if (n <= deg) return; deg = n; applyQ(); console.log('[Post] 新增环节降级到 L' + n); }
    try { renderer.debug.onShaderError = (g, p, vs, fs) => { try { console.warn('[Post] 着色器编译失败：' + (g.getShaderInfoLog(fs) || g.getProgramInfoLog(p))); } catch (e) { } degrade(1); }; } catch (e) { }
    applyQ();
    function blurChain(srcTex, rts, passes) {
      let src = srcTex; for (let i = 0; i < passes; i++) { blur.uniforms.tex.value = src; blur.uniforms.dir.value.set(1 / rts[0].width, 0); pass(blur, rts[0]); blur.uniforms.tex.value = rts[0].texture; blur.uniforms.dir.value.set(0, 1 / rts[0].height); pass(blur, rts[1]); src = rts[1].texture; } return src;
    }
    function render(scene, camera, t, frozen) {
      if (direct) {
        // 直出模式下没有后处理可跳过，但阴影图不必每帧重算：弹窗期间场景静止，沿用上一帧的阴影即可
        if (typeof Gfx !== 'undefined') Gfx.U.uDepthK.value = 0;   // 直出没有深度拷贝，水面保持不透明
        renderer.shadowMap.autoUpdate = !frozen;
        if (needTM && scene && scene.traverse) { needTM = false; scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); }); }
        try { renderer.toneMappingExposure = P.exposure; } catch (e) { }
        renderer.setRenderTarget(null); renderer.autoClear = true; renderer.clear(); renderer.render(scene, camera);
        return;
      }
      renderer.shadowMap.autoUpdate = true;
      // 已缓存且尺寸没变：只把缓存贴回屏幕，跳过整条 3D + 后处理管线
      if (frozen && outReady && rtOut && rtOut.width === w && rtOut.height === h) { blit.uniforms.tex.value = rtOut.texture; pass(blit, null); return; }
      outReady = false;
      if (rebuild >= 0) { const m = rebuild; rebuild = -1; hdrType = THREE.UnsignedByteType; msMax = 0; P.threshold = .82; bright.uniforms.thw.value = .5; P.hdr = false; resize(w, h, m, true); }
      if (!probedGL && gl.getError) { while (gl.getError() !== gl.NO_ERROR) { } }
      renderer.setRenderTarget(rtS); renderer.autoClear = true; renderer.clear(); renderer.render(scene, camera);
      if (!probedGL && ++frames >= 2) {
        probedGL = true;
        if (gl.getError && gl.getError() === 1286 && hdrType === THREE.HalfFloatType) rebuild = 0;  // INVALID_FRAMEBUFFER_OPERATION → 下一帧整体降级
      }
      // 深度拷贝必须在场景渲染之后、离屏目标解绑之后做：水面下一帧读的就是这张 rtDC
      if (typeof Gfx !== 'undefined') {
        const U = Gfx.U, dT0 = P.depth ? rtS.depthTexture : null;
        if (dT0 && rtDC && P.water > 0) { const cu = dcopy.uniforms; cu.tDepth.value = dT0; cu.uNear.value = camera.near; cu.uFar.value = camera.far; pass(dcopy, rtDC); U.tDepth.value = rtDC.texture; U.uScr.value.set(rtS.width, rtS.height); U.uDepthK.value = 1; }
        else U.uDepthK.value = 0;
      }
      let bloomTex = rtU[0].texture;
      const nLv = Math.max(2, Math.min(P.bloomLevels, rtD.length));
      if (P.bloom > 0 || P.autoExp > 0) {
        // th 取很小的负数时 smoothstep 恒为 1，等于不做阈值：只开自动曝光、不开 bloom 时用
        bright.uniforms.tex.value = rtS.texture; bright.uniforms.th.value = P.bloom > 0 ? P.threshold : -1e3; pass(bright, rtBr);
        const d = down.uniforms; let src = rtBr;
        for (let i = 0; i < nLv; i++) { d.tex.value = src.texture; d.px.value.set(1 / src.width, 1 / src.height); d.karis.value = i === 0 ? 1 : 0; pass(down, rtD[i]); src = rtD[i]; }
        let acc = rtD[nLv - 1]; const uu = up.uniforms;
        for (let i = nLv - 2; i >= 0; i--) { uu.tex.value = acc.texture; uu.tAdd.value = rtD[i].texture; uu.px.value.set(1 / acc.width, 1 / acc.height); pass(up, rtU[i]); acc = rtU[i]; }
        bloomTex = acc.texture;
      }
      let blurTex = rtF[1].texture; if (P.blur > .01) { bright.uniforms.th.value = -1; bright.uniforms.tex.value = rtS.texture; pass(bright, rtFr); blurTex = blurChain(rtFr.texture, rtF, 2); }
      bright.uniforms.th.value = P.threshold;
      let aoTex = whiteTex, raysTex = whiteTex, lumTex = whiteTex;
      const dT = P.depth ? rtS.depthTexture : null;
      if (dT && P.ssao > 0) {
        const su = ssao.uniforms; su.tDepth.value = dT; su.px.value.set(1 / rtAO.width, 1 / rtAO.height); su.uProj.value.copy(camera.projectionMatrix);
        su.uNear.value = camera.near; su.uFar.value = camera.far; su.uInt.value = P.ssao; su.uTime.value = (t * 60) % 64; pass(ssao, rtAO);
        const bu = aoBlur.uniforms; bu.tex.value = rtAO.texture; bu.tDepth.value = dT; bu.px.value.set(1 / rtAO.width, 1 / rtAO.height); bu.uNear.value = camera.near; bu.uFar.value = camera.far; pass(aoBlur, rtAO2);
        aoTex = rtAO2.texture;
      }
      if (dT && P.rays > 0) {
        // 把太阳方向投到屏幕：相机背后的太阳直接关掉，屏幕外的太阳按出屏距离淡出
        const sv = _sv.copy(typeof Gfx !== 'undefined' ? Gfx.U.uSun.value : _up).transformDirection(camera.matrixWorldInverse), pm = camera.projectionMatrix.elements; let k = 0;
        if (sv.z < -.02) { const nx = sv.x / -sv.z * pm[0], ny = sv.y / -sv.z * pm[5], m = Math.max(Math.abs(nx), Math.abs(ny)); rays.uniforms.uSun.value.set(nx * .5 + .5, ny * .5 + .5); k = Math.max(0, 1 - Math.max(0, m - 1) / .6); }
        rays.uniforms.tex.value = rtS.texture; rays.uniforms.tDepth.value = dT; rays.uniforms.uK.value = k; pass(rays, rtRays); raysTex = rtRays.texture;
      }
      if (P.autoExp > 0) {
        const a = rtL[lumIdx], b = rtL[1 - lumIdx]; lum.uniforms.tex.value = rtD[nLv - 1].texture; lum.uniforms.tPrev.value = a.texture; lum.uniforms.uMix.value = lumInit ? .05 : 1;
        pass(lum, b); lumIdx = 1 - lumIdx; lumInit = true; lumTex = b.texture;
      }
      const u = fin.uniforms; u.tScene.value = rtS.texture; u.tBloom.value = bloomTex; u.tBlur.value = blurTex; u.tAO.value = aoTex; u.tRays.value = raysTex; u.tLum.value = lumTex;
      u.uExp.value = P.exposure; u.uBloom.value = P.bloom * .16; u.uBlurK.value = P.blur; u.uVig.value = P.vignette; u.uSat.value = P.sat; u.uFade.value = P.fade; u.uTime.value = (t * 37) % 100;
      // AO / 光晕没有深度纹理就整条不跑：此时 tAO / tRays 绑的是 1x1 白贴图，强度必须归零，否则整屏会被均匀提亮
      u.uAO.value = dT ? P.ssao : 0; u.uRays.value = dT ? P.rays : 0; u.uAuto.value = P.autoExp; u.uKey.value = P.key; u.uComp.value = P.comp;
      if (frozen) {
        // 首次冻结：把这一帧的最终合成结果存入 rtOut，再贴到屏幕；后续帧直接贴 rtOut
        if (!rtOut || rtOut.width !== w || rtOut.height !== h) {
          if (rtOut) rtOut.dispose();
          rtOut = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false });
          rtOut.texture.minFilter = rtOut.texture.magFilter = THREE.LinearFilter; rtOut.texture.generateMipmaps = false;
        }
        pass(fin, rtOut); blit.uniforms.tex.value = rtOut.texture; pass(blit, null); outReady = true;
      } else { renderer.setRenderTarget(null); renderer.autoClear = true; pass(fin, null); }
      if (guard >= 0) {
        if ((guard % 12) === 11) { if (sampledBlack()) { if (++blackRun >= 4) goDirect(scene); } else blackRun = 0; }
        if (++guard > 300) guard = -1;
      }
    }
    // 快照读回后判断是否为“失败帧”：纯黑，或整张只剩渲染器的清屏色（没有任何场景像素）。
    function badShot(buf) {
      let lo = 255, hi = 0, sum = 0, n = 0;
      for (let i = 0; i < buf.length; i += 4 * 97) {
        const v = (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
        if (v < lo) lo = v; if (v > hi) hi = v; sum += v; n++;
      }
      return !n || sum / n < 2 || hi - lo < 2;
    }
    // 直出模式下没有离屏 HDR 目标可用，直接把场景按 ACES 渲染到屏幕再读回像素（海报仍保持正确对比度）
    function snapshotFB(scene, camera, pw, ph, exposure) {
      const glc = renderer.getContext(), pr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
      const dw = Math.max(2, glc.drawingBufferWidth || Math.round(pw * pr)), dh = Math.max(2, glc.drawingBufferHeight || Math.round(ph * pr));
      let vw = Math.round(pw * pr), vh = Math.round(ph * pr); const k2 = Math.min(1, dw / vw, dh / vh); vw = Math.max(2, Math.round(vw * k2)); vh = Math.max(2, Math.round(vh * k2));
      const prevExp = renderer.toneMappingExposure, cv = Platform.createCanvas(pw, ph), g = cv.getContext('2d');
      renderer.setRenderTarget(null); renderer.setViewport(0, 0, vw / pr, vh / pr); renderer.setScissor(0, 0, vw / pr, vh / pr); renderer.setScissorTest(true);
      renderer.autoClear = true; renderer.toneMappingExposure = exposure; renderer.clear(); renderer.render(scene, camera);
      let ok = false;
      try {
        const buf = new Uint8Array(vw * vh * 4); glc.readPixels(0, 0, vw, vh, glc.RGBA, glc.UNSIGNED_BYTE, buf);
        // 读回失败（纯黑 / 只剩清屏色）时返回 null，让调用方兜底，别缓存坏图
        if (!badShot(buf)) {
          const tmp = Platform.createCanvas(vw, vh), tg = tmp.getContext('2d'), img = tg.createImageData(vw, vh);
          for (let y = 0; y < vh; y++) img.data.set(buf.subarray((vh - 1 - y) * vw * 4, (vh - y) * vw * 4), y * vw * 4);
          for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
          tg.putImageData(img, 0, 0); g.drawImage(tmp, 0, 0, pw, ph); ok = true;
        }
      } catch (e) { }
      renderer.setScissorTest(false); renderer.setViewport(0, 0, dw / pr, dh / pr); renderer.toneMappingExposure = prevExp; renderer.setRenderTarget(null); renderer.clear();
      return ok ? cv : null;
    }
    // render a scene once to a canvas with the same grade (used for menu poster art)
    function snapshot(scene, camera, pw, ph, exposure = 1) {
      if (direct) return snapshotFB(scene, camera, pw, ph, exposure);
      // 海报是另一台相机、另一张 8bit 目标：深度拷贝对不上，直接把水面退回不透明再渲染
      const dk = typeof Gfx !== 'undefined' ? Gfx.U.uDepthK.value : 0; if (typeof Gfx !== 'undefined') Gfx.U.uDepthK.value = 0;
      // 只做一次普通 8bit 渲染再直接读回（和鱼/道具缩略图同一条已验证路径）。
      // 不再借道后处理管线：部分机型/开发者工具在运行期二次绑定离屏目标时会把结果读成全黑。
      const rt = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.UnsignedByteType, depthBuffer: true });
      rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter; rt.texture.generateMipmaps = false;
      const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(rt); renderer.autoClear = true; renderer.clear(); renderer.render(scene, camera);
      renderer.toneMapping = tm;
      const buf = new Uint8Array(pw * ph * 4);
      let ok = false;
      try { renderer.readRenderTargetPixels(rt, 0, 0, pw, ph, buf); ok = true; } catch (e) { }
      renderer.setRenderTarget(null); rt.dispose();
      if (typeof Gfx !== 'undefined') Gfx.U.uDepthK.value = dk;
      if (!ok) return null;
      if (badShot(buf)) return null;
      // 与后处理 fin 一致：曝光 → ACES → gamma，用 LUT 避免逐像素做 pow
      const lut = new Uint8Array(256);
      for (let i = 0; i < 256; i++) { let v = i / 255 * exposure; v = Math.min(1, v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14)); lut[i] = Math.round(Math.pow(v, 1 / 2.2) * 255); }
      const cv = Platform.createCanvas(pw, ph), g = cv.getContext('2d'), img = g.createImageData(pw, ph);
      for (let y = 0; y < ph; y++) {
        const src = (ph - 1 - y) * pw * 4, dst = y * pw * 4;
        for (let x = 0; x < pw * 4; x += 4) { img.data[dst + x] = lut[buf[src + x]]; img.data[dst + x + 1] = lut[buf[src + x + 1]]; img.data[dst + x + 2] = lut[buf[src + x + 2]]; img.data[dst + x + 3] = 255; }
      }
      g.putImageData(img, 0, 0);
      return cv;
    }
    // 加载页专用：多渲染几帧并当场做黑屏检测，让“直出降级/关闭后处理”这类一次性切换发生在加载页背后
    function warm(scene, camera, t) {
      for (let i = 0; i < 5; i++) {
        render(scene, camera, t + i * .016);
        if (!direct && guard >= 0 && sampledBlack()) { if (++blackRun >= 4) { goDirect(scene); break; } } else blackRun = 0;
      }
      renderer.setRenderTarget(null);
    }
    return { P, resize, render, snapshot, warm, applyQ, degrade };
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Post = Post;
