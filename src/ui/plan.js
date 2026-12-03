import { data, salle, couleur, souvenirs, labo, esc, $ } from '../etat.js';

const el = $('#plan');
const ONGLETS = [['salles', 'Salles'], ['frise', 'Frise'], ['parcours', 'Visites guidées'], ['ephemere', 'Expositions éphémères'], ['labo', 'Laboratoire du visiteur'], ['falc', 'Facile à lire'], ['credits', 'Crédits']];
let onglet = 'salles', app = null;

const ligne = (i) => `<li><button type="button" data-item="${i.id}"><b class="${i.statut === 'anticipation' ? 'f2' : ''}">${i.annee}</b><span>${esc(i.titre)}${i.statut === 'anticipation' ? '<span class="vh"> (anticipation)</span>' : ''}</span></button></li>`;
const liste = (l) => `<ul class="liste">${l.map(ligne).join('')}</ul>`;

const VUES = {
  salles: () => data.salles.map((s) => `<h3 style="--c:${s.couleur}">${esc(s.nom)}<small>${esc(s.theme)}</small></h3><p class="desc">${esc(s.description)}</p>${liste(data.items.filter((i) => i.salle === s.id))}`).join(''),
  frise: () => {
    const t = [...data.items].sort((a, b) => a.annee - b.annee);
    return `<h3>De 2006 à aujourd’hui<small>Des faits</small></h3>${liste(t.filter((i) => i.statut === 'reel'))}<h3>De 2027 à 2046<small>Des anticipations, inspirées de travaux réels</small></h3>${liste(t.filter((i) => i.statut !== 'reel'))}`;
  },
  parcours: () => `<div class="grille">${data.parcours.map((p) => `<div><h3>${esc(p.nom)}</h3><p class="desc">${esc(p.public.replace('Jury / visiteurs français', 'Amateurs de science française'))}, ${p.etapes.length} étapes</p><button type="button" class="f" data-parcours="${p.id}"><i data-forme="droite" aria-hidden="true"></i><span>Commencer<span class="vh"> : ${esc(p.nom)}</span></span></button></div>`).join('')}</div>`,
  ephemere: () => `<div class="grille">
    <div><h3>Souvenirs qui s’effacent</h3><p class="desc">Les objets de la Galerie 2046 se troublent avec le temps. Répondez à une question pour les restaurer. Vous en avez sauvé ${souvenirs.nombre} sur 20.</p><button type="button" class="f" data-galerie><i data-forme="gyro" aria-hidden="true"></i><span>Entrer dans la galerie</span></button></div>
    ${data.expositions_ephemeres.filter((e) => !/effacent|Laboratoire/.test(e.nom)).map((e) => `<div><h3>${esc(e.nom)}</h3><p class="desc">${esc(e.description)}</p></div>`).join('')}
    <div><h3>Laboratoire du visiteur</h3><p class="desc">Proposez votre propre invention de 2046 : elle rejoint la vitrine.</p><button type="button" class="f" data-onglet="labo"><i data-forme="etoile" aria-hidden="true"></i><span>Ouvrir le laboratoire</span></button></div></div>`,
  labo: () => `<h3>Que construirez-vous d’ici 2046 ?</h3><p class="desc">Pour l’instant, votre invention est visible sur cet appareil seulement.</p>
    <form id="f-labo"><label>Nom de l’invention<input name="titre" required maxlength="80"></label><label>À quoi sert-elle ?<textarea name="texte" required maxlength="400" rows="4"></textarea></label>
    <label>Salle<select name="salle">${data.salles.filter((s) => s.id !== 'futur').map((s) => `<option value="${s.id}">${esc(s.nom)}</option>`).join('')}</select></label>
    <label>Votre prénom (facultatif)<input name="qui" maxlength="40" autocomplete="given-name"></label><button class="f" id="exposer"><i data-forme="etoile" aria-hidden="true"></i><span>Exposer mon invention</span></button></form>
    <ul class="vitrine" aria-label="Vitrine des visiteurs">${labo.liste().map((x) => `<li style="--c:${couleur(x.salle)}"><h3 style="margin:0;font-size:1.3rem">${esc(x.titre)}</h3><p>${esc(x.texte)}</p><p class="desc">${x.qui ? `${esc(x.qui)}, ` : ''}${esc(salle(x.salle)?.nom)}</p></li>`).join('')}</ul>`,
  falc: () => `<div class="falc"><h3>Bienvenue au musée</h3><p>Ce site est un musée.</p><p>Il montre de bonnes idées.</p><p>Ces idées ont aidé beaucoup de personnes.</p>
    <h3>Le musée parle du passé et du futur</h3><p>De 2006 à 2026, tout est vrai.</p><p>De 2027 à 2046, c’est imaginé.</p><p>Quand c’est imaginé, il y a le mot « Anticipation ».</p>
    <h3>Comment visiter ?</h3><ul><li>Choisissez une année.</li><li>Cliquez deux fois dessus.</li><li>Choisissez un objet.</li><li>Lisez le texte, ou appuyez sur « Écouter ».</li></ul>
    <h3>Le musée vous gêne ?</h3><p>Appuyez sur « Accessibilité », en haut.</p><p>Vous pouvez agrandir le texte.</p><p>Vous pouvez arrêter les mouvements.</p><p>Appuyez sur « Son » pour couper le son.</p></div>
    <p class="desc" style="margin-top:28px">Texte écrit selon les principes du facile à lire et à comprendre. Il n'a pas encore été relu par des personnes concernées.</p>`,
  credits: () => `<h3>Textes</h3><p class="desc">Catalogue du musée, rédigé par l'équipe pour la Nuit de l'Info 2026, 20e édition. Les œuvres de 2006 à 2026 sont des faits. Celles de 2027 à 2046 sont des anticipations fondées sur des travaux réels.</p>
    <h3>Images</h3><p class="desc">Wikipédia et Wikimedia Commons, chargées depuis l'article lié à chaque œuvre, sous la licence indiquée sur la page d’origine.</p>
    <h3>Musique et sons</h3><p class="desc">Musique : « Main Theme » d’Interstellar, composé par Hans Zimmer. Les droits restent ceux de leurs auteurs ; l’extrait est utilisé à des fins de démonstration. Les effets sonores (cliquetis de la roue, cloches, plongée) sont synthétisés en direct par le navigateur.</p>
    <h3>Sculptures 3D</h3><p class="desc">Curiosity, James-Webb, Ingenuity, Kepler, Rosetta, DART, Orion, OSIRIS-REx et l’astronaute : NASA (domaine public, sans approbation de la NASA). Microscope, ampoule, carte électronique, fauteuil roulant, baleine, lion, buste, livres, pupitre, lunettes, montre, manette, bouée, verrerie et rocher : Poly Haven (CC0). Toutes les autres sont modélisées par l’équipe. Rendu : Three.js (MIT).</p><h3>Planètes</h3><p class="desc">Cartes de Solar System Scope (CC BY 4.0), d’après des données de la NASA. Nébuleuses calculées par l’équipe.</p>
    <h3>Voix et guide</h3><p class="desc">La voix du guide est une voix de synthèse, créée par une machine : Supertonic 3 (Supertone, licence OpenRAIL-M). Fiches lues sans serveur : narration enregistrée avec Piper, voix française « tom ». Sans serveur : voix Piper « gilles » (CC0), « joe » (CC0) et « kareem » (licence à vérifier), prononciation par espeak-ng (GPL v3). Petite IA sur l’appareil : LFM2.5-350M (Liquid AI, LFM Open License). Écoute sans Internet : Whisper base (OpenAI, licence MIT). Le guide répond d’abord sur votre appareil ; une question qu’il ne sait pas traiter est envoyée au service Groq si Internet est là, et le musée ne la conserve pas. « Toujours sur l’appareil », dans Accessibilité, empêche tout envoi de question ou de voix à Groq.</p><h3>Polices</h3><p class="desc">B612 (Airbus, ENAC et Intactile Design), Julius Sans One, Spectral (Production Type) et OpenDyslexic (licence SIL OFL).</p>`,
};

export const plan = {
  init(a) {
    app = a;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.onglet) this.montrer(d.onglet, true);
      else if (d.item) app.choisir(d.item, b);
      else if (d.parcours) app.demarrerVisite(data.parcours.find((p) => p.id === d.parcours));
      else if ('galerie' in d) app.demarrerVisite({ nom: 'Souvenirs qui s’effacent', etapes: data.items.filter((i) => i.statut === 'anticipation').map((i) => i.id) });
    });
    el.addEventListener('submit', (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
      labo.ajouter(f); app.sound.restore(); this.montrer('labo'); app.annoncer(`« ${f.titre} » est exposée dans la vitrine.`);
    });
  },
  get ouvert() { return !el.hidden; },
  montrer(o, focus) {
    onglet = o;
    el.innerHTML = `<div class="page"><h2 id="plan-t" tabindex="-1">Plan du musée</h2><p class="desc">Autre défi de l’équipe : <a href="eroom" target="_blank" rel="noopener">Défi EROOM<span class="vh"> : le web plus léger (nouvelle fenêtre)</span></a></p><nav aria-label="Sections du plan">${ONGLETS.map(([k, n]) => `<button type="button" class="f" data-onglet="${k}" aria-current="${k === o}"><i data-forme="gemme" aria-hidden="true"></i><span>${n}</span></button>`).join('')}</nav><div>${VUES[o]()}</div></div>`;
    if (focus) $(`nav [data-onglet="${o}"]`, el).focus();
  },
  ouvrir() { el.hidden = false; this.montrer(onglet); el.scrollTop = 0; $('#plan-t').focus({ preventScroll: true }); },
  fermer() { el.hidden = true; },
};
