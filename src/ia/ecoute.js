// L'écoute sur l'appareil : le son du micro passe à 16 kHz, puis au travailleur Whisper (ecoute.worker.js).
import { lireInventaire } from '../voix.js';

const BASE = new URL(import.meta.env.BASE_URL, location.href).href;
let w = null, n = 0, etat = 'froid', essais = 0;
const att = new Map(), attentes = [];

function bilan(e) { etat = e; attentes.splice(0).forEach((f) => f()); }

export const ecouteLocale = {
  progres: 0,
  get etat() { return etat; },
  // Installée par « npm run ia » ? Déjà gardée par le navigateur ?
  async dispo() { return (await lireInventaire()).ecoute > 0; },
  async gardee() { try { return !!(await caches.match(`${BASE}ia/ecoute/decodeur.onnx`)); } catch { return false; } },
  charger() {
    if (etat !== 'froid') return; etat = 'charge'; essais++;
    try { w = new Worker(new URL('./ecoute.worker.js', import.meta.url), { type: 'module' }); } catch { bilan('echec'); return; }
    w.onerror = (e) => { console.warn('Écoute embarquée :', e.message || 'chargement interrompu'); w.terminate(); w = null; if (essais < 3) { etat = 'froid'; this.charger(); } else bilan('echec'); };
    w.onmessage = ({ data: d }) => {
      if (d.type === 'pret') bilan('pret');
      else if (d.type === 'echec') { console.warn('Écoute embarquée indisponible :', d.erreur); bilan('echec'); }
      else if (d.type === 'progres') this.progres = d.p;
      else { const a = att.get(d.id); att.delete(d.id); d.type === 'texte' ? a?.ok(d) : a?.non(new Error(d.erreur)); }
    };
    w.postMessage({ type: 'base', base: BASE });
  },
  attendre(ms) { if (etat !== 'charge') return Promise.resolve(); return new Promise((ok) => { attentes.push(ok); setTimeout(ok, ms); }); },
  // son : le Blob enregistré par le micro. Rend { texte, langue, confiance, ms }.
  async transcrire(son, ctx) {
    this.charger(); await this.attendre(120000); if (etat !== 'pret') throw new Error('écoute indisponible');
    const pcm = await en16k(son, ctx), id = ++n;
    return new Promise((ok, non) => { att.set(id, { ok, non }); w.postMessage({ type: 'dire', id, son: pcm }, [pcm.buffer]); });
  },
};

// Whisper attend un son mono à 16 kHz, 30 secondes au plus.
async function en16k(son, ctx) {
  const c = ctx ?? new AudioContext(), buf = await c.decodeAudioData(await son.arrayBuffer());
  const n = Math.min(480000, Math.ceil(buf.duration * 16000)), off = new OfflineAudioContext(1, n, 16000), s = off.createBufferSource();
  s.buffer = buf; s.connect(off.destination); s.start();
  return new Float32Array((await off.startRendering()).getChannelData(0));
}
