import './style.css';
import * as THREE from 'three';
import { Sound, voice } from './audio.js';
import { World } from './world/engine.js';
import { reglages, appliquer, charger, data, item, salle, couleur, deLAnnee, souvenirs, esc, $ } from './etat.js';
import { cartel } from './ui/cartel.js';
import { plan } from './ui/plan.js';
import { Formes } from './ui/formes.js';
import { accent } from './world/engine.js';

const body = document.body, canvas = $('#scene'), sound = new Sound(reglages);
let formes = null, world = null, dial = null, cor = null, etat = 'seuil', annee = 2026, visite = null, retourFocus = null;
let dernierLabels = 0, gesteVu = false;
// Frise du bas : on garde une position flottante pour que les années défilent sous le curseur.
let rouePos = annee - 2006, roueDerniere = annee, roueTimer = 0, rouePrise = null, roueVitesse = 0, roueTemps = 0;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const pluriel = (y) => { const n = deLAnnee(y).length; return y > 2026 ? `${n} souvenir du futur` : `${n} réussite${n > 1 ? 's' : ''}`; };
function eclair() {
  if (reglages.calme) return;
  const e = $('#eclair'); if (!e) return;
  e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
}

const app = {
  sound,
  annoncer(t) { $('#annonce').textContent = ''; setTimeout(() => { $('#annonce').textContent = t; }, 60); },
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
  etat = body.dataset.etat = e;
  $('#seuil').hidden = e !== 'seuil'; $('#chrono').hidden = e !== 'chrono';
  $('#station').hidden = !(e === 'station' || e === 'voyage'); $('#pied').hidden = !(e === 'station' || e === 'voyage');
  if (e === 'station' || e === 'voyage') majAnnee(annee);
}
function majAnnee(y) {
  body.dataset.futur = y > 2026 ? 1 : 0; $('#station-t').textContent = y; $('#station-s').textContent = y > 2026 ? `${pluriel(y)}, entièrement imaginé` : pluriel(y);
  clearTimeout(roueTimer); rouePos = y - 2006; roueDerniere = y;
  $('#frise').value = y; $('#frise').dataset.v = rouePos; $('#frise').setAttribute('aria-valuetext', `${y}, ${pluriel(y)}`);
  $('#roue-annee').textContent = y; $('#f-moins').disabled = y <= 2006; $('#f-plus').disabled = y >= 2046;
}

// ---------- Frise des années (dans chaque salle) ----------
const roue = $('#roue'), frise = $('#frise');
const rouePas = () => clamp((roue.clientWidth - 20) / 12, 20, 90);
const roueActive = () => etat === 'station' && !cartel.ouvert && !plan.ouvert && !$('#reglages').open;
function roueApercu(pos, son = true) {
  rouePos = clamp(pos, 0, 40);
  const y = 2006 + Math.round(rouePos);
  frise.dataset.v = rouePos.toFixed(2); frise.value = y;
  frise.setAttribute('aria-valuetext', `${y}, ${pluriel(y)}`);
  $('#roue-annee').textContent = y;
  if (son && y !== roueDerniere) { sound.annee(y > roueDerniere ? 1 : -1, .45); roueDerniere = y; }
}
function roueArreter() {
  clearTimeout(roueTimer);
  const cible = clamp(Math.round(rouePos), 0, 40), y = 2006 + cible;
  roueApercu(cible, false); roueDerniere = y;
  roueTimer = setTimeout(() => { if (etat === 'station' && y !== annee) allerA(y, null, true); }, 130);
}
roue.addEventListener('pointerdown', (e) => {
  if (!roueActive() || (e.pointerType === 'mouse' && e.button !== 0)) return;
  clearTimeout(roueTimer); rouePrise = { x: e.clientX }; roueVitesse = 0; roueTemps = performance.now();
  roue.setPointerCapture(e.pointerId); roue.classList.add('prise'); e.preventDefault();
});
roue.addEventListener('pointermove', (e) => {
  if (!rouePrise) return;
  const now = performance.now(), dx = e.clientX - rouePrise.x; rouePrise.x = e.clientX;
  const delta = -dx / rouePas(), avant = rouePos;
  rouePos = clamp(rouePos + delta, 0, 40);
  roueVitesse = rouePos === avant ? 0 : delta / Math.max(8, now - roueTemps);
  roueTemps = now; roueApercu(rouePos); e.preventDefault();
});
function roueLacher() {
  if (!rouePrise) return;
  rouePrise = null; roue.classList.remove('prise');
  roueApercu(clamp(rouePos + clamp(roueVitesse * 140, -4, 4), 0, 40), false);
  roueArreter();
}
roue.addEventListener('pointerup', roueLacher);
roue.addEventListener('pointercancel', () => { if (!rouePrise) return; rouePrise = null; roue.classList.remove('prise'); roueArreter(); });
roue.addEventListener('wheel', (e) => {
  if (!roueActive()) return;
  e.preventDefault(); e.stopPropagation();
  const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
  roueApercu(clamp(rouePos + d * unit / 100, 0, 40));
  clearTimeout(roueTimer); roueTimer = setTimeout(roueArreter, 230);
}, { passive: false });
roueApercu(rouePos, false);

async function entrer(avecSon) {
  reglages.muet = !avecSon; appliquer(); majSon(); if (avecSon) await sound.start().catch(() => {});
  if (reglages.texte || !world) { ouvrirPlan(); return; }
  const h = decodeURIComponent(location.hash.slice(1)), it = item(h), y = it?.annee ?? (/^20\d\d$/.test(h) ? +h : null);
  if (y >= 2006 && y <= 2046) { annee = y; await plonger(y); if (it) ouvrirOeuvre(it.id); return; }
  ouvrirChrono();
}
function ouvrirChrono() {
  app.fermerCartel(false); quitterVisite(); world.show(dial); dial.dive = 0; dial.setYear(annee); dial.pos = dial.target; dial.last = annee - 2006;
  history.replaceState(null, '', location.pathname + location.search); dial.revele = true; poser('chrono'); choisirAnnee(annee); voice.preparer(); $('#annee').focus({ preventScroll: true });
}

// ---------- Chronographe ----------
function choisirAnnee(y) {
  annee = clamp(y, 2006, 2046); $('#annee').value = annee; $('#annee').setAttribute('aria-valuetext', `${annee}, ${pluriel(annee)}`);
  $('#partir-txt').textContent = `Partir en ${annee}`; $('#lecture-txt').textContent = `${annee} : ${pluriel(annee)}`;
  body.dataset.futur = annee > 2026 ? 1 : 0; $('#moins').disabled = annee <= 2006; $('#plus').disabled = annee >= 2046;
}
function tourner(y) { dial.setYear(y); choisirAnnee(dial.year); }
async function partir() { if (etat === 'chrono') { dial.settle(); choisirAnnee(dial.year); await plonger(annee); } }

async function plonger(y) {
  poser('plongee'); body.dataset.futur = y > 2026 ? 1 : 0; app.annoncer(`Départ pour ${y}`);
  if (reglages.calme) { $('#voile').classList.add('noir'); await attendre(300); world.show(cor); cor.place(y); }
  else {
    dial.intro = 1; dial.revele = true;
    for (let i = 0; i < 16; i++) { sound.tick(.4 + i / 27); await attendre(150 * .86 ** i + 16); } // remontage
    sound.warp(6.4);
    await anime(2.7, (k) => { dial.dive = k; if (k > .9) $('#voile').classList.add('noir'); });
    await attendre(180); world.show(cor); poser('voyage'); $('#voile').classList.remove('noir');
    majAnnee(clamp(y - 8, 2006, 2046)); await cor.go(y - 8, y, 4.6, true);
  }
  arriver(y);
}
const anime = (s, f) => new Promise((ok) => { let t = 0; const g = (_, dt) => { t = Math.min(1, t + dt / s); f(t); if (t >= 1) { crochets.delete(g); ok(); } }; crochets.add(g); });
const crochets = new Set();

// ---------- Voyage ----------
let voyageEnCours = false;
async function allerA(y, id = null, rapide = false) {
  y = clamp(y, 2006, 2046); if (voyageEnCours || etat === 'plongee') { if (etat === 'station' || etat === 'voyage') majAnnee(annee); return; }
  app.fermerCartel(false);
  if (etat !== 'station') { voyageEnCours = true; annee = y; await plonger(y); voyageEnCours = false; } else if (y !== annee) {
    voyageEnCours = true; const de = annee; annee = y; poser('voyage'); app.annoncer(`Voyage vers ${y}`);
    if (reglages.calme) { $('#voile').classList.add('noir'); await attendre(280); cor.place(y); }
    else { const dur = rapide ? clamp(.8 + Math.abs(y - de) * .055, .9, 2) : clamp(1.35 + Math.abs(y - de) * .09, 1.55, 3.7); sound.warp(dur); await cor.go(null, y, dur); }
    arriver(y, !id); voyageEnCours = false;
  }
  if (id) ouvrirOeuvre(id);
}
function arriver(y, focus = true) {
  annee = y; $('#voile').classList.remove('noir'); poser('station'); sound.arrive(); eclair(); history.replaceState(null, '', `#${y}`);
  deLAnnee(y).forEach((i) => i.statut === 'anticipation' && souvenirs.voir(i.id));
  $('#oeuvres').innerHTML = deLAnnee(y).map((i) => `<li style="--c:${couleur(i.salle)}"><button type="button" data-id="${i.id}"><b>${esc(i.titre)}</b><span>${esc(salle(i.salle).nom)}</span></button></li>`).join('');
  if (world.portrait && deLAnnee(y)[0]) cor.turnTo(deLAnnee(y)[0].id);
  app.majSauves(); majVisite(); if (focus) $('#station-t').focus({ preventScroll: true });
  app.annoncer(`${y}. ${pluriel(y)}.`);
}
function ouvrirOeuvre(id) {
  const it = item(id); if (!it) return; if (it.annee !== annee || etat !== 'station') { allerA(it.annee, id); return; }
  cor.fk < .02 || cor.setFocus(null); cor.focus = null; cor.setFocus(id); world.hoverId = null; sound.open(); cartel.ouvrir(it); history.replaceState(null, '', `#${id}`);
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
function ouvrirPlan() { plan.ouvrir(); if (world) world.flou = 1; $('#b-plan').setAttribute('aria-expanded', 'true'); $('#b-plan span').textContent = 'Fermer le plan'; $('#main').inert = $('#pied').inert = true; sound.setDuck?.(.6); if (cartel.ouvert) app.fermerCartel(false); }
function fermerPlan(rendre = true) { if (reglages.texte || !world) return; plan.fermer(); world.flou = 0; $('#b-plan').setAttribute('aria-expanded', 'false'); $('#b-plan span').textContent = 'Plan du musée'; $('#main').inert = $('#pied').inert = false; sound.setDuck?.(1); if (rendre) $('#b-plan').focus(); }
function majSon() { const b = $('#b-son'); b.setAttribute('aria-pressed', String(!reglages.muet)); $('span', b).textContent = reglages.muet ? 'Son coupé' : 'Son'; }
$('#b-son').onclick = async () => { reglages.muet = !reglages.muet; if (!reglages.muet) await sound.start().catch(() => {}); sound.apply(); appliquer(); majSon(); };
$('#b-plan').onclick = () => (plan.ouvert ? fermerPlan() : ouvrirPlan());
$('#saut').onclick = (e) => { e.preventDefault(); ouvrirPlan(); };
$('#b-reglages').onclick = () => {
  const d = $('#reglages'), c = (k, t, s = '') => `<label><span>${t}${s ? `<small>${s}</small>` : ''}</span><i data-forme="levier" aria-hidden="true"></i><input class="vh" type="checkbox" data-k="${k}" ${reglages[k] ? 'checked' : ''}></label>`;
  const r = (k, t) => `<label><span>${t}</span><span class="glis"><i data-forme="glissiere" aria-hidden="true"></i><input type="range" min="0" max="1" step="0.05" data-k="${k}" value="${reglages[k]}"></span></label>`;
  d.innerHTML = `<h2 id="reglages-t">Accessibilité et confort</h2>
    <label><span>Taille du texte</span><select data-k="taille">${[[1, 'Normale'], [1.15, 'Grande'], [1.3, 'Très grande'], [1.5, 'Maximale']].map(([v, n]) => `<option value="${v}" ${reglages.taille === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    ${c('dys', 'Police adaptée à la dyslexie')}${c('contraste', 'Contraste renforcé')}${c('calme', 'Réduire les animations', 'Pas de plongée ni d’accélération')}${c('figer', 'Figer les souvenirs', 'Ils ne se troublent plus avec le temps')}${c('texte', 'Version texte', 'Tout le musée sans la 3D')}
    ${r('volMusique', 'Volume de la musique')}${r('volEffets', 'Volume des effets')}<button type="button" class="f" id="r-fermer"><i data-forme="croix" aria-hidden="true"></i><span>Fermer</span></button>`;
  d.oninput = (e) => {
    const k = e.target.dataset.k; if (!k) return; reglages[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
    appliquer(); sound.apply(); if (world) world.calm = reglages.calme; if (formes) formes.calme = reglages.calme; if (k === 'texte') modeTexte();
  };
  $('#r-fermer', d).onclick = () => d.close(); d.onclick = (e) => { if (e.target === d) d.close(); }; d.showModal(); formes?.devant(); if (world) world.flou = .8; d.onclose = () => { if (world) world.flou = plan.ouvert ? 1 : 0; };
};
function modeTexte() {
  const t = reglages.texte || !world; body.classList.toggle('texte', t);
  if (t) { if (!plan.ouvert) ouvrirPlan(); } else if (plan.ouvert) { fermerPlan(false); if (etat === 'seuil') ouvrirChrono(); }
  $('#b-plan').hidden = t;
}

// ---------- Commandes ----------
$('#entrer-son').onclick = () => { voice.preparer(); entrer(true); }; $('#entrer-muet').onclick = () => { voice.preparer(); entrer(false); };
$('#partir').onclick = partir; $('#moins').onclick = () => tourner(annee - 1); $('#plus').onclick = () => tourner(annee + 1);
$('#annee').oninput = (e) => tourner(+e.target.value); $('#annee').onkeydown = (e) => { if (e.key === 'Enter') partir(); };
$('#f-moins').onclick = () => { clearTimeout(roueTimer); allerA(annee - 1, null, true); }; $('#f-plus').onclick = () => { clearTimeout(roueTimer); allerA(annee + 1, null, true); };
$('#frise').oninput = (e) => { if (etat === 'station') roueApercu(+e.target.value - 2006); }; $('#frise').onchange = () => { if (etat === 'station') roueArreter(); };
$('#retour').onclick = async () => { if (etat !== 'station') return; $('#voile').classList.add('noir'); await attendre(300); dial.intro = .35; ouvrirChrono(); $('#voile').classList.remove('noir'); };
$('#oeuvres').onclick = (e) => { const b = e.target.closest('button'); if (b) ouvrirOeuvre(b.dataset.id); };
$('#oeuvres').addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) cor.turnTo(e.target.dataset.id); });
addEventListener('keydown', (e) => {
  if ($('#reglages').open) return;
  if (e.key === 'Escape') { if (cartel.ouvert) app.fermerCartel(); else if (plan.ouvert) fermerPlan(); return; }
  if (e.target.matches('input,select,textarea') || plan.ouvert || e.ctrlKey || e.metaKey || e.altKey) return;
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
  if (etat === 'chrono') tourner(annee + d); else if (etat === 'station' && !cartel.ouvert) allerA(annee + d, null, true);
});

let prise = null, cumul = 0, molette = 0;
const ray = new THREE.Raycaster(), vise = (e) => { ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), world.active.camera); return ray; };
canvas.addEventListener('pointerdown', (e) => {
  if (!world) return;
  if (!gesteVu) { gesteVu = true; voice.preparer(); }
  prise = { x: e.clientX, y: e.clientY, d: 0 }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('prise');
});
canvas.addEventListener('pointermove', (e) => {
  if (!world) return;
  if (!prise) {
    if (e.pointerType === 'touch') return;
    if (etat === 'chrono') canvas.classList.toggle('vise', !!dial.pick(vise(e)));
    if (etat === 'station' && !cartel.ouvert) { const id = cor.pick(vise(e)); if (id !== world.hoverId) { world.hoverId = id; if (id) sound.hover(); canvas.classList.toggle('vise', !!id); } }
    return;
  }
  const dx = e.clientX - prise.x, dy = e.clientY - prise.y; prise.x = e.clientX; prise.y = e.clientY; prise.d += Math.abs(dx) + Math.abs(dy);
  if (etat === 'chrono') { dial.nudge(-dx / clamp(innerWidth * .085, 46, 130)); choisirAnnee(dial.year); }
  if (etat === 'station' && !cartel.ouvert) cor.look(dx * .0032, dy * .0022);
});
const lacher = (e) => {
  if (!prise) return; const p = prise; prise = null; canvas.classList.remove('prise');
  if (etat === 'chrono') { if (p.d < 6) { const y = dial.pick(vise(e)); if (y) tourner(y); } dial.settle(); choisirAnnee(dial.year); }
  else if (etat === 'station' && p.d < 8) { const id = cor.pick(vise(e)); if (id && id !== cartel.ouvert?.id) ouvrirOeuvre(id); else if (!id) app.fermerCartel(); }
};
canvas.addEventListener('pointerup', lacher); canvas.addEventListener('pointercancel', () => { prise = null; canvas.classList.remove('prise'); if (etat === 'chrono') dial.settle(); });
addEventListener('wheel', (e) => {
  // La molette fait tourner la roue partout dans la scène, sauf dans les panneaux qui défilent.
  if (plan.ouvert || cartel.ouvert || $('#reglages').open || e.target.closest?.('input, select, textarea, dialog')) return;
  e.preventDefault(); const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX, now = performance.now(); if (now - molette > 260) cumul = 0; molette = now; cumul += d;
  if (etat === 'chrono' && Math.abs(cumul) > 50) { tourner(annee + Math.sign(cumul)); cumul = 0; }
  if (etat === 'station' && !cartel.ouvert && Math.abs(cumul) > 220) { const s = Math.sign(cumul); cumul = 0; allerA(annee + s, null, true); }
}, { passive: false });

// ---------- Boucle ----------
function apresImage(t, dt) {
  crochets.forEach((f) => f(t, dt));
  const ya = etat === 'chrono' || etat === 'seuil' ? annee : clamp(2006 - cor.z / cor.D, 2006, 2046), ac = accent(ya);
  if (formes) { formes.couleur(ac); formes.frame(t, dt); } const hx = '#' + ac.getHexString(); if (hx !== teinteUi) { teinteUi = hx; document.documentElement.style.setProperty('--acc', hx); }
  if (etat === 'station' && !cartel.ouvert && t - dernierLabels > 1 / 32) {
    dernierLabels = t;
    const s = cor.current; if (!s) return; const lis = $('#oeuvres').children;
    let g = 0, dr = 0; const m = Math.min(124, innerWidth * .24), haut = innerHeight * .4;
    s.list.forEach((o, i) => {
      const li = lis[i]; if (!li) return; const p = cor.project(o, innerWidth, innerHeight), dedans = p.vis && p.x > m * .55 && p.x < innerWidth - m * .55;
      // Hors champ : l'étiquette se range au bord, du côté où se trouve l'œuvre.
      const x = dedans ? clamp(p.x, m, innerWidth - m) : p.cote < 0 ? m : innerWidth - m, y = dedans ? Math.min(p.y, innerHeight - 214) : haut + (p.cote < 0 ? g++ : dr++) * 92;
      li.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; li.classList.toggle('bord', !dedans); li.classList.toggle('gauche', p.cote < 0); li.classList.toggle('vise', world.hoverId === o.it.id);
    });
  }
}

let teinteUi = '';
async function init() {
  appliquer(); majSon(); voice.preparer(); cartel.init(app); plan.init(app);
  await charger(); app.majSauves();
  try { await Promise.all([document.fonts.load('80px "Julius Sans One"', '2026')]); } catch { /* police de secours */ }
  const q = new URLSearchParams(location.search).get('q');
  try {
    world = new World(canvas, { items: data.items, couleur, nettete: souvenirs.nettete, calm: reglages.calme, qualite: q === null ? null : clamp(+q, 0, 3) });
    dial = world.dial; cor = world.corridor; world.after = apresImage;
    dial.onTick = (y, dir) => { if (etat === 'chrono') sound.annee(dir, Math.max(.45, dial.speed ?? .45)); };
    cor.onGate = (y, d) => { majAnnee(y); sound.tick(d < 3 ? .9 : .5); if (d === 0) sound.bell(y > 2026 ? 5 : 0); };
    formes = new Formes($('#formes')); formes.calme = reglages.calme; formes.comptes(Array.from({ length: 41 }, (_, i) => deLAnnee(2006 + i).length));
    if (import.meta.env.DEV) window.__m = { world, dial, cor, app, allerA, ouvrirOeuvre, sound };
  } catch (err) { console.warn('3D indisponible, version texte', err); world = null; }
  if (!world || reglages.texte) modeTexte();
}
init().catch((e) => { console.error(e); $('#titre').textContent = 'Le musée n’a pas pu ouvrir'; $('.chapo').textContent = `${e.message}. Rechargez la page.`; });
