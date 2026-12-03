import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, modele, texture } from './matieres.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const std = (color, roughness = .5, metalness = 0, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat: .4, clearcoatRoughness: .2, ...o });
const glow = (c, k = 1.6) => mat.lueur(c, k * .8);
const M = { ivory: mat.porcelaine, brass: mat.or, steel: mat.acier, titane: mat.titane, dark: mat.obsidienne, gold: mat.or, rock: mat.pierre, glass: (c) => mat.verre(c), tint: (c) => mat.email(c), chair: (c) => mat.chair(c), bronze: mat.bronze };
const G = {
  ball: (r = 1, d = 24) => new THREE.SphereGeometry(r, Math.max(d, 40), Math.round(Math.max(d, 40) * .7)), box: (x, y, z) => new RoundedBoxGeometry(x, y, z, 3, Math.min(x, y, z) * .18),
  cyl: (a, b, h, n = 28, open = false) => new THREE.CylinderGeometry(a, b, h, n === 6 || n === 8 && a > .06 || n === 3 ? n : Math.max(n, 36), 1, open), cone: (r, h, n = 24) => new THREE.ConeGeometry(r, h, n),
  torus: (r, t, n = 80, arc = TAU) => new THREE.TorusGeometry(r, t, 18, Math.max(n, 110), arc), ico: (r, d = 0) => new THREE.IcosahedronGeometry(r, d),
  cap: (r, l) => new THREE.CapsuleGeometry(r, l, 8, 20),
};
function add(g, geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r);
  Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s); g.add(m); return m;
}
const sub = (g, p = [0, 0, 0]) => { const s = new THREE.Group(); s.position.set(...p); g.add(s); return s; };
const tube = (pts, r, seg = 80, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, 10, closed);
function inst(g, geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
  list.forEach((l, i) => { o.position.set(...l.p); o.rotation.set(...(l.r || [0, 0, 0])); const s = l.s ?? 1; Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  g.add(m); return m;
}
const rnd = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const link = (a, b, r, mat, g) => { const d = b.clone().sub(a), m = add(g, G.cyl(r, r, d.length(), 8), mat, a.clone().add(b).multiplyScalar(.5).toArray()); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m; };
const fibo = (n) => Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return V(Math.cos(a) * r, y, Math.sin(a) * r); });

// ---------- Astres ----------
// Les planètes inventées demandaient des centaines de calculs par pixel et par image. Leur surface est
// maintenant calculée une seule fois, dans une carte, puis utilisée comme une photo.
let four = null; export const cuisine = (r) => { four = r; };
const surface = /* glsl */`
 vec3 p=vO*sc+seed*13.7; float w=fbm(p*1.7,4); float n=fbm(p+w*1.4,6), n2=fbm(p*5.+w*2.,4); vec3 col; float spec=0.;
 if(bandes>.5){ float y=vO.y*7.+w*1.1+fbm(vec3(vO.x*3.,vO.y*18.,vO.z*3.),4)*1.4; col=mix(ca,cb,.5+.5*sin(y*2.1)); col=mix(col,cc,smoothstep(.45,.75,n)*.55); }
 else { float l=smoothstep(.47,.5,n); col=mer>.5?mix(cc*(.55+n),mix(ca,cb,smoothstep(.5,.66,n)),l):mix(mix(cc,ca,smoothstep(.3,.5,n)),cb,smoothstep(.48,.68,n)); col*=.72+.56*n2; spec=mer*(1.-l); if(mer>.5){ float cl=fbm(vO*4.+seed+w,5); float k=smoothstep(.52,.7,cl)*.85; col=mix(col,vec3(.95),k); spec*=1.-k; }
  if(coeur>.5){ vec2 q=vec2(atan(vO.x,vO.z),vO.y); q+=(vec2(w,n2)-.5)*.16; float d=min(length((q-vec2(-.3,.16))*vec2(1.,1.)),min(length(q-vec2(.3,.16)),length((q-vec2(0.,-.22))*vec2(.95,1.05)))); col=mix(col,vec3(.93,.87,.78),smoothstep(.5,.34,d)); } }`;
const cuites = new Map();
function cuire(o) {
  const k = JSON.stringify(o); if (cuites.has(k)) return cuites.get(k);
  const rt = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, anisotropy: 4 });
  const u = { ca: { value: new THREE.Color(o.a) }, cb: { value: new THREE.Color(o.b) }, cc: { value: new THREE.Color(o.c) }, mer: { value: o.mer }, bandes: { value: o.bandes }, seed: { value: o.seed }, sc: { value: o.scale }, coeur: { value: o.coeur } };
  const m = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `${NOISE} uniform vec3 ca,cb,cc; uniform float mer,bandes,seed,sc,coeur; varying vec2 vUv; void main(){ float f=vUv.x*6.2831853, h=(1.-vUv.y)*3.14159265; vec3 vO=vec3(-cos(f)*sin(h),cos(h),sin(f)*sin(h)); ${surface} gl_FragColor=vec4(col,spec); }` });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; const s = new THREE.Scene(); s.add(q);
  let fait = false; rt.texture.userData.cuire = () => { if (fait) return; fait = true; const av = four.getRenderTarget(); four.setRenderTarget(rt); four.render(s, new THREE.Camera()); four.setRenderTarget(av); m.dispose(); q.geometry.dispose(); };
  cuites.set(k, rt.texture); return rt.texture;
}
export const aCuire = () => [...cuites.values()];
export function planetMaterial({ carte = null, teinte = '#ffffff', relief = 1.3, a = '#7a5230', b = '#d8a56a', c = '#3a2417', mer = 0, rim = '#ffca8f', bandes = 0, seed = 1, scale = 2.2, coeur = 0 } = {}) {
  const terre = carte === 'earth_daymap', cuit = !carte && four ? cuire({ a, b, c, mer, bandes, seed, scale, coeur }) : null;
  return new THREE.ShaderMaterial({
    defines: { ...(carte || cuit ? { CARTE: 1 } : {}), ...(terre ? { TERRE: 1 } : {}), ...(cuit ? { CUIT: 1 } : {}) },
    uniforms: { ca: { value: new THREE.Color(a) }, cb: { value: new THREE.Color(b) }, cc: { value: new THREE.Color(c) }, cr: { value: new THREE.Color(rim) }, te: { value: new THREE.Color(teinte) }, map: { value: carte ? texture(carte) : cuit }, nuit: { value: terre ? texture('earth_nightmap') : null }, nuages: { value: terre ? texture('earth_clouds', false) : null },
      mer: { value: mer }, bandes: { value: bandes }, seed: { value: seed }, sc: { value: scale }, t: { value: 0 }, rel: { value: relief }, coeur: { value: coeur } },
    vertexShader: 'varying vec3 vO,vN,vW,vT; varying vec2 vU; void main(){ vU=uv; vO=normalize(position); vN=normalize(mat3(modelMatrix)*normal); vT=normalize(mat3(modelMatrix)*cross(vec3(0.,1.,0.),normal)+vec3(1e-5)); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`${NOISE}
uniform vec3 ca,cb,cc,cr,te; uniform float mer,bandes,seed,sc,t,rel,coeur; uniform sampler2D map,nuit,nuages; varying vec3 vO,vN,vW,vT; varying vec2 vU;
float lum(vec2 u){ return dot(texture2D(map,u).rgb,vec3(.333)); }
void main(){ vec3 N=normalize(vN), L=normalize(vec3(-.65,.45,.62)), V=normalize(cameraPosition-vW); vec3 col; float spec=0.;
#ifdef CARTE
 vec4 px=texture2D(map,vU); col=px.rgb*te; float h0=lum(vU); vec2 e=vec2(1./2048.,1./1024.); float hx=lum(vU+vec2(e.x,0.))-h0, hy=lum(vU+vec2(0.,e.y))-h0; vec3 T=normalize(vT), B=cross(N,T); 
 #ifdef TERRE
  float eau=smoothstep(.02,.12,col.b-col.r*1.05); spec=eau; float cl=texture2D(nuages,vU+vec2(t*.0007,0.)).r; float om=texture2D(nuages,vU+vec2(t*.0007+.004,-.003)).r; col=mix(col,col*.45,om*.5); col=mix(col,vec3(.94),cl*.92); spec*=1.-cl;
 #else
  N=normalize(N-(T*hx+B*hy)*rel*2.2);
  #ifdef CUIT
   spec=px.a;
  #endif
 #endif
#else
 vec3 p=vO*sc+seed*13.7; float w=fbm(p*1.7,4); float n=fbm(p+w*1.4,6), n2=fbm(p*5.+w*2.,4);
 if(bandes>.5){ float y=vO.y*7.+w*1.1+fbm(vec3(vO.x*3.,vO.y*18.,vO.z*3.),4)*1.4; col=mix(ca,cb,.5+.5*sin(y*2.1)); col=mix(col,cc,smoothstep(.45,.75,n)*.55); }
 else { float l=smoothstep(.47,.5,n); col=mer>.5?mix(cc*(.55+n),mix(ca,cb,smoothstep(.5,.66,n)),l):mix(mix(cc,ca,smoothstep(.3,.5,n)),cb,smoothstep(.48,.68,n)); col*=.72+.56*n2; spec=mer*(1.-l); if(mer>.5){ float cl=fbm(vO*4.+seed+vec3(t*.02,0,0)+w,5); col=mix(col,vec3(.95),smoothstep(.52,.7,cl)*.85); }
  if(coeur>.5){ vec2 q=vec2(atan(vO.x,vO.z),vO.y); q+=(vec2(w,n2)-.5)*.16; float d=min(length((q-vec2(-.3,.16))*vec2(1.,1.)),min(length(q-vec2(.3,.16)),length((q-vec2(0.,-.22))*vec2(.95,1.05)))); col=mix(col,vec3(.93,.87,.78),smoothstep(.5,.34,d)); }
  vec3 g=vec3(fbm(p*5.+vec3(.03,0,0),4),fbm(p*5.+vec3(0,.03,0),4),fbm(p*5.+vec3(0,0,.03),4))-n2; if(bandes<.5) N=normalize(N-g*rel*1.6*(1.-spec)); }
#endif
 float d=dot(N,L), dg=dot(normalize(vN),L), f=pow(clamp(1.-dot(normalize(vN),V),0.,1.),3.6); vec3 H=normalize(L+V);
 vec3 o=col*(smoothstep(-.06,.95,d)*1.35+.006)+spec*vec3(1.,.95,.85)*pow(max(dot(normalize(vN),H),0.),90.)*1.1*smoothstep(0.,.3,dg);
 o+=mix(vec3(1.,.42,.18),cr,smoothstep(-.05,.35,dg))*f*smoothstep(-.22,.45,dg)*.85;
#ifdef TERRE
 o+=texture2D(nuit,vU).rgb*vec3(1.,.78,.5)*1.4*smoothstep(.05,-.18,dg);
#endif
 gl_FragColor=vec4(o,1.); }`,
  });
}
const PL = {
  terre: { carte: 'earth_daymap', rim: '#7fb6ff', seed: 2 }, mars: { carte: 'mars', rim: '#e8a27c', seed: 5 }, lune: { carte: 'moon', rim: '#1a1a1c', seed: 7, relief: 2.4 },
  pluton: { a: '#b48a68', b: '#efe0cb', c: '#5d3826', rim: '#9fb4d8', seed: 11, coeur: 1 }, ocean: { mer: 1, a: '#4f7f66', b: '#c9c09a', c: '#114a5c', rim: '#a9f0ff', seed: 17 }, geante: { carte: 'jupiter', rim: '#e8c49a', seed: 3 },
};
const astre = (g, r, k, p) => { const m = add(g, G.ball(r, 72), planetMaterial(PL[k] || k), p); m.userData.spin = .1; m.material.uniforms.map.value?.userData.cuire?.(); return m; };
export function halo(r, c) { return new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c) } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n,w; void main(){ n=normalize(mat3(modelMatrix)*normal); vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'uniform vec3 c; varying vec3 n,w; void main(){ float k=max(dot(normalize(w-cameraPosition),normalize(n)),0.); float l=smoothstep(-.35,.8,dot(-normalize(n)*-1.,normalize(vec3(-.65,.45,.62)))); gl_FragColor=vec4(c*pow(k,4.5)*l*1.5,1.); }' })); }
function anneau(g, r, w, c, rot = [Math.PI / 2 - .35, 0, .2]) { return add(g, new THREE.RingGeometry(r, r + w, 96), std(c, .6, .2, { side: THREE.DoubleSide, transparent: true, opacity: .75 }), [0, 0, 0], rot); }
function caillou(g, r, seed, mat = M.rock(), p) {
  const geo = G.ico(r, 18), a = geo.attributes.position, R = rnd(seed * 997 + 3), k = [R() * 9, R() * 9, R() * 9];
  for (let i = 0; i < a.count; i++) { const v = V().fromBufferAttribute(a, i), n = v.clone().normalize();
    const d = .72 + .18 * Math.sin(n.x * 2.6 + k[0]) + .14 * Math.sin(n.y * 4.1 + k[1]) + .1 * Math.sin(n.z * 6.3 + k[2]) + .045 * Math.sin(n.x * 15 + n.y * 13 + k[0]) + .03 * Math.sin(n.x * 31 + Math.sin(n.z * 23) * 2) * Math.sin(n.y * 29 + k[1]) + .012 * Math.sin(n.z * 71 + n.x * 63);
    v.multiplyScalar(d); a.setXYZ(i, v.x * 1.25, v.y, v.z); }
  geo.computeVertexNormals(); return add(g, geo, mat, p);
}

// Arêtes vives : chaque sommet ne garde que les faces proches de la sienne. Découpé en petits morceaux
// de quelques millisecondes, pour que l'image ne s'arrête jamais.
const aretes = new Map();
async function aviver(geo, angle) {
  if (aretes.has(geo)) return aretes.get(geo);
  const tache = (async () => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), P = g.attributes.position, n = P.count, F = n / 3, cos = Math.cos(angle);
    let t = performance.now(); const souffle = () => (performance.now() - t > 5 ? new Promise((ok) => setTimeout(() => { t = performance.now(); ok(); }, 8)) : null);
    g.computeBoundingBox(); const b = g.boundingBox, e = 1 / (1e-4 * Math.max(1e-9, b.max.distanceTo(b.min))), N = new Float32Array(F * 3), A = V(), B2 = V(), C = V();
    for (let f = 0; f < F; f++) { A.fromBufferAttribute(P, f * 3); B2.fromBufferAttribute(P, f * 3 + 1); C.fromBufferAttribute(P, f * 3 + 2); C.sub(B2); A.sub(B2); C.cross(A).normalize(); C.toArray(N, f * 3); if (f % 512 === 0) await souffle(); }
    // Sommets confondus, rangés en listes chaînées.
    const tete = new Map(), suiv = new Int32Array(n).fill(-1), clef = new Float64Array(n);
    for (let i = 0; i < n; i++) { const k = (Math.round((P.getX(i) - b.min.x) * e) * 20011 + Math.round((P.getY(i) - b.min.y) * e)) * 20011 + Math.round((P.getZ(i) - b.min.z) * e); clef[i] = k; suiv[i] = tete.get(k) ?? -1; tete.set(k, i); if (i % 1024 === 0) await souffle(); }
    const R = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const f = Math.floor(i / 3) * 3, x = N[f], y = N[f + 1], z = N[f + 2]; let X = 0, Y = 0, Z = 0;
      for (let j = tete.get(clef[i]); j >= 0; j = suiv[j]) { const q = Math.floor(j / 3) * 3; if (N[q] * x + N[q + 1] * y + N[q + 2] * z > cos) { X += N[q]; Y += N[q + 1]; Z += N[q + 2]; } }
      const l = Math.hypot(X, Y, Z) || 1; R[i * 3] = X / l; R[i * 3 + 1] = Y / l; R[i * 3 + 2] = Z / l; if (i % 512 === 0) await souffle();
    }
    g.setAttribute('normal', new THREE.BufferAttribute(R, 3)); return g;
  })();
  aretes.set(geo, tache); return tache;
}

// Modèle extérieur : arrive en différé, se pose à la bonne taille, reçoit matière et ombres.
function charge(g, nom, { mat: fm, p = [0, 0, 0], r = [0, 0, 0], s, t = 4.2, creux, filament } = {}) {
  const h = sub(g, p); h.rotation.set(...r);
  const j = modele(nom).then(async (m) => {
    m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m), z = b.getSize(V()), c = b.getCenter(V()), k = s ?? t / Math.max(z.x, z.y, z.z);
    m.position.sub(c); const w = new THREE.Group(); w.scale.setScalar(k); w.add(m); h.add(w); const mm = fm?.();
    if (creux) { const l = []; m.traverse((o) => { if (o.isMesh) l.push(o); }); for (const o of l) o.geometry = await aviver(o.geometry, .5); }
    m.traverse((o) => { if (!o.isMesh) return; if (mm) o.material = mm; else if (o.material) { o.material.envMapIntensity = 1; } });
    if (filament) { const l = new THREE.PointLight(filament, 6, 6); l.position.y = .5; h.add(l); add(h, G.ball(.13), glow('#ffe2ac', 3), [0, .55, 0]); }
  }).catch((e) => console.warn('modèle', nom, e));
  (g.userData.attente ||= []).push(j); return h;
}

// ---------- Œuvres ----------
const B = {
  helix(g, c, brins = 2) {
    const n = 22, A = M.tint(c, .3, .3), I = M.ivory(), pts = [[], []];
    for (let i = 0; i <= n; i++) { const a = i * .52, y = (i / n - .5) * 5.2; pts[0].push(V(Math.cos(a), y, Math.sin(a))); pts[1].push(V(-Math.cos(a), y, -Math.sin(a))); }
    for (let b = 0; b < brins; b++) add(g, tube(pts[b], .13, 160), b ? I : A);
    for (let i = 1; i < n; i++) { const mid = V(0, pts[0][i].y, 0); link(pts[0][i], mid, .06, A, g); brins > 1 ? link(mid, pts[1][i], .06, I, g) : add(g, G.ball(.14, 12), I, mid.toArray()); }
  },
  arn(g, c) { B.helix(g, c, 1); },
  ciseaux(g, c) { B.helix(g, c); const s = sub(g, [.2, .5, 1.5]); for (const k of [1, -1]) { add(s, G.box(.16, 2.6, .08), M.steel(), [k * .42, .75, 0], [0, 0, -k * .4]); add(s, G.torus(.42, .09, 40), M.steel(), [-k * .55, -1.05, 0]); link(V(0, -.2, 0), V(-k * .4, -.75, 0), .08, M.steel(), s); } s.rotation.z = 1.2; },
  virus(g, c) { add(g, G.ball(1.4, 40), M.tint(c, .55)); const P = fibo(38), I = M.ivory(); for (const v of P) { link(v.clone().multiplyScalar(1.3), v.clone().multiplyScalar(1.85), .06, I, g); add(g, G.ball(.16, 12), I, v.clone().multiplyScalar(1.92).toArray()); } },
  cellule(g, c) { add(g, G.ball(1.9, 48), M.glass(c)); const n = add(g, G.ball(.7, 32), M.tint(c, .4), [.2, .1, 0]); n.scale.set(1.1, .95, 1); const R = rnd(91); for (let i = 0; i < 24; i++) { const v = V(R() - .5, R() - .5, R() - .5).normalize().multiplyScalar(1 + R() * .65); add(g, G.ball(.07 + R() * .13, 12), i % 3 ? M.ivory() : glow(c, 1.1), v.toArray()); } },
  greffon(g, c) { B.cellule(g, c); for (const v of fibo(16)) { const a = v.clone().multiplyScalar(1.9), b = v.clone().multiplyScalar(2.4); link(a, b, .05, M.brass(), g); add(g, G.ball(.1, 10), M.brass(), b.toArray()); } },
  gelule(g, c) { const s = sub(g); s.rotation.z = .7; add(s, G.cyl(.75, .75, 1.3, 40, true), M.tint(c, .2), [0, .65, 0]); add(s, new THREE.SphereGeometry(.75, 40, 20, 0, TAU, 0, Math.PI / 2), M.tint(c, .2), [0, 1.3, 0]); add(s, G.cyl(.75, .75, 1.3, 40, true), M.ivory(), [0, -.65, 0]); add(s, new THREE.SphereGeometry(.75, 40, 20, 0, TAU, Math.PI / 2), M.ivory(), [0, -1.3, 0]); add(s, G.torus(.76, .035, 60), M.brass(), [0, 0, 0], [Math.PI / 2, 0, 0]); },
  seringue(g, c) { const s = sub(g); s.rotation.z = -.8; add(s, G.cyl(.5, .5, 2.6, 36, true), M.glass()); add(s, G.cyl(.46, .46, 1.5, 36), M.tint(c, .3), [0, -.5, 0]); add(s, G.cyl(.08, .08, 2, 12), M.steel(), [0, 1.4, 0]); add(s, G.cyl(.45, .45, .12), M.steel(), [0, 2.4, 0]); add(s, G.cyl(.46, .46, .2), M.dark(), [0, .4, 0]); add(s, G.box(1.6, .1, .5), M.steel(), [0, 1.35, 0]); add(s, G.cone(.2, .5), M.steel(), [0, -1.5, 0], [Math.PI, 0, 0]); add(s, G.cyl(.03, .03, 1.5, 8), M.steel(), [0, -2.3, 0]); },
  flacon(g, c) { add(g, G.cyl(.9, .9, 2.2, 40), M.glass()); add(g, G.cyl(.82, .82, 1.4, 40), M.tint(c, .2), [0, -.35, 0]); add(g, G.cyl(.5, .9, .4, 40), M.glass(), [0, 1.3, 0]); add(g, G.cyl(.6, .6, .5, 40), M.steel(), [0, 1.7, 0]); add(g, G.cyl(.92, .92, .8, 40, true), M.ivory(), [0, -.1, 0]); },
  proteine(g, c) { const R = rnd(77), p = []; for (let i = 0; i < 46; i++) { const a = i * .9, r = 1.1 + .55 * Math.sin(i * .63); p.push(V(Math.cos(a) * r + R() * .4, 1.8 * Math.sin(i * .41) + R() * .3, Math.sin(a) * r)); } add(g, tube(p.slice(0, 17), .17, 220), M.tint(c, .3, .2)); add(g, tube(p.slice(16, 32), .12, 220), M.ivory()); add(g, tube(p.slice(31), .17, 200), M.brass()); },
  pont(g, c) { charge(g, 'cerveau', { mat: () => M.chair('#d59a90'), s: .95, p: [0, 1.25, 0], r: [0, .5, 0] }); const v = []; for (let i = 0; i < 10; i++) { const x = Math.sin(i * .42) * .2, y = .1 - i * .3, k = 1 - i * .02; add(g, G.cyl(.21 * k, .23 * k, .17, 36), M.ivory(), [x, y, 0]); add(g, G.box(.16 * k, .12, .5 * k), M.ivory(), [x, y, -.24]); for (const q of [-1, 1]) add(g, G.box(.42 * k, .08, .12), M.ivory(), [x + q * .26, y, -.08], [0, q * .3, 0]); add(g, G.cyl(.18 * k, .18 * k, .1, 30), M.dark(), [x, y - .15, 0]); v.push(V(x, y, .02)); } add(g, tube([V(.85, 1.75, .2), V(1.7, .9, .25), V(1.55, -.9, .25), V(.32, -2, .22)], .03), M.brass()); add(g, G.box(.26, .2, .1), M.brass(), [.8, 1.75, .2]); add(g, G.box(.3, .42, .1), M.brass(), [.32, -2, .24]); add(g, G.ball(.05), glow(c, 2.4), [.8, 1.75, .28]).userData.pulse = .4; add(g, G.ball(.05), glow(c, 2.4), [.32, -2, .32]).userData.pulse = .4; },
  rein(g) { charge(g, 'rein', { mat: () => M.chair('#a83a34') }); },
  // Espace
  exoplanetes(g, c) { charge(g, 'kepler', { r: [.4, .6, .4], t: 4 }); const o = sub(g); o.rotation.x = .3; add(o, G.torus(2.3, .008, 120), M.brass(), [0, 0, 0], [Math.PI / 2, 0, 0]); const k = sub(o); k.userData.spin = .3; astre(k, .3, 'ocean', [2.3, 0, 0]); astre(k, .2, 'mars', [-1.65, 0, 1.6]); },
  rover(g) { charge(g, 'curiosity', { r: [0, .5, 0] }); },
  comete(g, c) { const roc = () => std('#4a4540', .95, 0, { clearcoat: 0 }); charge(g, 'rocher', { t: 2.5, p: [-.7, -.7, 0], r: [.4, .6, .3], mat: roc }); charge(g, 'rocher', { t: 1.8, p: [.85, -.1, .1], r: [1.2, 2, .6], mat: roc }); charge(g, 'rosetta', { t: 3.6, p: [.4, 1.5, .7], r: [.5, .4, .12] }); },
  pluton(g, c) { astre(g, 1.7, 'pluton'); const s = sub(g, [1.6, 1.4, 1.2]); add(s, G.cyl(.4, .5, .25, 3), M.gold()); add(s, G.cyl(.5, .12, .22, 32), M.ivory(), [0, .25, 0]); add(s, G.cyl(.08, .08, .8, 12), M.dark(), [.5, 0, 0], [0, 0, 1.57]); },
  fusee(g, c) { add(g, G.cyl(.42, .42, 4, 36), M.ivory()); add(g, G.cyl(.43, .43, .7, 36), M.dark(), [0, 1.8, 0]); for (let i = 0; i < 4; i++) { const a = i * TAU / 4; add(g, G.box(.36, .05, .3), M.steel(), [Math.cos(a) * .6, 2, Math.sin(a) * .6], [0, -a, 0]); link(V(Math.cos(a) * .42, -1.3, Math.sin(a) * .42), V(Math.cos(a) * 1.4, -2.5, Math.sin(a) * 1.4), .07, M.dark(), g); link(V(Math.cos(a) * .42, -2, Math.sin(a) * .42), V(Math.cos(a) * 1.4, -2.5, Math.sin(a) * 1.4), .05, M.dark(), g); } const f = add(g, G.cone(.3, 1.4, 24), glow(c, 2.2), [0, -2.7, 0], [Math.PI, 0, 0]); f.userData.pulse = .14; add(g, G.cyl(1.9, 1.9, .06, 48), M.dark(), [0, -2.65, 0]); add(g, G.torus(1.3, .03, 80), M.brass(), [0, -2.6, 0], [Math.PI / 2, 0, 0]); },
  lune(g, c) { astre(g, 1.6, 'lune'); const s = sub(g, [0, 1.72, .2]); add(s, G.cyl(.28, .34, .22, 8), M.gold(), [0, .2, 0]); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .7; link(V(0, .2, 0), V(Math.cos(a) * .45, -.08, Math.sin(a) * .45), .03, M.steel(), s); } add(s, G.box(1, .02, .24), M.tint('#274b8f', .3, .5), [0, .34, 0]); },
  artemis(g, c) { astre(g, 1.45, 'lune', [-.5, -.3, -.6]); const o = sub(g); charge(o, 'orion', { t: 1.5, p: [1.2, .6, 1], r: [.5, .4, -.6], mat: M.porcelaine, creux: 1 }); add(g, G.torus(2.2, .008, 120), M.brass(), [-.3, -.2, -.4], [1.25, .3, 0]); },
  trounoir(g, c) { add(g, G.ball(.85, 40), new THREE.MeshBasicMaterial({ color: '#000' })); for (let i = 0; i < 14; i++) { const m = add(g, G.torus(1.2 + i * .07, .05, 120), glow(i < 4 ? '#ffd9a0' : '#ff7a2a', (1.5 - i * .1)), [0, 0, 0]); m.material.transparent = true; m.material.opacity = .85 - i * .055; m.scale.y = 1; m.position.y = -i * .012; } },
  helico(g) { g.userData.k = 1.45; charge(g, 'ingenuity', { r: [.28, .4, 0] }); },
  jwst(g) { g.userData.k = 1.3; charge(g, 'jwst', { r: [.22, -1.15, 0] }); },
  asteroide(g, c) { g.userData.k = 1.12; charge(g, 'rocher', { t: 3, p: [-.7, -.5, 0] }); charge(g, 'dart', { t: 3.2, p: [.7, 1.2, .9], r: [.9, .5, .35], mat: M.gold, creux: 1 }); },
  apophis(g, c) { caillou(g, 1.1, 21, M.rock(), [-.5, -.5, 0]); charge(g, 'osiris', { t: 2.6, p: [1, 1, .6], r: [.3, .6, 0] }); },
  mars(g, c) { astre(g, 1.7, 'mars'); const s = sub(g, [1.5, 1.2, 1]); s.rotation.z = -.9; add(s, G.cyl(.14, .14, .9, 20), M.ivory()); add(s, G.cone(.14, .35, 20), M.ivory(), [0, .6, 0]); add(s, G.cone(.1, .7, 16), glow(c, 2), [0, -.8, 0], [Math.PI, 0, 0]).userData.pulse = .2; },
  biosignature(g, c) { astre(g, 1.5, 'ocean'); for (let i = 0; i < 3; i++) { const m = add(g, G.torus(2 + i * .28, .018, 120), glow(c, 1.2 - i * .3), [0, 0, 0], [Math.PI / 2 + i * .3, i * .4, 0]); m.userData.spin = .25; } },
  // Physique
  os(g) { charge(g, 'os', { mat: () => std('#cdbd9c', .62), r: [0, 0, .7] }); add(g, G.torus(2.1, .03, 100), M.brass(), [0, 0, 0], [.2, .3, 0]); },
  crane(g) { charge(g, 'crane', { mat: () => std('#c9b48f', .6, 0, { clearcoat: .15 }), r: [0, .35, 0] }); },
  higgs(g, c) { for (let i = 0; i < 3; i++) add(g, G.torus(1.5 + i * .35, .05, 8), i % 2 ? M.brass() : M.steel(), [0, 0, 0]); const R = rnd(31); for (let i = 0; i < 26; i++) { const a = R() * TAU, b = (R() - .5) * 2.4, k = (R() - .5) * 1.6, p = []; for (let j = 0; j < 7; j++) { const t = j / 6, r = t * (1.4 + R() * .02 + (i % 3) * .35); p.push(V(Math.cos(a + k * t) * r, Math.sin(a + k * t) * r, b * t)); } add(g, tube(p, .018, 24), glow(i % 4 ? c : '#ffe0a8', 1.3)); } add(g, G.ball(.16), glow('#fff3df', 2.4)); },
  ondes(g, c) { g.rotation.x = .45; const o = sub(g); o.userData.spin = 2.2; for (const k of [-1, 1]) { add(o, G.ball(.36, 32), M.dark(), [k * .6, .3, 0]); add(o, G.torus(.44, .03, 60), glow('#ffcf95', 1.6), [k * .6, .3, 0], [Math.PI / 2, 0, 0]); } const geo = new THREE.PlaneGeometry(5.4, 5.4, 70, 70); geo.rotateX(-Math.PI / 2); const m = add(g, geo, new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: .3 }), [0, -.7, 0]); m.userData.wave = 1; },
  kilo(g, c) { add(g, G.cyl(.62, .62, 1.24, 48), M.steel(), [0, -.7, 0]); add(g, G.cyl(1.3, 1.3, 2, 48, true), M.glass(), [0, -.4, 0]); add(g, new THREE.SphereGeometry(1.3, 48, 20, 0, TAU, 0, Math.PI / 2), M.glass(), [0, .6, 0]); add(g, G.ball(.14), M.brass(), [0, 2, 0]); add(g, G.cyl(1.5, 1.6, .22, 48), M.brass(), [0, -1.5, 0]); },
  quantique(g, c) { [1.5, 1.2, 1.2, .9, .7].forEach((r, i) => { add(g, G.cyl(r, r, .1, 60), M.gold(), [0, 2 - i * .85, 0]); if (i) for (let k = 0; k < 8; k++) { const a = k * TAU / 8; add(g, G.cyl(.035, .035, .85, 8), M.brass(), [Math.cos(a) * r * .8, 2.42 - i * .85, Math.sin(a) * r * .8]); } }); for (let k = 0; k < 14; k++) { const a = k * TAU / 14; add(g, tube([V(Math.cos(a) * .5, 1.9, Math.sin(a) * .5), V(Math.cos(a + .6) * .75, .8, Math.sin(a + .6) * .75), V(Math.cos(a) * .35, 0, Math.sin(a) * .35), V(Math.cos(a) * .5, -1.2, Math.sin(a) * .5)], .022, 40), M.gold()); } add(g, G.box(.6, .6, .12), M.dark(), [0, -1.9, 0]); add(g, G.box(.28, .28, .14), glow(c, 1.8), [0, -1.9, 0]); },
  tokamak(g, c) { add(g, G.torus(1.6, .42, 100), glow(c, 1.1), [0, 0, 0], [Math.PI / 2, 0, 0]).material.transparent = true; g.children[0].material.opacity = .8; g.children[0].userData.pulse = .03; for (let i = 0; i < 16; i++) { const s = sub(g); s.rotation.y = i * TAU / 16; const m = add(s, G.torus(.78, .1, 40), M.steel(), [1.6, 0, 0]); m.scale.y = 1.3; } add(g, G.cyl(.5, .5, 2.4, 32), M.brass()); },
  // Numérique
  telephone(g, c) { add(g, new THREE.ExtrudeGeometry(rr(1.5, 2.9, .25), { depth: .16, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 4 }), M.steel(), [0, 0, -.1]); add(g, new THREE.ShapeGeometry(rr(1.34, 2.5, .1)), M.dark(), [0, .06, .13]); for (let i = 0; i < 16; i++) add(g, new THREE.ShapeGeometry(rr(.22, .22, .06)), glow(['#ffb765', c, '#a9e4ff', '#f2ead9'][(i * 7) % 4], .95), [-.48 + (i % 4) * .32, 1 - Math.floor(i / 4) * .42, .14]); add(g, G.cyl(.1, .1, .03, 24), M.dark(), [0, -1.32, .11], [Math.PI / 2, 0, 0]); },
  touches(g, c) { add(g, new THREE.ExtrudeGeometry(rr(1.2, 3, .3), { depth: .3, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 4 }), M.tint('#2d3138', .5), [0, 0, -.2]); add(g, G.box(1, .85, .04), glow(c, .75), [0, .85, .18]); for (let i = 0; i < 12; i++) add(g, G.box(.28, .19, .08), M.ivory(), [-.36 + (i % 3) * .36, .05 - Math.floor(i / 3) * .34, .18]); add(g, G.cyl(.05, .05, .5, 10), M.dark(), [.45, 1.75, 0]); },
  blocs(g, c) { const n = 5; for (let i = 0; i < n; i++) { const a = i * TAU / n, p = [Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0]; add(g, G.box(.8, .8, .8), M.dark(), p, [.4, a, .2]); add(g, G.box(.56, .56, .84), M.gold(), p, [.4, a, .2]); const b = (i + .5) * TAU / n; add(g, G.torus(.24, .07, 30), M.steel(), [Math.cos(b) * 1.25, Math.sin(b) * 1.25, 0], [.6, b, 0]); } },
  carte(g, c) { charge(g, 'carte', { r: [.95, .5, 0] }); },
  neurones(g, c, L = [4, 6, 6, 3]) { const P = L.map((n, i) => Array.from({ length: n }, (_, k) => V((i - (L.length - 1) / 2) * 1.35, (k - (n - 1) / 2) * .68, Math.sin(k * 2 + i) * .45))); const lm = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .28 }); P.forEach((col, i) => col.forEach((p) => { add(g, G.ball(.17, 18), (i + Math.round(p.y * 3)) % 2 ? M.ivory() : glow(c, 1.3), p.toArray()); if (P[i + 1]) P[i + 1].forEach((q) => link(p, q, .012, lm, g)); })); },
  attention(g, c) { const n = 7, l = []; for (let i = 0; i < n * n; i++) { const x = i % n, y = Math.floor(i / n), h = .12 + 1.7 * Math.abs(Math.sin(x * 1.7 + y * 2.3) * Math.cos((x - y) * .5)); l.push({ p: [(x - 3) * .52, h / 2 - .6, (y - 3) * .52], s: [1, h, 1] }); } const m = inst(g, G.box(.42, 1, .42), std('#fff', .24, 1), l); l.forEach((b, i) => m.setColorAt(i, new THREE.Color(c).lerp(new THREE.Color('#1a2433'), 1 - Math.min(1, b.s[1] / 1.5)))); },
  cadenas(g, c) { add(g, new THREE.ExtrudeGeometry(rr(2.3, 1.9, .3), { depth: .7, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 5 }), M.brass(), [0, -.5, -.35]); add(g, G.torus(.78, .16, 50, Math.PI), M.steel(), [0, .65, 0]); for (const k of [-1, 1]) add(g, G.cyl(.16, .16, .4, 20), M.steel(), [k * .78, .5, 0]); add(g, G.cyl(.22, .22, .1, 28), glow(c, 1.1), [0, -.35, .45], [Math.PI / 2, 0, 0]); add(g, G.box(.16, .5, .1), glow(c, 1.1), [0, -.65, .45]); },
  bouclier(g, c) { const s = new THREE.Shape(); s.moveTo(0, 1.9); s.quadraticCurveTo(.9, 1.5, 1.6, 1.5); s.quadraticCurveTo(1.7, -.8, 0, -2); s.quadraticCurveTo(-1.7, -.8, -1.6, 1.5); s.quadraticCurveTo(-.9, 1.5, 0, 1.9); add(g, new THREE.ExtrudeGeometry(s, { depth: .2, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 5 }), M.tint('#24407a', .3, .6), [0, 0, -.1]); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; add(g, star(.15), glow('#ffd166', 1.2), [Math.cos(a) * .85, Math.sin(a) * .85 + .05, .26]); } },
  go(g, c) { const s = sub(g); s.rotation.x = .75; add(s, G.box(3.2, .3, 3.2), std('#c8934e', .5)); const l = []; for (let i = 0; i < 9; i++) { l.push({ p: [0, .16, (i - 4) * .36], s: [2.9, 1, 1] }, { p: [(i - 4) * .36, .16, 0], r: [0, Math.PI / 2, 0], s: [2.9, 1, 1] }); } inst(s, G.box(1, .012, .016), M.dark(), l); const A = [], W = [], R = rnd(5); for (let i = 0; i < 36; i++) (i % 2 ? A : W).push({ p: [(Math.floor(R() * 9) - 4) * .36, .22, (Math.floor(R() * 9) - 4) * .36], s: [1, .42, 1] }); inst(s, G.ball(.165, 16), M.dark(), A); inst(s, G.ball(.165, 16), M.ivory(), W); },
  bulle(g, c) { charge(g, 'buste', { r: [0, .5, 0], mat: M.ivory }); for (let i = 0; i < 3; i++) { const a = add(g, G.torus(1.5 + i * .28, .012, 120), i % 2 ? M.steel() : M.brass(), [0, .5, 0], [1.2 + i * .25, i * .6, 0]); a.userData.spin = .25 - i * .2; } },
  // Climat
  cristal(g, c) { const l = [-1, 0, 1], S = M.tint(c); l.forEach((x) => l.forEach((y) => l.forEach((z) => { const p = [x * 1.1, y * 1.1, z * 1.1]; if ((x + y + z) % 2 === 0) add(g, new THREE.OctahedronGeometry(.56), S, p); else add(g, G.ball(.14, 14), M.brass(), p); }))); },
  panneau(g, c) { const s = sub(g, [0, .4, 0]); s.rotation.x = -.6; add(s, G.box(3.6, 2.2, .1), M.steel()); const l = []; for (let i = 0; i < 40; i++) l.push({ p: [-1.53 + (i % 8) * .437, -.76 + Math.floor(i / 8) * .38 + .0, .06] }); inst(s, G.box(.4, .34, .03), std('#1b3a78', .15, .8), l); add(g, G.cyl(.08, .08, 1.8, 12), M.steel(), [0, -.9, -.2]); add(g, G.cyl(.8, .9, .12, 32), M.dark(), [0, -1.8, -.2]); add(g, G.ball(.5, 28), glow(c, 1.9), [1.7, 2, -.6]); },
  terre(g) { astre(g, 1.8, 'terre'); g.add(halo(2, '#7fb6ff')); },
  ozone(g, c) { astre(g, 1.55, 'terre'); g.add(halo(1.82, '#8fd0ff')); add(g, G.ico(2, 5), new THREE.MeshBasicMaterial({ color: '#bfe6ff', wireframe: true, transparent: true, opacity: .16, depthWrite: false })).userData.spin = -.08; add(g, G.torus(2.05, .014, 140), M.brass(), [0, 0, 0], [1.2, .2, 0]); },
  accord(g, c) { astre(g, 1.35, 'terre'); for (let i = 0; i < 24; i++) { const a = i * TAU / 24, s = sub(g, [Math.cos(a) * 2, -.2, Math.sin(a) * 2]); s.rotation.y = -a; add(s, G.cap(.1, .3), i % 3 ? M.ivory() : M.tint(c, .4)); add(s, G.ball(.11, 14), i % 3 ? M.ivory() : M.tint(c, .4), [0, .42, 0]); } },
  batterie(g, c) { add(g, G.cyl(.95, .95, 2.9, 48), M.glass()); add(g, G.cyl(1, 1, .24, 48), M.steel(), [0, 1.5, 0]); add(g, G.cyl(1, 1, .24, 48), M.steel(), [0, -1.5, 0]); add(g, G.cyl(.36, .36, .24, 32), M.steel(), [0, 1.74, 0]); for (let i = 0; i < 4; i++) { const m = add(g, G.cyl(.8, .8, .5, 48), glow(c, .7 + i * .14), [0, -1.05 + i * .66, 0]); m.userData.pulse = .03; m.userData.ph = i; } },
  bouteille(g, c) { const p = [[0, -2], [.75, -2], [.82, -1.85], [.8, -1], [.74, -.9], [.8, -.8], [.8, .1], [.74, .2], [.8, .3], [.72, .85], [.3, 1.5], [.28, 1.85]].map(([x, y]) => new THREE.Vector2(x, y)); add(g, new THREE.LatheGeometry(p, 48), M.glass(c)); add(g, G.cyl(.34, .34, .3, 28), M.tint(c, .4), [0, 1.95, 0]); for (let i = 0; i < 3; i++) { const s = sub(g); s.rotation.y = i * TAU / 3; add(s, G.torus(1.7, .05, 50, 1.5), M.brass(), [0, 0, 0], [Math.PI / 2, 0, 0]); add(s, G.cone(.16, .4, 16), M.brass(), [Math.cos(1.5) * 1.7, 0, Math.sin(1.5) * 1.7], [Math.PI / 2, 0, 1.5 + Math.PI / 2 - 1.57]); s.userData.spin = .5; } },
  eolienne(g, c) { add(g, G.cyl(.08, .16, 3.4, 24), M.ivory(), [0, -.7, 0]); add(g, G.box(.28, .26, .7), M.ivory(), [0, 1.05, .05]); const r = sub(g, [0, 1.05, .46]); r.userData.spinZ = .9; add(r, G.ball(.15, 20), M.ivory()); for (let i = 0; i < 3; i++) { const b = sub(r); b.rotation.z = i * TAU / 3; add(b, G.cone(.13, 1.8, 12), M.ivory(), [0, .95, 0], [0, 0, 0], [1, 1, .3]); } const w = new THREE.PlaneGeometry(4, 4, 40, 40); w.rotateX(-Math.PI / 2); add(g, w, std('#1c5c86', .2, .4, { transparent: true, opacity: .75, side: THREE.DoubleSide }), [0, -2.2, 0]).userData.wave = .5; },
  mix(g, c) { B.eolienne(g, c); const p = sub(g, [1.5, -1.5, .8]); p.rotation.x = -.6; add(p, G.box(1.2, .8, .06), std('#1b3a78', .15, .8)); add(g, G.ball(.3, 24), glow(c, 2), [-1.5, 1.6, 0]); },
  // Biodiversité
  patte(g, c) { const m = M.tint(c, .5); add(g, G.ball(1, 36), m, [0, -.6, 0], [0, 0, 0], [1.15, .9, .5]); [[-1.2, .4], [-.45, 1.1], [.45, 1.1], [1.2, .4]].forEach(([x, y]) => add(g, G.ball(.42, 28), m, [x, y, 0], [0, 0, -x * .25], [.85, 1.2, .6])); add(g, G.torus(2.2, .03, 100), M.brass()); },
  bambou(g, c) { for (let k = 0; k < 3; k++) { const s = sub(g, [(k - 1) * .75, (k % 2) * .4, k * .2 - .2]); s.rotation.z = (k - 1) * -.1; for (let i = 0; i < 5; i++) { add(s, G.cyl(.2, .22, .85, 20), M.tint(c, .45), [0, -1.8 + i * .9, 0]); add(s, G.torus(.22, .035, 30), M.tint('#e9e3b8', .5), [0, -1.37 + i * .9, 0], [Math.PI / 2, 0, 0]); } for (let i = 0; i < 4; i++) add(s, leaf(), M.tint('#3f9a55', .5), [.15, -.8 + i * .8, 0], [0, i * 1.9, -.9], .6); } },
  arbre(g, c) { add(g, G.cyl(.14, .26, 2, 16), std('#6b4a33', .9), [0, -1.2, 0]); for (const [x, y, z, r] of [[0, .9, 0, 1.15], [.85, .4, .2, .8], [-.85, .45, -.1, .85], [.1, .4, .8, .75], [0, .5, -.8, .75], [.2, 1.6, 0, .7]]) add(g, G.ico(r, 2), M.tint(c, .8), [x, y, z]); add(g, G.cyl(1.5, 1.5, .1, 48), M.dark(), [0, -2.2, 0]); },
  feuille(g, c) { astre(g, 1.35, 'terre'); for (let i = 0; i < 10; i++) { const s = sub(g); s.rotation.set(.3, i * TAU / 10, 0); add(s, leaf(), M.tint(c, .5), [1.75, -.3, 0], [0, 1.2, -.4], .75); } },
  banc(g, c) { charge(g, 'baleine', { r: [.1, .6, 0] }); },
  rhino(g) { charge(g, 'rhino', { mat: () => std('#5c4a3c', .5, .85, { clearcoat: .3 }), r: [.08, -.3, 0] }); },
  // Société
  ronde(g, c) { const n = 10; for (let i = 0; i < n; i++) { const a = i * TAU / n, s = sub(g, [Math.cos(a) * 1.8, 0, Math.sin(a) * 1.8]); s.rotation.y = -a + Math.PI / 2; const m = i % 2 ? M.ivory() : M.tint(c, .45); add(s, G.cap(.2, .8), m); add(s, G.ball(.22, 20), m, [0, .9, 0]); const b = (i + 1) * TAU / n; link(V(Math.cos(a) * 1.8, .25, Math.sin(a) * 1.8), V(Math.cos(b) * 1.8, .25, Math.sin(b) * 1.8), .05, M.brass(), g); } add(g, G.cyl(2.3, 2.3, .06, 64), M.dark(), [0, -.7, 0]); },
  acces(g, c) { const m = glow(c, 1.1); add(g, G.torus(1.9, .1, 100), M.brass()); add(g, G.ball(.26, 24), m, [0, 1.05, 0]); link(V(-1.05, .5, 0), V(1.05, .5, 0), .12, m, g); link(V(0, .5, 0), V(0, -.3, 0), .16, m, g); link(V(0, -.3, 0), V(-.6, -1.4, 0), .12, m, g); link(V(0, -.3, 0), V(.6, -1.4, 0), .12, m, g); for (const p of [[-1.05, .5, 0], [1.05, .5, 0], [-.6, -1.4, 0], [.6, -1.4, 0], [0, -.3, 0]]) add(g, G.ball(.13, 16), m, p); },
  roue(g) { charge(g, 'fauteuil', { r: [0, .6, 0] }); },
  livre(g) { charge(g, 'livres', { r: [.25, -.35, 0] }); },
  plume(g) { charge(g, 'pupitre', { r: [.4, .6, 0] }); },
  oeil(g, c) { const p = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI; p.push(V(-Math.cos(t) * 2.3, Math.sin(t) * 1.25, 0)); } const q = p.slice(1, -1).reverse().map((v) => V(v.x, -v.y, 0)); add(g, tube([...p, ...q], .08, 200, true), M.brass()); add(g, G.ball(1.05, 40), M.ivory(), [0, 0, 0], [0, 0, 0], [1, 1, .55]); add(g, G.ball(.58, 32), M.tint(c, .2, .3), [0, 0, .32], [0, 0, 0], [1, 1, .5]); add(g, G.ball(.26, 24), M.dark(), [0, 0, .52], [0, 0, 0], [1, 1, .5]); add(g, G.ball(.08), glow('#fff', 1.8), [.18, .2, .66]); },
  goutte(g, c) { const p = [[0, 2.1], [.12, 1.75], [.4, 1.1], [.85, .3], [1.15, -.4], [1.15, -1], [.8, -1.6], [.35, -1.85], [0, -1.9]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(); const m = M.tint(c, .05, .2); m.transparent = true; m.opacity = .72; add(g, new THREE.LatheGeometry(new THREE.SplineCurve(p).getPoints(50), 56), m); for (let i = 0; i < 2; i++) add(g, G.torus(1.5 + i * .5, .025, 90), M.brass(), [0, -2 - i * .06, 0], [Math.PI / 2, 0, 0]); },
  // Lépine & hasards
  ampoule(g, c) { charge(g, 'ampoule', { t: 4.2, filament: c }); },
  lampe(g, c) { B.bouteille(g, c); g.children.filter((x) => x.isGroup).forEach((x) => g.remove(x)); add(g, G.cyl(1.5, 1.5, .06, 48), M.steel(), [0, .6, 0]); add(g, G.ball(.55, 28), glow('#fff1c4', 1.7), [0, -.9, 0]).userData.pulse = .06; },
  lions(g, c) { charge(g, 'lion', { t: 3.1, r: [0, .3, 0], mat: M.bronze }); for (let i = 0; i < 12; i++) { const a = i * TAU / 12, x = Math.cos(a) * 2, z = Math.sin(a) * 2; add(g, G.cyl(.05, .07, .5, 12), M.dark(), [x, -1.55, z]); const b = add(g, G.ball(.1, 18), glow('#ffe6b0', 2.6), [x, -1.22, z]); b.userData.pulse = .4; b.userData.ph = i * 1.1; add(g, G.ball(.15, 24), M.glass(), [x, -1.22, z]); } add(g, G.torus(2, .05, 100), M.brass(), [0, -1.8, 0], [Math.PI / 2, 0, 0]); },
  barrage(g, c) { charge(g, 'bouee', { t: 3.4, p: [0, .5, -.3], r: [0, .5, .12] }); const w = new THREE.PlaneGeometry(5, 5, 60, 60); w.rotateX(-Math.PI / 2); add(g, w, std('#0c3548', .08, .3, { transparent: true, opacity: .88, side: THREE.DoubleSide, clearcoat: 1 }), [0, -1, 0]).userData.wave = .6; },
  microscope(g, c) { const s = sub(g); s.rotation.set(.5, .3, 0); add(s, G.box(1.6, 3, .04), std('#e8d9b5', .9)); add(s, G.box(1.6, 1, .04), std('#d8c497', .9), [0, 1.9, .3], [.7, 0, 0]); for (let i = 0; i < 3; i++) add(s, G.box(1.6, .015, .05), M.dark(), [0, -.8 + i * .8, 0]); add(s, G.torus(.4, .06, 50), M.brass(), [0, 0, .06]); add(s, G.ball(.3, 28), M.glass(c), [0, 0, .12]); add(s, G.ball(.1), glow(c, 2), [0, 0, -.3]); },
  aimant(g, c) { const s = sub(g, [0, .5, 0]); add(s, G.torus(1.1, .36, 60, Math.PI), M.tint('#c7402f', .35)); for (const k of [-1, 1]) { add(s, G.cyl(.36, .36, .8, 32), M.tint('#c7402f', .35), [k * 1.1, -.4, 0]); add(s, G.cyl(.36, .36, .45, 32), M.steel(), [k * 1.1, -1, 0]); } const R = rnd(63); inst(g, G.ico(.09), M.tint(c, .4), Array.from({ length: 60 }, () => ({ p: [(R() - .5) * 3.4, -1 - R() * 1.4, (R() - .5) * 1.5], s: .5 + R() }))); },
  graphene(g, c) { const pts = new Map(), E = []; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) { if (Math.abs(q + r) > 3) continue; const cx = (q + r / 2) * 1.04, cz = r * .9, v = Array.from({ length: 6 }, (_, k) => V(cx + .6 * Math.sin(k * TAU / 6), 0, cz + .6 * Math.cos(k * TAU / 6))); v.forEach((p) => { p.y = Math.sin(p.x * 1.2) * .2 + Math.cos(p.z) * .16; pts.set(`${p.x.toFixed(1)},${p.z.toFixed(1)}`, p); }); v.forEach((p, k) => { const n = v[(k + 1) % 6], id = `${((p.x + n.x) / 2).toFixed(1)},${((p.z + n.z) / 2).toFixed(1)}`; if (!E.includes(id)) { E.push(id); link(p, n, .04, M.steel(), s(g)); } }); } const st = s(g); pts.forEach((p) => add(st, G.ball(.12, 14), M.tint(c, .3, .4), p.toArray())); function s(x) { x.userData.s ||= sub(x); x.userData.s.rotation.x = .6; return x.userData.s; } },
  chenille(g, c) { for (let i = 0; i < 9; i++) { const t = i / 8; add(g, G.ball(.46 - Math.abs(t - .5) * .22, 28), M.tint(i % 2 ? c : '#eee3c2', .6), [(t - .5) * 4, Math.sin(t * Math.PI) * .9 - .2, Math.sin(t * 5) * .2]); } for (const z of [-.14, .14]) add(g, G.ball(.06, 12), M.dark(), [2.25, -.05, z + .1]); const R = rnd(17), sh = new THREE.Shape([new THREE.Vector2(-2.2, -1.2), new THREE.Vector2(2.2, -1.2), new THREE.Vector2(2.2, 1.2), new THREE.Vector2(-2.2, 1.2)]); for (let i = 0; i < 9; i++) { const h = new THREE.Path(); h.absarc((R() - .5) * 3.4, (R() - .5) * 1.6, .1 + R() * .17, 0, TAU); sh.holes.push(h); } add(g, new THREE.ShapeGeometry(sh, 24), M.glass('#ffffff'), [0, -.75, 0], [-Math.PI / 2, 0, 0]); },
  cage(g, c) { const l = [-1, 1], m = M.brass(); l.forEach((x) => l.forEach((y) => l.forEach((z) => { add(g, new THREE.OctahedronGeometry(.36), M.tint(c, .25, .4), [x * 1.2, y * 1.2, z * 1.2]); if (x < 0) link(V(-1.2, y * 1.2, z * 1.2), V(1.2, y * 1.2, z * 1.2), .06, m, g); if (y < 0) link(V(x * 1.2, -1.2, z * 1.2), V(x * 1.2, 1.2, z * 1.2), .06, m, g); if (z < 0) link(V(x * 1.2, y * 1.2, -1.2), V(x * 1.2, y * 1.2, 1.2), .06, m, g); }))); add(g, G.ball(.7, 36), M.tint('#7cc7ff', .05, .2)); },
  lezard(g) { charge(g, 'lezard', { mat: () => std('#b5573a', .5, .1), r: [.75, 0, 0] }); },
  trefle(g, c) { for (let i = 0; i < 4; i++) { const s = sub(g); s.rotation.z = i * TAU / 4 + .78; for (const k of [-1, 1]) add(s, G.ball(.62, 28), M.tint(c, .5), [k * .38, 1.15, 0], [0, 0, 0], [1, 1, .3]); add(s, G.cone(.72, 1.2, 24), M.tint(c, .5), [0, .5, 0], [Math.PI, 0, 0], [1, 1, .3]); } add(g, tube([V(), V(.2, -1, 0), V(.8, -2.2, .2)], .09), M.tint(c, .5)); },
  // Galerie 2046
  astronaute(g) { charge(g, 'astronaute', { r: [0, .4, 0] }); },
  labo(g, c) { const L = (p) => new THREE.LatheGeometry(new THREE.SplineCurve(p.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(60), 72); add(g, L([[0, -2], [1.35, -2], [1.5, -1.85], [1.3, -1.2], [.45, .7], [.42, 1.5], [.5, 1.62]]), M.glass()); add(g, L([[0, -1.9], [1.28, -1.9], [1.38, -1.8], [1.16, -1.1], [.86, -.45], [0, -.45]]), M.tint(c)); add(g, G.torus(.48, .05), M.brass(), [0, 1.62, 0], [Math.PI / 2, 0, 0]); for (let i = 0; i < 9; i++) { const b = add(g, G.ball(.05 + (i % 3) * .035), M.glass(c), [Math.sin(i * 2.4) * .5, -1.5 + i * .13, Math.cos(i * 2.4) * .5]); b.userData.pulse = .15; b.userData.ph = i; } },
  oeuf(g, c) { add(g, G.ball(1.75, 60), M.glass('#f4dcc8')); for (const v of fibo(14)) add(g, G.ball(.46, 30), M.chair('#d08a76'), v.clone().multiplyScalar(.68).toArray()); add(g, G.ball(.5), M.chair('#d08a76')); add(g, G.torus(2.05, .025, 110), M.brass(), [0, 0, 0], [1.3, .2, 0]); },
  manette(g, c) { charge(g, 'manette', { t: 3, p: [0, -1, .5], r: [.5, .4, 0] }); const p = sub(g, [0, .9, 0]); p.scale.setScalar(.62); B.proteine(p, c); },
  bacterie(g, c) { charge(g, 'microscope', { t: 4.2, r: [0, .6, 0] }); },
  noyau(g, c) { B.higgs(g, c); },
  lunettes(g) { charge(g, 'lunettes', { r: [.15, -.5, 0] }); },
  horloge(g) { charge(g, 'montre', { r: [.2, .3, 0] }); },
  parole(g, c) { for (let i = 0; i < 25; i++) { const h = .2 + 2.6 * Math.exp(-(((i - 12) / 6) ** 2)) * (.45 + .55 * Math.abs(Math.sin(i * 1.9))); const m = add(g, G.cap(.06, h), glow(c, 1.1), [(i - 12) * .2, 0, 0]); m.userData.pulseY = .25; m.userData.ph = i * .6; } add(g, G.torus(2.7, .03, 100), M.brass()); },
  temple(g, c) { for (let i = 0; i < 4; i++) add(g, G.box(5 - i * .3, .16, 3 - i * .3), M.ivory(), [0, -1.6 + i * .16, 0]); for (let i = 0; i < 6; i++) for (const z of [-1, 1]) add(g, G.cyl(.17, .2, 1.9, 20), M.ivory(), [-1.7 + i * .68, 0, z * .85]); add(g, G.box(4, .22, 2.3), M.ivory(), [0, 1.05, 0]); const s = new THREE.Shape([new THREE.Vector2(-2.05, 0), new THREE.Vector2(2.05, 0), new THREE.Vector2(0, .95)]); add(g, new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: false }), M.ivory(), [0, 1.16, -1.1]); add(g, G.ball(.4, 28), glow(c, 2), [0, -.2, 0]).userData.pulse = .1; },
};
function rr(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function star(r, n = 5) { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n + Math.PI / 2, k = i % 2 ? r * (n === 4 ? .28 : .42) : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); } return new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false }); }
function leaf() { const s = new THREE.Shape(); s.moveTo(0, -1); s.quadraticCurveTo(.55, 0, 0, 1); s.quadraticCurveTo(-.55, 0, 0, -1); return new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }); }

// Du plus précis au plus général : la première règle qui correspond l'emporte.
const REGLES = [
  ['sante-cellules-souches', 'cellule'], ['sante-vaccin-contre-le-pap', 'virus'], ['sante-les-ciseaux', 'ciseaux'], ['sante-guerir', 'gelule'], ['sante-vaccin-contre-ebola', 'flacon'],
  ['sante-immuno', 'greffon'], ['sante-les-vaccins-a-arn', 'arn'], ['sante-alphafold', 'proteine'], ['sante-l-afrique', 'flacon'], ['sante-premiers-vaccins', 'seringue'], ['sante-le-pont', 'pont'],
  ['sante-premiere-therapie', 'helix'], ['sante-greffe', 'rein'], ['sante-une-injection', 'seringue'],
  ['espace-le-telescope-kepler', 'exoplanetes'], ['espace-curiosity', 'rover'], ['espace-rosetta', 'comete'], ['espace-new', 'pluton'], ['espace-la-fusee', 'fusee'], ['espace-premier-att', 'lune'],
  ['espace-la-premiere', 'trounoir'], ['espace-ingenuity', 'helico'], ['espace-le-telescope-spatial', 'jwst'], ['espace-dart', 'asteroide'], ['espace-chandra', 'lune'], ['espace-artemis', 'artemis'],
  ['physique-l-homme', 'os'], ['physique-le-boson', 'higgs'], ['physique-les-ondes', 'ondes'], ['physique-les-plus', 'crane'], ['physique-le-kilo', 'kilo'], ['physique-les-ord', 'quantique'], ['physique-fusion', 'tokamak'],
  ['numerique-le-smart', 'telephone'], ['numerique-bitcoin', 'blocs'], ['numerique-rasp', 'carte'], ['numerique-la-rev', 'neurones'], ['numerique-let', 'cadenas'], ['numerique-alphago', 'go'], ['numerique-l-arch', 'attention'], ['numerique-le-rgpd', 'bouclier'], ['numerique-l-ia', 'bulle'],
  ['climat-les-cell', 'cristal'], ['climat-le-solaire', 'panneau'], ['climat-l-accord', 'accord'], ['climat-sauver', 'ozone'], ['climat-les-batt', 'batterie'], ['climat-une-enz', 'bouteille'], ['climat-le-premier', 'eolienne'], ['climat-les-renou', 'mix'],
  ['biodiversite-le-panda', 'bambou'], ['biodiversite-objectif', 'feuille'], ['biodiversite-le-traite', 'banc'], ['biodiversite-le-retour', 'patte'], ['biodiversite-premiere', 'rhino'],
  ['societe-convention', 'roue'], ['societe-m-pesa', 'touches'], ['societe-les-normes', 'acces'], ['societe-l-edu', 'livre'], ['societe-malala', 'plume'], ['societe-be-my', 'oeil'], ['societe-la-mal', 'goutte'],
  ['inventeurs-une', 'lampe'], ['inventeurs-les', 'lions'], ['inventeurs-the', 'barrage'], ['inventeurs-le-micro', 'microscope'], ['inventeurs-un-det', 'goutte'], ['inventeurs-aim', 'aimant'], ['inventeurs-le-conc', 'ampoule'],
  ['hasards-le-graph', 'graphene'], ['hasards-des-j', 'manette'], ['hasards-une-b', 'bacterie'], ['hasards-les-ch', 'chenille'], ['hasards-boire', 'cage'], ['hasards-un-anti', 'labo'], ['hasards-le-lez', 'lezard'],
  ['f2027', 'virus'], ['f2028', 'astronaute'], ['f2029', 'apophis'], ['f2030', 'seringue'], ['f2031', 'lunettes'], ['f2032', 'arbre'], ['f2033', 'cellule'], ['f2034', 'tokamak'], ['f2035', 'ronde'], ['f2036', 'bouteille'],
  ['f2037', 'biosignature'], ['f2038', 'horloge'], ['f2039', 'mars'], ['f2040', 'ozone'], ['f2041', 'parole'], ['f2042', 'rein'], ['f2043', 'flacon'], ['f2044', 'cage'], ['f2045', 'tokamak'], ['f2046', 'temple'],
  ['sante', 'helix'], ['espace', 'fusee'], ['physique', 'higgs'], ['numerique', 'neurones'], ['climat', 'panneau'], ['biodiversite', 'patte'], ['societe', 'ronde'], ['inventeurs', 'ampoule'], ['hasards', 'trefle'],
];

// Souvenirs du futur : hologramme qui se désagrège quand la netteté baisse.
function holo(c, net) {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(c) }, net, t: holo.t }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vP,vN,vV; uniform float net,t; ${NOISE}
void main(){ vec4 p=vec4(position,1.); vec3 n=normal;
#ifdef USE_INSTANCING
 p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
#endif
 vec4 w=modelMatrix*p; vP=w.xyz; vN=normalize(mat3(modelMatrix)*n);
 float f=1.-net; w.xyz+=(h33(floor(w.xyz*5.))-.5)*f*f*1.1*sin(t*.8+w.y*3.);
 vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vP,vN,vV; uniform vec3 c; uniform float net,t; ${NOISE}
void main(){ float n=fbm(vP*2.6+vec3(0.,t*.12,0.),4); if(n>net*.75+.1) discard;
 float f=pow(clamp(1.-abs(dot(normalize(vN),vV)),0.,1.),1.6), s=.72+.28*sin(vP.y*34.-t*3.); float edge=smoothstep(.07,0.,net*.75+.1-n)*step(net,.98);
 gl_FragColor=vec4(c*(.09+f*.62)*s+vec3(1.,.95,.85)*edge*.7, 1.); }`,
  });
}
holo.t = { value: 0 };
export const holoTime = holo.t;

// Fourni par le couloir : prépare les programmes d'un objet sans figer l'image.
let preparer = async () => {}; export const surPreparation = (f) => { preparer = f; };
export function build(item, couleur) {
  const inner = new THREE.Group(), attente = [];
  const nom = REGLES.find(([p]) => item.id.startsWith(p))?.[1] ?? 'helix';
  B[nom](inner, couleur); inner.traverse((o) => { if (o.userData.attente) attente.push(...o.userData.attente); });
  const root = new THREE.Group(), spin = new THREE.Group(), net = { value: 1 }, anim = []; spin.add(inner); root.add(spin);
  let hm = null, hd = null; const vus = new Set();
  const poser = () => {
    inner.position.set(0, 0, 0); inner.scale.setScalar(1); const pp = inner.parent; pp.remove(inner); inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inner), size = box.getSize(V()), mid = box.getCenter(V()); pp.add(inner);
    if (box.isEmpty()) return; const k = (inner.userData.k ?? 1) * 4.2 / Math.max(size.y, size.x * .86, size.z * .7); inner.position.copy(mid).multiplyScalar(-k); inner.scale.setScalar(k);
  };
  const habiller = () => inner.traverse((o) => {
    if (vus.has(o)) return; vus.add(o); if (o.isMesh && !item.statut.startsWith('a') && o.material.map && !o.material.transparent) o.material.side = THREE.DoubleSide;
    if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (item.statut === 'anticipation') { o.material = hm ||= holo(couleur, net); o.castShadow = false; if (!hd) { hd = hm.clone(); hd.uniforms = hm.uniforms; hd.colorWrite = false; hd.depthWrite = true; hd.blending = THREE.NoBlending; } const z = o.isInstancedMesh ? null : new THREE.Mesh(o.geometry, hd); if (z) { z.renderOrder = 6; vus.add(z); o.add(z); } else o.material.depthWrite = false; } }
    const u = o.userData;
    if (u.spin) anim.push((t, dt) => { o.rotation.y += u.spin * dt; });
    if (u.spinZ) anim.push((t, dt) => { o.rotation.z += u.spinZ * dt; });
    if (u.pulse) { const s = o.scale.clone(); anim.push((t) => { o.scale.copy(s).multiplyScalar(1 + u.pulse * Math.sin(t * 2.4 + (u.ph || 0))); }); }
    if (u.pulseY) anim.push((t) => { o.scale.y = 1 + u.pulseY * Math.sin(t * 4 + u.ph); });
    if (u.wave) { const a = o.geometry.attributes.position; anim.push((t) => { for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), r = Math.hypot(x, z); a.setY(i, u.wave === 1 ? .34 * Math.sin(r * 4.2 - t * 4 + Math.atan2(z, x) * 2) / (.6 + r * .5) : .12 * Math.sin(x * 2 + t * 1.4) + .08 * Math.cos(z * 3 + t) + .03 * Math.sin(x * 9 + z * 7 + t * 2)); } a.needsUpdate = true; o.geometry.computeVertexNormals(); }); }
  });
  let arrive = attente.length ? 0 : 1, pret = !attente.length; poser(); habiller();
  if (attente.length) { inner.visible = false; Promise.all(attente).then(async () => { poser(); habiller(); inner.visible = true; spin.visible = false; await preparer(inner); spin.visible = true; pret = true; }); }
  return { root, spin, net, update: (t, dt, calm) => { if (pret && arrive < 1) { arrive = Math.min(1, arrive + dt * 1.6); spin.scale.setScalar(.6 + .4 * (1 - (1 - arrive) ** 3)); } spin.rotation.y += dt * (calm ? 0 : .18); if (!calm) anim.forEach((f) => f(t, dt)); } };
}
