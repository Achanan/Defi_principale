// Préparer le musée pour une visite sans Internet. Le visiteur choisit ce qu'il garde, taille annoncée :
// le musée lui-même, l'écoute, et une voix par langue. Tout est rangé dans le cache du navigateur,
// où le service worker (public/sw.js) le retrouve quand le réseau manque.
import { lireInventaire } from '../voix.js';

const BASE = new URL(import.meta.env.BASE_URL, location.href).href;
const LISTE = `${BASE}sw-liste.json`;
let liste = null;
const lireListe = () => (liste ||= fetch(LISTE, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));

// Les paquets et leurs fichiers. Le moteur ONNX (wasm) sert à l'écoute comme aux voix : un seul exemplaire.
export async function paquets() {
  const l = await lireListe(), inv = await lireInventaire(); if (!l) return [];
  const p = [{ id: 'musee', fichiers: l.musee }];
  if (inv.ecoute) p.push({ id: 'ecoute', fichiers: [...l.moteur, 'ia/ecoute/encodeur.onnx', 'ia/ecoute/decodeur.onnx', 'ia/ecoute/jetons.json'] });
  if (inv.redac) p.push({ id: 'redac', fichiers: [...l.redac, 'ia/redac/lfm.gguf'] });
  for (const lg of ['fr', 'en', 'ar']) if (inv.voix?.[lg]) p.push({ id: `voix-${lg}`, fichiers: [...l.moteur, ...l.phonemes, `ia/voix/${lg}.onnx`, `ia/voix/${lg}.json`] });
  for (const x of p) x.taille = x.fichiers.reduce((a, f) => a + (l.tailles[f] ?? 0), 0);
  return p;
}

const cacheDe = (f) => (f.startsWith('ia/') ? 'musee-ia-1' : 'musee-paquet-1');
export async function etat(p) {
  try { const l = await lireListe(); let n = 0; for (const f of p.fichiers) if (await caches.match(BASE + f)) n += l.tailles[f] ?? 0; return n / Math.max(1, p.taille); } catch { return 0; }
}

// Télécharge ce qui manque, fichier par fichier, et annonce l'avancée en octets.
export async function preparer(p, surAvance) {
  navigator.storage?.persist?.().catch(() => {});
  const l = await lireListe(); let fait = 0;
  for (const f of p.fichiers) {
    const u = BASE + f, t = l.tailles[f] ?? 0;
    if (await caches.match(u)) { fait += t; surAvance?.(fait / p.taille); continue; }
    const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(`${f} : ${r.status}`);
    const lec = r.body.getReader(), morceaux = [];
    for (;;) { const { done, value } = await lec.read(); if (done) break; morceaux.push(value); fait += value.length; surAvance?.(Math.min(1, fait / p.taille)); }
    await (await caches.open(cacheDe(f))).put(u, new Response(new Blob(morceaux), { headers: Object.fromEntries(['Content-Type', 'Cross-Origin-Embedder-Policy', 'Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy'].filter((h) => r.headers.get(h)).map((h) => [h, r.headers.get(h)])) }));
  }
}

export async function oublier(p) {
  for (const f of p.fichiers) if (!/ort-wasm|piper_phonemize/.test(f) || p.id === 'musee') for (const c of ['musee-ia-1', 'musee-paquet-1']) await (await caches.open(c)).delete(BASE + f);
}
