// Les premières secondes : le personnage naît du trou noir, salue, présente la visite,
// puis rejoint son coin. Un clic ou une touche passe tout de suite à la suite.
import { $ } from '../etat.js';
import { voix } from '../voix.js';

const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
const doigt = matchMedia('(pointer: coarse)').matches;
export const CONSEILS = {
  chrono: doigt ? 'Faites glisser la roue, puis touchez deux fois une année pour y entrer.' : 'Tournez la roue, puis cliquez deux fois sur une année pour y entrer.',
  station: doigt ? 'Touchez un objet : je vous raconte son histoire.' : 'Cliquez sur un objet : je vous raconte son histoire.',
};
const SALUT = `Bonjour, je suis votre guide. ${CONSEILS.chrono} Une question ? Touchez-moi et parlez.`;

export function creerAccueil({ guide, app, sound, reglages, trou }) {
  const rond = $('.g-corpsrond'), el = $('#guide'), mot = $('#intro'), blob = guide.blob, dits = new Set();
  let enCours = false, presse = null, salue = false, pret = false;

  // Il parle dès que le navigateur l'autorise, c'est-à-dire au premier geste du visiteur.
  function saluer(e) {
    if (salue || !pret || reglages.muet || !app.voixActive()) return;
    salue = true; if (e?.target?.closest?.('#guide, #barre') || !guide.libre) return;
    voix.lire(SALUT, sound);
  }

  async function jouer() {
    enCours = true; pret = true; voix.prevoir?.(SALUT);
    const pas = (ms) => Promise.race([attendre(ms), new Promise((ok) => { presse = ok; })]);
    const r = rond.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, t = trou();
    const g = Math.min(250, innerHeight * .3, innerWidth * .5) / r.width, dx = t.x - x0, dy = t.y - y0;
    if (reglages.calme) { document.body.dataset.intro = 2; enCours = false; await attendre(500); guide.conseil(`Bonjour, je suis votre guide. ${CONSEILS.chrono}`, 12000, null); dits.add('chrono'); return; }
    document.body.dataset.intro = 1; blob.loupe(Math.min(3, g)); const T = (x, y, s, z = 0) => `translate(${x}px, ${y}px) scale(${s}) rotate(${z}deg)`;
    // Naissance : un point de lumière sort de l'ombre du trou noir et grandit.
    const naitre = rond.animate([{ transform: T(dx, dy, .01), opacity: 0, filter: 'brightness(4)' }, { transform: T(dx, dy, g * .12), opacity: 1, filter: 'brightness(3)', offset: .25 }, { transform: T(dx, dy - 14, g * 1.12), filter: 'brightness(1.2)', offset: .78 }, { transform: T(dx, dy, g), opacity: 1, filter: 'none' }], { duration: 1300, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' });
    await pas(1150); blob.geste('pose'); mot.style.top = `${Math.min(innerHeight * .6, t.y + g * r.width * .5 + 4)}px`; mot.style.left = `${Math.max(0, 2 * t.x - innerWidth)}px`; mot.style.right = `${Math.max(0, innerWidth - 2 * t.x)}px`; mot.innerHTML = '<span>Bonjour !</span>'; mot.hidden = false; blob.geste('saut');
    $('.g-anneau').animate([{ opacity: .95, transform: 'scale(.6)' }, { opacity: 0, transform: 'scale(2.1)' }], { duration: 1300, easing: 'cubic-bezier(.1, .6, .3, 1)' });
    await pas(1150); mot.innerHTML = '<span>Je suis votre guide.</span>'; blob.geste('salut');
    await pas(1800); mot.hidden = true; blob.geste('vrille');
    // Envol : une courbe jusqu'à son coin, où il se pose.
    const vol = rond.animate([{ transform: T(dx, dy, g) }, { transform: T(dx * .72, dy - 60, g * .86), offset: .28, easing: 'cubic-bezier(.4, 0, .5, 1)' }, { transform: T(dx * .16, dy * .42, g * .42), offset: .72, easing: 'cubic-bezier(.3, 0, .4, 1)' }, { transform: 'none' }], { duration: 1150, easing: 'cubic-bezier(.5, 0, .6, 1)', fill: 'forwards' });
    naitre.cancel(); await vol.finished.catch(() => {}); vol.cancel(); blob.loupe(1); document.body.dataset.intro = 2; blob.geste('pose'); enCours = false;
    await attendre(350); if (guide.conseil(`${CONSEILS.chrono} Pour me parler, touchez-moi.`, 12000, null)) dits.add('chrono');
  }

  return {
    jouer, saluer,
    // Lien direct vers une année : pas d'intro, mais le guide salue au premier geste.
    armer() { pret = true; }, prevoir() { voix.prevoir?.(SALUT); },
    get enCours() { return enCours; },
    passer() { presse?.(); },
    // Un conseil par lieu, une seule fois ; « Aide » les redonne.
    lieu(e) { if (!dits.has(e) && CONSEILS[e] && !enCours) setTimeout(() => { if (document.body.dataset.etat === e && document.body.dataset.cartel !== '1' && guide.conseil(CONSEILS[e])) dits.add(e); }, e === 'station' ? 1400 : 600); },
  };
}
