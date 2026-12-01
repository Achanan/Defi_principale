// Reconstruit public/data/musee_donnees.json depuis data/catalogue.md
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const md = readFileSync(new URL('../data/catalogue.md', import.meta.url), 'utf8');
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);

const COULEURS = {
  sante: '#f0707c', espace: '#86a8ff', physique: '#b896f0', numerique: '#52cfaa', climat: '#e9b854',
  biodiversite: '#6cc27c', societe: '#ee9a70', inventeurs: '#e6c878', hasards: '#b4d05c', futur: '#c4e2ff',
};

const salles = [], items = [], parcours = [], expositions = [];
let salle = null, item = null, section = null, anchor = null;

for (const line of md.split('\n')) {
  let m;
  if ((m = line.match(/^<a id="(.+?)"/))) { anchor = m[1]; continue; }
  if ((m = line.match(/^## (.+)/))) {
    item = null;
    const h = m[1].trim();
    if (h === 'Sommaire') { section = 'sommaire'; continue; }
    if (/^Parcours/.test(h)) { section = 'parcours'; salle = null; continue; }
    if (/^Expositions/.test(h)) { section = 'expo'; salle = null; continue; }
    section = 'salle';
    const [, emoji, nomComplet] = h.match(/^(\S+)\s+(.+)$/);
    const [nom, theme] = nomComplet.split(' — ');
    salle = { id: anchor, nom, theme, emoji, couleur: COULEURS[anchor], description: '' };
    salles.push(salle);
    continue;
  }
  if (section === 'salle') {
    if ((m = line.match(/^\*(.+)\*$/)) && !salle.description) { salle.description = m[1]; continue; }
    if ((m = line.match(/^### (\d{4}) — (.+)/))) {
      let titre = m[2];
      const lien_france = titre.includes('🇫🇷');
      const a_verifier = titre.includes('⚠️');
      titre = titre.replace('🇫🇷', '').replace(/⚠️ à vérifier/, '').trim();
      const annee = +m[1], futur = salle.id === 'futur';
      item = { id: futur ? `f${annee}` : `${salle.id}-${slug(titre)}`, salle: salle.id, annee, titre,
        statut: futur ? 'anticipation' : 'reel', lien_france, a_verifier };
      items.push(item);
      continue;
    }
    if (item && (m = line.match(/^- \*\*(.+?)\s*:?\*\*\s*(.+)/))) {
      const [, k, v] = m;
      const map = { 'Qui': 'qui', 'Où': 'ou', 'Quoi': 'resume', 'Pourquoi c\'est important': 'impact',
        'Le saviez-vous ?': 'anecdote', 'Récit 2046': 'resume', 'Racine réelle (2026)': 'racine_reelle',
        'Salle liée': 'salle_liee', 'Anecdote': 'anecdote' };
      if (k === 'Wikipédia') { item.wikipedia = v.match(/^\[(.+?)\]\(/)[1]; continue; }
      const key = map[k];
      if (!key) { console.warn('champ inconnu', k); continue; }
      item[key] = key === 'salle_liee' ? (salles.find((s) => v.startsWith(s.nom))?.id ?? v) : v;
    }
  }
  if (section === 'parcours' && (m = line.match(/^- \*\*(.+?)\*\* \((.+?)\) : (.+)/))) {
    const etapes = m[3].includes('→')
      ? m[3].split(' → ').map((s) => {
        const [, a, t] = s.match(/^(\d{4}) (.+)$/);
        const it = items.find((i) => i.annee === +a && i.titre === t.trim());
        if (!it) console.warn('étape introuvable', s);
        return it?.id;
      }).filter(Boolean)
      : [...items].sort((a, b) => a.annee - b.annee).map((i) => i.id);
    parcours.push({ id: slug(m[1]), nom: m[1], public: m[2], etapes });
  }
  if (section === 'expo' && (m = line.match(/^- \*\*(.+?)\*\* — (.+)/)))
    expositions.push({ id: slug(m[1]), nom: m[1], description: m[2] });
}

// Notes internes à l'équipe dans le catalogue : remplacées par des faits déjà présents dans la fiche.
const REMPLACE = {
  f2032: "Les cours d'école « oasis » de Paris, lancées en 2018, avaient montré la voie.",
  f2038: "Comme pour le bug de l'an 2000, la réussite se mesure à ce qui n'est pas arrivé.",
};
items.forEach((i) => { if (REMPLACE[i.id]) i.anecdote = REMPLACE[i.id]; });

// Titres du catalogue absents de Wikipédia (vérifiés le 1er décembre 2026) ; null = pas de page en français.
const WIKI = {
  'Cadre mondial de la biodiversité de Kunming-Montréal': 'Cadre mondial de la biodiversité de Kunming à Montréal', 'Exagamglogene autotemcel': 'Exagamglogène autotemcel',
  'Lampe de Moser': 'Alfredo Moser', 'Lymphocyte T à récepteur antigénique chimérique': 'Récepteur antigénique chimérique', 'Metal-organic framework': 'Réseau métallo-organique',
  'Traité sur la haute mer': 'Traité de la haute mer', 'Transformeur (apprentissage automatique)': 'Transformeur', 'Vaccin contre le papillomavirus': 'Vaccin contre les infections à papillomavirus humain',
  'Web Content Accessibility Guidelines': 'Web Accessibility Initiative', 'rVSV-ZEBOV': 'VSV-EBOV', 'Richard Turere': null,
};
items.forEach((i) => { if (i.wikipedia in WIKI) { if (WIKI[i.wikipedia]) i.wikipedia = WIKI[i.wikipedia]; else delete i.wikipedia; } });

// Espaces insécables avant ? ! : ; » et après «
const typo = (s) => s.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\p{L})'(?=\p{L})/gu, '$1\u2019');
for (const l of [salles, items, parcours, expositions]) for (const o of l)
  for (const k of Object.keys(o)) if (typeof o[k] === 'string' && !['id', 'wikipedia', 'salle'].includes(k)) o[k] = typo(o[k]);

mkdirSync(new URL('../public/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/data/musee_donnees.json', import.meta.url),
  JSON.stringify({ salles, items, parcours, expositions_ephemeres: expositions }, null, 1));

const n = (s) => items.filter((i) => i.statut === s).length;
console.log({ salles: salles.length, reel: n('reel'), anticipation: n('anticipation'), parcours: parcours.map((p) => `${p.nom}: ${p.etapes.length}`), expos: expositions.length });
console.log('ids uniques:', new Set(items.map((i) => i.id)).size === items.length);
const par = {}; items.forEach((i) => (par[i.annee] = (par[i.annee] || 0) + 1)); console.log(par);
console.log('champs manquants:', items.filter((i) => !i.resume || (i.statut === 'reel' && (!i.qui || !i.ou || !i.impact || !i.anecdote || !i.wikipedia))).map((i) => i.titre));
