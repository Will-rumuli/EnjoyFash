'use strict';
// post.js — HDR pipeline: scene → half-float MSAA target → bloom (1/4 res) + optional full-frame blur (modal backdrop)
// → ACES filmic tone-map, grade, vignette, film grain → screen. Works on WebGL2 (WeChat supports it) and falls back to no-MSAA.
const Post = (() => {
  function create(renderer) {
    const quadGeo = new THREE.PlaneGeometry(2, 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), quad = new THREE.Mesh(quadGeo); quad.frustumCulled = false; sc.add(quad);
    const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
    const mk = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
    const bright = mk(`uniform sampler2D tex; uniform float th; varying vec2 vUv; void main(){ vec3 c = texture2D(tex, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th + 2.2, l), 1.); }`, { tex: { value: null }, th: { value: 1.5 } });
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
    const mkRT = (ww, hh, ms) => { const t = new THREE.WebGLRenderTarget(ww, hh, { type: THREE.HalfFloatType, samples: ms || 0, depthBuffer: !!ms || true }); t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; t.texture.generateMipmaps = false; return t; };
    function resize(pw, ph, ms = 4) {
      w = pw; h = ph; for (const t of [rtS, rtBr, rtFr, ...rtB, ...rtF]) t && t.dispose();
      rtS = mkRT(w, h, ms); const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2); rtB = [mkRT(bw, bh), mkRT(bw, bh)]; rtBr = mkRT(bw, bh); const fw = Math.max(2, w >> 3), fh = Math.max(2, h >> 3); rtF = [mkRT(fw, fh), mkRT(fw, fh)]; rtFr = mkRT(fw, fh); fin.uniforms.uRes.value.set(w, h);
    }
    const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(sc, cam); };
    function blurChain(srcTex, rts, passes) {
      let src = srcTex; for (let i = 0; i < passes; i++) { blur.uniforms.tex.value = src; blur.uniforms.dir.value.set(1 / rts[0].width, 0); pass(blur, rts[0]); blur.uniforms.tex.value = rts[0].texture; blur.uniforms.dir.value.set(0, 1 / rts[0].height); pass(blur, rts[1]); src = rts[1].texture; } return src;
    }
    function render(scene, camera, t) {
      renderer.setRenderTarget(rtS); renderer.autoClear = true; renderer.clear(); renderer.render(scene, camera);
      let bloomTex = rtB[1].texture;
      if (P.bloom > 0) { bright.uniforms.tex.value = rtS.texture; bright.uniforms.th.value = P.threshold; pass(bright, rtBr); bloomTex = blurChain(rtBr.texture, rtB, 2); }
      let blurTex = rtF[1].texture; if (P.blur > .01) { bright.uniforms.th.value = -1; bright.uniforms.tex.value = rtS.texture; pass(bright, rtFr); blurTex = blurChain(rtFr.texture, rtF, 2); bright.uniforms.th.value = P.threshold; }
      const u = fin.uniforms; u.tScene.value = rtS.texture; u.tBloom.value = bloomTex; u.tBlur.value = blurTex; u.uExp.value = P.exposure; u.uBloom.value = P.bloom * .55; u.uBlurK.value = P.blur; u.uVig.value = P.vignette; u.uSat.value = P.sat; u.uFade.value = P.fade; u.uTime.value = (t * 37) % 100;
      renderer.setRenderTarget(null); renderer.autoClear = true; pass(fin, null);
    }
    // render a scene once to a canvas with the same grade (used for menu poster art)
    function snapshot(scene, camera, pw, ph, exposure = 1) {
      const rs = mkRT(pw, ph, 4), out = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.UnsignedByteType }), u = fin.uniforms;
      renderer.setRenderTarget(rs); renderer.autoClear = true; renderer.clear(); renderer.render(scene, camera);
      const prev = [u.tScene.value, u.uExp.value, u.uBloom.value, u.uBlurK.value, u.uGrain.value, u.uRes.value.clone()];
      u.tScene.value = rs.texture; u.tBloom.value = rs.texture; u.tBlur.value = rs.texture; u.uExp.value = exposure; u.uBloom.value = 0; u.uBlurK.value = 0; u.uGrain.value = 0; u.uRes.value.set(pw, ph);
      pass(fin, out); u.uGrain.value = prev[4]; u.uRes.value.copy(prev[5]);
      const buf = new Uint8Array(pw * ph * 4); renderer.readRenderTargetPixels(out, 0, 0, pw, ph, buf); renderer.setRenderTarget(null);
      const cv = Platform.createCanvas(pw, ph), g = cv.getContext('2d'), img = g.createImageData(pw, ph); for (let y = 0; y < ph; y++) img.data.set(buf.subarray((ph - 1 - y) * pw * 4, (ph - y) * pw * 4), y * pw * 4);
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255; g.putImageData(img, 0, 0); rs.dispose(); out.dispose(); return cv;
    }
    return { P, resize, render, snapshot };
  }
  return { create };
})();
