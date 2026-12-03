// Serveur de production : sert dist/ et le relais IA. Usage : npm run build && npm start
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync, readFileSync } from 'node:fs';
import { gzip } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
import { relais } from './ia.mjs';

const racine = new URL('..', import.meta.url).pathname, dist = join(racine, 'dist');
if (!process.env.GROQ_API_KEY && existsSync(join(racine, '.env.local'))) {
  const m = readFileSync(join(racine, '.env.local'), 'utf8').match(/^GROQ_API_KEY=(.+)$/m); if (m) process.env.GROQ_API_KEY = m[1].trim();
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
const zips = new Map();
const ia = relais(process.env.GROQ_API_KEY);

// Le défi EROOM (dépôt Achanan/EROOM) tourne à part : /eroom y mène. EROOM_URL donne son adresse publique.
function versEroom(req) {
  if (process.env.EROOM_URL) return process.env.EROOM_URL;
  const h = /^([a-z0-9.-]+|\[[0-9a-f:]+\])(:\d+)?$/i.exec(req.headers.host ?? ''); return `http://${h ? h[1] : 'localhost'}:4367/`;
}

createServer((req, res) => ia(req, res, () => {
  if ((req.url || '').split('?')[0] === '/eroom') { res.writeHead(302, { Location: versEroom(req), 'Cache-Control': 'no-store' }); return res.end(); }
  let p; try { p = normalize(decodeURIComponent((req.url || '/').split('?')[0])); } catch { res.writeHead(400); return res.end(); }
  let f = join(dist, p === '/' ? 'index.html' : p);
  if (!f.startsWith(dist) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); return res.end('Introuvable'); }
  const st = statSync(f), taille = st.size, etag = `"${taille.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`, fige = p.startsWith('/assets/') || p.startsWith('/voix/'), h = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless', ETag: etag, 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': fige ? 'public, max-age=31536000, immutable' : /^\/(textures|modeles|audio)\//.test(p) ? 'public, max-age=86400' : 'no-cache' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); return res.end(); }
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r && (r[1] || r[2])) {
    const a = r[1] ? +r[1] : taille - +r[2], b = r[1] && r[2] ? Math.min(+r[2], taille - 1) : taille - 1;
    if (a > b || a < 0) { res.writeHead(416, { 'Content-Range': `bytes */${taille}` }); return res.end(); }
    res.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${taille}`, 'Content-Length': b - a + 1 }); return createReadStream(f, { start: a, end: b }).pipe(res);
  }
  // Les textes partent compressés ; le résultat est gardé.
  if (/\.(html|js|mjs|css|json|wasm|svg)$/.test(f) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && taille < 3e7) {
    const k = f + etag, envoyer = (b) => { res.writeHead(200, { ...h, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': b.length }); res.end(b); };
    if (zips.has(k)) return envoyer(zips.get(k));
    return gzip(readFileSync(f), { level: 8 }, (e, b) => { if (e) { res.writeHead(200, { ...h, 'Content-Length': taille }); return createReadStream(f).pipe(res); } zips.set(k, b); envoyer(b); });
  }
  res.writeHead(200, { ...h, 'Content-Length': taille }); createReadStream(f).pipe(res);
})).listen(+process.env.PORT || 8080, () => console.log(`Musée : http://localhost:${process.env.PORT || 8080}  IA : ${process.env.GROQ_API_KEY ? 'prête' : 'sans clé (réponses locales)'}`));
