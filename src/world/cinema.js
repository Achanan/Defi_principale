import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mk = (fragmentShader, uniforms, plus = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, ...plus });
const Z = 'float z(float x){ float n=x*2.-1.; return 2.*near*far/(far+near-n*(far-near)); }';
const AJOUT = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };

// Chaîne image. La scène est calculée à une résolution qui suit la machine ; tout le reste se fait sur
// de petites images, et la dernière passe, en pleine résolution, remonte le détail (netteté, grain).
export class Cinema {
  constructor(r) {
    this.r = r; this.q = new FullScreenQuad(); this.dof = 0; this.focus = 18; this.flou = 0; this.vitesse = 0; this.force = 1; this.halo = .3;
    this.pre = mk(`varying vec2 vUv; uniform sampler2D t,d; uniform float near,far,focus,dof,flou; ${Z}
void main(){ vec3 c=min(texture2D(t,vUv).rgb,vec3(14.)); float dist=z(texture2D(d,vUv).x); float a=abs(dist-focus)/max(dist,.01); gl_FragColor=vec4(c,clamp(max(a*dof,flou),0.,1.)); }`, { t: null, d: null, near: .1, far: 900, focus: 18, dof: 0, flou: 0 });
    this.gather = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float rayon; uniform int n;
void main(){ vec4 c=texture2D(t,vUv); vec3 s=c.rgb; float w=1.; float a=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), R=rayon*c.a;
 if(R>.6){ for(int i=1;i<40;i++){ if(i>=n)break; float f=sqrt(float(i)/float(n)); a+=2.39996; vec2 o=vec2(cos(a),sin(a))*f*R*px; vec4 k=texture2D(t,vUv+o); float m=smoothstep(f*c.a*.55-.02,f*c.a+.02,k.a); float l=1.+min(dot(k.rgb,vec3(.33)),6.)*.5; s+=k.rgb*m*l; w+=m*l; } }
 gl_FragColor=vec4(s/w,c.a); }`, { t: null, px: new THREE.Vector2(), rayon: 14, n: 28 });
    // Halo : une petite pyramide d'images, descendue puis remontée.
    this.vif = mk('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec2 o=vec2(mod(float(i),2.)*2.-1.,float(i/2)*2.-1.); vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(12.)); float l=max(c.r,max(c.g,c.b)), k=1./(1.+l*.25); s+=c*smoothstep(.8,1.2,l)*k; w+=k; } gl_FragColor=vec4(s/w,1.); }', { t: null, px: new THREE.Vector2() });
    this.bas = mk('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 s=texture2D(t,vUv).rgb*4.; s+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv-vec2(px.x,-px.y)).rgb; gl_FragColor=vec4(s*.125,1.); }', { t: null, px: new THREE.Vector2() });
    this.haut = mk('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 s=vec3(0.); s+=texture2D(t,vUv+vec2(-px.x,0.)).rgb+texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb; s+=2.*(texture2D(t,vUv+px*.5).rgb+texture2D(t,vUv-px*.5).rgb+texture2D(t,vUv+vec2(px.x,-px.y)*.5).rgb+texture2D(t,vUv-vec2(px.x,-px.y)*.5).rgb); gl_FragColor=vec4(s/12.*k,1.); }', { t: null, px: new THREE.Vector2(), k: 1 }, AJOUT);
    this.streak = mk('varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float pas,seuil; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-8;i<=8;i++){ float f=float(i), g=exp(-f*f*.034); vec3 c=texture2D(t,vUv+vec2(f*pas*px.x,0.)).rgb; if(seuil>0.){ float l=max(c.r,max(c.g,c.b)); c=min(c*smoothstep(seuil,seuil*2.2,l),vec3(6.)); } s+=c*g; w+=g; } gl_FragColor=vec4(s/w,1.); }', { t: null, px: new THREE.Vector2(), pas: 2, seuil: 1.6 });
    this.fin = mk(`varying vec2 vUv; uniform sampler2D a,c,d,h,s; uniform vec2 px,pc; uniform float on,near,far,focus,dof,flou,halo,net,time,vit,aspect,calme,streak; uniform vec3 ombre,lumiere,teinteS; ${Z}
float hz(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 aces(vec3 v){ mat3 m=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v=m*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(b*v,0.,1.); }
vec2 lens(vec2 u,float k){ vec2 p=(u-.5)*vec2(aspect,1.); float r=dot(p,p); return .5+p*(1.+k*r)/(1.+k*.35)/vec2(aspect,1.); }
void main(){ vec2 u=lens(vUv,-.035-.10*vit), q=u-.5; float j=hz(gl_FragCoord.xy+fract(time)*61.), e=dot(q,q);
 vec2 k=q*vit*.002;
 vec3 m=texture2D(a,u).rgb, l=texture2D(a,u-vec2(px.x,0.)).rgb, r=texture2D(a,u+vec2(px.x,0.)).rgb, t=texture2D(a,u+vec2(0.,px.y)).rgb, b=texture2D(a,u-vec2(0.,px.y)).rgb;
 // Netteté bornée par le voisinage : elle rend le détail sans jamais créer de liseré.
 vec3 lo=min(m,min(min(l,r),min(t,b))), hi=max(m,max(max(l,r),max(t,b))), vu=clamp(m+(m-(l+r+t+b)*.25)*net/(1.+.5*max(m.r,max(m.g,m.b))),lo,hi)-m;
 vec3 o=min(max(vec3(texture2D(a,u-k).r,m.g,texture2D(a,u+k).b)+vu,0.),vec3(60.));
 if(on>.5){ float ds=z(texture2D(d,u).x), f=smoothstep(.04,.28,min(max(abs(ds-focus)/max(ds,.01)*dof,flou),1.));
  if(f>.004){ vec3 x=texture2D(c,u).rgb*.28+(texture2D(c,u+pc).rgb+texture2D(c,u-pc).rgb+texture2D(c,u+vec2(pc.x,-pc.y)).rgb+texture2D(c,u-vec2(pc.x,-pc.y)).rgb)*.18; o=mix(o,x,f); } }
 if(vit>.02){ vec3 x=vec3(0.); for(int i=0;i<8;i++) x+=texture2D(c,mix(u,vec2(.5),(float(i)+j)/8.*.17*vit)).rgb; o=mix(o,x/8.,smoothstep(0.,.06,e*vit)); }
 o+=texture2D(h,u).rgb*halo+texture2D(s,u).rgb*teinteS*.5*streak;
 float v=dot(vUv-.5,vUv-.5); o*=mix(1.,.15,smoothstep(.15,.7,v));
 o*=1.04; float y=dot(o,vec3(.2126,.7152,.0722)); o=mix(o,o*lumiere,smoothstep(.1,.8,y)); o+=ombre*(1.-smoothstep(0.,.3,y));
 o=aces(o); o=mix(vec3(dot(o,vec3(.2126,.7152,.0722))),o,1.05);
 o=mix(o*12.92,1.055*pow(max(o,0.),vec3(1./2.4))-.055,step(.0031308,o));
 float gr=(hz(gl_FragCoord.xy+fract(time*(1.-calme))*113.)-.3); o+=gr*.03*(1.-.45*dot(o,vec3(.333))); gl_FragColor=vec4(o,1.); }`,
    { a: null, c: null, d: null, h: null, s: null, px: new THREE.Vector2(), pc: new THREE.Vector2(), on: 0, near: .1, far: 900, focus: 18, dof: 0, flou: 0, halo: .3, net: .5, time: 0, vit: 0, aspect: 1, calme: 0, streak: 1, ombre: new THREE.Color(0, 0, 0), lumiere: new THREE.Color(1, 1, 1), teinteS: new THREE.Color(1, 1, 1) });
    // Format à virgule flottante compact : moitié moins de mémoire à déplacer que le format habituel.
    this.leger = r.extensions.has('EXT_color_buffer_float') ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } : { type: THREE.HalfFloatType };
  }

  // w, h : scène ; cw : largeur du canevas (pour doser la netteté).
  taille(w, h, q, cw = w, ch = h) {
    const L = { ...this.leger, depthBuffer: false }, rt = (k, o = L) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), o);
    [this.a, this.b, this.c, this.s1, this.s2, ...(this.p ?? [])].forEach((x) => { x?.depthTexture?.dispose(); x?.dispose(); });
    const d = new THREE.DepthTexture(w, h); d.type = THREE.UnsignedIntType;
    this.a = new THREE.WebGLRenderTarget(w, h, { ...this.leger, samples: q.msaa, depthTexture: d });
    const A = { type: THREE.HalfFloatType, depthBuffer: false };
    this.b = rt(.5, A); this.c = rt(.5, A); this.p = [.25, .125, .0625, .03125].map((k) => rt(k)); this.s1 = rt(.25); this.s2 = rt(.25);
    this.opt = q; this.w = w; this.h = h; this.aspect = cw / ch; this.net = .32 + .7 * Math.min(1, Math.max(0, cw / w - 1));
  }

  // Prépare les programmes à l'avance, sans bloquer.
  preparer() { const s = new THREE.Scene(), g = new THREE.PlaneGeometry(2, 2); for (const m of [this.pre, this.gather, this.vif, this.bas, this.haut, this.streak, this.fin]) s.add(new THREE.Mesh(g, m)); return this.r.compileAsync(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); }
  passe(m, cible) { this.q.material = m; this.r.setRenderTarget(cible); this.q.render(this.r); }

  rendre(scene, cam, t, dt, calme) {
    const { r, pre, gather, streak, fin, opt, p } = this, auto = r.autoClear; r.autoClear = true;
    r.setRenderTarget(this.a); r.render(scene, cam); r.autoClear = false;
    const on = opt.dof && (this.dof > .01 || this.flou > .01);
    const optique = (u) => { u.d.value = this.a.depthTexture; u.near.value = cam.near; u.far.value = cam.far; u.focus.value = this.focus; u.dof.value = on ? this.dof : 0; u.flou.value = on ? this.flou : 0; };
    optique(pre.uniforms); pre.uniforms.t.value = this.a.texture; this.passe(pre, this.b);
    let demi = this.b;
    if (on) { const g = gather.uniforms; g.t.value = this.b.texture; g.px.value.set(1 / this.b.width, 1 / this.b.height); g.rayon.value = this.h * .0125 * (1 + this.flou * 1.4); g.n.value = opt.taps; this.passe(gather, this.c); demi = this.c; }
    const de = (m, src) => { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); return m; };
    this.passe(de(this.vif, demi), p[0]); for (let i = 1; i < p.length; i++) this.passe(de(this.bas, p[i - 1]), p[i]);
    const s = streak.uniforms; s.pas.value = 1; s.seuil.value = 1.5; this.passe(de(streak, p[0]), this.s1); s.pas.value = 5; s.seuil.value = 0; this.passe(de(streak, this.s1), this.s2);
    for (let i = p.length - 1; i > 0; i--) { this.haut.uniforms.k.value = .9; this.passe(de(this.haut, p[i]), p[i - 1]); }
    const f = fin.uniforms; optique(f); f.on.value = on ? 1 : 0; f.a.value = this.a.texture; f.c.value = demi.texture; f.h.value = p[0].texture; f.s.value = this.s2.texture; f.halo.value = this.halo; f.net.value = this.net; f.px.value.set(1 / this.w, 1 / this.h); f.pc.value.set(1.1 / this.c.width, 1.1 / this.c.height);
    f.time.value = t % 100; f.vit.value = calme ? 0 : this.vitesse; f.aspect.value = this.aspect; f.calme.value = calme ? 1 : 0; f.streak.value = this.force;
    this.passe(fin, null); r.autoClear = auto;
  }
}
