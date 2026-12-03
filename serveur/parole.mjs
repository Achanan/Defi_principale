// La voix du guide : POST /api/ia/voix { texte, langue, vitesse, premiere } -> son WAV.
import { Worker } from 'node:worker_threads';
import { existsSync } from 'node:fs';

const dossier = new URL('../modeles/voix', import.meta.url).pathname, NOM = process.env.VOIX_GUIDE || 'M3';
export const LANGUES = ['fr', 'en', 'ar', 'es', 'de', 'it', 'pt', 'nl', 'pl', 'ro', 'ru', 'tr', 'uk', 'sv', 'da', 'fi', 'el', 'cs', 'hu', 'hi', 'ja', 'ko', 'vi', 'id', 'bg', 'hr', 'sk', 'sl', 'et', 'lv', 'lt'];
export const presente = () => existsSync(`${dossier}/onnx/vector_estimator.onnx`) && existsSync(`${dossier}/voice_styles/${NOM}.json`);

// Une seule voix en mémoire, même quand Vite recharge sa configuration.
const E = (globalThis.__paroleMusee ??= { w: null, n: 0, att: new Map(), essais: 0 });
export function demarrer() {
  if (E.w || E.essais > 3 || !presente()) return;
  E.essais++; const w = (E.w = new Worker(new URL('./parole.worker.mjs', import.meta.url), { workerData: { dossier, voix: NOM } })); w.unref();
  const perdu = (e) => { if (E.w === w) E.w = null; for (const a of E.att.values()) a.non(e); E.att.clear(); w.terminate(); };
  w.on('error', (e) => { console.warn('[voix]', e.message); perdu(e); });
  w.on('message', (m) => {
    if (m.type === 'pret') { E.essais = 0; return; }
    if (m.type === 'echec') { console.warn('[voix]', m.erreur); return perdu(new Error(m.erreur)); }
    const a = E.att.get(m.id); E.att.delete(m.id); m.type === 'son' ? a?.ok(m) : a?.non(new Error(m.erreur ?? 'annulé'));
  });
}

// Les phrases déjà dites sont gardées : réécouter un cartel ne coûte rien.
const garde = new Map();
export async function dire({ texte, langue, vitesse, premiere }, signal) {
  const cle = `${langue}|${vitesse}|${texte}`; if (garde.has(cle)) return garde.get(cle);
  demarrer(); if (!E.w) throw Object.assign(new Error('voix absente'), { code: 503 });
  if (E.att.size > 24) throw Object.assign(new Error('voix occupée'), { code: 503 });
  const id = ++E.n, w = E.w; signal.addEventListener('abort', () => E.att.has(id) && w.postMessage({ annule: id }), { once: true });
  const s = await new Promise((ok, non) => { E.att.set(id, { ok, non }); w.postMessage({ id, texte, langue, vitesse: 1.05 * vitesse, pas: premiere ? 4 : 5 }); });
  let max = .05; for (const v of s.pcm) max = Math.max(max, Math.abs(v)); const g = Math.min(4, .82 / max), b = Buffer.alloc(44 + s.pcm.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + s.pcm.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(s.taux, 24); b.writeUInt32LE(s.taux * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(s.pcm.length * 2, 40);
  for (let i = 0; i < s.pcm.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s.pcm[i] * g)) * 32767), 44 + i * 2);
  garde.set(cle, b); if (garde.size > 60) garde.delete(garde.keys().next().value);
  return b;
}
