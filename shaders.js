// Colours throughout these shaders are display-referred.
export const air = `
uniform vec3 sun, horizon, zenith, sunlight;
uniform float day, haze, dusk;
vec3 atmosphere(vec3 ray) {
 float glare=pow(max(dot(ray,sun),0.),6.);
 return mix(horizon,zenith,pow(clamp(ray.y*4.1,0.,1.),.57))
   +glare*vec3(.46,.26,.09)*(.25+.75*dusk)*day;
}
vec3 fogged(vec3 c,vec3 pos){
 vec3 dir=pos-cameraPosition;float d=length(dir);
 float f=1.-exp(-pow(d*haze,1.7));
 return mix(c,mix(atmosphere(normalize(dir)),vec3(.46,.63,.82),day*.48*(1.-smoothstep(3700.,7900.,d))),f);
}
`;
export const skyVS = `varying vec3 ray;
 void main(){ray=position;gl_Position=(projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.)).xyww;}`;
export const skyFS =
  air +
  `
varying vec3 ray;
void main(){
 vec3 dir=normalize(ray);
 float s=length(dir-sun);
 vec3 c=atmosphere(dir)+day*vec3(1.,.82,.52)*(.045/(s+.025)+1.-smoothstep(.023,.026,s));
 vec2 p=dir.xz/max(dir.y,.02)*82.;
 float stars=step(.998,fract(sin(dot(floor(p),vec2(32.52,46.36)))*14361.2))*(1.-smoothstep(.0,.17,length(fract(p)-.5)));
 gl_FragColor=vec4(c+stars*(1.-day)*smoothstep(0.,.23,dir.y),1.);
}`;
export const solidVS = `
varying vec3 vP,vN,vC,vLocal;
varying vec4 vSpec;
#ifdef USE_INSTANCING
 attribute vec4 spec;
#else
 attribute vec3 tint;
#endif
void main(){
 #ifdef USE_INSTANCING
  vP=(instanceMatrix*vec4(position,1.)).xyz;
  vN=normalize(mat3(instanceMatrix)*normal);
  vC=instanceColor; vSpec=spec;
  vLocal=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 #else
  vP=position;vC=tint;vN=normal;vSpec=vec4(0.);vLocal=vec3(0.);
 #endif
 gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
export const solidFS =
  air +
  `
varying vec3 vP,vN,vC,vLocal;
varying vec4 vSpec;
uniform mat4 lightVP;
uniform sampler2D shadowTex;
uniform vec2 texel;
float hash(vec2 v){
 vec3 p=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float shadow(vec3 p){
 vec3 q=(lightVP*vec4(p,1.)).xyz*.5+.5;
 if(max(abs(q.x-.5),abs(q.y-.5))>.497)return 1.;
 float z=q.z-.00024;
 vec2 s=texel*.53;
 return .25*(step(z,texture2D(shadowTex,q.xy+s).x)+step(z,texture2D(shadowTex,q.xy-s).x)
    +step(z,texture2D(shadowTex,q.xy+vec2(s.x,-s.y)).x)+step(z,texture2D(shadowTex,q.xy+vec2(-s.x,s.y)).x));
}
void main(){
 vec3 N=normalize(vN);
 float light=max(dot(N,sun),0.);
 float lit=light>.01&&day>.05?shadow(vP+N*.85):1.;
 vec3 amb=mix(vec3(.075,.123,.225),vec3(.435,.552,.706),day)*(.85+.15*N.y);
 vec3 c=vC*(amb+sunlight*lit*light);
 #ifdef FACADE
 float style=vSpec.x,seed=vSpec.y,level=vP.y-vSpec.z;
 float ao=.68+.32*smoothstep(0.,min(65.,vSpec.w*.55),level);
 if(N.y<.5 && level>1.){
  float u=dot(vLocal.xz,vec2(1.));
  float glass=step(.49,style);
  vec2 uv=vec2(u/(glass>.5?2.95:3.45),level/3.7)+vec2(seed*49.,0.);
  vec2 grid=abs(fract(uv)-.5),aa=clamp(fwidth(uv)*.5,.001,.55);
  vec2 window=1.-smoothstep(mix(vec2(.236,.29),vec2(.448,.388),glass)-aa,mix(vec2(.236,.29),vec2(.448,.388),glass)+aa,grid);
  float pane=window.x*window.y;
  float value=hash(floor(uv)+seed*340.);
  vec3 view=normalize(vP-cameraPosition);
  vec3 refl=reflect(view,N);
  vec3 glint=mix(vec3(.045,.105,.155),vec3(.275,.49,.61),smoothstep(0.,180.,level));
  glint+=.085*value+.082*sin(refl.x*12.+seed*25.);
  float shine=pow(max(dot(sun,refl),0.),10.);
  vec3 glassColor=glint*(.14+.86*day)*(.75+.25*lit)+sunlight*(.25*lit*light+shine*.96);
  c=mix(c,glassColor,pane);
  if(style>.82)c*=.83+.17*smoothstep(.03,.08,abs(fract(uv.x/4.)-.5));
  if(style<.18)c*=.77+.23*smoothstep(.0,.16,fract(uv.y));
  c*=ao;
  float on=smoothstep(.54,.56,value+seed*.18);
  c+=mix(vec3(1.,.56,.16),vec3(1.,.89,.62),hash(floor(uv)*.67))*on*pane*(1.-day*.97);
  if(glass>.5&&vSpec.w-level<2.)c+=vec3(.45,.72,1.)*(1.-day)*.8;
 }else c*=1.05;
 #endif
 if(vSpec.x>1.5)c+=vC*(1.-day)*2.;
 #ifndef USE_INSTANCING
 if(vC.r>.938&&vC.g>.84&&vC.b>.74)c+=vec3(.77,.55,.32)*(1.-day);
 #endif
 gl_FragColor=vec4(fogged(c,vP),1.);
}`;
export const waterFS =
  air +
  `
uniform sampler2D mirror;
uniform vec2 resolution;
varying vec3 vP;
void main(){
 vec2 uv=gl_FragCoord.xy/resolution;
 vec3 ray=normalize(vP-cameraPosition);
 vec2 x=vP.xz;
 float wave=sin(x.x*.21+x.y*1.7+sin(x.x*.47+x.y))+sin(x.y*2.84-x.x*.12)+sin(x.x*.022+x.y*.18);
 vec3 refl=texture2D(mirror,vec2(1.-uv.x+.0013*wave,uv.y+.006*wave)).rgb;
 vec3 body=mix(vec3(.018,.074,.131),vec3(.072,.414,.504),day);
 float glare=pow(max(dot(reflect(ray,vec3(0,1.,0)),sun),0.),26.);
 vec3 c=mix(body,refl,clamp(.68+ray.y,.28,.72))+.018*wave*day+sunlight*glare*(.45+wave*.16);
 gl_FragColor=vec4(fogged(c,vP),1.);
}`;
