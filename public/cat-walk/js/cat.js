// The cat: a real cat's model (Fripouille, by guillaume bolis, CC BY 4.0) with a new skeleton, fur shells and
// movement that is computed, not recorded: every paw is planted on the ground and the body follows the legs.
import * as THREE from 'three';
import { U, mat } from './shade.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t);
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const RX = (q, a) => q.setFromAxisAngle(AX, a), AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);

const VS = /* glsl */`
uniform vec4 uB[96]; uniform float uShell,uFurLen; in vec2 aUv,aFuv; in vec3 aN,aG; in vec4 aW,aJ; in float aL;
out vec2 vUv,vFuv; out vec3 vN,vW,vT; out float vL;
mat4x3 bone(int i){ vec4 a=uB[i*3],b=uB[i*3+1],c=uB[i*3+2]; return mat4x3(a.x,b.x,c.x,a.y,b.y,c.y,a.z,b.z,c.z,a.w,b.w,c.w); }
void main(){ mat4x3 m=bone(int(aJ.x))*aW.x+bone(int(aJ.y))*aW.y+bone(int(aJ.z))*aW.z+bone(int(aJ.w))*aW.w;
 float h=uShell; vec3 p=position+aN*(-.0008+aL*uFurLen*h*.62)+aG*aL*uFurLen*h*(.45+.5*h);
 vec3 w=m*vec4(p,1.); mat3 r=mat3(m); vN=normalize(r*aN); vT=normalize(r*normalize(aG*1.1+aN*.55)); vW=w; vUv=aUv; vFuv=aFuv; vL=aL;
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const FS = /* glsl */`
uniform sampler2D uMap,uFurN; uniform float uShell; uniform vec3 uTint; in vec2 vUv,vFuv; in vec3 vN,vW,vT; in float vL;
void main(){ float h=uShell; vec3 N=normalize(vN); if(!gl_FrontFacing) discard;
 vec4 f=texture(uFurN,vFuv*uFurS); float keep=1.; 
 if(h>0.){ float strand=f.r; float need=pow(h,.75)*(.80+.25*f.g); if(vL<.0012||strand<need) discard; }
 vec3 alb=texture(uMap,vUv).rgb; alb=pow(alb,vec3(2.2))*uTint; float lum=dot(alb,vec3(.3,.6,.1)); alb=mix(vec3(lum),alb,.80)*1.10;
 alb*=mix(vec3(1.),vec3(.72+.55*f.b),step(.0012,vL)); alb=mix(alb,alb*vec3(1.12,1.02,.9),f.b*.4);
 float fl=clamp(vL/.01,0.,1.); float occ=mix(1.,mix(.34,1.08,h),fl);
 vec3 VV=normalize(cameraPosition-vW); vec3 T=normalize(vT+N*(f.g-.5)*.5);
 Amb a=probeAmb(vW,N); float sh=sunShadow(vW+N*.004,normalize(N+uSunDir*1.3));
 float tl=dot(T,uSunDir),tv=dot(T,VV); float st=sqrt(max(0.,1.-tl*tl)),sv=sqrt(max(0.,1.-tv*tv));
 float nl=dot(N,uSunDir); float wrap=clamp((nl+.35)/1.35,0.,1.);
 vec3 dif=alb*(wrap*mix(.75,st,.5)); float s1=pow(max(0.,st*sv-tl*tv),26.),s2=pow(max(0.,st*sv-tl*tv),70.);
 vec3 spec=(vec3(.045)*s1+alb*.5*s2)*clamp(nl*2.+.3,0.,1.);
 float back=pow(clamp(dot(-VV,uSunDir)*.5+.5,0.,1.),5.)*pow(1.-max(dot(N,VV),0.),1.6)*(.25+h)*fl;
 vec3 c=(dif/PI*1.15+spec+(alb*.9+.05)*back*.55)*uSunCol*sh*occ;
 float down=mix(1.,.62,clamp(-N.y,0.,1.)); vec3 am=ambient(a,N); float rim=pow(1.-max(dot(N,VV),0.),3.);
 c+=alb*am*occ*down*1.05+am*rim*.045*occ*down;
 if(uTN>0) c+=torches(vW,N,VV,alb,.6,.04,.35,false)*occ; put(c,vW,1.); }`;

export class Cat {
  constructor(world, main = true, shells = 14) {
    this.world = world; this.main = main; this.shells = shells; this.pos = V(); this.yaw = 0; this.vel = V(); this.speed = 0; this.state = 'ground'; this.pose = 'stand'; this.t = 0; this.idle = 0;
    this.phase = 0; this.ground = 0; this.lookYaw = 0; this.lookPitch = 0; this.blink = 0; this.blinkT = 2; this.eye = 1; this.group = new THREE.Group(); this.events = [];
    this.p = null; this.breath = 0; this.turn = 0; this.actT = 0;
  }
  async load(base, tint) {
    const [buf, rig] = await (Cat.data ||= Promise.all([fetch(base + 'cat.bin').then(r => r.arrayBuffer()), fetch(base + 'rig.json').then(r => r.json())]));
    const h = new Uint32Array(buf, 0, 2), n = h[0], ni = h[1]; let o = 8;
    const F = (c) => { const a = new Float32Array(buf, o, n * c); o += n * c * 4; return new THREE.BufferAttribute(a, c); };
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', F(3)); g.setAttribute('aN', F(3)); g.setAttribute('aUv', F(2)); g.setAttribute('aFuv', F(2)); g.setAttribute('aG', F(3)); g.setAttribute('aL', F(1)); g.setAttribute('aW', F(4));
    g.setAttribute('aJ', new THREE.BufferAttribute(new Uint8Array(buf, o, n * 4), 4)); o += n * 4; g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(o, o + ni * 2)), 1));
    this.names = rig.names; this.ix = Object.fromEntries(rig.names.map((x, i) => [x, i]));
    this.rest = {}; rig.bones.forEach(([b, p, a, c]) => this.rest[b] = { p, h: V(...a), t: V(...c), d: V(...c).sub(V(...a)), len: 0 }); for (const b in this.rest) this.rest[b].len = this.rest[b].d.length();
    this.B = Array.from({ length: 96 }, () => new THREE.Vector4()); this.bp = {}; this.bq = {}; for (const b of this.names) { this.bp[b] = this.rest[b].h.clone(); this.bq[b] = Q(); }
    const tl = new THREE.TextureLoader(), map = await (Cat.map ||= tl.loadAsync(base + 'cat.jpg')); map.flipY = false; map.anisotropy = 4; map.colorSpace = THREE.NoColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
    U.uFur.value ??= furNoise();
    this.shared = { uB: { value: this.B }, uMap: { value: map }, uFurN: U.uFur, uTint: { value: tint || V(1, 1, 1) }, uFurLen: { value: 1 } };
    this.meshes = [];
    for (let i = 0; i <= this.shells; i++) {
      const m = new THREE.Mesh(g, mat({ vs: VS, fs: FS, defines: { uFurS: '14.0' }, catBias: .0009, uniforms: { ...this.shared, uShell: { value: i / this.shells } } })); m.frustumCulled = false; m.renderOrder = 5 + i; this.meshes.push(m); this.group.add(m);
    }
    this.depth = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;\n' + VS.replace('gl_Position=', 'gl_Position='), fragmentShader: 'precision highp float;out vec4 o;void main(){o=vec4(1);}', uniforms: { ...this.shared, uShell: { value: .45 } }, side: THREE.DoubleSide })); this.depth.frustumCulled = false;
    this.buildFace(); this.feet = {}; for (const k of ['HL', 'FL', 'HR', 'FR']) this.feet[k] = { p: V(), from: V(), to: V(), swing: 0, down: true, lift: 0, pitch: 0, home: k[0] == 'F' ? this.rest['hand_' + k[1]].t.clone() : this.rest['meta_' + k[1]].t.clone() };
    this.tail = Array.from({ length: 9 }, () => ({ p: V(), v: V() })); this.reset(); return this;
  }
  buildFace() {
    const eyeVS = /* glsl */`uniform mat4 uH; uniform vec3 uE; out vec3 vN,vW,vO; void main(){ vO=normal; vec3 p=uE+position; vW=(uH*vec4(p,1.)).xyz; vN=mat3(uH)*normal; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);} `;
    const eyeFS = /* glsl */`uniform vec3 uGaze,uTint; uniform float uPupil,uBlink,uSide; in vec3 vN,vW,vO;
     void main(){ vec3 g=normalize(uGaze),n=normalize(vO); vec3 r=normalize(cross(vec3(0,1,0),g)),u=cross(g,r); vec2 q=vec2(dot(n,r),dot(n,u)); float d=length(q), f=dot(n,g);
      float lid=mix(.62,-.75,uBlink), low=mix(-.60,-.70,uBlink); float slant=n.x*uSide*.35*(1.-uBlink); if(n.y>lid+slant||n.y<low+slant*.6) { vec3 N=normalize(vN); Amb a=probeAmb(vW,N); vec3 al=mix(vec3(.30,.14,.07),vec3(.62,.33,.18),uBlink)*uTint*(1.-.75*uBlink*smoothstep(.09,.0,abs(n.y+.66))); put(al*(ambient(a,N)+uSunCol*max(dot(N,uSunDir),0.)*sunShadow(vW,N)/PI),vW,1.); return; }
      float ang=atan(q.y,q.x); float ir=smoothstep(.80,.72,d); float pw=mix(.10,.62,uPupil),ph=.66; float pup=smoothstep(1.05,.93,length(q/vec2(pw,ph))); 
      vec3 iris=mix(vec3(.62,.40,.06),vec3(.42,.46,.10),smoothstep(.2,.75,d)); iris*=.75+.35*sin(ang*41.+sin(ang*17.)*2.)*.3+.1; iris*=mix(.45,1.,smoothstep(.78,.6,d));
      vec3 al=mix(vec3(.05,.035,.03),iris,ir)*(1.-pup*.985); vec3 N=normalize(vN),VV=normalize(cameraPosition-vW); Amb a=probeAmb(vW,N); float sh=sunShadow(vW,N);
      float sock=smoothstep(lid+slant,lid+slant-.35,n.y); vec3 c=lit(al,N,VV,.07,.04,vW,a,sh)*mix(.45,1.,sock); vec3 R=reflect(-VV,N); c+=skyTex(normalize(vec3(R.x,abs(R.y)+.05,R.z)),0.)*step(0.,R.y)*(.03+.5*pow(1.-max(dot(N,VV),0.),5.))*a.sky*1.5; put(c,vW,1.); }`;
    this.head = { value: new THREE.Matrix4() }; this.gaze = { value: V(0, 0, 1) }; this.pupil = { value: .3 }; this.blinkU = { value: 0 };
    const sg = new THREE.SphereGeometry(.0089, 28, 20);
    for (const s of [1, -1]) { const m = new THREE.Mesh(sg, mat({ vs: eyeVS, fs: eyeFS, catBias: .008, uniforms: { uTint: this.shared.uTint, uH: this.head, uE: { value: V(.0172 * s, .2768, .3478) }, uGaze: this.gaze, uPupil: this.pupil, uBlink: this.blinkU, uSide: { value: s } } })); m.frustumCulled = false; this.group.add(m); }
    // whiskers: thin camera-facing ribbons
    const P = [], T = [], S = [], I = []; const rnd = (i) => { const x = Math.sin(i * 127.1) * 43758.5; return x - Math.floor(x); };
    let k = 0; for (const s of [1, -1]) for (let i = 0; i < 11; i++) { const row = i % 4, col = i / 4 | 0, brow = i > 8; const a = brow ? V(.014 * s, .292, .346) : V((.0125 + col * .0035) * s, .2525 - row * .0028, .3665 - col * .0045);
      const len = brow ? .034 : .05 + rnd(i + s) * .022 - col * .006, dir = brow ? V(.45 * s, 1, .1) : V(1 * s, .16 - row * .13 + rnd(i * 3) * .1, .12 - col * .2); dir.normalize(); const n = 7;
      for (let j = 0; j < n; j++) { const t = j / (n - 1); const c = a.clone().addScaledVector(dir, len * t); c.y -= t * t * len * (brow ? -.1 : .28); c.z -= t * t * len * .25; const d = dir.clone(); d.y -= 2 * t * .28; const w = .00028 * (1 - t * .85); for (const e of [-1, 1]) { P.push(c.x, c.y, c.z); T.push(d.x, d.y, d.z); S.push(e * w); } if (j) { const b = k + j * 2; I.push(b - 2, b - 1, b, b - 1, b + 1, b); } } k += n * 2; }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); wg.setAttribute('aT', new THREE.Float32BufferAttribute(T, 3)); wg.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); wg.setIndex(I);
    const wm = new THREE.Mesh(wg, mat({ side: THREE.DoubleSide, transparent: true, depthWrite: false, vs: `uniform mat4 uH; in vec3 aT; in float aS; out vec3 vW; void main(){ vec3 w=(uH*vec4(position,1.)).xyz; vec3 t=mat3(uH)*aT; vec3 v=cameraPosition-w; float px=length(v)*.00045; vec3 s=normalize(cross(t,v)); w+=s*sign(aS)*max(abs(aS),px*.5); vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fs: `in vec3 vW; void main(){ Amb a=probeAmb(vW,vec3(0,1,0)); put(vec3(.8)*(ambient(a,vec3(0,1,0))+uSunCol*.25*sunShadow(vW,uSunDir)),vW,.55); }`, uniforms: { uH: this.head } })); wm.frustumCulled = false; wm.renderOrder = 30; this.group.add(wm);
  }
  reset(x, y, z, yaw) {
    if (x !== undefined) { this.pos.set(x, y, z); this.yaw = yaw || 0; } this.speed = 0; this.vel.set(0, 0, 0); this.state = 'ground'; this.pose = 'stand'; this.idle = 0; this.p = null;
    for (const k in this.feet) { const f = this.feet[k]; this.toWorld(f.home, f.p); f.p.y = this.gy(f.p.x, f.p.z) + f.home.y; f.from.copy(f.p); f.to.copy(f.p); f.down = true; }
    for (let i = 0; i < 9; i++) { const b = i < 8 ? this.rest['tail' + i].h : this.rest.tail7.t; this.toWorld(b, this.tail[i].p); this.tail[i].v.set(0, 0, 0); }
  }
  gy(x, z) { return this.world.height(x, z, this.pos.y + .22, this.pos.y); }
  toWorld(v, out) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return out.set(this.pos.x + v.x * c + v.z * s, this.pos.y + v.y, this.pos.z - v.x * s + v.z * c); }
  // targets that describe each resting pose; everything between is blended
  static poses = {
    stand: { ph: 0, pp: 0, cp: 0, np: 0, hp: 0, hz: 0, fz: 0, mz: 0, meta: 0, fr: 0, hr: 0, wag: 1, tail: 0, body: 0, fold: 0 },
    crouch: { ph: -.085, pp: -.10, cp: .10, np: .35, hp: -.35, hz: .035, fz: -.02, mz: -.01, meta: .5, fr: 0, hr: 0, wag: .3, tail: 0, body: 0, fold: 0 },
    sit: { ph: -.146, pp: -.88, cp: -.30, np: -.40, hp: .72, hz: .055, fz: -.145, mz: -.05, meta: 1.32, fr: -.004, hr: .012, wag: .5, tail: 1, body: 0, fold: 0 },
    lie: { ph: -.143, pp: .02, cp: -.06, np: -.45, hp: .18, hz: .07, fz: -.055, mz: 0, meta: 1.38, fr: -.004, hr: .02, wag: .35, tail: 1, body: 0, fold: 1 },
    sleep: { ph: -.143, pp: .02, cp: -.04, np: .34, hp: -.10, hz: .07, fz: -.055, mz: 0, meta: 1.38, fr: -.004, hr: .02, wag: 0, tail: 1.25, body: 0, fold: 1 },
    stretch: { ph: .012, pp: .34, cp: .40, np: -.75, hp: .15, hz: -.03, fz: .115, mz: -.02, meta: -.1, fr: 0, hr: 0, wag: .4, tail: -1, body: 0, fold: 0 },
  };
  act(name) { this.pose = name; this.actT = 0; }
  jump(to) { // to: world point {x,y,z}
    if (this.state !== 'ground') return; this.jumpTo = V(to.x, to.y, to.z); this.state = 'crouch'; this.stT = 0; this.act('crouch'); this.jumpFrom = this.pos.clone(); this.yawTo = Math.atan2(to.x - this.pos.x, to.z - this.pos.z);
  }
  // want: desired velocity {x,z} in m/s
  update(dt, want) {
    dt = Math.min(dt, .05); this.t += dt; const W = this.world; const wl = Math.hypot(want.x, want.z); this.moved = false;
    let turnRate = 0;
    if (this.state === 'ground') {
      const target = this.pose === 'stand' ? wl : 0; this.speed = damp(this.speed, target, target > this.speed ? 5 : 8, dt); if (this.speed < .02) this.speed = 0;
      if (wl > .05 && this.pose !== 'stand') { if (this.pose === 'sleep' || (this.pose === 'lie' && this.idle > 14 && !this.stretched)) { this.act('stretch'); this.stretched = true; } else if (this.pose !== 'stretch' || this.actT > 1.5) this.act('stand'); }
      if (this.pose === 'stretch' && this.actT > 2.4) this.act('stand');
      if (wl > .05 && this.pose === 'stand') { const y = Math.atan2(want.x, want.z); let d = ((y - this.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; const mx = lerp(3.4, 5.5, clamp(this.speed / 3, 0, 1)); turnRate = clamp(d * 6, -mx, mx); this.yaw += turnRate * dt; this.idle = 0; this.stretched = false; const al = Math.max(0, Math.cos(d)); this.speed *= lerp(1, al, 1 - Math.exp(-6 * dt)); } else this.idle += dt;
      if (this.speed > 0) { const dx = Math.sin(this.yaw) * this.speed * dt, dz = Math.cos(this.yaw) * this.speed * dt; const r = W.move(this.pos, dx, dz, this.yaw); this.block = r.block; this.edge = r.edge; const ax = r.x - this.pos.x, az = r.z - this.pos.z; const real = Math.hypot(ax, az) / dt; if (real < this.speed * .5) this.speed = lerp(this.speed, real, .3); this.vel.set(ax / dt, 0, az / dt); this.pos.x = r.x; this.pos.z = r.z; this.moved = true; } else { this.vel.set(0, 0, 0); this.block = null; this.edge = null; }
      const g = W.height(this.pos.x, this.pos.z, this.pos.y + .3, this.pos.y); this.pos.y = damp(this.pos.y, g, 14, dt); if (Math.abs(this.pos.y - g) < .001) this.pos.y = g;
      this.autoPose(wl);
    } else if (this.state === 'crouch') {
      this.stT += dt; let d = ((this.yawTo - this.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; this.yaw += d * (1 - Math.exp(-12 * dt)); this.speed = damp(this.speed, 0, 10, dt); this.vel.set(0, 0, 0);
      if (this.stT > (this.jumpTo.y > this.pos.y + .3 ? .42 : .26)) { this.state = 'air'; this.stT = 0; this.jumpFrom.copy(this.pos); const dy = this.jumpTo.y - this.pos.y, dist = Math.hypot(this.jumpTo.x - this.pos.x, this.jumpTo.z - this.pos.z); this.apex = Math.max(this.pos.y, this.jumpTo.y) + (dy > .2 ? .10 : .13 + dist * .05); const g = 9.8; const v0 = Math.sqrt(2 * g * (this.apex - this.pos.y)); this.v0 = v0; this.airT = v0 / g + Math.sqrt(2 * Math.max(.01, this.apex - this.jumpTo.y) / g); this.events.push('jump'); }
    } else if (this.state === 'air') {
      this.stT += dt; const t = Math.min(this.stT, this.airT), k = t / this.airT; this.pos.x = lerp(this.jumpFrom.x, this.jumpTo.x, k); this.pos.z = lerp(this.jumpFrom.z, this.jumpTo.z, k); this.pos.y = this.jumpFrom.y + this.v0 * t - 4.9 * t * t; this.vy = this.v0 - 9.8 * t; this.air = k;
      if (k >= 1) { this.pos.copy(this.jumpTo); this.state = 'land'; this.stT = 0; this.landV = Math.min(1, Math.abs(this.vy) / 5); this.events.push('land'); for (const f of ['HL', 'FL', 'HR', 'FR']) { const F = this.feet[f]; this.toWorld(F.home, F.p); F.p.y = this.gy(F.p.x, F.p.z) + F.home.y; F.down = true; } this.act('stand'); this.p.ph = -.05 - .07 * this.landV; }
    } else if (this.state === 'held') { this.air = .5; this.jumpTo = this.jumpFrom = this.pos; this.vy = 0; this.speed = 0; this.vel.set(0, 0, 0);
    } else if (this.state === 'land') { this.stT += dt; if (this.stT > .16) { this.state = 'ground'; } }
    this.turn = damp(this.turn, turnRate, 8, dt); this.actT += dt; this.blendPose(dt); this.gait(dt); this.solve(dt); this.upload();
  }
  autoPose(wl) {
    if (this.manual || wl > .05) return; const i = this.idle;
    if (this.pose === 'stand' && i > 5) this.act('sit'); else if (this.pose === 'sit' && i > 24) this.act('lie'); else if (this.pose === 'lie' && i > 46) this.act('sleep');
  }
  blendPose(dt) {
    const T = Cat.poses[this.pose]; if (!this.p) this.p = { ...T }; const k = this.pose === 'crouch' ? 11 : this.state === 'land' ? 9 : this.pose === 'stand' ? 5 : 3.2; for (const n in T) this.p[n] = damp(this.p[n], T[n], n === 'ph' && this.pose === 'stand' ? 9 : k, dt);
    const g = this.pose === 'sit' && this.idle > 9 && this.idle < 20; this.groom = damp(this.groom || 0, g ? 1 : 0, 3, dt);
  }
  gait(dt) {
    const v = this.speed, F = this.feet, p = this.p; const wk = clamp(v / .25, 0, 1), tr = smooth(clamp((v - 1.1) / .8, 0, 1)), ga = smooth(clamp((v - 2.9) / .8, 0, 1)); this.wk = wk; this.tr = tr; this.ga = ga;
    const stride = v < 1.4 ? .30 + v * .16 : v < 3 ? .52 + (v - 1.4) * .26 : .94 + (v - 3) * .34; const turning = Math.abs(this.turn) * .11; const freq = Math.max(v, turning) / stride; const duty = lerp(lerp(.66, .48, tr), .34, ga); this.freq = freq; this.duty = duty;
    this.phase = (this.phase + freq * dt) % 1;
    const off = { HL: 0, FL: lerp(lerp(.22, .5, tr), .52, ga), HR: lerp(lerp(.5, .5, tr), .11, ga), FR: lerp(lerp(.72, 0, tr), .64, ga) }; if (tr > .5 && ga < .5) off.FR = lerp(1, 1, 1);
    const active = Math.max(v, turning) > .04 && this.state === 'ground';
    for (const k in F) { const f = F[k], hind = k[0] === 'H', s = k[1] === 'L' ? 1 : -1; const h = V(f.home.x + s * (hind ? p.hr : p.fr), f.home.y, f.home.z + (hind ? p.hz : p.fz)); h.x *= lerp(1, .62, wk * (1 - ga)); f.h = h;
      if (this.state === 'air' || this.state === 'held') { f.air = true; continue; }
      if (active) { const ph = (this.phase + off[k]) % 1; const inSwing = ph > duty; if (inSwing) { const t = (ph - duty) / (1 - duty); if (f.down) { f.down = false; f.from.copy(f.p); }
            const tStance = duty / freq, tLeft = (1 - t) * (1 - duty) / freq; const ly = this.yaw + this.turn * (tLeft + tStance * .5) * .8; const c = Math.cos(ly), sn = Math.sin(ly); const adv = v * (tLeft + tStance * .5); f.to.set(this.pos.x + this.vel.x / Math.max(v, .01) * adv + h.x * c + h.z * sn, 0, this.pos.z + this.vel.z / Math.max(v, .01) * adv - h.x * sn + h.z * c); f.to.y = this.gy(f.to.x, f.to.z) + h.y;
            const e = smooth(clamp(t * 1.04, 0, 1)); f.p.lerpVectors(f.from, f.to, e); const up = Math.max(0, f.to.y - f.from.y); f.lift = Math.sin(Math.PI * Math.pow(t, .8)); f.p.y = lerp(f.from.y, f.to.y, smooth(clamp(t * (up > .04 ? 1.8 : 1.1), 0, 1))) + f.lift * (lerp(.030, .055, tr) + ga * .02 + up * .4); f.pitch = lerp(1.25, -.18, smooth(clamp(t * 1.15, 0, 1))) * (hind ? .8 : 1.05);
          } else { if (!f.down) { f.down = true; f.lift = 0; this.events.push(v > 1.6 ? 'step2' : 'step'); f.hit = this.t; } const t = ph / duty; f.pitch = t > .72 ? smooth((t - .72) / .28) * (hind ? .75 : .55) : lerp(-.1, 0, clamp(t * 6, 0, 1)); }
      } else { // settle with small corrective steps
        const w = this.toWorld(h, V()); w.y = this.gy(w.x, w.z) + h.y; const d = Math.hypot(w.x - f.p.x, w.z - f.p.z); f.settle ??= 0; if (f.settle <= 0 && d > .012) { const busy = Object.values(F).filter(o => o.settle > 0).length; if (busy < (this.pose === 'stand' ? 1 : 2)) { f.settle = 1; f.from.copy(f.p); f.down = false; } }
        if (f.settle > 0) { f.settle -= dt * 4.2; const t = 1 - Math.max(0, f.settle); f.to.copy(w); f.p.lerpVectors(f.from, w, smooth(t)); f.p.y += Math.sin(Math.PI * t) * .018; f.pitch = Math.sin(Math.PI * t) * .4; if (f.settle <= 0) { f.down = true; } } else { f.pitch = damp(f.pitch, 0, 8, dt); f.p.y = damp(f.p.y, w.y, 12, dt); f.down = true; } } }
  }
  basis(d, h, out) { // rotation that has +Y along d and X as near h as possible
    const y = d.clone().normalize(), z = V().crossVectors(h, y).normalize(), x = V().crossVectors(y, z); return out.makeBasis(x, y, z);
  }
  aim(bone, from, to, hinge, restHinge) { const m = new THREE.Matrix4(), r = new THREE.Matrix4(); this.basis(V().subVectors(to, from), hinge, m); this.basis(this.rest[bone].d, restHinge || AX, r); this.bp[bone].copy(from); this.bq[bone].setFromRotationMatrix(m.multiply(r.transpose())); }
  ik(a, c, l1, l2, pole) { const d = V().subVectors(c, a); let L = d.length(); const mx = (l1 + l2) * .995; if (L > mx) { d.multiplyScalar(mx / L); c = a.clone().add(d); L = mx; } L = Math.max(L, Math.abs(l1 - l2) * 1.05 + .001); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)); d.normalize(); const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return { mid: a.clone().addScaledVector(d, x).addScaledVector(p, y), end: c }; }
  solve(dt) {
    const R = this.rest, bp = this.bp, bq = this.bq, p = this.p, F = this.feet, ph = this.phase * 2 * Math.PI, { wk, tr, ga } = this; this.breath += dt * (this.pose === 'sleep' ? 1.5 : 2.6 + this.speed * 2); const br = Math.sin(this.breath);
    const air = this.state === 'air' || this.state === 'held', k = this.air || 0;
    // terrain pitch from planted feet
    const fy = (F.FL.down || F.FR.down) ? 0 : 0; const c = Math.cos(this.yaw), s = Math.sin(this.yaw); const gF = this.gy(this.pos.x + s * .16, this.pos.z + c * .16), gB = this.gy(this.pos.x - s * .12, this.pos.z - c * .12); let slope = Math.atan2(clamp(gF - gB, -.2, .2), .28); if (air) slope = 0; this.slope = damp(this.slope || 0, slope, 9, dt); this.lift = damp(this.lift || 0, air ? 0 : (gF + gB) / 2 - this.pos.y, 10, dt);
    const qY = Q().setFromAxisAngle(AY, this.yaw), q = Q(), q2 = Q(); const bend = clamp(this.turn * .13, -.5, .5) + p.body * 1.2; this.bend = damp(this.bend || 0, bend, 6, dt);
    const bobW = -Math.cos(2 * ph + .6) * .0035 * wk * (1 - tr), bobT = -Math.cos(2 * ph) * .009 * tr * (1 - ga), bobG = Math.sin(ph + 1.2) * .022 * ga; const gp = Math.sin(ph) * .20 * ga; // gallop flexion
    let airP = 0; if (air) { const up = this.jumpTo.y - this.jumpFrom.y; airP = lerp(up > .3 ? -.95 : -.35, .38, smooth(k)); this.airP = airP; } else this.airP = damp(this.airP || 0, 0, 12, dt);
    const base = V(0, R.pelvis.h.y + p.ph + this.lift + bobW + bobT + bobG - ga * .02 + (1 - wk) * br * .0006, R.pelvis.h.z + p.mz); if (air) base.y += .02;
    const roll = Math.sin(ph) * .035 * wk * (1 - ga);
    // pelvis & chest orientation
    const Rp = qY.clone().multiply(Q().setFromAxisAngle(AY, -this.bend * .55 + Math.sin(ph) * .05 * wk * (1 - ga))).multiply(RX(q, p.pp - this.slope + gp + this.airP)).multiply(q2.setFromAxisAngle(AZ, roll + p.body * .5));
    const Rc = qY.clone().multiply(Q().setFromAxisAngle(AY, this.bend * .75 - Math.sin(ph) * .04 * wk * (1 - ga))).multiply(RX(q, p.cp - this.slope - gp * .9 + this.airP * .85)).multiply(q2.setFromAxisAngle(AZ, -roll * .8 + p.body * .25));
    const P0 = this.toWorld(base, V()); // rotate about mid-body so slopes and pitches stay centred
    const chain = [['pelvis', 0], ['spine1', .33], ['spine2', .7], ['chest', 1]]; let at = P0; for (const [b, w] of chain) { bq[b].copy(Rp).slerp(Rc, w); bp[b].copy(at); at = at.clone().add(R[b].d.clone().applyQuaternion(bq[b])); }
    // when standing, slide body so that chest height is right for the front legs
    if (!air) { const want = this.pos.y + this.lift + Math.tan(this.slope) * .1 + R.chest.h.y + (this.pose === 'sit' ? .012 : p.ph) + bobW * .6 - bobT + (p.cp < -.4 ? .0 : 0); this.dbg = bp.chest.y - want; }
    const lowest = V(); // keep belly off the ground when lying is handled by ph
    // neck + head: head keeps level and looks where it wants
    const tgt = this.look || null; let ly = 0, lp = 0; if (tgt && !air) { const d = V().subVectors(tgt, bp.head); const y = Math.atan2(d.x, d.z) - this.yaw - this.bend * .75; ly = clamp(((y + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, -1.25, 1.25); lp = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -.8, .7); } else { ly = this.wanderYaw || 0; lp = this.wanderPitch || 0; }
    ly += clamp(this.turn * .22, -.6, .6); if (this.pose === 'sleep') { ly = .55; lp = 0; } this.lookYaw = damp(this.lookYaw, ly, 5, dt); this.lookPitch = damp(this.lookPitch, lp, 5, dt);
    const gr = this.groom || 0, lick = Math.sin(this.t * 9) * gr; const walkN = lerp(.10, .22, ga) * wk;
    const Rn = Rc.clone().multiply(Q().setFromAxisAngle(AY, this.lookYaw * .45)).multiply(RX(q, p.np + walkN * .6 + this.lookPitch * .35 + gr * .75 - (air ? airP * .3 : 0)));
    const level = qY.clone().multiply(Q().setFromAxisAngle(AY, this.bend * .9 + this.lookYaw + gr * .25)).multiply(RX(q, .06 + this.lookPitch + (p.np > .5 ? .25 : 0) + gr * .55 + lick * .10 + (this.pose === 'stretch' ? -.2 : 0) + Math.sin(2 * ph) * .015 * wk)).multiply(Q().setFromAxisAngle(AZ, this.pose === 'sleep' ? .35 : (this.tilt || 0)));
    bq.neck.copy(Rn); bp.neck.copy(at); at = at.clone().add(R.neck.d.clone().applyQuaternion(Rn)); bq.head.copy(level); bp.head.copy(at);
    for (const S of ['L', 'R']) { const e = 'ear_' + S, sg = S === 'L' ? 1 : -1; bp[e].copy(bp.head).add(R[e].h.clone().sub(R.head.h).applyQuaternion(level)); const tw = (this['tw' + S] = damp(this['tw' + S] || 0, 0, 14, dt)); if (Math.random() < dt * .12) this['tw' + S] = 1; const back = ga * .5 + (this.pose === 'crouch' ? .1 : 0) + (this.pose === 'sleep' ? .1 : 0); bq[e].copy(level).multiply(Q().setFromAxisAngle(AZ, -sg * (tw * .35 + back * .4))).multiply(RX(q, -back)); }
    // front legs
    for (const S of ['L', 'R']) { const f = F['F' + S], sg = S === 'L' ? 1 : -1; const sc = 'scap_' + S, ua = 'uarm_' + S, fa = 'farm_' + S, ha = 'hand_' + S; let foot = f.p.clone(); let pitch = f.pitch;
      if (air) { const up = k < .55 ? smooth(k / .55) : 1, reach = k > .5 ? smooth((k - .5) / .5) : 0; const o = V(f.home.x * .9, lerp(.07, .02, reach) - .0, lerp(.24, .30, reach)); foot = bp.chest.clone().add(V(o.x, o.y - .16 - .02 * reach, o.z - .17).applyQuaternion(Q().copy(Rc).slerp(qY, .4))); pitch = lerp(1.3 * up, .1, reach); f.p.copy(foot); }
      if (p.fold > .02 && !air) { pitch += 0; }
      const lk = S === 'L' ? gr : 0; if (lk > .01) { const m = bp.head.clone().add(V(.006, -.058, .092 + lick * .006).applyQuaternion(level)); foot.lerp(m, smooth(lk)); pitch = lerp(pitch, .9, lk); }
      const top = bp.chest.clone().add(R[sc].h.clone().sub(R.chest.h).applyQuaternion(Rc)); const loc = V().subVectors(foot, top).applyQuaternion(qY.clone().invert()); const load = f.down && !air ? 1 : 0; f.load = damp(f.load ?? 1, load, 14, dt); top.y += (f.load - .5) * .012 * wk; // shoulder blades rise in turn
      const rel = clamp((loc.z - .045) * 1.9, -.5, .55); const Rs = Rc.clone().multiply(RX(q, -rel - p.fold * .5)); bp[sc].copy(top); bq[sc].copy(Rs); const sh = top.clone().add(R[sc].d.clone().applyQuaternion(Rs));
      const Rh = qY.clone().multiply(RX(q, pitch + p.fold * -.0)); const off = R[ha].d.clone().applyQuaternion(Rh); let wr = foot.clone().sub(off); if (p.fold > .02) { wr.y = lerp(wr.y, foot.y + .018, p.fold); }
      const pole = V(sg * .10 + p.fold * sg * .25, 0, -1).applyQuaternion(qY); const r = this.ik(sh, wr, R[ua].len, R[fa].len, pole); const hinge = V(1, 0, 0).applyQuaternion(qY); this.aim(ua, sh, r.mid, hinge); this.aim(fa, r.mid, r.end, hinge); this.aim(ha, r.end, foot, hinge); }
    // hind legs
    for (const S of ['L', 'R']) { const f = F['H' + S], sg = S === 'L' ? 1 : -1; const th = 'thigh_' + S, sn = 'shin_' + S, me = 'meta_' + S, to = 'toe_' + S; let foot = f.p.clone(), pitch = f.pitch;
      if (air) { const ex = 1 - smooth(clamp(k / .35, 0, 1)), rch = smooth(clamp((k - .6) / .4, 0, 1)); const o = V(f.home.x * .95, 0, 0).add(V(0, -.12 - ex * .07, -.10 * ex + .03 + rch * .05)); foot = bp.pelvis.clone().add(o.applyQuaternion(Q().copy(Rp).slerp(qY, .25))); pitch = .9 * ex + .5 * (1 - rch); f.p.copy(foot); }
      const hip = bp.pelvis.clone().add(R[th].h.clone().sub(R.pelvis.h).applyQuaternion(Rp)); const loc = V().subVectors(foot, hip).applyQuaternion(qY.clone().invert());
      const mp = pitch * .8 + clamp(-(loc.z + .02) * 1.6, -.25, .6) - p.meta; const Rm = qY.clone().multiply(RX(q, mp)); let hk = foot.clone().sub(R[me].d.clone().applyQuaternion(Rm)); const flo = foot.y + .010; if (hk.y < flo) hk.y = flo;
      const pole = V(sg * (.12 + p.fold * .35 + (p.meta > .6 ? .28 : 0)), .15, 1).applyQuaternion(qY); const r = this.ik(hip, hk, R[th].len, R[sn].len, pole); const hinge = V(1, 0, 0).applyQuaternion(qY); this.aim(th, hip, r.mid, hinge); this.aim(sn, r.mid, r.end, hinge); this.aim(me, r.end, foot, hinge); const Rt = qY.clone().multiply(RX(q, pitch * .75)); bp[to].copy(foot); bq[to].copy(Rt); }
    this.solveTail(dt, Rp); this.head.value.compose(bp.head, bq.head, V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-R.head.h.x, -R.head.h.y, -R.head.h.z));
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = 2 + Math.random() * 5; this.blinkP = 1; } this.blinkP = Math.max(0, (this.blinkP || 0) - dt * 5.5); const shut = this.pose === 'sleep' ? 1 : this.pose === 'lie' ? clamp((this.idle - 30) / 12, 0, .75) : this.slow || 0; this.blinkU.value = Math.max(Math.sin(this.blinkP * Math.PI), damp(this.blinkU.value, shut, 3, dt));
    this.gaze.value.set(clamp(this.lookYaw * .3, -.35, .35), clamp(-this.lookPitch * .25, -.25, .25), 1).normalize();
    if (this.main) { const a = U.uCatA.value; a[0].set(bp.spine1.x, bp.spine1.y - .02, bp.spine1.z, .092); a[1].set(bp.chest.x, bp.chest.y - .02, bp.chest.z, .085); a[2].set(bp.head.x, bp.head.y, bp.head.z, .055); a[3].set(bp.pelvis.x, bp.pelvis.y - .03, bp.pelvis.z, .085); let i = 4; for (const k in F) { const q = F[k].p; a[i++].set(q.x, q.y + .010, q.z, .023); } }
  }
  solveTail(dt, Rp) { // soft chain: wants a curve, gets dragged by the body
    const R = this.rest, T = this.tail, p = this.p; const b = this.bp.pelvis.clone().add(R.tail0.h.clone().sub(R.pelvis.h).applyQuaternion(Rp)); T[0].p.copy(b); const sway = Math.sin(this.t * 1.1) * .5 + Math.sin(this.t * .43) * .5; const v = this.speed; const qY = Q().setFromAxisAngle(AY, this.yaw); let dir = V(0, 0, -1); const alert = this.tailUp = damp(this.tailUp ?? .4, this.happy ? 1 : v > .05 && v < 1.6 ? .55 : v >= 1.6 ? .15 : .25, 1.6, dt); const n = 8, floor = [];
    let yawA = 0, pitA = 0, dp = null; const hin = V(1, 0, 0).applyQuaternion(qY); /* carried along the tail so it never twists */ for (let i = 0; i < n; i++) { const t = i / (n - 1);
      if (p.tail > .3) { yawA = lerp(0, 2.5, Math.min(1, t * 1.1)) * p.tail * .85; pitA = lerp(-.95, .02, Math.min(1, t * 2.2)); } else if (p.tail < -.3) { pitA = .5 + t * .8; } else { pitA = lerp(-.55, .95, alert) * (1 - t * .15) + t * t * lerp(.9, -.5, alert); yawA = sway * p.wag * (.12 + t * .35) - this.bend * .8 * t + Math.sin(this.phase * 6.283 - t * 2) * .10 * this.wk; }
      const L = R['tail' + i].len; const d = V(-Math.sin(yawA) * Math.cos(pitA) * 1, Math.sin(pitA), -Math.cos(yawA) * Math.cos(pitA)).applyQuaternion(qY); const goal = T[i].p.clone().addScaledVector(d, L); const q = T[i + 1]; const k = lerp(130, 60, t), c = lerp(17, 11, t); q.v.x += ((goal.x - q.p.x) * k - (q.v.x - this.vel.x * .5) * c) * dt; q.v.y += ((goal.y - q.p.y) * k - q.v.y * c) * dt; q.v.z += ((goal.z - q.p.z) * k - (q.v.z - this.vel.z * .5) * c) * dt; q.p.addScaledVector(q.v, dt); const e = V().subVectors(q.p, T[i].p); if (e.lengthSq() < 1e-8) e.set(0, 0, -1); e.setLength(L); q.p.copy(T[i].p).add(e); const g = (this.state === 'air' || this.state === 'held' ? -99 : this.world.height(q.p.x, q.p.z, this.pos.y + .22, this.pos.y)) + .026; if (q.p.y < g) { q.p.y = g; q.v.y = Math.max(0, q.v.y); const e2 = V().subVectors(q.p, T[i].p).setLength(L); q.p.copy(T[i].p).add(e2); }
      const dn = V().subVectors(q.p, T[i].p).normalize(); if (i) hin.applyQuaternion(Q().setFromUnitVectors(dp, dn)); dp = dn; this.aim('tail' + i, T[i].p, q.p, hin); }
  }
  upload() { const m = new THREE.Matrix4(), e = m.elements; for (let i = 0; i < this.names.length; i++) { const b = this.names[i], r = this.rest[b].h; m.compose(this.bp[b], this.bq[b], ONE); const tx = e[12] - (e[0] * r.x + e[4] * r.y + e[8] * r.z), ty = e[13] - (e[1] * r.x + e[5] * r.y + e[9] * r.z), tz = e[14] - (e[2] * r.x + e[6] * r.y + e[10] * r.z); this.B[i * 3].set(e[0], e[4], e[8], tx); this.B[i * 3 + 1].set(e[1], e[5], e[9], ty); this.B[i * 3 + 2].set(e[2], e[6], e[10], tz); } }
}
const ONE = V(1, 1, 1);
function furNoise() { // strands: r = strand height, g = random bend, b = shade
  const n = 256, d = new Uint8Array(n * n * 4), rnd = Math.random; const H = new Float32Array(n * n), G = new Float32Array(n * n), C = new Float32Array(n * n);
  for (let k = 0; k < 9000; k++) { const x = rnd() * n, y = rnd() * n, h = .35 + .65 * Math.pow(rnd(), .6), g = rnd(), c = rnd(); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const px = (Math.floor(x) + i + n) % n, py = (Math.floor(y) + j + n) % n, dx = Math.floor(x) + i + .5 - x, dy = Math.floor(y) + j + .5 - y; const v = h * Math.max(0, 1 - (dx * dx + dy * dy) / 2.9); const o = py * n + px; if (v > H[o]) { H[o] = v; G[o] = g; C[o] = c; } } }
  for (let i = 0; i < n * n; i++) { d[i * 4] = H[i] * 255; d[i * 4 + 1] = G[i] * 255; d[i * 4 + 2] = C[i] * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
