// Réglages, données et souvenirs qui s'effacent.
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

const calmeSysteme = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const reglages = {
  muet: false, voix: true, guide: 'econome', volMusique: .42, volEffets: .7, taille: 1, dys: false, contraste: false,
  calme: calmeSysteme, figer: calmeSysteme, texte: false, ...lire('musee-reglages', {}),
};
export function appliquer() {
  dispatchEvent(new Event('musee-reglages'));
  const d = document.documentElement;
  d.style.setProperty('--echelle', reglages.taille);
  d.dataset.dys = reglages.dys ? 1 : 0; d.dataset.contraste = reglages.contraste ? 1 : 0; d.dataset.calme = reglages.calme ? 1 : 0;
  ecrire('musee-reglages', reglages);
}

export const data = { salles: [], items: [], parcours: [], expositions_ephemeres: [] };
export async function charger() {
  const r = await fetch(`${import.meta.env.BASE_URL}data/musee_donnees.json`);
  if (!r.ok) throw new Error(`Données du musée introuvables (${r.status})`);
  Object.assign(data, await r.json());
}
export const item = (id) => data.items.find((i) => i.id === id);
export const salle = (id) => data.salles.find((s) => s.id === id);
// Interface : une seule lumière, l'or. Les objets réels gardent leur couleur ; le bleu n'est jamais employé.
export const couleur = (id) => (id === 'futur' ? '#f6e7cc' : '#f0c078');
export const couleurObjet = (id) => ({ espace: '#e9c48a', futur: '#f3dcb4' })[id] ?? salle(id)?.couleur ?? '#f0c078';
export const deLAnnee = (y) => data.items.filter((i) => i.annee === y);

const DUREE = 100; // secondes avant qu'un souvenir devienne presque illisible
const vus = new Map(), sauves = new Set(lire('musee-sauves', []));
export const souvenirs = {
  voir(id) { if (!vus.has(id)) vus.set(id, performance.now()); },
  sauver(id) { sauves.add(id); ecrire('musee-sauves', [...sauves]); },
  estSauve: (id) => sauves.has(id),
  get nombre() { return sauves.size; },
  nettete(id) {
    if (item(id)?.statut !== 'anticipation' || sauves.has(id) || reglages.figer || !vus.has(id)) return 1;
    return Math.max(.12, 1 - (performance.now() - vus.get(id)) / 1000 / DUREE);
  },
};

export const labo = { liste: () => lire('musee-labo', []), ajouter(x) { ecrire('musee-labo', [x, ...this.liste()].slice(0, 60)); } };
export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (s, r = document) => r.querySelector(s);
