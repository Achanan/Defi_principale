// Un seul passage pour tous les voyages : un long tunnel noir dans l'espace, des étoiles qui filent, un peu de
// poussière dorée. Le lieu que l'on quitte s'ouvre au milieu de l'image ; le lieu où l'on va est visible au bout,
// grandit, et remplit l'écran. Aucune coupure : c'est la même image, avant et après.
import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { accent } from './engine.js';

const LONG = 120, NB = 340, PORTEE = 46;
const lisse = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// Bruit qui se répète sans couture, dessiné une seule fois : nuage, filaments, grain, poussière.
const bruit = /* glsl */`
precision highp float; varying vec2 vUv;
float h(vec2 p,float n){ p=mod(p,n); vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float v(vec2 p,float n){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i,n),h(i+vec2(1,0),n),f.x),mix(h(i+vec2(0,1),n),h(i+vec2(1,1),n),f.x),f.y); }
float fb(vec2 u,float n,int o){ float s=0.,a=.5; for(int i=0;i<7;i++){ if(i>=o)break; s+=a*v(u*n,n); n*=2.; a*=.52; } return s; }
void main(){ vec2 u=vUv; vec2 w=vec2(fb(u,4.,4),fb(u+.37,4.,4))-.5; float a=fb(u+w*.18,5.,7);
  float r=0.,k=.55,n=4.; vec2 q=u+w*.22; for(int i=0;i<6;i++){ float x=1.-abs(2.*v(q*n,n)-1.); r+=k*x*x*x; k*=.55; n*=2.; }
  gl_FragColor=vec4(a,r*.82,fb(u,16.,5),pow(fb(u+w*.1,40.,3),3.)); }`;

const frag = /* glsl */`
precision highp float; varying vec2 vUv;
uniform float uFov,uAspect,uS,uT,uFin,uV,uLum,uPx,uDebut; uniform vec2 uK2,uK3,uReg; uniform vec3 uA,uB,uC; uniform sampler2D tb; uniform float uRoll;
vec2 axe(float z){ return uK2*z*z+uK3*z*z*z; }
// Première rencontre du rayon avec une paroi de rayon R autour de l'axe courbe.
float paroi(vec2 p,float R){ float z=.02; for(int i=0;i<24;i++){ float d=R-length(p*z-axe(z)); if(d<.004*R||z>${PORTEE}.)break; z+=min(d*.82/(length(p-(2.*uK2*z+3.*uK3*z*z))+.02),sqrt(max(d,.0)/(length(uK2)+.0006))*.72); } return z; }
vec4 lire(vec2 u,float lod){ return textureLod(tb,u,lod); }
// Gaz d'une paroi : couleur en rgb, opacité en a.
vec4 gaz(vec2 p,float R,float g,out float z){
  z=paroi(p,R); vec2 q=p*z-axe(z); float a=atan(q.y,q.x)*.15915494+uRoll*.2, s=z+uS; a+=s*.006*g;
  // Niveau de détail d'après la taille du pixel sur la paroi.
  float px=uPx*z*z/R, lod=log2(max(1.,px*1024./9.)), la=log2(max(1.,uPx*z/R*1024.*.32)); lod=mix(la,max(la,lod),.5)+1.1;
  vec2 u=vec2(a*2.,s*.055)+g*vec2(.31,.17); vec4 w=lire(u*vec2(1.,.5),lod);
  vec4 f=lire(u+(w.xy-.5)*vec2(.14,.06),lod), fi=lire(u*vec2(3.,1.6)+(w.zx-.5)*.1+.4,lod+1.2);
  float nuage=smoothstep(.36,.78,f.x*.75+w.x*.4), fil=f.y*f.y*(.35+fi.y*1.5), trou=smoothstep(.3,.62,w.z*.5+f.x*.55);
  float m=smoothstep(.34,.62,w.y*.7+f.z*.35); vec3 c=mix(uA,uB,m);
  float vif=pow(clamp(fil*1.15,0.,1.5),2.6)*trou;
  vec3 col=c*nuage*nuage*(.012+.07*fi.x*fi.x)+mix(c,uC,smoothstep(.5,1.35,fil)*.6)*vif*.4+mix(c,uC,.35)*f.w*f.w*f.w*.6*trou;
  // Un côté du virage est éclairé, l'autre reste dans la nuit.
  float l=.5+.5*dot(normalize(q),normalize(-uK2*400.-uReg*.6+vec2(.12,.5))); col*=.34+1.6*l*l*l;
  // La lumière du bout glisse le long des parois.
  float d=max(0.,uFin-s); col*=1.+.3*exp(-d*.16)*uLum; col*=smoothstep(0.,14.,d)*.8+.2; col+=mix(uB,uC,.4)*exp(-d*.9)*fil*fil*.35*uLum;
  float brume=smoothstep(30.,5.,z)*smoothstep(uDebut,uDebut+5.,s);
  return vec4(col*brume,clamp(nuage*.6+fil*.5,0.,.9)*brume); }
void main(){
  vec2 p=(vUv*2.-1.)*vec2(uAspect,1.)*uFov; float c0=cos(uRoll),s0=sin(uRoll); p=mat2(c0,s0,-s0,c0)*p+uReg;
  vec3 col=vec3(0.); float T=1.,z,zi=0.;
  for(int i=0;i<2;i++){
    float R=i==0?1.:2.1, g=float(i)+1.; vec4 m=gaz(p,R,g,z); float s=z+uS, de=1.-smoothstep(uFin-.4,uFin+.2,s); if(i==0)zi=s;
    col+=m.rgb*T*(i==0?1.:.8)*de; T*=1.-m.a*de*.8; }
  gl_FragColor=vec4(col,smoothstep(uFin-.5,uFin+1.5,zi)); }`;

// Image finale : le lieu quitté, le tunnel, le lieu d'arrivée au bout.
const pose = /* glsl */`
precision highp float; varying vec2 vUv; uniform float uFov,uAspect,uS,uFin,uLum,uRoll,uOuv; uniform vec2 uK2,uK3,uReg; uniform vec3 uA,uC; uniform sampler2D tg,tDep,tArr;
vec2 axe(float z){ return uK2*z*z+uK3*z*z*z; }
void main(){
  vec4 gz=texture2D(tg,vUv); vec3 col=gz.rgb;
  vec2 n=vUv*2.-1., p=n*vec2(uAspect,1.)*uFov; float c0=cos(uRoll),s0=sin(uRoll); p=mat2(c0,s0,-s0,c0)*p+uReg;
  float dz=max(.02,uFin-uS), zl=min(max(uFin-uS,.02),${PORTEE}.); vec2 so=axe(zl)/max(1.,zl), q=p-so; float re=length(q)*dz, r=length(q);
  // Tout au bout, d'abord une simple lueur.
  float vu=smoothstep(${PORTEE}.,24.,uFin-uS)*uLum; col+=mix(uC,uA,.5)*(.0006/(r*r+.0022))*vu*smoothstep(1.2,9.,dz);
  // Puis la destination elle-même : petite au loin, exactement à sa place à l'arrivée.
  float ech=clamp(1.04/(dz*uFov),.34,1.); vec2 oc=so-uReg; oc=mat2(c0,-s0,s0,c0)*oc/vec2(uAspect,1.)/uFov;
  float m=smoothstep(1.03,.62,re)*smoothstep(.05,.6,max(gz.a,step(uFin,uS+.6)))*vu;
  if(m>.002) col=mix(col,texture2D(tArr,clamp((n-oc)/ech*.5+.5,0.,1.)).rgb,m);
  // Départ : le lieu quitté s'ouvre par le milieu et passe derrière nous.
  if(uOuv<.999){ float ro=uOuv*uOuv*2.6, d=length(n*vec2(uAspect,1.)), k=smoothstep(ro*.55-.02,ro+.02,d); vec2 u=.5+n*.5/(1.+uOuv*.8); col=mix(col,texture2D(tDep,u).rgb,k*(1.-smoothstep(.55,1.,uOuv))); }
  gl_FragColor=vec4(col,1.); }`;

// Étoiles : chaque trait est un vrai point dans le tunnel, étiré par la vitesse.
const etV = /* glsl */`
attribute vec4 aE; uniform float uFov,uAspect,uS,uFin,uV,uRoll,uH,uDebut,uOuv; uniform vec2 uK2,uK3,uReg; uniform vec3 uA,uB; varying vec2 vQ; varying vec3 vC;
vec2 axe(float z){ return uK2*z*z+uK3*z*z*z; }
vec2 pr(vec2 q,float z){ vec2 p=(q+axe(z))/z-uReg; float c=cos(uRoll),s=sin(uRoll); p=mat2(c,-s,s,c)*p; return p/vec2(uAspect,1.)/uFov; }
void main(){
  float z=mod(aE.z-uS,${PORTEE}.)+.16, l=.02+uV*(.35+aE.w*.5); vec2 q=vec2(cos(aE.x),sin(aE.x))*aE.y;
  vec2 a=pr(q,z+l),b=pr(q,z), d=(b-a)*vec2(uAspect,1.); float ln=length(d); d=ln>1e-5?d/ln:vec2(1.,0.); vec2 n=vec2(-d.y,d.x);
  float t=(1.5+aE.w*1.6)*(1.+.5/z), w=t/uH*1.7; vec2 x=mix(a,b,position.y)+(n*position.x*w+d*(position.y*2.-1.)*w)/vec2(uAspect,1.);
  float s=z+uS, br=(.12+aE.w*aE.w*1.2)*smoothstep(26.,6.,z)*smoothstep(.16,.5,z)*step(s,uFin+2.)*smoothstep(uDebut,uDebut+4.,s);
  br*=1./(1.+ln*1.6); br*=smoothstep(1.35,.45,length(axe(z))*.25/max(1.,aE.y)); float k=fract(aE.w*37.3); vC=mix(vec3(1.,.97,.92),mix(vec3(1.),uA,.8),step(.6,k))*br*1.35*smoothstep(.1,.6,uOuv)*(1.-smoothstep(uFin-1.,uFin+.6,uS));
  vQ=vec2(position.x,position.y*2.-1.); gl_Position=vec4(x,0.,1.); }`;
const etF = /* glsl */`
precision highp float; varying vec2 vQ; varying vec3 vC; void main(){ float a=exp(-vQ.x*vQ.x*3.2)*pow(max(0.,1.-vQ.y*vQ.y),1.4); gl_FragColor=vec4(vC*a,a); }`;

export class Tunnel {
  constructor(world) {
    this.w = world; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, .1, 10);
    this.sens = 1; this.k = 0; this.dur = 5; this.course = null; this.warp = 0; this.dof = 0; this.mise = 30; this.annee = 2026; this.onAnnee = () => {}; this.sx = this.sy = 0; this.vite = 1; this.de = this.vers = 2026; this.derniere = 2026;
    this.rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
    const v = (x) => ({ value: x }), u = (this.u = { uS: v(0), uT: v(0), uFin: v(LONG), uDebut: v(-40), uV: v(0), uLum: v(0), uPx: v(.001), uH: v(900), uRoll: v(0), uFov: v(.6), uAspect: v(1), uK2: v(new THREE.Vector2()), uK3: v(new THREE.Vector2()), uReg: v(new THREE.Vector2()), uA: v(new THREE.Color()), uB: v(new THREE.Color()), uC: v(new THREE.Color('#fff6ea')), tb: v(this.rt.texture), tg: v(null), tDep: v(null), tArr: v(null), uOuv: v(0) });
    const geo = new THREE.PlaneGeometry(2, 2), vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', plein = (fragmentShader) => { const q = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: vs, fragmentShader })); q.frustumCulled = false; return q; };
    this.calcul = new THREE.Scene(); this.calcul.add(plein(bruit)); this.gaz = new THREE.Scene(); this.gaz.add(plein(frag)); this.scene.add(plein(pose));
    this.rg = new THREE.WebGLRenderTarget(4, 4, { ...world.cinema.leger, type: THREE.HalfFloatType, format: THREE.RGBAFormat, internalFormat: null, depthBuffer: false }); u.tg.value = this.rg.texture;
    this.dep = new THREE.WebGLRenderTarget(4, 4); this.arr = new THREE.WebGLRenderTarget(4, 4); u.tDep.value = this.dep.texture; u.tArr.value = this.arr.texture; this.pretArr = false;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    let z = 11; const rd = () => (z = (z * 16807) % 2147483647) / 2147483647, E = new Float32Array(NB * 4);
    for (let i = 0; i < NB; i++) { E[i * 4] = rd() * 6.2832; E[i * 4 + 1] = .16 + 2.6 * Math.pow(rd(), 1.4); E[i * 4 + 2] = rd() * PORTEE; E[i * 4 + 3] = Math.pow(rd(), 2.2); }
    g.setAttribute('aE', new THREE.InstancedBufferAttribute(E, 4)); g.instanceCount = NB;
    const st = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: etV, fragmentShader: etF, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation })); st.frustumCulled = false; st.renderOrder = 2; this.scene.add(st);
    this._c = new THREE.Color();
  }

  preparer(de, vers, sens = vers > de ? 1 : -1) { this.sens = sens; this.de = de; this.vers = vers; this.derniere = de; this.k = 0; this.annee = de; this.vite = 1; this.pretArr = false; this.place(); }

  // Photographie un lieu (le départ, puis l'arrivée) dans la même lumière que le film.
  saisir(scene, camera, cible) {
    const r = this.w.renderer, c = this.w.cinema, W = c.w, H = c.h; let x = this[cible];
    if (x.width !== W || x.height !== H || x.samples !== c.opt.msaa) { x.dispose(); x = this[cible] = new THREE.WebGLRenderTarget(W, H, { ...c.leger, samples: c.opt.msaa }); this.u[cible === 'dep' ? 'tDep' : 'tArr'].value = x.texture; }
    const av = r.getRenderTarget(); r.setRenderTarget(x); r.render(scene, camera); r.setRenderTarget(av); if (cible === 'arr') this.pretArr = true;
  }

  lancer(dur) { this.dur = dur; return new Promise((fin) => { this.course = { fin }; }); }
  hater() { if (this.course) this.vite = 5; }
  cuire(r) { if (this._cuit) return; this._cuit = true; r.setRenderTarget(this.rt); r.render(this.calcul, this.camera); r.setRenderTarget(null); }
  prerender(r) { this.cuire(r); r.setRenderTarget(this.rg); r.render(this.gaz, this.camera); r.setRenderTarget(null); }
  resize(w, h, pr = 1) { this.camera.aspect = w / h; this.u.uAspect.value = w / h; this.u.uH.value = Math.max(560, h * pr); const k = Math.min(.5, Math.sqrt(4.2e5 / (w * h * pr * pr))), W = Math.max(2, Math.round(w * pr * k)), H = Math.max(2, Math.round(h * pr * k)); this._px = 2 / H; if (this.rg.width !== W || this.rg.height !== H) this.rg.setSize(W, H); }

  place() {
    const k = this.k, s = this.sens, u = this.u, e = Math.sin(Math.PI * k);
    // Départ lent, pleine vitesse au milieu, freinage devant la destination.
    const x = lisse(-.1, 1.02, k), x0 = lisse(-.1, 1.02, 0), av = Math.min(1, (x - x0) / (lisse(-.1, 1.02, 1) - x0)); u.uS.value = av * (LONG + .8);
    u.uV.value = .04 + .34 * e ** 1.4; this.warp = .2 * e; this.brume = .15 * e; u.uOuv.value = lisse(0, .2, k);
    // Le tunnel file tout droit ; il respire à peine, puis se fige devant la destination.
    const z = lisse(.06, .2, k) * (1 - lisse(.66, .9, k)), o = u.uS.value;
    u.uK2.value.set(Math.sin(o * .05) * .0022 * z, Math.sin(o * .041 + 1) * .0022 * z); u.uK3.value.set(0, 0);
    u.uReg.value.set(this.sx * .04 * z, this.sy * .03 * z); u.uRoll.value = Math.sin(o * .02) * .05 * z;
    u.uFov.value = Math.tan((this.w.portrait ? 33 : 26) * Math.PI / 180) * (1 + .3 * e ** 2); u.uPx.value = (this._px ?? .002) * u.uFov.value;
    u.uLum.value = lisse(.3, .6, k) * (this.pretArr ? 1 : 0); u.uT.value = this._t ?? 0;
    u.uA.value.copy(OR); u.uB.value.copy(IVOIRE); accent(THREE.MathUtils.lerp(this.de, this.vers, k), this._c); u.uA.value.lerp(this._c, .3);
  }

  update(t, dt) {
    this._t = t;
    // On n'approche du bout qu'une fois la destination prête.
    if (this.course) this.k = Math.min(this.pretArr ? 1 : .42, this.k + dt * this.vite / this.dur);
    const m = this.w.souris; this.sx += (m.x - this.sx) * .05; this.sy += (m.y - this.sy) * .05; this.place();
    this.annee = THREE.MathUtils.lerp(this.de, this.vers, lisse(.14, .84, this.k));
    const y = Math.round(this.annee); if (y !== this.derniere) { this.derniere = y; this.onAnnee(y, y === this.vers); }
    if (this.course && this.k >= 1) { const { fin } = this.course; this.course = null; fin(); }
  }
}
const OR = new THREE.Color('#d8944a'), IVOIRE = new THREE.Color('#cdb696');
