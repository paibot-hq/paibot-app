// The GLSL of the scene (WebGL 2). Everything is calculated: no pictures are loaded.
//
// The camera never moves from the north shore of Lake Kawaguchi, so the land is worked out once for a strip of directions
// (a panorama, AZ degrees to each side) and only its light is worked out again. Units: kilometres above the lake, x to the
// right (west), y up, z ahead (south, azimuth 186 degrees: the summit).

export const AZ = 50; // half width of the panorama, degrees
export const LAND_LO = -0.7, LAND_HI = 12; // elevations of the land strip, degrees
export const CLOUD_HI = 75;
export const EYE = 0.007; // the eye above the lake
export const NEAR = 0.5, FAR = 32; // the land between these distances
export const HN = 1024; // samples along each direction, in equal ratios

const f = (n: number) => (Number.isInteger(n) ? `${n}.` : String(n));

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
#define PI 3.14159265
const float AZ=${f(AZ)}, LO=${f(LAND_LO)}, HI=${f(LAND_HI)}, CHI=${f(CLOUD_HI)}, EYE=${f(EYE)}, NEAR=${f(NEAR)}, FAR=${f(FAR)};
const int HN=${HN};
const float DEG=.01745329;
const vec2 SUMMIT=vec2(0.,17.5);
float sat(float x){return clamp(x,0.,1.);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
uint hu(uvec2 q){q=q*uvec2(1664525u,22695477u)+1013904223u;q.x+=q.y*1664525u;q.y+=q.x*22695477u;q^=q>>16u;q.x+=q.y*1664525u;return q.x^(q.x>>15u);}
float h1(vec2 p){return float(hu(uvec2(ivec2(floor(p))+100000))>>8u)/16777216.;}
vec2 h2(vec2 p){uint a=hu(uvec2(ivec2(floor(p))+100000));return vec2(a&65535u,a>>16u)/65535.;}
`;
const VERT = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`;

// Panorama lookups.
const PANO = `
vec3 dirOf(float az,float el){return vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el));}
float azOf(vec3 d){return atan(d.x,d.z);}
vec2 landUv(vec3 d){return vec2(azOf(d)/(2.*AZ*DEG)+.5,(asin(clamp(d.y,-1.,1.))/DEG-LO)/(HI-LO));}
vec3 landDir(vec2 uv){return dirOf((uv.x*2.-1.)*AZ*DEG,mix(LO,HI,uv.y)*DEG);}
vec2 cloudUv(vec3 d){float e=max(asin(clamp(d.y,-1.,1.))/DEG,0.);return vec2(azOf(d)/(2.*AZ*DEG)+.5,pow(e/CHI,.6));}
vec3 cloudDir(vec2 uv){return dirOf((uv.x*2.-1.)*AZ*DEG,pow(uv.y,1./.6)*CHI*DEG);}
vec2 skyUv(vec3 d){float e=asin(clamp(d.y,-1.,1.))/(PI*.5);return vec2(azOf(d)/(2.*AZ*DEG*1.2)+.5,.5+.5*sign(e)*sqrt(abs(e)));}
vec3 skyDir(vec2 uv){float v=uv.y*2.-1.;return dirOf((uv.x*2.-1.)*AZ*1.2*DEG,sign(v)*v*v*PI*.5);}
`;

// The air: Rayleigh and Mie scattering and ozone over a round Earth, with a table for light scattered many times
// (after Hillaire 2020, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique").
const AIR = `
const float RG=6360.,RT=6460.;
uniform float haze;
// for the red, green and blue of a screen (about 610, 550 and 465 nm), not for single far-red light
const vec3 RAY=vec3(7.2,13.2,29.5)*1e-3;const vec3 OZO=vec3(2.0,1.75,.12)*1.15e-3;
void medium(float h,out vec3 sr,out float sm,out vec3 ext){
  float dr=exp(-h/8.),dm=exp(-h/1.2)*haze,o=max(0.,1.-abs(h-25.)/15.);
  sr=RAY*dr;sm=3.996e-3*dm;ext=sr+vec3(sm*1.11)+OZO*o;}
float toSphere(float r,float mu,float R){float d=r*r*(mu*mu-1.)+R*R;return d<0.?-1.:(-r*mu+sqrt(d));}
bool ground(float r,float mu){return mu<0.&&r*r*(mu*mu-1.)+RG*RG>=0.;}
float phR(float c){return 3./(16.*PI)*(1.+c*c);}
float phM(float c){const float g=.78;float k=3./(8.*PI)*(1.-g*g)/(2.+g*g);return k*(1.+c*c)/pow(1.+g*g-2.*g*c,1.5);}
`;
const AIR_LOOK = `
uniform sampler2D tT,tM;
vec3 trans(float h,float mu){float r=RG+max(h,0.);
  float hor=-sqrt(max(0.,1.-(RG/r)*(RG/r)));
  float x=mu>hor?.5+.5*sqrt(sat((mu-hor)/(1.-hor))):.5-.5*sqrt(sat((hor-mu)/(1.+hor)));
  return texture(tT,vec2(x,sqrt(max(h,0.)/100.)*(63./64.)+.5/64.)).rgb;}
vec3 multi(float h,float mu){return texture(tM,vec2(mu*.5+.5,sat(h/100.))*(31./32.)+.5/32.).rgb;}
// Light from the sky along d, for a light in direction s of strength one.
vec3 march(float h0,vec3 d,vec3 s,int n,float tmax){
  vec3 o=vec3(0.,RG+h0,0.);float r=o.y,mu=d.y;
  float t=toSphere(r,mu,RT);if(ground(r,mu)){float q=r*r*(mu*mu-1.)+RG*RG;t=-r*mu-sqrt(max(q,0.));}
  t=min(t,tmax);float c=dot(d,s),pr=phR(c),pm=phM(c);vec3 L=vec3(0.),T=vec3(1.);float a=0.;
  for(int i=0;i<n;i++){float b=(float(i)+1.)/float(n);b=t*b*b;float dt=b-a,m=a+dt*.4;a=b;
    vec3 p=o+d*m;float R=length(p),h=R-RG;vec3 sr,e;float sm;medium(h,sr,sm,e);
    float ms=dot(p,s)/R;vec3 S=trans(h,ms)*(sr*pr+sm*pm)+multi(h,ms)*(sr+sm);
    vec3 st=exp(-e*dt);L+=T*(S-S*st)/max(e,1e-6);T*=st;}
  return L;}
`;

export const VERTEX = VERT;

export const TRANSMITTANCE = `${HEAD}${AIR}out vec4 o;void main(){vec2 uv=gl_FragCoord.xy/vec2(256.,64.);
  float h=pow((gl_FragCoord.y-.5)/63.,2.)*100.,r=RG+h,hor=-sqrt(max(0.,1.-(RG/r)*(RG/r)));
  float x=uv.x*2.-1.,mu=x>0.?hor+x*x*(1.-hor):hor-x*x*(1.+hor);
  if(ground(r,mu)&&mu<hor-1e-5){o=vec4(0.);return;}
  float t=toSphere(r,mu,RT);vec3 k=vec3(0.);for(int i=0;i<40;i++){float m=t*(float(i)+.5)/40.;
    float q=sqrt(r*r+m*m+2.*r*m*mu)-RG;vec3 sr,e;float sm;medium(q,sr,sm,e);k+=e*t/40.;}
  o=vec4(exp(-k),1.);}`;

export const MULTI = `${HEAD}${AIR}${AIR_LOOK}out vec4 o;void main(){vec2 uv=(gl_FragCoord.xy-.5)/31.;
  float h=max(uv.y*100.,.01),mu=uv.x*2.-1.;vec3 s=vec3(sqrt(1.-mu*mu),mu,0.);vec3 L=vec3(0.),F=vec3(0.);
  for(int j=0;j<48;j++){float z=1.-2.*(float(j)+.5)/48.,a=float(j)*2.39996;vec3 d=vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z).xzy;
    float r=RG+h,t=toSphere(r,d.y,RT);bool g=ground(r,d.y);if(g){float q=r*r*(d.y*d.y-1.)+RG*RG;t=-r*d.y-sqrt(max(q,0.));}
    vec3 T=vec3(1.);for(int i=0;i<16;i++){float dt=t/16.,m=dt*(float(i)+.5);vec3 p=vec3(0.,r,0.)+d*m;float R=length(p),q=R-RG;
      vec3 sr,e;float sm;medium(q,sr,sm,e);vec3 sc=sr+sm,st=exp(-e*dt);vec3 S=sc*trans(q,dot(p,s)/R)/(4.*PI);
      L+=T*(S-S*st)/max(e,1e-6);F+=T*(sc-sc*st)/max(e,1e-6);T*=st;}
    if(g){vec3 p=normalize(vec3(0.,r,0.)+d*t);float c=max(dot(p,s),0.);L+=T*trans(0.,dot(p,s))*c*.25/PI;}}
  o=vec4(L/48./(1.-F/48.),1.);}`;

const LIGHTS = `uniform vec3 sunD,moonD;uniform vec3 sunE,moonE,nightSky;`;

export const SKY = `${HEAD}${PANO}${AIR}${AIR_LOOK}${LIGHTS}uniform vec2 size;out vec4 o;void main(){
  vec3 d=skyDir(gl_FragCoord.xy/size);d.y=max(d.y,-.0);d=normalize(d);
  vec3 L=sunE*march(.84,d,sunD,28,1e9);if(moonE.x>0.)L+=moonE*march(.84,d,moonD,16,1e9);
  o=vec4(L+nightSky*(1.+1.6*exp(-max(d.y,0.)*7.)),1.);}`;

// Five samples of the sky: straight up, then ahead, right, behind and left, 25 degrees up. They light the land and the clouds.
export const AMBIENT = `${HEAD}${AIR}${AIR_LOOK}${LIGHTS}out vec4 o;void main(){int i=int(gl_FragCoord.x);
  float a=float(i-1)*PI*.5;vec3 d=i==0?vec3(0.,1.,0.):vec3(sin(a)*.9,.43,cos(a)*.9);
  vec3 L=sunE*march(.84,d,sunD,20,1e9)+moonE*march(.84,d,moonD,12,1e9);o=vec4(L+nightSky,1.);}`;

const AMB_LOOK = `uniform sampler2D tA;
vec3 ambUp(){return texelFetch(tA,ivec2(0),0).rgb;}
vec3 ambSide(vec3 n){vec4 w=max(vec4(n.z,n.x,-n.z,-n.x),0.);w=.25+w;w/=w.x+w.y+w.z+w.w;
  return w.x*texelFetch(tA,ivec2(1,0),0).rgb+w.y*texelFetch(tA,ivec2(2,0),0).rgb+w.z*texelFetch(tA,ivec2(3,0),0).rgb+w.w*texelFetch(tA,ivec2(4,0),0).rgb;}
vec3 ambMean(){return ambSide(vec3(0.))*.6+ambUp()*.4;}
vec3 grey(vec3 c,float k){return mix(c,vec3(.94,1.,1.07)*lum(c),k*.88);} // under a closed sky the light loses its blue
`;

// A tile of 3D noise: r is billowy (gradient noise swollen by cells), gba cells of three sizes.
export const NOISE = `${HEAD}uniform float slice;out vec4 o;
uint h3(ivec3 p){return hu(uvec2(uint(p.x)+uint(p.y)*157u,uint(p.z)*113u+uint(p.y)));}
vec3 r3(ivec3 p){uint a=h3(p);uint b=hu(uvec2(a,a>>7u));return vec3(a&1023u,(a>>10u)&1023u,b&1023u)/1023.;}
float cells(vec3 p,int n){p*=float(n);ivec3 i=ivec3(floor(p));vec3 q=fract(p);float m=9.;
  for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){ivec3 g=ivec3(a,b,c);vec3 r=vec3(g)+r3((i+g+n)%n)-q;m=min(m,dot(r,r));}
  return 1.-min(sqrt(m),1.);}
float grad(ivec3 c,vec3 f,int n){vec3 g=r3((c+n)%n+77)*2.-1.;return dot(g,f);}
float perlin(vec3 p,int n){p*=float(n);ivec3 i=ivec3(floor(p));vec3 q=fract(p),u=q*q*q*(q*(q*6.-15.)+10.);
  #define G(a,b,c) grad(i+ivec3(a,b,c),q-vec3(a,b,c),n)
  return mix(mix(mix(G(0,0,0),G(1,0,0),u.x),mix(G(0,1,0),G(1,1,0),u.x),u.y),mix(mix(G(0,0,1),G(1,0,1),u.x),mix(G(0,1,1),G(1,1,1),u.x),u.y),u.z);}
void main(){vec3 p=vec3(gl_FragCoord.xy,slice+.5)/64.;
  float n=0.,a=.5;int k=4;for(int i=0;i<4;i++){n+=a*perlin(p,k);a*=.5;k*=2;}n=sat(n*1.1+.5);
  float w1=cells(p,4),w2=cells(p,8),w3=cells(p,16);float w=w1*.625+w2*.25+w3*.125;
  o=vec4(sat((n-(1.-w)*.55+.12)/(1.-(1.-w)*.55)),w1*.6+w2*.4,w2*.6+w3*.4,n);}`;

// The land's height above the lake at a place.
const LAND = `
float gn(vec2 p){vec2 i=floor(p),q=p-i,u=q*q*q*(q*(q*6.-15.)+10.);
  #define V(a,b) dot(h2(i+vec2(a,b))*2.-1.,q-vec2(a,b))
  return mix(mix(V(0,0),V(1,0),u.x),mix(V(0,1),V(1,1),u.x),u.y);}
float fbm(vec2 p,int n){float s=0.,a=.5;for(int i=0;i<n;i++){s+=a*gn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float ridged(vec2 p){return 1.-abs(gn(p))*2.2;}
float shoreAt(float x){return 1.32+.10*sin(x*1.9+.6)+.05*sin(x*5.3)+.16*smoothstep(-.35,-1.1,x)-.22*smoothstep(.5,1.7,x)+.03*gn(vec2(x*9.,3.));}
float hill(vec2 p,vec2 c,vec2 r,float a){p-=c;p=vec2(p.x*cos(a)+p.y*sin(a),-p.x*sin(a)+p.y*cos(a))/r;return exp(-dot(p,p));}
// x height, y how deep in a gully (0 ridge .. 1 bottom), z kind (0 ground, 1 trees, 2 building, 3 road light), w a random value of the thing
vec4 land(vec2 p,bool fine){
  vec2 q=p-SUMMIT;float r=length(q);vec2 u=q/max(r,.001);float d=length(p);
  // Mount Fuji: 2.94 km above the lake; its slope eases exponentially from about 34 degrees at the top to a plain.
  float rw=r*(1.+.05*gn(u*2.3+3.));
  float h=3.24*exp(-rw/4.3)-.075;
  float top=2.905+.030*gn(u*2.6+1.7)+.014*gn(u*7.+4.)+.045*exp(-pow(length(q-vec2(.27,.22))/.12,2.))+.02*exp(-pow(length(q-vec2(-.1,-.33))/.1,2.));
  float crater=top-.10*(1.-smoothstep(.12,.33,r))-.10*smoothstep(.36,.9,r);
  {float k=max(.07-abs(h-crater),0.)/.07;h=min(h,crater)-k*k*.0175;}
  // Gullies run straight down; they start shallow under the rim, deepen in the middle and fade on the plain.
  vec2 w=u+.035*vec2(gn(q*1.1),gn(q*1.1+9.));
  float env=smoothstep(.36,2.6,r)*exp(-r*.11);
  float g1=ridged(w*8.+.10*r),g2=ridged(w*19.+4.+.16*r),g3=ridged(w*44.+8.+.25*r);
  float gully=1.-(g1*.45+g2*.33+g3*.22);
  h-=env*(.13*(1.-g1)+.060*(1.-g2)+.024*(1.-g3));
  h-=.10*smoothstep(.45,1.3,r)*exp(-r*.35)*exp(-pow((atan(u.y,u.x)-.12)/.085,2.)); // the great slide on the west side
  {vec2 down=vec2(atan(q.x,-q.y)*r,r*.22);h+=smoothstep(.5,2.,r)*(.026*fbm(down*3.1,4)+(fine?.006*fbm(down*17.,3):0.));} // ribs run downhill
  // Small old craters on the lower slopes.
  vec2 c=floor(q/2.6),k=h2(c+31.);vec2 cc=(c+.25+.5*k)*2.6;float cr=length(cc);
  if(k.x*k.y>.12&&cr>5.&&cr<12.)h+=(.05+.10*k.x)*exp(-pow(length(q-cc)/(.22+.2*k.y),2.));
  // The hills around the lake: a long ridge on the right (Ashiwada), low ones on the left (Tenjo).
  float rough=1.+.55*fbm(p*1.7,5);
  float s=0.;
  s+=.47*hill(p,vec2(4.6,5.2),vec2(2.7,.85),-.32)*rough;
  s+=.30*hill(p,vec2(2.6,3.9),vec2(1.0,.55),-.5)*rough;
  s+=.31*hill(p,vec2(-2.5,3.2),vec2(.8,.6),.35)*rough;
  s+=.62*hill(p,vec2(-4.9,4.3),vec2(1.6,1.2),.2)*rough;
  s+=.055*hill(p,vec2(-.95,1.75),vec2(.30,.16),.2)*rough;
  float hills=s;
  h=max(h,0.)+s+.012+.02*max(fbm(p*1.1,3)+.15,0.);
  // The shore.
  float sh=p.y-shoreAt(p.x);
  h=mix(-.004,h,smoothstep(-.004,.09,sh))+.0022*smoothstep(0.,.012,sh);
  float kind=0.,rnd=0.;
  if(sh<0.)return vec4(-.004,gully,0.,0.);
  if(fine&&d<9.){
    float town=smoothstep(.62,.2,sh+.25*fbm(p*2.3+5.,2))*smoothstep(.10,.03,hills)*step(.012,sh);
    // Houses and a few hotels by the water.
    vec2 b=p/.034;vec2 ci=floor(b);vec2 z=h2(ci+7.);bool hotel=z.x>.90&&sh<.16;
    vec2 e=(b-ci-.5)*34.;float a=(z.y-.5)*.9;e=vec2(e.x*cos(a)-e.y*sin(a),e.x*sin(a)+e.y*cos(a));
    vec2 hs=hotel?vec2(14.,6.5):vec2(4.2+3.5*z.y,4.);
    if(h1(ci+91.)<town*.62&&abs(e.x)<hs.x&&abs(e.y)<hs.y){
      float roof=hotel?0.:max(0.,1.8-abs(e.y)*.45);
      return vec4(h+(hotel?.014+.016*z.y:.0055+.0025*z.y)+roof*.001,gully,2.+(roof>0.?.0:.0),.02+.96*h1(ci+13.));}
    // Trees, each a rounded or pointed crown, thinner in the town.
    float woods=mix(1.,.40,town)*step(.006,sh);
    float cs=mix(.0075,.0095,smoothstep(1.5,5.,d));vec2 t=p/cs,ti=floor(t);float best=0.,id=0.;
    for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 g=ti+vec2(i,j);vec2 o=h2(g);float n=h1(g+57.);if(h1(g+23.)>woods)continue;
      float l=length(g+.15+.7*o-t)/.72;float v=n>.55?max(0.,1.-l)*1.35:sqrt(max(0.,1.-l*l));v*=.55+.65*o.x;if(v>best){best=v;id=n;}}
    if(best>.05){h+=best*mix(.0125,.0085,smoothstep(1.8,4.,d))*smoothstep(9.,6.,d);kind=1.;rnd=id;}
  }else if(h<1.62){kind=1.;rnd=h1(p*30.);if(fine)h+=.004*gn(p*45.);}
  return vec4(h,gully,kind,rnd);}
float distAt(float i){return NEAR*pow(FAR/NEAR,i/float(HN-1));}
`;

// One row per distance, one column per direction.
export const HEIGHTS = `${HEAD}${LAND}uniform float width;out vec4 o;void main(){
  float az=((gl_FragCoord.x/width)*2.-1.)*AZ*DEG,d=distAt(gl_FragCoord.y-.5);o=land(vec2(sin(az),cos(az))*d,true);
  o.x-=d*d/(2.*6371.)*.87;}`;

// The highest line of the land in each direction, as a slope from the eye.
export const RIDGE = `${HEAD}${LAND}uniform sampler2D tH;out vec4 o;void main(){float m=-1.;int x=int(gl_FragCoord.x);
  for(int i=0;i<HN;i++){m=max(m,(texelFetch(tH,ivec2(x,i),0).x-EYE)/distAt(float(i)));}o=vec4(m);}`;

// What each direction of the strip meets: a = surface normal and distance, b = height, gully, kind, random value.
export const GROUND = `${HEAD}${PANO}${LAND}uniform sampler2D tH,tR;uniform vec2 size;
layout(location=0)out vec4 a;layout(location=1)out vec4 b;
void main(){vec2 uv=gl_FragCoord.xy/size;int x=int(gl_FragCoord.x);float el=mix(LO,HI,uv.y)*DEG,px=(HI-LO)*DEG/size.y;
  float ridge=atan(texelFetch(tR,ivec2(x,0),0).x);float cover=sat((ridge-el)/px+.5);
  if(cover<=0.){a=vec4(0.,1.,0.,0.);b=vec4(0.);return;}
  float tn=tan(min(el,ridge-px*.02));int hit=-1;float prev=-9.;float at=0.;
  for(int i=0;i<HN;i++){float d=distAt(float(i));float h=texelFetch(tH,ivec2(x,i),0).x,s=(h-EYE)/d-tn;
    if(s>=0.){hit=i;at=i>0?float(i)-sat(s/max(s-prev,1e-7)):0.;break;}prev=s;}
  if(hit<0){a=vec4(0.,1.,0.,0.);b=vec4(0.);return;}
  vec4 H=texelFetch(tH,ivec2(x,hit),0);
  float d=distAt(at);if(H.x<=-.0035-d*d/14600.&&d<2.5){a=vec4(0.,1.,0.,0.);b=vec4(0.);return;}
  vec3 dir=landDir(uv);vec2 g=normalize(dir.xz),p=g*d;
  float e=H.z>1.5?.0004:H.z>.5&&d<9.?max(.0012,d*.0005):max(.006,d*.0007);
  vec2 ex=vec2(g.y,-g.x);
  float hx=land(p+ex*e,true).x-land(p-ex*e,true).x,hz=land(p+g*e,true).x-land(p-g*e,true).x;
  vec3 n=normalize(vec3(-(ex*hx+g*hz)/(2.*e),1.).xzy);
  if(H.z>1.5&&d>0.){float rise=tn*d+EYE;n=normalize(vec3(-g.x,.02,-g.y)+vec3(ex.x,0.,ex.y)*(H.w-.5)*1.2);if(at>float(hit)-.02)n=normalize(n+vec3(0.,1.4,0.));}
  a=vec4(n,d*(cover<1.?1.:1.));b=vec4(d*tn+EYE,H.y,H.z+cover*.45,H.w);}`;

// Sun and moon shadows of the land on itself.
export const SHADOW = `${HEAD}${PANO}${LAND}uniform sampler2D tG,tH;uniform vec3 sunD,moonD;uniform vec2 size;out vec4 o;
float heightAt(vec2 p){float d=length(p),u=atan(p.x,p.y)/(2.*AZ*DEG)+.5;if(d<NEAR||d>FAR||abs(u-.5)>.5)return -1.;
  float v=log(d/NEAR)/log(FAR/NEAR);ivec2 s=textureSize(tH,0);float y=v*float(HN-1);ivec2 i=ivec2(u*float(s.x),int(y));
  float A=texelFetch(tH,clamp(i,ivec2(0),s-1),0).x,B=texelFetch(tH,clamp(i+ivec2(0,1),ivec2(0),s-1),0).x;return mix(A,B,fract(y));}
float shade(vec3 p,vec3 l,float j){if(l.y<-.03)return 0.;float s=1.,t=.010+.0014*length(p.xz);
  for(int i=0;i<44;i++){vec3 q=p+l*t*(.85+.3*j);if(q.y>2.95)break;float c=q.y-heightAt(q.xz);s=min(s,.5+c/(t*.03+.0035));if(s<=0.)return 0.;t*=1.16;}
  s=sat(s);return s*s*(3.-2.*s);}
void main(){vec2 uv=gl_FragCoord.xy/size;vec4 g=texture(tG,uv);if(g.w<=0.){o=vec4(1.);return;}
  vec3 d=landDir(uv);vec3 p=vec3(0.,EYE,0.)+d/length(d.xz)*g.w;p+=g.xyz*.0011*g.w;float j=h1(gl_FragCoord.xy);
  o=vec4(shade(p,sunD,j),moonD.y>0.?shade(p,moonD,j):0.,0.,1.);}`;

const CLOUD = `
uniform sampler3D tN;uniform vec4 cl;uniform vec3 cx;uniform vec2 drift;uniform float time;
// cl: cover 0..1, base, thickness, density per km; cx: high thin cloud, cap cloud, softness (0 heaps, 1 sheet)
float coverAt(vec2 p){p+=drift;float a=texture(tN,vec3(p/46.,.13)).a,b=texture(tN,vec3(p/17.,.61)).a;
  float m=a*.62+b*.38;return sat((m-.5)*3.0*(1.-.6*cx.z)+cl.x*1.75-.30);}
float density(vec3 p,float c,bool fine){float y=(p.y-cl.y)/cl.z;if(y<0.||y>1.||c<=0.)return 0.;
  vec3 q=vec3(p.xz+drift,p.y-time*.00012).xzy;float top=mix(.30+.70*c,1.,cx.z);
  float shape=smoothstep(0.,.09,y)*(1.-smoothstep(top*.35,top,y));if(shape<=.01)return 0.;
  float n=mix(texture(tN,q/vec3(6.2,5.,6.2)).r,texture(tN,q/1.9+.31).r,.36);
  float e=n*mix(1.,.8,cx.z)+.10-(1.-c*shape*.98);if(e<=0.)return 0.;
  if(fine){vec4 u=texture(tN,q/.74),v=texture(tN,q/.23+.2);float f=1.-(u.g*.45+u.b*.27+v.g*.18+v.b*.10);f=mix(1.-f,f,sat(y*5.));
    e-=f*mix(.26,.10,cx.z);if(e<=0.)return 0.;}
  return sat(e*mix(5.,2.6,cx.z))*cl.w*(.40+.60*y+.3*cx.z);}
`;

// How much of the sun gets through the clouds to a place on the land.
const CLOUD_SHADE = `
float cloudShade(vec3 p,vec3 l){if(l.y<.02)return 1.-.55*cl.x;vec3 q=p+l*(max(cl.y+cl.z*.35-p.y,0.)/max(l.y,.12));float c=coverAt(q.xz);
  float n=texture(tN,vec3(q.xz+drift,q.y).xzy/vec3(6.2,5.,6.2)).r;return mix(1.,.10,smoothstep(0.,.35,n+.10-(1.-c*.9)));}
`;
const FOG = `
uniform vec4 fog; // extinction per km at the lake, scale height km, extinction everywhere, patchiness
float fogTau(float d,vec3 dir){float s=dir.y;float h=fog.y;float k=abs(s)<1e-4?d:(1.-exp(-max(d*s,-.2)/h))*h/s;
  return fog.x*exp(-EYE/h)*max(k,0.)+fog.z*min(d,mix(9.,2.5,sat(s*3.)));}
float mistAt(vec3 d){if(fog.w<=0.)return 1.;float a=azOf(d);vec4 e=texture(tN,vec3(a*1.7+time*.0009,d.y*2.4-time*.0002,time*.0005)),g=texture(tN,vec3(a*5.3+time*.0021,d.y*7.,.4+time*.0008));
  return max(.38,1.+fog.w*((e.a*.65+g.a*.35)*2.-1.)*2.2);}
vec3 fogLight(vec3 dir,vec3 sunC,vec3 moonC){float c=max(dot(dir,sunD),0.),m=max(dot(dir,moonD),0.);
  return grey(ambMean(),cl.x*cx.z)*.95+sunC*(.045+.10*pow(c,6.))*(1.-.8*cl.x)+moonC*(.045+.1*pow(m,6.));}
`;

// The land in its light: colour by height, season and slope, then sun, moon, sky, town lights, and the air in front of it.
export const LIT = `${HEAD}${PANO}${AIR}${AIR_LOOK}${LIGHTS}${AMB_LOOK}${CLOUD}${CLOUD_SHADE}${FOG}
uniform sampler2D tG,tB,tS,tK;uniform vec2 size;uniform vec4 season;uniform vec4 town;out vec4 o;
// season: snow line km, autumn colour, bare trees, snow on everything; town: light strength, share of windows lit, wet, -
float vn(vec2 p){return texture(tN,vec3(p,.37)).a;}
void main(){vec2 uv=gl_FragCoord.xy/size;ivec2 ip=ivec2(gl_FragCoord.xy);vec4 g=texelFetch(tG,ip,0),b=texelFetch(tB,ip,0);
  if(g.w<=0.){o=vec4(0.);return;}
  float d=g.w,cover=sat(fract(b.z)/.45),kind=floor(b.z),y=b.x+d*d/14600.;vec3 dir=landDir(uv);vec3 p=vec3(0.,EYE,0.)+dir/length(dir.xz)*d;p.y=y;
  vec3 n=g.xyz;float r=length(p.xz-SUMMIT),n1=vn(p.xz*.17)*.6+vn(mat2(.8,.6,-.6,.8)*p.xz*.39)*.4,n2=vn(mat2(.6,.8,-.8,.6)*p.xz*.71)*.45+vn(mat2(.28,-.96,.96,.28)*p.xz*1.93)*.35+vn(p.xz*5.1)*.20;
  // What it is made of.
  vec3 ever=vec3(.020,.034,.016),leaf=mix(vec3(.052,.078,.018),vec3(.13,.060,.018),season.y);leaf=mix(leaf,vec3(.075,.062,.050),season.z);
  float evergreen=kind>.5&&d<9.?step(.55,b.w):smoothstep(.36,.66,n2+.5*(n1-.5)+.12*(y-.7));
  vec3 wood=mix(leaf,ever,evergreen)*(.75+.5*(d<9.?fract(b.w*7.3):n1));
  vec3 rock=mix(vec3(.115,.082,.068),vec3(.070,.062,.060),sat(n1*1.6-.3))*(.8+.45*n2);
  vec3 low=mix(vec3(.10,.095,.065),vec3(.065,.090,.035),(1.-season.z)*.8);
  float line=1.50+.30*(n1-.5)+.45*(.5-b.y);
  float bare=smoothstep(line-.10,line+.10,y);
  vec3 alb=mix(d<9.&&kind<.5?low:wood,rock,bare);
  if(kind>1.5){float t=fract(b.w*5.7);alb=t<.45?vec3(.36,.34,.30):t<.75?vec3(.24,.19,.15):vec3(.17,.17,.18);if(n.y<.6){vec2 wq=vec2(azOf(dir)*d/.0042,y/.0031);vec2 wf=fract(wq);alb*=mix(1.,.35,step(.3,wf.x)*step(.35,wf.y)*step(.0008,.004-d*.0012));}if(n.y>.6)alb=mix(vec3(.12,.12,.13),vec3(.20,.10,.07),step(.7,fract(b.w*11.)));}
  // Snow lies lowest in the gullies and thins on steep and windy ribs.
  float sl=season.x+.55*(n1-.5)+.30*(n2-.5)-.95*(b.y-.42);
  float snow=smoothstep(-.10,.16,y-sl)*smoothstep(.25,.62,n.y);
  snow*=mix(1.,.86,smoothstep(.55,.2,b.y)*(1.-smoothstep(2.0,2.8,y)));
  float under=mix(.35,1.,bare);snow*=mix(under,1.,season.w);
  float fresh=season.w*(kind>.5&&kind<1.5?.62*smoothstep(.2,.8,n.y)+.12:smoothstep(.2,.7,n.y));snow=max(snow,fresh);
  alb=mix(alb,vec3(.84,.86,.89),sat(snow));alb*=1.-.35*town.z*(1.-snow);
  // Light.
  float h=.83+y;vec4 sh=texture(tS,uv);float wrap=kind>.5&&kind<1.5?.25:0.;
  vec3 sunC=sunE*trans(h,sunD.y+acos(clamp(RG/(RG+y+.83),0.,1.))*.35),moonC=moonE*trans(h,moonD.y);
  float ns=sat((dot(n,sunD)+wrap)/(1.+wrap)),nm=sat((dot(n,moonD)+wrap)/(1.+wrap));
  vec3 L=sunC*ns*sh.x*cloudShade(p,sunD);if(moonE.x>0.)L+=moonC*nm*sh.y*cloudShade(p,moonD);
  float open=mix(.55,1.,smoothstep(.75,.25,b.y))*(kind>.5&&kind<1.5?.55+.45*n.y:1.);
  float dull=cl.x*cx.z;vec3 A=grey(mix(ambSide(n),ambUp(),.35+.45*n.y),dull)*PI*mix(1.,.62,dull);
  A+=(sunC*max(sunD.y,0.)+A)*mix(.08,.55,sat(snow+season.w))*(.5-.5*n.y);
  vec3 c=alb/PI*(L+A*open);
  // Windows and street lamps.
  if(town.x>0.&&d<9.&&kind>1.5&&n.y<.6){vec2 w=vec2(azOf(dir)*d/.0034,y/.0031),wi=floor(w),wf=fract(w);
    float on=step(h1(wi+floor(b.w*999.)),town.y*(.4+fract(b.w*3.1)))*step(.22,wf.x)*step(wf.x,.85)*step(.25,wf.y);
    float warm=fract(b.w*17.+h1(wi)*.4);c+=town.x*on*mix(vec3(1.,.60,.26),vec3(.95,.93,.82),warm*warm)*(.25+.75*h1(wi+3.));}
  // The air in between: blue haze from the sky behind it, then mist.
  vec3 kE=(RAY+3.996e-3*haze*1.5)*exp(-y*.18);vec3 T=exp(-kE*d*.78);
  vec3 behind=texture(tK,skyUv(normalize(vec3(dir.x,max(dir.y,.02),dir.z)))).rgb;behind=grey(behind,dull)*mix(1.,.62,dull);
  c=c*T+behind*(1.-T);
  float patchy=mistAt(dir);
  float F=exp(-fogTau(d,dir)*patchy);c=c*F+fogLight(dir,sunE*trans(.9,sunD.y),moonE*trans(.9,moonD.y))*(1.-F);
  o=vec4(c*cover,cover);}`;

// Clouds, seen up to the land in front of them. rgb = their light, a = what passes through.
export const CLOUDS = `${HEAD}${PANO}${AIR}${AIR_LOOK}${LIGHTS}${AMB_LOOK}${CLOUD}
uniform sampler2D tG,tK;uniform vec2 size;uniform int steps;out vec4 o;
float hg(float c,float g){return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*c,1.5));}
float ph(float c){return .72*hg(c,.62)+.28*hg(c,-.22);}
float cap(vec3 p){vec3 q=p-vec3(SUMMIT.x+.22,2.96,SUMMIT.y);
  float w=texture(tN,vec3(q.x*.21+time*.0005,.3,q.z*.21)).a-.5,m=texture(tN,vec3(q.x*.8+time*.0016,q.y*1.3,q.z*.8)).g-.5;
  q.x+=w*.5;float r=length(q.xz*vec2(.70,1.))+w*.35;float drape=.10*exp(-r*r*1.5)-.20*r*r; // it lies over the top and sinks at the edges
  float t=.19*pow(max(0.,1.-r*r/1.9),.8)*(1.+w*1.1);if(t<=.004)return 0.;float y=q.y-drape-.02;
  float s=smoothstep(t,t*.25,abs(y)+m*.05);float layer=.62+.38*smoothstep(-.5,.5,sin((y+w*.05)*88.));return s*layer*smoothstep(1.38,.85,r);}
void main(){vec2 uv=gl_FragCoord.xy/size;vec3 d=cloudDir(uv);
  vec2 lu=landUv(d);float lim=62.;if(lu.y<1.){vec4 g=texture(tG,lu);if(g.w>0.)lim=g.w;}
  float s=max(d.y,.0015);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float a=(cl.y-EYE)/s,b=(cl.y+cl.z-EYE)/s;
  float R2=2.*6371.;a=a/(1.+a/(R2*s)*.8);b=b/(1.+b/(R2*s)*.8);
  float cs=dot(d,sunD),cm=dot(d,moonD);vec3 L=vec3(0.);float T=1.;float hit=0.,wsum=0.;
  vec3 up=grey(ambUp(),cl.x*cx.z),side=grey(ambSide(d),cl.x*cx.z);
  for(int pass=0;pass<2;pass++){
    float t0,t1;int n=steps;
    if(pass==0){if(cl.x<=.01)continue;t0=a;t1=min(b,lim);}
    else{if(cx.y<=0.||lim<14.)continue;vec3 c=vec3(SUMMIT.x,3.12,SUMMIT.y);float m=dot(c,d),q=dot(c,c)-m*m;if(q>5.)continue;float k=sqrt(5.-q);t0=m-k;t1=min(m+k,lim);n=26;}
    if(t1<=t0)continue;
    // Long steps through clear air; at a cloud one step back, then short ones until it is left again.
    float big=max((t1-t0)/float(n),.04+.006*t0),small=big*.22,t=t0+big*j;int clear=99;
    for(int i=0;i<n*3;i++){if(t>t1)break;float dt=clear<10?small:big;vec3 p=vec3(0.,EYE,0.)+d*t;p.y+=t*t/R2;
      float D=pass==0?density(p,coverAt(p.xz),clear<10):cap(p)*cx.y*6.;
      if(D<.01){clear++;t+=dt;continue;}if(clear>=10){clear=0;t-=big*(1.-.22*j);t=max(t,t0);continue;}clear=0;
      vec3 S=vec3(0.);
      for(int l=0;l<2;l++){vec3 ld=l==0?sunD:moonD,E=l==0?sunE:moonE;if(E.x<=0.)continue;
        vec3 tr=trans(.83+p.y,ld.y);if(lum(tr*E)<1e-5)continue;
        float od=0.,st=.09,q=.05;vec3 lq=normalize(vec3(ld.x,max(ld.y,.06),ld.z));
        for(int k=0;k<5;k++){vec3 pp=p+lq*(q+st*.5);od+=(pass==0?density(pp,coverAt(pp.xz),k<2):cap(pp)*cx.y*6.)*st;q+=st;st*=1.75;}
        float c=l==0?cs:cm;float m=0.,wa=1.,wb=1.,wg=1.;for(int k=0;k<3;k++){m+=wa*exp(-od*wb)*ph(c*wg);wa*=.55;wb*=.38;wg*=.55;}
        S+=E*tr*m;}
      float y=sat((p.y-cl.y)/cl.z);S+=mix(side*.55+up*.08,up*.75+side*.25,pass==0?y:.6)*mix(.55,1.,y)*.27;
      float e=exp(-D*dt);float dw=T*(1.-e);L+=S*dw*3.1;hit+=t*dw;wsum+=dw;T*=e;t+=dt;if(T<.01){T=0.;break;}}
  }
  // High thin cloud, streaked along the wind.
  if(cx.x>0.&&lim>60.&&d.y>.02){float t=7.6/(d.y+.02);vec2 p=d.xz*t+drift*1.6;float n=texture(tN,vec3(p.x/70.,p.y/19.,.2)).a*.6+texture(tN,vec3(p.x/23.+.4,p.y/6.,.7)).a*.4;
    float q=smoothstep(.62-.32*cx.x,.95,n)*.75*smoothstep(.02,.14,d.y);
    vec3 S=(sunE*trans(8.4,sunD.y)*ph(cs)*2.2+moonE*trans(8.4,moonD.y)*ph(cm)*2.2+up*.35);L+=T*q*S;T*=1.-q*.8;}
  // Far clouds fade into the air.
  if(wsum>0.){float z=hit/wsum;vec3 F=exp(-(RAY+3.996e-3*haze*1.3)*z*.62);vec3 k=texture(tK,skyUv(normalize(vec3(d.x,max(d.y,.01),d.z)))).rgb;k=grey(k,cl.x*cx.z)*mix(1.,.62,cl.x*cx.z);L=L*F+k*(1.-F)*(1.-T);}
  o=vec4(min(L,vec3(60.)),T);}`;

// A square of water: the slopes of many small waves, each moving at the speed its length gives it in deep water.
export const WAVE_COUNT = 56;
export const WAVES = `${HEAD}uniform vec4 w[${WAVE_COUNT}];uniform float amp[${WAVE_COUNT}];out vec4 o;void main(){vec2 p=gl_FragCoord.xy/256.;vec2 s=vec2(0.);
  for(int i=0;i<${WAVE_COUNT};i++){float a=6.2831853*dot(w[i].xy,p)+w[i].z;s+=w[i].xy*(amp[i]*cos(a));}o=vec4(s,dot(s,s),1.);}`;

export const VIEW = `${HEAD}${PANO}${AIR}${AIR_LOOK}${LIGHTS}${AMB_LOOK}${CLOUD}${FOG}
uniform sampler2D tG,tL,tK,tC0,tC1,tW;uniform float cmix;uniform vec2 size;uniform vec4 cam; // yaw, tan half width, tan half height, horizon 0..1
uniform mat3 stars;uniform vec4 moon; // cos and sin of the bright limb's tilt, phase cos, size
uniform vec4 wx; // rain, snow, wind, wave slope
uniform float expo,starE,still;out vec4 o;
vec4 clouds(vec3 d){vec2 u=cloudUv(d);u.y=min(u.y,.998);return mix(texture(tC0,u),texture(tC1,u),cmix);}
// Next to the mountain's edge, take only the cloud samples that belong to the same side of it.
vec4 cloudsBy(vec3 d,bool onLand){vec2 u=cloudUv(d);vec2 z=vec2(textureSize(tC0,0));vec2 q=u*z-.5,i=floor(q),k=q-i;vec4 s=vec4(0.);float w=0.;
  for(int a=0;a<2;a++)for(int b=0;b<2;b++){ivec2 t=clamp(ivec2(i)+ivec2(a,b),ivec2(0),ivec2(z)-1);vec3 e=cloudDir((vec2(t)+.5)/z);vec2 l=landUv(e);
    bool land=l.y<1.&&texture(tG,l).w>0.;float v=(a==0?1.-k.x:k.x)*(b==0?1.-k.y:k.y);v=v*(land==onLand?1.:.002)+1e-6;
    s+=v*mix(texelFetch(tC0,t,0),texelFetch(tC1,t,0),cmix);w+=v;}
  return onLand&&w<.012?vec4(0.,0.,0.,1.):s/w;}
float starField(vec3 d){float s=0.;for(int k=0;k<2;k++){vec3 a=abs(d);vec2 p;float f;if(a.x>a.y&&a.x>a.z){p=d.yz/a.x;f=d.x>0.?0.:1.;}else if(a.y>a.z){p=d.xz/a.y;f=d.y>0.?2.:3.;}else{p=d.xy/a.z;f=d.z>0.?4.:5.;}
    float n=k==0?46.:110.;p=(p*.5+.5)*n;vec2 i=floor(p);vec2 r=h2(i+f*211.+float(k)*1777.);float m=h1(i+f*97.+float(k)*331.+.5);
    float l=length((fract(p)-.15-.7*r)/n)*2.;float px=cam.y*2./size.x;s+=exp(-pow(l/(px*.85),2.))*pow(m,k==0?9.:14.)*(k==0?1.:.45);}
  return s;}
vec3 moonDisc(vec3 d){float c=dot(d,moonD);if(c<.9997)return vec3(0.);
  vec3 r=normalize(cross(vec3(0.,1.,0.),moonD)),u=cross(moonD,r);vec2 q=vec2(dot(d,r),dot(d,u))/moon.w;float l=dot(q,q);float px=cam.y*2./size.x/moon.w;
  float edge=sat((1.-sqrt(l))/px+.5);if(edge<=0.)return vec3(0.);vec2 e=vec2(q.x*moon.x+q.y*moon.y,-q.x*moon.y+q.y*moon.x);float z=sqrt(max(0.,1.-l));
  float si=sqrt(max(0.,1.-moon.z*moon.z));float lit=smoothstep(-.02,.10,e.x*si+z*moon.z);
  float sea=texture(tN,vec3(e*.17+.3,.8)).a*.6+texture(tN,vec3(e*.45,.4)).a*.4;
  return vec3(1.,.97,.91)*edge*(lit*mix(.42,1.,smoothstep(.40,.58,sea))+.012);}
vec3 above(vec3 d,bool sharp){
  vec3 c=texture(tK,skyUv(d)).rgb;vec4 k;vec4 l=vec4(0.);vec2 lu=landUv(d);
  if(sharp){if(starE>0.){c+=starE*starField(stars*d)*smoothstep(0.,.25,d.y+.03)*vec3(.92,.96,1.);}
    vec3 mt=trans(.84,moonD.y);if(moonD.y>-.01)c+=moonDisc(d)*mt*min(moonE.x*9.,2.6+moonE.x*.5);
    float sc=dot(d,sunD);if(sunD.y>-.02&&sc>.9999)c+=sunE*trans(.84,sunD.y)*300.*smoothstep(.999986,.999991,sc);
    if(lu.y<1.&&lu.y>0.){l=texture(tL,lu);k=cloudsBy(d,false);}else k=clouds(d);
  }else k=clouds(d);
  c=c*k.a+k.rgb;
  float pt=mistAt(d);
  float F=exp(-fogTau(60.,vec3(d.x,max(d.y,.001),d.z))*pt);c=c*F+fogLight(d,sunE*trans(.9,sunD.y),moonE*trans(.9,moonD.y))*(1.-F);
  if(l.a>0.){vec4 q=cloudsBy(d,true);float Q=exp(-fogTau(12.,d));vec3 near=q.rgb*Q+fogLight(d,sunE*trans(.9,sunD.y),moonE*trans(.9,moonD.y))*(1.-Q)*(1.-q.a);c=c*(1.-l.a)+l.rgb*q.a+near*l.a;}
  return c;}
// What the water mirrors: the same picture, softened.
vec3 mirrored(vec3 d,float lod){vec2 lu=landUv(d);vec3 c=texture(tK,skyUv(d)).rgb;vec4 k=clouds(d);c=c*k.a+k.rgb;
  float F=exp(-fogTau(60.,vec3(d.x,max(d.y,.001),d.z)));c=c*F+fogLight(d,sunE*trans(.9,sunD.y),moonE*trans(.9,moonD.y))*(1.-F);
  if(lu.y<1.){vec4 l=textureLod(tL,vec2(lu.x,max(lu.y,.002)),lod);float Q=exp(-fogTau(12.,d));vec3 near=k.rgb*Q+fogLight(d,sunE*trans(.9,sunD.y),moonE*trans(.9,moonD.y))*(1.-Q)*(1.-k.a);c=c*(1.-l.a)+l.rgb*k.a+near*l.a;}return c;}
float ringSlope(vec2 p,float t,out vec2 s){s=vec2(0.);vec2 i=floor(p);for(int a=-1;a<2;a++)for(int b=-1;b<2;b++){vec2 g=i+vec2(a,b);vec2 r=h2(g);float ph=t*1.3+r.x*7.+r.y*3.;float n=floor(ph);ph-=n;
    vec2 c=g+h2(g+n*17.);vec2 e=p-c;float l=length(e),w=ph*1.1;float v=sin((l-w)*34.)*exp(-pow((l-w)*9.,2.))*(1.-ph)*step(l,1.);s+=e/max(l,.01)*v;}return 0.;}
vec3 water(vec3 d,vec2 fc){
  float t=-EYE/d.y;vec2 p=d.xz*t*1000.; // metres
  float foot=t*1000.*cam.y*2./size.x;
  vec4 a=texture(tW,p/9.),b=texture(tW,mat2(.8,.6,-.6,.8)*p/31.+.37),c=texture(tW,mat2(.5,-.87,.87,.5)*p/140.+.11);
  float gust=.55+.9*texture(tN,vec3(p/900.+time*.0008,.5)).a;gust*=wx.w;
  vec2 s=(a.xy*.55+b.xy*mat2(.8,.6,-.6,.8)*.6+c.xy*.35)*gust;
  float var=max((a.z-dot(a.xy,a.xy))*.30+(b.z-dot(b.xy,b.xy))*.36+(c.z-dot(c.xy,c.xy))*.12,0.)*gust*gust+2e-6+.0010*wx.x;
  if(wx.x>0.&&t<.09){vec2 r;ringSlope(p*2.3,time,r);s+=r*.16*wx.x*smoothstep(.09,.02,t);}
  vec2 hd=normalize(d.xz);float g=-d.y;
  float sd=sqrt(var);vec3 R=vec3(0.);float W=0.;float j=fract(52.9829189*fract(dot(fc,vec2(.06711056,.00583715)))+(1.-still)*time*3.7);
  float along=dot(s,hd);vec2 side=vec2(hd.y,-hd.x);float acr=dot(s,side);
  int n8=g<.025?14:8;for(int i=0;i<n8;i++){float q=(float(i)+j)/float(n8);float x=q*2.-1.;float ge=sign(x)*sqrt(-log(max(1.-x*x,1e-3))*1.2)*.9; // about a normal distribution
    float sl=along+ge*sd;vec3 n=normalize(vec3(-(hd*sl+side*acr),1.).xzy);float nv=-dot(d,n);float w=max(nv,0.)/max(g,.002);w=min(w,5.);if(nv<=0.002)continue;
    vec3 r=reflect(d,n);r.y=abs(r.y)+.0004;r=normalize(r);float F=.02+.98*pow(1.-nv,5.);
    R+=w*F*mirrored(r,clamp(log2(sd*90.+1.)-.5,0.,4.));R+=w*(1.-F)*(ambMean()*vec3(.010,.028,.030)+(sunE*max(sunD.y,0.)*trans(.84,sunD.y)+moonE*max(moonD.y,0.))*vec3(.0009,.0032,.0034)*(1.-.8*cl.x));W+=w;}
  if(W<1e-3){vec3 r=normalize(vec3(d.x,abs(d.y)+.02,d.z));R=mirrored(r,2.)*(.02+.98*pow(1.-sat(g),5.));W=1.;}
  R/=W;
  // Glitter: the chance that a facet of the water points between the light and the eye.
  for(int l=0;l<2;l++){vec3 ld=l==0?sunD:moonD,E=l==0?sunE:moonE;if(ld.y<-.01||E.x<=0.)continue;vec3 lc=normalize(vec3(ld.x,max(ld.y,.003),ld.z));vec3 h=normalize(lc-d);vec2 hs=-h.xz/h.y-s;float v=var+3e-5;
    float P=exp(-dot(hs,hs)/(2.*v))/(2.*PI*v);float nh=h.y;float F=.02+.98*pow(1.-sat(dot(lc,h)),5.);
    float vis=clouds(ld).a;vec2 lu=landUv(ld);if(lu.y<1.&&abs(lu.x-.5)<.5)vis*=1.-texture(tL,lu).a;
    R+=min(E*trans(.84,ld.y)*vis*F*P/(4.*max(g,.02)*nh*nh*nh*nh),vec3(30.));}
  float Fg=exp(-fogTau(t,vec3(d.x,-1e-5,d.z)));return R*Fg+fogLight(d,sunE*trans(.9,sunD.y),moonE*trans(.9,moonD.y))*(1.-Fg);}
vec3 film(vec3 x){ // a film-like curve that keeps bright colours from turning
  x=max(x,0.);float l=max(max(x.r,x.g),x.b);x=mix(x,vec3(lum(x)),smoothstep(.9,7.,l)*.65);x=mix(vec3(lum(x)),x,.90)*.74;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 fc=gl_FragCoord.xy;vec2 u=fc/size;
  vec3 d=normalize(vec3((u.x*2.-1.)*cam.y,(u.y-cam.w)*2.*cam.z,1.));float c=cos(cam.x),s=sin(cam.x);d=vec3(d.x*c+d.z*s,d.y,-d.x*s+d.z*c);
  vec3 col;float shore=landUv(d).y;vec4 l=shore>0.&&shore<1.?texture(tL,landUv(d)):vec4(0.);
  if(d.y>=-.0002)col=above(d,true);
  else{col=l.a<.999?water(vec3(d.x,min(d.y,-.0012),d.z),fc):vec3(0.);col=col*(1.-l.a)+l.rgb;}
  // Rain and snow close to the eye.
  if(wx.x>0.){float a=0.;for(int i=0;i<5;i++){float z=1.+float(i)*.8;vec2 q=vec2((u.x-.5)*size.x/size.y,u.y);q.x+=q.y*(.05+.16*wx.z);q*=z*vec2(34.,2.6);q.y+=time*(9.+.7*float(i))+h1(vec2(floor(q.x),i))*17.;
      vec2 g=floor(q);float r=h1(g+float(i)*71.),len=.35+.4*h1(g+9.);vec2 e=fract(q);float at=.2+.6*h1(g+33.);
      a+=step(1.-.42*wx.x,r)*smoothstep(.055*z/2.2+.02,0.,abs(e.x-at))*smoothstep(0.,.3*len,e.y)*smoothstep(len,.7*len,e.y)*(1.-.13*float(i));}
    vec3 k=grey(ambMean(),1.)*2.1+sunE*trans(.84,sunD.y)*.01;col=mix(col,k,min(a*.34,.55));}
  if(wx.y>0.){float a=0.;for(int i=0;i<7;i++){float z=2.2+float(i)*float(i)*.85;vec2 q=vec2((u.x-.5)*size.x/size.y,u.y)*z;q.y+=time*(.16+.02*float(i))*(1.+.12*z);q.x+=time*wx.z*.30+.35*sin(time*.35+float(i)*2.+q.y*.7);
      q+=float(i)*13.7;vec2 g=floor(q);vec2 r=h2(g);vec2 e=fract(q)-.2-.6*r;float w=.016+.022*h1(g+5.);a+=step(1.-.8*wx.y,h1(g+77.))*smoothstep(w+.012,w*.3,length(e))*mix(.85,.45,float(i)/6.);}
    vec3 k=grey(ambMean(),1.)*1.7+(sunE*trans(.84,sunD.y))*.03;col=mix(col,k,min(a,.9));}
  col=film(col);col=mix(col*12.92,1.055*pow(max(col,1e-5),vec3(1./2.4))-.055,step(.0031308,col));
  o=vec4(col+(h1(fc+floor(time*24.)*(1.-still)*31.)-.5)/200.,1.);}`;
