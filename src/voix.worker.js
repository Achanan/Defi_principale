// Voix française embarquée (Piper, voix « siwis ») : phonèmes puis synthèse, dans le navigateur.
import * as ort from 'onnxruntime-web/wasm';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';

let base = '', conf = null, session = null, creer = null, pret = null;

// Le modèle (63 Mo) est gardé par le navigateur : il n'est téléchargé qu'une fois.
async function modele() {
  const u = `${base}voix/fr.onnx`; let c = null;
  try { c = await caches.open('musee-voix-1'); const d = await c.match(u); if (d) return d.arrayBuffer(); } catch { /* pas de cache */ }
  const r = await fetch(u); if (!r.ok || /html/.test(r.headers.get('content-type') ?? '')) throw new Error('voix absente');
  const total = +r.headers.get('content-length') || 63221984, l = r.body.getReader(), parts = []; let n = 0, vu = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; parts.push(value); n += value.length; if (n / total - vu > .02) { vu = n / total; postMessage({ type: 'progres', p: vu }); } }
  const b = new Blob(parts); c?.put(u, new Response(b)).catch(() => {});
  return b.arrayBuffer();
}

async function charger() {
  ort.env.wasm.wasmPaths = { wasm: ortWasm, mjs: ortMjs };
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1;
  const [c, js, m] = await Promise.all([
    fetch(`${base}voix/fr.json`).then((r) => r.json()),
    fetch(`${base}voix/piper_phonemize.js`).then((r) => r.text()),
    modele(),
  ]);
  conf = c;
  creer = new Function(`${js};return createPiperPhonemize;`)();
  session = await ort.InferenceSession.create(m, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}

function phonemes(texte) {
  return new Promise((ok, non) => {
    creer({
      print: (l) => { try { ok(JSON.parse(l).phoneme_ids); } catch (e) { non(e); } },
      printErr: (m) => non(new Error(m)),
      locateFile: (u) => `${base}voix/${u.split('/').pop()}`,
    }).then((m) => m.callMain(['-l', conf.espeak.voice, '--input', JSON.stringify([{ text: texte }]), '--espeak_data', '/espeak-ng-data'])).catch(non);
  });
}

async function dire(texte, vitesse) {
  const ids = await phonemes(texte), { noise_scale: n, noise_w: w, length_scale: l } = conf.inference;
  const r = await session.run({
    input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([ids.length], BigInt), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([n, l / vitesse, w]), [3]),
  });
  return new Float32Array(Object.values(r)[0].data);
}

let file = Promise.resolve();
onmessage = ({ data: m }) => {
  if (m.type === 'base') { base = m.base; pret ||= charger(); pret.then(() => postMessage({ type: 'pret' }), (e) => postMessage({ type: 'echec', erreur: String(e?.message ?? e) })); return; }
  // Une phrase à la fois, dans l'ordre de la demande.
  file = file.then(async () => {
    try {
      await pret;
      const pcm = await dire(m.texte, m.vitesse ?? 1);
      postMessage({ type: 'son', id: m.id, pcm, taux: conf.audio.sample_rate }, [pcm.buffer]);
    } catch (e) { postMessage({ type: 'rate', id: m.id, erreur: String(e?.message ?? e) }); }
  });
};
