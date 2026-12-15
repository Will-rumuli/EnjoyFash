'use strict';
// atmo.js — shared atmosphere: height fog with sun in-scattering patched straight into three's fog shader chunks
// (every fogged built-in material gets it for free), plus a brightness-clamped sky copy for PMREM so the 24x sun disc
// cannot burn fireflies into the reflection probe.
const Atmo = (() => {
  const U = Gfx.U;
  U.uFogH = { value: new THREE.Vector2(0, .06) };   // (基准高度, 随高度衰减系数)
  let on = false;
  // 改写 fog_* 片段：FOG_EXP2 且 density>=0 走「高度指数雾 + 朝太阳内散射」，density<0 退回原版 exp2（矿井等场景用）
  function patchFog() {
    if (on) return; on = true;
    const C = THREE.ShaderChunk;
    C.fog_pars_vertex = `#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogW;\n#endif`;
    // 世界坐标用「相机位置 + 视图空间向量乘视图矩阵的转置」还原：旋转部分正交，转置即逆，比 inverse() 便宜
    C.fog_vertex = `#ifdef USE_FOG\n vFogDepth = -mvPosition.z;\n vFogW = cameraPosition + mvPosition.xyz * mat3(viewMatrix);\n#endif`;
    C.fog_pars_fragment = `#ifdef USE_FOG
      uniform vec3 fogColor; uniform float fogDensity, fogNear, fogFar; uniform vec3 uSun, uSunC; uniform vec2 uFogH;
      varying float vFogDepth; varying vec3 vFogW;\n#endif`;
    C.fog_fragment = `#ifdef USE_FOG
      #ifdef FOG_EXP2
        if (fogDensity < 0.) { float ff = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, ff); }
        else {
          vec3 rd = vFogW - cameraPosition; float t = length(rd); rd /= max(t, 1e-4);
          // 密度随高度指数衰减，沿视线做解析积分；a 是相机所在高度的密度系数，g 是视线仰角带来的修正
          float kd = uFogH.y * rd.y * t, a = exp(-uFogH.y * max(cameraPosition.y - uFogH.x, -20.));
          float g = abs(kd) > 1e-4 ? (1. - exp(-kd)) / kd : 1., od = fogDensity * a * g * t;
          float ff = 1. - exp(-od * od);     // 保留 exp2 的平方形状：远处才起雾，现有场景的雾量不用重新标定
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uSunC * .5 * pow(max(dot(rd, uSun), 0.), 8.), ff);
        }
      #else
        float ff = smoothstep(fogNear, fogFar, vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, ff);
      #endif
    #endif`;
  }
  // 给一个场景里所有带雾的内置材质注入共享的太阳 / 高度雾 uniform（共享同一个对象引用，env 改了立刻生效）
  const done = new WeakSet();
  function apply(scene) {
    if (!scene || !scene.traverse) return;
    scene.traverse(o => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || m.isShaderMaterial || m.fog === false || done.has(m)) continue;   // 自写着色器自己管雾（uFogD），不碰
        done.add(m);
        Gfx.patch(m, 'atmo', sh => { sh.uniforms.uSun = U.uSun; sh.uniforms.uSunC = U.uSunC; sh.uniforms.uFogH = U.uFogH; });
        m.needsUpdate = true;
      }
    });
  }
  // PMREM 用的天空副本：把最终颜色钳到 6 以内（太阳圆盘在原着色器里是 24 倍亮度，不钳会在反射探针里留下闪点）
  const cache = new WeakMap();
  function envMat(src) {
    let m = cache.get(src);
    if (!m) {
      m = src.clone(); m.depthWrite = false;
      const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
      m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor = vec4(col, 1.);', 'gl_FragColor = vec4(min(col, vec3(6.)), 1.);'); };
      m.customProgramCacheKey = () => prevKey + '|envclamp';
      cache.set(src, m);
    }
    for (const k in src.uniforms) { const v = src.uniforms[k].value, d = m.uniforms[k]; if (!d) continue; if (v && v.copy && d.value && d.value.copy) d.value.copy(v); else d.value = v; }
    return m;
  }
  // 太阳方向 / 颜色广播给所有补丁过的材质与后处理（god rays 也要用）
  function sun(dir, col) { if (dir) U.uSun.value.copy(dir); if (col) U.uSunC.value.copy(col); }
  patchFog();
  return { apply, envMat, sun, U };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Atmo = Atmo;
