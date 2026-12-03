// Où en est le réseau ? Le guide le sait avant de répondre, pour ne jamais faire attendre le visiteur.
// « ia » : l'IA en ligne est joignable (serveur, clé et Internet). Sinon tout se fait sur l'appareil.
const API = new URL('api/ia/', new URL(import.meta.env.BASE_URL, location.href)).href;
export const reseau = {
  ia: false, voixServeur: false, vu: 0, encours: null, ecouteurs: new Set(),
  async verifier(force = false) {
    if (!force && Date.now() - this.vu < 15e3) return this;
    if (!navigator.onLine) { this.poser(false, this.voixServeur); return this; }
    this.encours ||= fetch(`${API}etat`, { cache: 'no-store', signal: AbortSignal.timeout(4000) }).then((r) => r.json())
      .then((j) => this.poser(!!j.pret && j.internet !== false, !!j.voix?.length), () => this.poser(false, false))
      .finally(() => { this.encours = null; });
    await this.encours; return this;
  },
  poser(ia, voix) { const avant = this.ia; this.ia = ia; this.voixServeur = voix; this.vu = Date.now(); if (avant !== ia) this.ecouteurs.forEach((f) => f(ia)); },
  surChange(f) { this.ecouteurs.add(f); },
};
addEventListener('online', () => reseau.verifier(true));
addEventListener('offline', () => reseau.poser(false, reseau.voixServeur));
