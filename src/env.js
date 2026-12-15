'use strict';
// env.js — time of day + weather controller. One call moves a whole scene (sky, water, sun, hemisphere light, fog, reflections)
// through dawn → noon → dusk and clear → overcast → rain → storm → fog. Everything is derived from math, nothing is authored per time.
const Env = (() => {
  const C = (r, g, b) => new THREE.Color(r, g, b), sm = PG.sm, lerp = PG.lerp;
  // key colours at tod 0 (dawn), .5 (noon), 1 (dusk)：整体提亮，白天是通透的浅蓝天空
  const HOR = [C(1.0, .82, .62), C(.55, .82, 1.0), C(1.0, .68, .42)], ZEN = [C(.32, .56, .86), C(.16, .52, .92), C(.28, .42, .72)], SUN = [C(1, .82, .60), C(1, .96, .88), C(1, .62, .36)];
  const GREY_H = C(.72, .80, .86), GREY_Z = C(.46, .56, .66);
  function key(arr, t, out) { if (t < .5) out.copy(arr[0]).lerp(arr[1], sm(0, 1, t * 2)); else out.copy(arr[1]).lerp(arr[2], sm(0, 1, (t - .5) * 2)); return out; }
  const NAMES = ['清晨', '正午', '傍晚'];

  // bind: { sky, waters:[], sun, hemi, scene, renderer, palette:{shallow,deep} }
  function bind(o) {
    const hor = new THREE.Color(), zen = new THREE.Color(), sunC = new THREE.Color(), sunDir = new THREE.Vector3(), st = { tod: .5, storm: 0, fog: 0, light: 1, expo: 1, lastEnv: -9, lastKey: 0 };
    const targets = [o.sky.mesh.material, ...o.waters.map(w => w.mesh.material)];
    let pm = null, envRT = null; if (o.renderer) pm = new THREE.PMREMGenerator(o.renderer);
    function refresh() { if (!pm) return; try { const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), typeof Atmo !== 'undefined' ? Atmo.envMat(o.sky.mesh.material) : o.sky.mesh.material)); const rt = pm.fromScene(es, 0, .1, 100); if (envRT) envRT.dispose(); envRT = rt; o.scene.environment = rt.texture;
      // 水面反射直接采样这张 PMREM（云也在里面）；没有 PMREM 的环境（无 renderer）把水面退回解析天空
      for (const w of o.waters) if (w.setEnv) w.setEnv(rt.texture); } catch (e) { pm = null; o.scene.environment = null; for (const w of o.waters) if (w.setEnv) w.setEnv(null); } }
    function set(tod, storm, fog, now) {
      st.tod = tod; st.storm = storm; st.fog = fog || 0; const th = tod * Math.PI;
      sunDir.set(Math.cos(th) * .8, .05 + Math.sin(th) * .24, -.85).normalize();
      key(HOR, tod, hor); key(ZEN, tod, zen); key(SUN, tod, sunC);
      const el = Math.min(.5, sunDir.y * 2), light = Math.min(1, .3 + el * 1.25) * (1 - .55 * storm);
      hor.lerp(GREY_H.clone().multiplyScalar(.5 + .8 * light), Math.min(1, storm * .95 + st.fog * .55)); zen.lerp(GREY_Z.clone().multiplyScalar(.6 + .8 * light), storm * .95);
      for (const m of targets) { const u = m.uniforms; u.uSun.value.copy(sunDir); u.uHor.value.copy(hor); u.uZen.value.copy(zen); u.uSunC.value.copy(sunC); u.uStorm.value = storm; if (u.uLight) u.uLight.value = light; if (u.uFogD) u.uFogD.value = (o.fogBase || .0022) + st.fog * .012; }
      if (typeof Atmo !== 'undefined') Atmo.sun(sunDir, sunC);   // 广播给高度雾内散射与后处理的光晕
      if (o.sun) { o.sun.color.copy(sunC); o.sun.intensity = 3.0 * Math.min(1, .2 + el * 1.7) * (1 - .84 * storm) * (1 - .35 * st.fog); o.sun.position.copy(sunDir).multiplyScalar(100).add(o.sun.target ? o.sun.target.position : new THREE.Vector3()); }
      if (o.hemi) { o.hemi.color.copy(zen).lerp(hor, .5).multiplyScalar(1.5).addScalar(.08); o.hemi.groundColor.setRGB(.30, .34, .30).multiplyScalar(.6 + light * .6); o.hemi.intensity = (.45 + .6 * light) * (1 - .15 * storm); }
      if (o.scene) { const f = o.scene.fog; const fc = hor.clone().multiplyScalar(.92); if (f && f.isFogExp2) { f.color.copy(fc); f.density = (o.fogDen || .0010) + st.fog * .010 + storm * .0014; } else o.scene.fog = new THREE.FogExp2(fc, .0012); if (o.scene.environment) o.scene.environmentIntensity = (.25 + .6 * light) * (1 - .3 * storm); }
      st.light = light; st.expo = 1.0 + (1 - Math.min(1, el * 1.6)) * .12 - storm * .04;
      const k = tod * 8 + storm * 5 + st.fog * 3; if (now !== undefined && (Math.abs(k - st.lastKey) > .55 && now - st.lastEnv > 6 || st.lastEnv < 0)) { st.lastKey = k; st.lastEnv = now; refresh(); }
      return st;
    }
    return { set, refresh, st, hor, zen, sunC, sunDir };
  }
  return { bind, NAMES };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Env = Env;
