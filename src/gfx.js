'use strict';
// gfx.js — shared graphics helpers used by every scene: quality tiers, render stats, procedural texture factory,
// height→normal conversion, onBeforeCompile patching, and the uniform objects shared by all patched materials.
// Loaded right after procgen.js so scenes / post / env can rely on it; never touches addons (mini-games cannot import them).
const Gfx = (() => {
  const NAMES = ['低', '中', '高'];
  const clampQ = v => { const n = Math.round(Number(v)); return isFinite(n) ? Math.max(0, Math.min(2, n)) : 1; };
  let q = 1; const subs = [];
  // 档位存在存档里（设备级偏好），但 gfx.js 在 save.js 之前加载，所以一律惰性读取；存档不可用时退回内存里的值
  const read = () => { try { if (typeof Save !== 'undefined' && Save.d && Save.d.gq !== undefined && Save.d.gq !== null) q = clampQ(Save.d.gq); } catch (e) { } return q; };
  const G = {
    // 画质档位：0 低 / 1 中 / 2 高。任何「按档位取参数」的地方都走 G.f(lo, mid, hi)，不要各写一份 if
    q: () => read(),
    name: () => NAMES[read()],
    f: (lo, mid, hi) => { const k = read(); return k <= 0 ? lo : k === 1 ? mid : hi; },
    at: v => read() >= v,   // 档位是否不低于 v（用于开关某个环节）
    setQ(n) { q = clampQ(n); try { if (typeof Save !== 'undefined' && Save.d) { Save.d.gq = q; if (Save.commit) Save.commit(); } } catch (e) { } subs.forEach(f => { try { f(q); } catch (e) { } }); return q; },
    onQ(f) { subs.push(f); },
    // 所有打过补丁的材质共用同一组 uniform：太阳方向/颜色/时间只在这里更新一次，天空、雾、粒子、水面自然同步
    U: { uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uTime: { value: 0 }, uAmb: { value: new THREE.Color(.3, .4, .5) }, uFogD: { value: .001 },
      // 上一帧的线性视空间深度（米）+ 开关 + 渲染目标尺寸：水面软岸 / 浅水透明、软粒子都读它，由 post.js 每帧写入
      tDepth: { value: null }, uDepthK: { value: 0 }, uScr: { value: new THREE.Vector2(1, 1) } },

    // ---- 渲染统计：autoReset 关掉后 calls/triangles 会跨 pass 累加，每帧末调 G.frame() 归零 ----
    attach(r) { G._r = r; G._info = r.info; r.info.autoReset = false; },
    // 每帧末调用：先把这一帧（含后处理与 UI 所有 pass）的累计值存下来再归零，这样 stat() 任何时刻读到的都是完整一帧
    frame() { const i = G._info; if (!i) return; G._last = { calls: i.render.calls, tris: i.render.triangles }; i.reset(); },
    stat() { const i = G._info; if (!i) return null; const l = G._last || { calls: 0, tris: 0 }; return { calls: l.calls, tris: l.tris, programs: i.programs ? i.programs.length : 0, geos: i.memory.geometries, texs: i.memory.textures }; },
    // 性能归因：按名字正则隐藏一组物体（传 null 恢复），用于「逐组隐藏测帧耗时」
    hide(scene, re, off) {
      if (!scene || !scene.traverse) return 0; let n = 0;
      scene.traverse(o => { if (!o.name) return; if (!re || re.test(o.name)) { if (off === undefined ? !o.visible : !off) { o.visible = false; n++; } else o.visible = true; } });
      return n;
    },

    // ---- 程序贴图工厂：统一 colorSpace / wrap / 各向异性，避免每个文件各写一份 canvasTex ----
    tex(w, h, fn, o) {
      o = o || {};
      const cv = Platform.createCanvas(w, h), g = cv.getContext('2d'); fn(g, w, h);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
      t.anisotropy = o.aniso || 8;
      if (o.nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
      return t;
    },
    // 灰度高度图 → 切线空间法线图（Sobel 中心差分）。canvas 的 y 向下而纹理的 v 向上（flipY），所以 G 通道取 +dy。
    // 返回的是 canvas，方便再包成纹理或直接 drawImage；src 需要是可读像素的 canvas。
    heightToNormal(src, strength, wrap) {
      const w = src.width, h = src.height, sd = src.getContext('2d').getImageData(0, 0, w, h).data, k = strength === undefined ? 2 : strength;
      const cv = Platform.createCanvas(w, h), g = cv.getContext('2d'), out = g.createImageData(w, h), od = out.data;
      const H = wrap === false ? (x, y) => sd[(Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4] / 255
        : (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
        od[i] = (-dx * l * .5 + .5) * 255; od[i + 1] = (dy * l * .5 + .5) * 255; od[i + 2] = (l * .5 + .5) * 255; od[i + 3] = 255;
      }
      g.putImageData(out, 0, 0); return cv;
    },
    // 法线贴图纹理（NoColorSpace + repeat），heightToNormal 的便捷封装
    normalTex(src, strength, repeat) {
      const t = new THREE.CanvasTexture(G.heightToNormal(src, strength));
      t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
      if (repeat) t.repeat.set(repeat[0], repeat[1]);
      return t;
    },

    // ---- 统一的 onBeforeCompile 包装：可叠加多段补丁，并保证 program 缓存键跟着变（否则同材质不同补丁会串） ----
    patch(mat, key, fn) {
      const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
      mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r); fn(sh, r); };
      mat.customProgramCacheKey = () => prevKey + '|' + key;
      mat.needsUpdate = true;
      return mat;
    },
    // 着色器里插入/替换片段的小工具（#include 整段替换用 THREE.ShaderChunk 的改写版本）
    rep(sh, find, to) { if (sh.fragmentShader.indexOf(find) < 0) console.warn('[Gfx] patch miss:', find); sh.fragmentShader = sh.fragmentShader.replace(find, to); },
    repV(sh, find, to) { if (sh.vertexShader.indexOf(find) < 0) console.warn('[Gfx] patch miss(v):', find); sh.vertexShader = sh.vertexShader.replace(find, to); },

    // ---- 高度场阴影：地形高度图打成半浮点纹理（顶点着色器朝太阳方向步进 10 次求遮挡，结果只压直射光）----
    // 实时阴影贴图只覆盖相机附近 ±14m，河谷与远山的大尺度自阴影靠这个补；太阳方向一变立刻跟着变，不用重新烘焙
    // 高度必须放在可线性插值的单通道里：16bit 拆成 RG 两个 8bit 通道会被双线性插值搅坏（低字节回绕），所以用半浮点，
    // 半浮点不可线性采样时退回 8bit 单通道（精度 1/255，但插值正确）
    // 树木材质是全局缓存、跨钓场复用的，所以它们的高度场走「当前场景」这一份共享 uniform（hf === true），换场景时调 setHf 切换
    HF: { uHf: { value: null }, uHfR: { value: new THREE.Vector4() }, uHfO: { value: new THREE.Vector2() }, uHfY: { value: new THREE.Vector2(0, 1) }, uHfK: { value: 0 } },
    setHf(hf) { const u = hf && hf.u; if (u) { G.HF.uHf.value = hf.tex; G.HF.uHfR.value.copy(u.uHfR.value); G.HF.uHfO.value.copy(u.uHfO.value); G.HF.uHfY.value.copy(u.uHfY.value); G.HF.uHfK.value = 1; } else G.HF.uHfK.value = 0; return hf; },
    hfTex(hs, nx, nz, x0, x1, z0, z1) {
      let lo = 1e9, hi = -1e9; for (let i = 0; i < hs.length; i++) { if (hs[i] < lo) lo = hs[i]; if (hs[i] > hi) hi = hs[i]; }
      const w = nx + 1, h = nz + 1, r = G._r, half = !!r && (r.capabilities.isWebGL2 || r.extensions.has('OES_texture_half_float_linear')), Y = half ? new THREE.Vector2(0, 1) : new THREE.Vector2(lo, hi - lo);
      let t;
      if (half) { const d = new Uint16Array(w * h * 4), one = THREE.DataUtils.toHalfFloat(1); for (let i = 0; i < w * h; i++) { const v = THREE.DataUtils.toHalfFloat(hs[i]); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = one; } t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); }
      else { const d = new Uint8Array(w * h * 4), k = 255 / Math.max(hi - lo, 1e-3); for (let i = 0; i < w * h; i++) { const v = Math.round((hs[i] - lo) * k); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); }
      t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
      return { tex: t, u: { uHf: { value: t }, uHfR: { value: new THREE.Vector4(x0, z0, nx / (x1 - x0) / w, nz / (z1 - z0) / h) }, uHfO: { value: new THREE.Vector2(.5 / w, .5 / h) }, uHfY: { value: Y }, uHfK: { value: 1 } } };
    },
    hfShadow(mat, hf) {
      const r = G._r;
      if (!hf || !G.at(1) || (r && r.capabilities.maxVertexTextures < 1)) return mat;   // 低档位 / 顶点不能采样贴图的机型不要
      G.patch(mat, 'hf', sh => {
        Object.assign(sh.uniforms, hf === true ? G.HF : hf.u, { uSun: G.U.uSun });
        sh.vertexShader = `uniform sampler2D uHf; uniform vec4 uHfR; uniform vec2 uHfO, uHfY; uniform float uHfK; uniform vec3 uSun; varying float vShade;
          float hfH(vec2 p){ return uHfY.x + texture2D(uHf, (p - uHfR.xy) * uHfR.zw + uHfO).r * uHfY.y; }
          float hfShade(vec3 wp){ if (uHfK < .5) return 1.; vec3 rd = normalize(uSun); if (rd.y < .03) return 1.; float t = .9, occ = 0.;
            for (int i = 0; i < 10; i++) { float d = wp.y + .12 + rd.y * t - hfH(wp.xz + rd.xz * t); occ = max(occ, clamp(1. - d / (t * .22), 0., 1.)); t *= 1.55; }
            return 1. - occ * .92; }
          \n` + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 w4 = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            w4 = instanceMatrix * w4;
          #endif
          vShade = hfShade((modelMatrix * w4).xyz); }`);
        sh.fragmentShader = 'varying float vShade;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= vShade; reflectedLight.directSpecular *= vShade;');
      });
      return mat;
    },

    // ---- 世界空间三平面（反照率 + whiteout 法线混合）：岩石、矿洞岩壁共用；材质本身不挂 map / normalMap，采样全在补丁里 ----
    // 注入点选 normal_fragment_maps：那里才有 view 空间法线 normal，而 diffuseColor 还没被光照读取
    tri(mat, o) {
      const nrm = !!o.nrm && G.at(1), u = { uTA: { value: o.map }, uTN: { value: o.nrm || null }, uTS: { value: o.scale || .5 }, uTDust: { value: o.dust || 0 } };
      G.patch(mat, 'tri' + (nrm ? 1 : 0) + (o.wet ? 1 : 0), sh => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 w4 = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            w4 = instanceMatrix * w4;
          #endif
          vWp = (modelMatrix * w4).xyz; }`);
        sh.fragmentShader = `uniform sampler2D uTA${nrm ? ', uTN' : ''}; uniform float uTS, uTDust; varying vec3 vWp;\n` + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec3 tn = inverseTransformDirection(normal, viewMatrix), tq = pow(abs(tn), vec3(4.)); tq /= (tq.x + tq.y + tq.z);
            vec3 ta = texture2D(uTA, vWp.zy * uTS).rgb * tq.x + texture2D(uTA, vWp.xz * uTS).rgb * tq.y + texture2D(uTA, vWp.xy * uTS).rgb * tq.z;
            diffuseColor.rgb *= mix(ta, vec3(.5, .47, .42), uTDust * smoothstep(.45, .9, tn.y));   // 朝上的面落一层浮尘
            ${o.wet ? `float tw = smoothstep(${(o.wet[0] + o.wet[1]).toFixed(2)}, ${o.wet[0].toFixed(2)}, vWp.y); diffuseColor.rgb *= mix(1., .5, tw); roughnessFactor = mix(roughnessFactor, .22, tw);` : ''}   // wet:[水位, 过渡高度]——贴水的一段岩石又暗又亮（湿的）
            ${nrm ? `vec3 ax = texture2D(uTN, vWp.zy * uTS).xyz * 2. - 1., ay = texture2D(uTN, vWp.xz * uTS).xyz * 2. - 1., az = texture2D(uTN, vWp.xy * uTS).xyz * 2. - 1.;
            ax = vec3(ax.xy + tn.zy, abs(ax.z) * tn.x); ay = vec3(ay.xy + tn.xz, abs(ay.z) * tn.y); az = vec3(az.xy + tn.xy, abs(az.z) * tn.z);
            normal = normalize((viewMatrix * vec4(normalize(ax.zyx * tq.x + ay.xzy * tq.y + az.xyz * tq.z), 0.)).xyz);` : ''} }`);
      });
      return mat;
    },
    // ---- 地形材质：4 层贴图按高度混合（权重来自顶点属性 aW，岩石层走三平面），外加一张俯视细节法线 ----
    // 贴图只给灰度细节与「谁压过谁」的高度，色相仍由顶点色决定，所以各场景原有的配色不用重调
    terrainMat(o) {
      const L = o.layers, two = G.at(2), nrm = !!o.nrm && G.at(1), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough === undefined ? 1 : o.rough });
      const u = { uL0: { value: L[0] }, uL1: { value: L[1] }, uL2: { value: L[2] }, uL3: { value: L[3] }, uLS: { value: new THREE.Vector4(o.scale[0], o.scale[1], o.scale[2], o.scale[3]) }, uLN: { value: o.nrm || null }, uLNS: { value: o.nrmK || .6 } };
      G.patch(m, 'terr' + (two ? 2 : 1) + (nrm ? 1 : 0), sh => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = 'attribute vec4 aW; varying vec4 vTW; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTW = aW; vWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
        sh.fragmentShader = `uniform sampler2D uL0, uL1, uL2, uL3${nrm ? ', uLN' : ''}; uniform vec4 uLS; uniform float uLNS; varying vec4 vTW; varying vec3 vWp;\n` + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec3 tn = inverseTransformDirection(normal, viewMatrix), tq = pow(abs(tn), vec3(4.)); tq /= (tq.x + tq.y + tq.z); vec2 tp = vWp.xz;
            vec3 c0 = texture2D(uL0, tp * uLS.x).rgb, c1 = texture2D(uL1, tp * uLS.y).rgb, c2 = texture2D(uL2, tp * uLS.z).rgb;
            vec3 c3 = texture2D(uL3, tp * uLS.w).rgb * tq.y + texture2D(uL3, vWp.zy * uLS.w).rgb * tq.x + texture2D(uL3, vWp.xy * uLS.w).rgb * tq.z;
            ${two ? 'c0 = mix(c0, texture2D(uL0, tp.yx * uLS.x * .31 + .37).rgb, .45); c1 = mix(c1, texture2D(uL1, tp.yx * uLS.y * .29 + .11).rgb, .45); c2 = mix(c2, texture2D(uL2, tp.yx * uLS.z * .33 + .71).rgb, .45);' : ''}   // 旋转缩放再采一次，打散平铺
            vec4 tH = vTW + vec4(dot(c0, vec3(.3333)), dot(c1, vec3(.3333)), dot(c2, vec3(.3333)), dot(c3, vec3(.3333))) * .6;
            float tmx = max(max(tH.x, tH.y), max(tH.z, tH.w)); vec4 tw = max(tH - tmx + .4, 0.); tw /= (tw.x + tw.y + tw.z + tw.w + 1e-5);
            diffuseColor.rgb *= (c0 * tw.x + c1 * tw.y + c2 * tw.z + c3 * tw.w) * 2.;   // 层贴图按 0.5 亮度烘焙（8bit 精度），这里 ×2 还原
            ${nrm ? 'vec3 dn = texture2D(uLN, tp * uLS.x * 1.7).xyz * 2. - 1.; normal = normalize(normal + (viewMatrix * vec4(dn.x * uLNS, 0., dn.y * uLNS, 0.)).xyz);' : ''} }`);
      });
      return m;
    }
  };
  return G;
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Gfx = Gfx;
