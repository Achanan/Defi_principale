// La roue des années, au bas de chaque salle : un simple anneau gradué, vu de face.
// On le fait glisser, on tourne la molette ou on clique une année ; deux clics sur une année y emmènent.
import { N, Y0 } from '../world/anneau.js';

const borne = (v, a, b) => Math.min(b, Math.max(a, v)), OUV = 1.28;

// Double appui : on retient l'année visée par le PREMIER appui, car la roue tourne entre les deux.
export function doubleAppui() {
  let d = { t: -1e9, x: 0, y: 0, an: null };
  return (e, an) => {
    const t = performance.now();
    if (d.an !== null && t - d.t < 520 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 34) { const a = d.an; d = { t: -1e9, x: 0, y: 0, an: null }; return a; }
    d = { t, x: e.clientX, y: e.clientY, an }; return null;
  };
}

export class Roue {
  constructor(el) {
    this.el = el; this.pos = this.cible = this.dernier = 20; this.elan = 0; this.prise = null; this.survol = this.arme = null; this.sale = true; this.prepare = Promise.resolve();
    const cv = (this.cv = document.createElement('canvas')); cv.className = 'roue-toile'; cv.setAttribute('aria-hidden', 'true'); el.prepend(cv); this.x = cv.getContext('2d');
    this.surCran = () => {}; this.surChoix = () => {}; this.surPartir = () => {}; this.actif = () => true; this.ici = () => null;
    new ResizeObserver(() => this.taille()).observe(el); this.tap = doubleAppui(); this.brancher();
  }

  get annee() { return Y0 + borne(Math.round(this.cible), 0, N - 1); }
  get bouge() { return !!this.prise || Math.abs(this.cible - this.pos) > .002; }
  poser(y, net = false) { this.cible = borne(y - Y0, 0, N - 1); this.elan = 0; if (net) { this.pos = this.cible; this.dernier = Math.round(this.pos); } this.sale = true; this.surChoix(this.annee); }
  pas(d) { this.poser(borne(this.annee + d, Y0, Y0 + N - 1)); }
  // Molette et pavé tactile : la roue suit le mouvement, puis se cale sur une année.
  defiler(d) { this.arme = null; this.cible = borne(this.cible + borne(d, -160, 160) / 100, -.3, N - .7); this.sale = true; this.surChoix(this.annee); clearTimeout(this._cale); this._cale = setTimeout(() => { if (!this.prise) this.poser(this.annee); }, 170); }

  taille() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (w < 3 || h < 3) return;
    const k = Math.min(devicePixelRatio || 1, 2); this.cv.width = Math.round(w * k); this.cv.height = Math.round(h * k); this.k = k; this.w = w; this.h = h; this.ecart = borne(w / 10.5, 62, 112); this.R = w / 2 / Math.sin(OUV); this.sale = true;
  }
  angle(i) { return (i - this.pos) * this.ecart / this.R; }
  viser(e) { const r = this.el.getBoundingClientRect(), s = borne((e.clientX - r.left - r.width / 2) / this.R, -1, 1), i = Math.round(this.pos + Math.asin(s) * this.R / this.ecart); return i >= 0 && i < N ? Y0 + i : null; }

  brancher() {
    const el = this.el;
    el.addEventListener('pointerdown', (e) => {
      if (!this.actif() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      this.prise = { x: e.clientX, d: 0, t: performance.now() }; this.elan = 0; this.cible = this.pos; el.setPointerCapture(e.pointerId); el.classList.add('prise'); e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.prise; if (!p) { const s = this.viser(e); if (s !== this.survol) { this.survol = s; this.sale = true; } return; }
      const n = performance.now(), dx = e.clientX - p.x; p.x = e.clientX; p.d += Math.abs(dx); if (p.d < 5) return; this.arme = null;
      // Sous le doigt, l'année suit exactement.
      const v = -dx / this.ecart; this.pos = this.cible = borne(this.cible + v, -.4, N - .6); this.elan = this.elan * .6 + (v / Math.max(6, n - p.t)) * .4; p.t = n; this.surChoix(this.annee);
    });
    const fin = (e) => {
      const p = this.prise; if (!p) return; this.prise = null; el.classList.remove('prise');
      if (e.type === 'pointerup' && p.d < 5) {
        // Le second clic peut venir quand on veut.
        const y = this.viser(e), deux = this.tap(e, y) ?? (y && y === this.arme ? y : null); if (!y) { this.poser(this.annee); return; }
        this.arme = deux ? null : y; this.poser(deux ?? y); if (deux) this.surPartir(deux); return;
      }
      const gl = performance.now() - p.t > 90 ? 0 : borne(this.elan * 200, -7, 7); this.poser(Y0 + borne(Math.round(this.cible + gl), 0, N - 1));
    };
    el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
    el.addEventListener('pointerleave', () => { this.survol = null; this.sale = true; }); el.addEventListener('dblclick', (e) => e.preventDefault());
  }

  dessiner(dt, calme) {
    if (!this.w || !this.el.offsetParent || this.el.closest('[inert]')) return;
    if (!this.bouge && !this.sale) return; this.sale = false;
    if (!this.prise) this.pos += (this.cible - this.pos) * (1 - Math.exp(-dt * (calme ? 40 : 11))); if (Math.abs(this.cible - this.pos) < .002) this.pos = this.cible;
    const n = borne(Math.round(this.pos), 0, N - 1); if (n !== this.dernier) { const s = n > this.dernier ? 1 : -1; this.dernier = n; this.surCran(Y0 + n, s, Math.min(1, Math.abs(this.cible - this.pos) * .6)); }
    const { x: g, w, h, k } = this, cx = w / 2, petit = h < 90, fs = Math.min(petit ? 17 : 21, this.ecart * .25), gros = Math.min(petit ? 30 : 40, this.ecart * .46), fort = document.documentElement.dataset.contraste === '1', police = getComputedStyle(document.documentElement).getPropertyValue('--titre');
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    const y0 = h * .2, bosse = Math.min(16, h * .13), yl = (a) => y0 - (1 - Math.cos(a)) * bosse, ici = this.ici();
    // Le bord de l'anneau.
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgb(240 192 120 / 0)'); gr.addColorStop(.5, 'rgb(245 205 140 / .95)'); gr.addColorStop(1, 'rgb(240 192 120 / 0)');
    g.strokeStyle = gr; g.lineWidth = 1.25; for (const dy of [0, h * .7]) { g.beginPath(); for (let j = -40; j <= 40; j++) { const a = j / 40 * OUV, X = cx + this.R * Math.sin(a), Y = yl(a) + dy; j < -39 ? g.moveTo(X, Y) : g.lineTo(X, Y); } g.stroke(); }
    // Douze traits par an.
    const i0 = Math.max(0, Math.floor(this.pos - OUV * this.R / this.ecart)), i1 = Math.min(N - 1, Math.ceil(this.pos + OUV * this.R / this.ecart));
    for (let m = i0 * 12 - 6; m <= i1 * 12 + 6; m++) { const a = this.angle(m / 12); if (Math.abs(a) > OUV) continue; const c = Math.cos(a), an = m % 12 === 0, X = cx + this.R * Math.sin(a), Y = yl(a); g.globalAlpha = Math.max(0, (c - .28) / .72) ** 1.2 * (an ? 1 : .42); g.fillStyle = '#f3cf98'; g.fillRect(X - (an ? .8 : .5), Y, an ? 1.6 : 1, an ? h * .13 : h * .065); }
    for (let i = i0; i <= i1; i++) {
      const a = this.angle(i); if (Math.abs(a) > OUV) continue; const c = Math.cos(a), f = Math.max(0, 1 - Math.abs(i - this.pos)), y = Y0 + i, X = cx + this.R * Math.sin(a), Y = yl(a) + h * .44, sur = this.survol === y && !this.prise;
      g.globalAlpha = Math.max(0, (c - .3) / .7) ** .55; g.fillStyle = f > .5 || sur || fort ? '#fff8ec' : '#e3bf8c'; g.font = `${(fs + f * (gros - fs)).toFixed(1)}px ${police}`;
      g.save(); g.translate(X, Y); g.scale(Math.max(.2, c), 1); g.fillText(y, 0, 0); if (y === ici) { g.beginPath(); g.arc(0, h * .17 + f * 4, 2.4, 0, 6.3); g.fillStyle = '#f3c488'; g.fill(); }
      // Une année choisie une première fois : un trait d'or l'attend.
      if (y === this.arme && y !== ici) { const l = 34 * f; g.fillStyle = '#f3c488'; g.fillRect(-l, h * .17 + f * 4, l * 2, 2); } g.restore();
    }
    // Le repère du milieu.
    g.globalAlpha = 1; g.fillStyle = '#ffe9c8'; g.beginPath(); g.moveTo(cx - 5, y0 - 11); g.lineTo(cx + 5, y0 - 11); g.lineTo(cx, y0 - 2); g.fill();
  }
}
