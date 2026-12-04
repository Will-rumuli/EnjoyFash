﻿'use strict';
// post.js — HDR pipeline: scene → half-float MSAA target → bloom (1/4 res) + optional full-frame blur (modal backdrop)
// → ACES filmic tone-map, grade, vignette, film grain → screen. Works on WebGL2 (WeChat supports it) and falls back to no-MSAA.
const Post = (() => {
  function create(renderer) {
    const quadGeo = new THREE.PlaneGeometry(2, 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), quad = new THREE.Mesh(quadGeo); quad.frustumCulled = false; sc.add(quad);
    const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
    const mk = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
    const bright = mk(`uniform sampler2D tex; uniform float th, thw; varying vec2 vUv; void main(){ vec3 c = texture2D(tex, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th + thw, l), 1.); }`, { tex: { value: null }, th: { value: 1.5 }, thw: { value: 2.2 } });
    const blur = mk(`uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 s = texture2D(tex, vUv).rgb * .227; vec2 d1 = dir * 1.3846, d2 = dir * 3.2308;
      s += (texture2D(tex, vUv + d1).rgb + texture2D(tex, vUv - d1).rgb) * .3162 + (texture2D(tex, vUv + d2).rgb + texture2D(tex, vUv - d2).rgb) * .0703; gl_FragColor = vec4(s, 1.); }`, { tex: { value: null }, dir: { value: new THREE.Vector2() } });
    const fin = mk(`uniform sampler2D tScene, tBloom, tBlur; uniform float uExp, uBloom, uBlurK, uVig, uTime, uGrain, uSat, uFade; uniform vec2 uRes; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      void main(){ vec2 uv = vUv, c = uv - .5; float r2 = dot(c, c);
        vec3 col = vec3(texture2D(tScene, uv + c * r2 * .0015).r, texture2D(tScene, uv).g, texture2D(tScene, uv - c * r2 * .0015).b);     // faint lateral chromatic aberration
        col += texture2D(tBloom, uv).rgb * uBloom;
        col = mix(col, texture2D(tBlur, uv).rgb * .55, uBlurK);
        col = aces(col * uExp);
        float l = dot(col, vec3(.2126, .7152, .0722)); col = mix(vec3(l), col, uSat * .93);
        col = pow(col, vec3(1. / 2.2)); col = (col - .5) * .94 + .5 + .012;          // soft film contrast: lifted blacks, relaxed highlights
        col *= 1. - uVig * smoothstep(.18, .75, r2 * 1.6);
        float n = fract(sin(dot(uv * uRes + uTime, vec2(12.9898, 78.233))) * 43758.5453); col += (n - .5) * uGrain;
        gl_FragColor = vec4(col * uFade, 1.); }`,
    { tScene: { value: null }, tBloom: { value: null }, tBlur: { value: null }, uExp: { value: 1 }, uBloom: { value: .35 }, uBlurK: { value: 0 }, uVig: { value: .35 }, uTime: { value: 0 }, uGrain: { value: .018 }, uSat: { value: 1 }, uFade: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) } });
    const P = { exposure: 1, bloom: .35, blur: 0, vignette: .35, sat: 1, fade: 1, threshold: 1.5 };
    let rtS = null, rtB = [], rtF = [], rtBr = null, rtFr = null, w = 1, h = 1;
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
    let direct = false, guard = deviceSafe ? 0 : -1, blackRun = 0, needTM = false;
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
    const mkRT = (ww, hh, ms) => { const t = new THREE.WebGLRenderTarget(ww, hh, { type: hdrType, samples: Math.min(ms || 0, msMax), depthBuffer: true }); t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; t.texture.generateMipmaps = false; return t; };
    const fboOK = (rt) => {
      try { renderer.setRenderTarget(rt); const ok = !gl.checkFramebufferStatus || gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); return ok; } catch (e) { return false; }
    };
    function resize(pw, ph, ms = 4, force) {
      if (!force && pw === w && ph === h && ms === msCur) { return; }
      w = pw; h = ph; msCur = ms; if (direct) return; for (const t of [rtS, rtBr, rtFr, ...rtB, ...rtF]) t && t.dispose();
      let sw = w, sh = h;
      rtS = mkRT(sw, sh, ms);
      // 小尺寸探测可能通过、全尺寸才失败（显存/驱动限制）：先试半分辨率 HDR，最终再退回 8bit 直出
      if (hdrType === THREE.HalfFloatType && !fboOK(rtS)) {
        rtS.dispose();
        sw = Math.max(2, w >> 1); sh = Math.max(2, h >> 1); rtS = mkRT(sw, sh, 0);
        if (!fboOK(rtS)) {
          hdrType = THREE.UnsignedByteType; P.threshold = .82; bright.uniforms.thw.value = .5; P.hdr = false;
          direct = true; P.direct = true; needTM = true; guard = -1;
          try { renderer.toneMapping = THREE.ACESFilmicToneMapping; } catch (e) { }
          console.log('[Post] 半浮点目标不可用，已切换 ACES 直出');
          return;
        }
      }
      fin.uniforms.uRes.value.set(w, h);
      const bw = Math.max(2, sw >> 2), bh = Math.max(2, sh >> 2); rtB = [mkRT(bw, bh), mkRT(bw, bh)]; rtBr = mkRT(bw, bh); const fw = Math.max(2, sw >> 3), fh = Math.max(2, sh >> 3); rtF = [mkRT(fw, fh), mkRT(fw, fh)]; rtFr = mkRT(fw, fh);
    }
    const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(sc, cam); };
    function blurChain(srcTex, rts, passes) {
      let src = srcTex; for (let i = 0; i < passes; i++) { blur.uniforms.tex.value = src; blur.uniforms.dir.value.set(1 / rts[0].width, 0); pass(blur, rts[0]); blur.uniforms.tex.value = rts[0].texture; blur.uniforms.dir.value.set(0, 1 / rts[0].height); pass(blur, rts[1]); src = rts[1].texture; } return src;
    }
    function render(scene, camera, t) {
      if (direct) {
        if (needTM && scene && scene.traverse) { needTM = false; scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); }); }
        try { renderer.toneMappingExposure = P.exposure; } catch (e) { }
        renderer.setRenderTarget(null); renderer.autoClear = true; renderer.clear(); renderer.render(scene, camera);
        return;
      }
      if (rebuild >= 0) { const m = rebuild; rebuild = -1; hdrType = THREE.UnsignedByteType; msMax = 0; P.threshold = .82; bright.uniforms.thw.value = .5; P.hdr = false; resize(w, h, m, true); }
      if (!probedGL && gl.getError) { while (gl.getError() !== gl.NO_ERROR) { } }
      renderer.setRenderTarget(rtS); renderer.autoClear = true; renderer.clear(); renderer.render(scene, camera);
      if (!probedGL && ++frames >= 2) {
        probedGL = true;
        if (gl.getError && gl.getError() === 1286 && hdrType === THREE.HalfFloatType) rebuild = 0;  // INVALID_FRAMEBUFFER_OPERATION → 下一帧整体降级
      }
      let bloomTex = rtB[1].texture;
      if (P.bloom > 0) { bright.uniforms.tex.value = rtS.texture; bright.uniforms.th.value = P.threshold; pass(bright, rtBr); bloomTex = blurChain(rtBr.texture, rtB, 2); }
      let blurTex = rtF[1].texture; if (P.blur > .01) { bright.uniforms.th.value = -1; bright.uniforms.tex.value = rtS.texture; pass(bright, rtFr); blurTex = blurChain(rtFr.texture, rtF, 2); bright.uniforms.th.value = P.threshold; }
      const u = fin.uniforms; u.tScene.value = rtS.texture; u.tBloom.value = bloomTex; u.tBlur.value = blurTex; u.uExp.value = P.exposure; u.uBloom.value = P.bloom * .55; u.uBlurK.value = P.blur; u.uVig.value = P.vignette; u.uSat.value = P.sat; u.uFade.value = P.fade; u.uTime.value = (t * 37) % 100;
      renderer.setRenderTarget(null); renderer.autoClear = true; pass(fin, null);
      if (guard >= 0) {
        if ((guard % 12) === 11) { if (sampledBlack()) { if (++blackRun >= 4) goDirect(scene); } else blackRun = 0; }
        if (++guard > 180) guard = -1;
      }
    }
    // 直出模式下没有离屏 HDR 目标可用，直接把场景按 ACES 渲染到屏幕再读回像素（海报仍保持正确对比度）
    function snapshotFB(scene, camera, pw, ph, exposure) {
      const glc = renderer.getContext(), pr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
      const dw = Math.max(2, glc.drawingBufferWidth || Math.round(pw * pr)), dh = Math.max(2, glc.drawingBufferHeight || Math.round(ph * pr));
      let vw = Math.round(pw * pr), vh = Math.round(ph * pr); const k2 = Math.min(1, dw / vw, dh / vh); vw = Math.max(2, Math.round(vw * k2)); vh = Math.max(2, Math.round(vh * k2));
      const prevExp = renderer.toneMappingExposure, cv = Platform.createCanvas(pw, ph), g = cv.getContext('2d');
      renderer.setRenderTarget(null); renderer.setViewport(0, 0, vw / pr, vh / pr); renderer.setScissor(0, 0, vw / pr, vh / pr); renderer.setScissorTest(true);
      renderer.autoClear = true; renderer.toneMappingExposure = exposure; renderer.clear(); renderer.render(scene, camera);
      try {
        const buf = new Uint8Array(vw * vh * 4); glc.readPixels(0, 0, vw, vh, glc.RGBA, glc.UNSIGNED_BYTE, buf);
        const tmp = Platform.createCanvas(vw, vh), tg = tmp.getContext('2d'), img = tg.createImageData(vw, vh);
        for (let y = 0; y < vh; y++) img.data.set(buf.subarray((vh - 1 - y) * vw * 4, (vh - y) * vw * 4), y * vw * 4);
        for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
        tg.putImageData(img, 0, 0); g.drawImage(tmp, 0, 0, pw, ph);
      } catch (e) { g.fillStyle = '#12324c'; g.fillRect(0, 0, pw, ph); }
      renderer.setScissorTest(false); renderer.setViewport(0, 0, dw / pr, dh / pr); renderer.toneMappingExposure = prevExp; renderer.setRenderTarget(null); renderer.clear();
      return cv;
    }
    // render a scene once to a canvas with the same grade (used for menu poster art)
    function snapshot(scene, camera, pw, ph, exposure = 1) {
      if (direct) return snapshotFB(scene, camera, pw, ph, exposure);
      // 海报快照绝不使用 MSAA/半浮点目标：真机上这类 FBO 常不可用，会导致卡片整块发黑
      const rs = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.UnsignedByteType, depthBuffer: true }), out = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.UnsignedByteType }), u = fin.uniforms;
      rs.texture.minFilter = rs.texture.magFilter = THREE.LinearFilter; rs.texture.generateMipmaps = false;
      const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(rs); renderer.autoClear = true; renderer.clear(); renderer.render(scene, camera);
      renderer.toneMapping = tm;
      const prev = [u.tScene.value, u.uExp.value, u.uBloom.value, u.uBlurK.value, u.uGrain.value, u.uRes.value.clone()];
      u.tScene.value = rs.texture; u.tBloom.value = rs.texture; u.tBlur.value = rs.texture; u.uExp.value = exposure; u.uBloom.value = 0; u.uBlurK.value = 0; u.uGrain.value = 0; u.uRes.value.set(pw, ph);
      pass(fin, out); u.uGrain.value = prev[4]; u.uRes.value.copy(prev[5]);
      const buf = new Uint8Array(pw * ph * 4); renderer.readRenderTargetPixels(out, 0, 0, pw, ph, buf); renderer.setRenderTarget(null);
      const cv = Platform.createCanvas(pw, ph), g = cv.getContext('2d'), img = g.createImageData(pw, ph); for (let y = 0; y < ph; y++) img.data.set(buf.subarray((ph - 1 - y) * pw * 4, (ph - y) * pw * 4), y * pw * 4);
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255; g.putImageData(img, 0, 0); rs.dispose(); out.dispose(); return cv;
    }
    // 加载页专用：多渲染几帧并当场做黑屏检测，让“直出降级/关闭后处理”这类一次性切换发生在加载页背后
    function warm(scene, camera, t) {
      for (let i = 0; i < 5; i++) {
        render(scene, camera, t + i * .016);
        if (!direct && guard >= 0 && sampledBlack()) { if (++blackRun >= 4) { goDirect(scene); break; } } else blackRun = 0;
      }
      renderer.setRenderTarget(null);
    }
    return { P, resize, render, snapshot, warm };
  }
  return { create };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Post = Post;
