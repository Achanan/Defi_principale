// Le petit modèle de langue (LFM2.5-350M, 4 bits, 229 Mo) : il rédige la réponse, sur l'appareil, à partir des fiches trouvées.
// Seul, il invente ; on ne lui pose donc jamais une question sans fiche, et chaque phrase est vérifiée :
// un nombre ou trop de mots absents des fiches, et c'est la fiche elle-même qui est lue.
import { Wllama, LoggerWithoutDebug } from '@wllama/wllama';
import { tokens } from './cerveau.js';
import wasm from '@wllama/wllama/esm/wasm/wllama.wasm?url';

const BASE = new URL(import.meta.env.BASE_URL, location.href).href, URL_M = `${BASE}ia/redac/lfm.gguf`;
const LANGUES = { fr: 'French', en: 'English', ar: 'Arabic' };
const nombres = (t) => (String(t).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/(\d)[\s  ,.](?=\d{3}(?!\d))/g, '$1').replace(/,/g, '.').match(/\d+(?:\.\d+)?/g) ?? []);
let w = null, pret = null, etat = 'froid';

export const redacteur = {
  get etat() { return etat; }, get fils() { return w?.getNumThreads?.() ?? 0; },
  async gardee() { try { return !!(await caches.match(URL_M)); } catch { return false; } },
  // Jamais de téléchargement en cachette : le modèle doit avoir été gardé dans Accessibilité.
  charger() {
    return pret ||= (async () => {
      const r = await caches.match(URL_M); if (!r) { pret = null; return false; }
      etat = 'charge'; w = new Wllama({ default: wasm }, { suppressNativeLog: true, logger: LoggerWithoutDebug });
      await w.loadModel([await r.blob()], { n_ctx: 1536, n_gpu_layers: 0, n_threads: self.crossOriginIsolated ? Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1 });
      etat = 'pret'; return true;
    })().catch((e) => { console.warn('Petit modèle :', e.message); etat = 'echec'; return false; });
  },
  // Rend les phrases au fil de l'eau. Faux si la première phrase n'est pas sûre.
  async rediger({ question, langue, fiches, surPhrase, arret }) {
    const ok = new Set(nombres(`${fiches} ${question}`)), t0 = performance.now();
    const flux = await w.createChatCompletion({
      stream: true, max_tokens: 90, temperature: 0, abortSignal: arret,
      messages: [{ role: 'system', content: `You are a museum guide. Answer in ${LANGUES[langue]}, in one or two short sentences, using only these museum cards:\n${fiches}` }, { role: 'user', content: question }],
    });
    let tampon = '', dit = 0, premier = 0, jetons = 0;
    // Fidélité : nombres tous présents, et au moins 85 % des mots porteurs de sens tirés des fiches ou de la question.
    const connus = new Set(tokens(`${fiches} ${question}`));
    const sure = (p) => { const t = tokens(p).filter((x) => !/^\d+$/.test(x)); return nombres(p).every((n) => ok.has(n)) && t.length > 0 && t.filter((x) => connus.has(x)).length / t.length >= .85; };
    const rendre = (p) => { p = p.trim(); if (!p) return true; if (!sure(p)) return false; surPhrase(p); dit++; return true; };
    for await (const c of flux) {
      const t = c.choices?.[0]?.delta?.content; if (!t) continue; premier ||= performance.now() - t0; jetons++; tampon += t;
      let m; while (dit < 2 && (m = tampon.match(/^([\s\S]{15,}?[.!?؟])\s/))) { tampon = tampon.slice(m[0].length); if (!rendre(m[1])) return { dit, refuse: true, premier, jetons, ms: performance.now() - t0 }; }
      if (dit >= 2) break;
    }
    // Une phrase coupée par la limite n'est pas dite.
    let refuse = false; if (dit < 2 && /[.!?؟]$/.test(tampon.trim())) refuse = !rendre(tampon);
    return { dit, refuse, premier, jetons, ms: performance.now() - t0 };
  },
};
