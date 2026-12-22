// GLSL for everything that glows, turns or drifts. Each body is one quad; the
// fragment shader does the sphere, surface, light and halo. Output is
// premultiplied, so adding light with zero alpha gives additive glow.

const NOISE = `
precision highp float;
float hash(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float noise(vec3 x){
  vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
`;

export const QUAD_VS = `
attribute vec2 aPos; uniform vec2 uCenter,uSize,uView; varying vec2 vUv;
void main(){ vUv=aPos; vec2 px=uCenter+aPos*uSize; gl_Position=vec4(px.x/uView.x*2.-1., 1.-px.y/uView.y*2., 0., 1.); }
`;
// vUv.y points down the screen, like every pixel coordinate in the project.

export const PLANET_FS = `${NOISE}
varying vec2 vUv;
uniform float uExtent,uPx,uTime,uSeed,uKind,uSea,uCloud,uAtm,uRing,uTilt,uReveal,uCity,uGrain,uLife,uMoonR;
uniform vec3 uA,uB,uC,uAtmCol,uLight,uGlow,uLifeCol,uMoon;
vec3 surf; float emit; vec3 emitCol; float gloss;

float craters(vec3 p,float f){
  vec3 q=p*f, c=floor(q); float d=9.;
  for(int x=0;x<2;x++)for(int y=0;y<2;y++)for(int z=0;z<2;z++){
    vec3 g=c+vec3(float(x),float(y),float(z));
    vec3 o=g+.5*vec3(hash(g+3.1),hash(g+7.7),hash(g+5.3));
    d=min(d,length(q-o)/(.25+.35*hash(g+1.9)));
  }
  return smoothstep(.0,.75,d)-.35*smoothstep(.8,1.,d)*smoothstep(1.35,1.,d);
}
float height(vec3 s){
  float h=0.;                                     // one way out: D3D's compiler warns about early returns
  if(uKind<.5) h=fbm(s*2.6+uSeed)*.75+craters(s+uSeed*.01,3.2)*.22+craters(s,7.)*.1;
  else if(uKind<1.5) h=fbm(s*2.4+uSeed);
  else if(uKind<2.5) h=fbm(s*1.9+uSeed+fbm3(s*3.+uSeed)*.8);
  else h=fbm(s*3.+uSeed);
  return h;
}
void surface(vec3 s,float h){
  emit=0.; emitCol=vec3(0.); gloss=0.;
  if(uKind<.5){                                   // cratered rock
    surf=mix(uB,uA,smoothstep(.3,.75,h)); surf=mix(surf,uC,smoothstep(.62,.95,fbm3(s*5.+uSeed*2.))*.6);
  } else if(uKind<1.5){                           // molten
    float ridge=1.-abs(2.*fbm(s*2.6+uSeed+vec3(0.,uTime*.012,0.))-1.);
    float crack=smoothstep(.86,.985,ridge);
    surf=mix(uB,uA,h); emit=crack*(.75+.25*sin(uTime*.9+h*20.)); emitCol=mix(vec3(1.,.28,.05),vec3(1.,.85,.4),crack*crack);
  } else if(uKind<2.5){                           // seas and continents
    float land=smoothstep(uSea-.008,uSea+.012,h);
    float lat=abs(s.y);
    vec3 dry=mix(uB,uC,smoothstep(uSea+.03,uSea+.2,h+.12*noise(s*9.)));
    vec3 sea=mix(uA*.38,uA*1.15,smoothstep(uSea-.24,uSea,h));
    surf=mix(sea,dry,land); gloss=(1.-land)*.9;
    float ice=smoothstep(.78,.86,lat+.16*(noise(s*6.+uSeed)-.5));
    surf=mix(surf,vec3(.92,.96,1.),ice); gloss*=1.-ice;
    if(uCity>.5&&uCity<1.5){ float g=noise(s*34.+uSeed)*noise(s*13.); emit=land*smoothstep(.3,.62,g)*(1.-ice); emitCol=vec3(1.,.76,.38); }
    if(uCity>1.5){ float v=1.-abs(2.*fbm3(s*4.5+uSeed)-1.); emit=smoothstep(.9,1.,v)*(.6+.4*sin(uTime*.8-h*22.)); emitCol=uGlow; }
  } else if(uKind<3.5){                           // banded giant
    float warp=fbm3(vec3(s.x*2.2,s.y*5.,s.z*2.2)+uSeed+vec3(uTime*.006,0.,0.));
    float y=s.y*uGrain+warp*1.35;
    float band=.5+.5*sin(y*6.2831+uSeed);
    float fine=fbm3(vec3(s.x*2.5,s.y*26.+warp*5.,s.z*2.5)+uSeed);
    surf=mix(uB,uA,smoothstep(.15,.85,band)); surf=mix(surf,uC,smoothstep(.45,.8,fine)*.55);
    vec3 sp=normalize(vec3(cos(uSeed),-.32,sin(uSeed)));
    float st=length((s-sp)*vec3(1.,2.1,1.));
    surf=mix(surf,mix(uC,uB,.5+.5*sin(st*34.-uTime*.3)),smoothstep(.34,.2,st)*.85);
    // storms flash on the night side
    float bolt=step(.93,noise(vec3(floor(uTime*2.3)+uSeed,s.x*3.,s.z*3.)))*smoothstep(.62,.8,noise(s*24.+floor(uTime*2.3)));
    emit=bolt*(.5+.5*sin(uTime*40.)); emitCol=vec3(.75,.82,1.);
  } else {                                        // ice
    float r=1.-abs(2.*fbm(s*3.4+uSeed)-1.);
    surf=mix(uB,uA,smoothstep(.25,.7,h)); surf=mix(surf,uC,smoothstep(.88,1.,r)*.75); gloss=.45;
  }
}
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
void main(){
  vec2 p=vUv*uExtent; p.y=-p.y; float r=length(p);
  vec3 L=normalize(vec3(uLight.x,-uLight.y,uLight.z));
  vec3 col=vec3(0.); float a=0.;
  float disc=1.-smoothstep(1.-uPx*1.2,1.+uPx*.4,r);
  if(disc>0.){
    vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
    vec3 s=n; s.xy=rot(uTilt)*s.xy; s.xz=rot(uTime*.045+uSeed)*s.xz;
    float h=height(s);
    surface(s,h);
    float bloomed=0.;
    if(uLife>.01){                                // what lives here, seen from orbit: a stain by day, a glow by night
      float patchy=fbm3(s*4.2+uSeed*1.7); float vein=1.-abs(2.*fbm3(s*9.+uSeed+patchy*2.)-1.);
      bloomed=smoothstep(.62-.22*uLife,.8-.18*uLife,patchy)*(.45+.55*smoothstep(.55,.95,vein))*(1.-.6*step(.5,uKind)*step(uKind,1.5));
      surf=mix(surf,uLifeCol*(.35+.4*vein),bloomed*(.3+.35*uLife));
    }
    vec3 nn=n;
    if(uKind<2.5||uKind>3.5){                     // relief from the height field
      float e=.012; vec3 tx=normalize(vec3(n.z,0.,-n.x)); vec3 ty=cross(n,tx);
      vec3 sx=normalize(n+tx*e), sy=normalize(n+ty*e);
      sx.xy=rot(uTilt)*sx.xy; sx.xz=rot(uTime*.045+uSeed)*sx.xz; sy.xy=rot(uTilt)*sy.xy; sy.xz=rot(uTime*.045+uSeed)*sy.xz;
      float k=uKind>1.5&&uKind<2.5?(h>uSea?1.6:.0):2.4;
      nn=normalize(n-(tx*(height(sx)-h)+ty*(height(sy)-h))/e*.09*k);
    }
    float geo=dot(n,L); float lit=smoothstep(-.12,.35,geo)*max(0.,dot(nn,L)*.85+.15);
    vec3 c=surf*(lit*1.06+.02);
    c+=gloss*pow(max(0.,dot(reflect(-L,n),vec3(0.,0.,1.))),26.)*vec3(1.,.95,.85)*.75*step(0.,geo);
    if(uCloud>.01){
      vec3 q=s; q.xz=rot(-uTime*.012)*q.xz;
      float cl=smoothstep(1.02-uCloud,1.3-uCloud,fbm(q*vec3(2.3,3.6,2.3)+uSeed*3.+fbm3(q*2.)*1.4)+.28);
      c=mix(c,vec3(1.)*(smoothstep(-.12,.75,geo)*.86+.015),cl*.88); emit*=1.-cl*.7;
    }
    float night=uCity>1.5?1.:(uCity>.5||(uKind>2.5&&uKind<3.5)?smoothstep(.12,-.12,geo):1.);
    c+=emitCol*emit*night*1.25;
    c+=uLifeCol*bloomed*uLife*smoothstep(.22,-.2,geo)*(.55+.2*sin(uTime*.7+s.x*7.+s.y*5.));
    if(uAtm>.6&&uKind>1.5&&uKind<2.5){            // aurora rings round the poles, seen on the dark side
      float band=smoothstep(.09,0.,abs(abs(s.y)-.88));
      float curtain=.4+.6*fbm3(vec3(atan(s.z,s.x)*3.,s.y*6.,uTime*.25+uSeed));
      c+=mix(vec3(.25,1.,.55),vec3(.7,.35,1.),smoothstep(.85,.95,abs(s.y)))*band*curtain*smoothstep(.2,-.25,geo)*.85;
    }
    float fres=pow(1.-n.z,2.6);
    c+=uAtmCol*uAtm*fres*smoothstep(-.3,.5,geo)*.7;
    c*=mix(1.,.72,pow(1.-n.z,1.5)*(1.-uAtm));
    if(uMoonR>0.){                                // a moon between here and the star: a small round eclipse
      vec3 v=uMoon-n; float t=dot(v,L); float off=length(v-L*t);
      c*=1.-.86*step(0.,t)*smoothstep(uMoonR*1.35,uMoonR*.7,off)*smoothstep(-.1,.1,geo);
    }
    if(uRing>.5){                                 // shadow the ring throws on the cloud tops
      vec3 rn=normalize(vec3(sin(uTilt)*.95,.95*cos(uTilt),.33)); float t=-dot(n,rn)/dot(L,rn);
      float rr=length(n+L*t); if(t>0.&&rr>1.35&&rr<2.2) c*=.55;
    }
    // Uncharted worlds are a dark disc with a thin rim until the scan reaches them.
    vec3 dark=vec3(.075,.1,.2)*(.55+.7*max(0.,geo))+vec3(.2,.26,.45)*pow(1.-n.z,4.)*.6;
    c=mix(dark,c,uReveal);
    col=c*disc; a=disc;
  }
  float halo=exp(-(r-1.)*mix(11.,6.,uAtm))*smoothstep(1.-uPx,1.+uPx,r)*uAtm*uReveal*smoothstep(1.45,1.2,r);
  col+=uAtmCol*halo*smoothstep(-.55,.6,dot(normalize(vec3(p,.0001)),L))*.75*(1.-a);
  if(uRing>.5){
    vec3 rn=normalize(vec3(sin(uTilt)*.95,.95*cos(uTilt),.33));
    float z=-(p.x*rn.x+p.y*rn.y)/rn.z; vec3 q=vec3(p,z); float rr=length(q);
    float w=(rr-1.4)/.95;
    if(w>0.&&w<1.&&(z>0.||r>1.)){
      float g=.35+.65*noise(vec3(rr*26.,uSeed,1.)); g*=.55+.45*noise(vec3(rr*90.,uSeed,4.));
      g*=smoothstep(0.,.05,w)*smoothstep(1.,.9,w)*(1.-.85*smoothstep(.035,.0,abs(w-.62)));
      float b=dot(q,L); float sh=length(q-L*b); float shade=(b<0.)?smoothstep(.94,1.04,sh):1.;
      float ra=g*.85*uReveal; vec3 rc=mix(uA,vec3(.95,.9,.8),.45)*(.12+.95*shade);
      col=mix(col,rc,ra); a=mix(a,1.,ra);
    }
  }
  gl_FragColor=vec4(col,a);
}`;

export const STAR_FS = `${NOISE}
varying vec2 vUv;
uniform float uExtent,uPx,uTime,uSeed,uKind,uHeat;
uniform vec3 uA,uB;
void main(){
  vec2 p=vUv*uExtent; float r=length(p); float an=atan(p.y,p.x);
  vec3 col=vec3(0.); float a=0.;
  float edge=smoothstep(uExtent,uExtent*.55,r);
  if(uKind<.5){                                   // living star
    float disc=1.-smoothstep(1.-uPx,1.+uPx,r);
    if(disc>0.){
      vec3 n=vec3(p,sqrt(max(0.,1.-r*r))); vec3 s=n; float t=uTime*.03; s.xz=mat2(cos(t),-sin(t),sin(t),cos(t))*s.xz;
      float g=fbm(s*5.+uSeed+vec3(0.,uTime*.05,0.)); float w=fbm3(s*2.2+uSeed-uTime*.02);
      float spot=smoothstep(.36,.26,w);
      vec3 c=mix(uB,uA,smoothstep(.25,.65,g)); c=mix(c,vec3(1.,.98,.92),smoothstep(.5,.8,g)*.6+.18*n.z);
      c*=1.-spot*.3; c*=.62+.5*pow(n.z,.55);
      col=c*1.25*disc; a=disc;
    }
    float ray=fbm3(vec3(cos(an)*2.4,sin(an)*2.4,uTime*.07-r*.35)+uSeed);
    float cor=pow(max(0.,1./max(r,1.)),2.5+ray*3.)*step(1.-uPx,r)*(.55+.9*ray);
    col+=(uA*cor*.9+uB*exp(-(r-1.)*1.05)*.28)*edge*(1.-a);
  } else if(uKind<1.5){                           // black hole
    float hole=1.-smoothstep(.98-uPx,1.+uPx,r);
    vec2 q=vec2(p.x,p.y*3.4); float d=length(q); float th=atan(q.y,q.x);
    float disk=smoothstep(1.5,1.8,d)*smoothstep(4.4,2.2,d);
    float sw=fbm3(vec3(cos(th-uTime*1.4/d)*d*1.6,sin(th-uTime*1.4/d)*d*1.6,uSeed));
    float dop=.8+.42*(-p.x/max(r,.01));
    vec3 hot=mix(vec3(1.,.42,.12),vec3(1.,.93,.78),smoothstep(3.2,1.6,d));
    float front=step(0.,p.y);
    float ring=exp(-pow((r-1.13)*13.,2.))+.55*exp(-pow((r-1.32)*5.5,2.))*(.6+.6*sw);
    col=hot*ring*(.65+.6*dop);
    float vis=disk*(.35+1.1*sw)*dop*1.5;
    col+=hot*vis*(front>.5?1.:1.-hole);
    a=max(hole,min(1.,vis*.8)); col+=vec3(1.,.55,.25)*exp(-(r-1.)*1.6)*.12*edge*(1.-a);
  } else if(uKind<2.5){                           // white dwarf, pulsar, magnetar: tiny and fierce
    float core=exp(-r*r*2.6); col=vec3(1.)*core*1.5+uA*exp(-r*1.5)*.85;
    if(uHeat>.5&&uHeat<1.5){ float t=uTime*1.7; vec2 d=vec2(cos(t),sin(t)*.55+.5); d=normalize(d); float along=dot(p,d); float off=abs(p.x*d.y-p.y*d.x);
      col+=uA*exp(-off*off/(.012+.012*along*along))*exp(-abs(along)*.42)*1.1; }
    if(uHeat>1.5){ for(int i=0;i<3;i++){ float k=1.5+float(i)*1.05; vec2 q=vec2(abs(p.x)-k*.62,p.y); float e=length(q/vec2(.62,.95))-k*.62;
      col+=uA*exp(-e*e*46.)*(.42+.3*sin(uTime*2.2-float(i)*1.3)); } }
    col*=edge; a=core;
  } else {                                        // supernova remnant
    float n=fbm(vec3(p*.9,uTime*.02)+uSeed); float n2=fbm(vec3(p*2.2,uTime*.03)-uSeed);
    float shell=exp(-pow((r-2.5-n*1.2)*1.25,2.));
    col=mix(uA,vec3(.35,.85,.95),n2)*shell*(.25+1.3*n2)+vec3(1.,.45,.5)*exp(-pow((r-3.6-n*.7)*2.6,2.))*n*.8;
    col+=vec3(1.)*exp(-r*r*9.)*1.3+uA*exp(-r*2.4)*.45; col*=edge;
  }
  gl_FragColor=vec4(col,a);
}`;

// Drawn into a small texture, then stretched: clouds have no fine detail to lose.
export const NEBULA_FS = `${NOISE}
varying vec2 vUv; uniform vec2 uHalf,uCam; uniform float uTime,uSeed; uniform sampler2D uMask; uniform vec3 uTint; uniform float uFocus,uHome;
vec3 pal(float t){ return .5+.5*cos(6.2831*(t+vec3(.02,.18,.36))); }
void main(){
  vec2 w=uCam+vUv*uHalf; vec3 q=vec3(w*.045,uSeed+uTime*.004);
  vec2 wp=vec2(fbm3(q),fbm3(q+9.2)); float d=fbm(q*1.5+vec3(wp*2.6,0.)); float fil=1.-abs(2.*fbm(q*2.4+vec3(wp*3.4,4.))-1.);
  float hue=fbm3(vec3(w*.012,uSeed+3.));
  vec3 c=mix(vec3(.10,.16,.42),pal(hue*1.5+.52)*vec3(.75,.62,.95),smoothstep(.3,.7,wp.x+.1));
  c=mix(c,vec3(.95,.5,.36),smoothstep(.62,.95,fil)*smoothstep(.42,.7,d)*.55);
  float dens=smoothstep(.36,.82,d); float lane=smoothstep(.5,.72,fbm3(q*3.1+20.));
  vec3 lit=c*dens*(.55+.75*fil)*(1.-lane*.65);
  float m=texture2D(uMask,vec2(vUv.x*.5+.5,vUv.y*.5+.5)).r;
  m=mix(m,.62,uFocus);
  vec3 base=vec3(.012,.018,.052);
  // uncharted space keeps its colour, just quieter; long soft veils run through it
  float veil=smoothstep(.35,.8,fbm3(vec3(w.x*.016+wp.y*.5,w.y*.028-wp.x*.4,uSeed+uTime*.003)));
  vec3 veilCol=mix(vec3(.10,.17,.40),mix(vec3(.42,.14,.40),vec3(.08,.38,.42),smoothstep(.35,.65,hue)),smoothstep(.3,.75,wp.y));
  // pulled far out, the clouds would turn to noise: let them sink back
  float calm=smoothstep(170.,28.,uHalf.y);
  vec3 col=base+lit*(.08+.26*calm+.86*m*(.35+.65*calm))+veilCol*veil*(.14+.10*calm+.16*m)*(1.-lane*.5)+vec3(.02,.03,.075)*m;
  col+=vec3(.10,.95,.68)*uHome*(.05+.32*fil*fil*smoothstep(.3,.7,d));
  col+=uTint*uFocus*.09*exp(-dot(vUv,vUv)*1.4);
  gl_FragColor=vec4(col,1.);
}`;

export const SKY_FS = `
precision highp float; varying vec2 vUv; uniform sampler2D uNeb,uStars; uniform vec2 uView,uPan; uniform float uTime,uDim;
void main(){
  vec2 px=(vUv*.5)*uView;
  vec3 c=texture2D(uNeb,vec2(vUv.x,-vUv.y)*.5+.5).rgb;
  vec4 a=texture2D(uStars,(px+uPan*.10)/512.);
  vec4 b=texture2D(uStars,(px*.78+uPan*.22)/512.+.37);
  vec4 d=texture2D(uStars,(px*.6+uPan*.42)/512.+.71);
  float tw=.8+.2*sin(uTime*1.3+px.x*.05+px.y*.071);
  c+=a.rgb*.55+b.rgb*.7*tw+d.rgb*.9;
  float v=dot(vUv,vUv); c*=1.-.22*v; c*=uDim;
  float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); c+=(g-.5)/255.;
  gl_FragColor=vec4(c,1.);
}`;
