import * as THREE from 'three';
import { DialScene } from './dial.js';
import { Corridor } from './corridor.js';
import { Cinema } from './cinema.js';
import { environnement, reglerMatieres, texture } from './matieres.js';

const Q = [
  { pr: 1.5, hole: .8, steps: 120, bloom: true, msaa: 4, dof: true, taps: 32, ombres: true, riche: true, trans: .6 },
  { pr: 1.1, hole: .6, steps: 90, bloom: true, msaa: 2, dof: true, taps: 22, ombres: true, riche: true, trans: .45 },
  { pr: .85, hole: .5, steps: 70, bloom: true, msaa: 0, dof: true, taps: 14, ombres: false, riche: true, trans: .3 },
  { pr: .65, hole: .4, steps: 54, bloom: false, msaa: 0, dof: false, taps: 8, ombres: false, riche: false, trans: .25 },
];

// Une époque, une lumière : teinte d'interface, ombres, hautes lumières, traînée.
export const EPOQUES = [
  { y: 2006, acc: '#f3b077', ombre: '#0a0306', lum: '#fff0e0' }, { y: 2012, acc: '#ff9d98', ombre: '#0a0310', lum: '#ffeef0' },
  { y: 2018, acc: '#e8b98a', ombre: '#020812', lum: '#fff4ea' }, { y: 2026, acc: '#d3dff2', ombre: '#03060c', lum: '#f4f8ff' },
  { y: 2032, acc: '#8fe3c8', ombre: '#020a0a', lum: '#effff8' }, { y: 2039, acc: '#bdb6ff', ombre: '#070414', lum: '#f2f0ff' },
  { y: 2046, acc: '#9df0cb', ombre: '#020a08', lum: '#f6fff8' },
];
export const epoque = (y) => { let i = 0; EPOQUES.forEach((e, k) => { if (y >= e.y) i = k; }); const a = EPOQUES[i], b = EPOQUES[i + 1]; return { i, j: b ? i + 1 : i, f: b ? (y - a.y) / (b.y - a.y) : 0 }; };
export const accent = (y) => { const { i, j, f } = epoque(y); return new THREE.Color(EPOQUES[i].acc).lerp(new THREE.Color(EPOQUES[j].acc), f); };

// Niveau de départ selon la carte graphique : les puces intégrées et mobiles commencent un cran plus bas.
function niveauDepart(r) {
  let gpu = '';
  try { const gl = r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* inconnu */ }
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return 3;
  const petit = matchMedia('(max-width:700px)').matches || matchMedia('(pointer: coarse)').matches;
  if (/mali|adreno|powervr|intel|uhd|iris|apple gpu/i.test(gpu) || petit) return petit && devicePixelRatio > 2 ? 2 : 1;
  return 0;
}

export class World {
  constructor(canvas, { items, couleur, nettete, calm, qualite }) {
    this.items = items; this.couleur = couleur; this.nettete = nettete; this.calm = calm; this.hoverId = null; this.flou = 0; this.souris = new THREE.Vector2();
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.fixe = qualite !== null; this.qi = qualite ?? niveauDepart(r); this.echelle = 1; this.calmes = 0; this.baisse = 0;
    r.shadowMap.enabled = this.q.ombres; r.shadowMap.type = THREE.PCFShadowMap; r.transmissionResolutionScale = this.q.trans; reglerMatieres(this.q.riche);
    this.env = environnement(r, null); this.envs = new Map();
    this.cinema = new Cinema(r);
    this.dial = new DialScene(this); this.corridor = new Corridor(this); this.active = this.dial;
    this.frames = []; this.t = 0; this.after = () => {};
    addEventListener('resize', () => this.resize()); this.resize();
    addEventListener('pointermove', (e) => this.souris.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2));
    let last = performance.now();
    r.setAnimationLoop((now) => { const raw = (now - last) / 1000; last = now; this.frame(Math.min(raw, .06)); this.adapt(raw); });
  }

  // Reflets accordés à la nébuleuse de l'époque (calculés une fois la carte chargée).
  eclairer(scene, i) {
    const t = texture(`neb${i}`); if (!t.image?.width) return;
    if (!this.envs.has(i)) this.envs.set(i, environnement(this.renderer, t));
    if (scene.environment !== this.envs.get(i)) scene.environment = this.envs.get(i);
  }

  get q() { return Q[this.qi]; }
  get portrait() { return innerWidth / innerHeight < .85; }
  show(which) { this.active = which; this.resize(); }

  resize() {
    const w = innerWidth, h = innerHeight, pr = (this.q.pr < 1 ? this.q.pr : Math.min(devicePixelRatio || 1, this.q.pr)) * this.echelle;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    const W = Math.round(w * pr), H = Math.round(h * pr);
    if (this.cinema.w !== W || this.cinema.h !== H || this.cinema.opt !== this.q) this.cinema.taille(W, H, this.q);
    this.dial.resize(W, H); this.corridor.resize(w, h);
  }

  // Résolution dynamique : on vise une image fluide. La définition baisse dès que la machine peine,
  // remonte quand elle a de la marge ; les effets ne sont retirés qu'en dernier recours.
  adapt(dt) {
    if (this.fixe || document.hidden || dt > .25) { this.frames = []; return; }
    this.frames.push(dt); if (this.frames.length < 30) return;
    const m = [...this.frames].sort((a, b) => a - b)[15], now = performance.now(); this.frames = [];
    if (m > .0205) {
      this.calmes = 0; this.baisse = now;
      if (this.echelle > .6) { this.echelle = Math.max(.6, this.echelle * (m > .03 ? .8 : .9)); this.resize(); }
      else if (this.qi < Q.length - 1) { this.qi++; this.echelle = .85; const q = this.q; this.renderer.transmissionResolutionScale = q.trans; reglerMatieres(q.riche); this.renderer.shadowMap.enabled = q.ombres; this.corridor.key.castShadow = q.ombres; this.resize(); }
    } else if (m < .0175 && this.echelle < 1 && ++this.calmes >= 4 && now - this.baisse > 6000) { this.calmes = 0; this.echelle = Math.min(1, this.echelle * 1.07); this.resize(); }
  }

  frame(dt) {
    this.t += dt; const a = this.active, c = this.cinema; a.update(this.t, dt); a.prerender?.(this.renderer, this.t);
    const y = a === this.dial ? 2006 + this.dial.pos : THREE.MathUtils.clamp(2006 - this.corridor.z / this.corridor.D, 2006, 2046), { i, j, f } = epoque(y);
    c.fin.uniforms.ombre.value.set(EPOQUES[i].ombre).lerp(new THREE.Color(EPOQUES[j].ombre), f); c.fin.uniforms.lumiere.value.set(EPOQUES[i].lum).lerp(new THREE.Color(EPOQUES[j].lum), f);
    c.fin.uniforms.teinteS.value.copy(accent(y)).lerp(new THREE.Color('#8fb4ff'), .35);
    c.flou += (this.flou - c.flou) * (1 - Math.exp(-dt * 5)); c.vitesse = a === this.dial ? this.dial.dive ** 2 : this.corridor.warp ?? 0;
    c.dof = a.dof ?? 0; c.focus = a.mise ?? 18; c.bande = a.bande ?? 0; c.force = a === this.dial ? .5 : .22; c.bloom.strength = (a === this.dial ? .11 : .22) + c.vitesse * .25;
    c.rendre(a.scene, a.camera, this.t, dt, this.calm); this.after(this.t, dt);
  }
}
