// The glowing point cloud. Every dot is one laser return from a simulated drone.
import * as THREE from 'three';
export const COLORS = ['#ff6a3d', '#ffc43d', '#6fdc8c', '#4cc3ff', '#b59bff', '#ff8ac2'];
export const LINEAR = COLORS.map(c => new THREE.Color(c));
export const MAX = 5e6; const LIVE = 1 << 21;

const common = `precision highp float; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 eye, tint[6]; uniform vec2 tall; uniform float calm; uniform float now, px, known[6], ride, paint, near, wave, was[6], fellAt[6]; uniform vec4 fell[6];
bool crushed(vec3 p, float birth) { for (int i = 0; i < 6; i++) if (now > fellAt[i] && birth < fellAt[i] && distance(p, fell[i].xyz) < fell[i].w) return true; return false; } // dots that used to line a tunnel which has since fallen in
vec3 stone(float z) { float h = clamp((z - tall.x) / tall.y, 0., 1.); return h < .5 ? mix(vec3(.012, .065, .1), vec3(.12, .23, .25), h * 2.) : mix(vec3(.12, .23, .25), vec3(.8, .58, .36), h * 2. - 1.); } // cold low down, warm stone high up
`;
export class Cloud {
  constructor(scene) {
    const g = this.g = new THREE.BufferGeometry(); this.n = 0;
    const at = (n, A, k, norm) => { const a = new THREE.BufferAttribute(new A(MAX * k), k, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = [at('position', Uint16Array, 4, true), at('aux', Int8Array, 4, true), at('birth', Float32Array, 1, false)];
    this.u = { calm: { value: 1 }, tall: { value: new THREE.Vector2(6, 44) }, eye: { value: new THREE.Vector3() }, tint: { value: LINEAR }, now: { value: 0 }, px: { value: 1500 }, known: { value: [1e9, 1e9, 1e9, 1e9, 1e9, 1e9] }, ride: { value: -1 }, paint: { value: 0 }, near: { value: 1 }, wave: { value: 0 }, was: { value: [0, 0, 0, 0, 0, 0] }, fell: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, fellAt: { value: new Array(6).fill(1e9) } };
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: common + `
      in vec4 position; in vec4 aux; in float birth; out vec3 col; flat out float big;
      void main() {
        vec3 p = position.xyz * 200.; float w = position.w * 65535.; int src = int(w / 4096.); float rnd = fract(w / 4096.), age = now - birth;
        vec3 to = eye - p, n = normalize(aux.xyz); float d = length(to), f = dot(n, to) / d;
        if (age < 0. || birth > known[src] || f < -.02 || crushed(p, birth)) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; } // rock faces seen from behind are hidden, which cuts the cave open toward the viewer
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = clamp(.25 * px / d, 1.25, mix(26., (ride > -.5 ? 4.2 : 2.1) * px / 1500. + .5, near)); big = gl_PointSize;
        vec3 rock = stone(p.z);
        float light = .28 + .72 * max(0., dot(n, normalize(vec3(.35, .25, .9)))); light = mix(light, .25 + .75 * f, .45) * mix(.42 + 1.5 * rnd * rnd * rnd, 1., near * .5) + .55 * pow(1. - f, 4.);
        if (ride > -.5) light = (.15 + .85 * f) * 14. / (10. + .05 * d * d);
        vec3 c = rock * light * 1.05; float cool = exp(-age / 3.2), flash = exp(-age / .12);
        c = mix(c, tint[src] * light * .9, paint); c += calm * tint[src] * (cool * mix(.62, .4, near) * (.4 + .6 * rnd) + .05 * exp(-age / 14.)) + calm * calm * (tint[src] * .75 + .25) * flash * 1.6 * (1. - .75 * near);
        c += (tint[src] * .7 + .3) * wave * step(was[src], birth) * step(known[src], 1e8) * (.35 + .65 * exp((birth - known[src]) * .3)) * (.4 + .9 * rnd); // map pieces just received by radio light up
        col = c * clamp(d / 1.2, 0., 1.);
      }`, fragmentShader: `precision highp float; in vec3 col; flat in float big; out vec4 o; void main() { if (big > 3.5) { vec2 q = gl_PointCoord - .5; if (dot(q, q) > .25) discard; } o = vec4(col, 1.); }` });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; scene.add(this.points);
    // Up close, dots this fine would let you see through walls. So the same points are first drawn as large, almost black discs that block what is behind them.
    const sm = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, vertexShader: common + `
      in vec4 position; in vec4 aux; in float birth; out vec3 col; void main() { vec3 p = position.xyz * 200.; int src = int(position.w * 65535. / 4096.); vec3 to = eye - p; float d = length(to), f = dot(normalize(aux.xyz), to) / d;
        if (now < birth || birth > known[src] || f < .04 || d < .7 || crushed(p, birth)) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; } p -= to / d * (.12 + .012 * d + .16 * (1. - f)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = clamp(.42 * px / d, 2., 90.); float age = now - birth; col = (stone(p.z) * .5 + tint[src] * .10 * exp(-age / 5.)) * (.1 + .9 * f) * (ride > -.5 ? .3 / (10. + .12 * d * d) : .0) * near * clamp((d - .7) / 2.5, 0., 1.); }`,
      fragmentShader: `precision highp float; in vec3 col; out vec4 o; void main() { vec2 q = gl_PointCoord - .5; if (dot(q, q) > .25) discard; o = vec4(col, 1.); }` });
    this.solid = new THREE.Points(g, sm); this.solid.frustumCulled = false; this.solid.renderOrder = -1; scene.add(this.solid);
    // The laser sweep itself: every raw hit from the last few seconds.
    const l = this.lg = new THREE.BufferGeometry(); this.L = new THREE.BufferAttribute(new Float32Array(LIVE * 4), 4); this.T = new THREE.BufferAttribute(new Float32Array(LIVE).fill(-9), 1); this.L.setUsage(THREE.DynamicDrawUsage); this.T.setUsage(THREE.DynamicDrawUsage); l.setAttribute('position', this.L); l.setAttribute('birth', this.T); this.li = 0;
    const lm = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: common + `
      in vec4 position; in float birth; out vec3 col; void main() { float age = now - birth; int src = int(position.w); float hold = ride > -.5 ? 1.9 : mix(.13, .4, near); if (age < 0. || age > hold * 4. || birth > known[src] || (ride > -.5 && src != int(ride))) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
        float d = distance(eye, position.xyz); gl_Position = projectionMatrix * viewMatrix * vec4(position.xyz, 1.); gl_Position.z -= .0004 * gl_Position.w; gl_PointSize = clamp(.05 * px / d, 1., ride > -.5 ? 3.4 * px / 858. : 2.6); col = tint[src] * (exp(-age / hold) * (ride > -.5 ? .6 : mix(.5, .3, near)) + exp(-age / .07) * .5) + exp(-age / .05) * .25; col *= calm * calm * min(1., d / 3.) * 12. / (12. + (ride > -.5 ? d : 0.)); }`,
      fragmentShader: `precision highp float; in vec3 col; out vec4 o; void main() { o = vec4(col, 1.); }` });
    this.live = new THREE.Points(l, lm); this.live.frustumCulled = false; this.live.renderOrder = 2; scene.add(this.live); this.clear();
  }
  clear() { this.n = 0; this.u.fellAt.value.fill(1e9); this.g.setDrawRange(0, 0); this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; this.sample = []; this.T.array.fill(-9); this.T.needsUpdate = true; }
  add(m) {
    const k = Math.min(m.n, MAX - this.n);
    if (k > 0) { [[m.pos, 4], [m.aux, 4], [m.birth, 1]].forEach(([s, w], i) => { const a = this.A[i]; a.array.set(k < m.n ? s.subarray(0, k * w) : s, this.n * w); a.addUpdateRange(this.n * w, k * w); a.needsUpdate = true; }); this.n += k; this.g.setDrawRange(0, this.n);
      for (let i = 0; i < k; i += 7) for (let a = 0; a < 3; a++) { const v = m.pos[i * 4 + a] / 65535 * 200; if (v < this.lo[a]) this.lo[a] = v; if (v > this.hi[a]) this.hi[a] = v; }
      for (let i = (Math.random() * 900) | 0; i < k; i += 900) this.sample.push([m.pos[i * 4] / 327.675, m.pos[i * 4 + 1] / 327.675, m.pos[i * 4 + 2] / 327.675]); }
    const L = this.L.array, T = this.T.array, q = m.live.length / 4, a = this.li; for (let i = 0; i < q; i++) { const j = this.li; L[j * 4] = m.live[i * 4]; L[j * 4 + 1] = m.live[i * 4 + 1]; L[j * 4 + 2] = m.live[i * 4 + 2]; const s = m.live[i * 4 + 3]; L[j * 4 + 3] = Math.floor(s) + 0.5; T[j] = m.t - 0.05 + 0.05 * (s % 1); this.li = (j + 1) % LIVE; }
    if (q) { const put = (s, e) => { this.L.addUpdateRange(s * 4, (e - s) * 4); this.T.addUpdateRange(s, e - s); }; if (a + q <= LIVE) put(a, a + q); else put(0, LIVE); this.L.needsUpdate = this.T.needsUpdate = true; }
  }
}
