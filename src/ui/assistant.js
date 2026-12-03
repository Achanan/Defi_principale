// Le guide : on lui parle ou on lui écrit. Il connaît tout le musée, se souvient de la conversation,
// répond à voix haute et peut conduire le visiteur à une année, une œuvre ou une visite.
// Frugal : il répond d'abord sur l'appareil (règles + fiches, src/ia/cerveau.js), sans réseau.
// L'IA en ligne ne sert que pour une question qu'il ne sait pas traiter, et seulement si Internet est là.
import { data, item, salle, deLAnnee, reglages, esc, $ } from '../etat.js';
import { voix, codeLangue } from '../voix.js';
import { creerBlob, VOIX } from './blob.js';
import { creerCerveau } from '../ia/cerveau.js';
import { reseau } from '../ia/reseau.js';
import { ecouteLocale } from '../ia/ecoute.js';
import { redacteur } from '../ia/redacteur.js';
import { mesures } from '../ia/mesures.js';

const API = 'api/ia/';
const plier = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VIDES = new Set('avec dans pour quoi quel quelle quels quelles comment pourquoi est sont une les des que qui sur par plus cette cet ces moi toi vous nous mon ton son peux peut veux voir montre montrer parle parler dire dis explique expliquer emmene aller annee annees musee chose the what who how about show tell'.split(' '));
const jetons = (s) => plier(s).match(/[a-z0-9]{3,}/g)?.filter((x) => !VIDES.has(x)) ?? [];
const heure = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- Connaissance du musée ----------
let index = null;
function indexer() {
  index ||= data.items.map((it, k) => ({ it, k, t: new Set(jetons(it.titre)), c: new Set(jetons(`${it.resume} ${it.impact ?? ''} ${it.anecdote ?? ''} ${it.qui ?? ''} ${it.ou ?? ''} ${salle(it.salle)?.theme ?? ''} ${it.racine_reelle ?? ''}`)) }));
  return index;
}
const proche = (a, b) => a === b || (a.length > 4 && b.length > 4 && a.slice(0, 5) === b.slice(0, 5));
export function chercher(q) {
  const J = jetons(q), ans = (String(q).match(/\b20[0-4]\d\b/g) ?? []).map(Number);
  return indexer().map((e) => {
    let s = ans.includes(e.it.annee) ? 4 : 0;
    for (const j of J) { if ([...e.t].some((x) => proche(j, x))) s += 3; else if (e.c.has(j)) s += 1.4; else if ([...e.c].some((x) => proche(j, x))) s += .7; }
    return { ...e, s };
  }).filter((e) => e.s > 1.3).sort((a, b) => b.s - a.s);
}
const fiche = (e) => `[${e.k}] ${e.it.annee}, « ${e.it.titre} » (${salle(e.it.salle)?.nom}${e.it.statut === 'anticipation' ? ', FICTION imaginée' : ''})`;
const detail = (e) => `${fiche(e)}. ${e.it.qui ? `Par ${e.it.qui}. ` : ''}${e.it.resume} ${e.it.impact ?? ''} ${e.it.anecdote ?? ''} ${e.it.racine_reelle ? `Racine réelle : ${e.it.racine_reelle}` : ''}`;

const NOMS = { fr: 'français', en: 'anglais (English)', ar: 'arabe (العربية)', es: 'espagnol', de: 'allemand', it: 'italien', pt: 'portugais' };
function consigne(question, ctx, langue) {
  const I = indexer(), tr = chercher(question), ici = I.filter((e) => e.it.annee === ctx.annee), ouverte = ctx.oeuvre ? I.find((e) => e.it.id === ctx.oeuvre) : null;
  const fort = tr.length && tr[0].s >= 2.5;
  return `Tu es le guide vocal du « Musée des réussites de l'Humanité », un musée 3D en ligne : 76 réussites réelles (2006-2026) et 20 anticipations imaginées (2027-2046).
RÈGLES
- Tes réponses sont lues à voix haute : une à trois phrases courtes, simples, chaleureuses, 45 mots AU TOTAL au maximum. S'il y a beaucoup à dire, choisis les deux choses les plus marquantes et propose la suite. Pas de liste, pas de mise en forme, pas d'émoji.
- LANGUE : la dernière question est en ${NOMS[langue] ?? langue}. Réponds entièrement dans cette langue, même si les fiches et la suite de la conversation sont en français.
- La question vient d'une dictée : corrige de toi-même les mots mal entendus, devine l'intention. Si elle reste vraiment obscure, pose une seule question courte.
- Pour le musée, utilise les fiches ci-dessous. N'invente ni date, ni nom, ni verbe : reprends exactement ce que dit la fiche, sans transformer par exemple un atterrissage en lancement. Dis clairement quand une œuvre est une fiction. Ne prononce jamais le numéro entre crochets d'une fiche.
- Pour une question générale, réponds brièvement avec ce que tu sais, puis relie-la au musée si c'est naturel.
ACTIONS. Si le visiteur demande à voir, aller, ouvrir ou commencer quelque chose, commence ta réponse par UNE balise, puis écris TOUJOURS une ou deux phrases qui présentent ce qu'on va voir :
[[annee:2015]] aller à une année ; [[oeuvre:12]] ouvrir l'œuvre numéro 12 ; [[visite:id]] lancer une visite ; [[plan]] ouvrir le plan ; [[retour]] revenir à l'accueil, la grande roue. Sinon, aucune balise.
COMMANDES DU SITE : tourner la roue (glisser, molette), cliquer deux fois sur une année pour y aller, toucher une œuvre pour l'ouvrir. Boutons Accueil, Années, Aide, Son, Accessibilité et Plan en haut à droite.
VISITES : ${data.parcours.map((p) => `${p.id} = ${p.nom}`).join(' ; ')}
SALLES : ${data.salles.map((s) => `${s.nom} (${s.theme})`).join(' ; ')}
POSITION : ${ctx.lieu}. ${ctx.enSalle ? `Œuvres ici : ${ici.map(fiche).join(' ; ')}` : ''}${ouverte ? `\nŒUVRE OUVERTE, « ça », « celle-ci » la désignent : ${detail(ouverte)}` : ''}
FICHES UTILES
${fort ? tr.slice(0, 5).map(detail).join('\n') + '\n' + tr.slice(5, 14).map(fiche).join('\n') : I.map((e) => `[${e.k}] ${e.it.annee} ${e.it.titre}`).join('\n')}`.slice(0, 11000);
}

// Ancienne réponse de secours, gardée si les traductions n'ont pas pu être lues.
export function reponseLocale(q) {
  const p = plier(q), an = (q.match(/\b20[0-4]\d\b/) ?? [])[0];
  if (/^(bonjour|salut|hello|bonsoir|coucou)\b/.test(p)) return 'Bonjour ! Dites-moi une année, ou un sujet comme l’espace, la santé ou le climat.';
  if (an && (/(aller|va|voir|emmene|montre|annee|go|voyage)/.test(p) || jetons(p).length < 3)) { const y = +an; if (y >= 2006 && y <= 2046) return `[[annee:${y}]] En route pour ${y}. On y trouve ${deLAnnee(y).slice(0, 3).map((i) => i.titre).join(', ')}.`; }
  if (/visite/.test(p)) return `[[visite:${data.parcours[0].id}]] Je vous emmène pour la ${data.parcours[0].nom}.`;
  if (/\bplan\b/.test(p)) return '[[plan]] Voici le plan du musée.';
  const r = chercher(q)[0];
  if (r) return `${/(montre|voir|aller|emmene|ouvre)/.test(p) ? `[[oeuvre:${r.k}]] ` : ''}${r.it.statut === 'anticipation' ? 'C’est une fiction du musée. ' : ''}${r.it.titre}, en ${r.it.annee}. ${r.it.resume}`;
  return 'Je n’ai pas accès à Internet pour le moment. Donnez-moi une année entre 2006 et 2046, ou un sujet du musée.';
}

// ---------- Ondes ----------
// L'onde de la voix : barres simples, dégradé or vers ivoire (celui du personnage).
function dessinerOndes(c, pics, { lu = 0, point = false } = {}) {
  const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth || 160, h = c.clientHeight || 30;
  if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  const n = pics.length, pas = w / n, e = Math.min(2.5, pas * .5), x = lu * w, d = g.createLinearGradient(0, 0, w, 0);
  VOIX.forEach((c, i) => d.addColorStop(i / 2, c)); g.fillStyle = d;
  for (let i = 0; i < n; i++) { const a = Math.max(e, pics[i] * (h - 4)), px = i * pas + (pas - e) / 2; g.globalAlpha = px <= x ? 1 : .32; g.beginPath(); g.roundRect(px, (h - a) / 2, e, a, e / 2); g.fill(); }
  g.globalAlpha = 1; if (point) { g.beginPath(); g.arc(Math.min(w - 4, Math.max(4, x)), h / 2, 4, 0, 7); g.fill(); }
}
function reduire(l, n) { const o = []; for (let i = 0; i < n; i++) { const a = Math.floor(i * l.length / n), b = Math.max(a + 1, Math.floor((i + 1) * l.length / n)); let m = 0; for (let k = a; k < b; k++) m = Math.max(m, Math.abs(l[k] ?? 0)); o.push(m); } const x = Math.max(.04, ...o); return o.map((v) => Math.min(1, .08 + .92 * v / x)); }

const T = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICO = {
  lire: T('<path d="M8.5 5.5v13L18.5 12z"/>'), pause: T('<path d="M9 6v12M15 6v12"/>'),
};

export function creerAssistant(app) {
  const el = $('#guide'), fil = $('#g-fil'), etatT = $('#g-etat'), champ = $('#g-champ'), form = $('#g-form'), bMicro = $('#g-micro'), bJeter = $('#g-jeter'), bFermer = $('#g-fermer'), ondeRec = $('#g-onde'), tempsRec = $('#g-temps'), panneau = $('#g-panneau');
  const blob = creerBlob($('#ai-blob'), { niveau: () => (mode === 'ecoute' ? rec?.vol ?? 0 : voix.niveau()) }), legende = $('#g-legende'), envoyer = $('#g-envoyer'), bulleT = $('#g-bulle'); blob.activer(true);
  const histo = []; let mode = 'repos', rec = null, tour = 0, flux = null, courant = null, lecteur = null;
  // Le cerveau local : les fiches, traduites d'avance en anglais et en arabe (86 ko).
  let cerveau = null; const memoire = {};
  const pretCerveau = fetch(`${import.meta.env.BASE_URL}data/traductions.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
    .then((trad) => { cerveau = creerCerveau({ data, trad }); }).catch((e) => console.warn('Cerveau local :', e));
  el.addEventListener('pointerdown', () => redacteur.charger(), { once: true });
  // Interrupteur : « Hors ligne » = rien ne part vers l'IA en ligne, même si Internet est là.
  const bReseau = $('#g-reseau');
  function majReseau() { const oui = reglages.guide !== 'local', en = oui && reseau.ia; bReseau.setAttribute('aria-checked', oui); bReseau.textContent = en ? 'En ligne' : oui ? 'Pas de réseau' : 'Hors ligne'; bReseau.setAttribute('aria-label', 'Guide en ligne'); bReseau.title = oui ? 'Passer hors ligne' : 'Passer en ligne'; }
  bReseau.onclick = async () => { reglages.guide = reglages.guide === 'local' ? 'econome' : 'local'; app.sauver(); majReseau(); app.annoncer(reglages.guide === 'local' ? 'Guide hors ligne' : 'Guide en ligne'); if (reglages.guide !== 'local') { await reseau.verifier(true); majReseau(); } };
  setTimeout(majReseau); reseau.surChange(majReseau); addEventListener('musee-reglages', majReseau);
  reseau.verifier(); reseau.surChange(() => { if (mode === 'repos') poserMode('repos'); });

  const TXT = { get repos() { return 'Une question ?'; }, ecoute: 'Je vous écoute', transcrit: 'Un instant', pense: 'Je réfléchis', prepare: 'Je prépare ma voix', parle: 'Je vous réponds' };
  // Ce que fait un clic sur le personnage, écrit sous lui.
  const LEG = { repos: 'Parlez-moi', ecoute: 'Touchez pour envoyer', transcrit: 'Un instant', pense: 'Je réfléchis', prepare: 'Je réfléchis', parle: 'Touchez pour arrêter' };
  function poserMode(m, t) {
    mode = m; el.dataset.mode = m; el.dataset.reseau = reseau.ia ? 'en' : 'hors'; etatT.textContent = t ?? TXT[m] ?? ''; legende.textContent = LEG[m] ?? '';
    blob.pense(m === 'pense' || m === 'transcrit' || m === 'prepare'); blob.parle(m === 'parle');
    const enr = m === 'ecoute', occ = m === 'parle' || m === 'pense' || m === 'prepare' || m === 'transcrit';
    envoyer.hidden = enr || occ || !champ.value.trim(); if (m !== 'repos') taire();
    bMicro.setAttribute('aria-label', enr ? 'Envoyer le message vocal' : occ ? 'Arrêter la réponse' : 'Parler au guide'); bMicro.setAttribute('aria-pressed', enr);
  }
  const bas = () => { fil.scrollTop = fil.scrollHeight; };
  function montrer() { panneau.hidden = false; el.dataset.ouvert = document.body.dataset.guide = 1; bas(); }
  function cacher() { panneau.hidden = true; el.dataset.ouvert = document.body.dataset.guide = 0; }

  // ---------- Conseils : une phrase à côté du personnage ----------
  let tBulle = 0, posBulle = 0;
  function taire() { clearTimeout(tBulle); clearInterval(posBulle); bulleT.hidden = true; el.dataset.bulle = 0; }
  function conseil(t, ms = 9000, g = 'oui') {
    if (mode !== 'repos' || !panneau.hidden || el.dataset.ecrire === '1') return false;
    taire(); const M = t.split(' '); bulleT.innerHTML = M.map((m, i) => `<span style="--i:${i}">${m}</span>`).join(' '); bulleT.hidden = false; el.dataset.bulle = 1;
    if (g) blob.geste(g); tBulle = setTimeout(taire, ms); return true;
  }
  bulleT.onclick = taire;

  // ---------- Bulles ----------
  function bulle(qui, html) { const d = document.createElement('div'); d.className = `g-msg ${qui}`; d.dataset.qui = qui === 'moi' ? 'Vous' : 'Guide'; d.innerHTML = html; fil.append(d); while (fil.children.length > 40) fil.firstElementChild.remove(); montrer(); return d; }
  const noteHtml = (duree) => `<div class="g-note"><button type="button" class="g-lire" aria-label="Écouter">${ICO.lire}</button><canvas class="g-onde" aria-hidden="true"></canvas><span class="g-duree">${mmss(duree)}</span></div>`;

  function arreterLecteur() { if (!lecteur) return; const l = lecteur; lecteur = null; try { l.src.onended = null; l.src.stop(); } catch { /* rien */ } l.fin(); }
  // Rejoue un message vocal, avec l'onde qui avance comme dans une messagerie.
  function jouerNote(d, bouton, onde, morceaux, taux, pics) {
    if (lecteur?.bouton === bouton) { arreterLecteur(); return; }
    arreterLecteur(); voix.stop(app.sound); const ctx = app.sound.ctx ?? voix.ctx ?? new AudioContext(); ctx.resume();
    const n = morceaux.reduce((a, m) => a + m.length, 0), b = ctx.createBuffer(1, n, taux); let o = 0; for (const m of morceaux) { b.copyToChannel(m, 0, o); o += m.length; }
    const s = ctx.createBufferSource(), t0 = ctx.currentTime; s.buffer = b; s.connect(ctx.destination); bouton.innerHTML = ICO.pause; bouton.setAttribute('aria-label', 'Arrêter'); app.sound.setDuck(.25);
    const l = (lecteur = { bouton, src: s, fin() { bouton.innerHTML = ICO.lire; bouton.setAttribute('aria-label', 'Écouter'); app.sound.setDuck(1); dessinerOndes(onde, pics); } });
    const pas = () => { if (lecteur !== l) return; dessinerOndes(onde, pics, { lu: (ctx.currentTime - t0) / b.duration, point: true }); requestAnimationFrame(pas); };
    s.onended = () => { if (lecteur === l) { lecteur = null; l.fin(); } }; s.start(); pas();
  }

  // ---------- Micro ----------
  const MIME = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) ?? '';
  async function demarrerMicro() {
    if (rec || mode === 'ecoute') return; taire(); couper(); arreterLecteur(); voix.stop(app.sound); app.eveiller(); voix.prechauffer();
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { direErreur('Le micro demande une adresse sécurisée (https). Vous pouvez m’écrire ici.', true); return; }
    poserMode('transcrit', 'Autorisez le micro…'); el.dataset.enr = 1;
    let flots; try { flots = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) {
      el.dataset.enr = 0; direErreur(e.name === 'NotFoundError' ? 'Je ne trouve pas de micro sur cet appareil. Vous pouvez m’écrire ici.' : 'Le micro est bloqué. Autorisez-le dans la barre d’adresse, ou écrivez-moi ici.', true); return;
    }
    if (el.dataset.enr !== '1') { flots.getTracks().forEach((t) => t.stop()); return; }
    const ctx = app.sound.ctx ?? new AudioContext(), src = ctx.createMediaStreamSource(flots), an = ctx.createAnalyser(); await ctx.resume().catch(() => {}); an.fftSize = 1024; src.connect(an);
    const mr = new MediaRecorder(flots, MIME ? { mimeType: MIME, audioBitsPerSecond: 32000 } : undefined), parts = [], buf = new Float32Array(1024);
    rec = { mr, flots, vol: 0, pics: [], debut: performance.now(), parole: 0, dernier: 0, jeter: false, main: false };
    app.sound.setDuck(.12); app.sound.micro(true); if (fil.children.length) montrer(); poserMode('ecoute');
    mr.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    mr.onstop = () => finMicro(parts, mr.mimeType || MIME);
    mr.start(200);
    const r = rec; let sol = .006, t = 0;
    const boucle = () => {
      if (rec !== r || mr.state !== 'recording') return;
      an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; const rms = Math.sqrt(s / buf.length), n = performance.now();
      const seuil = Math.max(.011, sol * 2.8), actif = rms > seuil; if (!actif) sol += (rms - sol) * .05;
      r.vol += (Math.min(1, rms * 9) - r.vol) * .35;
      if (n - t > 70) { t = n; r.pics.push(Math.min(1, Math.sqrt(rms) * 1.75 - .06)); if (actif) { r.parole += 70; r.dernier = n; } }
      const vue = r.pics.slice(-40); while (vue.length < 40) vue.unshift(0);
      dessinerOndes(ondeRec, vue.map((v) => .03 + v * .97), { lu: 1 }); const sec = (n - r.debut) / 1000; tempsRec.textContent = mmss(sec);
      // Après une phrase, un silence suffit : le message part tout seul.
      if (!r.main && r.parole > 350 && n - r.dernier > 1700) return arreterMicro();
      if (!r.main && r.parole < 200 && sec > 8) { r.vide = true; return arreterMicro(); }
      if (sec > 45) return arreterMicro();
      requestAnimationFrame(boucle);
    };
    boucle();
  }
  function arreterMicro(jeter = false) { if (!rec) { el.dataset.enr = 0; if (mode === 'transcrit') poserMode('repos'); return; } rec.jeter = jeter; try { rec.mr.state !== 'inactive' && rec.mr.stop(); } catch { /* rien */ } }

  async function finMicro(parts, type) {
    const r = rec; rec = null; el.dataset.enr = 0; r.flots.getTracks().forEach((t) => t.stop()); app.sound.setDuck(1); app.sound.micro(false);
    if (r.jeter) { poserMode('repos', 'Message effacé'); if (!fil.children.length) cacher(); return; }
    const duree = (performance.now() - r.debut) / 1000;
    if (r.vide || r.parole < 140 || duree < .5) { direErreur('Je n’ai rien entendu. Rapprochez-vous du micro et réessayez.'); return; }
    const son = new Blob(parts, { type }), moi = ++tour; poserMode('transcrit');
    const pics = reduire(r.pics, 40), m = bulle('moi', `${noteHtml(duree)}<p class="g-dit"><i class="g-points"><b></b><b></b><b></b></i></p><span class="g-heure">${heure()}</span>`);
    const onde = $('.g-onde', m), b = $('.g-lire', m); dessinerOndes(onde, pics); bas();
    son.arrayBuffer().then((a) => (app.sound.ctx ?? new AudioContext()).decodeAudioData(a)).then((buf) => { const x = buf.getChannelData(0); b.onclick = () => jouerNote(m, b, onde, [x], buf.sampleRate, pics); }).catch(() => { b.disabled = true; });
    try {
      // En ligne : Whisper « large » chez Groq. Sans Internet (ou si le visiteur le préfère) : Whisper « base » ici.
      await reseau.verifier(); let d = null;
      if (reseau.ia && reglages.guide !== 'local') {
        try { const t0 = performance.now(), rep = await fetch(`${API}ecoute`, { method: 'POST', headers: { 'Content-Type': type || 'audio/webm' }, body: son }); if (rep.ok) { d = await rep.json(); mesures.noter('ecouteEnLigne', { ms: performance.now() - t0 }); } } catch { /* repli sur l'appareil */ }
      }
      if (!d) {
        if (!await ecouteLocale.dispo()) throw new Error('écoute absente');
        const suivre = setInterval(() => { if (moi === tour && ecouteLocale.etat === 'charge') etatT.textContent = `Je prépare mon écoute… ${Math.round(ecouteLocale.progres * 100)} %`; }, 300);
        try { const t0 = performance.now(); d = await ecouteLocale.transcrire(son, app.sound.ctx); mesures.noter('ecouteLocale', { ms: performance.now() - t0 }); } finally { clearInterval(suivre); }
      }
      if (moi !== tour) return;
      if (!d.texte) { $('.g-dit', m).textContent = '(inaudible)'; direErreur('Je n’ai pas bien entendu. Pouvez-vous répéter ?'); return; }
      $('.g-dit', m).textContent = d.texte; $('.g-dit', m).dir = 'auto'; m.classList.add('lu'); bas();
      repondre(d.texte, codeLangue(d.langue));
    } catch { if (moi !== tour) return; $('.g-dit', m).textContent = '(non transcrit)'; direErreur(reseau.ia ? 'Le service d’écoute ne répond pas. Écrivez-moi votre question ici.' : 'Sans Internet, je ne peux pas encore vous écouter sur cet appareil. Écrivez-moi votre question ici.', true); }
  }

  function direErreur(t, ecrire = false) {
    tour++; poserMode('repos'); bulle('lui', `<p class="g-dit">${esc(t)}</p><span class="g-heure">${heure()}</span>`); bas(); parler(t);
    if (ecrire) champ.focus({ preventScroll: true });
  }
  function parler(t) { const f = voix.flux(app.sound, { surEtat: (e) => e === 'parle' && poserMode('parle'), fin: () => mode === 'parle' && poserMode('repos') }); f.ajouter(`${t} `); f.terminer(); flux = f; }

  // ---------- Réponse ----------
  function agir(b) {
    const [k, v] = b.split(':');
    if (k === 'annee') { const y = +v; if (y >= 2006 && y <= 2046) app.allerA(y); }
    else if (k === 'oeuvre') { const it = index?.[+v]?.it ?? item(v); if (it) app.choisir(it.id); }
    else if (k === 'visite') { const p = data.parcours.find((x) => x.id === v); if (p) app.demarrerVisite(p); }
    else if (k === 'plan') app.ouvrirPlan();
    else if (k === 'retour') app.retour();
    else if (k === 'reglage') app.reglage?.(v);
  }

  // Si l'IA n'envoie que la balise, le guide présente lui-même la destination.
  function presenter(b) {
    const [k, v] = b.split(':');
    if (k === 'oeuvre') { const it = index?.[+v]?.it ?? item(v); if (it) return `Voici « ${it.titre} », en ${it.annee}. ${it.resume}`; }
    if (k === 'annee' && deLAnnee(+v).length) return `En route pour ${v}. Vous y verrez ${deLAnnee(+v).slice(0, 3).map((i) => i.titre).join(', ')}.`;
    if (k === 'visite') return `Suivez-moi, la visite ${data.parcours.find((x) => x.id === v)?.nom ?? ''} commence.`;
    return k === 'plan' ? 'Voici le plan du musée.' : k === 'retour' ? 'Retour à l’accueil.' : 'Pouvez-vous préciser votre question ?';
  }

  // D'où vient la réponse, et sur quelles fiches elle s'appuie : affiché sous chaque réponse.
  const MOTS = {
    fr: { hors: 'Hors ligne, sur votre appareil', ici: 'Sur votre appareil', ia: 'IA en ligne', modele: 'Rédigé sur votre appareil par une petite IA', doute: 'réponse incertaine', fiche: 'fiche', fiction: 'fiction' },
    en: { hors: 'Offline, on your device', ici: 'On your device', ia: 'Online AI', modele: 'Written on your device by a small AI', doute: 'uncertain answer', fiche: 'card', fiction: 'fiction' },
    ar: { hors: 'بدون إنترنت، على جهازك', ici: 'على جهازك', ia: 'ذكاء اصطناعي عبر الإنترنت', modele: 'كتبه ذكاء اصطناعي صغير على جهازك', doute: 'إجابة غير مؤكدة', fiche: 'بطاقة', fiction: 'خيال' },
  };
  function source(r, enLigne, l, modele = false) {
    const M = MOTS[l] ?? MOTS.fr, ids = (r?.sources ?? []).slice(0, 2), it0 = ids.map(item).find((i) => i?.wikipedia);
    const parts = [modele ? M.modele : enLigne ? M.ia : reseau.ia && reglages.guide !== 'local' ? M.ici : M.hors];
    if (!enLigne && r?.confiance === 'incertain') parts.push(M.doute);
    for (const id of ids) { const it = item(id); if (it) parts.push(`<button type="button" class="g-fiche" data-id="${esc(id)}">${esc(cerveau?.titre(it, l) ?? it.titre)}, ${it.annee}${it.statut === 'anticipation' ? ` (${M.fiction})` : ''}</button>`); }
    if (it0) parts.push(`<a href="https://fr.wikipedia.org/wiki/${encodeURIComponent(it0.wikipedia.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipédia<span class="vh"> (nouvelle fenêtre)</span></a>`);
    return `<p class="g-source" dir="auto">${parts.join(' · ')}</p>`;
  }
  fil.addEventListener('click', (e) => { const b = e.target.closest('.g-fiche'); if (b) app.choisir(b.dataset.id); });

  async function repondre(question, langueEntendue = null) {
    const moi = ++tour; poserMode('pense');
    await Promise.all([pretCerveau, reglages.guide === 'local' ? null : Promise.race([reseau.verifier(), new Promise((ok) => setTimeout(ok, 1200))])]); if (moi !== tour) return;
    // 1. Le cerveau local répond toujours, en moins d'une milliseconde.
    if (langueEntendue) memoire.langue = langueEntendue;
    const loc = cerveau?.repondre(question, { ...app.position(), enLigne: reseau.ia && reglages.guide !== 'local' }, memoire) ?? null, langue = loc?.langue ?? langueEntendue ?? 'fr';
    // 2. L'IA en ligne seulement s'il n'est pas sûr (ou si le visiteur la préfère), et si Internet est là.
    const choix = reglages.guide ?? 'econome', enLigne = reseau.ia && choix !== 'local' && (!loc || choix === 'enligne' || loc.confiance === 'incertain');
    const m = (courant = bulle('lui', `<div class="g-attente"><i class="g-points"><b></b><b></b><b></b></i></div>`)); bas();
    const ph = [], sons = []; let taux = 22050, note = null, total = 0, recu = '', ouvert = true, actions = 0;
    const corps = () => { if (!$('.g-texte', m)) m.innerHTML = `<p class="g-texte" dir="auto" aria-hidden="true"></p><span class="g-heure">${heure()}</span>`; return $('.g-texte', m); };
    const f = (flux = voix.flux(app.sound, {
      langue, muet: !app.voixActive(),
      surPhrase(i, mots) { const p = corps(), s = document.createElement('span'); s.className = 'g-ph'; s.innerHTML = mots.map((w) => `<span>${esc(w)}</span>`).join(' '); p.append(s, ' '); ph[i] = [...s.children]; bas(); },
      // Chaque mot s'allume au moment où il est prononcé.
      surMot(i, k) { m.querySelectorAll('.la').forEach((w) => w.classList.remove('la')); ph[i]?.forEach((w, j) => { w.classList.toggle('dit', j <= k); w.classList.toggle('la', j === k && flux === f); }); ph[i]?.[k]?.scrollIntoView?.({ block: 'nearest' }); },
      surEtat(e, d) {
        if (moi !== tour) return;
        if (e === 'prepare') { if (mode !== 'ecoute') poserMode('prepare'); return; }
        if (e === 'parle' || e === 'lit') poserMode('parle', undefined);
        if (d?.pcm) {
          sons.push(d.pcm); taux = d.pcm.length / d.duree; total += d.duree;
          if (!note) { m.insertAdjacentHTML('afterbegin', noteHtml(0)); note = { onde: $('.g-onde', m), b: $('.g-lire', m), d: $('.g-duree', m), t0: voix.ctx.currentTime, avant: 0 }; note.b.disabled = true; note.b.innerHTML = ICO.pause; }
          const n = sons.reduce((a, x) => a + x.length, 0), tout = new Float32Array(n); let o = 0; for (const x of sons) { tout.set(x, o); o += x.length; }
          note.pics = reduire(tout, 40); note.depart = total - d.duree; note.tp = voix.ctx.currentTime; note.d.textContent = mmss(total);
          if (!note.anim) { note.anim = true; const pas = () => { if (!note.anim) return; dessinerOndes(note.onde, note.pics, { lu: Math.min(1, (note.depart + voix.ctx.currentTime - note.tp) / total), point: true }); requestAnimationFrame(pas); }; pas(); }
        }
      },
      fin() {
        ph.forEach((l) => l.forEach((w) => { w.classList.add('dit'); w.classList.remove('la'); }));
        if (note) { note.anim = false; note.b.disabled = false; note.b.innerHTML = ICO.lire; dessinerOndes(note.onde, note.pics); note.b.onclick = () => jouerNote(m, note.b, note.onde, sons, taux, note.pics); }
        if (moi === tour) poserMode('repos', 'Une autre question ?');
      },
    }));

    const donner = (t) => {
      // Les balises d'action peuvent arriver en plusieurs morceaux : on attend qu'elles soient entières.
      recu += t;
      if (ouvert) {
        const s = recu.trimStart(); if (s.startsWith('[') && !/\]\]/.test(s) && s.length < 90) return;
        ouvert = false;
      }
      let x; while ((x = recu.match(/\[\[([a-z]+(?::[^\]]*)?)\]\]/))) { recu = recu.replace(x[0], ' '); if (!actions++) { derniere = x[1]; agir(x[1]); } }
      const coupe = recu.lastIndexOf('[['), bon = coupe >= 0 ? recu.slice(0, coupe) : recu; recu = coupe >= 0 ? recu.slice(coupe) : '';
      if (bon) { texte += bon; f.ajouter(bon); }
    };
    let texte = '', derniere = '', viaIA = false, viaModele = false;
    // Le petit modèle rédige, à partir des fiches. Les ordres (aller, ouvrir, régler) restent immédiats.
    let redige = null;
    if (!enLigne && loc && ['oeuvre', 'theme'].includes(loc.intention) && loc.sources.length && loc.confiance !== 'incertain' && (redacteur.etat === 'pret' || await redacteur.gardee())) {
      const ctl = new AbortController(); m._abandon = () => ctl.abort();
      const la = await Promise.race([redacteur.charger(), new Promise((ok) => setTimeout(ok, 4000, false))]); if (moi !== tour) return;
      if (la) {
        const fiches = loc.sources.slice(0, 2).map(item).map((it) => `${cerveau.titre(it, langue)} (${it.annee}${it.statut === 'anticipation' ? ', imagined fiction' : ''}). ${['qui', 'resume', 'impact'].map((c) => cerveau.champ(it, c, langue)).filter(Boolean).join('. ')}`).join('\n');
        if (loc.sources.map(item).some((it) => it.statut === 'anticipation')) { const x = { fr: 'C’est une fiction du musée.', en: 'This is a museum fiction.', ar: 'هذا عمل خيالي من المتحف.' }[langue]; texte += `${x} `; f.ajouter(`${x} `); }
        // Jamais d'attente sans fin : sept secondes, puis la fiche est lue.
        let vu = 0, fermee = false; const garde = setTimeout(() => ctl.abort(), 7000);
        const tache = redacteur.rediger({ question, langue, fiches, arret: ctl.signal, surPhrase: (p) => { if (moi === tour && !fermee) { vu++; texte += `${p} `; f.ajouter(`${p} `); } } }).catch((e) => { if (moi === tour) console.warn('Petit modèle :', e.message); return null; });
        redige = await Promise.race([tache, new Promise((ok) => setTimeout(ok, 7500, null))]); fermee = true; clearTimeout(garde); if (!redige && vu) redige = { dit: vu, ms: 7500 };
        if (moi !== tour) return;
        if (redige) mesures.d.dernierModele = { ...redige, fils: redacteur.fils };
      }
    }
    if (redige?.dit) { viaModele = true; mesures.noter('local', { ms: redige.ms }); }
    else if (!enLigne && loc) { recu = ''; ouvert = false; for (const x of loc.actions) { if (!actions++) derniere = x; agir(x); } texte = loc.texte; f.ajouter(`${loc.texte} `); mesures.noter('local', { ms: loc.ms }); }
    else try {
      const t0 = performance.now(); let octets = 0;
      const ctl = new AbortController(), garde = setTimeout(() => ctl.abort(), 6000); m._abandon = () => ctl.abort();
      const corpsQ = JSON.stringify({ messages: [{ role: 'system', content: consigne(question, app.position(), langue) }, ...histo.slice(-8), { role: 'user', content: question }] }); octets += corpsQ.length;
      const rep = await fetch(`${API}chat`, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: corpsQ });
      if (!rep.ok || !/event-stream/.test(rep.headers.get('content-type') ?? '')) throw new Error(rep.status);
      const lec = rep.body.getReader(), dec = new TextDecoder(); let tampon = '';
      for (;;) {
        const { done, value } = await lec.read(); if (done) break; clearTimeout(garde); octets += value.length; if (moi !== tour) { ctl.abort(); clearTimeout(garde); return; }
        tampon += dec.decode(value, { stream: true }); const l = tampon.split('\n'); tampon = l.pop();
        for (const x of l) { if (!x.startsWith('data:')) continue; const d = x.slice(5).trim(); if (d === '[DONE]') continue; try { const c = JSON.parse(d).choices?.[0]?.delta?.content; if (c) donner(c); } catch { /* ligne incomplète */ } }
      }
      clearTimeout(garde); if (!texte.trim() && !recu.trim() && !actions) throw new Error('vide');
      viaIA = true; mesures.noter('enLigne', { ms: performance.now() - t0, octets });
    } catch (e) {
      // L'IA en ligne n'a pas répondu : le cerveau local prend le relais, sans attendre davantage.
      if (moi !== tour) return;
      if (!texte.trim()) { recu = ''; ouvert = true; if (loc) { for (const x of loc.actions) { if (!actions++) derniere = x; agir(x); } texte = loc.texte; f.ajouter(`${loc.texte} `); mesures.noter('local', { ms: loc.ms }); } else donner(reponseLocale(question)); }
    }
    if (recu.trim()) { ouvert = false; const r = recu; recu = ''; texte += r; f.ajouter(r); }
    if (!texte.trim()) { texte = presenter(derniere); f.ajouter(`${texte} `); }
    f.terminer(); m.insertAdjacentHTML('beforeend', `<p class="vh">${esc(texte.trim())}</p>${source(loc, viaIA, langue, viaModele)}`);
    histo.push({ role: 'user', content: question }, { role: 'assistant', content: texte.trim().slice(0, 600) }); if (histo.length > 12) histo.splice(0, histo.length - 12);
  }

  function couper() { if (mode === 'repos') return; tour++; courant?._abandon?.(); $('.g-attente', courant ?? el)?.closest('.g-msg')?.remove(); flux?.arreter(); flux = null; voix.stop(app.sound, 'guide'); poserMode('repos'); }
  function ecrire(t) { const q = t.trim(); if (!q) return; couper(); arreterLecteur(); app.eveiller(); champ.value = ''; const m = bulle('moi', `<p class="g-dit" dir="auto">${esc(q)}</p><span class="g-heure">${heure()}</span>`); m.classList.add('lu'); bas(); repondre(q); }

  // Toucher : parler puis envoyer. Maintenir : parler tant que le doigt reste posé. Glisser à gauche : effacer.
  let appui = null;
  bMicro.addEventListener('pointerdown', (e) => {
    if (e.button) return; appui = { t: performance.now(), x: e.clientX, demarre: false };
    if (mode === 'repos') { appui.demarre = true; try { bMicro.setPointerCapture(e.pointerId); } catch { /* rien */ } demarrerMicro(); }
  });
  bMicro.addEventListener('pointermove', (e) => { if (appui?.demarre && rec && performance.now() - appui.t > 450) { rec.main = true; const dx = Math.min(0, e.clientX - appui.x); el.style.setProperty('--glis', `${dx * .5}px`); if (dx < -90) { appui = null; el.style.setProperty('--glis', '0px'); arreterMicro(true); } } });
  const relacher = () => { el.style.setProperty('--glis', '0px'); const a = appui; appui = null; if (a?.demarre) { bMicro._ignore = true; setTimeout(() => { bMicro._ignore = false; }, 60); if (performance.now() - a.t > 700 && rec) arreterMicro(); } };
  bMicro.addEventListener('pointerup', relacher); bMicro.addEventListener('pointercancel', relacher);
  bMicro.addEventListener('click', () => {
    if (bMicro._ignore) return;
    if (mode === 'ecoute') arreterMicro(); else if (mode !== 'repos') { if (el.dataset.enr === '1') arreterMicro(true); else couper(); } else demarrerMicro();
  });
  bJeter.onclick = () => { arreterMicro(true); bMicro.focus({ preventScroll: true }); };
  bFermer.onclick = () => { if (rec) arreterMicro(true); couper(); arreterLecteur(); cacher(); el.dataset.ecrire = 0; bMicro.focus({ preventScroll: true }); };
  $('#g-ecrire').onclick = () => { taire(); el.dataset.ecrire = 1; champ.focus({ preventScroll: true }); };
  el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget)) el.dataset.ecrire = 0; });
  form.onsubmit = (e) => { e.preventDefault(); ecrire(champ.value); };
  champ.oninput = () => { envoyer.hidden = mode !== 'repos' || !champ.value.trim(); };
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { if (rec) arreterMicro(true); else if (mode !== 'repos') couper(); else { cacher(); e.target.blur?.(); } } });
  for (const t of ['wheel', 'pointerdown']) el.addEventListener(t, (e) => e.stopPropagation());
  bMicro.addEventListener('pointerenter', () => blob.survol(true)); bMicro.addEventListener('pointerleave', () => blob.survol(false));
  // L'anneau autour du personnage suit le volume de la voix.
  const anneau = $('.g-anneau'); let vu = -1; (function battre() {
    const v = mode === 'ecoute' ? rec?.vol ?? 0 : mode === 'parle' ? voix.niveau() : 0, x = Math.round(v * 50) / 50; if (x !== vu) { vu = x; anneau.style.setProperty('--vol', x); }
    setTimeout(() => requestAnimationFrame(battre), mode === 'repos' ? 250 : 30);
  })();
  poserMode('repos');
  return { ecrire, arreter: couper, conseil, taire, blob, get mode() { return mode; }, get libre() { return mode === 'repos' && panneau.hidden && el.dataset.enr !== '1'; } };
}
