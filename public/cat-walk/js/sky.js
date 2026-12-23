// Clear-air sky by single scattering, recomputed as the sun moves. Gives the dome, the sun colour and the sky light.
import * as THREE from 'three';
import { U } from './shade.js';
const W = 64, H = 32, R = 6360e3, RA = 6440e3, HR = 8000, HM = 1500, BR = [5.8e-6, 13.5e-6, 33.1e-6], BM = 9e-6, OZ = [0.65e-6, 1.88e-6, 0.085e-6];
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function ray(px, py, dx, dy, r) { const b = px * dx + py * dy, c = px * px + py * py - r * r, d = b * b - c; return d < 0 ? -1 : -b + Math.sqrt(d); }
function depth(h, mu) { // optical depth from height h along cos zenith mu
  const r = R + h; const s2 = 1 - mu * mu; if (mu < 0) { const g = r * Math.sqrt(s2); if (g < R) { const k = clamp((R - g) / 9000, 0, 1); if (k >= 1) return null; } }
  const T = ray(0, r, Math.sqrt(s2), mu, RA), n = 10; let a = 0, b = 0, o = 0; for (let i = 0; i < n; i++) { const f = (i + .5) / n, t = T * f * f, dt = T * 2 * f / n; const y = r + mu * t, x = Math.sqrt(s2) * t, hh = Math.sqrt(x * x + y * y) - R; if (hh < -4000) return null; const q = Math.max(0, hh); a += Math.exp(-q / HR) * dt; b += Math.exp(-q / HM) * dt; o += Math.max(0, 1 - Math.abs(q - 25000) / 15000) * dt; } return [a, b, o]; }
const trans = (d, k) => d ? Math.exp(-(BR[k] * d[0] + BM * 1.1 * d[1] + OZ[k] * d[2])) : 0;
export class Sky {
  constructor() { this.data = new Float32Array(W * H * 4); this.half = new Uint16Array(W * H * 4); this.tex = new THREE.DataTexture(this.half, W, H, THREE.RGBAFormat, THREE.HalfFloatType); this.tex.wrapS = THREE.RepeatWrapping; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.magFilter = THREE.LinearFilter; this.tex.generateMipmaps = true; U.uSky.value = this.tex; this.row = 0; this.sun = V(0, 1, 0);
    this.uni = { uCloud: { value: .42 }, uStar: { value: 0 }, uMoon: { value: V(.3, .7, -.4).normalize() }, uSunDisk: { value: V(1, 1, 1) }, uCl: { value: V(1, 1, 1) }, uClD: { value: V(.3, .3, .35) } };
  }
  // direction to the sun for the hour of an early-autumn day in Tokyo (x east, z south)
  static dir(h, out) { const lat = .623, dec = -.02, H = (h - 11.75) / 12 * Math.PI; const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)); const e = -Math.cos(dec) * Math.sin(H), n = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H); return out.set(e, Math.sin(alt), -n).normalize(); }
  sample(el, az, s) { const dy = Math.sin(el), dh = Math.cos(el), mu = Math.max(.012, dy); const dx = Math.sqrt(1 - mu * mu); const T = ray(0, R + 60, dx, mu, RA), n = 12, col = [0, 0, 0]; const cx = Math.cos(az), cz = Math.sin(az); const c = dh * (cx * s.x + cz * s.z) + dy * s.y, pr = .0597 * (1 + c * c), g = .76, pm = .1194 * (1 - g * g) * (1 + c * c) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)); let da = 0, db = 0, dO = 0; const sc = cx * s.x + cz * s.z;
    for (let i = 0; i < n; i++) { const f = (i + .5) / n, t = T * f * f, dt = T * 2 * f / n; const y = R + 60 + mu * t, x = dx * t, r = Math.sqrt(x * x + y * y), h = r - R; const er = Math.exp(-h / HR) * dt, em = Math.exp(-h / HM) * dt, oz = Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt; da += er; db += em; dO += oz; const ms = (s.y * y + sc * x) / r; const d = depth(h, ms); for (let k = 0; k < 3; k++) { const tv = Math.exp(-(BR[k] * (da - er / 2) + BM * 1.1 * (db - em / 2) + OZ[k] * dO)); const ts = trans(d, k); const msc = .055 * clamp((s.y + .12) * 5, 0, 1) * (.35 + s.y); col[k] += tv * (er * BR[k] * (ts * pr + msc) + em * BM * (ts * pm + msc)); } }
    const hz = 1 - Math.min(1, el * 2.2); col[1] *= 1 - .13 * hz; col[2] *= 1 - .04 * hz; return col; }
  update(hour, full) {
    Sky.dir(hour, this.sun); const s = this.sun, E = 22; const rows = full ? H : 4;
    for (let q = 0; q < rows; q++) { const j = this.row = (this.row + 1) % H; const v = (j + .5) / H, el = Math.abs((v - .5) * Math.PI); const below = v < .5; for (let i = 0; i < W; i++) { const az = ((i + .5) / W - .5) * 2 * Math.PI; let c; if (!below) c = this.sample(el, az, s); else c = this.sample(.03, az, s).map(x => x * .5); const o = (j * W + i) * 4; const nz = Math.pow(clamp(Math.sin(el), 0, 1), .5); const ng = clamp((-s.y - .02) * 8, 0, 1); this.data[o] = c[0] * E + .0009 * ng * (1.6 - nz) + .00035; this.data[o + 1] = c[1] * E + .0011 * ng * (1.5 - nz) + .0004; this.data[o + 2] = c[2] * E + .0022 * ng * (1.3 - nz) + .0007; this.data[o + 3] = 1; } }
    for (let i = 0; i < this.data.length; i++) this.half[i] = THREE.DataUtils.toHalfFloat(this.data[i]); this.tex.needsUpdate = true;
    const d = depth(60, s.y); const sc = U.uSunCol.value; const vis = clamp((s.y + .012) / .03, 0, 1); const SE = E * .72; sc.set(trans(d, 0) * SE * vis, trans(d, 1) * SE * vis, trans(d, 2) * SE * vis); if (!d) sc.set(0, 0, 0);
    this.uni.uSunDisk.value.copy(sc).multiplyScalar(60);
    U.uSunDir.value.copy(s); if (s.y < -.03) { // the moon takes over as the shadow-casting light
      const k = clamp((-s.y - .03) * 12, 0, 1); U.uSunDir.value.copy(this.uni.uMoon.value); sc.set(.010, .0125, .017).multiplyScalar(k); }
    const A = [0, 0, 0], B = [0, 0, 0]; let wa = 0, wb = 0; for (let j = H / 2; j < H; j++) { const el = ((j + .5) / H - .5) * Math.PI, w = Math.cos(el) * Math.sin(el) + Math.cos(el) * .25; for (let i = 0; i < W; i++) { const az = ((i + .5) / W - .5) * 2 * Math.PI; const t = Math.cos(az) * s.x + Math.sin(az) * s.z; const f = .5 + .5 * Math.sign(t) * Math.min(1, Math.abs(t) * 1.5), o = (j * W + i) * 4; for (let k = 0; k < 3; k++) { A[k] += this.data[o + k] * w * (1 - f); B[k] += this.data[o + k] * w * f; } wa += w * (1 - f); wb += w * f; } }
    const KA = 1.3 / wa, KB = 1.3 / wb; U.uAmbA.value.set(A[0] * KA, A[1] * KA, A[2] * KA); U.uAmbB.value.set(B[0] * KB, B[1] * KB, B[2] * KB);
    const cl = clamp(this.uni.uCloud.value, 0, 1); const add = (sc.x + sc.y + sc.z) / 3 * .012 * cl; for (const u of [U.uAmbA.value, U.uAmbB.value]) { const l = (u.x + u.y + u.z) / 3; u.set(u.x * (1 - .25 * cl) + l * .25 * cl + add, u.y * (1 - .25 * cl) + l * .25 * cl + add, u.z * (1 - .25 * cl) + l * .25 * cl + add); }
    this.uni.uStar.value = clamp((-s.y - .10) * 6, 0, 1); const hz = (az) => { const c = this.sample(.05, az, s); return c.map(x => x * E); }; const a0 = Math.atan2(s.z, s.x), f1 = hz(a0 + Math.PI), f2 = hz(a0); const nf = .0012; U.uFogCol.value.set(f1[0] + nf, f1[1] + nf * 1.1, f1[2] + nf * 1.6).multiplyScalar(.55); U.uFogSun.value.set(Math.min(f2[0], 9) + nf, Math.min(f2[1], 8) + nf, Math.min(f2[2], 7) + nf * 1.4).multiplyScalar(.34 * (.30 + .70 * clamp(s.y * 5, 0, 1)));
    this.uni.uCl.value.copy(sc).multiplyScalar(.13).add(U.uAmbB.value); this.uni.uClD.value.copy(U.uAmbA.value).multiplyScalar(.8);
  }
  mesh() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { ...U, ...this.uni }, vertexShader: 'out vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: /* glsl */`precision highp float; in vec3 vD; out vec4 oC; uniform sampler2D uSky; uniform float uCloud,uStar,uTime; uniform vec3 uSunDir,uSunDisk,uMoon,uCl,uClD;
      float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){s+=a*ns(p);p=m*p;a*=.5;}return s;}
      void main(){ vec3 d=normalize(vD); vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5); vec3 c=textureLod(uSky,uv,0.).rgb;
       float sd=dot(d,uSunDir); float isMoon=step(.001,uStar); c+=uSunDisk*smoothstep(.99994,.99998,sd)*(1.-isMoon);
       if(uStar>0.){ vec3 q=d*170.; vec3 id=floor(q); float r=h2(id.xy+id.z*17.); vec3 f=fract(q)-.5; float st=step(.9965,r)*smoothstep(.28,.0,length(f))*(.4+.6*fract(r*991.)); c+=vec3(.9,.95,1.)*st*.05*uStar*smoothstep(.05,.4,d.y); float md=dot(d,uMoon); c+=vec3(1.,.96,.86)*.9*smoothstep(.99985,.9999,md)*uStar*(.75+.25*fbm(d.xy*60.)); c+=vec3(.5,.6,.8)*.004*pow(max(md,0.),200.)*uStar; }
       if(d.y>.015){ vec2 p=d.xz/(d.y+.09)*1.15+uTime*vec2(.0035,.0012); float w=fbm(p*.55+3.); float n=fbm(p*vec2(1.,1.9)+w*1.6); float n2=fbm(p*5.+n*2.); float a=smoothstep(.62-uCloud*.34,.92,n*.78+n2*.24)*smoothstep(.015,.2,d.y); float lit=.45+.55*smoothstep(.75,.35,n); float fw=pow(max(sd,0.),8.)*(1.-isMoon); c=mix(c,mix(uClD,uCl,lit)*(1.+fw*2.2),a*.86); }
       oC=vec4(min(c,vec3(80.)),1.); }` })); m.frustumCulled = false; m.renderOrder = -10; return m;
  }
}
