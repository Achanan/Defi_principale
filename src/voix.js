// Voix du musée. Quatre moyens, essayés dans l'ordre :
// 1. la voix d'homme du guide, calculée par notre serveur, dans 31 langues ;
// 2. si le serveur ne parle pas : la narration enregistrée pour les fiches, la voix d'homme embarquée (fr, en, ar) pour le guide ;
// 3. une voix installée dans le navigateur, dans la langue demandée ;
// 4. à défaut, le texte s'affiche au rythme d'une lecture.
const CODES = { french: 'fr', english: 'en', arabic: 'ar', spanish: 'es', german: 'de', italian: 'it', portuguese: 'pt' };
export const codeLangue = (l = '') => CODES[String(l).toLowerCase()] ?? (String(l).slice(0, 2).toLowerCase() || 'fr');

const propre = (t) => String(t).replace(/\[\[.*?\]\]/g, ' ').replace(/(?<!\w)\*+(\S[^*]*?)\*+/g, '$1').replace(/(?<!\w)\*|\*\*|[_`#>|]/g, ' ').replace(/\p{Extended_Pictographic}|️/gu, '').replace(/\s+/g, ' ').trim();
const API = new URL('api/ia/', new URL(import.meta.env.BASE_URL, location.href)).href;
const mots = (t) => t.match(/\S+/g) ?? [];
// Durée relative d'un mot : ses lettres, plus la pause de sa ponctuation.
const poids = (m) => 1.6 + m.length + (/[.!?…]$/.test(m) ? 6 : /[,;:]$/.test(m) ? 3 : 0) + (/\d{4}/.test(m) ? 9 : /\d/.test(m) ? 3 : 0);

// Découpe un texte qui arrive au fil de l'eau. La première phrase part tôt, dès une virgule.
export function decouper(tampon, premiere, fin) {
  const out = []; let reste = tampon;
  for (;;) {
    const m = reste.match(premiere && !out.length ? /^[\s\S]{12,}?(?:[.!?…؟](?=\s)|[,;:،](?=\s)(?<=[\s\S]{24,}))/ : /^[\s\S]{12,}?[.!?…؟](?=\s)/);
    if (!m) break;
    out.push(m[0].trim()); reste = reste.slice(m[0].length);
  }
  if (fin && reste.trim()) { out.push(reste.trim()); reste = ''; }
  // Une phrase très longue est coupée à une virgule pour ne pas faire attendre.
  // Une phrase minuscule (« 2025. ») est dite avec la suivante, sinon un silence la suivrait.
  for (let i = 0; i < out.length - 1; i++) if (out[i].length < 26) { out.splice(i, 2, `${out[i]} ${out[i + 1]}`); i--; }
  return { phrases: out.flatMap((p) => (p.length > 230 ? p.match(/[\s\S]{60,200}?(?:,\s|$)|[\s\S]+$/g) : [p])).map((p) => p.trim()).filter(Boolean), reste };
}

// Retire le silence aux deux bouts d'une phrase : on règle nous-mêmes la pause.
function rogner(s) {
  const x = s.pcm, seuil = .006; let a = 0, b = x.length; while (a < b && Math.abs(x[a]) < seuil) a++; while (b > a && Math.abs(x[b - 1]) < seuil) b--;
  const m = Math.round(s.taux * .03); return { taux: s.taux, pcm: x.subarray(Math.max(0, a - m), Math.min(x.length, b + m * 2)) };
}

// Voix embarquée (Piper) : un seul travailleur, une voix par langue, chargée à la demande.
const BASE = new URL(import.meta.env.BASE_URL, location.href).href;
let inventaire = null;
export const lireInventaire = () => (inventaire ||= fetch(`${BASE}ia/inventaire.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))).then((x) => x ?? {});
class Moteur {
  constructor() { this.etats = {}; this.progres = {}; this.n = 0; this.att = new Map(); this.attentes = {}; this.essais = {}; }
  etat(l) { return this.etats[l] ?? 'froid'; }
  // La voix existe-t-elle pour cette langue (installée par « npm run ia ») ?
  async dispo(l) { return !!(await lireInventaire()).voix?.[l]; }
  // Déjà gardée par le navigateur : la charger ne coûte rien en réseau.
  async gardee(l) { try { return !!(await caches.match(`${BASE}ia/voix/${l}.onnx`)); } catch { return false; } }
  travailleur() {
    if (this.w) return this.w;
    this.w = new Worker(new URL('./voix.worker.js', import.meta.url), { type: 'module' });
    this.w.onerror = (e) => { console.warn('Voix embarquée :', e.message || 'chargement interrompu'); for (const l of Object.keys(this.etats)) if (this.etats[l] === 'charge') this.bilan(l, 'echec'); };
    this.w.onmessage = ({ data: d }) => {
      if (d.type === 'pret') this.bilan(d.langue, 'pret');
      else if (d.type === 'echec') { console.warn('Voix embarquée indisponible :', d.erreur); this.bilan(d.langue, 'echec'); }
      else if (d.type === 'progres') this.progres[d.langue] = d.p;
      else { const a = this.att.get(d.id); this.att.delete(d.id); d.type === 'son' ? a?.ok(d) : a?.non(new Error(d.erreur)); }
    };
    this.w.postMessage({ type: 'base', base: BASE });
    return this.w;
  }
  bilan(l, e) {
    // Un échec de chargement n'est pas définitif : on recommence, trois fois au plus.
    if (e === 'echec' && (this.essais[l] ?? 0) < 3) { this.etats[l] = 'froid'; this.charger(l); return; }
    this.etats[l] = e; (this.attentes[l] ?? []).splice(0).forEach((f) => f());
  }
  charger(l = 'fr') {
    if (this.etat(l) !== 'froid') return;
    try { this.travailleur(); } catch { this.etats[l] = 'echec'; return; }
    this.etats[l] = 'charge'; this.essais[l] = (this.essais[l] ?? 0) + 1; this.w.postMessage({ type: 'charger', langue: l });
  }
  attendre(l, ms) { if (this.etat(l) !== 'charge') return Promise.resolve(); return new Promise((ok) => { (this.attentes[l] ??= []).push(ok); setTimeout(ok, ms); }); }
  dire(texte, vitesse, langue = 'fr') { return new Promise((ok, non) => { const id = ++this.n; this.att.set(id, { ok, non }); this.travailleur().postMessage({ type: 'dire', id, texte, vitesse, langue }); }); }
}

// Le serveur dit une phrase. Deux essais avant de renoncer.
const serveur = {
  langues: null, avance: new Map(),
  async connaitre() { try { const r = await fetch(API + 'etat', { signal: AbortSignal.timeout(6000) }); this.langues = (await r.json()).voix ?? []; } catch { this.langues = null; } return this.langues ?? []; },
  async parle(langue) { return (this.langues ?? await this.connaitre()).includes(langue); },
  async dire(texte, langue, vitesse, premiere, signal) {
    const cle = `${langue}|${vitesse}|${texte}`, pr = this.avance.get(cle); if (pr) { try { return await pr; } catch { this.avance.delete(cle); } }
    const essai = async () => {
      const r = await fetch(API + 'voix', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texte: texte.replace(/\*/g, ' '), langue, vitesse, premiere }) });
      if (!r.ok) throw new Error(`voix ${r.status}`);
      const b = await r.arrayBuffer(), v = new DataView(b), x = new Int16Array(b, 44), pcm = new Float32Array(x.length); for (let i = 0; i < x.length; i++) pcm[i] = x[i] / 32768;
      return { pcm, taux: v.getUint32(24, true) };
    };
    try { return await essai(); } catch (e) { if (signal.aborted) throw e; return essai(); }
  },
};

export const voix = {
  dispo: true,
  m: new Moteur(), _flux: null, ctx: null,
  // Rien à télécharger quand le serveur parle.
  async prechauffer(l = 'fr') { if (!await serveur.parle(l) && !this._locale(l) && await this.m.dispo(l)) this.m.charger(l); },
  _locale(langue) {
    if (!('speechSynthesis' in window)) return null;
    let l = []; try { l = speechSynthesis.getVoices() || []; } catch { /* rien */ }
    const v = l.filter((x) => (x.lang || '').toLowerCase().startsWith(langue));
    return v.find((x) => /natural|neural|google|siri/i.test(x.name)) || v[0] || null;
  },
  _sortie(sound) {
    if (!this.ctx) {
      this.ctx = sound.ctx ?? new (window.AudioContext || window.webkitAudioContext)();
      this.an = this.ctx.createAnalyser(); this.an.fftSize = 512; this._buf = new Float32Array(512);
      this.gain = this.ctx.createGain(); this.gain.gain.value = 1.15; this.gain.connect(this.an); this.an.connect(this.ctx.destination);
    }
    this.ctx.resume().catch(() => {});
    return this.gain;
  },
  // Volume instantané de la voix, entre 0 et 1.
  niveau() {
    const f = this._flux; if (!f?.parle) return 0;
    if (f.source && this.an) { this.an.getFloatTimeDomainData(this._buf); let s = 0; for (const v of this._buf) s += v * v; return Math.min(1, Math.sqrt(s / 512) * 5); }
    return f.moyen === 'local' || f.moyen === 'enregistre' ? .35 + .3 * Math.abs(Math.sin(performance.now() / 95) * Math.sin(performance.now() / 230)) : 0;
  },

  // Ouvre une lecture continue. On lui donne du texte, elle parle dès qu'une phrase est prête.
  flux(sound, { langue = 'fr', vitesse = 1, proprietaire = 'guide', muet = false, surPhrase, surMot, surEtat, fin } = {}) {
    this.stop(sound);
    const V = this, f = (this._flux = { proprietaire, parle: false, moyen: null, vivant: true });
    let tampon = '', premiere = true, clos = false, enMarche = false, n = 0; const file = [], ctl = new AbortController();
    const pret = (async () => {
      if (muet) return (f.moyen = 'muet');
      if (await serveur.parle(langue)) return (f.moyen = 'serveur');
      // Sans serveur : la voix d'homme embarquée si elle est déjà là (ou si l'appareil n'a aucune voix),
      // sinon la voix de l'appareil, qui ne coûte rien à télécharger.
      const local = V._locale(langue), gardee = await V.m.gardee(langue);
      // Hors ligne, une voix qui n'a pas été gardée ne peut pas venir : on ne l'attend pas.
      const piper = await V.m.dispo(langue) && (V.m.etat(langue) === 'pret' || gardee || (!local && navigator.onLine));
      if (piper) { V.m.charger(langue); if (V.m.etat(langue) === 'charge') { surEtat?.('prepare'); await V.m.attendre(langue, 60000); } }
      f.moyen = V.m.etat(langue) === 'pret' ? 'piper' : local ? 'local' : 'muet'; f.local = local;
      return f.moyen;
    })();

    const prendre = (p) => {
      const o = { texte: p, i: n++ };
      const piper = () => V.m.dire(p, vitesse, langue).catch(() => V.m.dire(p, vitesse, langue));
      o.son = pret.then(async (m) => {
        if (m === 'piper') return piper();
        if (m !== 'serveur') return null;
        // Le serveur a lâché en route : la voix embarquée finit la phrase.
        try { return await serveur.dire(p, langue, vitesse, o.i === 0, ctl.signal); } catch (e) { if (ctl.signal.aborted || !await V.m.dispo(langue)) throw e; serveur.langues = null; V.m.charger(langue); await V.m.attendre(langue, 60000); return piper(); }
      }).catch((e) => { if (!ctl.signal.aborted) console.warn('Voix :', e.message); return null; }); o.son.catch(() => {});
      file.push(o); surPhrase?.(o.i, mots(p)); tourner();
    };
    const suivre = (o, duree, debut = performance.now()) => {
      const M = mots(o.texte), P = M.map(poids), tot = P.reduce((a, b) => a + b, 0); let c = 0;
      const bornes = P.map((x) => { const d = c / tot; c += x; return d; }); let k = -1;
      const pas = () => {
        if (!f.vivant || o.fini) return;
        const x = (performance.now() - debut) / duree; let j = k; while (j + 1 < M.length && bornes[j + 1] <= x) j++;
        if (j !== k) { k = j; surMot?.(o.i, k, M.length); }
        requestAnimationFrame(pas);
      };
      pas();
    };
    let finT = 0, dernierSon = null;
    const jouer = async (o) => {
      const m = await pret, t0 = performance.now(); let son = await o.son; if (!f.vivant) return;
      // Voix courte et calcul lent : on laisse la phrase suivante arriver avant de commencer.
      if (o.i === 0 && son && file[0]) { const d = son.pcm.length / son.taux, lent = (performance.now() - t0) / 1000 / d; if (d < 5 || lent > .7) await Promise.race([file[0].son, new Promise((ok) => setTimeout(ok, lent > .9 ? 3000 : 1800))]); if (!f.vivant) return; }
      if (son) {
        son = rogner(son);
        const out = V._sortie(sound), b = V.ctx.createBuffer(1, son.pcm.length, son.taux); b.copyToChannel(son.pcm, 0);
        // Chaque phrase est posée d'avance, juste après la précédente : aucun trou, même si la page est occupée.
        const s = V.ctx.createBufferSource(); s.buffer = b; s.connect(out); (f.sources ??= []).push(s);
        const quand = Math.max(V.ctx.currentTime + .04, finT + (o.i ? .16 : 0)), retard = (quand - V.ctx.currentTime) * 1000; finT = quand + b.duration; s.start(quand);
        dernierSon = new Promise((ok) => { s.onended = ok; f.lacher = ok; });
        setTimeout(() => { if (!f.vivant) return; f.source = s; f.parle = true; sound.setDuck(.22); surEtat?.('parle', { pcm: son.pcm, duree: b.duration, i: o.i }); suivre(o, b.duration * 1000); }, retard);
        // On prépare la suivante une seconde et demie avant la fin.
        dernierSon.then(() => { o.fini = true; if (f.vivant) { const l = mots(o.texte).length; surMot?.(o.i, l - 1, l); } });
        await Promise.race([dernierSon, new Promise((ok) => setTimeout(ok, Math.max(0, retard + b.duration * 1000 - 1500)))]); return;
      } else if (m === 'local') {
        f.parle = true; sound.setDuck(.22); surEtat?.('parle', { i: o.i });
        await new Promise((ok) => {
          f.lacher = ok; const u = new SpeechSynthesisUtterance(o.texte); u.voice = f.local; u.lang = f.local.lang; u.rate = vitesse;
          const est = mots(o.texte).reduce((a, x) => a + poids(x), 0) * 62 / vitesse, garde = setTimeout(ok, est * 2.5 + 4000);
          u.onstart = () => suivre(o, est); u.onend = u.onerror = () => { clearTimeout(garde); ok(); };
          speechSynthesis.speak(u);
        });
      } else {
        surEtat?.('lit', { i: o.i }); const d = mots(o.texte).reduce((a, x) => a + poids(x), 0) * 34;
        suivre(o, d); await new Promise((ok) => { f.lacher = ok; setTimeout(ok, d); });
      }
      o.fini = true; if (f.vivant) { const l = mots(o.texte).length; surMot?.(o.i, l - 1, l); }
    };
    const tourner = async () => {
      if (enMarche || !f.vivant) return; enMarche = true;
      for (;;) { while (f.vivant && file.length) await jouer(file.shift()); if (!dernierSon) break; const d = dernierSon; await d; if (!f.vivant || (!file.length && d === dernierSon)) break; }
      enMarche = false;
      if (f.vivant && clos && !file.length) { f.vivant = false; f.parle = false; if (V._flux === f) V._flux = null; sound.setDuck(1); fin?.(true); }
    };
    f.arreter = () => { if (!f.vivant) return; f.vivant = false; ctl.abort(); f.parle = false; for (const x of f.sources ?? []) try { x.stop(); } catch { /* rien */ } f.lacher?.(); fin?.(false); };
    return {
      get moyen() { return f.moyen; },
      ajouter(t) { tampon += t; const r = decouper(tampon, premiere, false); tampon = r.reste; for (const p of r.phrases) { const x = propre(p); if (x) { premiere = false; prendre(x); } } },
      terminer() { const r = decouper(tampon, premiere, true); tampon = ''; r.phrases.forEach((p) => { const x = propre(p); if (x) prendre(x); }); clos = true; tourner(); },
      arreter() { f.arreter(); if (V._flux === f) V._flux = null; },
    };
  },

  // Lecture d'un texte entier (cartels).
  // Sans serveur, la narration enregistrée (public/voix/*.mp3) prend le relais ; sans elle, la voix embarquée.
  async lire(texte, sound, fin, morceaux = []) {
    this.stop(sound);
    const f = (this._flux = { proprietaire: 'cartel', vivant: true, parle: false, moyen: 'enregistre', piste: null, lacher: null });
    f.arreter = () => { if (!f.vivant) return; f.vivant = f.parle = false; f.piste?.pause(); f.lacher?.(false); fin?.(); };
    let dit = false;
    if (morceaux.length && !await serveur.parle('fr')) for (const url of morceaux) {
      if (!f.vivant) return;
      const ok = await new Promise((r) => { const a = (f.piste = new Audio(url)); f.lacher = r; a.onplaying = () => { if (f.vivant) { f.parle = true; sound.setDuck(.22); } }; a.onended = () => r(true); a.onerror = () => r(false); a.play().catch(() => r(false)); });
      if (!ok) break; dit = true;
    }
    if (!f.vivant) return;
    f.vivant = f.parle = false; if (this._flux === f) this._flux = null;
    if (dit) { sound.setDuck(1); fin?.(); return; }
    const g = this.flux(sound, { proprietaire: 'cartel', vitesse: .97, fin: () => fin?.() }); g.ajouter(`${texte} `); g.terminer();
  },
  stop(sound, proprietaire = null) {
    const f = this._flux; if (!f || (proprietaire && f.proprietaire !== proprietaire)) return;
    this._flux = null; f.arreter(); try { speechSynthesis.cancel(); } catch { /* rien */ }
    sound.setDuck(1);
  },
  // Prépare un texte connu d'avance (le bonjour) pour qu'il parte sans attendre.
  async prevoir(texte) {
    if (!await serveur.parle('fr')) return;
    let premiere = true; const L = []; let t = `${texte} `; { const r = decouper(t, true, false); L.push(...r.phrases); const r2 = decouper(r.reste, false, true); L.push(...r2.phrases); }
    for (const p of L.map(propre).filter(Boolean)) { const k = `fr|0.97|${p}`; if (!serveur.avance.has(k)) { const pr = serveur.dire(p, 'fr', .97, premiere, new AbortController().signal); pr.catch(() => {}); serveur.avance.set(k, pr); } premiere = false; }
  },
  preparer() { serveur.connaitre(); try { speechSynthesis.getVoices(); } catch { /* rien */ } },
};
