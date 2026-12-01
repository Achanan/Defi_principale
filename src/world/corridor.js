import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { build, planetMaterial, halo, holoTime } from './models.js';
import { mat, annee3d, texture } from './matieres.js';
import { Y0, N } from './dial.js';
import { epoque, accent } from './engine.js';

const D = 170, ARC = 18.5, FOV = 52;
const BLANC = new THREE.Color('#fff8ee');
const teinte = (y) => accent(y);
const ease = (x) => (x < .5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
const zOf = (y) => -(y - Y0) * D;
const ASTRES = [
  { carte: 'mars', rim: '#e0a080' }, { carte: 'jupiter', rim: '#e8c8a0' }, { carte: 'mercury', rim: '#3a3a3e' }, { carte: 'saturn', rim: '#e8d2a8', anneau: 1 }, { carte: 'neptune', rim: '#8fb4ff' },
  { carte: 'venus_atmosphere', rim: '#f0cfa0' }, { carte: 'moon', rim: '#222226', relief: 2.4 }, { carte: 'uranus', rim: '#b8e8ee', anneau: .5 }, { mer: 1, a: '#4b5a3c', b: '#a59a6c', c: '#123c50', rim: '#a8e0d0' }, { carte: 'jupiter', teinte: '#b9c8ff', rim: '#b8c8ff' }, { a: '#54303c', b: '#b98a88', c: '#22121a', rim: '#ffb3b8' },
];

export class Corridor {
  constructor(world) {
    this.w = world; this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, .1, 900);
    this.yaw = this.tyaw = this.pitch = this.tpitch = 0;
    this.z = zOf(2026); this.year = null; this.speed = 0; this.stations = new Map(); this.travel = null; this.focus = null;
    this.shift = 0; this.fk = 0; this.focusPos = new THREE.Vector3();
    this._pv = new THREE.Vector3(); this._focusP = new THREE.Vector3(); this._camCible = new THREE.Vector3();
    this.onGate = () => {};
    this.D = D; this.dof = 0; this.mise = 18; this.mx = this.my = 0;
    this.scene.environment = world.env; this.scene.environmentIntensity = .95;
    this.key = new THREE.DirectionalLight('#fff0dc', 2.6); this.scene.add(this.key, this.key.target);
    this.rim = new THREE.DirectionalLight('#b8ccff', 1.4); this.scene.add(this.rim, this.rim.target);
    const k = this.key, sc = k.shadow.camera; k.castShadow = world.q.ombres; k.shadow.mapSize.set(2048, 2048); sc.left = -22; sc.right = 22; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 70; k.shadow.bias = -.0006; k.shadow.normalBias = .035; k.shadow.radius = 4;
    this.buildSky(); this.buildStars(); this.buildTunnel(); this.buildDust(); this.buildGates();
  }

  buildSky() {
    this.su = { a: { value: null }, b: { value: null }, m: { value: 0 }, warp: { value: 0 }, sombre: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(700, 64, 40), new THREE.ShaderMaterial({
      uniforms: this.su, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform sampler2D a,b; uniform float m,warp,sombre;
vec3 s(sampler2D t,vec2 u){ vec3 c=textureLod(t,u,0.).rgb; float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.25); return c*(.46+.14*l)*(1.-.28*smoothstep(.45,.95,l)); }
void main(){ vec3 n=normalize(d); vec2 u=vec2(atan(n.x,-n.z)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5); gl_FragColor=vec4(max(mix(s(a,u),s(b,u),m),0.)*(1.-warp*.55)*(1.-sombre*.5),1.); }`,
    }));
    this.sky.renderOrder = -10; this.scene.add(this.sky);
  }

  buildDust() {
    const n = 420, p = new Float32Array(n * 3), k = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([(Math.random() - .5) * 60, (Math.random() - .5) * 26, -Math.random() * 60], i * 3); k[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1)); this.pu = { t: { value: 0 }, c: { value: new THREE.Color() }, cz: { value: 0 }, pr: { value: 1 }, o: { value: 1 } };
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.pu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float k; uniform float t,cz,pr; varying float a,s; void main(){ vec3 p=position; p.x+=sin(t*.11+k*40.)*1.6; p.y+=sin(t*.16+k*70.)*1.1; p.z=cz+4.-mod(cz+4.-p.z,60.); vec4 m=modelViewMatrix*vec4(p,1.); float d=-m.z; float flou=abs(d-17.)/d; s=clamp(flou,0.,1.); float px=(.05+.07*k)*420./d; gl_PointSize=pr*clamp(px+s*13.*k,1.,44.); a=smoothstep(.6,3.,d)*smoothstep(58.,20.,d)*mix(.8,.07,smoothstep(0.,.7,s)); gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying float a,s; uniform vec3 c; uniform float o; void main(){ float d=length(gl_PointCoord-.5); float f=mix(smoothstep(.5,.05,d),smoothstep(.5,.44,d)*(.6+.5*smoothstep(.25,.48,d)),smoothstep(.1,.5,s)); gl_FragColor=vec4(c*a*f*o,1.); }' }));
    this.dust.frustumCulled = false; this.scene.add(this.dust);
  }

  buildStars() {
    const n = 4200, L = 640, pos = new Float32Array(n * 6), tail = new Float32Array(n * 2), seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 14 + Math.pow(Math.random(), .6) * 300, z = Math.random() * L, s = Math.random();
      for (let k = 0; k < 2; k++) { const j = i * 2 + k; pos.set([Math.cos(a) * r, Math.sin(a) * r, z], j * 3); tail[j] = k; seed[j] = s; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('tail', new THREE.BufferAttribute(tail, 1)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.stu = { cz: { value: 0 }, len: { value: 0 }, L: { value: L }, pr: { value: 1 }, teinte: { value: new THREE.Color() } };
    const vs = (pt) => `attribute float tail,seed; uniform float cz,len,L,pr; varying float vA,vS;
void main(){ vec3 p=position; p.z=cz+60.-mod(cz+60.-p.z,L); p.z-=tail*len; vec4 m=modelViewMatrix*vec4(p,1.); float dist=-m.z; vS=seed;
 vA=smoothstep(L,L*.45,dist)*smoothstep(2.,20.,dist)*(.3+.7*seed)${pt ? '' : '*(1.-tail)'}; gl_Position=projectionMatrix*m; ${pt ? 'gl_PointSize=pr*clamp((.8+2.6*seed*seed*seed)*150./max(dist,30.),1.,5.);' : ''} }`;
    const fs = (pt) => `varying float vA,vS; uniform vec3 teinte; void main(){ ${pt ? 'float d=length(gl_PointCoord-.5); float a=vA*smoothstep(.5,.05,d);' : 'float a=vA*.75;'} vec3 c=mix(vec3(1.,.98,.95),mix(teinte,vec3(.75,.85,1.),step(.5,fract(vS*7.))),.55); gl_FragColor=vec4(c*a*1.25,a); }`;
    const mk = (pt) => new THREE.ShaderMaterial({ uniforms: this.stu, vertexShader: vs(pt), fragmentShader: fs(pt), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pts = new THREE.Points(geo, mk(true)); this.lines = new THREE.LineSegments(geo, mk(false));
    this.pts.frustumCulled = this.lines.frustumCulled = false; this.scene.add(this.pts, this.lines);
  }

  buildTunnel() {
    this.tu = { t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Color() }, off: { value: 0 } };
    const geo = new THREE.CylinderGeometry(20, 20, 520, 64, 1, true); geo.rotateX(Math.PI / 2);
    this.tunnel = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.tu, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `${NOISE} varying vec3 p; uniform float t,k,off; uniform vec3 c;
void main(){ float a=atan(p.y,p.x)+ (p.z+off)*.004; float z=(p.z+off)*.012; float n=fbm(vec3(cos(a)*3.4,sin(a)*3.4,z),4), f=pow(fbm(vec3(cos(a)*13.,sin(a)*13.,z*.7),4),3.);
 float e=smoothstep(-255.,-120.,p.z)*smoothstep(255.,120.,p.z); float hu=smoothstep(.3,.7,vn(vec3(cos(a)*2.2,sin(a)*2.2,z*.5+4.))); vec3 cc=mix(c,vec3(.16,.26,.95),hu*.8); gl_FragColor=vec4(cc*(pow(n,4.)*1.1+f*3.4)*e*k,1.); }`,
    }));
    this.tunnel.frustumCulled = false; this.tunnel.visible = false; this.scene.add(this.tunnel);
  }

  buildGates() {
    const tour = (pts, n = 240) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n); g.rotateX(Math.PI / 2); return g; };
    const corps = tour([[30.2, -.5], [31.4, -.9], [32.2, -.6], [32.4, .2], [31.9, .8], [30.9, .9], [30.2, .5], [30.2, -.5]]), filet = new THREE.TorusGeometry(30.25, .09, 10, 260), filet2 = new THREE.TorusGeometry(33.6, .05, 8, 240), tick = new THREE.BoxGeometry(.11, 1, .16);
    const ti = mat.titane(); ti.color.set('#4a4d55'); const or = mat.or(), sphere = new THREE.SphereGeometry(1, 110, 76); this.gates = []; this.planets = [];
    for (let i = 0; i < N; i++) {
      const y = Y0 + i, g = new THREE.Group(), c = teinte(y); g.position.z = zOf(y) - 52;
      const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#f2e9dc').lerp(c, .45), metalness: 1, roughness: .24, emissive: c, emissiveIntensity: .05, transparent: true });
      const l = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.5) });
      g.add(new THREE.Mesh(corps, ti), new THREE.Mesh(filet, l), new THREE.Mesh(filet2, or));
      const tk = new THREE.InstancedMesh(tick, or, 120), o = new THREE.Object3D();
      for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2, h = k % 10 === 0 ? 2.8 : k % 5 === 0 ? 1.5 : .75; o.position.set(Math.cos(a) * (29.9 - h / 2), Math.sin(a) * (29.9 - h / 2), 0); o.rotation.z = a - Math.PI / 2; o.scale.set(k % 10 ? 1 : 1.5, h, 1); o.updateMatrix(); tk.setMatrixAt(k, o.matrix); } g.add(tk);
      const num = annee3d(y, 11.5, 1.1, .16, m, 1.12); num.position.set(0, 13.6, 0); g.add(num); g.userData = { tk, y, m, num, vis: 1 }; this.scene.add(g); this.gates.push(g);

      const pal = y === 2026 ? { carte: 'earth_daymap', rim: '#7fb6ff', seed: 2 } : y === 2028 ? ASTRES[6] : y === 2039 ? ASTRES[0] : { ...ASTRES[(i * 4 + 1) % ASTRES.length], seed: i * 1.37 + 1 };
      const side = i % 2 ? 1 : -1, r = 22 + ((i * 37) % 23), p = new THREE.Mesh(sphere, planetMaterial(pal)); p.scale.setScalar(r);
      p.position.set(side * (r + 38 + ((i * 13) % 20)), -14 + ((i * 29) % 46), zOf(y) - 112 - ((i * 17) % 40)); p.rotation.z = .3 * side; p.userData.y = y; p.userData.r = r; p.userData.vis = 1; this.scene.add(p); this.planets.push(p); const ha = halo(1.16, pal.rim); p.add(ha);
      if (pal.anneau) { const rg = new THREE.RingGeometry(1.28, 2.25, 200, 1), u = rg.attributes.uv, q = rg.attributes.position; for (let k = 0; k < q.count; k++) u.setXY(k, (Math.hypot(q.getX(k), q.getY(k)) - 1.28) / .97, .5); const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: texture('anneau'), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .9 * pal.anneau, color: pal.anneau < 1 ? '#8fb8c4' : '#d8c8ae' })); ring.rotation.x = 1.3; p.add(ring); }
    }
    // Socle : obsidienne tournée, filet d'or, lueur de salle.
    const L = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 120); this.socle = { corps: L([[0, 0], [1.72, 0], [1.9, -.05], [1.98, -.14], [1.98, -.24], [1.8, -.36], [1.2, -.46], [.5, -.62], [0, -.66]]), or: new THREE.TorusGeometry(1.82, .016, 10, 160), feu: new THREE.TorusGeometry(1.97, .012, 8, 160), m: mat.obsidienne(), mo: or }; this.socle.m.roughness = .34; this.socle.m.envMapIntensity = .4; this.socle.m.clearcoatRoughness = .22;
  }

  station(y) {
    if (this.stations.has(y)) return this.stations.get(y);
    const items = this.w.items.filter((i) => i.annee === y), g = new THREE.Group(); g.position.z = zOf(y);
    const n = items.length, step = this.w.portrait ? .55 : Math.min(n < 4 ? .42 : .36, 2.2 / Math.max(1, n - 1));
    const list = items.map((it, k) => {
      const c = this.w.couleur(it.salle), o = build(it, c), a = (k - (n - 1) / 2) * step;
      o.root.position.set(Math.sin(a) * ARC, (k % 2 ? .75 : -.35) * (n > 2 ? 1 : .3) - .7, -Math.cos(a) * ARC); o.root.rotation.y = -a;
      const S = this.socle, pied = new THREE.Group(); pied.position.y = -2.45; const co = new THREE.Mesh(S.corps, S.m); co.receiveShadow = true; const fo = new THREE.Mesh(S.or, S.mo); fo.rotation.x = Math.PI / 2; fo.position.y = -.015; const feu = new THREE.Mesh(S.feu, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.2) })); feu.rotation.x = Math.PI / 2; feu.position.y = -.2; pied.add(co, fo, feu); o.root.add(pied); const cf = new THREE.Color(c);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(2.7, 12, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.id = it.id; o.root.add(hit);
      g.add(o.root);
      return { it, ...o, a, hit, y0: o.root.position.y, feu, cf, hover: 0 };
    });
    this.scene.add(g); const s = { g, list, y, max: (n - 1) / 2 * step }; this.stations.set(y, s); return s;
  }

  drop(y) {
    const s = this.stations.get(y); if (!s) return;
    this.scene.remove(s.g); const garde = new Set(Object.values(this.socle)); s.g.traverse((o) => { if (o.isMesh && !garde.has(o.geometry)) { o.geometry.dispose(); [].concat(o.material).forEach((m) => { if (!garde.has(m)) m.dispose(); }); if (o.isInstancedMesh) o.dispose(); } });
    this.stations.delete(y);
  }

  clearExcept(y) { [...this.stations.keys()].forEach((k) => k !== y && this.drop(k)); }
  get current() { return this.travel ? null : this.stations.get(this.year); }

  place(y) { this.station(y); this.clearExcept(y); this.z = zOf(y); this.year = y; this.yaw = this.tyaw = this.pitch = this.tpitch = 0; this.fk = 0; this.focus = null; this.travel = null; this.speed = 0; }

  go(from, to, dur, lance = false) {
    this.focus = null; this.station(to); this.tyaw = this.tpitch = 0;
    return new Promise((done) => {
      if (dur <= 0) { this.place(to); done(); return; }
      const z0 = from === null ? this.z : zOf(from);
      this.travel = { z0, z1: zOf(to), t: 0, dur, to, done, last: null, ease: lance ? (x) => 1 - (1 - x) ** 3.2 : ease }; this.z = z0;
    });
  }

  turnTo(id) { const o = this.current?.list.find((x) => x.it.id === id); if (o && !this.focus) { this.tyaw = -o.a; this.tpitch = 0; } return o; }
  setFocus(id) { this.focus = id ? this.turnTo(id) ?? null : null; }
  look(dx, dy) { if (this.focus) return; const m = (this.current?.max ?? 0) + .35; this.tyaw = THREE.MathUtils.clamp(this.tyaw + dx, -m, m); this.tpitch = THREE.MathUtils.clamp(this.tpitch + dy, -.4, .45); }

  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.stu.pr.value = this.w.renderer.getPixelRatio(); this.vw = w; this.vh = h; }
  pick(ray) { const s = this.current; if (!s) return null; const h = ray.intersectObjects(s.list.map((o) => o.hit), false)[0]; return h?.object.userData.id ?? null; }

  project(o, w, h) {
    const p = o.root.getWorldPosition(this._pv); p.y -= 2.75; p.project(this.camera);
    return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h, vis: p.z < 1 && Math.abs(p.x) < 1.15, cote: Math.sign(o.a + this.yaw) };
  }

  update(t, dt) {
    const calm = this.w.calm; holoTime.value = t;
    const k = 1 - Math.exp(-dt * 4.5), T = this.travel;
    let warp = 0;
    if (T) {
      T.t = Math.min(1, T.t + dt / T.dur);
      const z = T.z0 + (T.z1 - T.z0) * T.ease(T.t); this.speed = dt > 0 ? (z - this.z) / dt : 0; this.z = z;
      const yy = Y0 - z / D, f = Math.round(yy); if (T.last !== null && f !== T.last && f >= Y0 && f < Y0 + N) this.onGate(f, Math.abs(f - T.to)); T.last = f; this.virtual = f;
      warp = Math.min(1, Math.abs(this.speed) / 260);
      if (T.t >= 1) { this.travel = null; this.year = T.to; this.speed = 0; this.clearExcept(T.to); T.done(); }
    }
    this.warp = (this.warp ?? 0) + (warp - (this.warp ?? 0)) * (1 - Math.exp(-dt * 7)); const W = calm ? 0 : this.warp;
    const so = this.w.souris; this.mx += ((calm || this.focus ? 0 : so.x) - this.mx) * k * .6; this.my += ((calm || this.focus ? 0 : so.y) - this.my) * k * .6;
    this.yaw += (this.tyaw - this.yaw) * k; this.pitch += (this.tpitch - this.pitch) * k;
    const c = this.camera, sway = calm ? 0 : 1;
    c.position.set(this.mx * 1.1 + Math.sin(t * .21) * .35 * sway + (Math.sin(t * 41) * .12) * W, this.my * .5 + Math.sin(t * .27) * .25 * sway + Math.cos(t * 37) * .12 * W, this.z);
    c.rotation.set(this.pitch + this.my * .012, this.yaw - this.mx * .035, Math.sin(t * .5) * .05 * W, 'YXZ');
    this.fk += ((this.focus ? 1 : 0) - this.fk) * (1 - Math.exp(-dt * 3.6));
    if (this.focus) this.focusPos.copy(this.focus.root.getWorldPosition(this._focusP)), (this.focusA = this.focus.a);
    if (this.fk > .001) {
      const a = this.focusA, d = this.w.portrait ? 10.5 : 9.4, e = this.fk;
      const p = this._camCible.copy(this.focusPos);
      p.x -= Math.sin(a) * d; p.y += .3; p.z += Math.cos(a) * d;
      c.position.lerp(p, e);
      c.rotation.set(THREE.MathUtils.lerp(this.pitch, -.03, e), THREE.MathUtils.lerp(this.yaw, -a, e), 0, 'YXZ');
    }
    const ts = this.focus ? 1 : 0; this.shift += (ts - this.shift) * k;
    c.fov = FOV + (this.w.portrait ? 14 : 0) + W * 34;
    const s = this.shift; if (s > .002) { this.w.portrait ? c.setViewOffset(this.vw, this.vh, 0, this.vh * .24 * s, this.vw, this.vh) : c.setViewOffset(this.vw, this.vh, Math.min(290, this.vw * .22) * s, 0, this.vw, this.vh); } else c.clearViewOffset();
    c.updateProjectionMatrix();

    const yy = THREE.MathUtils.clamp(Y0 - this.z / D, Y0, Y0 + N - 1), ep = epoque(yy), col = teinte(yy).lerp(BLANC, .25);
    this.sky.position.set(c.position.x, c.position.y, c.position.z); this.sky.rotation.y = .9 + yy * .13; this.su.a.value = texture(`neb${ep.i}`); this.su.b.value = texture(`neb${ep.j}`); this.su.m.value = ep.f; this.su.warp.value = W; this.su.sombre.value = this.fk; this.w.eclairer(this.scene, ep.f > .5 ? ep.j : ep.i);
    this.pu.t.value = t; this.pu.cz.value = this.z; this.pu.c.value.copy(col).lerp(BLANC, .4); this.pu.o.value = calm ? 0 : 1 - W; this.pu.pr.value = this.w.renderer.getPixelRatio(); this.dust.visible = !calm;
    const atStation = !this.travel && this.year !== null;
    // À l'arrêt, on garde l'œuvre nette et on repousse les autres années dans le flou.
    this.dof = (atStation ? .52 : .25 * (1 - W)) + this.fk * .3;
    this.mise = atStation ? ARC : THREE.MathUtils.lerp(ARC, c.position.distanceTo(this.focusPos), this.fk);
    this.stu.cz.value = this.z; this.stu.len.value = THREE.MathUtils.clamp(this.speed * .07, -90, 90) * (calm ? 0 : 1); this.stu.teinte.value.copy(col);
    this.lines.visible = W > .02;
    this.tunnel.visible = W > .02; this.tunnel.position.z = this.z; this.tu.k.value = W * .55; this.tu.t.value = t; this.tu.off.value = this.z; this.tu.c.value.copy(col);
    this.key.position.set(-12, 9, this.z + 10); this.key.target.position.set(0, 0, this.z - 14); this.rim.position.set(14, 4, this.z - 34); this.rim.target.position.set(0, 0, this.z - 14);
    for (const g of this.gates) {
      const dedans = g.position.z < this.z + 40 && g.position.z > this.z - 720;
      const cible = dedans && (!atStation || Math.abs(g.position.z - (zOf(this.year) - 52)) < 1) ? 1 : 0;
      g.userData.vis += (cible - g.userData.vis) * (1 - Math.exp(-dt * (atStation ? 6 : 9)));
      g.visible = dedans && g.userData.vis > .06;
      if (g.visible) {
        g.userData.tk.rotation.z = calm ? 0 : t * .03;
        const fade = g.userData.vis * THREE.MathUtils.clamp(1 - this.fk * .88, 0, 1);
        g.userData.m.opacity = fade; g.userData.num.visible = fade > .13;
      }
    }
    for (const p of this.planets) {
      const dedans = p.position.z < this.z + 90 && p.position.z > this.z - 620;
      const cible = dedans && (!atStation || p.userData.y === this.year) ? 1 : 0;
      p.userData.vis += (cible - p.userData.vis) * (1 - Math.exp(-dt * 5));
      p.visible = p.userData.vis > .03;
      if (p.visible) {
        p.scale.setScalar(p.userData.r * p.userData.vis);
        if (!calm) { p.rotation.y = t * .02; p.material.uniforms.t.value = t; }
      }
    }
    for (const st of this.stations.values()) for (const o of st.list) {
      o.update(t, dt, calm); o.hover += ((this.w.hoverId === o.it.id || this.focus === o ? 1 : 0) - o.hover) * k;
      o.root.position.y = o.y0 + (calm ? 0 : Math.sin(t * .8 + o.a * 5) * .13); o.root.scale.setScalar(1 + o.hover * .08);
      o.feu.material.color.copy(o.cf).multiplyScalar(.9 + o.hover * 2.6);
      o.net.value += (this.w.nettete(o.it.id) - o.net.value) * k;
    }
  }
}
