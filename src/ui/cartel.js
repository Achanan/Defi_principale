import { data, salle, couleur, souvenirs, reglages, esc, $ } from '../etat.js';
import { voice } from '../audio.js';

const el = $('#cartel');
const wiki = new Map();
let courant = null, minuterie = null, app = null;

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
    if (b) { let lit = false; const dire = (x) => { b.setAttribute('aria-pressed', x); $('span', b).textContent = x ? 'Arrêter' : 'Écouter'; }; b.onclick = () => { lit = !lit; dire(lit); lit ? voice.lire(this.narration(it), app.sound, () => { lit = false; dire(false); }) : voice.stop(app.sound); }; }
    if (futur) this.vivre(it); else this.image(it);
    $('#cartel-t', el).focus({ preventScroll: true });
    clearInterval(minuterie); if (futur) { minuterie = setInterval(() => this.vivre(it), 500); }
  },

  fermer() { if (!courant) return; courant = null; clearInterval(minuterie); voice.stop(app.sound); el.hidden = true; document.body.dataset.cartel = 0; },

  texte(it) {
    return it.statut === 'anticipation'
      ? `Anticipation, ${it.annee}. ${it.titre}. ${it.resume} ${souvenirs.estSauve(it.id) ? `Racine réelle en 2026 : ${it.racine_reelle}` : ''}`
      : `${it.annee}. ${it.titre}. ${it.resume} Pourquoi c’est important : ${it.impact} Le saviez-vous ? ${it.anecdote}`;
  },

  narration(it) {
    const v = `${import.meta.env.BASE_URL}voix/`, m = [`${v}${it.id}.mp3`];
    if (it.statut === 'anticipation' && souvenirs.estSauve(it.id)) m.push(`${v}${it.id}-racine.mp3`);
    return { morceaux: m, texte: this.texte(it) };
  },

  rail: (lien = '') => `<div class="rail"><button type="button" class="f fermer"><i data-forme="croix" aria-hidden="true"></i><span>Fermer</span></button>${voice.dispo ? '<button type="button" class="f" id="ecouter" aria-pressed="false"><i data-forme="lecture" aria-hidden="true"></i><span>Écouter</span></button>' : ''}${lien ? `<a class="f" href="${lien}" target="_blank" rel="noopener"><i data-forme="globe" aria-hidden="true"></i><span>Wikipédia<span class="vh"> (nouvelle fenêtre)</span></span></a>` : ''}</div>`,
  pas: () => (app.visite ? `<div class="pas">${app.visite.i ? '<button type="button" class="f fleche" data-pas="-1" aria-label="Étape précédente"><i data-forme="gauche" aria-hidden="true"></i></button>' : ''}<span>Étape ${app.visite.i + 1} sur ${app.visite.n}</span>${app.visite.i < app.visite.n - 1 ? '<button type="button" class="f fleche" data-pas="1" aria-label="Étape suivante"><i data-forme="droite" aria-hidden="true"></i></button>' : ''}</div>` : ''),

  htmlReel(it, s) {
    return `${this.rail(it.wikipedia ? `https://fr.wikipedia.org/wiki/${encodeURIComponent(it.wikipedia.replace(/ /g, '_'))}` : '')}<div class="corps" data-clip tabindex="0" role="group" aria-label="Contenu du cartel">
      <p class="salle">${esc(s.nom)}</p>
      <h2 id="cartel-t" tabindex="-1">${esc(it.titre)}</h2>
      <p class="qui">${it.annee}. ${esc(it.qui)}. ${esc(it.ou)}</p>
      <figure hidden></figure>
      <p class="recit">${esc(it.resume)}</p>
      <h3>Pourquoi c’est important</h3><p>${esc(it.impact)}</p>
      <h3>Le saviez-vous ?</h3><p>${esc(it.anecdote)}</p>${this.pas()}</div>`;
  },

  htmlFutur(it) {
    const sauve = souvenirs.estSauve(it.id), lie = salle(it.salle_liee);
    return `${this.rail()}<div class="corps" data-clip tabindex="0" role="group" aria-label="Contenu du cartel">
      <p class="salle">${lie ? `Galerie 2046, liée à la ${esc(lie.nom)}` : 'Galerie 2046'}</p>
      <p class="badge">Anticipation : ceci est une fiction</p>
      <h2 id="cartel-t" tabindex="-1">${esc(it.titre)}</h2>
      <p class="qui">${it.annee}</p>
      <div class="jauge" aria-hidden="true"><i></i></div><p class="net" id="net-txt"></p>
      <p class="recit">${esc(it.resume)}</p>
      ${it.id === 'f2038' ? '<p style="margin-top:14px">Avant le débordement :</p><p class="rebours" id="rebours"></p>' : ''}
      <div id="racine">${sauve ? this.racine(it) : this.quiz(it)}</div>${this.pas()}</div>`;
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

  // Chaque image reçoit un passe-partout à sa couleur : un schéma sur fond blanc garde son papier clair,
  // une photo sombre se fond dans le verre. Rien n'est délavé ni recoloré.
  cadrer(img, f) {
    let bord = [24, 24, 28], clair = false;
    try {
      const c = document.createElement('canvas'), n = 32; c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data; let r = 0, v = 0, b = 0, k = 0;
      for (let i = 0; i < n * n; i++) { const x = i % n, y = (i / n) | 0; if (x > 1 && x < n - 2 && y > 1 && y < n - 2) continue; const o = i * 4; if (d[o + 3] < 30) { r += 255; v += 255; b += 255; } else { r += d[o]; v += d[o + 1]; b += d[o + 2]; } k++; }
      bord = [r / k, v / k, b / k].map(Math.round); clair = (.2126 * bord[0] + .7152 * bord[1] + .0722 * bord[2]) > 150;
    } catch { /* image sans CORS : cadre neutre */ }
    const ratio = img.naturalWidth / img.naturalHeight, schema = clair || ratio < .8 || ratio > 2.4;
    f.style.setProperty('--fond', `rgb(${bord.join(' ')})`); f.classList.toggle('schema', schema); f.classList.toggle('clair', clair);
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
      const img = new Image(); img.alt = `Illustration de l'article Wikipédia « ${w.title} »`; img.crossOrigin = 'anonymous'; img.decoding = 'async';
      img.onload = () => { if (courant !== it) return; this.cadrer(img, f); f.hidden = false; };
      img.src = w.originalimage?.width <= 1200 ? w.originalimage.source : w.thumbnail.source.replace(/\/\d+px-/, '/640px-');
      img.onerror = () => { if (img.src !== w.thumbnail.source) img.src = w.thumbnail.source; };
      f.innerHTML = '<figcaption>Image : Wikipédia / Wikimedia Commons</figcaption>'; const cadre = document.createElement('div'); cadre.append(img); f.prepend(cadre);
    } catch { /* hors ligne : le cartel reste lisible sans image */ }
  },
};
