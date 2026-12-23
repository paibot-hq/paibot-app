// Loads the baked town and dresses it: every surface is lit by the sun, the sky, bounced light and the lamps.
import * as THREE from 'three';
import { U, mat, SH } from './shade.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LVS = /* glsl */`in vec4 aNr,aC; in vec2 aUv,aLm; out vec2 vUv,vLm; out vec3 vN,vW,vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*aNr.xyz); vUv=aUv; vLm=aLm; vC=aC.rgb*1.6; gl_Position=projectionMatrix*viewMatrix*w; }`;
const LIGHTAMB = /* glsl */`uniform sampler2D uLA,uLB; Amb lmAmb(vec2 l){ Amb a; vec3 x=texture(uLA,l).rgb; x*=x; a.sky=x.r; a.ind=x.gb*.25; vec3 y=texture(uLB,l).rgb; a.lamp=y*y*4.; return a; }
 vec3 bump(vec3 N,vec3 wp,vec2 uv,vec2 t,float k){ vec3 dx=dFdx(wp),dy=dFdy(wp); vec2 a=dFdx(uv),b=dFdy(uv); vec3 T=dx*b.y-dy*a.y,B=dy*a.x-dx*b.x; float d=a.x*b.y-a.y*b.x; if(abs(d)<1e-12) return N; T=T/d; B=B/d; T=normalize(T-N*dot(N,T)); B=normalize(B-N*dot(N,B)); vec2 n=(t*2.-1.)*k; return normalize(T*n.x+B*n.y+N*sqrt(max(.05,1.-dot(n,n)))); }`;
const SURF = /* glsl */`uniform sampler2D uMap,uNr,uGrunge; in vec2 vUv,vLm; in vec3 vN,vW,vC;
void main(){ vec3 N0=normalize(vN); vec3 VV=normalize(cameraPosition-vW); vec2 uv=vUv*UVS; vec4 tx=texture(uMap,uv); vec3 nr=texture(uNr,uv).rgb; vec3 al=tx.rgb*vC; bool flat_=abs(N0.y)>.5;
 vec2 gp=flat_?vW.xz*.093:vec2(vW.x*N0.z-vW.z*N0.x,vW.y)*vec2(.12,.075); vec3 G=texture(uGrunge,gp).rgb; vec3 G2=texture(uGrunge,(flat_?vW.zx:vec2(vW.x*N0.z-vW.z*N0.x,vW.y))*.41+.37).rgb; float rough=nr.b;
#if KIND==0
 al*=.86+.28*G.r; al*=mix(1.,.80+.36*G.g,.8); float b=smoothstep(.62*G2.b+.30*G.r,0.,vW.y-uBase)*(1.-step(20.,vW.y)); al=mix(al,al*vec3(.46,.49,.36),b*.72); rough=mix(rough,1.,b*.5);
#elif KIND==1
 al*=.70+.60*G.r; al*=.88+.24*G2.b; float wet=smoothstep(.60,.70,G2.r*.6+G.b*.4)*.35; rough=mix(rough,.55,wet*.5); al*=1.-wet*.25;
#elif KIND==2
 al*=.80+.40*G.r; al=mix(al,al*vec3(.80,.92,.62)+vec3(.02,.025,.01),smoothstep(.55,.75,G2.b)*.5);
#elif KIND==3
 al*=.90+.2*G.r; rough=mix(rough,.8,.25);
#else
 al*=.82+.36*G.r;
#endif
 al=pow(max(al,0.),vec3(2.2)); vec3 N=bump(N0,vW,uv,nr.rg,NK); Amb a=lmAmb(vLm);
 float det=clamp(1.+(dot(N,N0)-1.)*1.6,.5,1.); a.sky*=det; a=occ(a,catAO(vW,N0)); float sh=sunShadow(vW,N0); if(dot(N0,uSunDir)<=0.) sh=0.;
 put(lit(al,N,VV,clamp(rough,.12,1.),F0,vW,a,sh),vW,1.); }`;
const PFRAG = /* glsl */`uniform sampler2D uMap,uNr; in vec2 vUv; in vec3 vN,vW,vC; void main(){ vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.); vec3 VV=normalize(cameraPosition-vW); vec3 al=vC;
#ifdef GRAIN
  { vec3 q=abs(N); vec2 g_=q.y>.6?vW.xz*mat2(.96,.28,-.28,.96):q.x>q.z?vW.zy:vW.xy; vec3 w_=texture(uMap,g_*vec2(.9,2.2)).rgb, m_=textureLod(uMap,g_,9.).rgb; al*=mix(vec3(1.),clamp(w_/max(m_,.02),.35,1.8),.8)*.95; }
#endif
#ifdef TEX
 vec4 t=texture(uMap,vUv); al*=t.rgb;
#endif
 al=pow(max(al,0.),vec3(2.2)); Amb a=probeAmb(vW,N); a=occ(a,catAO(vW,N)); put(lit(al,N,VV,ROUGH,F0,vW,a,sunShadow(vW,N)),vW,1.); }`;
const PVS = /* glsl */`in vec4 aNr,aC; in vec2 aUv; out vec2 vUv; out vec3 vN,vW,vC; uniform float uTime; void main(){ vec4 w=modelMatrix*vec4(position,1.); vec3 q=w.xyz;
#ifdef SWAY
 float k=SWAY; float g=sin(uTime*1.3+q.x*.35+q.z*.2)*.6+sin(uTime*2.9+q.x*1.7+q.z*1.1)*.4; float hh=smoothstep(.0,1.6,q.y); w.x+=k*hh*g; w.z+=k*.6*hh*sin(uTime*1.7+q.z*.8+q.x*.3); w.xyz+=k*.25*hh*vec3(sin(uTime*7.+q.x*31.+q.y*17.),cos(uTime*6.3+q.z*27.),sin(uTime*5.7+q.y*23.));
#endif
 vW=w.xyz; vN=normalize(mat3(modelMatrix)*aNr.xyz); vUv=aUv; vC=aC.rgb*1.6; gl_Position=projectionMatrix*viewMatrix*w; }`;
const LEAF = /* glsl */`uniform sampler2D uMap; in vec2 vUv; in vec3 vN,vW,vC; void main(){ vec4 t=texture(uMap,vUv); vec2 px=vUv*1024.; float lod=.5*log2(max(1e-6,max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px))))); float al=t.a*(1.+max(0.,lod)*.22); al=clamp((al-.42)/max(fwidth(al),.0001)+.5,0.,1.); if(al<.05) discard;
 vec3 N=normalize(vN),VV=normalize(cameraPosition-vW); vec3 c=pow(t.rgb*vC,vec3(2.2)); Amb a=probeAmb(vW,N); a=occ(a,catAO(vW,vec3(0,1,0))); float sh=sunShadow(vW+uSunDir*.05,normalize(N+uSunDir*2.)); float nl=dot(N,uSunDir); float tr=pow(clamp(dot(-VV,uSunDir)*.5+.5,0.,1.),3.);
 vec3 o=c*ambient(a,N)*1.05+c*uSunCol*sh*(clamp(nl*.7+.3,0.,1.)/PI+vec3(1.15,1.0,.45)*tr*.30); vec3 H=normalize(VV+uSunDir); o+=uSunCol*sh*pow(max(dot(N,H),0.),30.)*.012; if(uTN>0) o+=torches(vW,normalize(N+VV*.6),VV,c,.7,.04,.5,false); put(o,vW,al); }`;
const GLASS = /* glsl */`in vec2 vUv; in vec3 vN,vW,vC; void main(){ vec3 N=normalize(vN),V_=normalize(cameraPosition-vW); N=normalize(N+.004*vec3(sin(vW.y*9.+vW.x*3.),sin(vW.x*7.+vW.z*5.),sin(vW.y*6.))); float f=.04+.96*pow(1.-max(dot(N,V_),0.),5.); vec3 R=reflect(-V_,N); Amb a=probeAmb(vW+N*.3,N); vec3 s=skyTex(normalize(vec3(R.x,abs(R.y)+.02,R.z)),1.); float open=smoothstep(.05,.45,a.sky)*smoothstep(-.05,.45,R.y+.12); vec3 c=mix(ambient(a,N)*.16,s,open); float sp=pow(max(dot(R,uSunDir),0.),1800.)*60.*sunShadow(vW,N); float al=clamp(f+.10,0.,1.); put((c*(f+.02)+uSunCol*sp*f+ambient(a,N)*.010)/al,vW,al); }`;
// a shop seen through its open front: a room 2.6 m deep worked out per pixel, so it has depth when the cat walks past
const SHOP = /* glsl */`uniform sampler2D uMap; in vec2 vUv,vLm; in vec3 vN,vW,vC; void main(){ vec3 N=normalize(vN), R=normalize(vW-cameraPosition); const vec4 at=vec4(344.,16.,440.,270.)/2048.; vec2 q=(vUv-at.xy)/at.zw; bool ax=abs(N.x)>.5; float a=ax?vW.z:vW.x, dx=dFdx(a), dy=dFdy(a), k=(dFdx(q.x)*dx+dFdy(q.x)*dy)/max(1e-9,dx*dx+dy*dy);
  vec2 S=vec2(1./max(abs(k),.02),2.4), r=vec2((ax?R.z:R.x)*sign(k),R.y), o=q*S; const float D=2.6; float n=max(1e-3,-dot(R,N)), tb=D/n; vec2 ts=((step(0.,r)*S)-o)/(abs(r)+1e-4)*sign(r+1e-6); float t=min(tb,min(ts.x,ts.y)); vec2 h=o+r*t; float z=n*t; vec3 al; vec3 nn;
  if(t==tb){ vec2 w=h/S; float m=S.x/4.8; al=pow(textureLod(uMap,at.xy+clamp(vec2(m>.7?w.x:fract(w.x*m),w.y),.01,.99)*at.zw,1.2).rgb,vec3(2.4))*.62; nn=vec3(0,0,-1); }
  else if(ts.y<ts.x){ bool up=r.y>0.; al=up?vec3(.30,.28,.24):vec3(.085,.075,.062)*(.8+.4*step(.5,fract(h.x*2.2))*step(.5,fract(z*2.2))+.2); nn=vec3(0,up?-1:1,0); }
  else { al=pow(textureLod(uMap,at.xy+clamp(vec2(.04+z/D*.54,h.y/S.y),.01,.99)*at.zw,.8).rgb,vec3(2.5))*.6; nn=vec3(-sign(r.x),0,0); }
  vec3 P=vec3(h,z); vec3 L=vec3(clamp(h.x,S.x*.2,S.x*.8),2.25,1.3)-P; float l2=dot(L,L)+.12; vec3 lamp=vec3(1.,.90,.74)*(.25+max(0.,dot(nn,L)/sqrt(l2)))/(l2+.5); float ao=smoothstep(0.,.35,min(h.y,min(h.x,S.x-h.x)))*.45+.55;
  Amb A=lmAmb(vLm); vec3 day=ambient(A,N)*exp(-z*1.1)*.9; vec3 c=al*ao*(day+lamp*mix(.72,.36,uWin)); if(t!=tb&&r.y>0.&&ts.y<ts.x&&abs(z-1.3)<.07&&h.x>S.x*.2&&h.x<S.x*.8) c=vec3(1.,.94,.82)*mix(1.6,.6,uWin); put(c,vW,1.); }`;
const WIN = /* glsl */`uniform sampler2D uMap; in vec2 vUv,vLm; in vec3 vN,vW,vC; float h1(vec2 p){return hash12(floor(p*3.));} void main(){ vec3 N=normalize(vN),V_=normalize(cameraPosition-vW); vec4 t=texture(uMap,vUv); vec3 al=pow(t.rgb*vC,vec3(2.2))*INNER; Amb a=lmAmb(vLm); vec3 c=al*(ambient(a,N)+uSunCol*max(dot(N,uSunDir),0.)*sunShadow(vW,N)/PI*.8);
#ifdef LIT
 float on=smoothstep(0.,.25,uWin*1.6-h1(vec2(dot(vW.xz,vec2(.21,.17)),0.))*.6); c+=pow(t.rgb,vec3(1.8))*vec3(1.,.66,.34)*on*LIT;
#endif
 put(c,vW,1.); }`;
// numbers stored as 16-bit steps within each piece's own range, and indices as differences
const unq = (buf, [o, n, lo, s], k) => { const q = new Uint16Array(buf, o, n), m = n / k, a = new Float32Array(n); for (let j = 0; j < k; j++) { let v = 0; const l = lo[j], t = s[j], b = j * m; for (let i = 0; i < m; i++) { v = v + q[b + i] & 65535; a[i * k + j] = l + v * t; } } return a; };
const unx = (buf, i, n) => { if (!i) { const a = new Uint32Array(n / 4 * 6); for (let k = 0, j = 0; k < n; k += 4) { a[j++] = k; a[j++] = k + 1; a[j++] = k + 2; a[j++] = k; a[j++] = k + 2; a[j++] = k + 3; } return a; } const d = new Int32Array(buf, i[0], i[1]), a = new Uint32Array(i[1]); let v = 0; for (let k = 0; k < a.length; k++) a[k] = v += d[k]; return a; };
// geometry travels gzipped; browsers without DecompressionStream (before 2023) cannot open it
async function bin(z) {
  const r = await fetch(z); if (!r.ok) throw Error('town ' + r.status); const a = await r.arrayBuffer(), h = new Uint8Array(a, 0, 2); if (h[0] !== 0x1f || h[1] !== 0x8b) return a; // the server may have unpacked it already
  return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export class Town {
  constructor() { this.far = []; this.group = new THREE.Group(); this.shadow = new THREE.Group(); }
  // small things are not drawn from far away
  cull(p) { for (const o of this.far) { const s = o.x.geometry.boundingSphere, d = s.center.distanceTo(p) - s.radius; o.x.visible = d < o.d; } }
  async load(base, prog) {
    const tl = new THREE.TextureLoader(); const J = (u) => fetch(base + u).then(r => { if (!r.ok) throw Error(u + ' ' + r.status); return r; }); const T = {}; let total = 0, got = 0; const tick = p => { total++; return p.then(x => { got++; prog(got / total); return x; }); };
    const tex = (n, rep = true, srgbless = true) => tick(tl.loadAsync(base + n).then(t => { t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 6; t.colorSpace = THREE.NoColorSpace; T[n] = t; return t; }));
    const M = ['asphalt', 'concrete', 'stucco', 'cblock', 'siding', 'yakisugi', 'wood', 'tin', 'kawara', 'metal', 'dirt', 'gravel', 'stone', 'bark']; const js = tick(J('town.json').then(r => r.json())), bn = tick(bin(base + 'town.gz.bin')), pb = tick(bin(base + 'probe.gz.bin').catch(() => null));
    const texs = [...M.flatMap(m => [tex(`tex/${m}.webp`), tex(`tex/${m}_n.webp`)]), tex('tex/grunge.webp'), tex('tex/signs.webp', false), tex('tex/leaves.webp', false), tex('tex/mesh.webp'), tex('lmA.webp', false), tex('lmB.webp', false)];
    const H = await js, buf = await bn; const pt = H.props.flatMap(p => p.parts.map(q => q.tex)).filter(Boolean); await Promise.all([...texs, ...[...new Set(pt)].map(n => tex(n))]); const P = await pb; U.uGrunge.value = T['tex/grunge.webp'];
    for (const n of ['lmA.webp', 'lmB.webp']) { T[n].generateMipmaps = false; T[n].minFilter = THREE.LinearFilter; T[n].anisotropy = 1; } T['tex/leaves.webp'].anisotropy = 4; this.T = T;
    if (P) { const [nx, ny, nz] = H.probe.n, n = nx * ny * nz * 4; ['uPA', 'uPB', 'uPC'].forEach((k, i) => { const t = new THREE.Data3DTexture(new Uint8Array(P, i * n, n), nx, nz, ny); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; U[k].value = t; }); U.uPMin.value.set(...H.probe.min); U.uPSize.value.set(...H.probe.size); U.uProbe.value = 1; }
    else for (const k of ['uPA', 'uPB', 'uPC']) { const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; U[k].value = t; }
    const lmU = { uLA: { value: T['lmA.webp'] }, uLB: { value: T['lmB.webp'] } }; this.lmU = lmU; const cache = {}; const X = (n) => ({ value: T[`tex/${n}.webp`] });
    const surf = (m, kind, nk, f0 = .04, base = 0, uvs = 1) => cache[m + base] ||= mat({ vs: LVS, fs: LIGHTAMB + 'uniform float uBase;' + SURF, defines: { KIND: kind, NK: nk.toFixed(2), F0: f0.toFixed(3), UVS: uvs.toFixed(2) }, uniforms: { ...lmU, uMap: X(m), uNr: X(m + '_n'), uGrunge: U.uGrunge, uBase: { value: base } } });
    const plain = (rough, f0, tx, sway, side) => mat({ side: side ?? THREE.DoubleSide, vs: PVS, fs: PFRAG, defines: { ROUGH: rough.toFixed(2), F0: f0.toFixed(3), ...(tx ? { TEX: 1 } : {}), ...(sway ? { SWAY: sway } : {}) }, uniforms: tx ? { uMap: { value: tx } } : {} });
    const win = (lit) => mat({ vs: LVS, fs: LIGHTAMB + WIN, defines: { INNER: lit ? '.75' : '.55', ...(lit ? { LIT: '.085' } : {}) }, uniforms: { ...lmU, uMap: X('signs') } });
    const LM = { asphalt: () => surf('asphalt', 1, .95, .04, 0, 1.6), dirt: () => surf('dirt', 1, 1), gravel: () => surf('gravel', 1, 1), concrete: () => surf('concrete', 0, 1), stucco: () => surf('stucco', 0, 1), cblock: () => surf('cblock', 0, 1), siding: () => surf('siding', 0, 1), yakisugi: () => surf('yakisugi', 0, 1), wood: () => surf('wood', 4, .9), tin: () => surf('tin', 3, 1, .10), kawara: () => surf('kawara', 2, 1.15, .06), metal: () => surf('metal', 3, .8, .06), stone: () => surf('stone', 0, 1.1), hedge: () => surf('dirt', 4, .5), sand: () => surf('stucco', 1, .7),
      cloth2: () => surf('stucco', 3, .4, .02), winlit: () => win(true), shoplit: () => mat({ vs: LVS, fs: LIGHTAMB + SHOP, uniforms: { ...lmU, uMap: X('signs') } }), windark: () => win(false), sign: () => mat({ vs: LVS, fs: LIGHTAMB + 'uniform sampler2D uMap;in vec2 vUv,vLm;in vec3 vN,vW,vC;void main(){vec3 N=normalize(vN);vec3 al=pow(texture(uMap,vUv).rgb*vC,vec3(2.2));put(lit(al,N,normalize(cameraPosition-vW),.5,.04,vW,lmAmb(vLm),sunShadow(vW,N)),vW,1.);}', uniforms: { ...lmU, uMap: X('signs') } }), steel2: () => plain(.25, .5) };
    const isTex = { sign_p: 'signs', concrete2: 'concrete', bark: 'bark' }; const depthM = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: 'precision highp float;in vec2 aUv;out vec2 v;void main(){v=aUv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `precision highp float;in vec2 v;out vec4 o;uniform sampler2D m;void main(){${o ? 'if(texture(m,v).a<.4)discard;' : ''}o=vec4(1);}`, uniforms: { m: { value: o || null } } }); const dSolid = depthM(), dLeaf = depthM(T['tex/leaves.webp']); this.depthMat = dSolid;
    const at = (g, n, [o, c], Arr, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(new Arr(buf, o, c), k, norm)); const solidShadow = [];
    const mk = (d, lm) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(unq(buf, d.p, 3), 3)); at(g, 'aNr', d.nr, Int8Array, 4, true); g.setAttribute('aUv', new THREE.BufferAttribute(unq(buf, d.uv, 2), 2)); at(g, 'aC', d.c, Uint8Array, 4, true); if (lm) at(g, 'aLm', d.l, Uint16Array, 2, true); g.setIndex(new THREE.BufferAttribute(unx(buf, d.i, d.n), 1)); g.computeBoundingSphere(); return g; };
    const add = (g, m, o = {}) => { const x = new THREE.Mesh(g, m); x.renderOrder = o.order || 0; x.matrixAutoUpdate = false; this.group.add(x); if (o.far) this.far.push({ x, d: o.far }); if (o.shadow !== false) { const y = new THREE.Mesh(g, o.dm || dSolid); y.matrixAutoUpdate = false; this.shadow.add(y); } return x; };
    const K = {}; this.leaf = () => { if (!K.leaf) { K.leaf = mat({ side: THREE.DoubleSide, vs: PVS, fs: LEAF, defines: { SWAY: '.035' }, uniforms: { uMap: X('leaves') } }); K.leaf.alphaToCoverage = true; } return K.leaf; }; const grain = () => K.grain ||= mat({ side: THREE.DoubleSide, vs: PVS, fs: PFRAG, defines: { ROUGH: '.80', F0: '.03', GRAIN: 1 }, uniforms: { uMap: X('wood') } }); const pMetal = plain(.45, .08), pSoft = plain(.85, .03), pGloss = plain(.3, .05);
    for (const d of H.lm) { const g = mk(d, true); if (d.m === 'glass') { add(g, K.glass ||= mat({ vs: LVS, fs: GLASS, transparent: true, depthWrite: false }), { shadow: false, order: 20 }); continue; }
      if (d.m === 'decal') { const m = K.decal ||= mat({ vs: LVS, fs: 'uniform sampler2D uMap;in vec2 vUv,vLm;in vec3 vN,vW,vC;void main(){vec4 t=texture(uMap,vUv);if(t.a<.02)discard;vec3 N=normalize(vN);vec3 al=pow(t.rgb*vC,vec3(2.2))*.8;Amb a=probeAmb(vW,N);a=occ(a,catAO(vW,N));vec3 c_=al*(ambient(a,N)+uSunCol*max(dot(N,uSunDir),0.)*sunShadow(vW,N)/PI); if(uTN>0) c_+=torches(vW,N,normalize(cameraPosition-vW),al,.8,.04,0.,true); put(c_,vW,t.a);}', transparent: true, depthWrite: false, uniforms: { uMap: X('signs') } }); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.side = THREE.DoubleSide; add(g, m, { shadow: false, order: 2 }); continue; }
      if (d.m === 'lampface') { add(g, K.lampface ||= mat({ vs: LVS, fs: 'in vec3 vN,vW,vC;void main(){Amb a=probeAmb(vW,vec3(0,-1,0));put(vec3(.7)*ambient(a,vec3(0,1,0))+vec3(1.,.93,.80)*uLamp*2.2,vW,1.);}' }), { shadow: false }); continue; }
      if (d.m.endsWith('_p')) { const b = d.m.slice(0, -2); add(g, K[d.m] ||= b === 'sign' ? plain(.55, .04, T['tex/signs.webp']) : b === 'wood' ? grain() : b === 'plastic' ? pGloss : pMetal, { far: 34 }); continue; }
      add(g, K[d.m] ||= LM[d.m]()); }
    for (const d of H.tr) { const g = mk(d); if (d.m === 'leaf') { add(g, this.leaf(), { dm: dLeaf, far: 62 }); continue; }
      if (d.m === 'mesh') { const m = K.mesh ||= mat({ side: THREE.DoubleSide, vs: PVS, fs: 'uniform sampler2D uMap;in vec2 vUv;in vec3 vN,vW,vC;void main(){float a_=texture(uMap,vUv).a;float w=fwidth(vUv.x)*4.;float al=mix(clamp((a_-.35)/.3,0.,1.),.24,clamp(w*2.-.3,0.,1.));if(al<.03)discard;vec3 N=normalize(vN);Amb a=probeAmb(vW,vec3(0,1,0));put(pow(vC,vec3(2.2))*(ambient(a,vec3(0,1,0))+uSunCol*sunShadow(vW,uSunDir)*.2),vW,al);}', uniforms: { uMap: X('mesh') } }); m.alphaToCoverage = true; add(g, m, { shadow: false }); continue; }
      const t = { concrete2: 'concrete', bark: 'bark' }[d.m]; add(g, t ? K['t' + d.m] ||= plain(.9, .03, T[`tex/${t}.webp`], null, THREE.FrontSide) : ['metal', 'metal2', 'steel'].includes(d.m) ? pMetal : ['plastic', 'hose', 'fruit'].includes(d.m) ? pGloss : d.m === 'wood2' ? grain() : pSoft, { shadow: d.m !== 'hose', far: { steel: 26, clay: 26, soil: 20, plastic: 30, fruit: 24, rope: 24, straw: 20, hose: 20, cloth: 44, wood2: 34, wire: 60 }[d.m] }); }
    // scanned objects
    const PM = {}; for (const p of H.props) PM[p.k] = p.parts.map(q => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(unq(buf, q.p, 3), 3)); at(g, 'aNr', q.nr, Int8Array, 4, true); g.setAttribute('aUv', new THREE.BufferAttribute(unq(buf, q.uv, 2), 2)); const c = new Uint8Array(q.n * 4); const col = q.tex ? [1, 1, 1] : q.color.map(x => Math.pow(x, 1 / 2.2)); for (let i = 0; i < q.n; i++) for (let k = 0; k < 3; k++) c[i * 4 + k] = Math.min(255, col[k] / 1.6 * 255); g.setAttribute('aC', new THREE.BufferAttribute(c, 4, true)); g.setIndex(new THREE.BufferAttribute(unx(buf, q.i, q.n), 1)); g.computeBoundingSphere(); let m; if (q.name === 'convex_mirror') m = mat({ vs: PVS, fs: 'in vec3 vN,vW,vC;in vec2 vUv;void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);vec3 R=reflect(-V,N);Amb a=probeAmb(vW,N);vec3 g=ambient(a,vec3(0,1,0))*(.05+.10*smoothstep(-.6,0.,R.y));vec3 c=R.y>.12?skyTex(R,1.):g;c=mix(g,c,smoothstep(.05,.3,R.y));put(c*.85,vW,1.);}' }); else if (p.k === 'vend' && q.tex) m = mat({ vs: PVS, fs: 'uniform sampler2D uMap;in vec3 vN,vW,vC;in vec2 vUv;void main(){vec3 N=normalize(vN);vec3 t=pow(texture(uMap,vUv).rgb,vec3(2.2));Amb a=probeAmb(vW,N);float f=smoothstep(.5,.9,-N.z)*smoothstep(.78,.86,vW.y)*smoothstep(1.80,1.74,vW.y);put(lit(t,N,normalize(cameraPosition-vW),.4,.05,vW,a,sunShadow(vW,N))*(1.-.62*uLamp)+t*f*(.10-.080*uLamp)*vec3(.95,1.,1.05)*1.2,vW,1.);}', uniforms: { uMap: { value: T[q.tex] } } }); else m = plain(q.tex ? .75 : .45, .04, q.tex ? T[q.tex] : null, null, p.k === 'bike' || p.k === 'mirror' || p.k === 'truck' ? THREE.DoubleSide : THREE.FrontSide); return [g, m]; });
    for (const o of H.inst) for (const [g, m] of PM[o.k]) { const x = new THREE.Mesh(g, m); x.position.set(...o.p); x.rotation.y = o.yaw; x.updateMatrixWorld(true); x.matrixAutoUpdate = false; this.group.add(x); const y = new THREE.Mesh(g, dSolid); y.position.copy(x.position); y.rotation.y = o.yaw; y.updateMatrixWorld(true); y.matrixAutoUpdate = false; this.shadow.add(y); }
    this.PM = PM; this.H = H; this.plain = plain; return H;
  }
}
