import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { build, planetMaterial, halo, holoTime, surPreparation } from './models.js';
import { mat, annee3d, texture } from './matieres.js';
import { Y0, N } from './anneau.js';
import { epoque, accent } from './engine.js';

const D = 170, ARC = 18.5, FOV = 52;
const BLANC = new THREE.Color('#fff8ee');
const teinte = (y) => accent(y);
const zOf = (y) => -(y - Y0) * D;
const ASTRES = [
  { carte: 'mars', rim: '#e0a080' }, { carte: 'jupiter', rim: '#e8c8a0' }, { carte: 'mercury', rim: '#3a3a3e' }, { carte: 'saturn', rim: '#e8d2a8', anneau: 1 }, { a: '#6b4a2c', b: '#c9a070', c: '#241a10', rim: '#f0cfa0' },
  { carte: 'venus_atmosphere', rim: '#f0cfa0' }, { carte: 'moon', rim: '#222226', relief: 2.4 }, { carte: 'saturn', teinte: '#f2e4cc', rim: '#e8d2a8', anneau: .5 }, { carte: 'mercury', teinte: '#e8d8c0', rim: '#5a5044' }, { carte: 'jupiter', teinte: '#f0dcc0', rim: '#e8d0a8' }, { a: '#5a3a26', b: '#b98f68', c: '#22160e', rim: '#f0c8a0' },
];

export class Corridor {
  constructor(world) {
    this.w = world; this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, .1, 900);
    this.yaw = this.tyaw = this.pitch = this.tpitch = 0;
    this.z = zOf(2026); this.year = null; this.stations = new Map(); this.focus = null;
    this.shift = 0; this.fk = 0; this.focusPos = new THREE.Vector3();
    this._pv = new THREE.Vector3(); this._focusP = new THREE.Vector3(); this._camCible = new THREE.Vector3();
    this.D = D; this.decal = 0; this.net = 0; this.tnet = 0; this.elan = 0; this.dof = 0; this.mise = 18; this.mx = this.my = 0;
    this.scene.environment = world.env; this.scene.environmentIntensity = .6;
    this.key = new THREE.DirectionalLight('#fff0dc', 2.3); this.scene.add(this.key, this.key.target);
    this.rim = new THREE.DirectionalLight('#ffe6c8', .35); this.scene.add(this.rim, this.rim.target);
    const k = this.key, sc = k.shadow.camera; k.castShadow = world.q.ombres; k.shadow.mapSize.set(1536, 1536); sc.left = -22; sc.right = 22; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 70; k.shadow.bias = -.0006; k.shadow.normalBias = .035; k.shadow.radius = 4;
    surPreparation((o) => { const r = world.renderer, av = r.getRenderTarget(); r.setRenderTarget(world.cinema.a); const p = r.compileAsync(o, this.camera, this.scene); r.setRenderTarget(av); return Promise.race([p, new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {}); });
    this.buildSky(); this.buildStars(); this.buildDust(); this.buildGates();
  }

  buildSky() {
    this.su = { a: { value: null }, b: { value: null }, m: { value: 0 }, sombre: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(700, 64, 40), new THREE.ShaderMaterial({
      uniforms: this.su, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform sampler2D a,b; uniform float m,sombre;
vec3 s(sampler2D t,vec2 u){ vec3 c=textureLod(t,u,0.).rgb; float l=dot(c,vec3(.3,.6,.1)); return vec3(1.,.87,.7)*l*(.4+.2*l)*(1.-.4*smoothstep(.45,.95,l)); }
void main(){ vec3 n=normalize(d); vec2 u=vec2(atan(n.x,-n.z)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5); gl_FragColor=vec4(max(mix(s(a,u),s(b,u),m),0.)*(1.-sombre*.5)*.05,1.); }`,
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
    const n = 3400, L = 640, pos = new Float32Array(n * 6), tail = new Float32Array(n * 2), seed = new Float32Array(n * 2);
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
    const fs = (pt) => `varying float vA,vS; uniform vec3 teinte; void main(){ ${pt ? 'float d=length(gl_PointCoord-.5); float a=vA*smoothstep(.5,.05,d);' : 'float a=vA*.75;'} vec3 c=mix(vec3(1.,.98,.95),teinte,.4*step(.5,fract(vS*7.))); gl_FragColor=vec4(c*a*1.25,a); }`;
    const mk = (pt) => new THREE.ShaderMaterial({ uniforms: this.stu, vertexShader: vs(pt), fragmentShader: fs(pt), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pts = new THREE.Points(geo, mk(true)); this.lines = new THREE.LineSegments(geo, mk(false));
    this.pts.frustumCulled = this.lines.frustumCulled = false; this.scene.add(this.pts, this.lines);
  }

  buildGates() {
    const tour = (pts, n = 160) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n); g.rotateX(Math.PI / 2); return g; };
    const corps = tour([[30.2, -.5], [31.4, -.9], [32.2, -.6], [32.4, .2], [31.9, .8], [30.9, .9], [30.2, .5], [30.2, -.5]]), filet = new THREE.TorusGeometry(30.25, .09, 6, 200), filet2 = new THREE.TorusGeometry(33.6, .05, 6, 180), tick = new THREE.BoxGeometry(.11, 1, .16);
    const ti = mat.titane(); ti.color.set('#2a2621'); ti.roughness = .72; ti.envMapIntensity = .35; const or = mat.or(), sphere = new THREE.SphereGeometry(1, 72, 48); this.gates = []; this.planets = [];
    for (let i = 0; i < N; i++) {
      const y = Y0 + i, g = new THREE.Group(), c = teinte(y); g.position.z = zOf(y) - 52;
      const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#f2e9dc').lerp(c, .45), metalness: 1, roughness: .4, emissive: c, emissiveIntensity: .06, transparent: true });
      const l = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.5) });
      g.add(new THREE.Mesh(corps, ti), new THREE.Mesh(filet, l), new THREE.Mesh(filet2, or));
      const tk = new THREE.InstancedMesh(tick, or, 120), o = new THREE.Object3D();
      for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2, h = k % 10 === 0 ? 2.8 : k % 5 === 0 ? 1.5 : .75; o.position.set(Math.cos(a) * (29.9 - h / 2), Math.sin(a) * (29.9 - h / 2), 0); o.rotation.z = a - Math.PI / 2; o.scale.set(k % 10 ? 1 : 1.5, h, 1); o.updateMatrix(); tk.setMatrixAt(k, o.matrix); } g.add(tk);
      const num = annee3d(y, 11.5, 1.1, .16, m, 1.12); num.position.set(0, 13.6, 0); g.add(num); g.userData = { tk, y, m, num, vis: 1 }; this.scene.add(g); this.gates.push(g);

      const pal = y === 2028 ? ASTRES[6] : y === 2039 ? ASTRES[0] : { ...ASTRES[(i * 4 + 1) % ASTRES.length], seed: i * 1.37 + 1 };
      const side = i % 2 ? 1 : -1, r = 22 + ((i * 37) % 23), p = new THREE.Mesh(sphere, planetMaterial(pal)); p.scale.setScalar(r);
      p.position.set(side * (r + 38 + ((i * 13) % 20)), -14 + ((i * 29) % 46), zOf(y) - 112 - ((i * 17) % 40)); p.rotation.z = .3 * side; p.userData.y = y; p.userData.r = r; p.userData.vis = 1; this.scene.add(p); this.planets.push(p); const ha = halo(1.16, pal.rim); p.add(ha);
      if (pal.anneau) { const rg = new THREE.RingGeometry(1.28, 2.25, 200, 1), u = rg.attributes.uv, q = rg.attributes.position; for (let k = 0; k < q.count; k++) u.setXY(k, (Math.hypot(q.getX(k), q.getY(k)) - 1.28) / .97, .5); const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: texture('anneau'), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .9 * pal.anneau, color: pal.anneau < 1 ? '#8fb8c4' : '#d8c8ae' })); ring.rotation.x = 1.3; p.add(ring); }
    }
    // Socle : obsidienne tournée, filet d'or, lueur de salle.
    const L = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 120); this.socle = { corps: L([[0, 0], [1.72, 0], [1.9, -.05], [1.98, -.14], [1.98, -.24], [1.8, -.36], [1.2, -.46], [.5, -.62], [0, -.66]]), or: new THREE.TorusGeometry(1.82, .016, 10, 160), feu: new THREE.TorusGeometry(1.97, .012, 8, 160), m: mat.obsidienne(), mo: or }; this.socle.m.roughness = .34; this.socle.m.envMapIntensity = .4; this.socle.m.clearcoatRoughness = .22;
  }

  // Toutes les œuvres d'une année tiennent dans l'image : l'écart et le recul s'adaptent à l'écran.
  ecarts(n) {
    const demi = Math.atan(Math.tan(FOV / 2 * Math.PI / 180) * Math.max(.6, (this.vw || 16) / (this.vh || 9))) - .1;
    if (this.w.portrait) return { pas: .55, recul: 0 };
    const pas = Math.min(n < 4 ? .42 : .36, Math.max(.265, 2 * (demi - .05) / Math.max(1, n - 1))), a = (n - 1) / 2 * pas; let recul = 0;
    while (recul < 14 && Math.atan2(Math.sin(a) * ARC, Math.cos(a) * ARC + recul) > demi - .06) recul += .5;
    return { pas, recul };
  }

  oeuvre(y, it, k, n, pas) {
    const c = this.w.couleur(it.salle), o = build(it, c), a = (k - (n - 1) / 2) * pas;
    o.root.position.set(Math.sin(a) * ARC, (k % 2 ? .75 : -.35) * (n > 2 ? 1 : .3) - .7, -Math.cos(a) * ARC); o.root.rotation.y = -a;
    const S = this.socle, pied = new THREE.Group(); pied.position.y = -2.45; const co = new THREE.Mesh(S.corps, S.m); co.receiveShadow = true; const fo = new THREE.Mesh(S.or, S.mo); fo.rotation.x = Math.PI / 2; fo.position.y = -.015; const feu = new THREE.Mesh(S.feu, new THREE.MeshBasicMaterial({ color: new THREE.Color('#f0c078').multiplyScalar(1.2) })); feu.rotation.x = Math.PI / 2; feu.position.y = -.2; pied.add(co, fo, feu); o.root.add(pied); const cf = new THREE.Color('#f0c078');
    const hit = new THREE.Mesh(new THREE.SphereGeometry(2.7, 12, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.id = it.id; o.root.add(hit);
    return { it, ...o, a, hit, y0: o.root.position.y, feu, cf, hover: 0 };
  }

  station(y) {
    if (this.stations.has(y)) return this.stations.get(y);
    const items = this.w.items.filter((i) => i.annee === y), n = items.length, g = new THREE.Group(), { pas, recul } = this.ecarts(n); g.position.z = zOf(y);
    const list = items.map((it, k) => this.oeuvre(y, it, k, n, pas)); list.forEach((o) => g.add(o.root));
    this.scene.add(g); const s = { g, list, y, recul, max: (n - 1) / 2 * pas }; this.stations.set(y, s); return s;
  }

  // Pendant le passage : une œuvre par image, programmes compris. Rien ne se fige à l'arrivée.
  async preparer(y) {
    if (this.stations.has(y)) return;
    const items = this.w.items.filter((i) => i.annee === y), n = items.length, { pas, recul } = this.ecarts(n), g = new THREE.Group(), list = []; g.position.z = zOf(y);
    const image = () => new Promise((ok) => { requestAnimationFrame(() => setTimeout(ok, 0)); setTimeout(ok, 120); });
    for (let k = 0; k < n; k++) { await image(); if (this.stations.has(y)) return; const o = this.oeuvre(y, items[k], k, n, pas); g.add(o.root); list.push(o); }
    await image(); await this.compiler(g);
    if (this.stations.has(y)) return; this.scene.add(g); this.stations.set(y, { g, list, y, recul, max: (n - 1) / 2 * pas });
  }
  compiler(o) { const r = this.w.renderer, av = r.getRenderTarget(); r.setRenderTarget(this.w.cinema.a); const p = r.compileAsync(o, this.camera, this.scene); r.setRenderTarget(av); return Promise.race([p, new Promise((ok) => setTimeout(ok, 3000))]).catch(() => {}); }

  drop(y) {
    const s = this.stations.get(y); if (!s) return;
    this.scene.remove(s.g); const garde = new Set(Object.values(this.socle)); s.g.traverse((o) => { if (o.isMesh && !garde.has(o.geometry)) { o.geometry.dispose(); [].concat(o.material).forEach((m) => { if (!garde.has(m)) m.dispose(); }); if (o.isInstancedMesh) o.dispose(); } });
    this.stations.delete(y);
  }

  clearExcept(y) { [...this.stations.keys()].forEach((k) => k !== y && this.drop(k)); }
  get annee() { return THREE.MathUtils.clamp(Y0 - this.z / D, Y0, Y0 + N - 1); }
  get current() { return this.stations.get(this.year); }

  place(y) { this.station(y); this.clearExcept(y); this.z = zOf(y); this.year = y; this.recul = this.stations.get(y).recul; this.yaw = this.tyaw = this.pitch = this.tpitch = 0; this.fk = 0; this.shift = 0; this.focus = null; this.elan = 0; }

  turnTo(id) { const o = this.current?.list.find((x) => x.it.id === id); if (o && !this.focus) { this.tyaw = -o.a; this.tpitch = 0; } return o; }
  setFocus(id) { this.focus = id ? this.turnTo(id) ?? null : null; if (!id) { this.tyaw = 0; this.tpitch = 0; } }
  look(dx, dy) { if (this.focus) return; const m = (this.current?.max ?? 0) + .35; this.tyaw = THREE.MathUtils.clamp(this.tyaw + dx, -m, m); this.tpitch = THREE.MathUtils.clamp(this.tpitch + dy, -.4, .45); }

  resize(w, h, pr = 1) {
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.stu.pr.value = this.pr = pr; const change = this.vw !== w || this.vh !== h; this.vw = w; this.vh = h;
    // L'écran a changé : on réarrange les œuvres déjà en place.
    if (change) for (const s of this.stations.values()) { const n = s.list.length, { pas, recul } = this.ecarts(n); s.recul = recul; s.max = (n - 1) / 2 * pas; s.list.forEach((o, k) => { o.a = (k - (n - 1) / 2) * pas; o.root.position.x = Math.sin(o.a) * ARC; o.root.position.z = -Math.cos(o.a) * ARC; o.root.rotation.y = -o.a; }); }
  }
  pick(ray) { const s = this.current; if (!s) return null; const h = ray.intersectObjects(s.list.map((o) => o.hit), false)[0]; return h?.object.userData.id ?? null; }

  project(o, w, h) {
    const p = o.root.getWorldPosition(this._pv); p.y -= 2.75; p.project(this.camera);
    return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h, vis: p.z < 1 && Math.abs(p.x) < 1.15, cote: Math.sign(o.a + this.yaw) };
  }

  update(t0, dt) {
    const t = t0 - this.decal, calm = this.w.calm; holoTime.value = t;
    const k = 1 - Math.exp(-dt * 4.5);
    // Le couloir reste droit devant : seule la main (glisser) le fait tourner.
    this.mx += (0 - this.mx) * k; this.my += (0 - this.my) * k;
    this.yaw += (this.tyaw - this.yaw) * k; this.pitch += (this.tpitch - this.pitch) * k;
    const c = this.camera;
    this.recul = (this.recul ?? 0) + ((this.stations.get(this.year)?.recul ?? 0) - (this.recul ?? 0)) * (1 - Math.exp(-dt * 3));
    // Départ : on avance droit devant, entre les œuvres.
    c.position.set(0, 0, this.z + this.recul - this.elan * 7);
    c.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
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
    c.fov = FOV + (this.w.portrait ? 14 : 0);
    // La scène remonte un peu pour laisser la place à la roue ; avec un cartel, elle se décale.
    const s = this.shift, M = this.w.marges, haut = Math.max(this.vh * .06, (M.bas - M.haut) / 2) * (1 - s);
    c.setViewOffset(this.vw, this.vh, this.w.portrait ? 0 : Math.min(290, this.vw * (this.vh < 520 ? .27 : .22)) * s, haut + (this.w.portrait ? this.vh * .24 * s : 0), this.vw, this.vh);
    c.updateProjectionMatrix();

    const yy = THREE.MathUtils.clamp(Y0 - this.z / D, Y0, Y0 + N - 1), ep = epoque(yy), col = teinte(yy).lerp(BLANC, .25);
    this.sky.position.set(c.position.x, c.position.y, c.position.z); this.sky.rotation.y = .9 + yy * .13; this.su.a.value = texture(`neb${ep.i}`); this.su.b.value = texture(`neb${ep.j}`); this.su.m.value = ep.f;  this.su.sombre.value = this.fk;
    this.pu.t.value = t; this.pu.cz.value = this.z; this.pu.c.value.copy(col).lerp(BLANC, .4); this.pu.o.value = calm ? 0 : 1; this.pu.pr.value = this.pr ?? 1; this.dust.visible = !calm;
    const atStation = this.year !== null;
    // À l'arrêt, on garde l'œuvre nette et on repousse les autres années dans le flou.
    this.net += (this.tnet - this.net) * (1 - Math.exp(-dt * (this.tnet < this.net ? 7 : 2.6))); this.dof = .2 * this.net * (1 - this.fk * .5);
    this.mise = THREE.MathUtils.lerp(ARC + (atStation ? this.recul : 0), c.position.distanceTo(this.focusPos), this.fk);
    this.stu.cz.value = this.z; this.stu.len.value = 0; this.stu.teinte.value.copy(col);
    this.lines.visible = false;
    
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
        p.material.uniforms.map.value?.userData.cuire?.();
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
