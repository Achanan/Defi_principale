import './style.css';
import * as THREE from 'three';
import { Sound } from './audio.js';
import { voix } from './voix.js';
import { World } from './world/engine.js';
import { reglages, appliquer, charger, data, item, salle, couleur, couleurObjet, deLAnnee, souvenirs, esc, $ } from './etat.js';
import { cartel } from './ui/cartel.js';
import { mesures } from './ia/mesures.js';
import { paquets, preparer, etat as etatPaquet, oublier as oublierPaquet } from './ia/horsligne.js';
import { plan } from './ui/plan.js';
import { Formes } from './ui/formes.js';
import { creerAssistant } from './ui/assistant.js';
import { creerAccueil } from './ui/accueil.js';
import { doubleAppui } from './ui/roue.js';
import { accent } from './world/engine.js';

const body = document.body, canvas = $('#scene'), sound = new Sound(reglages);
let formes = null, world = null, dial = null, cor = null, etat = 'seuil', annee = 2026, visite = null, retourFocus = null;
let dernierLabels = 0, tunnel = null, roue = null, guide = null, accueil = null, clavier = false, passage = false;
addEventListener('keydown', () => { clavier = true; }, true); addEventListener('pointerdown', () => { clavier = false; }, true);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const pluriel = (y) => { const n = deLAnnee(y).length; return y > 2026 ? `${n} souvenir du futur` : `${n} réussite${n > 1 ? 's' : ''}`; };
const app = {
  sound,
  annoncer(t) { $('#annonce').textContent = ''; setTimeout(() => { $('#annonce').textContent = t; }, 60); },
  allerA: (y) => allerA(y), ouvrirPlan: () => ouvrirPlan(), retour: () => $('#retour').click(),
  sauver: () => appliquer(),
  voixActive: () => reglages.voix !== false,
  // Un réglage demandé au guide, à la voix (« texte plus grand », « moins de mouvement »…).
  reglage(v) {
    if (v === 'taille+') reglages.taille = { 1: 1.15, 1.15: 1.3 }[reglages.taille] ?? 1.5;
    else if (v === 'taille0') reglages.taille = 1;
    else if (v === 'voix0') reglages.voix = false;
    else if (v in reglages) reglages[v] = true;
    majReglages(v);
  },
  eveiller() { reveiller(); },
  position: () => ({ annee: etat === 'station' ? annee : null, enSalle: etat === 'station', oeuvre: cartel.ouvert?.id ?? null, lieu: etat === 'station' ? `dans la salle de l'année ${annee}` : plan.ouvert ? 'devant le plan du musée' : `devant la grande roue, réglée sur ${annee}` }),
  majSauves() { const n = souvenirs.nombre; $('#sauves').textContent = n ? `${n} souvenir${n > 1 ? 's' : ''} sur 20 sauvé${n > 1 ? 's' : ''}` : ''; },
  fermerCartel(rendre = true) {
    if (!cartel.ouvert) return; const id = cartel.ouvert.id; cartel.fermer(); cor?.setFocus(null);
    if (etat === 'station') history.replaceState(null, '', `#${annee}`);
    if (rendre) (retourFocus?.isConnected ? retourFocus : $(`#oeuvres [data-id="${id}"]`))?.focus({ preventScroll: true });
    retourFocus = null;
  },
  async choisir(id, source) {
    const it = item(id); if (!it) return;
    if (reglages.texte || !world) { retourFocus = source; cartel.ouvrir(it); return; }
    fermerPlan(false); await allerA(it.annee, id);
  },
  get visite() { return visite && { i: visite.i, n: visite.p.etapes.length }; },
  etape: (d) => { sound.tick(.5); etape(d); },
  demarrerVisite(p) { visite = { p, i: 0 }; etape(0); },
};

// ---------- États ----------
function poser(e) {
  etat = body.dataset.etat = e; const salleVue = e === 'station';
  $('#chrono').hidden = !(e === 'chrono' || e === 'seuil'); $('#chrono').inert = e !== 'chrono';
  $('#station').hidden = !salleVue; $('#pied').hidden = !salleVue; $('#passer').hidden = e !== 'tunnel';
  if (salleVue) majAnnee(annee, true);
  mesurer(); accueil?.lieu(e);
}
// Hauteur du bandeau du bas : le guide, le sélecteur d'œuvres et les étiquettes se posent au-dessus.
let sol = 0, hauteurs = null;
function mesurer() {
  const e = !$('#pied').hidden ? $('#pied') : !$('#chrono').hidden ? $('.cadran') : null, h = e ? e.offsetHeight : 0;
  sol = innerHeight - h; document.documentElement.style.setProperty('--pied', `${h}px`);
  body.classList.toggle('une', uneSeule()); body.classList.toggle('court', innerHeight < 520);
  // Place libre pour les objets : sous l'en-tête, au-dessus du bandeau et des noms.
  if (world && e) cadrer(h); hauteurs = null;
}
function cadrer(h) { const c = innerHeight < 520, une = uneSeule(); world.marges = { haut: c ? 50 : une ? 110 : 88, bas: h + (c ? 34 : une ? 92 : 40) }; }
// La salle d'arrivée est cadrée avant d'être montrée : on mesure son bandeau sans l'afficher.
function cadrerSalle() { const p = $('#pied'), cache = p.hidden; if (cache) { p.style.visibility = 'hidden'; p.hidden = false; } roue?.taille(); const h = p.offsetHeight; if (cache) { p.hidden = true; p.style.visibility = ''; } cadrer(h); }
// Écran étroit ou bas : une seule œuvre nommée à la fois, avec « Œuvre 1 sur 5 ».
const uneSeule = () => innerWidth / innerHeight < .85 || innerWidth < 720 || innerHeight < 520;
new ResizeObserver(mesurer).observe($('#pied')); new ResizeObserver(mesurer).observe($('.cadran')); addEventListener('resize', mesurer);
function majAnnee(y, net = false) {
  body.dataset.futur = y > 2026 ? 1 : 0; $('#station-t').textContent = y; $('#station-s').textContent = y > 2026 ? `${pluriel(y)}, entièrement imaginé` : pluriel(y);
  roue?.poser(y, net);
}

// ---------- Roue des années (dans chaque salle) ----------
const roueActive = () => etat === 'station' && !plan.ouvert && !temps.ouvert && !$('#reglages').open && !$('#aide').open;
function choixRoue(y) {
  const f = $('#frise'), autre = y !== annee && etat === 'station';
  f.value = y; f.setAttribute('aria-valuetext', `${y}, ${pluriel(y)}`); $('#f-partir').textContent = `Aller en ${y}`; $('#f-partir').hidden = !autre;
}
function partirRoue(y) { if (etat !== 'station') return; if (y === annee) { app.annoncer(`Vous êtes déjà en ${y}.`); return; } roue.poser(y); allerA(y); }

function ouvrirChrono() {
  arme = null;
  app.fermerCartel(false); quitterVisite(); world.show(dial); dial.dive = 0; dial.setYear(annee); dial.pos = dial.target; dial.last = annee - 2006;
  history.replaceState(null, '', location.pathname + location.search); dial.poserAvance(1); poser('chrono'); choisirAnnee(annee);
  if (clavier) $('#annee').focus({ preventScroll: true });
}

// ---------- Chronographe ----------
function choisirAnnee(y) {
  annee = clamp(y, 2006, 2046); $('#annee').value = annee; $('#annee').setAttribute('aria-valuetext', `${annee}, ${pluriel(annee)}`);
  $('#partir').textContent = `Entrer en ${annee}`; $('#lecture-txt').textContent = `${annee} · ${pluriel(annee)}`;
  body.dataset.futur = annee > 2026 ? 1 : 0;
}
function tourner(y) { dial.setYear(y); choisirAnnee(dial.year); }
async function partir() { if (etat === 'chrono') { dial.settle(); choisirAnnee(dial.year); await plonger(annee); reprendre(); } }

async function plonger(y) {
  app.annoncer(`Départ pour ${y}`); body.dataset.futur = y > 2026 ? 1 : 0;
  if (reglages.calme) { poser('plongee'); $('#voile').classList.add('noir'); await attendre(300); cadrerSalle(); world.show(cor); cor.place(y); arriver(y); return; }
  await traverser(y === 2026 ? 2016 : 2026, y); arriver(y);
}
const anime = (s, f) => new Promise((ok) => { let t = 0; const g = (_, dt) => { t = Math.min(1, t + dt / s); f(t); if (t >= 1) { crochets.delete(g); ok(); } }; crochets.add(g); });
const crochets = new Set();

// ---------- Voyage ----------
let voyageEnCours = false, numero = 0, ensuite = null;
// Un seul passage, pour tous les voyages, tout droit : le lieu quitté s'ouvre devant nous, et la destination,
// visible au bout du tunnel, grandit jusqu'à remplir l'écran.
async function traverser(de, vers, accueilFinal = false) {
  const s = accueilFinal ? -1 : vers > de ? 1 : -1, depuis = world.active, dur = accueilFinal ? 4.4 : clamp(5.2 + Math.abs(vers - de) * .04, 5.2, 6.4);
  passage = false; const pret = accueilFinal ? null : cor.preparer(vers);
  $('#passer b').textContent = accueilFinal ? 'Accueil' : de; poser(depuis === dial ? 'plongee' : 'tunnel'); sound.warp(dur + 1.6, s);
  if (depuis === dial) { dial.poserAvance(1, Math.max(dial.reveal, .96)); await anime(2, (k) => { dial.dive = k; }); poser('tunnel'); }
  else { cor.tnet = 0; await anime(.9, (k) => { cor.elan = k * k * (3 - 2 * k); }); }
  tunnel.preparer(de, vers, s); tunnel.saisir(depuis.scene, depuis.camera, 'dep'); world.show(tunnel);
  const fin = tunnel.lancer(dur); if (passage) tunnel.hater();
  await pret; await attendre(60);
  // L'arrivée est mise en place, puis photographiée : c'est elle que l'on voit au bout du tunnel.
  const lieu = accueilFinal ? dial : cor, t = world.t;
  if (accueilFinal) { dial.dive = 0; dial.setYear(annee); dial.pos = dial.target; dial.last = annee - 2006; dial.poserAvance(1); cadrer(0); }
  else { cadrerSalle(); cor.place(vers); cor.tnet = cor.net = 0; }
  lieu.decal = 0; for (let i = 0; i < 10; i++) lieu.update(t, .5);
  tunnel.saisir(lieu.scene, lieu.camera, 'arr');
  await fin; lieu.decal = world.t - t; world.show(lieu);
}
async function allerA(y, id = null) {
  y = clamp(y, 2006, 2046);
  // Demandé pendant un voyage : on s'en souvient, et on y va dès l'arrivée.
  if (voyageEnCours || etat === 'plongee') { ensuite = { y, id }; return; }
  const n = ++numero;
  if (plan.ouvert) fermerPlan(false); temps.fermer(); app.fermerCartel(false);
  voyageEnCours = true;
  try {
    if (etat !== 'station') { annee = y; await plonger(y); }
    else if (y !== annee) {
      const de = annee; annee = y; app.annoncer(`Voyage vers ${y}`);
      if (reglages.calme) { $('#voile').classList.add('noir'); await attendre(280); cadrerSalle(); cor.place(y); arriver(y, !id); }
      else { await traverser(de, y); arriver(y, !id); }
    }
  } finally { if (n === numero) voyageEnCours = false; }
  if (n === numero && id && !ensuite) ouvrirOeuvre(id);
  if (n === numero) reprendre();
}
function reprendre() { const e = ensuite; ensuite = null; if (e && (e.id || e.y !== annee)) allerA(e.y, e.id); }
function arriver(y, focus = true) {
  annee = y; $('#voile').classList.remove('noir'); poser('station'); sound.arrive(); cor.tnet = 1; history.replaceState(null, '', `#${y}`);
  deLAnnee(y).forEach((i) => i.statut === 'anticipation' && souvenirs.voir(i.id));
  $('#oeuvres').innerHTML = deLAnnee(y).map((i) => `<li style="--c:${couleur(i.salle)}"><button type="button" data-id="${i.id}"><b>${esc(i.titre)}</b><span>${esc(salle(i.salle).nom)}</span></button></li>`).join('');
  const l0 = deLAnnee(y); oeuvreVue = world.portrait ? 0 : Math.floor((l0.length - 1) / 2); if (world.portrait && l0[0]) cor.turnTo(l0[0].id); majPages(l0.length);
  hauteurs = null; lmVu = 0; app.majSauves(); majVisite(); if (focus) $('#station-t').focus({ preventScroll: true });
  app.annoncer(`${y}. ${pluriel(y)}.`);
}
function ouvrirOeuvre(id) {
  const it = item(id); if (!it) return; if (it.annee !== annee || etat !== 'station') { allerA(it.annee, id); return; }
  cor.fk < .02 || cor.setFocus(null); cor.focus = null; cor.setFocus(id); world.hoverId = null; guide.taire(); sound.open(); cartel.ouvrir(it); history.replaceState(null, '', `#${id}`);
}

// ---------- Visites guidées ----------
async function etape(d) {
  if (!visite) return; visite.i = clamp(visite.i + d, 0, visite.p.etapes.length - 1); const it = item(visite.p.etapes[visite.i]);
  if (reglages.texte || !world) { retourFocus = document.activeElement; cartel.ouvrir(it); return; }
  if (plan.ouvert) fermerPlan(false); majVisite(); await allerA(it.annee, it.id); majVisite();
}
function quitterVisite() { visite = null; majVisite(); }
function majVisite() {
  const v = $('#visite'); v.hidden = !visite; if (!visite) return; const { p, i } = visite, n = p.etapes.length;
  v.innerHTML = `<p>${esc(p.nom)} : étape ${i + 1} sur ${n}</p><div><button type="button" class="f fleche" data-d="-1" aria-label="Étape précédente" ${i ? '' : 'disabled'}><i data-forme="gauche" aria-hidden="true"></i></button><button type="button" class="f fleche" data-d="1" aria-label="Étape suivante" ${i < n - 1 ? '' : 'disabled'}><i data-forme="droite" aria-hidden="true"></i></button><button type="button" class="f fleche" data-d="0" aria-label="Quitter la visite"><i data-forme="croix" aria-hidden="true"></i></button></div>`;
}
$('#visite').onclick = (e) => { const d = e.target.closest('button')?.dataset.d; if (d === undefined) return; if (d === '0') quitterVisite(); else { sound.tick(.5); etape(+d); } };

// ---------- Plan, réglages, son ----------
function ouvrirPlan() { temps.fermer(); plan.ouvrir(); if (world) world.flou = 1; $('#b-plan').setAttribute('aria-expanded', 'true'); $('#b-plan span').textContent = 'Fermer'; $('#main').inert = $('#pied').inert = true; sound.setDuck?.(.6); if (cartel.ouvert) app.fermerCartel(false); }
function fermerPlan(rendre = true) { if (reglages.texte || !world) return; plan.fermer(); world.flou = 0; $('#b-plan').setAttribute('aria-expanded', 'false'); $('#b-plan span').textContent = 'Plan'; $('#main').inert = $('#pied').inert = false; sound.setDuck?.(1); if (rendre) $('#b-plan').focus(); }
$('#b-plan').onclick = () => (plan.ouvert ? fermerPlan() : ouvrirPlan());
$('#saut').onclick = (e) => { e.preventDefault(); ouvrirPlan(); };
$('#b-reglages').onclick = () => {
  const d = $('#reglages'), c = (k, t, s = '') => `<label><span>${t}${s ? `<small>${s}</small>` : ''}</span><i data-forme="levier" aria-hidden="true"></i><input class="vh" type="checkbox" data-k="${k}" ${reglages[k] ? 'checked' : ''}></label>`;
  const r = (k, t) => `<label><span>${t}</span><span class="glis"><i data-forme="glissiere" aria-hidden="true"></i><input type="range" min="0" max="1" step="0.05" data-k="${k}" value="${reglages[k]}"></span></label>`;
  d.innerHTML = `<h2 id="reglages-t" tabindex="-1" autofocus>Accessibilité et confort</h2>
    <label><span>Taille du texte</span><select data-k="taille">${[[1, 'Normale'], [1.15, 'Grande'], [1.3, 'Très grande'], [1.5, 'Maximale']].map(([v, n]) => `<option value="${v}" ${reglages.taille === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    ${c('voix', 'Réponses du guide à voix haute')}${c('dys', 'Police adaptée à la dyslexie')}${c('contraste', 'Contraste renforcé')}${c('calme', 'Réduire les animations', 'Pas de plongée ni d’accélération')}${c('figer', 'Figer les souvenirs', 'Ils ne se troublent plus avec le temps')}${c('texte', 'Version texte', 'Tout le musée sans la 3D')}
    <label><span>Réponses du guide<small>Sur l’appareil d’abord : rien ne part sur Internet quand le guide sait répondre.</small></span><select data-k="guide">${[['econome', 'Sur l’appareil d’abord'], ['local', 'Toujours sur l’appareil'], ['enligne', 'IA en ligne d’abord']].map(([v, n]) => `<option value="${v}" ${reglages.guide === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    ${r('volMusique', 'Volume de la musique')}${r('volEffets', 'Volume des effets')}<section id="hl" aria-labelledby="hl-t"></section><button type="button" class="f" id="r-fermer"><i data-forme="croix" aria-hidden="true"></i><span>Fermer</span></button>`;
  d.oninput = (e) => {
    const k = e.target.dataset.k; if (!k) return; reglages[k] = e.target.type === 'checkbox' ? e.target.checked : k === 'guide' ? e.target.value : +e.target.value;
    majReglages(k);
  };
  horsLigneUI($('#hl', d));
  $('#r-fermer', d).onclick = () => d.close(); d.onclick = (e) => { if (e.target === d) d.close(); }; d.showModal(); if (world) world.flou = .8; d.onclose = () => { if (world) world.flou = plan.ouvert || temps.ouvert ? 1 : 0; };
};
function majReglages(k) { appliquer(); sound.apply(); if (world) world.calm = reglages.calme; if (formes) formes.calme = reglages.calme; if (k === 'texte') modeTexte(); }

// Visite sans Internet : ce qu'on garde sur l'appareil, taille annoncée, et ce que le guide a épargné.
const NOMS_PAQUETS = { musee: ['Le musée', '3D, images et narration des fiches'], ecoute: ['L’écoute', 'le guide comprend la voix sans Internet'], redac: ['La petite IA', 'elle rédige les réponses (LFM2.5, 350 M)'], 'voix-fr': ['Voix française', 'voix d’homme, embarquée'], 'voix-en': ['Voix anglaise', 'voix d’homme, embarquée'], 'voix-ar': ['Voix arabe', 'voix d’homme, embarquée'] };
const mo = (o) => (o >= 1e6 ? `${Math.round(o / 1e6)} Mo` : `${Math.max(1, Math.round(o / 1e3))} ko`);
async function horsLigneUI(el) {
  const m = mesures.d, n = m.local + m.enLigne;
  el.innerHTML = `<h3 id="hl-t">Visite sans Internet</h3><p class="desc">Gardez sur cet appareil ce dont le musée a besoin. Il marche ensuite sans réseau.</p><ul></ul>
    <p class="desc" id="hl-m">${n ? `Réponses du guide : ${m.local} sur votre appareil (${(m.msLocal / Math.max(1, m.local)).toFixed(1)} ms en moyenne), ${m.enLigne} en ligne. Données épargnées : environ ${mo(mesures.evites)}.` : 'Le guide n’a pas encore répondu.'}</p>`;
  const P = await paquets(), ul = $('ul', el); if (!P.length) { ul.innerHTML = '<li>Disponible sur la version en ligne du musée.</li>'; return; }
  for (const p of P) {
    const li = document.createElement('li'), [t, x] = NOMS_PAQUETS[p.id]; li.innerHTML = `<span><b>${t}</b><small>${x}, ${mo(p.taille)}</small></span><button type="button" class="f ligne"><span></span></button>`;
    ul.append(li); const b = $('button', li), s = $('button span', li);
    const maj = async () => { const v = await etatPaquet(p); b.dataset.pret = v > .999 ? 1 : 0; s.textContent = v > .999 ? 'Retirer' : 'Garder'; b.setAttribute('aria-label', `${v > .999 ? 'Retirer' : 'Garder'} : ${t}`); };
    b.onclick = async () => {
      if (b.dataset.pret === '1') { await oublierPaquet(p); maj(); return; }
      b.disabled = true; try { await preparer(p, (v) => { s.textContent = `${Math.round(v * 100)} %`; }); app.annoncer(`${t} : prêt sans Internet.`); } catch { s.textContent = 'Échec, réessayer'; } b.disabled = false; maj();
    };
    maj();
  }
}

$('#b-aide').onclick = () => {
  const d = $('#aide'), doigt = matchMedia('(pointer: coarse)').matches, L = [
    ['orbite', 'Choisissez une année', doigt ? 'Faites glisser la roue avec le doigt.' : 'Faites glisser la roue, ou utilisez la molette.'],
    ['droite', 'Entrez dans cette année', doigt ? 'Touchez l’année deux fois.' : 'Cliquez deux fois sur l’année, ou appuyez sur Entrée.'],
    ['gemme', 'Ouvrez un objet', 'Touchez-le pour lire son histoire. « Écouter » la lit à voix haute.'],
    ['', 'Parlez au guide', 'Touchez le personnage, posez votre question, il vous répond. Vous pouvez aussi lui écrire.']];
  d.innerHTML = `<h2 id="aide-t" tabindex="-1" autofocus>Comment visiter ?</h2><ol>${L.map(([f, t, x]) => `<li>${f ? `<i data-forme="${f}" aria-hidden="true"></i>` : '<i class="perso" aria-hidden="true"></i>'}<p><b>${t}</b>${x}</p></li>`).join('')}</ol>
    <p class="note">Le texte est trop petit, les animations vous gênent ? Ouvrez « Accessibilité ».</p>
    <div class="actions">${voix.dispo ? '<button type="button" class="f" id="a-lire" aria-pressed="false"><i data-forme="lecture" aria-hidden="true"></i><span>Écouter</span></button>' : ''}<button type="button" class="f" id="a-fermer"><i data-forme="croix" aria-hidden="true"></i><span>Fermer</span></button></div>`;
  const b = $('#a-lire', d), dire = (v) => { b?.setAttribute('aria-pressed', v); if (b) $('span', b).textContent = v ? 'Arrêter' : 'Écouter'; };
  if (b) b.onclick = () => { const lit = b.getAttribute('aria-pressed') === 'true'; dire(!lit); if (lit) voix.stop(sound, 'cartel'); else { reveiller(); voix.lire(`Comment visiter ? ${L.map(([, t, x]) => `${t}. ${x}`).join(' ')}`, sound, () => dire(false)); } };
  $('#a-fermer', d).onclick = () => d.close(); d.onclick = (e) => { if (e.target === d) d.close(); }; d.showModal(); if (world) world.flou = .8;
  d.onclose = () => { voix.stop(sound, 'cartel'); if (world) world.flou = plan.ouvert || temps.ouvert ? 1 : 0; };
};
$('#b-son').onclick = () => { reglages.muet = !reglages.muet; reglages.sonChoisi = true; appliquer(); if (!reglages.muet) sound.start().catch(() => {}); sound.apply(); majSon(); };
function majSon() { const b = $('#b-son'); b.setAttribute('aria-pressed', !reglages.muet); $('span', b).textContent = reglages.muet ? 'Son coupé' : 'Son'; }
function modeTexte() {
  const t = reglages.texte || !world; body.classList.toggle('texte', t);
  if (t) { if (!plan.ouvert) ouvrirPlan(); } else if (plan.ouvert) { fermerPlan(false); if (etat === 'seuil' && world) ouvrirChrono(); }
  $('#b-plan').hidden = t; document.documentElement.style.setProperty('--rv', t ? 1 : dial?.reveal ?? 1);
}

// ---------- Carte du temps : une galaxie, une étoile par année ----------
const temps = {
  get ouvert() { return !$('#temps').hidden; },
  ouvrir() {
    app.fermerCartel(false); const el = $('#temps'), P = [];
    // Une spirale parcourue à pas régulier : 2006 au cœur, 2046 au bord, jamais deux noms l'un sur l'autre.
    const L = [], rap = innerWidth < innerHeight ? 1.5 : .58, pt = (k) => { const a = -2.2 + k * Math.PI * 3.7, r = .3 + .7 * k; return [Math.cos(a) * r, Math.sin(a) * r]; };
    let lg = 0; for (let j = 0, q = pt(0); j <= 1200; j++) { const n = pt(j / 1200); lg += Math.hypot(n[0] - q[0], (n[1] - q[1]) * rap); L.push(lg); q = n; }
    for (let i = 0, j = 0; i <= 40; i++) { while (j < 1200 && L[j] < lg * i / 40) j++; const [x, y] = pt(j / 1200); P.push([50 + x * 44, 50 + y * 43]); }
    el.innerHTML = `<h2 id="temps-t" tabindex="-1">Toutes les années</h2><p id="t-info" aria-live="polite"><b>2006 à 2046</b><span>Une étoile par année. Touchez-en une pour y aller.</span></p>
      <div class="ciel"><canvas aria-hidden="true"></canvas><ul>${P.map(([x, y], i) => { const an = 2006 + i, l = deLAnnee(an); return `<li style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--t:${(5 + Math.min(7, l.length) * 1.5).toFixed(1)}px;--d:${(i * 18)}ms"><button type="button" data-y="${an}" class="${an > 2026 ? 'f2' : ''}" ${an === annee ? 'aria-current="true"' : ''} aria-label="${an}, ${pluriel(an)} : ${esc(l[0]?.titre ?? '')}"><i></i><b>${an}</b></button></li>`; }).join('')}</ul></div>
      <button type="button" class="f ligne" id="t-fermer"><i data-forme="croix" aria-hidden="true"></i><span>Fermer</span></button>`;
    el.hidden = false; if (world) world.flou = 1; $('#main').inert = $('#pied').inert = true; document.body.dataset.temps = 1;
    const info = (e) => { const y = +e.target.closest?.('[data-y]')?.dataset.y; if (!y) return; const l = deLAnnee(y); $('#t-info').innerHTML = `<b class="${y > 2026 ? 'f2' : ''}">${y}</b><span>${y > 2026 ? 'Fiction. ' : ''}${l.slice(0, 3).map((x) => esc(x.titre)).join(' · ')}${l.length > 3 ? ` · et ${l.length - 3} autres` : ''}</span>`; };
    el.onpointerover = info; el.onfocusin = info; this.tracer(P); (this._r = () => this.tracer(P), addEventListener('resize', this._r));
    (clavier ? $('[aria-current]', el) ?? $('#temps-t') : $('#temps-t')).focus({ preventScroll: true });
  },
  // Poussière d'étoiles le long de la spirale, puis le fil qui relie les années.
  tracer(P) {
    const c = $('#temps canvas'); if (!c) return; const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight, g = c.getContext('2d'); c.width = w * d; c.height = h * d; g.scale(d, d); g.globalCompositeOperation = 'lighter';
    let z = 7; const rd = () => (z = (z * 16807) % 2147483647) / 2147483647, X = (p) => p[0] / 100 * w, Y = (p) => p[1] / 100 * h;
    const co = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * .34); co.addColorStop(0, 'rgb(255 214 160 / .5)'); co.addColorStop(.18, 'rgb(240 150 80 / .2)'); co.addColorStop(1, 'transparent'); g.fillStyle = co; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const k = rd() * 40, a = Math.floor(k), f = k - a, A = P[a], B = P[Math.min(40, a + 1)], e = (rd() + rd() + rd() - 1.5) * (22 + k * 1.5); const t = rd(); g.globalAlpha = .08 + t * t * .5; g.fillStyle = k > 20 ? '#f6e7cc' : '#f0b768'; const s = .4 + t * 1.1; g.fillRect(X(A) * (1 - f) + X(B) * f + e, Y(A) * (1 - f) + Y(B) * f + (rd() - .5) * Math.abs(e) * 1.6, s, s); }
    g.globalAlpha = .4; g.lineWidth = 1; for (let i = 0; i < 40; i++) { g.strokeStyle = i >= 20 ? '#f6e7cc' : '#f0b768'; g.beginPath(); g.moveTo(X(P[i]), Y(P[i])); g.lineTo(X(P[i + 1]), Y(P[i + 1])); g.stroke(); }
  },
  fermer(rendre = false) { if (!this.ouvert) return; removeEventListener('resize', this._r); $('#temps').hidden = true; $('#temps').innerHTML = ''; document.body.dataset.temps = 0; if (world) world.flou = 0; $('#main').inert = $('#pied').inert = false; if (rendre) $('#b-temps').focus({ preventScroll: true }); },
};
$('#b-temps').onclick = () => temps.ouvrir();
$('#temps').onclick = (e) => { if (e.target.closest('#t-fermer')) { temps.fermer(true); return; } const y = e.target.closest('[data-y]')?.dataset.y; if (y) { temps.fermer(); allerA(+y); } };

// ---------- Commandes ----------
$('#partir').onclick = partir;
$('#annee').oninput = (e) => tourner(+e.target.value); $('#annee').onkeydown = (e) => { if (e.key === 'Enter') partir(); };
$('#frise').oninput = (e) => roue?.poser(+e.target.value); $('#frise').onkeydown = (e) => { if (e.key === 'Enter') partirRoue(roue.annee); };
$('#f-partir').onclick = () => partirRoue(roue.annee);
$('#retour').onclick = async () => {
  if (etat !== 'station' || voyageEnCours) return; app.fermerCartel(false);
  if (reglages.calme) { $('#voile').classList.add('noir'); await attendre(300); ouvrirChrono(); $('#voile').classList.remove('noir'); return; }
  voyageEnCours = true; try { await traverser(annee, annee, true); ouvrirChrono(); } finally { voyageEnCours = false; } reprendre();
};
$('#oeuvres').onclick = (e) => { const b = e.target.closest('button'); if (b) ouvrirOeuvre(b.dataset.id); };
$('#oeuvres').addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) cor.turnTo(e.target.dataset.id); });
function hater() { if (etat !== 'tunnel') return; passage = true; tunnel.hater(); }
addEventListener('keydown', (e) => {
  if ($('#reglages').open || $('#aide').open) return;
  if (etat === 'tunnel' && ['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); hater(); return; }
  if (e.key === 'Escape') { if (temps.ouvert) temps.fermer(true); else if (cartel.ouvert) app.fermerCartel(); else if (plan.ouvert) fermerPlan(); else if (etat === 'station') roue.poser(annee); return; }
  if (e.target.matches('input,select,textarea') || plan.ouvert || temps.ouvert || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!entre) return;
  if (etat === 'seuil' && ['ArrowDown', 'ArrowRight', 'Enter', ' ', 'Escape'].includes(e.key)) { accueil?.passer(); dial?.pousser(e.key === 'ArrowDown' || e.key === 'ArrowRight' ? .25 : 1); return; }
  if (e.key === 'Enter' && !e.target.closest('button,a,[role=dialog]')) { if (etat === 'chrono') partir(); else if (etat === 'station' && !cartel.ouvert) partirRoue(roue.annee); return; }
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
  if (etat === 'chrono') tourner(annee + d); else if (roueActive()) roue.pas(d);
});

let arme = null, oeuvreVue = 0, prise = null, cumul = 0, molette = 0, elanAccueil = false;
const tapChrono = doubleAppui();
const ray = new THREE.Raycaster(), vise = (e) => { ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), world.active.camera); return ray; };
canvas.addEventListener('pointerdown', (e) => {
  if (!world) return;
  if (etat === 'tunnel') { hater(); return; }
  prise = { x: e.clientX, y: e.clientY, d: 0, sx: 0, k: oeuvreVue }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('prise');
});
canvas.addEventListener('pointermove', (e) => {
  if (!world) return;
  if (!prise) {
    if (e.pointerType === 'touch') return;
    if (etat === 'chrono') canvas.classList.toggle('vise', !!dial.pick(vise(e)));
    if (etat === 'station' && !cartel.ouvert) { const id = cor.pick(vise(e)); if (id !== world.hoverId) { world.hoverId = id; if (id) sound.hover(); canvas.classList.toggle('vise', !!id); } }
    return;
  }
  const dx = e.clientX - prise.x, dy = e.clientY - prise.y; prise.x = e.clientX; prise.y = e.clientY; prise.d += Math.abs(dx) + Math.abs(dy); prise.sx += dx;
  if (etat === 'seuil' && entre) dial.pousser((Math.abs(dx) + Math.abs(dy)) / 520);
  if (etat === 'chrono') { dial.nudge(-dx / clamp(innerWidth * .085, 46, 130)); choisirAnnee(dial.year); }
  if (etat === 'station' && !cartel.ouvert) cor.look(dx * .0032, dy * .0022);
});
const lacher = (e) => {
  if (!prise) return; const p = prise; prise = null; canvas.classList.remove('prise');
  if (etat === 'chrono') {
    if (p.d < 6) {
      // Deux clics sur une année : le premier la choisit, le second y entre, quand on veut.
      const y = dial.pick(vise(e)), deux = tapChrono(e, y) ?? (y && y === arme && y === annee ? y : null);
      if (deux) { dial.setYear(deux); choisirAnnee(deux); partir(); return; }
      if (y) { arme = y; tourner(y); }
    } else arme = null;
    dial.settle(); choisirAnnee(dial.year);
  }
  else if (etat === 'seuil') { if (!entre) return; accueil?.passer(); if (p.d < 8) dial.pousser(1); }
  else if (etat === 'station' && uneSeule() && Math.abs(p.sx ?? 0) > 34 && !cartel.ouvert) tournerOeuvre(p.sx < 0 ? 1 : -1, p.k);
  else if (etat === 'station' && p.d < 8) { const id = cor.pick(vise(e)); if (id && id !== cartel.ouvert?.id) ouvrirOeuvre(id); else if (!id) app.fermerCartel(); }
};
canvas.addEventListener('pointerup', lacher); canvas.addEventListener('pointercancel', () => { prise = null; canvas.classList.remove('prise'); if (etat === 'chrono') dial.settle(); });
addEventListener('wheel', (e) => {
  // La molette ouvre l'accueil, puis fait tourner la roue partout dans la scène, sauf dans les panneaux.
  if (plan.ouvert || temps.ouvert || $('#reglages').open || $('#aide').open || e.target.closest?.('input, select, textarea, dialog, #guide, #cartel')) return;
  e.preventDefault(); const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1, d = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unit, now = performance.now();
  if (!entre) return;
  if (etat === 'seuil') { accueil?.passer(); dial?.pousser(clamp(d / 1100, -.12, .12)); molette = now; elanAccueil = true; return; }
  // L'élan qui a ouvert l'accueil ne doit pas faire tourner la roue : on attend que la molette se taise.
  const pause = now - molette; molette = now; if (elanAccueil) { if (pause < 220) return; elanAccueil = false; }
  if (etat === 'station') { if (roueActive()) roue.defiler(d); return; }
  if (pause > 260) cumul = 0; cumul += d;
  if (Math.abs(cumul) < 50) return; const s = Math.sign(cumul); cumul = 0;
  if (etat === 'chrono') tourner(annee + s);
}, { passive: false });

// ---------- Boucle ----------
function apresImage(t, dt) {
  crochets.forEach((f) => f(t, dt));
  const ya = etat === 'chrono' || etat === 'seuil' ? annee : clamp(world.active.annee, 2006, 2046), ac = accent(ya);
  if (world.active === dial && dial.reveal !== rvVu) { rvVu = dial.reveal; document.documentElement.style.setProperty('--rv', clamp(rvVu, 0, 1).toFixed(3)); if (etat === 'seuil' && rvVu > .6 && demarre) { poser('chrono'); choisirAnnee(annee); } }
  if (formes) { formes.couleur(ac); formes.frame(t, dt); } const hx = '#' + ac.getHexString(); if (hx !== teinteUi) { teinteUi = hx; document.documentElement.style.setProperty('--acc', hx);  }
  if (etat === 'station' && !cartel.ouvert && t - dernierLabels > 1 / 32) { dernierLabels = t; etiquettes(); }
}

// ---------- Noms des œuvres, posés sous chaque objet ----------
function etiquettes() {
  const s = cor.current; if (!s) return; const lis = $('#oeuvres').children, n = s.list.length, w = innerWidth, une = body.classList.contains('une');
  const P = s.list.map((o) => cor.project(o, w, innerHeight)); let ec = 260; for (let i = 1; i < n; i++) if (P[i].vis && P[i - 1].vis) ec = Math.min(ec, Math.abs(P[i].x - P[i - 1].x));
  const lm = une ? Math.min(300, w < 720 && innerHeight > 520 ? w - 184 : w * .5) : clamp(ec - 12, 116, 240), m = lm / 2 + 8; if (lm !== lmVu) { lmVu = lm; hauteurs = null; $('#oeuvres').style.setProperty('--lm', `${lm.toFixed(0)}px`); }
  // L'œuvre du milieu, celle que le visiteur regarde.
  let k = 0; s.list.forEach((o, i) => { if (Math.abs(o.a + cor.tyaw) < Math.abs(s.list[k].a + cor.tyaw)) k = i; }); if (k !== oeuvreVue) { oeuvreVue = k; majPages(n); }
  hauteurs ??= [...lis].map((l) => l.firstElementChild.offsetHeight);
  s.list.forEach((o, i) => {
    const li = lis[i]; if (!li) return; const p = P[i], loin = une ? i !== k : !p.vis || p.x < -20 || p.x > w + 20, bas = sol - hauteurs[i] - (une && n > 1 ? (innerHeight < 520 ? 34 : 54) : 4);
    const x = une ? w / 2 : clamp(p.x, m, w - m), y = Math.min(une && !p.vis ? bas : p.y, bas);
    const c = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; if (li._c !== c) { li._c = c; li.style.transform = c; }
    if (li._l !== loin) { li._l = loin; li.classList.toggle('loin', loin); } const v = world.hoverId === o.it.id; if (li._v !== v) { li._v = v; li.classList.toggle('vise', v); }
  });
}
let lmVu = 0;
function majPages(n) { const p = $('#pages'); p.hidden = n < 2; if (n < 2) return; $('p', p).textContent = `Œuvre ${oeuvreVue + 1} sur ${n}`; $('[data-p="-1"]', p).disabled = oeuvreVue === 0; $('[data-p="1"]', p).disabled = oeuvreVue === n - 1; }
function tournerOeuvre(d, de = oeuvreVue) { const l = cor.current?.list; if (!l) return; const k = clamp(de + d, 0, l.length - 1); cor.turnTo(l[k].it.id); sound.tick(.3); }
$('#pages').onclick = (e) => { const d = e.target.closest('button')?.dataset.p; if (d) tournerOeuvre(+d); };

let teinteUi = '', rvVu = -1;

// ---------- Démarrage ----------
// Le navigateur exige un geste pour le son : le premier geste, quel qu'il soit, lance la musique.
let demarre = false, eveille = false;
function reveiller(e) { if (e?.target?.closest?.('#lien-eroom')) return; if (!reglages.muet && !(eveille && sound.ctx?.state === 'running')) { eveille = true; sound.start().catch(() => {}); } accueil?.saluer(e); }

// Les navigateurs interdisent le son avant un geste : on attend « Cliquez pour entrer ».
let entre = true;
function entree() {
  entre = false; body.dataset.entree = 1; dial._attente = Infinity;
  return new Promise((ok) => {
    const f = (e) => { if (e.target?.closest?.('#lien-eroom')) return; if (e.type === 'keyup' && ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return; removeEventListener('click', f, true); removeEventListener('keyup', f, true); entre = true; delete body.dataset.entree; ok(e); };
    addEventListener('click', f, true); addEventListener('keyup', f, true);
  });
}

async function init() {
  if (!reglages.sonChoisi) reglages.muet = false;
  // Carte graphique saturée : le dessin est perdu. On recharge au même endroit, au plus une fois par minute.
  canvas.addEventListener('webglcontextlost', () => {
    try { if (Date.now() - +(sessionStorage.perdu ?? 0) < 60e3) return; sessionStorage.perdu = Date.now(); } catch { return; }
    setTimeout(() => location.reload(), 1500);
  });
  appliquer(); majSon(); voix.preparer(); cartel.init(app); plan.init(app);
  for (const t of ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend']) addEventListener(t, reveiller, { capture: true, passive: true });
  await charger(); app.majSauves(); guide = creerAssistant(app); accueil = creerAccueil({ guide, app, sound, reglages, trou: () => { if (dial) { dial.update(world.t, .001); const p = dial.soleilEcran(innerWidth, innerHeight); if (Number.isFinite(p.x + p.y)) return p; } return { x: innerWidth / 2, y: innerHeight * .4 }; } });
  try { await Promise.all([document.fonts.load('80px "Julius Sans One"', '2026')]); } catch { /* police de secours */ }
  const q = new URLSearchParams(location.search).get('q');
  try {
    world = new World(canvas, { items: data.items, couleur: couleurObjet, nettete: souvenirs.nettete, calm: reglages.calme, qualite: q === null ? null : clamp(+q, 0, 3) });
    dial = world.dial; cor = world.corridor; tunnel = world.tunnel;
    dial.onTick = (y, dir) => { if (etat === 'chrono') sound.annee(dir, Math.max(.45, dial.speed ?? .45)); };
    tunnel.onAnnee = (y, fin) => { $('#passer b').textContent = y; sound.annee(tunnel.sens, 1); if (fin) sound.bell(y > 2026 ? 5 : 0); };
    formes = new Formes(); formes.calme = reglages.calme;
    roue = formes.ajouterRoue($('#roue')); roue.actif = roueActive; roue.ici = () => annee; roue.surChoix = choixRoue; roue.surPartir = partirRoue; roue.surCran = (y, s, f) => { if (etat === 'station') sound.annee(s, Math.max(.4, f)); };
    await Promise.all([world.prechauffer(), guide.blob.prepare]); world.after = apresImage;
    if (import.meta.env.DEV) window.__m = { world, dial, cor, tunnel, roue, app, allerA, ouvrirOeuvre, sound, guide, voix };
  } catch (err) { console.warn('3D indisponible, version texte', err); world = null; }
  demarre = true; requestAnimationFrame(() => requestAnimationFrame(pret));
  if (!world || reglages.texte) { body.dataset.intro = 2; modeTexte(); return; }
  // Lien direct vers une année ou une œuvre, sinon l'accueil s'ouvre de lui-même en fondu.
  const h = decodeURIComponent(location.hash.slice(1)), it = item(h), y = it?.annee ?? (/^20\d\d$/.test(h) ? +h : null);
  if (y >= 2006 && y <= 2046) { annee = y; accueil.armer(); dial.lever = 1; dial.poserAvance(1); await attendre(500); voyageEnCours = true; try { await plonger(y); } finally { voyageEnCours = false; } if (it) ouvrirOeuvre(it.id); body.dataset.intro = 2; suite(); return; }
  poser('seuil'); choisirAnnee(annee); accueil.prevoir(); const geste = await entree();
  dial._attente = reglages.calme ? .4 : 4.1; dial.revele = true; accueil.jouer().then(suite, suite); reveiller(geste);
}

// Le reste se prépare pendant que le visiteur découvre l'accueil.
function suite() {
  setTimeout(async () => {
    // La roue du bas reçoit sa taille avant d'être montrée.
    const p = $('#pied'); if (p.hidden) { p.style.visibility = 'hidden'; p.hidden = false; roue.taille(); p.hidden = true; p.style.visibility = ''; }
    await roue.prepare; await world.prechaufferSuite();
  }, 400);
}

// L'écran d'attente s'efface quand la scène est prête, et au plus tard après dix secondes.
function pret() { body.classList.add('pret'); }
setTimeout(pret, 10000);
// Service worker : le musée s'ouvre sans Internet (version construite seulement).
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Hors ligne indisponible :', e.message)));
init().catch((e) => { pret(); console.error(e); $('#annonce').textContent = `Le musée n’a pas pu ouvrir : ${e.message}`; });
