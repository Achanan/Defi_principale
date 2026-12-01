import * as THREE from 'three';
import { NOISE, STARS } from './glsl.js';
import { mat, annee3d, texture } from './matieres.js';

export const Y0 = 2006, Y1 = 2046, N = Y1 - Y0 + 1;
const STEP = (Math.PI * 2) / 44, R = 10.6;

const holeFrag = /* glsl */`
precision highp float;
uniform vec3 uCam; uniform mat4 uInv; uniform float uTime,uDive,uMix; uniform int uSteps; uniform sampler2D n0,n1; varying vec2 vUv;
${NOISE}${STARS}
vec3 ciel(vec3 d){ vec2 u=vec2(atan(d.x,-d.z)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5); vec3 a=textureLod(n0,u,0.).rgb,b=textureLod(n1,u,0.).rgb; return mix(a,b,uMix); }
float filets(vec2 q,float r){ float s=0.,a=.55; vec3 p=vec3(q*1.15,r*3.4); p+=.6*(vec3(vn(p*1.3),vn(p*1.3+5.),vn(p*1.3+9.))-.5); for(int i=0;i<5;i++){ float v=1.-abs(2.*vn(p)-1.); s+=a*v*v; p=p*vec3(2.05,2.05,2.5)+3.7; a*=.52; } return s; }
vec4 disk(vec3 p, vec3 v){
  float r=length(p.xz); if(r<2.5||r>9.2) return vec4(0.);
  float ang=atan(p.z,p.x), n=0.;
  for(int k=0;k<2;k++){ float ph=fract(uTime/30.+float(k)*.5), w=1.-abs(2.*ph-1.); float a=ang+ph*30.*1.7*pow(r,-1.5)+r*.35; n+=w*filets(vec2(cos(a),sin(a))*1.7+float(k)*7.,r*.8); }
  float bandes=.35+.65*smoothstep(.2,.8,vn(vec3(r*4.2,3.,1.))); bandes*=.7+.5*vn(vec3(r*17.,1.,2.));
  float inn=smoothstep(2.5,2.95,r), out_=1.-smoothstep(4.2,9.2,r);
  float d=inn*out_*(.08+2.3*pow(n,2.6))*bandes;
  vec3 t=normalize(vec3(-p.z,0.,p.x)); float beta=.64/sqrt(r), g=1./(1.-beta*dot(t,-normalize(v)));
  float heat=clamp(1.2-(r-2.5)/4.4,0.,1.)*clamp(g,.6,1.5);
  vec3 c=mix(vec3(.34,.035,.02),vec3(.95,.30,.09),smoothstep(.0,.45,heat)); c=mix(c,vec3(1.,.72,.42),smoothstep(.4,.85,heat)); c=mix(c,vec3(.82,.90,1.),smoothstep(.95,1.5,heat));
  return vec4(c*d*pow(g,2.4)*(.36+1.12*heat*heat), clamp(d*1.7,0.,.97));
}
void main(){
  vec4 far=uInv*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(far.xyz/far.w-uCam), p=uCam, v=rd;
  float b=dot(p,rd), c=dot(p,p)-169., q=b*b-c; vec3 col=vec3(0.); float tr=1.; bool cap=false;
  if(q>0.){ float t=-b-sqrt(q); if(t>0.) p+=rd*t;
    if(t>0.||c<0.){
    vec3 hv=cross(p,v); float h2=dot(hv,hv), jit=h31(vec3(gl_FragCoord.xy,1.));
    for(int i=0;i<130;i++){ if(i>=uSteps) break;
      float r2=dot(p,p), r=sqrt(r2); if(r<1.){cap=true;break;} if(r>13.1&&dot(p,v)>0.) break; if(tr<.02) break;
      float dt=max(.04,.135*(r-.72))*(130./float(uSteps)); if(i==0) dt*=.5+jit*.5;
      v+=-1.5*h2*p/(r2*r2*r)*dt; vec3 np=p+v*dt;
      if(p.y*np.y<0.){ vec4 d=disk(mix(p,np,p.y/(p.y-np.y)),v); col+=tr*d.rgb; tr*=1.-d.a; }
      col+=tr*vec3(1.,.5,.22)*.0035*dt*exp(-abs(p.y)*2.2)*smoothstep(9.,3.,length(p.xz))*step(1.4,r);
      p=np; }
    }}
  if(!cap){ vec3 dv=normalize(v); col+=tr*(starField(dv)*.8+ciel(dv)*.62); }
  gl_FragColor=vec4(min(max(col,0.),vec3(30.))*(1.+uDive*2.),1.);
}`;

export class DialScene {
  constructor(world) {
    this.w = world; this.dof = 0; this.mise = 10;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(45, 1, .1, 200);
    this.pos = 2026 - Y0; this.target = this.pos; this.last = Math.round(this.pos); this.dive = 0; this.intro = 0; this.reveal = 0; this.revele = false;
    this.px = 0; this.py = 0; this.speed = 0; this.onTick = () => {};
    this._look = new THREE.Vector3(); this._cible = new THREE.Vector3(); this._axeZ = new THREE.Vector3(0, 0, 1); this._holeT = -1;

    // Le trou noir est tracé à part, en résolution réduite, puis affiché en fond.
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.hu = { uCam: { value: new THREE.Vector3() }, uInv: { value: new THREE.Matrix4() }, uTime: { value: 0 }, uDive: { value: 0 }, uMix: { value: 0 }, uSteps: { value: 110 }, n0: { value: null }, n1: { value: null } };
    const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', quad = new THREE.PlaneGeometry(2, 2);
    this.holeScene = new THREE.Scene();
    this.holeScene.add(this.fs(new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: this.hu, vertexShader: vs, fragmentShader: holeFrag, depthTest: false, depthWrite: false }))));
    this.orth = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const bg = this.fs(new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: { t: { value: this.rt.texture } }, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(t,vUv).rgb,1.); }' })));
    bg.renderOrder = -10; this.scene.add(bg);
    const occ = new THREE.Mesh(new THREE.SphereGeometry(2.45, 40, 30), new THREE.MeshBasicMaterial({ colorWrite: false })); occ.renderOrder = -5; this.scene.add(occ);
    this.scene.environment = world.env; this.scene.environmentIntensity = .8;
    const key = new THREE.PointLight('#ff9a52', 420, 60, 1.7); key.position.set(0, 1.2, 0); this.scene.add(key);
    const f = new THREE.DirectionalLight('#dfe8ff', .7); f.position.set(-8, 9, 12); this.scene.add(f);
    this.buildRing();
  }

  fs(m) { m.frustumCulled = false; return m; }
  tour(pts, m, seg = 260) { return new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m); }

  buildRing() {
    const ring = (this.ring = new THREE.Group()); this.scene.add(ring);
    const or = mat.or(), ti = mat.titane(), ob = mat.obsidienne(); ti.color.set('#3a3d44'); ti.anisotropy = .8;
    // Lunette : corps en titane sombre, gorge d'obsidienne, filets d'or.
    ring.add(this.tour([[9.95, -.9], [10.5, -1.12], [10.86, -1.02], [10.94, -.84], [10.62, -.74], [10.6, .58], [10.9, .7], [10.84, .92], [10.5, 1.04], [10.02, .84], [9.95, -.9]], ti));
    ring.add(this.tour([[10.615, -.72], [10.63, -.7], [10.63, .55], [10.615, .57]], ob));
    for (const [r, y, e] of [[10.64, .57, .022], [10.64, -.72, .022], [10.86, .82, .03], [10.92, -.93, .034], [10.02, .86, .02]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, e, 10, 320), or); t.rotation.x = Math.PI / 2; t.position.y = y; ring.add(t); }
    // Cannelures de préhension
    const o = new THREE.Object3D(), cr = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.045, .12, 3, 8), or, 440);
    for (let i = 0; i < 440; i++) { const a = i / 440 * Math.PI * 2; o.position.set(Math.sin(a) * 10.88, -.93, Math.cos(a) * 10.88); o.rotation.set(0, a, 0); o.updateMatrix(); cr.setMatrixAt(i, o.matrix); } ring.add(cr);
    // Douze graduations par an, une par mois.
    const tk = new THREE.InstancedMesh(new THREE.BoxGeometry(.02, 1, .03), new THREE.MeshPhysicalMaterial({ color: '#fff', metalness: 1, roughness: .22 }), N * 12), c1 = new THREE.Color('#e9b068'), c2 = new THREE.Color('#b9d4ee');
    for (let i = 0; i < N * 12; i++) { const y = i / 12, a = (y - .5 + 1 / 24) * STEP, g = i % 12 === 0, m = i % 6 === 0, h = g ? .42 : m ? .26 : .14; o.position.set(Math.sin(a) * 10.65, .53 - h / 2, Math.cos(a) * 10.65); o.rotation.set(0, a, 0); o.scale.set(g ? 1.7 : 1, h, 1); o.updateMatrix(); tk.setMatrixAt(i, o.matrix); tk.setColorAt(i, y < 20 + 11 / 12 ? c1 : c2); }
    ring.add(tk);
    this.nums = []; this._hits = []; this._dir = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const m = new THREE.MeshPhysicalMaterial({ color: i <= 20 ? '#e2aa62' : '#bcd6f0', metalness: 1, roughness: .2, emissive: '#000' }), g = annee3d(Y0 + i, .36, .05, .014, m, 1.06), a = i * STEP;
      g.position.set(Math.sin(a) * 10.66, -.2, Math.cos(a) * 10.66); g.rotation.y = a; g.userData = { i, m };
      const hit = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.1), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.i = i; g.add(hit); this.nums.push(g); this._hits.push(hit); ring.add(g);
    }
    // Sphère armillaire : deux cercles inclinés qui tournent en sens contraire.
    this.arm = [[9.3, .3, .05, .05], [8.7, .2, -.1, -.085]].map(([r, x, z, v]) => {
      const g = new THREE.Group(), s = new THREE.Group(); g.rotation.set(x, 0, z); g.add(s); s.add(this.tour([[r - .05, -.05], [r + .05, -.05], [r + .06, .05], [r - .04, .05], [r - .05, -.05]], ti, 240));
      const n = 180, t = new THREE.InstancedMesh(new THREE.BoxGeometry(.015, .07, .05), or, n); for (let i = 0; i < n; i++) { const a = i / n * 6.2832; o.position.set(Math.sin(a) * (r + .05), .06, Math.cos(a) * (r + .05)); o.rotation.set(0, a, 0); o.scale.set(1, i % 15 ? 1 : 2.6, 1); o.updateMatrix(); t.setMatrixAt(i, o.matrix); } s.add(t);
      const p = new THREE.Mesh(new THREE.SphereGeometry(.15, 32, 22), or); p.position.set(r, 0, 0); s.add(p); s.userData.v = v; this.scene.add(g); g.userData.s = s; return g;
    });
    // Index : aiguille de verre et d'or.
    const n = (this.needle = new THREE.Group()), pt = new THREE.Mesh(new THREE.OctahedronGeometry(.17), mat.lueur('#fff6e8', 1.5)); pt.scale.set(.5, 1.7, .5); n.add(pt);
    const cg = new THREE.Mesh(new THREE.TorusGeometry(.2, .018, 10, 40), or); cg.rotation.x = Math.PI / 2; n.add(cg); n.position.set(0, 1.42, 10.95); this.scene.add(n);
    // Poussière en suspension
    const k = 500, pos = new Float32Array(k * 3); for (let i = 0; i < k; i++) { const a = Math.random() * 6.28, r = 4 + Math.random() * 14; pos.set([Math.cos(a) * r, (Math.random() - .5) * 6, Math.sin(a) * r], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.du = { t: { value: 0 } };
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.du, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float t; varying float a; void main(){ vec3 p=position; float k=t*.06/(1.+length(p.xz)*.1); p.xz=mat2(cos(k),-sin(k),sin(k),cos(k))*p.xz; p.y+=sin(t*.3+position.x*3.)*.2; vec4 m=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp(26./-m.z,1.,9.); a=.35*smoothstep(1.,5.,-m.z); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.78,.55)*a*smoothstep(.5,0.,d),1.); }' }));
    this.dust.frustumCulled = false; this.scene.add(this.dust);
  }

  get year() { return Y0 + Math.round(THREE.MathUtils.clamp(this.target, 0, N - 1)); }
  setYear(y) { this.target = THREE.MathUtils.clamp(y - Y0, 0, N - 1); }
  nudge(d) { this.target = THREE.MathUtils.clamp(this.target + d, -.35, N - .65); }
  settle() { this.target = THREE.MathUtils.clamp(Math.round(this.target), 0, N - 1); }

  resize(w, h) {
    this.camera.aspect = w / h; this.portrait = w / h < .85; this.camera.fov = this.portrait ? 60 : 45; this.camera.updateProjectionMatrix();
    const s = this.w.q.hole; this.rt.setSize(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))); this.hu.uSteps.value = this.w.q.steps;
  }

  pick(ray) {
    const h = ray.intersectObjects(this._hits, false).find((x) => x.object.getWorldDirection(this._dir).z > .2);
    return h ? Y0 + h.object.userData.i : null;
  }

  holeScreen(w, h) { const p = new THREE.Vector3(0, 0, 0).project(this.camera); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h }; }

  update(t, dt) {
    const delta = this.target - this.pos; this.speed = Math.min(1, Math.abs(delta) * .7);
    this.pos += delta * (1 - Math.exp(-dt * 9)); const n = Math.round(this.pos), calm = this.w.calm;
    if (n !== this.last && n >= 0 && n < N) { const dir = n > this.last ? 1 : -1; this.last = n; this.onTick(Y0 + n, dir); }
    this.reveal += ((this.revele ? 1 : 0) - this.reveal) * (1 - Math.exp(-dt * (calm ? 60 : 2.2))); const rv = this.reveal;
    this.ring.rotation.y = -this.pos * STEP + (1 - rv) * 1.4; this.ring.scale.setScalar(1 + (1 - rv) * 1.1); this.ring.position.y = -(1 - rv) * 3.4;
    this.needle.position.y = 1.42 + Math.sin(t * 2.2) * .025; this.needle.rotation.y = t * .8;
    this.arm.forEach((g) => { g.userData.s.rotation.y = calm ? 0 : t * g.userData.s.userData.v + this.pos * g.userData.s.userData.v * 1.6; g.scale.setScalar(.2 + .8 * rv); });
    for (const m of this.nums) { const d = Math.abs(m.userData.i - this.pos), f = Math.max(0, 1 - d); m.scale.setScalar(1 + f * .42); const v = m.userData.i <= 20; m.userData.m.emissive.setRGB((v ? .2 : .1) + .45 * f, (v ? .125 : .15) + .4 * f, (v ? .05 : .21) + .28 * f); }
    this.du.t.value = t; this.dust.visible = !calm;
    const ky = 2006 + this.pos, e = [2006, 2012, 2018, 2026, 2032, 2039, 2046]; let i = 0; e.forEach((y, k) => { if (ky >= y) i = k; }); const j = Math.min(6, i + 1);
    this.hu.n0.value = texture(`neb${i}`); this.hu.n1.value = texture(`neb${j}`); this.hu.uMix.value = j === i ? 0 : THREE.MathUtils.clamp((ky - e[i]) / (e[j] - e[i]), 0, 1); this.w.eclairer(this.scene, i);

    const c = this.camera, sway = calm ? 0 : 1, q = this.intro = Math.min(1, this.intro + dt / (calm ? .01 : 5)), ee = 1 - (1 - q) ** 3, d = this.dive, dd = d * d * d;
    const s = this.w.souris, kk = 1 - Math.exp(-dt * 2.5); this.px += (s.x * .9 * sway - this.px) * kk; this.py += (s.y * .45 * sway - this.py) * kk;
    c.position.set(Math.sin(t * .13) * .5 * sway + this.px, THREE.MathUtils.lerp(7, this.portrait ? 3.7 : 3.3, ee) + Math.sin(t * .17) * .12 * sway + this.py, THREE.MathUtils.lerp(this.portrait ? 25 : 36, this.portrait ? 21.5 : 19.8, ee));
    const look = this._look.set(0, THREE.MathUtils.lerp(this.portrait ? -4.6 : -4.1, this.portrait ? -2 : -2.1, rv), 0);
    if (d > 0) { c.position.lerp(this._cible.set(0, .7, 1.25), 1 - (1 - dd) ** 1.2); c.position.applyAxisAngle(this._axeZ, dd * .5); look.multiplyScalar(1 - dd); c.fov = (this.portrait ? 60 : 45) + dd * 60; c.updateProjectionMatrix(); }
    c.lookAt(look); if (d > 0) c.rotateZ(dd * 1.1);
    this.ring.visible = rv > .01 && c.position.length() > 11.4; this.needle.visible = this.ring.visible && rv > .9; this.arm.forEach((g) => { g.visible = rv > .05 && c.position.length() > 10; });
    this.dof = (1 - ee) * .5;
  }

  prerender(renderer, t) {
    // Le trou noir est un fond lent : 24 images/s suffisent et divisent son coût par 2 à 3.
    // Pendant la plongée, on le rend à chaque image pour garder le mouvement parfait.
    const rapide = this.dive > .001 || this.intro < .995;
    if (!rapide && t - this._holeT < 1 / 24) return;
    this._holeT = t;
    const c = this.camera; c.updateMatrixWorld(); this.hu.uCam.value.copy(c.position); this.hu.uTime.value = t; this.hu.uDive.value = this.dive ** 3;
    this.hu.uInv.value.copy(c.projectionMatrix).multiply(c.matrixWorldInverse).invert();
    renderer.setRenderTarget(this.rt); renderer.render(this.holeScene, this.orth); renderer.setRenderTarget(null);
  }
}
