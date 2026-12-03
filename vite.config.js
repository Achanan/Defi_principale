import { defineConfig, loadEnv } from 'vite';
import { relais } from './serveur/ia.mjs';
import { readdirSync, statSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Après la construction : la liste de ce que le musée garde pour une visite sans Internet, et le service worker daté.
const horsLigne = {
  name: 'hors-ligne', apply: 'build',
  closeBundle() {
    const d = 'dist/', tous = [], parcourir = (p) => { for (const f of readdirSync(d + p)) { const r = p ? `${p}/${f}` : f; if (statSync(d + r).isDirectory()) parcourir(r); else tous.push(r); } };
    if (!existsSync(`${d}sw.js`)) return; parcourir('');
    const tailles = Object.fromEntries(tous.map((f) => [f, statSync(d + f).size]));
    const coeur = ['./', ...tous.filter((f) => /^(manifest\.webmanifest|icone-.*\.png|data\/.*\.json|ia\/inventaire\.json)$/.test(f) || /^assets\/(index-.*\.(js|css)|.*\.woff2)$/.test(f))];
    const liste = {
      musee: tous.filter((f) => /^(modeles|textures)\//.test(f) || /^voix\/.*\.mp3$/.test(f)),
      moteur: tous.filter((f) => /^assets\/(ort-wasm.*\.(wasm|mjs)|(voix|ecoute)\.worker.*\.js)$/.test(f)),
      redac: tous.filter((f) => /^assets\/wllama.*\.wasm$/.test(f)),
      phonemes: tous.filter((f) => /^voix\/piper_phonemize/.test(f)),
      tailles,
    };
    writeFileSync(`${d}sw-liste.json`, JSON.stringify(liste));
    const version = createHash('sha1').update(tous.filter((f) => f.startsWith('assets/')).join() + coeur.map((f) => tailles[f]).join()).digest('hex').slice(0, 10);
    writeFileSync(`${d}sw.js`, readFileSync(`${d}sw.js`, 'utf8').replace('__VERSION__', version).replace('__COEUR__', JSON.stringify(coeur)));
    console.log(`hors ligne : cœur ${(coeur.reduce((a, f) => a + (tailles[f] ?? 0), 0) / 1e6).toFixed(1)} Mo, musée ${(liste.musee.reduce((a, f) => a + tailles[f], 0) / 1e6).toFixed(1)} Mo, version ${version}`);
  },
};

// Tunnels Cloudflare (adresse différente à chaque lancement) : tous les sous-domaines sont acceptés.
// Page isolée : les modèles peuvent alors utiliser plusieurs cœurs.
const isole = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' };
const allowedHosts = ['.trycloudflare.com'];
export default defineConfig(({ mode }) => {
  const cle = loadEnv(mode, process.cwd(), 'GROQ_').GROQ_API_KEY;
  const ia = { name: 'relais-ia', configureServer(s) { s.middlewares.use(relais(cle)); }, configurePreviewServer(s) { s.middlewares.use(relais(cle)); } };
  return { base: './', plugins: [ia, horsLigne], server: { allowedHosts, headers: isole }, preview: { allowedHosts, headers: isole }, worker: { format: 'es' }, optimizeDeps: { include: ['onnxruntime-web/wasm'] }, build: { chunkSizeWarningLimit: 1200 } };
});
