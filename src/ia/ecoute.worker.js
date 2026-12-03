// Écoute sans Internet : Whisper « base » (74 M paramètres, quantifié 8 bits, 77 Mo), dans le navigateur.
// Même moteur ONNX que la voix : rien de plus à télécharger pour le faire tourner.
// Étapes : son 16 kHz -> spectrogramme log-mel (calculé ici) -> encodeur -> décodeur, mot après mot.
import * as ort from 'onnxruntime-web/wasm';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';

const CACHE = 'musee-ia-1', NFFT = 400, PAS = 160, NMEL = 80, NB = 201, TRAMES = 3000, ECH = 480000;
let base = '', enc = null, dec = null, couches = 4, tetes = 6, dimT = 64, J = null, pret = null, filtres = null, cosT = null, sinT = null, fen = null, octets = null;

// Un modèle : depuis le cache s'il y est, sinon téléchargé une fois (avec la progression) puis gardé.
async function lire(nom, part, total) {
  const u = `${base}ia/ecoute/${nom}`; let c = null;
  try { c = await caches.open(CACHE); const d = await c.match(u); if (d) return new Uint8Array(await d.arrayBuffer()); } catch { /* pas de cache */ }
  const r = await fetch(u); if (!r.ok || /html/.test(r.headers.get('content-type') ?? '')) throw new Error('écoute absente');
  const l = r.body.getReader(), morceaux = []; let n = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; morceaux.push(value); n += value.length; part.n = n; postMessage({ type: 'progres', p: Math.min(1, total.reduce((a, x) => a + x.n, 0) / 77e6) }); }
  const b = new Blob(morceaux); c?.put(u, new Response(b)).catch(() => {});
  return new Uint8Array(await b.arrayBuffer());
}

// Banc de filtres mel « slaney » (comme librosa), 80 bandes de 0 à 8 kHz.
function melFiltres() {
  const vers = (f) => (f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27));
  const depuis = (m) => (m < 15 ? m * 200 / 3 : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)));
  const m0 = vers(0), m1 = vers(8000), pts = Array.from({ length: NMEL + 2 }, (_, i) => depuis(m0 + (m1 - m0) * i / (NMEL + 1)));
  const fr = Array.from({ length: NB }, (_, k) => k * 8000 / (NB - 1)), F = [];
  for (let m = 0; m < NMEL; m++) {
    const w = new Float32Array(NB), norme = 2 / (pts[m + 2] - pts[m]); let a = -1, b = -1;
    for (let k = 0; k < NB; k++) { const v = Math.max(0, Math.min((fr[k] - pts[m]) / (pts[m + 1] - pts[m]), (pts[m + 2] - fr[k]) / (pts[m + 2] - pts[m + 1]))) * norme; w[k] = v; if (v > 0) { if (a < 0) a = k; b = k; } }
    F.push({ a: Math.max(0, a), b, w });
  }
  return F;
}

// Spectrogramme log-mel de Whisper : fenêtre de Hann, 400 points, pas de 160, 30 secondes.
function logMel(x) {
  const n = Math.min(x.length, ECH), sortie = new Float32Array(NMEL * TRAMES), t = new Float32Array(NFFT), spec = new Float32Array(NB);
  const val = (i) => { if (i < 0) i = -i; return i < n ? x[i] : 0; };
  const utiles = Math.min(TRAMES, Math.ceil((n + NFFT / 2) / PAS) + 1); let max = -10;
  for (let f = 0; f < utiles; f++) {
    const d = f * PAS - NFFT / 2; for (let k = 0; k < NFFT; k++) t[k] = val(d + k) * fen[k];
    for (let b = 0; b < NB; b++) { let re = 0, im = 0; const o = b * NFFT; for (let k = 0; k < NFFT; k++) { re += t[k] * cosT[o + k]; im += t[k] * sinT[o + k]; } spec[b] = re * re + im * im; }
    for (let m = 0; m < NMEL; m++) { const { a, b, w } = filtres[m]; let s = 0; for (let k = a; k <= b; k++) s += w[k] * spec[k]; const v = Math.log10(Math.max(s, 1e-10)); sortie[m * TRAMES + f] = v; if (v > max) max = v; }
  }
  for (let m = 0; m < NMEL; m++) for (let f = utiles; f < TRAMES; f++) sortie[m * TRAMES + f] = -10;
  for (let i = 0; i < sortie.length; i++) sortie[i] = (Math.max(sortie[i], max - 8) + 4) / 4;
  return sortie;
}

async function charger() {
  ort.env.wasm.wasmPaths = { wasm: ortWasm, mjs: ortMjs };
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1;
  const total = [{ n: 0 }, { n: 0 }];
  const [j, e, d] = await Promise.all([fetch(`${base}ia/ecoute/jetons.json`).then((r) => { if (!r.ok) throw new Error('écoute absente'); return r.json(); }), lire('encodeur.onnx', total[0], total), lire('decodeur.onnx', total[1], total)]);
  J = j; J.taire = new Set(J.taire); J.debut = new Set(J.debut);
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  [enc, dec] = await Promise.all([ort.InferenceSession.create(e, opt), ort.InferenceSession.create(d, opt)]);
  // La forme du décodeur (tiny, base…) se lit dans le modèle lui-même.
  couches = dec.inputNames.filter((x) => /^past_key_values\.\d+\.decoder\.key$/.test(x)).length;
  const forme = dec.inputMetadata?.find?.((x) => x.name === 'past_key_values.0.decoder.key')?.shape; if (forme) { tetes = +forme[1] || tetes; dimT = +forme[3] || dimT; }
  filtres = melFiltres(); fen = Float32Array.from({ length: NFFT }, (_, k) => .5 - .5 * Math.cos(2 * Math.PI * k / NFFT));
  cosT = new Float32Array(NB * NFFT); sinT = new Float32Array(NB * NFFT);
  for (let b = 0; b < NB; b++) for (let k = 0; k < NFFT; k++) { const a = -2 * Math.PI * b * k / NFFT; cosT[b * NFFT + k] = Math.cos(a); sinT[b * NFFT + k] = Math.sin(a); }
  // Table inverse du vocabulaire « octets » de Whisper (celui de GPT-2).
  const bs = []; for (let i = 33; i <= 126; i++) bs.push(i); for (let i = 161; i <= 172; i++) bs.push(i); for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = [...bs]; let k = 0; for (let b = 0; b < 256; b++) if (!bs.includes(b)) { bs.push(b); cs.push(256 + k++); }
  octets = new Map(cs.map((c, i) => [String.fromCharCode(c), bs[i]]));
}

const relire = (ids) => new TextDecoder().decode(Uint8Array.from([...ids.filter((i) => i < J.speciaux.endoftext).map((i) => J.mots[i]).join('')].map((c) => octets.get(c) ?? 32)));

async function transcrire(x) {
  const t0 = performance.now(), feat = logMel(x), t1 = performance.now();
  const { last_hidden_state: h } = await enc.run({ input_features: new ort.Tensor('float32', feat, [1, NMEL, TRAMES]) }); const t2 = performance.now();
  const vide = new ort.Tensor('float32', new Float32Array(0), [1, tetes, 0, dimT]), S = J.speciaux;
  let passe = null, encKV = null;
  const pas = async (ids, cache) => {
    const f = { input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]), encoder_hidden_states: h, use_cache_branch: new ort.Tensor('bool', [cache], [1]) };
    for (let i = 0; i < couches; i++) for (const k of ['key', 'value']) { f[`past_key_values.${i}.decoder.${k}`] = passe?.[`present.${i}.decoder.${k}`] ?? vide; f[`past_key_values.${i}.encoder.${k}`] = encKV?.[`present.${i}.encoder.${k}`] ?? vide; }
    const o = await dec.run(f); passe = o; if (!cache) encKV = o;
    const V = o.logits.dims[2]; return o.logits.data.subarray((ids.length - 1) * V, ids.length * V);
  };
  // 1. Quelle langue ? Seules les trois langues du guide sont possibles. Y a-t-il seulement de la parole ?
  let lg = await pas([S.startoftranscript], false), m = -Infinity; for (const v of lg) if (v > m) m = v;
  let somme = 0; for (const v of lg) somme += Math.exp(v - m); const silence = Math.exp(lg[S.nocaptions] - m) / somme;
  const langue = ['fr', 'en', 'ar'].reduce((a, l) => (lg[S[l]] > lg[S[a]] ? l : a), 'fr');
  // 2. Le texte, jeton après jeton (le plus probable à chaque fois).
  lg = await pas([S[langue], S.transcribe, S.notimestamps], true);
  const sortie = []; let logp = 0;
  for (let i = 0; i < 80; i++) {
    let best = -1, bv = -Infinity, mx = -Infinity;
    for (let k = 0; k < lg.length; k++) { const v = lg[k]; if (v > mx) mx = v; if ((k > S.endoftext) || J.taire.has(k) || (i === 0 && J.debut.has(k))) continue; if (v > bv) { bv = v; best = k; } }
    let z = 0; for (let k = 0; k < lg.length; k++) z += Math.exp(lg[k] - mx); logp += bv - mx - Math.log(z);
    if (best === S.endoftext) break; sortie.push(best);
    // Whisper tourne parfois en boucle : on coupe à la troisième répétition.
    const n = sortie.length; if (n >= 12 && [1, 2, 3, 4].some((p) => sortie.slice(-3 * p).every((v, j) => v === sortie[n - 3 * p + (j % p)]))) break;
    lg = await pas([best], true);
  }
  const texte = relire(sortie).trim(), moyenne = sortie.length ? logp / sortie.length : -9;
  return { texte: silence > .6 && moyenne < -1 ? '' : texte, langue, silence: +silence.toFixed(3), confiance: +Math.exp(moyenne).toFixed(3), ms: { mel: Math.round(t1 - t0), encodeur: Math.round(t2 - t1), decodeur: Math.round(performance.now() - t2) } };
}

let file = Promise.resolve();
onmessage = ({ data: m }) => {
  if (m.type === 'base') { base = m.base; pret ||= charger(); pret.then(() => postMessage({ type: 'pret' }), (e) => postMessage({ type: 'echec', erreur: String(e?.message ?? e) })); return; }
  file = file.then(async () => {
    try { await pret; postMessage({ type: 'texte', id: m.id, ...(await transcrire(m.son)) }); } catch (e) { postMessage({ type: 'rate', id: m.id, erreur: String(e?.message ?? e) }); }
  });
};
