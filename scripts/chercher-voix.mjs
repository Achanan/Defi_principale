// Télécharge la voix du guide (Supertonic 3, 400 Mo, licence OpenRAIL-M) dans modeles/voix. Usage : npm run voix
import { createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
const B = 'https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/', out = new URL('../modeles/voix/', import.meta.url).pathname;
for (const d of ['onnx', 'voice_styles']) mkdirSync(out + d, { recursive: true });
for (const f of ['LICENSE', 'onnx/tts.json', 'onnx/unicode_indexer.json', 'onnx/duration_predictor.onnx', 'onnx/text_encoder.onnx', 'onnx/vocoder.onnx', 'onnx/vector_estimator.onnx', ...[1, 2, 3, 4, 5].map((i) => `voice_styles/M${i}.json`)]) {
  if (existsSync(out + f)) { console.log('déjà là :', f); continue; }
  const r = await fetch(B + f); if (!r.ok) throw new Error(`${f} : ${r.status}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(`${out}${f}.part`)); renameSync(`${out}${f}.part`, out + f); console.log('reçu :', f);
}
