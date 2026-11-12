/* The Still Room in 3D: a smoked-glass flacon of glowing amber on a table, one window,
   and the soul as a raymarched volume of vapour. three.js r169 (MIT), own shaders. */
import * as THREE from 'three';
import { EffectComposer } from '../vendor/three/addons/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/addons/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/three/addons/ShaderPass.js';
import { OutputPass } from '../vendor/three/addons/OutputPass.js';

export { THREE };

/* ---------- Flacon geometry (round-shouldered apothecary flacon, lathed) ---------- */
const OUTER = [[0, 0], [0.9, 0], [0.985, 0.035], [1.0, 0.12], [1.0, 1.82], [0.975, 2.02], [0.88, 2.22], [0.68, 2.38], [0.46, 2.49], [0.355, 2.57], [0.325, 2.67], [0.325, 2.93], [0.385, 2.965], [0.405, 3.03], [0.39, 3.095], [0.3, 3.12]];
const INNER = [[0.262, 3.12], [0.262, 2.68], [0.29, 2.56], [0.4, 2.45], [0.63, 2.32], [0.83, 2.17], [0.925, 2.0], [0.94, 1.82], [0.94, 0.22], [0.9, 0.16], [0, 0.15]];
export const MOUTH_Y = 3.12;
export function innerR(y) {
  const pts = INNER.slice().reverse();
  if (y <= pts[0][1]) return pts[0][0];
  for (let i = 1; i < pts.length; i++) {
    if (y <= pts[i][1]) { const a = pts[i - 1], b = pts[i]; const k = (y - a[1]) / (b[1] - a[1] || 1); return a[0] + (b[0] - a[0]) * k; }
  }
  return pts[pts.length - 1][0];
}
function smoothProfile(pts, n) {
  const curve = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1])));
  return curve.getPoints(n);
}

function radialTexture(stops, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(s => gr.addColorStop(s[0], s[1]));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- The soul: raymarched vapour ---------- */
const PLUME_VS = `
varying vec3 vLocal;
void main(){ vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const PLUME_FS = `
precision highp float;
varying vec3 vLocal;
uniform vec3 uCam; uniform float uTime; uniform vec3 uCursor; uniform float uOn; uniform vec2 uLean;
uniform float uCond; uniform float uBreath; uniform float uGain; uniform vec3 uBox;
float hash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z); }
float fbm(vec3 p){ float s = 0.0, a = 0.5; for(int i=0;i<3;i++){ s += a*noise(p); p = p*2.03 + vec3(1.7,9.2,3.1); a *= 0.5; } return s/0.875; }
float H = 4.8;
float density(vec3 p, float t){
  float h = p.y / H;
  float top = mix(1.0, 0.2, uCond);
  float hn = clamp(h/top, 0.0, 1.0);
  vec2 c = vec2(sin(p.y*0.8 - t*0.42)*0.30*h + sin(p.y*2.1 - t*0.85 + 1.3)*0.10*h, cos(p.y*0.7 - t*0.36)*0.18*h);
  c += uLean * h * h * 1.6;
  vec3 dc = p - uCursor;
  float infl = exp(-dot(dc,dc)/0.9) * uOn;
  vec2 q = p.xz - c;
  q += vec2(-dc.z, dc.x) * infl * 0.5 + normalize(dc.xz + 1e-4) * infl * 0.25;
  float r = mix(0.06, 0.66, pow(hn, 0.85)) * mix(1.0, 0.62, uCond);
  float core = exp(-dot(q,q)/(r*r));
  if (core < 0.015 || hn >= 1.0 || h < 0.0) return 0.0;
  vec3 sp = vec3(q.x, p.y - t*0.5, q.y);
  float w = noise(sp*0.7 + vec3(0.0, 0.0, t*0.07));
  float n = fbm(sp*1.45 + w*1.6);
  float fil = 1.0 - smoothstep(0.0, 0.07, abs(n - 0.52));
  float d = core*(0.1 + 1.4*n*n) + core*fil*0.85*(0.35 + hn);
  d *= smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(0.32, 1.0, hn));
  return d;
}
void main(){
  vec3 ro = uCam; vec3 rd = normalize(vLocal - uCam);
  vec3 bmin = vec3(-uBox.x, 0.0, -uBox.z), bmax = vec3(uBox.x, uBox.y, uBox.z);
  vec3 t0 = (bmin - ro)/rd, t1 = (bmax - ro)/rd;
  vec3 tmin = min(t0,t1), tmax = max(t0,t1);
  float tn = max(max(tmin.x,tmin.y),tmin.z), tf = min(min(tmax.x,tmax.y),tmax.z);
  tn = max(tn, 0.0);
  if (tf <= tn) discard;
  const int STEPS = STEP_COUNT;
  float ds = (tf - tn) / float(STEPS);
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453);
  float t = uTime;
  vec3 col = vec3(0.0); float T = 1.0;
  for (int i = 0; i < STEPS; i++){
    float tt = tn + (float(i) + jitter) * ds;
    vec3 p = ro + rd*tt;
    float d = density(p, t);
    if (d > 0.002){
      float h = clamp(p.y / H, 0.0, 1.0);
      vec3 hot = vec3(2.8, 1.45, 0.5);
      vec3 amb = vec3(1.05, 0.5, 0.14);
      vec3 smoke = vec3(0.42, 0.33, 0.22);
      float warm = clamp(exp(-h*1.5) + 0.35*uCond, 0.0, 1.0);
      vec3 e = mix(smoke, amb, warm);
      e = mix(e, hot, smoothstep(0.55, 1.2, d) * exp(-h*3.2));
      float side = clamp(0.5 - p.x*0.35 + p.y*0.05, 0.0, 1.0);
      e += vec3(0.16,0.19,0.21) * side * (1.0 - warm) * 0.5;
      col += T * e * d * ds * 1.9 * uBreath * uGain;
      T *= exp(-d * ds * 1.25);
      if (T < 0.03) break;
    }
  }
  float a = 1.0 - T;
  gl_FragColor = vec4(col, a * 0.85);
}`;

/* ---------- Back wall: one window, a shaft, dust ---------- */
const WALL_FS = `
varying vec2 vUv; uniform float uTime;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 uv = vUv;
  vec3 base = mix(vec3(0.0032,0.0026,0.0021), vec3(0.0055,0.0046,0.0037), uv.y);
  vec2 a = vec2(uv.x*1.9, uv.y);
  float pool = exp(-length((a - vec2(0.42, 0.92))*vec2(1.0,1.5))*3.2);
  vec2 dir = normalize(vec2(0.55,-0.83)); vec2 nrm = vec2(-dir.y, dir.x);
  vec2 r = a - vec2(0.25, 1.05);
  float shaft = smoothstep(0.24, 0.0, abs(dot(r,nrm))) * smoothstep(1.4, 0.1, dot(r,dir)) * step(0.0, dot(r,dir));
  vec3 north = vec3(0.30, 0.36, 0.40);
  vec3 col = base + north * (pool*0.15 + shaft*0.07);
  float warm = exp(-length((a - vec2(1.25, 0.18))*vec2(0.7,1.4))*3.0);
  col += vec3(0.30,0.15,0.04) * warm * 0.06;
  col += (hash(uv*1900.0 + fract(uTime)) - 0.5) * 0.0015;
  gl_FragColor = vec4(col, 1.0);
}`;

/* ---------- Final grade: grain, vignette, a whisper of chromatic aberration ---------- */
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGrain: { value: 0.045 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uGrain; varying vec2 vUv;
    float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d,d);
      vec2 off = d * r2 * 0.010;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + off).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - off).b;
      c *= 1.0 - smoothstep(0.12, 0.75, r2) * 0.55;
      float g = hash(floor(vUv*uRes) + fract(uTime*13.0)*97.0) - 0.5;
      c += g * uGrain * (0.35 + 0.65*(1.0 - dot(c, vec3(0.33))));
      gl_FragColor = vec4(c, 1.0);
    }`
};

export function drawLabel(ctx, W, H, data) {
  ctx.fillStyle = '#ebe2cf'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(27,22,17,.5)'; ctx.lineWidth = 3; ctx.strokeRect(22, 22, W - 44, H - 44);
  ctx.fillStyle = '#5a4d3e'; ctx.textAlign = 'center';
  ctx.font = '700 34px "Courier Prime", monospace';
  ctx.fillText(spaced(data.top || 'SELL YOUR SOUL'), W / 2, 96);
  ctx.fillStyle = '#1b1611';
  const nameSize = data.nameSize || 104;
  ctx.font = 'italic 360 ' + nameSize + 'px Fraunces, Georgia, serif';
  ctx.fillText(data.name || 'No. 37', W / 2, 96 + nameSize * 1.08);
  ctx.strokeStyle = 'rgba(27,22,17,.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W * 0.2, 96 + nameSize * 1.4); ctx.lineTo(W * 0.8, 96 + nameSize * 1.4); ctx.stroke();
  ctx.font = '400 38px "Courier Prime", monospace'; ctx.textAlign = 'left';
  (data.lines || []).forEach((l, i) => ctx.fillText(l, 92, 96 + nameSize * 1.4 + 64 + i * 50));
  ctx.textAlign = 'center'; ctx.fillStyle = '#5a4d3e'; ctx.font = '700 30px "Courier Prime", monospace';
  ctx.fillText(spaced(data.id || 'ANSWERS ONLY \u00b7 70/30'), W / 2, H - 56);
}
function spaced(s) { return s.split('').join('\u200a'); }

/* ---------- The room ---------- */
export function createStill(canvas, opt = {}) {
  const mobile = () => innerWidth < 860;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0x050403, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 80);

  // Environment: a dark room with one tall window on the upper left, rendered to a PMREM.
  const envScene = new THREE.Scene();
  const envBox = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), new THREE.MeshBasicMaterial({ color: 0x040302, side: THREE.BackSide }));
  envScene.add(envBox);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.0, 1.05).multiplyScalar(7) }));
  win.position.set(-9, 6, 6); win.lookAt(0, 1.5, 0); envScene.add(win);
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 10.4), new THREE.MeshBasicMaterial({ color: 0x040302 }));
  bar.position.copy(win.position).multiplyScalar(0.995); bar.lookAt(0, 1.5, 0); envScene.add(bar);
  const bounce = new THREE.Mesh(new THREE.PlaneGeometry(10, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.2).multiplyScalar(0.35) }));
  bounce.position.set(6, -2, 4); bounce.lookAt(0, 1, 0); envScene.add(bounce);
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.85, 0.7).multiplyScalar(2.2) }));
  rim.position.set(8, 3, -5); rim.lookAt(0, 1.5, 0); envScene.add(rim);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.015).texture;

  const key = new THREE.DirectionalLight(0xcfdde2, 1.6); key.position.set(-5, 7, 4); scene.add(key);
  const soulLight = new THREE.PointLight(0xff9a3c, 3.2, 6, 1.6); soulLight.position.set(0, 1.0, 0.2); scene.add(soulLight);

  // Back wall and table
  const wallMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: WALL_FS });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), wallMat); wall.position.set(0, 12, -7); scene.add(wall);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 14), new THREE.MeshStandardMaterial({ color: 0x1a140f, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.35 }));
  table.rotation.x = -Math.PI / 2; table.position.set(0, 0, 0); scene.add(table);
  const edge = new THREE.Mesh(new THREE.PlaneGeometry(60, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.06, 0.055, 0.05) }));
  edge.position.set(0, 0.002, -6.99); edge.rotation.x = -Math.PI / 2; scene.add(edge);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.2), new THREE.MeshBasicMaterial({ map: radialTexture([[0, 'rgba(0,0,0,.85)'], [0.55, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0.55, 0.004, 0.2); scene.add(shadow);
  const caustic = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.95), new THREE.MeshBasicMaterial({ map: radialTexture([[0, 'rgba(255,190,110,1)'], [0.35, 'rgba(240,150,60,.45)'], [1, 'rgba(200,110,40,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(0.9, 0.6, 0.32) }));
  caustic.rotation.x = -Math.PI / 2; caustic.position.set(1.55, 0.006, 0.7); scene.add(caustic);

  // Glass
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xf2ece2, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.06, ior: 1.5, attenuationColor: new THREE.Color(0xd9ccb4), attenuationDistance: 5, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, side: THREE.DoubleSide });
  const flacon = new THREE.Group(); scene.add(flacon);
  const prof = smoothProfile(OUTER, 70).concat(smoothProfile(INNER, 50));
  const glass = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), glassMat);
  flacon.add(glass);

  // Liquid: the distilled soul, glowing faintly
  let level = opt.level ?? 0.95;
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), level);
  const liquidMat = new THREE.MeshStandardMaterial({ color: 0x4a2208, emissive: new THREE.Color(0xd8701e), emissiveIntensity: 1.9, roughness: 0.25, metalness: 0, clippingPlanes: [clip], side: THREE.DoubleSide });
  const lprof = smoothProfile(INNER.slice().reverse().map(p => [Math.max(0, p[0] - 0.012), p[1] + 0.004]), 50);
  const liquid = new THREE.Mesh(new THREE.LatheGeometry(lprof, 64), liquidMat);
  flacon.add(liquid);
  { const pos = liquid.geometry.attributes.position, cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); const k = 0.16 + 0.84 * Math.pow(Math.min(1, Math.max(0, y / 2.2)), 0.8); cols[i * 3] = k; cols[i * 3 + 1] = k * 0.92; cols[i * 3 + 2] = k * 0.8; }
    liquid.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3)); }
  liquidMat.vertexColors = true;
  const liqTime = { value: 0 };
  liquidMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = liqTime;
    sh.vertexShader = 'varying vec3 vLP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLP = position;');
    sh.fragmentShader = 'varying vec3 vLP;\nuniform float uTime;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', [
      '#include <emissivemap_fragment>',
      ' float fr = abs(dot(normalize(normal), normalize(vViewPosition)));',
      ' float a = atan(vLP.z, vLP.x);',
      ' float cur = sin(vLP.y * 4.2 - uTime * 0.55 + sin(a * 2.0 + uTime * 0.21) * 1.6) * sin(a * 3.0 - uTime * 0.17 + vLP.y * 1.3);',
      ' float core = mix(0.05, 1.45, pow(fr, 3.5));',
      ' totalEmissiveRadiance *= vColor.rgb * core * (0.84 + 0.26 * cur);',
      ' totalEmissiveRadiance.g *= mix(0.78, 1.04, pow(fr, 2.0));'
    ].join('\n'));
  };
  const surfMat = new THREE.MeshStandardMaterial({ color: 0xc27a2a, emissive: new THREE.Color(0xffa04a), emissiveIntensity: 0.9, roughness: 0.15, transparent: true, opacity: 0.95 });
  const surface = new THREE.Mesh(new THREE.CircleGeometry(1, 64), surfMat); surface.rotation.x = -Math.PI / 2; flacon.add(surface);
  const hazeMat = new THREE.MeshBasicMaterial({ color: 0xe8dcc6, transparent: true, opacity: 0, depthWrite: false, clippingPlanes: [clip], side: THREE.DoubleSide });
  const haze = new THREE.Mesh(new THREE.LatheGeometry(smoothProfile(INNER.slice().reverse().map(p => [Math.max(0, p[0] - 0.03), p[1] + 0.01]), 40), 48), hazeMat);
  flacon.add(haze);
  function setLevel(y) {
    level = y; clip.constant = y;
    const r = innerR(y) - 0.014; surface.position.y = y; surface.scale.setScalar(Math.max(0.001, r));
    surface.visible = y > 0.3; liquid.visible = y > 0.28;
  }
  setLevel(level);

  // Label (canvas texture on a curved strip)
  const labelCanvas = document.createElement('canvas'); labelCanvas.width = 1024; labelCanvas.height = 760;
  const lctx = labelCanvas.getContext('2d');
  const labelTex = new THREE.CanvasTexture(labelCanvas); labelTex.colorSpace = THREE.SRGBColorSpace; labelTex.anisotropy = 4;
  const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.9, metalness: 0, envMapIntensity: 0.25 });
  const LW = 1.12;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(1.008, 1.008, 0.78, 48, 1, true, -LW / 2, LW), labelMat);
  label.position.y = 0.66; flacon.add(label);
  let labelData = opt.label || { top: 'SELL YOUR SOUL', name: 'No. 37', lines: [], id: 'ANSWERS ONLY \u00b7 70/30' };
  function paintLabel(d) { if (d) labelData = d; drawLabel(lctx, 1024, 760, labelData); labelTex.needsUpdate = true; }
  paintLabel();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => paintLabel());

  // Stopper: a faceted glass knob and a ground stem
  const stopper = new THREE.Group();
  const knob = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.3, 0.02], [0.44, 0.16], [0.46, 0.34], [0.36, 0.56], [0.2, 0.66], [0, 0.68]].map(p => new THREE.Vector2(p[0], p[1])), 9), glassMat);
  knob.material = glassMat; knob.geometry.computeVertexNormals();
  
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.22, 0.42, 24), glassMat); stem.position.y = -0.21;
  stopper.add(knob, stem); scene.add(stopper);
  const LYING = { x: -1.95, y: 0.46, z: 0.7, rz: Math.PI / 2, ry: 0.5 };
  const SEATED = { x: 0, y: MOUTH_Y, z: 0, rz: 0, ry: 0 };
  function setStopper(s) { stopper.position.set(s.x, s.y, s.z); stopper.rotation.set(0, s.ry, s.rz); }
  setStopper(LYING); stopper.visible = opt.stopper !== false;

  // Wax collar and seal (hidden until the drop page asks)
  const waxMat = new THREE.MeshPhysicalMaterial({ color: 0x7e1c14, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25, sheen: 0.3, sheenColor: new THREE.Color(0xff8a70) });
  const collar = new THREE.Mesh(new THREE.LatheGeometry(smoothProfile([[0.29, 3.55], [0.47, 3.28], [0.5, 3.1], [0.46, 2.95], [0.43, 2.86], [0.41, 2.8]], 24), 48), waxMat);
  collar.visible = false; flacon.add(collar);
  const drips = new THREE.Group(); flacon.add(drips);
  [[0.4, 0.42, 0.22], [1.6, 0.36, 0.3], [2.6, 0.4, 0.16], [3.9, 0.38, 0.26], [5.1, 0.41, 0.2]].forEach(([a, r, len]) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, len, 4, 10), waxMat);
    m.position.set(Math.sin(a) * r, 2.8 - len / 2, Math.cos(a) * r); drips.add(m);
  });
  drips.visible = false;
  const sealCanvas = document.createElement('canvas'); sealCanvas.width = sealCanvas.height = 512;
  const sealTex = new THREE.CanvasTexture(sealCanvas); sealTex.colorSpace = THREE.SRGBColorSpace;
  const sealMat = new THREE.MeshPhysicalMaterial({ map: sealTex, bumpMap: sealTex, bumpScale: 3.5, roughness: 0.42, clearcoat: 0.5, transparent: true, alphaTest: 0.3 });
  const seal = new THREE.Mesh(new THREE.CircleGeometry(0.36, 48), sealMat);
  seal.position.set(0, 2.36, 0.62); seal.rotation.x = -0.72; seal.visible = false; flacon.add(seal);

  // Mouth glow
  const glowTex = radialTexture([[0, 'rgba(255,200,130,1)'], [0.3, 'rgba(255,150,60,.5)'], [1, 'rgba(255,120,40,0)']]);
  const mouthGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.3, 0.85, 0.45), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  mouthGlow.position.set(0, MOUTH_Y + 0.04, 0); mouthGlow.scale.set(0.62, 0.3, 1); scene.add(mouthGlow);

  // The plume
  const box = new THREE.Vector3(1.9, 4.8, 1.9);
  const steps = mobile() ? 22 : 34;
  const plumeMat = new THREE.ShaderMaterial({
    vertexShader: PLUME_VS, fragmentShader: PLUME_FS.replace('STEP_COUNT', String(steps)),
    uniforms: { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uCursor: { value: new THREE.Vector3(9, 9, 9) }, uOn: { value: 0 }, uLean: { value: new THREE.Vector2() }, uCond: { value: 0 }, uBreath: { value: 1 }, uGain: { value: opt.plumeGain ?? 1 }, uBox: { value: box } },
    transparent: true, depthWrite: false, side: THREE.BackSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
  });
  const plume = new THREE.Mesh(new THREE.BoxGeometry(box.x * 2, box.y, box.z * 2).translate(0, box.y / 2, 0), plumeMat);
  plume.position.set(0, MOUTH_Y + 0.02, 0); plume.renderOrder = 5; scene.add(plume);
  plume.visible = opt.plume !== false;

  // Embers: sparks of the soul rising through the vapour
  const emberN = mobile() ? 70 : 140;
  const eg = new THREE.BufferGeometry();
  const ep = new Float32Array(emberN * 3), es = new Float32Array(emberN);
  for (let i = 0; i < emberN; i++) { es[i] = Math.random(); ep[i * 3 + 1] = i; }
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('seed', new THREE.BufferAttribute(es, 1));
  const emberMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLean: { value: new THREE.Vector2() }, uPx: { value: 1 }, uCond: { value: 0 }, uGain: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uTime; uniform vec2 uLean; uniform float uPx; uniform float uCond; varying float vA;
      void main(){
        float sp = 0.10 + 0.12*fract(seed*7.31);
        float k = fract(uTime*sp + seed*13.7);
        float top = mix(4.4, 1.0, uCond);
        float y = k*top;
        float h = y/4.8;
        float ang = seed*40.0 + uTime*(0.6 + seed);
        float rad = (0.05 + 0.5*pow(h,0.8)) * fract(seed*3.3);
        vec3 p = vec3(sin(y*0.8 - uTime*0.42)*0.30*h + sin(y*2.1 - uTime*0.85 + 1.3)*0.10*h + cos(ang)*rad, y, cos(y*0.7 - uTime*0.36)*0.18*h + sin(ang)*rad);
        p.xz += uLean*h*h*1.6;
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        vA = smoothstep(0.0,0.06,k) * (1.0 - smoothstep(0.55,1.0,k)) * (0.5 + 0.5*sin(uTime*7.0 + seed*50.0));
        gl_PointSize = uPx * (1.0 + 2.0*fract(seed*11.1)) * (12.0 / -mv.z);
      }`,
    fragmentShader: `uniform float uGain; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(vec3(3.2,1.7,0.6)*a*a*vA*uGain, 1.0); }`
  });
  const embers = new THREE.Points(eg, emberMat); embers.position.set(0, MOUTH_Y + 0.05, 0); embers.frustumCulled = false; scene.add(embers);
  embers.visible = opt.plume !== false;

  // Dust motes in the window light
  const dustN = mobile() ? 90 : 180;
  const dustGeo = new THREE.BufferGeometry();
  const dpos = new Float32Array(dustN * 3), dseed = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) { dpos[i * 3] = -7 + Math.random() * 9; dpos[i * 3 + 1] = 0.5 + Math.random() * 7; dpos[i * 3 + 2] = -5 + Math.random() * 8; dseed[i] = Math.random() * 100; }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3)); dustGeo.setAttribute('seed', new THREE.BufferAttribute(dseed, 1));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float seed; uniform float uTime; uniform float uPx; varying float vA; void main(){ vec3 p = position; p.x += sin(uTime*0.11 + seed)*0.35; p.y += sin(uTime*0.07 + seed*2.0)*0.4 - mod(uTime*0.03 + seed, 1.0)*0.2; p.z += cos(uTime*0.09 + seed)*0.3; vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; float lit = smoothstep(2.5, -1.5, p.x + (p.y - 6.0)*-0.6); vA = lit * (0.4 + 0.6*fract(seed*7.13)); gl_PointSize = uPx * (1.2 + 2.2*fract(seed*3.7)) * (10.0 / -mv.z); }',
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.9,0.85,0.75)*smoothstep(0.5,0.0,d)*vA*0.5, 1.0); }'
  });
  const dust = new THREE.Points(dustGeo, dustMat); scene.add(dust);

  // Post-processing
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), opt.bloom ?? 1.05, 0.78, 0.5);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE); composer.addPass(grade);

  /* ---------- Framing ---------- */
  let W = 1, Hh = 1;
  const frame = { fx: 0.66, fyBase: 0.84, dist: 14, lookY: 2.0 };
  function layout() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(2, r.width); Hh = Math.max(2, r.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pr = mobile() ? Math.min(dpr, 1.5) : Math.min(dpr, 1.25);
    renderer.setPixelRatio(pr); renderer.setSize(W, Hh, false);
    composer.setPixelRatio(pr); composer.setSize(W, Hh);
    bloom.resolution.set(W / 2, Hh / 2);
    grade.uniforms.uRes.value.set(W * pr, Hh * pr);
    dustMat.uniforms.uPx.value = pr * (mobile() ? 1.6 : 2.2);
    emberMat.uniforms.uPx.value = pr * (mobile() ? 1.8 : 2.4);
    Object.assign(frame, opt.frame ? opt.frame(W, Hh, mobile()) : {});
    camera.aspect = W / Hh;
    camera.fov = frame.fov || 28;
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * frame.dist;
    const fy = frame.fyBase - frame.lookY / visH;      // where the look-at point must land
    camera.setViewOffset(W, Hh, (0.5 - frame.fx) * W, (0.5 - fy) * Hh, W, Hh);
    camera.updateProjectionMatrix();
  }

  /* ---------- Runtime state ---------- */
  const state = { t: opt.startTime ?? 4, cond: 0, on: 0, ton: 0, cursor: new THREE.Vector3(9, 9, 9), lean: new THREE.Vector2(), par: new THREE.Vector2(), tpar: new THREE.Vector2(), breathe: true };
  state.lean.x = opt.restLean ?? -0.32;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
  function pointer(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(hitPlane, hit)) {
      state.cursor.set(hit.x, hit.y - (MOUTH_Y + 0.02), hit.z);
      state.ton = 1; state.lastMove = performance.now();
    }
    state.tpar.set(((clientX - r.left) / r.width) - 0.5, ((clientY - r.top) / r.height) - 0.5);
  }
  function leave() { state.ton = 0; state.tpar.set(0, 0); }

  const camBase = new THREE.Vector3();
  function render(dt) {
    state.t += dt;
    const t = state.t;
    if (state.lastMove && performance.now() - state.lastMove > 2400 && !opt.holdPointer) state.ton = 0;
    const k = 1 - Math.pow(0.04, dt);
    state.on += (state.ton - state.on) * k;
    state.lean.x += ((state.ton ? THREE.MathUtils.clamp(state.cursor.x / 3.2, -0.9, 0.9) * 0.6 : (opt.restLean ?? -0.32)) - state.lean.x) * k * 0.6;
    state.par.lerp(state.tpar, 1 - Math.pow(0.08, dt));
    // camera: slow breathing dolly + pointer parallax + scroll push-in
    const dist = frame.dist * (1 - state.cond * 0.08);
    camBase.set(state.par.x * 0.9, frame.lookY + 0.35 - state.par.y * 0.45 + Math.sin(t * 0.21) * 0.04, dist);
    camera.position.copy(camBase);
    camera.lookAt(state.par.x * 0.25, frame.lookY, 0);
    const u = plumeMat.uniforms;
    u.uTime.value = t; u.uOn.value = state.on; u.uLean.value.copy(state.lean); u.uCursor.value.copy(state.cursor);
    u.uCond.value = state.cond;
    u.uBreath.value = state.breathe ? 0.86 + 0.14 * Math.sin(t * 1.05) : 1;
    plume.updateMatrixWorld();
    u.uCam.value.copy(camera.position); plume.worldToLocal(u.uCam.value);
    emberMat.uniforms.uTime.value = t; emberMat.uniforms.uLean.value.copy(state.lean); emberMat.uniforms.uCond.value = state.cond; emberMat.uniforms.uGain.value = plumeMat.uniforms.uGain.value;
    liqTime.value = t; wallMat.uniforms.uTime.value = t; dustMat.uniforms.uTime.value = t; grade.uniforms.uTime.value = t;
    const glowK = 0.85 + 0.15 * Math.sin(t * 1.05);
    mouthGlow.material.opacity = (plume.visible ? 0.55 : 0.2) * glowK;
    liquidMat.emissiveIntensity = (opt.liquidGlow ?? 1.9) * (0.9 + 0.1 * Math.sin(t * 1.05));
    soulLight.intensity = 1.3 + level * 0.5;
    if (opt.beforeRender) opt.beforeRender(api, dt);
    composer.render(dt);
  }

  let running = false, visible = true, last = 0;
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    render(dt);
    requestAnimationFrame(loop);
  }
  function start() { if (running || !visible) return; running = true; last = performance.now(); requestAnimationFrame(loop); }
  function stop() { running = false; }
  function setVisible(v) { visible = v; if (v && !opt.still) start(); else stop(); }

  function project(v3) {
    const v = v3.clone().project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height };
  }

  layout();
  window.addEventListener('resize', () => { layout(); if (!running) render(0); });

  const api = {
    THREE, renderer, scene, camera, composer, state, flacon, glassMat, liquidMat, hazeMat, surface, label, collar, drips, seal, sealCanvas, sealTex, stopper, plume, plumeMat, mouthGlow, caustic, embers, emberMat, soulLight,
    LYING, SEATED, setLevel, getLevel: () => level, paintLabel, setStopper, pointer, leave, render, start, stop, setVisible, layout, project,
    mouthScreen: () => project(new THREE.Vector3(0, MOUTH_Y, 0))
  };
  return api;
}
