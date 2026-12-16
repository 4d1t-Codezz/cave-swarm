// Finishing passes: depth outlines that give the dots solid form, bloom, and the final tone curve.
import * as THREE from 'three';
const V = `precision highp float; in vec3 position; out vec2 uv; void main() { uv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const pass = (fs, u) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, vertexShader: V, uniforms: u, fragmentShader: 'precision highp float; in vec2 uv; out vec4 o;\n' + fs });
const tx = v => ({ value: v });
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q);
    const hf = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...hf, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); this.over = new THREE.WebGLRenderTarget(4, 4, hf); this.lit = new THREE.WebGLRenderTarget(4, 4, hf); this.mip = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, hf)); this.up = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, hf));
    this.edl = pass(`uniform sampler2D t, z; uniform vec2 px; uniform float near, far, k; float L(vec2 p) { float d = texture(z, p).r; return d >= 1. ? 99. : log2(near * far / (far - d * (far - near))); }
      void main() { vec3 c = texture(t, uv).rgb; float d = L(uv), s = 0.; if (d < 90.) { for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec2 v = vec2(cos(a), sin(a)) * px; s += max(0., d - L(uv + v * 1.3) - .012) + .6 * max(0., d - L(uv + v * 3.2) - .02); } } o = vec4(c * exp(-min(s * k, 5.)), 1.); }`, { t: tx(0), z: tx(0), px: tx(new THREE.Vector2()), near: tx(.1), far: tx(900), k: tx(5) });
    this.down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; void main() { vec3 c = texture(t, uv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 s = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(t, uv + s * px).rgb * 2. ; c += texture(t, uv + vec2(s.x * float(i < 2 ? 2 : 0), s.y * float(i < 2 ? 0 : 2)) * px).rgb; } c /= 16.; float m = max(c.r, max(c.g, c.b)); if (first > .5) c *= smoothstep(.12, .75, m); o = vec4(min(c, 12.), 1.); }`, { first: tx(0), t: tx(0), px: tx(new THREE.Vector2()) });
    this.rise = pass(`uniform sampler2D t, b; uniform vec2 px; void main() { vec3 c = texture(t, uv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 s = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(t, uv + s * px).rgb; c += texture(t, uv + vec2(i < 2 ? s.x : 0., i < 2 ? 0. : s.y) * px).rgb * 2.; } o = vec4(texture(b, uv).rgb + c / 16., 1.); }`, { t: tx(0), b: tx(0), px: tx(new THREE.Vector2()) });
    this.fin = pass(`uniform sampler2D t, b, v; uniform float now, bloom; void main() { vec3 c = texture(t, uv).rgb + texture(v, uv).rgb + texture(b, uv).rgb * bloom; vec2 q = uv - .5; c *= 1. - dot(q, q) * .55; c = 1. - exp(-c * 1.25); c = pow(c, vec3(1. / 2.2)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23)) + now) * 43758.5) - .5) / 220.; o = vec4(c, 1.); }`, { t: tx(0), b: tx(0), v: tx(0), now: tx(0), bloom: tx(.16) });
  }
  size(w, h) { this.main.setSize(w, h); this.over.setSize(w, h); this.lit.setSize(w, h); let a = w, b = h; this.mip.forEach((m, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); if (i < 5) this.up[i].setSize(a, b); }); this.w = w; this.h = h; }
  go(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.s, this.cam); }
  render(scene, top, cam, now) {
    const { r } = this; r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); r.setRenderTarget(this.over); r.clear(); r.render(top, cam);
    const e = this.edl.uniforms; e.t.value = this.main.texture; e.z.value = this.main.depthTexture; e.px.value.set(1 / this.w, 1 / this.h).multiplyScalar(Math.max(1, this.h / 1100)); e.near.value = cam.near; e.far.value = cam.far; this.go(this.edl, this.lit);
    let s = this.lit; for (const m of this.mip) { this.down.uniforms.first.value = s === this.lit ? 1 : 0; this.down.uniforms.t.value = s.texture; this.down.uniforms.px.value.set(1 / s.width, 1 / s.height); this.go(this.down, m); s = m; }
    for (let i = 4; i >= 0; i--) { const u = this.rise.uniforms; u.t.value = s.texture; u.b.value = this.mip[i].texture; u.px.value.set(1 / s.width, 1 / s.height); this.go(this.rise, this.up[i]); s = this.up[i]; }
    const f = this.fin.uniforms; f.t.value = this.lit.texture; f.v.value = this.over.texture; f.b.value = s.texture; f.now.value = now % 10; this.go(this.fin, null);
  }
}
