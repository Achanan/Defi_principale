// Les commandes sont des objets 3D. Chaque <i data-forme="…"> du document reçoit une sculpture,
// posée exactement sur son emplacement ; le vrai bouton HTML reste dessous, accessible au clavier.
import * as THREE from 'three';
import { mat, environnement } from '../world/matieres.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const me = (g, geo, m, p = [0, 0, 0], r = [0, 0, 0], s = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); g.add(o); return o; };
const tore = (r, t, n = 90) => new THREE.TorusGeometry(r, t, 18, n), boule = (r) => new THREE.SphereGeometry(r, 40, 28), caps = (r, l) => new THREE.CapsuleGeometry(r, l, 10, 24), cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 48);
const tour = (pts, n = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const extr = (pts, d = .2, b = .07) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 5 }); g.translate(0, 0, -d / 2); return g; };
const cryst = () => new THREE.MeshPhysicalMaterial({ color: '#cfe0f4', roughness: .04, metalness: 0, transparent: true, opacity: .2, clearcoat: 1, depthWrite: false });

let acc = new THREE.Color('#f3b077'), comptes = [];
const feu = (k = 1.4) => { const m = new THREE.MeshBasicMaterial({ color: acc }); m.userData.k = k; return m; };
const teindre = (m, k) => m.color.copy(acc).multiplyScalar(k);
const K = (dt, v = 9) => 1 - Math.exp(-dt * v);

const chevron = (d) => (g, m) => {
  const a = me(g, extr([[-.42, .8], [-.1, .8], [.56, 0], [-.1, -.8], [-.42, -.8], [.2, 0]], .2, .06), m.or()), b = me(g, extr([[-.42, .8], [-.1, .8], [.56, 0], [-.1, -.8], [-.42, -.8], [.2, 0]], .05, .02), m.titane(), [-.42, 0, -.16], [0, 0, 0], .72);
  g.userData.base = d < 0 ? Math.PI : 0; a.rotation.y = b.rotation.y = 0; const h = new THREE.Group(); h.add(a, b); h.rotation.z = g.userData.base; g.add(h);
  return (s) => { a.position.x = s.h * .16; b.position.x = -.42 - s.h * .16; };
};

const F = {
  gyro(g, m) {
    const or = m.or(), ti = m.titane(), f = feu(1.5), A = [[1, .05, or], [.8, .042, ti], [.6, .036, or]].map(([r, t, x], i) => { const o = new THREE.Group(); me(o, tore(r, t), x); for (const k of [0, Math.PI]) me(o, cyl(t * 1.5, t * 1.5, .12), x, [Math.cos(k) * (r + .02), Math.sin(k) * (r + .02), 0], [0, 0, Math.PI / 2 + k]); if (i === 0) for (let k = 0; k < 48; k++) me(o, new THREE.BoxGeometry(.012, k % 4 ? .035 : .07, .1), x, [Math.cos(k / 48 * TAU) * .94, Math.sin(k / 48 * TAU) * .94, 0], [0, 0, k / 48 * TAU + Math.PI / 2]); g.add(o); return o; });
    const c = me(g, boule(.2), f); me(g, boule(.33), cryst()); let p = 0, v = .5;
    return (s, t, dt) => { v += ((.5 + s.h * 4.2) - v) * K(dt, 4); p += dt * v; A[0].rotation.set(Math.sin(p * .4) * .25 + .25, p * .35, 0); A[1].rotation.set(p * .6, .5, p * .22); A[2].rotation.set(.6, p * .9, p * .4); teindre(f, 1.1 + s.h * 1.6 + Math.sin(t * 2) * .12); c.scale.setScalar(1 + s.h * .3 + Math.sin(t * 2) * .04); };
  },
  gauche: chevron(-1), droite: chevron(1),
  sablier(g, m) {
    const or = m.or(), h = new THREE.Group(); g.add(h);
    for (const k of [-1, 1]) { me(h, tour([[0, 0], [.56, 0], [.62, .04], [.62, .12], [.5, .17], [0, .17]]), or, [0, k * .78 - (k > 0 ? 0 : .17) + (k > 0 ? 0 : .0), 0]); }
    for (let i = 0; i < 3; i++) me(h, caps(.035, 1.5), or, [Math.cos(i / 3 * TAU + .5) * .5, 0, Math.sin(i / 3 * TAU + .5) * .5]);
    me(h, tour([[.42, -.78], [.44, -.6], [.36, -.3], [.06, -.04], [.06, .04], [.36, .3], [.44, .6], [.42, .78]]), cryst());
    const f = feu(1), bas = me(h, new THREE.ConeGeometry(.38, .42, 40), f, [0, -.56, 0]), haut = me(h, new THREE.ConeGeometry(.28, .34, 40), f, [0, .24, 0], [Math.PI, 0, 0]), fil = me(h, cyl(.012, .012, .6), f, [0, -.2, 0]);
    let a = 0; return (s, t, dt) => { a += ((s.on ? 0 : Math.PI / 2) - a) * K(dt, 6); h.rotation.set(0, t * .4 + s.h, a); fil.visible = s.on; const q = (t * .05) % 1; haut.scale.set(1, s.on ? 1 - q * .7 : .6, 1); bas.scale.set(1, s.on ? .5 + q * .5 : .8, 1); teindre(f, .75 + s.h * .6); };
  },
  diapason(g, m) {
    const ac = m.acier(), B = [-1, 1].map((k) => me(g, caps(.09, .95), ac, [k * .3, .35, 0])); me(g, new THREE.TorusGeometry(.3, .09, 18, 50, Math.PI), ac, [0, -.16, 0], [0, 0, Math.PI]); me(g, caps(.075, .5), ac, [0, -.72, 0]); me(g, boule(.13), m.or(), [0, -1, 0]);
    const O = [0, 1].map(() => { const x = me(g, tore(.5, .018, 80), feu(1.2)); x.material.transparent = true; return x; });
    return (s, t) => { B.forEach((b, i) => { b.position.x = (i ? 1 : -1) * (.3 + (s.on ? Math.sin(t * 60) * .018 : 0)); }); O.forEach((o, i) => { o.visible = s.on; const q = (t * .45 + i * .5) % 1; o.scale.setScalar(.5 + q * 1.5); o.position.y = .4; o.material.opacity = (1 - q) * .8; teindre(o.material, 1.2); }); g.userData.z = s.on ? 0 : .5; };
  },
  boussole(g, m) {
    const or = m.or(); me(g, tour([[0, -.1], [.95, -.1], [1.02, 0], [.98, .1], [.9, .06], [0, .04]], 90), m.obsidienne(), [0, 0, 0], [Math.PI / 2, 0, 0]); me(g, tore(.98, .05), or); me(g, tore(.72, .012), or, [0, 0, .06]);
    for (let i = 0; i < 24; i++) me(g, new THREE.BoxGeometry(.018, i % 6 ? .06 : .14, .03), or, [Math.cos(i / 24 * TAU) * .83, Math.sin(i / 24 * TAU) * .83, .07], [0, 0, i / 24 * TAU + Math.PI / 2]);
    const n = new THREE.Group(); n.position.z = .14; g.add(n); const f = feu(1.3); me(n, extr([[0, .7], [.11, 0], [-.11, 0]], .03, .015), f); me(n, extr([[0, -.7], [-.11, 0], [.11, 0]], .03, .015), m.acier()); me(n, boule(.09), or, [0, 0, .04]);
    let a = .5; return (s, t, dt) => { a += ((s.on ? -Math.PI * .75 : .5 + Math.sin(t * .7) * .12 + s.h * 2.2) - a) * K(dt, 4); n.rotation.z = a; teindre(f, 1.2 + s.h); };
  },
  acces(g, m) {
    const or = m.or(), p = m.porcelaine(); me(g, tore(.98, .06), or); me(g, boule(.16), p, [0, .52, 0]); const br = (a, b, r) => { const d = V(b[0] - a[0], b[1] - a[1]), o = me(g, caps(r, d.length()), p, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0]); o.quaternion.setFromUnitVectors(V(0, 1), d.normalize()); };
    br([-.5, .26], [.5, .26], .07); br([0, .24], [0, -.1], .11); br([0, -.1], [-.28, -.6], .075); br([0, -.1], [.28, -.6], .075); return (s, t) => { g.userData.y = Math.sin(t * .6) * .25 + s.h * .6; };
  },
  croix(g, m) { const ti = m.titane(), or = m.or(), h = new THREE.Group(); g.add(h); for (const k of [1, -1]) { me(h, caps(.1, 1.35), ti, [0, 0, 0], [0, 0, k * Math.PI / 4]); } me(h, boule(.17), or); let a = 0; return (s, t, dt) => { a += ((s.h ? Math.PI / 2 : 0) - a) * K(dt); h.rotation.z = a; }; },
  lecture(g, m) { const or = m.or(), a = me(g, extr([[-.42, .68], [.72, 0], [-.42, -.68]], .26, .1), or), b = new THREE.Group(); for (const k of [-.3, .3]) me(b, caps(.15, .95), or, [k, 0, 0]); g.add(b); return (s, t) => { a.visible = !s.on; b.visible = s.on; g.userData.y = s.on ? 0 : Math.sin(t * 1.1) * .35 + s.h * .5; b.children.forEach((c, i) => { c.scale.y = s.on ? 1 + Math.sin(t * 7 + i * 2) * .16 : 1; }); }; },
  globe(g, m) { const ac = m.acier(), o = new THREE.Group(); g.add(o); for (let i = 0; i < 4; i++) me(o, tore(.85, .028), ac, [0, 0, 0], [0, i * Math.PI / 4, 0]); for (const y of [-.45, 0, .45]) me(o, tore(Math.sqrt(.7225 - y * y), .028), ac, [0, y, 0], [Math.PI / 2, 0, 0]); me(o, boule(.62), m.obsidienne()); o.rotation.z = .3; let p = 0; return (s, t, dt) => { p += dt * (.5 + s.h * 3); o.rotation.y = p; }; },
  orbite(g, m) { const or = m.or(), o = new THREE.Group(); o.rotation.x = 1.15; g.add(o); me(o, tore(.92, .07), m.titane()); for (let i = 0; i < 36; i++) me(o, new THREE.BoxGeometry(.02, i % 3 ? .06 : .12, .06), or, [Math.cos(i / 36 * TAU) * .92, Math.sin(i / 36 * TAU) * .92, .07], [0, 0, i / 36 * TAU + Math.PI / 2]); me(g, boule(.36), new THREE.MeshBasicMaterial({ color: '#000' })); const f = feu(1.5); me(g, tore(.37, .025), f); return (s, t, dt) => { o.rotation.z += dt * (.25 + s.h * 2); teindre(f, 1.3 + s.h); }; },
  bille(g, m) { const e = m.obsidienne(), b = me(g, boule(.62), e), f = feu(1.2), a = me(g, tore(.82, .05), f); return (s, t) => { b.scale.setScalar(s.faux ? .5 : 1 + s.h * .12); a.rotation.set(s.h * 1.1, t * .8 * s.h, 0); teindre(f, s.faux ? .15 : .8 + s.h * 1.4); }; },
  gemme(g, m) { const f = feu(1.1), o = me(g, new THREE.OctahedronGeometry(.8), new THREE.MeshPhysicalMaterial({ color: '#fff', metalness: 1, roughness: .16, flatShading: true, emissive: '#2c2c32' })); o.scale.y = 1.25; const c = me(g, new THREE.OctahedronGeometry(.3), f); return (s, t) => { o.rotation.y = t * (.5 + s.h * 2); c.visible = s.on; o.material.color.copy(acc).lerp(new THREE.Color('#fff'), s.on || s.h ? 0 : .6); }; },
  etoile(g, m) { const o = me(g, extr(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU, r = i % 2 ? .3 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; }), .12, .06), m.or()); return (s, t) => { o.rotation.set(0, t * .7, t * .2 + s.h); }; },
  levier(g, m) { const c = me(g, caps(.42, 1), m.obsidienne(), [0, 0, -.2], [0, 0, Math.PI / 2], [1, 1, .6]); me(g, caps(.46, 1), m.titane(), [0, 0, -.32], [0, 0, Math.PI / 2], [1, 1, .5]); const f = feu(1), l = me(g, caps(.04, 1), f, [0, 0, .08], [0, 0, Math.PI / 2]), b = me(g, boule(.36), m.or(), [0, 0, .2]); let x = 0; void c; return (s, t, dt) => { x += ((s.on ? .5 : -.5) - x) * K(dt, 12); b.position.x = x; b.rotation.z = -x * 2; l.visible = s.on; teindre(f, 1.2); b.scale.setScalar(1 + s.h * .12); }; },
  glissiere(g, m) { g.userData.libre = true; const t0 = me(g, cyl(.5, .5, 1), m.titane(), [0, 0, 0], [0, 0, Math.PI / 2]), b = me(g, boule(.5), m.or()), f = feu(1), l = me(g, cyl(.5, .5, 1), f, [0, 0, 0], [0, 0, Math.PI / 2]); let q = 0; return (s, t, dt, r) => { q += (s.v - q) * K(dt, 14); const w = r.width - 22; t0.scale.set(5, w, 5); b.scale.setScalar(20 + s.h * 4); b.position.set((q - .5) * w, 0, 16); l.scale.set(3, Math.max(1, q * w), 3); l.position.set((q - 1) * w / 2, 0, 8); teindre(f, 1); }; },
  regle(g, m) {
    g.userData.libre = true; const n = 41, geo = new THREE.CapsuleGeometry(.5, 1, 6, 14), I = new THREE.InstancedMesh(geo, new THREE.MeshPhysicalMaterial({ color: '#fff', metalness: 1, roughness: .24 }), n), o = new THREE.Object3D(), c = new THREE.Color(); I.frustumCulled = false; g.add(I); const H = new Float32Array(n);
    const cur = new THREE.Group(); g.add(cur); me(cur, tore(1, .13, 60), m.or()); const f = feu(1.4), p = me(cur, boule(.36), f); void p; const fil = me(g, cyl(.5, .5, 1), m.titane(), [0, 0, 0], [0, 0, Math.PI / 2]); let q = null;
    return (s, t, dt, r) => {
      // La frise défile sous un repère fixe : les années passent, le curseur reste au centre.
      const w = Math.max(60, r.width - 20), base = -r.height / 2 + 7, pas = Math.max(20, w / 12), centre = () => (q ?? s.v) * 40;
      fil.scale.set(2.2, w, 2.2); fil.position.y = base; if (q === null) q = s.v; q += (s.v - q) * K(dt, 14); const mx = s.mx === null ? null : s.mx - r.left - r.width / 2;
      for (let i = 0; i < n; i++) {
        const d = i - centre(), dedans = Math.abs(d) < 7.2, x = d * pas;
        const prox = !dedans || mx === null ? 0 : Math.exp(-(((x - mx) / 34) ** 2)), ici = Math.exp(-(d * d) / 1.1);
        const h = dedans ? 4 + (comptes[i] || 0) * 3.8 + prox * 10 + ici * 6 : 0;
        H[i] += (h - H[i]) * K(dt, 12);
        o.position.set(x, base + 3 + H[i] / 2, 0);
        o.scale.set(dedans ? 3.6 + prox * 1.3 : 0, Math.max(.01, H[i] - 3.6), dedans ? 3.6 + prox : 0);
        o.updateMatrix(); I.setMatrixAt(i, o.matrix);
        c.set(i <= 20 ? '#d9a35c' : '#a9c6e6').lerp(acc, ici * .8).multiplyScalar((.9 + prox * .7 + ici * .8) * (dedans ? 1 : 0));
        I.setColorAt(i, c);
      }
      I.instanceMatrix.needsUpdate = true; I.instanceColor.needsUpdate = true; cur.position.set(0, base, 10); cur.scale.setScalar(9.5 + s.h * 1.5); cur.rotation.y = t * .8; teindre(f, 1.6);
    };
  },
};

export class Formes {
  constructor(canvas) {
    this.c = canvas; const r = (this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true })); r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; r.autoClear = false;
    this.scene = new THREE.Scene(); this.scene.environment = environnement(r, null); this.scene.environmentIntensity = 1.5; this.scene.add(new THREE.HemisphereLight('#fff2e0', '#3a4460', 1.6)); const d = new THREE.DirectionalLight('#fff4e2', 2.6); d.position.set(-260, 420, 900); const d2 = new THREE.DirectionalLight('#cfe0ff', 1.6); d2.position.set(400, -60, 800); this.scene.add(d2); this.scene.add(d);
    this.cam = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 2000); this.m = new Map(); this.mx = this.my = null; this.sale = true; this.calme = false; this._dernierT = 0;
    const M = {}; for (const k of ['or', 'titane', 'acier', 'obsidienne', 'porcelaine']) { let x; M[k] = () => (x ||= mat[k]()); } M.titane().color.set('#c4c8d0'); M.titane().roughness = .3; M.titane().emissive.set('#26282e'); M.or().emissive.set('#3d2409'); M.acier().emissive.set('#22252b'); M.or().color.set('#f0bb6c'); this.mats = M;
    addEventListener('pointermove', (e) => { this.mx = e.clientX; this.my = e.clientY; }, { passive: true }); new MutationObserver(() => { this.sale = true; }).observe(document.body, { childList: true, subtree: true });
    addEventListener('resize', () => this.taille()); this.taille(); this.devant(); document.documentElement.dataset.formes = 1;
  }

  devant() { try { if (this.c.matches(':popover-open')) this.c.hidePopover(); this.c.showPopover(); } catch { /* navigateur sans popover : le canevas reste en position fixe */ } }
  taille() { this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); this.r.setSize(innerWidth, innerHeight, false); this.cam.right = innerWidth; this.cam.bottom = -innerHeight; this.cam.updateProjectionMatrix(); }
  couleur(c) { acc.lerp(c, .12); }
  comptes(l) { comptes = l; }

  trier() {
    this.sale = false; const vus = new Set(document.querySelectorAll('i[data-forme]'));
    for (const [el, f] of this.m) if (!vus.has(el)) { this.scene.remove(f.g); const gardes = new Set(Object.values(this.mats).map((x) => x())); f.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (!gardes.has(o.material)) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); } }); this.m.delete(el); }
    for (const el of vus) if (!this.m.has(el)) { const g = new THREE.Group(), i = new THREE.Group(); g.add(i); const up = F[el.dataset.forme]?.(i, this.mats); if (!up) continue; this.scene.add(g); this.m.set(el, { g, i, up, h: 0, p: 0, rx: 0, ry: 0, a: 0, hote: el.closest('button,a,label') ?? el.parentElement, champ: el.closest('label,.regle')?.querySelector('input') ?? null, clip: el.closest('[data-clip]') }); }
  }

  frame(t, dt) {
    // Le calque des commandes 3D vit à 30 images/s : invisible à l'œil, deux fois moins coûteux.
    const ecoule = t - this._dernierT; if (ecoule < 1 / 30 - .002) return;
    this._dernierT = t; const pas = Math.min(.1, ecoule);
    if (this.sale) this.trier(); this.r.setScissorTest(false); this.r.clear(); const G = new Map(); let n = 0; const dlg = document.querySelector('dialog[open]'), couvre = document.body.dataset.cartel === '1' && (innerWidth <= 860 || document.body.classList.contains('texte'));
    for (const [el, f] of this.m) {
      const r = el.getBoundingClientRect(), ok = r.width > 2 && r.bottom > 0 && r.top < innerHeight && (el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true) && !f.hote.closest('[inert]') && !(dlg && !dlg.contains(el)) && !(couvre && f.hote.closest('#pied,#plan')); f.g.visible = false; if (!ok) { f.a = 0; continue; } n++;
      f.a = Math.min(1, f.a + pas * 2.4); const H = f.hote, sur = !H.disabled && (H.matches(':hover,:focus-visible') || !!f.champ?.matches(':focus-visible')), pr = H.matches(':active') && !H.disabled; f.h += ((sur ? 1 : 0) - f.h) * K(pas, 8); f.p += ((pr ? 1 : 0) - f.p) * K(pas, 20);
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, u = f.i.userData, s = { h: f.h, on: f.champ?.type === 'checkbox' ? f.champ.checked : (H.getAttribute('aria-pressed') ?? H.getAttribute('aria-expanded') ?? H.getAttribute('aria-current')) === 'true' || H.dataset.on === '1', faux: H.classList.contains('faux'), v: f.champ ? (+(f.champ.dataset.v ?? f.champ.value) - f.champ.min) / (f.champ.max - f.champ.min) : 0, mx: sur && f.champ ? this.mx : null };
      f.g.position.set(cx, -cy, 0);
      const e = 1 - (1 - f.a) ** 3;
      if (u.libre) { f.g.scale.set(e, 1, 1); } else {
        const dx = this.mx === null ? 0 : THREE.MathUtils.clamp((this.mx - cx) / 420, -1, 1), dy = this.my === null ? 0 : THREE.MathUtils.clamp((this.my - cy) / 420, -1, 1); f.rx += (dy * .55 - f.rx) * K(pas, 5); f.ry += (dx * .65 - f.ry) * K(pas, 5);
        f.g.rotation.set(f.rx + .12, f.ry + (u.y ?? 0) + (1 - e) * 2.4, u.z ?? 0); f.g.scale.setScalar((Math.min(r.width, r.height) / 2) * .84 * e * (1 + f.h * .1 - f.p * .16) * (H.disabled ? .72 : 1));
      }
      f.up(s, this.calme ? 0 : t, pas, r); (G.get(f.clip) ?? G.set(f.clip, []).get(f.clip)).push(f);
    }
    if (!n) return;
    for (const [clip, L] of G) { L.forEach((f) => { f.g.visible = true; }); if (clip) { const c = clip.getBoundingClientRect(); this.r.setScissorTest(true); this.r.setScissor(c.left, innerHeight - c.bottom, c.width, c.height); } else this.r.setScissorTest(false); this.r.render(this.scene, this.cam); L.forEach((f) => { f.g.visible = false; }); }
  }
}
