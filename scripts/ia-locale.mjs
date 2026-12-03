// Télécharge ce qu'il faut au guide pour écouter et parler sans Internet, dans public/ia/ (hors dépôt).
// Usage : npm run ia            (tout : écoute + voix fr, en, ar, environ 265 Mo)
//         npm run ia -- fr      (écoute + voix française seulement, environ 140 Mo)
// Versions figées : on retélécharge exactement les mêmes fichiers.
import { createWriteStream, existsSync, mkdirSync, renameSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';

// Par défaut Node abandonne une adresse après 250 ms : trop court sur un réseau lent ou sans IPv6.
setDefaultAutoSelectFamilyAttemptTimeout(2500);

const racine = new URL('../public/ia/', import.meta.url).pathname;
const WHISPER = 'https://huggingface.co/onnx-community/whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/';
const PIPER = 'https://huggingface.co/rhasspy/piper-voices/resolve/670c4b326e8dfbdbbe6c14a9c5f56d4bb93dcd05/';
// Voix d'homme sous licence libre, une par langue.
const VOIX = {
  fr: 'fr/fr_FR/gilles/low/fr_FR-gilles-low', // CC0
  en: 'en/en_US/joe/medium/en_US-joe-medium', // CC0
  ar: 'ar/ar_JO/kareem/low/ar_JO-kareem-low', // seule voix d'homme arabe de Piper
};
const langues = process.argv.slice(2).filter((l) => VOIX[l]); const choix = langues.length ? langues : Object.keys(VOIX);

// Un gros fichier sur un réseau fragile : on reprend là où la coupure a eu lieu, cinq fois au plus.
async function prendre(url, dest) {
  if (existsSync(dest)) { console.log('déjà là :', dest.replace(racine, 'ia/')); return; }
  mkdirSync(dest.slice(0, dest.lastIndexOf('/')), { recursive: true });
  const part = `${dest}.part`;
  for (let essai = 1; ; essai++) {
    const deja = existsSync(part) ? statSync(part).size : 0;
    try {
      const r = await fetch(url, { headers: deja ? { Range: `bytes=${deja}-` } : {} });
      if (!r.ok) throw new Error(`${url} : ${r.status}`);
      await pipeline(Readable.fromWeb(r.body), createWriteStream(part, { flags: deja && r.status === 206 ? 'a' : 'w' }));
      break;
    } catch (e) { if (essai >= 5) throw e; console.log(`coupure (${e.cause?.code ?? e.message}), reprise…`); await new Promise((ok) => setTimeout(ok, 1500 * essai)); }
  }
  renameSync(part, dest);
  console.log('reçu :', dest.replace(racine, 'ia/'), `${(statSync(dest).size / 1e6).toFixed(1)} Mo`);
}

// Écoute : Whisper « base », quantifié en 8 bits (77 Mo). « tiny » (41 Mo) a été mesuré : inutilisable en français et en arabe.
await prendre(`${WHISPER}onnx/encoder_model_quantized.onnx`, `${racine}ecoute/encodeur.onnx`);
await prendre(`${WHISPER}onnx/decoder_model_merged_quantized.onnx`, `${racine}ecoute/decodeur.onnx`);
// Le vocabulaire complet (2,5 Mo) est réduit à ce qui sert à relire un texte : 0,5 Mo.
if (!existsSync(`${racine}ecoute/jetons.json`)) {
  const r = await fetch(`${WHISPER}tokenizer.json`); if (!r.ok) throw new Error(`tokenizer : ${r.status}`);
  const t = await r.json(), mots = []; for (const [m, i] of Object.entries(t.model.vocab)) mots[i] = m;
  const speciaux = Object.fromEntries(t.added_tokens.filter((x) => /^<\|(startoftranscript|endoftext|transcribe|notimestamps|nospeech|nocaptions|fr|en|ar|0\.00)\|>$/.test(x.content)).map((x) => [x.content.slice(2, -2), x.id]));
  const g = await (await fetch(`${WHISPER}generation_config.json`)).json();
  writeFileSync(`${racine}ecoute/jetons.json`, JSON.stringify({ mots, speciaux, nb: t.added_tokens.reduce((a, x) => Math.max(a, x.id), 0) + 1, taire: g.suppress_tokens, debut: g.begin_suppress_tokens }));
  console.log('écrit : ia/ecoute/jetons.json');
}
// Petit modèle de langue : LFM2.5 350M, 4 bits (229 Mo, licence LFM Open License).
await prendre('https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf', `${racine}redac/lfm.gguf`);
for (const l of choix) {
  await prendre(`${PIPER}${VOIX[l]}.onnx`, `${racine}voix/${l}.onnx`);
  await prendre(`${PIPER}${VOIX[l]}.onnx.json`, `${racine}voix/${l}.json`);
}
// Inventaire, lu par la page pour annoncer les tailles avant téléchargement.
const taille = (f) => (existsSync(racine + f) ? statSync(racine + f).size : 0);
const inv = { ecoute: ['ecoute/encodeur.onnx', 'ecoute/decodeur.onnx', 'ecoute/jetons.json'].reduce((a, f) => a + taille(f), 0), redac: taille('redac/lfm.gguf'), voix: {} };
for (const l of Object.keys(VOIX)) if (taille(`voix/${l}.onnx`)) inv.voix[l] = taille(`voix/${l}.onnx`) + taille(`voix/${l}.json`);
writeFileSync(`${racine}inventaire.json`, JSON.stringify(inv));
console.log('prêt :', JSON.stringify(inv), JSON.parse(readFileSync(`${racine}inventaire.json`)).ecoute > 0 ? '' : '(écoute absente)');
