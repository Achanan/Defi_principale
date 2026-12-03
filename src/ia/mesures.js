// Ce que coûte chaque réponse du guide : où elle a été calculée, combien de temps, combien d'octets échangés.
// Gardé sur l'appareil seulement (jamais envoyé), pour montrer ce que la réponse locale épargne.
const CLE = 'musee-mesures';
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) ?? null; } catch { return null; } };
export const mesures = {
  d: lire() ?? { local: 0, enLigne: 0, msLocal: 0, msEnLigne: 0, octetsEnLigne: 0, ecouteLocale: 0, ecouteEnLigne: 0, msEcouteLocale: 0 },
  noter(k, v = {}) {
    const d = this.d; d[k] = (d[k] ?? 0) + 1;
    if (k === 'local') d.msLocal += v.ms ?? 0;
    if (k === 'enLigne') { d.msEnLigne += v.ms ?? 0; d.octetsEnLigne += v.octets ?? 0; }
    if (k === 'ecouteLocale') d.msEcouteLocale += v.ms ?? 0;
    try { localStorage.setItem(CLE, JSON.stringify(d)); } catch { /* sans stockage */ }
  },
  // Un échange en ligne moyen, mesuré ; à défaut, la valeur relevée lors de nos essais (≈ 14 ko).
  get moyenEnLigne() { return this.d.enLigne ? this.d.octetsEnLigne / this.d.enLigne : 14e3; },
  get evites() { return this.d.local * this.moyenEnLigne; },
};
