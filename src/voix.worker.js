// Voix d'homme embarquée (Piper), dans le navigateur, sans serveur ni Internet : phonèmes puis synthèse.
// Une voix par langue (français, anglais, arabe), chargée seulement quand on en a besoin.
import * as ort from 'onnxruntime-web/wasm';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';

const CACHE = 'musee-ia-1';
let base = '', creer = null, outil = null;
const voix = new Map(); // langue -> Promise<{ conf, session }>

// Le modèle (63 Mo) est gardé par le navigateur : il n'est téléchargé qu'une fois.
async function modele(langue) {
  const u = `${base}ia/voix/${langue}.onnx`; let c = null;
  try { c = await caches.open(CACHE); const d = await c.match(u); if (d) return d.arrayBuffer(); } catch { /* pas de cache */ }
  const r = await fetch(u); if (!r.ok || /html/.test(r.headers.get('content-type') ?? '')) throw new Error('voix absente');
  const total = +r.headers.get('content-length') || 63e6, l = r.body.getReader(), parts = []; let n = 0, vu = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; parts.push(value); n += value.length; if (n / total - vu > .02) { vu = n / total; postMessage({ type: 'progres', langue, p: vu }); } }
  const b = new Blob(parts); c?.put(u, new Response(b)).catch(() => {});
  return b.arrayBuffer();
}

function charger(langue) {
  if (!voix.has(langue)) {
    voix.set(langue, (async () => {
      ort.env.wasm.wasmPaths = { wasm: ortWasm, mjs: ortMjs };
      ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1;
      outil ||= fetch(`${base}voix/piper_phonemize.js`).then((r) => r.text()).then((js) => { creer = new Function(`${js};return createPiperPhonemize;`)(); });
      const [conf, m] = await Promise.all([fetch(`${base}ia/voix/${langue}.json`).then((r) => { if (!r.ok) throw new Error('voix absente'); return r.json(); }), modele(langue), outil]);
      return { conf, session: await ort.InferenceSession.create(m, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }) };
    })());
    voix.get(langue).catch(() => voix.delete(langue));
  }
  return voix.get(langue);
}

// Chaque voix a sa propre table de sons : on traduit les phonèmes avec la sienne (début ^, fin $, silence _ entre deux).
function versIds(j, conf) {
  const t = conf.phoneme_id_map; if (!t || !j.phonemes) return j.phoneme_ids;
  const ids = [...t['^'], ...t._]; for (const p of j.phonemes) if (t[p]) ids.push(...t[p], ...t._); ids.push(...t.$); return ids;
}

function phonemes(texte, conf) {
  return new Promise((ok, non) => {
    creer({
      print: (l) => { try { ok(versIds(JSON.parse(l), conf)); } catch (e) { non(e); } },
      printErr: (m) => non(new Error(m)),
      locateFile: (u) => `${base}voix/${u.split('/').pop()}`,
    }).then((m) => m.callMain(['-l', conf.espeak.voice, '--input', JSON.stringify([{ text: texte }]), '--espeak_data', '/espeak-ng-data'])).catch(non);
  });
}

async function dire(texte, vitesse, langue) {
  const { conf, session } = await charger(langue), ids = await phonemes(texte, conf), { noise_scale: n, noise_w: w, length_scale: l } = conf.inference;
  const r = await session.run({
    input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([ids.length], BigInt), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([n, l / vitesse, w]), [3]),
  });
  return { pcm: new Float32Array(Object.values(r)[0].data), taux: conf.audio.sample_rate };
}

let file = Promise.resolve();
onmessage = ({ data: m }) => {
  if (m.type === 'base') { base = m.base; return; }
  if (m.type === 'charger') { charger(m.langue).then(() => postMessage({ type: 'pret', langue: m.langue }), (e) => postMessage({ type: 'echec', langue: m.langue, erreur: String(e?.message ?? e) })); return; }
  // Une phrase à la fois, dans l'ordre de la demande.
  file = file.then(async () => {
    try {
      const { pcm, taux } = await dire(m.texte, m.vitesse ?? 1, m.langue ?? 'fr');
      postMessage({ type: 'son', id: m.id, pcm, taux }, [pcm.buffer]);
    } catch (e) { postMessage({ type: 'rate', id: m.id, erreur: String(e?.message ?? e) }); }
  });
};
