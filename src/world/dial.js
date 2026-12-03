// Accueil : la Terre la nuit, vue d'orbite. Chaque lumière est une ville, donc une réussite humaine.
// Le soleil se lève derrière elle ; l'anneau des années s'ouvre ensuite autour de son équateur.
import * as THREE from 'three';
import { NOISE, STARS } from './glsl.js';
import { texture } from './matieres.js';
import { Y0, Y1, N, creerAnneau, creerAiguille } from './anneau.js';

export { Y0, Y1, N };
const lisse = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const RAD = Math.PI / 180, RT = 4.6;

const cielFrag = /* glsl */`
precision highp float; uniform mat4 uInv; uniform vec3 uCam,uS; varying vec2 vUv; ${NOISE}${STARS}
void main(){ vec4 f=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(f.xyz/f.w-uCam); float c=dot(d,uS), a=acos(clamp(c,-1.,1.));
  vec3 col=starField(d)*.9; col+=vec3(1.,.95,.86)*(smoothstep(.0135,.0105,a)*26.+exp(-a*95.)*3.)+vec3(1.,.72,.4)*exp(-a*13.)*.16;
  gl_FragColor=vec4(col,1.); }`;
// Lueur du soleil par-dessus la Terre, comme dans un objectif : elle ne vit que si le soleil est visible.
const lueurFrag = /* glsl */`
precision highp float; uniform mat4 uInv; uniform vec3 uCam,uS; uniform float uVis; varying vec2 vUv;
void main(){ vec4 f=uInv*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(f.xyz/f.w-uCam); float a=acos(clamp(dot(d,uS),-1.,1.));
  gl_FragColor=vec4((vec3(1.,.9,.74)*exp(-a*46.)*1.5+vec3(1.,.62,.28)*exp(-a*9.)*.11)*uVis,0.); }`;
const terreV = 'varying vec3 vN,vW; varying vec2 vU; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }';
const terreF = /* glsl */`
precision highp float; varying vec3 vN,vW; varying vec2 vU; uniform vec3 uS; uniform sampler2D jour,nuit,fin,nuages; uniform float uLum;
void main(){
  vec3 n=normalize(vN), v=normalize(cameraPosition-vW); float ns=dot(n,uS), nv=clamp(dot(n,v),0.,1.);
  // Carte de nuit du globe, et carte fine de l'Europe, de l'Afrique du Nord et du Proche-Orient.
  vec2 lo=(vU-.5)*vec2(360.,180.), f=(lo-vec2(-30.,15.))/vec2(90.,60.), b=smoothstep(vec2(0.),vec2(.07),f)*smoothstep(vec2(1.),vec2(.93),f);
  vec3 L=mix(texture2D(nuit,vU).rgb,texture2D(fin,clamp(f,0.,1.)).rgb,b.x*b.y);
  float l=max(L.r,max(L.g*.95,L.b*.6)), ville=smoothstep(.02,.5,l); ville*=ville*.5+.5;
  vec3 J=texture2D(jour,vU).rgb; float terre=dot(J,vec3(.5,.4,.1)), nu=texture2D(nuages,vU+vec2(.012,0.)).r;
  float j=smoothstep(-.03,.3,ns), aube=exp(-pow((ns-.03)/.13,2.));
  vec3 col=mix(vec3(1.,.5,.16),vec3(1.,.84,.58),ville)*ville*2.1*(1.-j)*(1.-nu*.5)*uLum;
  col+=vec3(.85,.78,.68)*(terre*.034+nu*.008)*(.35+.65*nv)*(1.-j);
  col+=vec3(1.,.93,.82)*(terre*.8+nu*.5)*j*.85+vec3(1.,.5,.18)*aube*(.06+.3*nu+.2*terre);
  // L'air s'allume au bord, du côté du soleil.
  float mu=dot(normalize(n-v*dot(n,v)+1e-4),normalize(uS-v*dot(uS,v)+1e-4))*.5+.5;
  col+=mix(vec3(1.,.42,.12),vec3(1.,.86,.66),mu*mu)*pow(1.-nv,5.)*pow(mu,5.)*1.5;
  gl_FragColor=vec4(col,1.); }`;
const airF = /* glsl */`
precision highp float; varying vec3 vN,vW; uniform vec3 uS;
void main(){ vec3 v=normalize(vW-cameraPosition), p=cameraPosition-v*dot(cameraPosition,v); float h=(length(p)-${RT.toFixed(1)})/${(RT * .05).toFixed(3)};
  float mu=dot(normalize(p),normalize(uS-v*dot(uS,v)+1e-4))*.5+.5, d=exp(-max(h,0.)*5.5)*smoothstep(1.,.5,h);
  gl_FragColor=vec4(mix(vec3(1.,.40,.12),vec3(1.,.88,.7),pow(mu,5.))*d*(.05+pow(mu,3.)*.75+pow(mu,28.)*3.4),0.); }`;

export class DialScene {
  constructor(world) {
    this.w = world; this.dof = 0; this.mise = 10; this.decal = 0;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(45, 1, .1, 200);
    this.pos = 2026 - Y0; this.target = this.pos; this.last = Math.round(this.pos); this.dive = 0;
    // Arrivée : « avance » est la consigne (le temps ou la main la poussent), « reveal » la suit comme un ressort.
    this.avance = 0; this.reveal = 0; this._vr = 0; this._attente = 1.1; this.revele = false; this.lever = 0;
    this.px = 0; this.py = 0; this.speed = 0; this.onTick = () => {};
    this._v = new THREE.Vector3(); this._p = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._dir = new THREE.Vector3();
    this.soleil();
    const s = this.S, U = (this.U = { uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uS: { value: s }, uVis: { value: 0 }, uLum: { value: 0 }, jour: { value: texture('earth_daymap') }, nuit: { value: texture('earth_nightmap') }, fin: { value: texture('nuit_europe') }, nuages: { value: texture('earth_clouds') } });
    texture('earth_nightmap').anisotropy = texture('nuit_europe').anisotropy = 8;
    const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', quad = new THREE.PlaneGeometry(2, 2), PLUS = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
    const plein = (fragmentShader, o, plus = {}) => { const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader, depthTest: false, depthWrite: false, ...plus })); m.frustumCulled = false; m.renderOrder = o; this.scene.add(m); };
    plein(cielFrag, -10); plein(lueurFrag, 9, PLUS);
    const boule = new THREE.SphereGeometry(RT, 128, 96);
    this.terre = new THREE.Mesh(boule, new THREE.ShaderMaterial({ uniforms: U, vertexShader: terreV, fragmentShader: terreF })); this.scene.add(this.terre);
    const air = new THREE.Mesh(new THREE.SphereGeometry(RT * 1.05, 96, 64), new THREE.ShaderMaterial({ uniforms: U, vertexShader: terreV, fragmentShader: airF, side: THREE.BackSide, ...PLUS })); air.renderOrder = 2; this.scene.add(air);
    this.scene.environment = world.env; this.scene.environmentIntensity = .42;
    const key = new THREE.DirectionalLight('#ffd9a4', .9); key.position.copy(s).multiplyScalar(30); this.scene.add(key);
    const f = new THREE.DirectionalLight('#ffeeda', .8); f.position.set(-4, 7, 14); this.scene.add(f);
    this.buildRing();
  }

  // Le soleil reste posé sur le bord de la Terre, que la caméra soit proche (accueil) ou loin (roue).
  soleil() {
    const P = new THREE.Vector3(0, 3.3, 19.8), a = P.clone().normalize().negate(), up = new THREE.Vector3(0, 1, 0).addScaledVector(a, -a.y).normalize(), dr = new THREE.Vector3().crossVectors(a, up).normalize(), fi = -54 * RAD;
    const w = up.multiplyScalar(Math.cos(fi)).addScaledVector(dr, Math.sin(fi)), al = Math.asin(RT / P.length()) + .7 * RAD;
    this.S = a.clone().multiplyScalar(Math.cos(al)).addScaledVector(w, Math.sin(al)).normalize(); this.W = a.multiplyScalar(-Math.sin(al)).addScaledVector(w, Math.cos(al)).normalize();
  }
  orbite(D, ecart, v) { const al = Math.asin(RT / D) + ecart; return v.copy(this.S).multiplyScalar(-Math.cos(al) * D).addScaledVector(this.W, Math.sin(al) * D); }

  buildRing() {
    const an = (this.anneau = creerAnneau({ fond: '#0c0a08' })), ring = (this.ring = an.ring), or = an.or; this.scene.add(ring);
    this.nums = an.nums; this._hits = an.hits; this._dir = new THREE.Vector3();
    const n = (this.needle = creerAiguille(or)); n.position.set(0, 1.42, 10.95); this.scene.add(n);
    // Poussière en suspension
    const k = 500, pos = new Float32Array(k * 3); for (let i = 0; i < k; i++) { const a = Math.random() * 6.28, r = 4 + Math.random() * 14; pos.set([Math.cos(a) * r, (Math.random() - .5) * 6, Math.sin(a) * r], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.du = { t: { value: 0 } };
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.du, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float t; varying float a; void main(){ vec3 p=position; float k=t*.06/(1.+length(p.xz)*.1); p.xz=mat2(cos(k),-sin(k),sin(k),cos(k))*p.xz; p.y+=sin(t*.3+position.x*3.)*.2; vec4 m=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp(26./-m.z,1.,9.); a=.35*smoothstep(1.,5.,-m.z); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.78,.55)*a*smoothstep(.5,0.,d),1.); }' }));
    this.dust.frustumCulled = false; this.scene.add(this.dust);
  }

  get annee() { return Y0 + this.pos; }
  pousser(d) { this._attente = 0; this.avance = THREE.MathUtils.clamp(this.avance + d, 0, 1); }
  poserAvance(v, r = v) { this.avance = v; this.reveal = r; this._vr = 0; this._attente = 0; this.revele = true; }
  get year() { return Y0 + Math.round(THREE.MathUtils.clamp(this.target, 0, N - 1)); }
  setYear(y) { this.target = THREE.MathUtils.clamp(y - Y0, 0, N - 1); }
  nudge(d) { this.target = THREE.MathUtils.clamp(this.target + d, -.35, N - .65); }
  settle() { this.target = THREE.MathUtils.clamp(Math.round(this.target), 0, N - 1); }

  resize(w, h) { this.camera.aspect = w / h; this.portrait = w / h < .85; this.camera.fov = this.portrait ? 60 : 45; this.camera.updateProjectionMatrix(); }

  pick(ray) {
    const h = ray.intersectObjects(this._hits, false).find((x) => x.object.getWorldDirection(this._dir).z > .2);
    return h ? Y0 + h.object.userData.i : null;
  }

  // Où se trouve le soleil à l'écran.
  soleilEcran(w, h) { const p = this._p.copy(this.S).multiplyScalar(100).add(this.camera.position).project(this.camera); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h }; }

  update(t0, dt) {
    const t = t0 - this.decal, delta = this.target - this.pos; this.speed = Math.min(1, Math.abs(delta) * .7);
    this.pos += delta * (1 - Math.exp(-dt * 9)); const n = Math.round(this.pos), calm = this.w.calm;
    if (n !== this.last && n >= 0 && n < N) { const dir = n > this.last ? 1 : -1; this.last = n; this.onTick(Y0 + n, dir); }
    if (this.revele && this.avance < 1) { if (this._attente > 0) this._attente -= dt; else this.avance = Math.min(1, this.avance + dt / (calm ? .05 : 4.4)); }
    if (calm) this.reveal = this.avance; else { this._vr += (20 * (this.avance - this.reveal) - 8.9 * this._vr) * dt; this.reveal += this._vr * dt; }
    this.lever = calm ? 1 : Math.min(1, this.lever + dt / 3.4);
    const rv = THREE.MathUtils.clamp(this.reveal, 0, 1), ouvre = lisse(.2, .92, rv), lv = 1 - (1 - this.lever) ** 3;
    // L'anneau sort de la Terre à plat, s'ouvre, puis prend son épaisseur.
    this.anneau.maj(this.pos); this.ring.rotation.y -= (1 - ouvre) * 1.6;
    const er = .4 + .6 * ouvre; this.ring.scale.set(er, Math.max(.004, er * lisse(.4, .96, rv)), er);
    this.needle.position.y = 1.42 + Math.sin(t * 2.2) * .025; this.needle.rotation.y = t * .8; this.du.t.value = t; this.dust.visible = !calm;

    const c = this.camera, sway = calm ? 0 : 1, ee = lisse(0, 1, rv), d = this.dive, s = this.w.souris, kk = 1 - Math.exp(-dt * 2.5);
    this.px += (s.x * sway - this.px) * kk; this.py += (s.y * sway - this.py) * kk;
    const D0 = this.portrait ? 10.4 : 8.7, D1 = this.portrait ? 23 : 20.07, D = Math.exp(THREE.MathUtils.lerp(Math.log(D0), Math.log(D1), ee));
    this.orbite(D, (-1.5 + 2.1 * lv + .12 * Math.sin(t * .21) * sway) * RAD, c.position);
    // Le cadrage : la Terre en bas à droite à l'accueil, puis au centre, sous la roue.
    const L = (a, b) => THREE.MathUtils.lerp(a, b, ee) * RAD; c.up.set(0, 1, 0); c.lookAt(0, 0, 0);
    c.rotateY((this.portrait ? L(21, 0) : L(33, 0)) - this.px * .012); c.rotateX((this.portrait ? L(5, -3.4) : L(15, -5.4)) + this.py * .01);
    if (d > 0) {
      // Départ : on passe par-dessus la Terre, droit vers le soleil.
      const e = d * d * (3 - 2 * d), q = this._q.copy(c.quaternion); this._p.copy(this.W).multiplyScalar(7.2).addScaledVector(this.S, 8); c.position.lerp(this._p, e * e);
      c.lookAt(this._v.copy(this.S).multiplyScalar(60).add(c.position)); c.quaternion.copy(q.slerp(c.quaternion, lisse(0, .7, d))); c.rotateZ(Math.sin(e * Math.PI) * .12);
    }
    const fov = (this.portrait ? 60 : 45) + d * d * 22; if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); }
    this.ring.visible = rv > .04 && c.position.length() > 11.4; this.needle.visible = this.ring.visible && rv > .5; this.needle.scale.setScalar(Math.max(.001, lisse(.62, .98, rv)));
    // La Terre montre l'Europe, puis tourne lentement.
    this.poserTerre(ee, t * .004 * sway);
    c.updateMatrixWorld(); const U = this.U; U.uCam.value.copy(c.position); U.uInv.value.copy(c.projectionMatrix).multiply(c.matrixWorldInverse).invert();
    const pc = this._v.copy(c.position).negate(), al = Math.acos(THREE.MathUtils.clamp(pc.dot(this.S) / pc.length(), -1, 1)) - Math.asin(Math.min(1, RT / c.position.length()));
    U.uVis.value = lisse(-.4 * RAD, .6 * RAD, al); U.uLum.value = .25 + .75 * lv;
  }

  // Place l'Europe (10° E, 45° N) face à un point choisi du globe, nord en haut.
  poserTerre(ee, tour) {
    const lon = (THREE.MathUtils.lerp(8, 14, ee)) * RAD - tour, lat = 46 * RAD, e = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
    const vue = this._p.copy(this.camera.position).normalize(), haut = this._v.set(0, 1, 0).addScaledVector(vue, -vue.y).normalize(), droite = new THREE.Vector3().crossVectors(haut, vue);
    const a = THREE.MathUtils.lerp(this.portrait ? 20 : 27, this.portrait ? 24 : 26, ee) * RAD, fi = THREE.MathUtils.lerp(-40, 4, ee) * RAD, T = vue.clone().multiplyScalar(Math.cos(a)).addScaledVector(haut, Math.sin(a) * Math.cos(fi)).addScaledVector(droite, Math.sin(a) * Math.sin(fi)).normalize();
    const base = (x) => { const y = new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y).normalize(); return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)); };
    const M = base(T).multiply(base(e).transpose()); this.terre.quaternion.setFromRotationMatrix(M);
  }
}
