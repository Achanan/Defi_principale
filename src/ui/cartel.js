import { data, salle, couleur, souvenirs, reglages, esc, $ } from '../etat.js';
import { voix } from '../voix.js';

const el = $('#cartel');
const wiki = new Map();
let courant = null, minuterie = null, app = null;

// Un logo au fond transparent a besoin d'un fond clair ; une vraie photo, non.
function transparente(img) {
  try { const c = document.createElement('canvas'), n = 24; c.width = c.height = n; const g = c.getContext('2d'); g.drawImage(img, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; let v = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) v++; return v > n * n * .04; } catch { return /\.svg/i.test(img.src); }
}

export const cartel = {
  init(a) { app = a; },
  get ouvert() { return courant; },

  ouvrir(it) {
    courant = it; const futur = it.statut === 'anticipation', s = salle(it.salle);
    if (futur) souvenirs.voir(it.id);
    el.className = futur ? 'futur' : ''; el.style.setProperty('--c', couleur(it.salle));
    el.innerHTML = futur ? this.htmlFutur(it) : this.htmlReel(it, s);
    el.hidden = false; document.body.dataset.cartel = 1;
    $('.fermer', el).onclick = () => app.fermerCartel();
    el.querySelectorAll('[data-pas]').forEach((b) => { b.onclick = () => app.etape(+b.dataset.pas); });
    const b = $('#ecouter', el);
    if (b) { let lit = false; const dire = (x) => { b.setAttribute('aria-pressed', x); $('span', b).textContent = x ? 'Arrêter' : 'Écouter'; }; b.onclick = () => { lit = !lit; dire(lit); lit ? voix.lire(this.texte(it), app.sound, () => { lit = false; dire(false); }, this.narration(it)) : voix.stop(app.sound, 'cartel'); }; }
    if (futur) this.vivre(it); else this.image(it);
    $('#cartel-t', el).focus({ preventScroll: true });
    clearInterval(minuterie); if (futur) { minuterie = setInterval(() => this.vivre(it), 500); }
  },

  fermer() { if (!courant) return; courant = null; clearInterval(minuterie); voix.stop(app.sound, 'cartel'); el.hidden = true; document.body.dataset.cartel = 0; },

  texte(it) {
    return it.statut === 'anticipation'
      ? `Anticipation, ${it.annee}. ${it.titre}. ${it.resume} ${souvenirs.estSauve(it.id) ? `Racine réelle en 2026 : ${it.racine_reelle}` : ''}`
      : `${it.annee}. ${it.titre}. ${it.resume} Pourquoi c’est important : ${it.impact} Le saviez-vous ? ${it.anecdote}`;
  },

  // Narration enregistrée de la fiche (scripts/voix.py).
  narration(it) { const v = `${import.meta.env.BASE_URL}voix/${it.id}`; return it.statut === 'anticipation' && souvenirs.estSauve(it.id) ? [`${v}.mp3`, `${v}-racine.mp3`] : [`${v}.mp3`]; },

  actions: (lien = '') => `<div class="actions">${voix.dispo ? '<button type="button" class="f ligne" id="ecouter" aria-pressed="false"><i data-forme="lecture" aria-hidden="true"></i><span>Écouter</span></button>' : ''}${lien ? `<a class="f ligne" href="${lien}" target="_blank" rel="noopener"><i data-forme="globe" aria-hidden="true"></i><span>Wikipédia<span class="vh"> (nouvelle fenêtre)</span></span></a>` : ''}<button type="button" class="f ligne fermer"><i data-forme="croix" aria-hidden="true"></i><span>Fermer</span></button></div>`,
  pas: () => (app.visite ? `<div class="pas">${app.visite.i ? '<button type="button" class="f fleche" data-pas="-1" aria-label="Étape précédente"><i data-forme="gauche" aria-hidden="true"></i></button>' : ''}<span>Étape ${app.visite.i + 1} sur ${app.visite.n}</span>${app.visite.i < app.visite.n - 1 ? '<button type="button" class="f fleche" data-pas="1" aria-label="Étape suivante"><i data-forme="droite" aria-hidden="true"></i></button>' : ''}</div>` : ''),

  htmlReel(it, s) {
    return `<div class="corps" data-clip tabindex="0" role="group" aria-label="Contenu de la fiche">
      <figure></figure>
      <div class="texte"><h2 id="cartel-t" tabindex="-1">${esc(it.titre)}</h2>
      <p class="meta">${it.annee}. ${esc(it.qui)}. ${esc(it.ou)}.</p>
      <p class="recit">${esc(it.resume)}</p>
      <h3>Pourquoi c’est important</h3><p>${esc(it.impact)}</p>
      <h3>Le saviez-vous ?</h3><p>${esc(it.anecdote)}</p><p class="credit">${esc(s.nom)}<span></span></p>${this.pas()}</div></div>${this.actions(it.wikipedia ? `https://fr.wikipedia.org/wiki/${encodeURIComponent(it.wikipedia.replace(/ /g, '_'))}` : '')}`;
  },

  htmlFutur(it) {
    const sauve = souvenirs.estSauve(it.id), lie = salle(it.salle_liee);
    return `<div class="corps" data-clip tabindex="0" role="group" aria-label="Contenu de la fiche"><div class="texte">
      <p class="badge">Fiction, imaginée pour ${it.annee}</p>
      <h2 id="cartel-t" tabindex="-1">${esc(it.titre)}</h2>
      <p class="meta">${lie ? `Galerie 2046, liée à la ${esc(lie.nom)}.` : 'Galerie 2046.'}</p>
      <div class="jauge" aria-hidden="true"><i></i></div><p class="net" id="net-txt"></p>
      <p class="recit">${esc(it.resume)}</p>
      ${it.id === 'f2038' ? '<p style="margin-top:14px">Avant le débordement :</p><p class="rebours" id="rebours"></p>' : ''}
      <div id="racine">${sauve ? this.racine(it) : this.quiz(it)}</div>${this.pas()}</div></div>${this.actions()}`;
  },

  racine: (it) => `<h3>Racine réelle (2026)</h3><p>${esc(it.racine_reelle)}</p><h3>Anecdote</h3><p>${esc(it.anecdote)}</p>`,

  quiz(it) {
    const autres = data.items.filter((x) => x.statut === 'anticipation' && x.id !== it.id && x.salle_liee !== it.salle_liee);
    const k = it.annee, faux = [autres[(k * 7) % autres.length], autres[(k * 7 + 5) % autres.length]];
    const opts = [it, ...faux]; const r = k % 3;[opts[0], opts[r]] = [opts[r], opts[0]];
    return `<fieldset><legend>Restaurer ce souvenir : sur quoi s'appuyait-il en 2026 ?</legend>
      ${opts.map((o) => `<button type="button" class="f ligne" data-o="${o.id}"><i data-forme="bille" aria-hidden="true"></i><span>${esc(o.racine_reelle)}</span></button>`).join('')}
      <button type="button" class="lien" data-o="">Afficher la réponse sans jouer</button></fieldset>`;
  },

  vivre(it) {
    const n = souvenirs.nettete(it.id); el.style.setProperty('--net', n);
    const t = $('#net-txt', el); if (t) t.textContent = souvenirs.estSauve(it.id) ? 'Souvenir restauré' : reglages.figer ? 'Souvenir figé' : `Netteté du souvenir : ${Math.round(n * 100)} %`;
    const rb = $('#rebours', el);
    if (rb) { let s = Math.max(0, Math.floor((Date.UTC(2038, 0, 19, 3, 14, 7) - Date.now()) / 1000)); const j = Math.floor(s / 86400); s %= 86400; const z = (x) => String(x).padStart(2, '0'); rb.textContent = `${j.toLocaleString('fr-FR')} jours ${z(Math.floor(s / 3600))} h ${z(Math.floor(s / 60) % 60)} min ${z(s % 60)} s`; }
    el.querySelectorAll('fieldset button').forEach((b) => {
      b.onclick = () => {
        const ok = b.dataset.o === it.id;
        if (!ok && b.dataset.o) { b.classList.add('faux'); b.disabled = true; app.sound.no(); app.annoncer('Ce n’est pas la bonne racine, essayez encore.'); return; }
        $('#racine', el).innerHTML = this.racine(it);
        if (ok) { souvenirs.sauver(it.id); app.sound.restore(); app.annoncer(`Souvenir restauré. ${souvenirs.nombre} sur 20.`); app.majSauves(); this.vivre(it); }
        $('#cartel-t', el).focus({ preventScroll: true });
      };
    });
  },

  async image(it) {
    if (!it.wikipedia) return;
    try {
      if (!wiki.has(it.wikipedia)) {
        const r = await fetch(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(it.wikipedia.replace(/ /g, '_'))}`);
        wiki.set(it.wikipedia, r.ok ? await r.json() : null);
      }
      const w = wiki.get(it.wikipedia), f = $('figure', el);
      if (courant !== it || !f || !w?.thumbnail?.source) return;
      // La photo reste dans la fiche : large, elle remplit le haut ; haute ou sur fond transparent, elle est montrée entière.
      const v = w.thumbnail, o = w.originalimage, img = new Image(), petite = v.source, l = o?.width ?? v.width, src = /\.svg/i.test(petite) ? petite : l > 960 ? petite.replace(/\/\d+px-/, '/960px-') : o?.source ?? petite;
      img.alt = `Illustration de l'article Wikipédia « ${w.title} »`; img.decoding = 'async'; img.crossOrigin = 'anonymous';
      img.onerror = () => { if (img.src !== petite) img.src = petite; };
      img.onload = () => { if (courant !== it) return; const q = img.naturalWidth / img.naturalHeight; f.className = transparente(img) ? 'entiere claire' : q < .6 || q > 2.6 ? 'entiere' : ''; f.classList.add('vue'); const c = $('.credit span', el); if (c) c.textContent = '. Image : Wikipédia, Wikimedia Commons.'; };
      f.replaceChildren(img); img.src = src;
    } catch { /* hors ligne : le cartel reste lisible sans image */ }
  },
};
