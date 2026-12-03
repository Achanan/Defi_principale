// Relais vers l'IA : la clé reste ici, jamais dans la page.
// POST /api/ia/chat   { messages }      -> flux de texte (SSE)
// POST /api/ia/ecoute (audio binaire)   -> { texte, langue }
// POST /api/ia/voix   { texte, langue } -> son (calculé sur ce serveur)
import { LANGUES, demarrer, dire, presente } from './parole.mjs';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';

// Par défaut Node abandonne une connexion après 250 ms : trop court sur un réseau lent.
setDefaultAutoSelectFamilyAttemptTimeout(2500);

const API = 'https://api.groq.com/openai/v1';
const MODELES = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const VOCABULAIRE = 'Musée des réussites de l’Humanité : CRISPR, Emmanuelle Charpentier, ARN messager, Ingenuity, James-Webb, boson de Higgs, graphène, M-Pesa, Let’s Encrypt, Be My Eyes, Accord de Paris, COP21, Artemis, Virgo, Carbios.';
const MAX_AUDIO = 6e6, MAX_JSON = 120e3;

// Garde-fou simple : 30 demandes par minute et par adresse.
const vus = new Map();
function tropVite(ip, max = 30) {
  const n = Date.now(), l = (vus.get(ip) ?? []).filter((t) => n - t < 60e3); l.push(n); vus.set(ip, l);
  if (vus.size > 2000) vus.clear();
  return l.length > max;
}

// Internet est-il là ? Une petite question au service d'IA, gardée 30 secondes. Sans Internet, le guide
// répond sur l'appareil du visiteur ; la voix, elle, est calculée ici et marche sans réseau.
let joint = { quand: 0, ok: false, encours: null };
async function internet() {
  // Un « non » se revérifie vite : au démarrage, le chargement de la voix peut retarder la réponse.
  if (Date.now() - joint.quand < (joint.ok ? 30e3 : 5e3)) return joint.ok;
  joint.encours ||= fetch(`${API}/models`, { method: 'HEAD', signal: AbortSignal.timeout(5000) }).then(() => true, () => false).then((ok) => { joint = { quand: Date.now(), ok, encours: null }; return ok; });
  return joint.encours;
}

async function corps(req, max) {
  const parts = []; let n = 0;
  for await (const p of req) { n += p.length; if (n > max) throw Object.assign(new Error('trop gros'), { code: 413 }); parts.push(p); }
  return Buffer.concat(parts);
}
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };

async function groq(cle, chemin, init, ms) {
  const essai = () => fetch(`${API}${chemin}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(ms) });
  // Une coupure à la connexion mérite un second essai.
  try { return await essai(); } catch (e) { if (e.name === 'TimeoutError') throw e; return essai(); }
}

async function chat(req, res, cle) {
  const { messages } = JSON.parse(await corps(req, MAX_JSON));
  if (!Array.isArray(messages) || !messages.length || messages.length > 30) return json(res, 400, { erreur: 'messages invalides' });
  const propres = messages.map((m) => ({ role: ['system', 'assistant'].includes(m.role) ? m.role : 'user', content: String(m.content ?? '').slice(0, 24000) }));
  // Si le grand modèle est saturé, le petit prend le relais.
  for (const model of MODELES) {
    const r = await groq(cle, '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: propres, stream: true, temperature: .4, max_completion_tokens: 700, reasoning_effort: 'low' }) }, 30e3).catch(() => null);
    if (!r?.ok) { if (r) console.warn('[ia]', model, r.status); continue; }
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    for await (const p of r.body) res.write(p);
    return res.end();
  }
  return json(res, 502, { erreur: 'IA indisponible' });
}

async function ecoute(req, res, cle) {
  const audio = await corps(req, MAX_AUDIO), type = String(req.headers['content-type'] || 'audio/webm').split(';')[0];
  if (audio.length < 800) return json(res, 200, { texte: '', langue: '' });
  const ext = { 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav' }[type] ?? 'webm';
  const lire = async (langue) => {
    const f = new FormData();
    f.append('file', new Blob([audio], { type }), `voix.${ext}`); f.append('model', 'whisper-large-v3-turbo');
    f.append('response_format', 'verbose_json'); f.append('temperature', '0');
    if (langue) f.append('language', langue);
    if (!langue || langue === 'fr') f.append('prompt', VOCABULAIRE);
    const r = await groq(cle, '/audio/transcriptions', { method: 'POST', body: f }, 25e3);
    if (!r.ok) throw Object.assign(new Error(`transcription ${r.status}`), { code: 502 });
    return r.json();
  };
  let d = await lire();
  // Une langue inattendue sur une phrase courte est presque toujours une erreur : on relit en français.
  if (!/^(french|english|arabic|spanish|german|italian|portuguese)$/i.test(d.language ?? '')) d = await lire('fr');
  const s = d.segments ?? [], vide = s.length > 0 && s.every((x) => x.no_speech_prob > .6 && x.avg_logprob < -.5);
  const t = String(d.text ?? '').trim(), fantome = /sous-titr|amara\.org|merci d'avoir regardé|thanks for watching|اشتركوا/i.test(t) || t === VOCABULAIRE;
  json(res, 200, { texte: vide || fantome ? '' : t, langue: d.language ?? '' });
}

async function voix(req, res) {
  const d = JSON.parse(await corps(req, 8e3)), texte = String(d.texte ?? '').trim().slice(0, 400), langue = String(d.langue ?? 'fr');
  if (!texte || !LANGUES.includes(langue)) return json(res, 400, { erreur: 'texte ou langue invalide' });
  const ctl = new AbortController(); res.on('close', () => res.writableFinished || ctl.abort());
  const b = await dire({ texte, langue, vitesse: Math.min(1.3, Math.max(.7, +d.vitesse || 1)), premiere: !!d.premiere }, ctl.signal);
  res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': b.length, 'Cache-Control': 'no-store' }); res.end(b);
}

export function relais(cle) {
  return async (req, res, suite) => {
    const u = (req.url || '').split('?')[0];
    if (!u.startsWith('/api/ia/')) return suite ? suite() : json(res, 404, { erreur: 'inconnu' });
    try {
      if (u === '/api/ia/etat') { demarrer(); return json(res, 200, { pret: !!cle, internet: await internet(), voix: presente() ? LANGUES : [] }); }
      if (req.method !== 'POST') return json(res, 405, { erreur: 'POST attendu' });
      // Derrière le tunnel Cloudflare, toutes les connexions viennent de la machine : on lit l'adresse du visiteur.
      const proche = /^(::1|(::ffff:)?127\.)/.test(req.socket?.remoteAddress ?? ''), ip = (proche && req.headers['cf-connecting-ip']) || req.socket?.remoteAddress || '?';
      // La voix est calculée ici : elle marche sans clé.
      if (u === '/api/ia/voix') return tropVite(`v${ip}`, 150) ? json(res, 429, { erreur: 'trop de demandes' }) : await voix(req, res);
      if (!cle) return json(res, 503, { erreur: 'clé absente : voir .env.example' });
      // Deuxième garde-fou, pour tous les visiteurs réunis : le quota de la clé est limité.
      if (tropVite(ip) || tropVite('tous', 90)) return json(res, 429, { erreur: 'trop de demandes' });
      if (u === '/api/ia/chat') return await chat(req, res, cle);
      if (u === '/api/ia/ecoute') return await ecoute(req, res, cle);
      return json(res, 404, { erreur: 'inconnu' });
    } catch (e) {
      if (e.message !== 'annulé') console.warn('[ia]', e.message);
      if (!res.headersSent) json(res, e.code >= 400 && e.code < 600 ? e.code : 500, { erreur: 'échec' }); else res.end();
    }
  };
}
