// Voix du guide, calculée sur le serveur : Supertonic 3 (Supertone, licence OpenRAIL-M), 31 langues.
// Une phrase à la fois, dans un fil à part pour ne pas bloquer les réponses.
import { parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { createRequire } from 'node:module';
import * as ort from 'onnxruntime-web';

const { dossier, voix = 'M3' } = workerData, lire = (f) => JSON.parse(readFileSync(`${dossier}/${f}`, 'utf8'));
ort.env.wasm.numThreads = Math.max(2, Math.min(6, Math.floor(cpus().length * .4))); ort.env.logLevel = 'error';
// Sous Node, le moteur est lu sur le disque plutôt que téléchargé.
ort.env.wasm.wasmBinary = readFileSync(createRequire(import.meta.url).resolve('onnxruntime-web/ort-wasm-simd-threaded.wasm'));
const conf = lire('onnx/tts.json'), index = lire('onnx/unicode_indexer.json'), taux = conf.ae.sample_rate, bloc = conf.ae.base_chunk_size * conf.ttl.chunk_compress_factor, dim = conf.ttl.latent_dim * conf.ttl.chunk_compress_factor;
const f32 = (d, s) => new ort.Tensor('float32', d, s);
const style = (v) => { const j = lire(`voice_styles/${v}.json`), t = (x) => f32(Float32Array.from(x.data.flat(Infinity)), x.dims); return { ttl: t(j.style_ttl), dp: t(j.style_dp) }; };
const styles = {}, S = {};
const pret = (async () => { for (const n of ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder']) S[n] = await ort.InferenceSession.create(new Uint8Array(readFileSync(`${dossier}/onnx/${n}.onnx`)), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); })();

function ids(texte, langue) {
  let t = texte.normalize('NFKD').replace(/[–‑—]/g, '-').replace(/[“”«»]/g, '"').replace(/[‘’´`]/g, "'").replace(/[_[\]|/#→←<>{}\\]/g, ' ').replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'")\]…]$/.test(t)) t += '.';
  return Array.from(`<${langue}>${t}</${langue}>`, (c) => index[c.charCodeAt(0)] ?? -1).filter((i) => i >= 0);
}

async function dire(texte, langue, vitesse, nom, pas) {
  await pret; const st = (styles[nom] ??= style(nom)), I = ids(texte, langue), n = I.length;
  const text_ids = new ort.Tensor('int64', BigInt64Array.from(I, BigInt), [1, n]), text_mask = f32(new Float32Array(n).fill(1), [1, 1, n]);
  const duree = (await S.duration_predictor.run({ text_ids, style_dp: st.dp, text_mask })).duration.data[0] / vitesse;
  const text_emb = (await S.text_encoder.run({ text_ids, style_ttl: st.ttl, text_mask })).text_emb;
  const L = Math.max(1, Math.ceil(Math.floor(duree * taux) / bloc)); let x = new Float32Array(dim * L);
  for (let i = 0; i < x.length; i++) x[i] = Math.sqrt(-2 * Math.log(Math.max(1e-10, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
  const latent_mask = f32(new Float32Array(L).fill(1), [1, 1, L]), total_step = f32(Float32Array.of(pas), [1]);
  for (let k = 0; k < pas; k++) x = (await S.vector_estimator.run({ noisy_latent: f32(x, [1, dim, L]), text_emb, style_ttl: st.ttl, text_mask, latent_mask, total_step, current_step: f32(Float32Array.of(k), [1]) })).denoised_latent.data;
  const w = (await S.vocoder.run({ latent: f32(x, [1, dim, L]) })).wav_tts.data;
  return Float32Array.from(w.subarray(0, Math.min(w.length, Math.floor(duree * taux))));
}

let file = pret.then(() => parentPort.postMessage({ type: 'pret' }), (e) => parentPort.postMessage({ type: 'echec', erreur: String(e?.message ?? e) }));
const annules = new Set();
parentPort.on('message', ({ annule, id, texte, langue, vitesse = 1.05, nom = voix, pas = 8 }) => {
  if (annule) { annules.add(annule); return; }
  file = file.then(async () => {
    await new Promise(setImmediate); // laisse arriver les annulations
    if (annules.delete(id)) { parentPort.postMessage({ type: 'rate', id, erreur: 'annulé' }); return; }
    try { const pcm = await dire(texte, langue, vitesse, nom, pas); parentPort.postMessage({ type: 'son', id, pcm, taux }, [pcm.buffer]); } catch (e) { parentPort.postMessage({ type: 'rate', id, erreur: String(e?.message ?? e) }); }
    annules.delete(id);
  });
});
