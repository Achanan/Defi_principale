// Les commandes sont des objets 3D. Chaque <i data-forme="…"> du document reçoit un petit canevas ; un seul
// moteur caché dessine toutes les sculptures dans une planche, recopiée ensuite. Le vrai bouton HTML reste accessible.
import * as THREE from 'three';
import { mat, environnement } from '../world/matieres.js';
import { Roue } from './roue.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const me = (g, geo, m, p = [0, 0, 0], r = [0, 0, 0], s = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); g.add(o); return o; };
const tore = (r, t, n = 90) => new THREE.TorusGeometry(r, t, 18, n), boule = (r) => new THREE.SphereGeometry(r, 40, 28), caps = (r, l) => new THREE.CapsuleGeometry(r, l, 10, 24), cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 48);
const tour = (pts, n = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const extr = (pts, d = .2, b = .07) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 5 }); g.translate(0, 0, -d / 2); return g; };
const cryst = () => new THREE.MeshPhysicalMaterial({ color: '#f4e6cf', roughness: .04, metalness: 0, transparent: true, opacity: .2, clearcoat: 1, depthWrite: false });

let acc = new THREE.Color('#f3b077');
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
  aide(g, m) {
    const or = m.or(), f = feu(1.2); me(g, tore(.98, .05), or); me(g, new THREE.TorusGeometry(.3, .1, 16, 48, Math.PI * 1.35), m.porcelaine(), [0, .3, 0], [0, 0, -Math.PI * .36]); me(g, caps(.1, .2), m.porcelaine(), [.02, -.18, 0]); const p = me(g, boule(.13), f, [.02, -.56, 0]);
    return (s, t) => { g.userData.y = Math.sin(t * .8) * .3 + s.h * .5; p.position.y = -.56 + Math.abs(Math.sin(t * 3)) * .12 * s.h; teindre(f, 1.2 + s.h); };
  },
  croix(g, m) { const ti = m.titane(), or = m.or(), h = new THREE.Group(); g.add(h); for (const k of [1, -1]) { me(h, caps(.1, 1.35), ti, [0, 0, 0], [0, 0, k * Math.PI / 4]); } me(h, boule(.17), or); let a = 0; return (s, t, dt) => { a += ((s.h ? Math.PI / 2 : 0) - a) * K(dt); h.rotation.z = a; }; },
  lecture(g, m) { const or = m.or(), a = me(g, extr([[-.42, .68], [.72, 0], [-.42, -.68]], .26, .1), or), b = new THREE.Group(); for (const k of [-.3, .3]) me(b, caps(.15, .95), or, [k, 0, 0]); g.add(b); return (s, t) => { a.visible = !s.on; b.visible = s.on; g.userData.y = s.on ? 0 : Math.sin(t * 1.1) * .35 + s.h * .5; b.children.forEach((c, i) => { c.scale.y = s.on ? 1 + Math.sin(t * 7 + i * 2) * .16 : 1; }); }; },
  globe(g, m) { const ac = m.acier(), o = new THREE.Group(); g.add(o); for (let i = 0; i < 4; i++) me(o, tore(.85, .028), ac, [0, 0, 0], [0, i * Math.PI / 4, 0]); for (const y of [-.45, 0, .45]) me(o, tore(Math.sqrt(.7225 - y * y), .028), ac, [0, y, 0], [Math.PI / 2, 0, 0]); me(o, boule(.62), m.obsidienne()); o.rotation.z = .3; let p = 0; return (s, t, dt) => { p += dt * (.5 + s.h * 3); o.rotation.y = p; }; },
  orbite(g, m) { const or = m.or(), o = new THREE.Group(); o.rotation.x = 1.15; g.add(o); me(o, tore(.92, .07), m.titane()); for (let i = 0; i < 36; i++) me(o, new THREE.BoxGeometry(.02, i % 3 ? .06 : .12, .06), or, [Math.cos(i / 36 * TAU) * .92, Math.sin(i / 36 * TAU) * .92, .07], [0, 0, i / 36 * TAU + Math.PI / 2]); me(g, boule(.36), new THREE.MeshBasicMaterial({ color: '#000' })); const f = feu(1.5); me(g, tore(.37, .025), f); return (s, t, dt) => { o.rotation.z += dt * (.25 + s.h * 2); teindre(f, 1.3 + s.h); }; },
  bille(g, m) { const e = m.obsidienne(), b = me(g, boule(.62), e), f = feu(1.2), a = me(g, tore(.82, .05), f); return (s, t) => { b.scale.setScalar(s.faux ? .5 : 1 + s.h * .12); a.rotation.set(s.h * 1.1, t * .8 * s.h, 0); teindre(f, s.faux ? .15 : .8 + s.h * 1.4); }; },
  gemme(g, m) { const f = feu(1.1), o = me(g, new THREE.OctahedronGeometry(.8), new THREE.MeshPhysicalMaterial({ color: '#fff', metalness: 1, roughness: .16, flatShading: true, emissive: '#2e2a25' })); o.scale.y = 1.25; const c = me(g, new THREE.OctahedronGeometry(.3), f); return (s, t) => { o.rotation.y = t * (.5 + s.h * 2); c.visible = s.on; o.material.color.copy(acc).lerp(new THREE.Color('#fff'), s.on || s.h ? 0 : .6); }; },
  etoile(g, m) { const o = me(g, extr(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU, r = i % 2 ? .3 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; }), .12, .06), m.or()); return (s, t) => { o.rotation.set(0, t * .7, t * .2 + s.h); }; },
  levier(g, m) { const c = me(g, caps(.42, 1), m.obsidienne(), [0, 0, -.2], [0, 0, Math.PI / 2], [1, 1, .6]); me(g, caps(.46, 1), m.titane(), [0, 0, -.32], [0, 0, Math.PI / 2], [1, 1, .5]); const f = feu(1), l = me(g, caps(.04, 1), f, [0, 0, .08], [0, 0, Math.PI / 2]), b = me(g, boule(.36), m.or(), [0, 0, .2]); let x = 0; void c; return (s, t, dt) => { x += ((s.on ? .5 : -.5) - x) * K(dt, 12); b.position.x = x; b.rotation.z = -x * 2; l.visible = s.on; teindre(f, 1.2); b.scale.setScalar(1 + s.h * .12); }; },
  glissiere(g, m) { g.userData.libre = true; const t0 = me(g, cyl(.5, .5, 1), m.titane(), [0, 0, 0], [0, 0, Math.PI / 2]), b = me(g, boule(.5), m.or()), f = feu(1), l = me(g, cyl(.5, .5, 1), f, [0, 0, 0], [0, 0, Math.PI / 2]); let q = 0; return (s, t, dt, r) => { q += (s.v - q) * K(dt, 14); const w = r.width - 22; t0.scale.set(5, w, 5); b.scale.setScalar(20 + s.h * 4); b.position.set((q - .5) * w, 0, 16); l.scale.set(3, Math.max(1, q * w), 3); l.position.set((q - 1) * w / 2, 0, 8); teindre(f, 1); }; },
};

const PLANCHE = 1024;
// Firefox recopie chaque image par le processeur, ce qui bloque toute la page : les icônes n'y bougent qu'au survol.
const SOBRE = /firefox/i.test(navigator.userAgent);
export class Formes {
  constructor() {
    const c = (this.c = document.createElement('canvas')), r = (this.r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, premultipliedAlpha: true })); r.setPixelRatio(1); r.setSize(PLANCHE, PLANCHE / 2, false); r.setClearColor(0, 0); r.debug.checkShaderErrors = import.meta.env.DEV; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; r.autoClear = false;
    this.scene = new THREE.Scene(); this.scene.environment = environnement(r, null); this.scene.environmentIntensity = 1.5; this.scene.add(new THREE.HemisphereLight('#fff2e0', '#3a332a', 1.6)); const d = new THREE.DirectionalLight('#fff4e2', 2.6); d.position.set(-260, 420, 900); const d2 = new THREE.DirectionalLight('#ffe9cf', 1.6); d2.position.set(400, -60, 800); this.scene.add(d2, d);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000); this.m = new Map(); this.sale = true; this.calme = false; this._t = 0; this._acc = '';
    const M = {}; for (const k of ['or', 'titane', 'acier', 'obsidienne', 'porcelaine']) { let x; M[k] = () => (x ||= mat[k]()); } M.titane().color.set('#cbc5bb'); M.titane().roughness = .3; M.titane().emissive.set('#2a2723'); M.or().emissive.set('#3d2409'); M.acier().emissive.set('#272420'); M.or().color.set('#f0bb6c'); this.mats = M;
    this.vue = new IntersectionObserver((l) => { for (const e of l) { const f = this.m.get(e.target); if (f) { f.vu = e.isIntersecting; if (f.vu) f.sale = true; } } }, { rootMargin: '40px' });
    new MutationObserver((l) => { if (l.some((x) => [...x.addedNodes, ...x.removedNodes].some((n) => n.nodeType === 1 && (n.matches('i[data-forme]') || n.querySelector?.('i[data-forme]'))))) this.sale = true; }).observe(document.body, { childList: true, subtree: true });
    addEventListener('resize', () => { for (const f of this.m.values()) f.sale = true; });
    document.documentElement.dataset.formes = 1;
  }

  ajouterRoue(el) { return (this.roue = new Roue(el)); }
  couleur(c) { acc.lerp(c, .12); }

  trier() {
    this.sale = false; const vus = new Set(document.querySelectorAll('i[data-forme]'));
    for (const [el, f] of this.m) if (!vus.has(el)) { this.vue.unobserve(el); this.scene.remove(f.g); const gardes = new Set(Object.values(this.mats).map((x) => x())); f.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (!gardes.has(o.material)) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); } }); this.m.delete(el); }
    for (const el of vus) if (!this.m.has(el)) {
      const g = new THREE.Group(), i = new THREE.Group(); g.add(i); const up = F[el.dataset.forme]?.(i, this.mats); if (!up) continue; g.visible = false; this.scene.add(g); const pr = { ok: false }; this.r.compileAsync(g, this.cam, this.scene).catch(() => {}).then(() => { pr.ok = true; });
      const cv = document.createElement('canvas'); el.replaceChildren(cv);
      this.m.set(el, { pr, g, i, up, cv, x: cv.getContext('2d'), h: 0, p: 0, rx: 0, ry: 0, a: 0, vu: false, sale: true, sig: '', hote: el.closest('button,a,label') ?? el.parentElement, champ: el.closest('label')?.querySelector('input') ?? null }); this.vue.observe(el);
    }
  }

  frame(t, dt) {
    if (this.sale) this.trier();
    this.roue?.dessiner(dt, this.calme);
    // Au repos, 20 images par seconde suffisent ; une icône touchée suit l'écran.
    const tic = t - this._t > .05; if (tic) { this._dt = t - this._t; this._t = t; }
    const teinte = acc.getHexString(), L = [], change = teinte !== this._acc; if (tic) this._acc = teinte;
    for (const [el, f] of this.m) {
      if (!f.vu || !f.pr.ok) { f.a = 0; continue; }
      const H = f.hote, anime = f.a < 1 || f.h > .01 || f.p > .01; if (!tic && !anime) continue;
      const sur = !H.disabled && (H.matches(':hover,:focus-visible') || !!f.champ?.matches(':focus-visible')), pr = H.matches(':active') && !H.disabled;
      const s = { h: f.h, on: f.champ?.type === 'checkbox' ? f.champ.checked : (H.getAttribute('aria-pressed') ?? H.getAttribute('aria-expanded') ?? H.getAttribute('aria-current')) === 'true' || H.dataset.on === '1', faux: H.classList.contains('faux'), v: f.champ ? (+(f.champ.dataset.v ?? f.champ.value) - f.champ.min) / (f.champ.max - f.champ.min) : 0 };
      const sig = `${s.on}${s.faux}${s.v}${H.disabled}`; if (sig !== f.sig) { f.sig = sig; f.sale = true; f.vif = t + .8; }
      if ((this.calme || SOBRE) && !f.sale && !anime && !sur && !change && !(t < f.vif)) continue;
      const w = el.clientWidth, h = el.clientHeight; if (w < 3 || h < 3) continue;
      const pas = anime || t < f.vif ? (f._t ? Math.min(.1, t - f._t) : dt) : Math.min(.1, this._dt); f._t = t; f.sale = false;
      f.a = Math.min(1, f.a + pas * 2.6); f.h += ((sur ? 1 : 0) - f.h) * K(pas, 8); f.p += ((pr ? 1 : 0) - f.p) * K(pas, 20); s.h = f.h;
      const u = f.i.userData, e = 1 - (1 - f.a) ** 3;
      if (u.libre) f.g.scale.set(e, 1, 1);
      else { f.g.rotation.set(.12, (u.y ?? 0) + (1 - e) * 2.4, u.z ?? 0); f.g.scale.setScalar((Math.min(w, h) / 2) * .84 * e * (1 + f.h * .1 - f.p * .16) * (H.disabled ? .72 : 1)); }
      f.up(s, this.calme ? 0 : t, pas, { width: w, height: h }); L.push([f, w, h]);
    }
    if (!L.length) return;
    const k = Math.min(devicePixelRatio || 1, 2), r = this.r, HP = PLANCHE / 2; let x = 0, y = 0, rang = 0, lot = [];
    const copier = () => { for (const [f, px, py, w, h] of lot) { if (f.cv.width !== w || f.cv.height !== h) { f.cv.width = w; f.cv.height = h; } f.x.globalCompositeOperation = 'copy'; f.x.drawImage(this.c, px, HP - py - h, w, h, 0, 0, w, h); } lot = []; };
    r.setScissorTest(false); r.clear(); r.setScissorTest(true);
    for (const [f, w, h] of L) {
      const W = Math.min(PLANCHE, Math.round(w * k)), Hh = Math.min(HP, Math.round(h * k));
      if (x + W > PLANCHE) { x = 0; y += rang; rang = 0; } if (y + Hh > HP) { copier(); r.setScissorTest(false); r.clear(); r.setScissorTest(true); x = y = rang = 0; }
      const c = this.cam; c.left = -w / 2; c.right = w / 2; c.top = h / 2; c.bottom = -h / 2; c.updateProjectionMatrix();
      r.setViewport(x, y, W, Hh); r.setScissor(x, y, W, Hh); f.g.visible = true; r.render(this.scene, c); f.g.visible = false;
      lot.push([f, x, y, W, Hh]); x += W; rang = Math.max(rang, Hh);
    }
    copier();
  }
}
