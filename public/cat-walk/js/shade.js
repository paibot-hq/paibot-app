// Shared light: one sun with a cached shadow map, baked sky light, baked bounce, baked lamps.
import * as THREE from 'three';
const v3 = (...a) => new THREE.Vector3(...a);
export const U = {
  uTime: { value: 0 }, uSunDir: { value: v3(.4, .5, .3).normalize() }, uSunCol: { value: v3(6, 5, 4) },
  uAmbA: { value: v3(.5, .6, .8) }, uAmbB: { value: v3(.7, .6, .5) }, uIndW: { value: new THREE.Vector2(.5, .5) },
  uLamp: { value: 0 }, uWin: { value: 0 }, uFogCol: { value: v3(.6, .65, .7) }, uFogSun: { value: v3(1, .8, .5) }, uFogD: { value: .0026 },
  uShM: { value: new THREE.Matrix4() }, uSh: { value: null }, uShC: { value: null }, uShN: { value: null }, uShNM: { value: new THREE.Matrix4() }, uShCM: { value: new THREE.Matrix4() }, uShOn: { value: 1 }, uShW: { value: 1024 },
  uPA: { value: null }, uPB: { value: null }, uPC: { value: null }, uPMin: { value: v3(-24, 0, -24) }, uPSize: { value: v3(48, 7, 48) }, uProbe: { value: 0 },
  uCatA: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -9, 0, .01)) }, uSky: { value: null }, uWet: { value: 0 }, uWind: { value: v3(1, 0, .3) },
  // hand torches: position+strength, direction, and for each a small fan of the walls it meets
  uTN: { value: 0 }, uTP: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uTD: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uTO: { value: null }, uPpl: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -9, 0, 0)) },
  uGrunge: { value: null }, uFur: { value: null },
};
export const GL_LIGHT = /* glsl */`
precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
uniform float uShW,uTime,uLamp,uWin,uFogD,uShOn,uProbe,uWet; uniform vec3 uSunDir,uSunCol,uAmbA,uAmbB,uFogCol,uFogSun,uPMin,uPSize; uniform vec2 uIndW;
uniform mat4 uShM,uShCM,uShNM; uniform sampler2DShadow uSh,uShC,uShN; uniform sampler3D uPA,uPB,uPC; uniform vec4 uCatA[8]; uniform sampler2D uSky;
uniform int uTN; uniform vec4 uTP[4],uTD[4],uPpl[4]; uniform highp sampler2D uTO;
#define PI 3.14159265
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 skyTex(vec3 d,float lod){ // dome painted into a small equirect
  vec2 uv=vec2(atan(d.z,d.x)/(2.*PI)+.5, asin(clamp(d.y,-1.,1.))/PI+.5); return textureLod(uSky,uv,lod).rgb; }
float sunShadow(vec3 wp,vec3 N){
  float nl=dot(N,uSunDir); if(nl<=0.||uShOn<.5) return nl<=0.?0.:1.;
  vec3 q=wp+N*(.012+.02*(1.-nl)); vec4 s=uShM*vec4(q,1.); vec3 c=s.xyz*.5+.5; float r=1.;
  // fixed taps on top of the hardware bilinear compare: soft edge, no grain
  vec4 n4=uShNM*vec4(q,1.); vec3 n=n4.xyz*.5+.5;
  if(all(greaterThan(n,vec3(.004)))&&all(lessThan(n,vec3(.996)))){ float px=1./2048.,z=n.z-.0003;
    r=(texture(uShN,vec3(n.xy+px*vec2(-.4,-1.15),z))+texture(uShN,vec3(n.xy+px*vec2(1.15,-.4),z))+texture(uShN,vec3(n.xy+px*vec2(.4,1.15),z))+texture(uShN,vec3(n.xy+px*vec2(-1.15,.4),z)))*.25; }
  else if(all(greaterThan(c,vec3(.002)))&&all(lessThan(c,vec3(.998)))){ float px=1./SHSIZE,z=c.z-.0004;
    r=(texture(uSh,vec3(c.xy+px*vec2(-.4,-1.15),z))+texture(uSh,vec3(c.xy+px*vec2(1.15,-.4),z))+texture(uSh,vec3(c.xy+px*vec2(.4,1.15),z))+texture(uSh,vec3(c.xy+px*vec2(-1.15,.4),z)))*.25; }
  vec4 k=uShCM*vec4(q,1.); vec3 e=k.xyz*.5+.5;
  if(all(greaterThan(e,vec3(.01)))&&all(lessThan(e,vec3(.99)))){ float px=1.3/uShW,z=e.z-CATBIAS; float m=texture(uShC,vec3(e.xy+px*vec2(-.4,-1.15),z))+texture(uShC,vec3(e.xy+px*vec2(1.15,-.4),z))+texture(uShC,vec3(e.xy+px*vec2(.4,1.15),z))+texture(uShC,vec3(e.xy+px*vec2(-1.15,.4),z)); r=min(r,m*.25); }
  return r; }
// what the cat's body and paws hide from a point next to it
float catAO(vec3 wp,vec3 N){ float o=1.; for(int i=0;i<4;i++){ vec3 d=wp-uPpl[i].xyz; float q=dot(d.xz,d.xz); if(q<.7&&d.y<1.&&d.y>-.3) o*=1.-uPpl[i].w*exp(-q*9.)*clamp(1.-d.y,0.,1.); } vec3 e=wp-uCatA[0].xyz; if(dot(e,e)>.8) return o; for(int i=0;i<8;i++){ vec3 d=uCatA[i].xyz-wp; float l2=dot(d,d)+1e-5,r=uCatA[i].w; o*=1.-clamp((dot(N,d)/sqrt(l2)*.6+.4)*r*r/(l2+r*r*.3),0.,.8);} return o; }
struct Amb{ float sky; vec2 ind; vec3 lamp; };
Amb occ(Amb a,float o){a.sky*=o;a.ind*=o;a.lamp*=o;return a;}
Amb probeAmb(vec3 wp,vec3 N){ Amb a; vec3 q=(wp+N*.1-uPMin)/uPSize; if(uProbe<.5){a.sky=.75+.25*N.y;a.ind=vec2(.12);a.lamp=vec3(0);return a;}
  q=clamp(q,vec3(.004),vec3(.996)); vec4 s=texture(uPA,q.xzy)*2.-vec4(0.,1.,1.,1.); a.sky=max(0.,s.x+dot(s.yzw,N)); vec4 b=texture(uPB,q.xzy); a.ind=b.xy*b.xy; vec3 c=texture(uPC,q.xzy).rgb; a.lamp=c*c*4.; return a; }
vec3 ambient(Amb a,vec3 N){ vec2 h=normalize(uSunDir.xz+1e-4); float w=dot(N.xz,h)*.5+.5; vec3 sky=mix(uAmbA,uAmbB,w)*a.sky;
  return sky + uSunCol*vec3(1.,.9,.78)*dot(a.ind,uIndW) + a.lamp*uLamp; }
float ggx(float nh,float r){float a=r*r,a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
vec3 fogIt(vec3 c,vec3 wp){ vec3 d=wp-cameraPosition; float l=length(d); float f=1.-exp(-l*uFogD); float s=pow(max(dot(d/l,uSunDir),0.),6.); return mix(c,mix(uFogCol,uFogSun,s),f); }
// is this point behind a wall as seen from torch i? each ray of the fan keeps two boxes: near, top, underside, far
float torchSee(int i,vec3 wp){ vec3 T=uTP[i].xyz; vec2 d=wp.xz-T.xz,f=normalize(uTD[i].xz+1e-5); float dp=length(d); if(dp<.05) return 1.; d/=dp; float a=atan(d.x*f.y-d.y*f.x,dot(d,f)); if(abs(a)>.75) return 1.; float u=(a/.75*.5+.5)*95.+.5; float r=1.;
  for(int k=0;k<2;k++){ float m=0.; for(int j=0;j<2;j++){ vec4 b=texelFetch(uTO,ivec2(clamp(int(u-.5)+j,0,95),i*2+k),0); float t=0.; if(dp>b.x+.07){ float h0=mix(T.y,wp.y,b.x/dp),h1=mix(T.y,wp.y,min(b.w,dp)/dp); if(min(h0,h1)<b.y-.01&&max(h0,h1)>b.z+.01) t=1.; } m+=t*(j==0?1.-fract(u-.5):fract(u-.5)); } r=min(r,1.-m); } return r; }
vec3 torches(vec3 wp,vec3 N,vec3 V,vec3 alb,float rough,float f0,float wrap,bool cat){ vec3 o=vec3(0.); for(int i=0;i<4;i++){ if(i>=uTN) break; if(uTP[i].w<=0.) continue; vec3 l=uTP[i].xyz-wp; float d2=dot(l,l); if(d2>420.) continue; float d=sqrt(d2); l/=d; float ca=-dot(l,uTD[i].xyz); if(ca<.80) continue; float nl=clamp((dot(N,l)+wrap)/(1.+wrap),0.,1.); if(nl<=0.) continue;
  float sp=pow(smoothstep(.925,.996,ca),1.6)*(.86+.14*sin(ca*900.))+smoothstep(.80,.975,ca)*.13; float s=torchSee(i,wp); if(s<=0.) continue;
  if(cat){ vec3 q=wp-uCatA[0].xyz; if(dot(q,q)<36.) for(int k=0;k<8;k++){ vec3 c=uCatA[k].xyz-wp; float t=dot(c,l); if(t>.02&&t<d){ float m=length(c-l*t); float rr=uCatA[k].w*(k<4?.92:.75); s*=smoothstep(rr*.8,rr*1.25+t*.012,m); } } }
  vec3 H=normalize(V+l); float g=min(ggx(max(dot(N,H),0.),max(rough,.25)),6.)*(f0+(1.-f0)*pow(1.-max(dot(V,H),0.),5.))*.25; o+=(alb*nl/PI*3.+g*nl)*uTP[i].w*sp*s/(d2+.5); } return o*vec3(1.,.965,.88); }
#ifndef TCAT
#define TCAT true
#endif
vec3 lit(vec3 alb,vec3 N,vec3 V,float rough,float f0,vec3 wp,Amb a,float sh){
  float nl=max(dot(N,uSunDir),0.),nv=max(dot(N,V),.02); vec3 H=normalize(V+uSunDir); float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
  float F=f0+(1.-f0)*pow(1.-vh,5.); float k=rough*rough*.5; float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)); float sp=min(ggx(nh,rough)*F*G*.25,12.);
  vec3 am=ambient(a,N); vec3 c=alb*(am+uSunCol*nl*sh/PI*1.)+uSunCol*nl*sh*sp;
  float Fe=f0+(max(1.-rough,f0)-f0)*pow(1.-nv,5.); vec3 rd=reflect(-V,N); vec3 rs=rd.y>-.1?skyTex(normalize(vec3(rd.x,abs(rd.y),rd.z)),1.+rough*5.):vec3(0.); 
  float oc=clamp(a.sky*1.2-.1,0.,1.); if(uTN>0) c+=torches(wp,N,V,alb,rough,f0,0.,TCAT); return c+mix(am*.35,rs,oc*oc)*Fe*(1.-rough*.6); }
`;
export const FRAG_OUT = /* glsl */`
layout(location=0) out vec4 oC; void put(vec3 c,vec3 wp,float a){ c=fogIt(c,wp); oC=vec4(min(c,vec3(60.)),a); }`;
export const SH = 4096;
export function mat(o) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true, blending: o.blending ?? THREE.NormalBlending,
    defines: { SHSIZE: SH.toFixed(1), CATBIAS: (o.catBias ?? .00022).toFixed(5), ...o.defines }, vertexShader: 'precision highp float;\n' + o.vs, fragmentShader: GL_LIGHT + FRAG_OUT + o.fs });
  m.uniforms = { ...U, ...(o.uniforms || {}) }; return m;
}
