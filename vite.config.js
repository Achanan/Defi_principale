import { defineConfig } from 'vite';
// Tunnels Cloudflare (adresse différente à chaque lancement) : tous les sous-domaines sont acceptés.
const allowedHosts = ['.trycloudflare.com'];
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 1200 }, server: { allowedHosts }, preview: { allowedHosts } });
