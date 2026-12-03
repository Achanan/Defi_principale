import { defineConfig, loadEnv } from 'vite';
import { relais } from './serveur/ia.mjs';

// Tunnels Cloudflare (adresse différente à chaque lancement) : tous les sous-domaines sont acceptés.
const allowedHosts = ['.trycloudflare.com'];
export default defineConfig(({ mode }) => {
  const cle = loadEnv(mode, process.cwd(), 'GROQ_').GROQ_API_KEY;
  const ia = { name: 'relais-ia', configureServer(s) { s.middlewares.use(relais(cle)); }, configurePreviewServer(s) { s.middlewares.use(relais(cle)); } };
  return { base: './', plugins: [ia], server: { allowedHosts }, preview: { allowedHosts }, worker: { format: 'es' }, optimizeDeps: { include: ['onnxruntime-web/wasm'] }, build: { chunkSizeWarningLimit: 1200 } };
});
