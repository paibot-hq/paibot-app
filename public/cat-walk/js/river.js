// The river: slow brown-green water that mirrors the sky and, low down, the far bank.
import * as THREE from 'three';
import { mat } from './shade.js';
export class River {
  constructor() {
    const g = new THREE.PlaneGeometry(420, 42, 1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, 85);
    this.mesh = new THREE.Mesh(g, mat({ vs: 'out vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fs: /* glsl */`in vec3 vW; float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
      float hgt(vec2 p){ float t=uTime; return vn(p*vec2(.55,1.1)+vec2(t*.16,t*.05))*.55+vn(p*vec2(1.7,3.1)+vec2(t*.33,-t*.11))*.26+vn(p*vec2(4.6,7.)+vec2(t*.6,t*.35))*.10; }
      void main(){ vec3 V=cameraPosition-vW; float d=length(V); V/=d; vec2 p=vW.xz; float e=.03+d*.0035; float k=.105/(1.+d*.022); float h=hgt(p); vec3 N=normalize(vec3((h-hgt(p+vec2(e,0.)))/e*k,1.,(h-hgt(p+vec2(0.,e)))/e*k));
       float f=.02+.98*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; R=normalize(R); vec3 s=skyTex(R,1.); vec3 am=(uAmbA+uAmbB)*.5;
       // what stands on the far bank, upside down
       float bz=R.z>0.?(113.-vW.z)/R.z:1e5; float by=vW.y+R.y*bz,bx=vW.x+R.x*bz; float top=5.2+3.4*vn(vec2(bx*.13,3.))+2.*vn(vec2(bx*.5,9.)); float bk=(R.z>0.?1.:0.)*smoothstep(top+.7,top-.7,by); vec3 bc=mix(vec3(.05,.062,.022),vec3(.16,.145,.125),smoothstep(3.,4.2,by)*step(.35,vn(vec2(bx*.16,1.))))*(am*.8+uSunCol*.05); s=mix(s,bc,bk*.92);
       vec3 deep=vec3(.020,.026,.014)*(am+uSunCol*max(uSunDir.y,0.)*.35); vec3 c=mix(deep,s,f); vec3 H=normalize(V+uSunDir); float g=ggx(max(dot(N,H),0.),.16+min(.1,d*.0012)); c+=uSunCol*min(g,60.)*f*.12*step(0.,uSunDir.y); 
       float sh=smoothstep(65.9,65.0,vW.z); c=mix(c,vec3(.05,.045,.032)*am,sh*.5); put(c,vW,1.); }` })); this.mesh.position.y = -.25; this.mesh.updateMatrixWorld(true); this.mesh.matrixAutoUpdate = false;
    // where the railway goes into the far bank
    const b = new THREE.Mesh(new THREE.BoxGeometry(6.4, 5.4, 7), mat({ vs: 'out vec3 vN,vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normal;gl_Position=projectionMatrix*viewMatrix*w;}', fs: 'in vec3 vN,vW;void main(){vec3 N=normalize(vN);vec2 q=abs(vec2(vW.x+28.5,vW.y-2.05));bool hole=vW.z>99.&&N.z<-.5&&q.x<1.95&&q.y<2.35;vec3 am=mix(uAmbA,uAmbB,.5);put(hole?vec3(.002):vec3(.27,.26,.23)*(vW.z>99.?1.:.58)*(am*(.55+.35*N.y)+uSunCol*max(dot(N,uSunDir),0.)/PI),vW,1.);}' })); b.position.set(-28.5, 2.1, 111.45); this.mesh.add(b); b.position.y += .25; b.updateMatrixWorld(true);
    // the ends of the kerbs beside the steps, up on the bank
    for (const [x, z, d] of [[4.58, 50.6, 1], [7.42, 50.6, 1], [-18.32, 50.6, 1], [-16.68, 50.6, 1], [4.88, 54.4, -1], [7.12, 54.4, -1]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.24, .3, .05), b.material); e.position.set(x, 3.201, z + d * .02); this.mesh.add(e); }
    // and the sides of those kerbs that face east
    const side = []; for (const [x, z0, z1, y0, y1] of [[4.7, 45, 50.6, 0, 3], [7.54, 45, 50.6, 0, 3], [5, 54.4, 60, 3, .42], [7.24, 54.4, 60, 3, .42], [-18.2, 45, 50.6, 0, 3], [-16.56, 45, 50.6, 0, 3]]) { const X = x + .004, A = [X, y0 - .04, z0], B = [X, y1 - .04, z1], C = [X, y1 + .101, z1], D = [X, y0 + .101, z0]; side.push(...A, ...C, ...B, ...A, ...D, ...C); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(side, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(side.map((_, i) => i % 3 ? 0 : 1), 3)); const sm = new THREE.Mesh(sg, b.material); sm.position.y = .25; this.mesh.add(sm); } }
// Grass on the bank, scattered here rather than sent over the network.
export class Grass {
  constructor(town) { this.g = new THREE.Group(); let s = 7; const r = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, m = town.leaf(); const n1 = (x, z) => .5 + .25 * Math.sin(x * .9 + z * .5) + .25 * Math.sin(x * .37 - z * 1.3 + 2);
    const Z = [[45.15, 50.5, 0, 3, 7200], [54.5, 59.9, 3, .4, 5400], [50.55, 51.2, 3, 3, 700], [53.6, 54.3, 3, 3, 700], [60, 63.8, .4, .3, 2600]], C = 8, B = Array.from({ length: C }, () => ({ p: [], n: [], u: [], c: [], i: [] }));
    for (const [z0, z1, y0, y1, n] of Z) for (let k = 0; k < n; k++) { const x = -22.8 + r() * 61.8, t = r(), z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t; if (x > 4.4 && x < 7.6 && z < 50.6 || x > 4.7 && x < 7.3 && z > 54.3 && z < 60 || x > -18.5 && x < -16.5 && z < 50.6) continue; const q = n1(x, z); if (r() > .35 + q) continue;
      const h = (.10 + .22 * r() * (.4 + q)) * (z > 60 ? 1.25 : 1), w = h * (1.7 + r()), a = r() * 3.14, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, ln = (r() - .5) * h * .5, sl = (y1 - y0) / (z1 - z0) * dz, b = B[Math.min(C - 1, (x + 22.8) / 61.8 * C | 0)], o = b.p.length / 3, cell = r() < .72 ? 5 : 4, u = cell % 4 / 4, v = 1 - (cell >> 2) / 4, e = .004, g = .78 + .3 * r(), G = [g * (.80 + .30 * (1 - q)), g, g * .78];
      b.p.push(x - dx, y - .02 - sl, z - dz, x + dx, y - .02 + sl, z + dz, x + dx + ln, y + h + sl, z + dz + ln, x - dx + ln, y + h - sl, z - dz + ln); for (let j = 0; j < 4; j++) { b.n.push(0, 114, z < 50.6 ? -56 : z < 60 && z > 54.3 ? 56 : 0, 0); const d = j < 2 ? .5 : 1; b.c.push(...G.map(c => Math.min(255, c * d / 1.6 * 255)), 0); } b.u.push(u + e, v - .25 + e, u + .25 - e, v - .25 + e, u + .25 - e, v - e, u + e, v - e); b.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    for (const b of B) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('aNr', new THREE.BufferAttribute(new Int8Array(b.n), 4, true)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(b.c), 4, true)); g.setIndex(b.i); g.computeBoundingSphere(); const x = new THREE.Mesh(g, m); x.matrixAutoUpdate = false; this.g.add(x); } }
}
