// Service worker : le musée s'ouvre sans Internet. Construit par vite.config.js (version et liste du cœur).
// Cœur (1,6 Mo) gardé dès la première visite ; le reste gardé au passage, ou d'un coup avec « Préparer »
// dans Accessibilité. Jamais gardés : les questions à l'IA (/api/) et la musique (/audio/, droits d'auteur).
const VERSION = '__VERSION__', APP = `musee-app-${VERSION}`, PASSAGE = 'musee-passage-1', WIKI = 'musee-wiki-1';
const COEUR = __COEUR__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(COEUR.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('musee-app-') && n !== APP).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

// Un fichier son demandé par morceaux (lecture d'un mp3) : on découpe la copie gardée.
async function tranche(req, rep) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') ?? ''); if (!m || rep.status !== 200) return rep;
  const b = await rep.arrayBuffer(), n = b.byteLength, a = m[1] ? +m[1] : n - +m[2], z = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  return new Response(b.slice(a, z + 1), { status: 206, headers: { 'Content-Type': rep.headers.get('Content-Type') ?? 'audio/mpeg', 'Content-Range': `bytes ${a}-${z}/${n}`, 'Content-Length': String(z - a + 1) } });
}

// Les images et résumés Wikipédia vus en ligne restent visibles hors ligne (150 au plus).
async function wiki(req) {
  const c = await caches.open(WIKI), vu = await c.match(req);
  const frais = fetch(req).then(async (r) => { if (r.ok || r.type === 'opaque') { await c.put(req, r.clone()); const k = await c.keys(); for (const x of k.slice(0, Math.max(0, k.length - 150))) c.delete(x); } return r; }).catch(() => vu);
  return vu ?? frais;
}

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (/(^|\.)wiki(pedia|media)\.org$/.test(u.hostname)) { e.respondWith(wiki(req)); return; }
  if (u.origin !== location.origin || u.pathname.includes('/api/') || u.pathname.includes('/audio/') || u.pathname.endsWith('/eroom')) return;
  // La page : le réseau d'abord (pour les mises à jour), la copie si le réseau manque.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(APP).then((x) => x.put('./', c)); } return r; }).catch(async () => (await caches.match(req, { ignoreSearch: true })) ?? caches.match('./')));
    return;
  }
  // Fichiers au nom fixe et légers : toujours la dernière version, la copie seulement sans réseau.
  if (/\.(json|webmanifest)$/.test(u.pathname) || /piper_phonemize/.test(u.pathname)) {
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(PASSAGE).then((x) => x.put(req, c)); } return r; }).catch(async () => (await caches.match(req, { ignoreSearch: true })) ?? Response.error()));
    return;
  }
  // Le reste : la copie d'abord, le réseau sinon, et on garde ce qui passe (sauf les gros modèles, rangés à part).
  e.respondWith((async () => {
    const vu = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
    if (vu) return req.headers.has('range') ? tranche(req, vu) : vu;
    const r = await fetch(req);
    if (r.ok && r.status === 200 && !u.pathname.includes('/ia/') && !req.headers.has('range')) { const c = r.clone(); caches.open(PASSAGE).then((x) => x.put(req, c)); }
    return r;
  })());
});
