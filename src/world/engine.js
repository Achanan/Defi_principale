import * as THREE from 'three';
import { DialScene } from './dial.js';
import { Corridor } from './corridor.js';
import { Tunnel } from './tunnel.js';
import { Cinema } from './cinema.js';
import { environnement, pret, reglerMatieres, texture } from './matieres.js';
import { aCuire, cuisine } from './models.js';

const CARTES = ['mars', 'jupiter', 'saturn', 'venus_atmosphere', 'moon', 'mercury'];

// Quatre paliers de détail. La résolution, elle, varie en continu (voir « adapt »).
const Q = [
  { msaa: 4, dof: true, taps: 28, ombres: true, riche: true, trans: .6, toile: 4.2e6, dpr: 2 },
  { msaa: 4, dof: true, taps: 18, ombres: true, riche: true, trans: .45, toile: 2.9e6, dpr: 2 },
  { msaa: 2, dof: true, taps: 12, ombres: true, riche: true, trans: .3, toile: 2.2e6, dpr: 2 },
  { msaa: 2, dof: true, taps: 8, ombres: false, riche: false, trans: .25, toile: 1.3e6, dpr: 1.5 },
];
// Sous Firefox, descendre plus bas rend l'image floue sans la rendre plus fluide (mesuré).
const FIREFOX = /firefox/i.test(navigator.userAgent), BAS = FIREFOX ? .6 : .5;
const CLE = 'musee-image-5', memoire = () => { try { return JSON.parse(localStorage.getItem(CLE)) ?? {}; } catch { return {}; } };

// Départ : selon la carte graphique. L'image monte ou descend ensuite pour tenir 60 images par seconde.
function qualiteAuto(r) {
  const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), nom = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  const petit = matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches;
  if (/swiftshader|llvmpipe|software/i.test(nom)) return [3, .5];
  if (petit) return [2, .75];
  if (FIREFOX) return [3, .75];
  if (/nvidia|geforce|rtx|radeon rx|radeon pro|apple m/i.test(nom)) return [1, .9];
  return [2, .76];
}

// Une époque, une lumière : teinte d'interface, ombres, hautes lumières, traînée.
export const EPOQUES = [[2006, '#f0b768'], [2012, '#f2bd74'], [2018, '#f3c484'], [2026, '#f5d3a0'], [2032, '#f7dfba'], [2039, '#f8e6c9'], [2046, '#f9ead2']].map(([y, acc]) => ({ y, acc, ombre: '#050403', lum: '#fff6ea' }));
export const epoque = (y) => { let i = 0; EPOQUES.forEach((e, k) => { if (y >= e.y) i = k; }); const a = EPOQUES[i], b = EPOQUES[i + 1]; return { i, j: b ? i + 1 : i, f: b ? (y - a.y) / (b.y - a.y) : 0 }; };
const ACCENTS = EPOQUES.map((e) => new THREE.Color(e.acc));
const OMBRES = EPOQUES.map((e) => new THREE.Color(e.ombre));
const LUMIERES = EPOQUES.map((e) => new THREE.Color(e.lum));
const TRAIT = new THREE.Color('#ffd9a0');
export const accent = (y, cible = new THREE.Color()) => { const { i, j, f } = epoque(y); return cible.copy(ACCENTS[i]).lerp(ACCENTS[j], f); };

// Temps réel passé par la carte graphique (quand le navigateur l'autorise).
class Chrono {
  constructor(gl) { this.gl = gl; this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.file = []; this.ms = 0; this.q = null; this.n = 0; }
  debut() { if (!this.x || this.n++ % 4 || this.file.length > 4) return; const g = this.gl; this.q = g.createQuery(); g.beginQuery(this.x.TIME_ELAPSED_EXT, this.q); }
  fin() {
    if (!this.x) return; const g = this.gl; if (this.q) { g.endQuery(this.x.TIME_ELAPSED_EXT); this.file.push(this.q); this.q = null; }
    while (this.file.length && g.getQueryParameter(this.file[0], g.QUERY_RESULT_AVAILABLE)) { const q = this.file.shift(); if (!g.getParameter(this.x.GPU_DISJOINT_EXT)) { const v = g.getQueryParameter(q, g.QUERY_RESULT) / 1e6; if (v > 0 && v < 400) this.ms = this.ms ? this.ms + (v - this.ms) * .12 : v; } g.deleteQuery(q); }
  }
}

export class World {
  constructor(canvas, { items, couleur, nettete, calm, qualite }) {
    this.items = items; this.couleur = couleur; this.nettete = nettete; this.calm = calm; this.hoverId = null; this.flou = 0; this.souris = new THREE.Vector2(); this.marges = { haut: 88, bas: 240 };
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.debug.checkShaderErrors = import.meta.env.DEV; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    const [qi, ech] = qualiteAuto(r), m = memoire();
    this.fixe = qualite !== null; this.qi = qualite ?? m.qi ?? qi; this._cooldown = 0; this._plafond = 1; this._lisse = 0;
    // Chaque lieu garde sa propre résolution : la roue, les salles et le passage n'ont pas le même coût.
    this.echs = new Map(); this.ech0 = this.fixe ? [1, .85, .7, .6][this.qi] : m.ech ?? ech;
    this._teinte = new THREE.Color();
    r.shadowMap.enabled = this.q.ombres; r.shadowMap.type = THREE.PCFShadowMap; r.transmissionResolutionScale = this.q.trans; reglerMatieres(this.q.riche);
    this.env = environnement(r, null);
    this.cinema = new Cinema(r); cuisine(r); this.chrono = new Chrono(r.getContext());
    this.dial = new DialScene(this); this.corridor = new Corridor(this); this.tunnel = new Tunnel(this); this.active = this.dial;
    this.frames = []; this.t = 0; this.after = () => {};
    let rz = 0; addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => this.resize()); }); this.resize();
    addEventListener('pointermove', (e) => this.souris.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2));
    let last = performance.now();
    r.setAnimationLoop((now) => {
      const raw = (now - last) / 1000; last = now;
      if (document.hidden || !this.pret) return;
      this.chrono.debut(); this.frame(Math.min(raw, .06)); this.chrono.fin(); this.adapt(raw);
    });
  }

  get q() { return Q[this.qi]; }
  get ech() { return this.echs.get(this.active) ?? this.ech0; }
  get portrait() { return innerWidth / innerHeight < .85; }
  show(which) { if (this.active === which) return; this.active = which; this.frames = []; this._cooldown = Math.max(this._cooldown, 1.2); this.resize(); }

  resize() {
    const w = innerWidth, h = innerHeight, q = this.q, pr = Math.max(.6, Math.min(devicePixelRatio || 1, q.dpr, Math.sqrt(q.toile / (w * h))));
    if (this.renderer.getPixelRatio() !== pr || this._w !== w || this._h !== h) { this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this._w = w; this._h = h; }
    const cw = Math.round(w * pr), ch = Math.round(h * pr), W = Math.round(cw * this.ech / 2) * 2, H = Math.round(ch * this.ech / 2) * 2, c = this.cinema;
    if (c.w !== W || c.h !== H || c.opt !== q || c._cw !== cw) { c.taille(W, H, q, cw, ch); c._cw = cw; }
    this.dial.resize(w, h); this.corridor.resize(w, h, pr * this.ech); this.tunnel.resize(w, h, pr * this.ech, W, H);
  }

  appliquerQualite() {
    const q = this.q, r = this.renderer;
    r.transmissionResolutionScale = q.trans; reglerMatieres(q.riche);
    r.shadowMap.enabled = q.ombres; this.corridor.key.castShadow = q.ombres; this.resize();
  }

  // Objectif : 60 images par seconde. On joue d'abord sur la résolution, ensuite sur les effets.
  adapt(dt) {
    if (this.fixe || dt > .25) { this.frames = []; return; }
    this._cooldown -= dt; this.frames.push(dt); if (this.frames.length < 24) return;
    const t = [...this.frames].sort((a, b) => a - b), m = t[12], lent = t.filter((x) => x > .021).length; this.frames = [];
    if (this._cooldown > 0) return;
    const e = this.ech, gpu = this.chrono.ms, poser = (x) => { this.echs.set(this.active, x); this.resize(); };
    if (m > .0185 || lent > 6) {
      this._lisse = 0;
      if (e > BAS) { const x = Math.max(BAS, e * (m > .03 ? .72 : .9)); this._plafond = x; poser(x); this._cooldown = .6; }
      else if (this.qi < Q.length - 1 && m > .0215) { this.qi++; this.echs.clear(); this.ech0 = .62; this.appliquerQualite(); this._cooldown = 1.5; }
    } else {
      this._lisse += m * 24;
      // On ne remonte que si la carte a vraiment de la marge, sinon l'image oscillerait.
      const marge = gpu ? gpu < 9 : this._lisse > 14;
      if (marge && e < 1 && (gpu || e * 1.08 < this._plafond || this._lisse > 40)) { poser(Math.min(1, e * 1.08)); this._cooldown = 2.5; if (!gpu) this._lisse = 0; }
      else if (gpu && gpu < 5.5 && e >= 1 && this.qi > 0 && this._lisse > 6) { this.qi--; this.echs.clear(); this.ech0 = .8; this.appliquerQualite(); this._cooldown = 4; this._lisse = 0; }
    }
    try { localStorage.setItem(CLE, JSON.stringify({ qi: this.qi, ech: +Math.min(...this.echs.values(), this.ech0).toFixed(2) })); } catch { /* stockage indisponible */ }
  }

  // Prépare tout ce qui ferait un arrêt plus tard : programmes de la carte graphique, reflets des époques.
  async prechauffer() {
    const r = this.renderer, limite = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]);
    r.setRenderTarget(this.cinema.a);
    const p = [r.compileAsync(this.dial.scene, this.dial.camera), this.cinema.preparer()];
    r.setRenderTarget(null);
    await limite(Promise.all([...p, ...['earth_nightmap', 'nuit_europe', 'earth_daymap', 'earth_clouds'].map((n) => pret(n))]).catch(() => {}), 4000); this.pret = true;
  }
  async prechaufferSuite() {
    const r = this.renderer, image = () => new Promise((ok) => setTimeout(ok, 60)); r.setRenderTarget(this.cinema.a);
    const p = [r.compileAsync(this.corridor.scene, this.corridor.camera), r.compileAsync(this.tunnel.scene, this.tunnel.camera), r.compileAsync(this.tunnel.calcul, this.tunnel.camera), r.compileAsync(this.tunnel.gaz, this.tunnel.camera)]; r.setRenderTarget(null);
    await Promise.all(p).catch(() => {});
    for (let i = 0; i < EPOQUES.length; i++) { await pret(`neb${i}`); await image(); r.initTexture(texture(`neb${i}`)); }
    await image(); this.tunnel.cuire(r);
    for (const t of aCuire()) { await image(); t.userData.cuire(); }
    for (const n of CARTES) { await pret(n); await image(); r.initTexture(texture(n)); }
  }

  frame(dt) {
    this.t += dt; const a = this.active, c = this.cinema; a.update(this.t, dt); a.prerender?.(this.renderer, this.t);
    const y = THREE.MathUtils.clamp(a.annee, 2006, 2046), { i, j, f } = epoque(y);
    c.fin.uniforms.ombre.value.copy(OMBRES[i]).lerp(OMBRES[j], f); c.fin.uniforms.lumiere.value.copy(LUMIERES[i]).lerp(LUMIERES[j], f);
    accent(y, this._teinte); c.fin.uniforms.teinteS.value.copy(this._teinte).lerp(TRAIT, .35);
    c.flou += (Math.max(this.flou, a.brume ?? 0) - c.flou) * (1 - Math.exp(-dt * 5)); c.vitesse = a === this.dial ? this.dial.dive ** 2 : a.warp ?? 0;
    c.dof = a.dof ?? 0; c.focus = a.mise ?? 18; c.force = a === this.dial ? .4 : .2; c.halo = (a === this.dial ? .2 : .26) + c.vitesse * .25;
    c.rendre(a.scene, a.camera, this.t, dt, this.calm); this.after(this.t, dt);
  }
}
