import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mk = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false });

// Chaîne image : profondeur de champ, halo, traînée anamorphique, aberration, flou de vitesse, étalonnage, grain.
export class Cinema {
  constructor(r) {
    this.r = r; this.q = new FullScreenQuad(); this.dof = 0; this.focus = 18; this.flou = 0; this.vitesse = 0; this.force = 1;
    this.pre = mk(`varying vec2 vUv; uniform sampler2D t,d; uniform float near,far,focus,dof,flou,bande;
float z(float x){ float n=x*2.-1.; return 2.*near*far/(far+near-n*(far-near)); }
void main(){ vec3 c=min(texture2D(t,vUv).rgb,vec3(14.)); float dist=z(texture2D(d,vUv).x); float a=max(abs(dist-focus)-bande,0.)/max(dist,.01); gl_FragColor=vec4(c,clamp(max(a*dof,flou),0.,1.)); }`, { t: null, d: null, near: .1, far: 900, focus: 18, dof: 0, flou: 0, bande: 0 });
    this.gather = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float rayon; uniform int n;
void main(){ vec4 c=texture2D(t,vUv); vec3 s=c.rgb; float w=1.; float a=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), R=rayon*c.a;
 if(R>.6){ for(int i=1;i<40;i++){ if(i>=n)break; float f=sqrt(float(i)/float(n)); a+=2.39996; vec2 o=vec2(cos(a),sin(a))*f*R*px; vec4 k=texture2D(t,vUv+o); float m=smoothstep(f*c.a*.55-.02,f*c.a+.02,k.a); float l=1.+min(dot(k.rgb,vec3(.33)),6.)*.5; s+=k.rgb*m*l; w+=m*l; } }
 gl_FragColor=vec4(s/w,c.a); }`, { t: null, px: new THREE.Vector2(), rayon: 14, n: 28 });
    this.mix = mk(`varying vec2 vUv; uniform sampler2D t,b; uniform float on; uniform vec2 px; vec4 fl(vec2 u){ vec4 s=texture2D(b,u)*.25; for(int i=0;i<8;i++){ float a=float(i)*.7854; s+=texture2D(b,u+vec2(cos(a),sin(a))*px*(mod(float(i),2.)>.5?1.3:2.2))*.09375; } return s; } void main(){ vec3 c=min(texture2D(t,vUv).rgb,vec3(60.)); if(on>.5){ vec4 k=fl(vUv); c=mix(c,k.rgb,smoothstep(.04,.28,k.a)); } gl_FragColor=vec4(max(c,0.),1.); }`, { t: null, b: null, on: 1, px: new THREE.Vector2() });
    this.streak = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float pas,seuil; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-12;i<=12;i++){ float f=float(i), g=exp(-f*f*.018); vec3 c=texture2D(t,vUv+vec2(f*pas*px.x,0.)).rgb; if(seuil>0.){ float l=max(c.r,max(c.g,c.b)); c=min(c*smoothstep(seuil,seuil*2.2,l),vec3(6.)); } s+=c*g; w+=g; } gl_FragColor=vec4(s/w,1.); }`, { t: null, px: new THREE.Vector2(), pas: 2, seuil: 1.6 });
    this.fin = mk(`varying vec2 vUv; uniform sampler2D t,s; uniform float time,vit,aspect,calme,streak; uniform vec3 ombre,lumiere,teinteS;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 aces(vec3 v){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v=a*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(b*v,0.,1.); }
vec2 lens(vec2 u,float k){ vec2 p=(u-.5)*vec2(aspect,1.); float r=dot(p,p); return .5+p*(1.+k*r)/(1.+k*.35)/vec2(aspect,1.); }
vec3 ech(vec2 u){ float e=dot(u-.5,u-.5); float k=.0016+.0035*e+vit*.006; vec2 d=(u-.5); return vec3(texture2D(t,u-d*k).r,texture2D(t,u).g,texture2D(t,u+d*k).b); }
void main(){ vec2 u=lens(vUv,-.035-.10*vit); vec3 c; float j=h(gl_FragCoord.xy+fract(time)*61.);
 if(vit>.02){ c=vec3(0.); for(int i=0;i<12;i++){ float f=(float(i)+j)/12.; c+=ech(mix(u,vec2(.5),f*.17*vit)); } c/=12.; } else c=ech(u);
 c+=texture2D(s,u).rgb*teinteS*streak;
 float v=dot(vUv-.5,vUv-.5); c*=mix(1.,.30,smoothstep(.10,.62,v));
 c*=1.08; float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,c*lumiere,smoothstep(.05,.9,l)); c+=ombre*(1.-smoothstep(0.,.25,l));
 c=aces(c); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.10);
 c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
 float gr=(h(gl_FragCoord.xy+fract(time*(1.-calme))*113.)-.5); c+=gr*.052*(1.-.55*dot(c,vec3(.333))); gl_FragColor=vec4(c,1.); }`,
    { t: null, s: null, time: 0, vit: 0, aspect: 1, calme: 0, streak: 1, ombre: new THREE.Color(0, 0, 0), lumiere: new THREE.Color(1, 1, 1), teinteS: new THREE.Color(1, 1, 1) });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .75, .9); this.bloom.renderToScreen = false;
  }

  taille(w, h, q) {
    const H = { type: THREE.HalfFloatType, depthBuffer: false };
    [this.a, this.b, this.c, this.m, this.s1, this.s2].forEach((x) => { x?.depthTexture?.dispose(); x?.dispose(); });
    const d = new THREE.DepthTexture(w, h); d.type = THREE.UnsignedIntType;
    this.a = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: d });
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    this.b = new THREE.WebGLRenderTarget(hw, hh, H); this.c = new THREE.WebGLRenderTarget(hw, hh, H); this.m = new THREE.WebGLRenderTarget(w, h, H);
    this.s1 = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), H); this.s2 = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), H);
    this.bloom.setSize(w, h); this.opt = q; this.w = w; this.h = h;
  }

  passe(m, cible) { this.q.material = m; this.r.setRenderTarget(cible); this.q.render(this.r); }

  rendre(scene, cam, t, dt, calme) {
    const { r, pre, gather, mix, streak, fin, opt } = this, auto = r.autoClear; r.autoClear = true;
    r.setRenderTarget(this.a); r.render(scene, cam); r.autoClear = false;
    const on = opt.dof && (this.dof > .01 || this.flou > .01);
    if (on) {
      const u = pre.uniforms; u.t.value = this.a.texture; u.d.value = this.a.depthTexture; u.near.value = cam.near; u.far.value = cam.far; u.focus.value = this.focus; u.dof.value = this.dof; u.flou.value = this.flou; u.bande.value = this.bande ?? 0;
      this.passe(pre, this.b);
      const g = gather.uniforms; g.t.value = this.b.texture; g.px.value.set(1 / this.b.width, 1 / this.b.height); g.rayon.value = this.h * .0125 * (1 + this.flou * 1.4); g.n.value = opt.taps; this.passe(gather, this.c);
    }
    mix.uniforms.t.value = this.a.texture; mix.uniforms.b.value = this.c.texture; mix.uniforms.on.value = on ? 1 : 0; mix.uniforms.px.value.set(1 / this.c.width, 1 / this.c.height); this.passe(mix, this.m);
    if (opt.bloom) this.bloom.render(r, null, this.m, dt, false);
    const s = streak.uniforms; s.t.value = this.m.texture; s.px.value.set(1 / this.s1.width, 1 / this.s1.height); s.pas.value = 1; s.seuil.value = 1.5; this.passe(streak, this.s1);
    s.t.value = this.s1.texture; s.pas.value = 5; s.seuil.value = 0; this.passe(streak, this.s2);
    const f = fin.uniforms; f.t.value = this.m.texture; f.s.value = this.s2.texture; f.time.value = t % 100; f.vit.value = calme ? 0 : this.vitesse; f.aspect.value = this.w / this.h; f.calme.value = calme ? 1 : 0; f.streak.value = this.force;
    this.passe(fin, null); r.autoClear = auto;
  }
}
