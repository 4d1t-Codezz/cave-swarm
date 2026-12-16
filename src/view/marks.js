// Everything drawn on top of the cloud: the drones, their trails, planned routes, targets and radio links.
import * as THREE from 'three';
const SEG = 6000;
export class Ribbons { // screen-width line segments
  constructor(scene) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(SEG * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(SEG * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(SEG * 4), 4); for (const [n, x] of [['a', this.a], ['b', this.b], ['c', this.c]]) { x.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, x); }
    this.u = { size: { value: new THREE.Vector2() } };
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `precision highp float; uniform mat4 viewMatrix, projectionMatrix; uniform vec2 size; in vec3 position; in vec4 a, b, c; out vec4 col; out float v, s; flat out float dash;
      void main() { vec4 p = viewMatrix * vec4(a.xyz, 1.), q = viewMatrix * vec4(b.xyz, 1.); float n = -.1; if (p.z > n && q.z > n) { gl_Position = vec4(2., 2., 2., 1.); return; } if (p.z > n) p = mix(q, p, (n - q.z) / (p.z - q.z)); if (q.z > n) q = mix(p, q, (n - p.z) / (q.z - p.z));
        vec4 A = projectionMatrix * p, B = projectionMatrix * q; vec2 d = normalize((B.xy / B.w - A.xy / A.w) * size + 1e-5), o = vec2(-d.y, d.x) * position.y * (abs(a.w) + 1.) / size; vec4 P = position.x < .5 ? A : B; gl_Position = P; gl_Position.xy += o * P.w; v = position.y * (abs(a.w) + 1.) / abs(a.w); dash = a.w < 0. ? 1. : 0.; s = b.w + position.x * distance(a.xyz, b.xyz); col = c; }`,
      fragmentShader: `precision highp float; in vec4 col; in float v, s; flat in float dash; out vec4 o; void main() { float e = 1. - smoothstep(.55, 1.3, abs(v)); if (dash > .5) e *= smoothstep(.3, .45, abs(fract(s * .5) - .5) * 1.4); o = vec4(col.rgb * col.a * e, 1.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh); this.n = 0;
  }
  begin() { this.n = 0; }
  seg(ax, ay, az, bx, by, bz, c, al, w = 1.5, s = 0) { if (this.n >= SEG) return; const i = this.n++ * 4, A = this.a.array, B = this.b.array, C = this.c.array; A[i] = ax; A[i + 1] = ay; A[i + 2] = az; A[i + 3] = w; B[i] = bx; B[i + 1] = by; B[i + 2] = bz; B[i + 3] = s; C[i] = c.r; C[i + 1] = c.g; C[i + 2] = c.b; C[i + 3] = al; }
  end() { this.g.instanceCount = this.n; for (const x of [this.a, this.b, this.c]) { x.clearUpdateRanges(); x.addUpdateRange(0, this.n * 4); x.needsUpdate = true; } }
}
export class Glows { // soft dots and rings of a fixed screen size
  constructor(scene) {
    const g = this.g = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array(400 * 4), 4); this.c = new THREE.BufferAttribute(new Float32Array(400 * 4), 4); g.setAttribute('position', this.p); g.setAttribute('c', this.c); this.u = { dpr: { value: 1 } };
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `precision highp float; uniform mat4 viewMatrix, projectionMatrix; uniform float dpr; in vec4 position, c; out vec4 col; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position.xyz, 1.); gl_PointSize = position.w * dpr; col = c; }`,
      fragmentShader: `precision highp float; in vec4 col; out vec4 o; void main() { float r = length(gl_PointCoord - .5) * 2., v; if (col.a > 0.) { o = vec4((col.rgb * (smoothstep(.5, .4, r) * 1.6 + .3 * pow(max(0., 1. - r), 2.)) + vec3(1.2) * smoothstep(.26, .18, r)) * col.a, 1.); return; } else v = smoothstep(.16, .06, abs(r - .8)) * -col.a; o = vec4(col.rgb * v, 1.); }` });
    this.m = new THREE.Points(g, m); this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m); this.n = 0;
  }
  begin() { this.n = 0; }
  dot(p, size, c, a) { if (this.n >= 400) return; const i = this.n++ * 4; this.p.array.set([p[0], p[1], p[2], size], i); this.c.array.set([c.r, c.g, c.b, a], i); } // negative a draws a ring
  end() { this.g.setDrawRange(0, this.n); this.p.needsUpdate = this.c.needsUpdate = true; }
}
export function droneModel(color) {
  const g = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: 0x39424a }), mid = new THREE.MeshLambertMaterial({ color: 0x8b979f }), lit = new THREE.MeshBasicMaterial({ color }); lit.color.multiplyScalar(1.6);
  const box = (x, y, z, m, px = 0, py = 0, pz = 0, rz = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m); b.position.set(px, py, pz); b.rotation.z = rz; g.add(b); return b; };
  box(.34, .2, .1, mid); box(.22, .14, .05, dark, 0, 0, .07); const can = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .1, 20), dark); can.rotation.x = Math.PI / 2; can.position.z = .14; g.add(can); const ring = new THREE.Mesh(new THREE.CylinderGeometry(.057, .057, .022, 20), lit); ring.rotation.x = Math.PI / 2; ring.position.z = .145; g.add(ring);
  box(.02, .1, .03, lit, -.175, 0, 0); g.rot = [];
  for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { box(.36, .03, .025, dark, x * .17, y * .15, .02, Math.atan2(y * .15, x * .17)); const t = new THREE.Mesh(new THREE.TorusGeometry(.135, .009, 6, 28), mid); t.position.set(x * .31, y * .28, .06); g.add(t); const d = new THREE.Mesh(new THREE.CircleGeometry(.125, 24), new THREE.MeshBasicMaterial({ color: 0x9fb2bd, transparent: true, opacity: .09, side: THREE.DoubleSide, depthWrite: false })); d.position.copy(t.position); g.add(d); const bl = box(.24, .016, .006, mid, x * .31, y * .28, .062); g.rot.push(bl); }
  return g;
}
