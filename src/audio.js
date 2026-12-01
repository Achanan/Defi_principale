// Toute la bande-son est pilotée ici. La musique vient du fichier public/audio/musique.mp3
// (Hans Zimmer, thème d’Interstellar) ; si le fichier manque, une partition pour orgue est
// synthétisée en direct. Les effets (roue, cloches, plongée) sont toujours synthétisés.

const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const hz = (n) => { const m = n.match(/^([A-G]#?)(\d)$/); return 440 * 2 ** ((NOTE[m[1]] - 9) / 12 + (+m[2] - 4)); };

// 60 à la noire : la musique bat la seconde, comme le chronographe. Quatre-vingt-seize secondes
// de crescendo, d'un souffle de flûte au grand jeu, puis retour au silence.
const BAR = 4, ARC = 24;
const CHORDS = [
  ['D2', 'A2', 'D3', 'F3', 'E4', 'A4'], ['A#1', 'F2', 'D3', 'A3', 'C4', 'F4'], ['G1', 'D2', 'A#2', 'F3', 'A3', 'D4'], ['C2', 'G2', 'D3', 'G3', 'E4', 'G4'],
  ['F2', 'C3', 'F3', 'A3', 'G4', 'C5'], ['A#1', 'F2', 'D3', 'G3', 'C4', 'F4'], ['G1', 'D2', 'G2', 'A#3', 'D4', 'F4'], ['A1', 'E2', 'A2', 'D3', 'E4', 'A4'],
];
const PATTERN = [3, 5, 4, 2, 5, 3, 4, 5], DOUBLE = [3, 5, 4, 5, 2, 5, 4, 3, 5, 4, 3, 5, 4, 5, 3, 4];
const VOICE = [['A4', 1, 5], ['F4', 6, 2], ['G4', 8, 6], ['E4', 15, 4], ['C5', 19, 4], ['A4', 23, 3], ['F4', 26, 2], ['E4', 28, 4]];

export class Score {
  constructor(ctx, out) {
    this.ctx = ctx; this.bar = 0;
    const w = (...h) => { const re = new Float32Array([0, ...h]); return ctx.createPeriodicWave(re, new Float32Array(re.length), { disableNormalization: true }); };
    // Jeux d'orgue
    this.flute = w(1, .14, .07, .02); this.bourdon = w(1, .05, .3, .02, .08); this.montre = w(.8, .5, .36, .2, .15, .09, .07, .05, .03); this.plein = w(.2, .3, .16, .34, .06, .3, .04, .24, .03, .16, .02, .12);
    const f = (type, freq, q, dest) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.Q.value = q; n.connect(dest); return n; };
    this.tone = f('lowpass', 1400, .3, out); this.ost = ctx.createGain(); this.ost.gain.value = .75; this.ost.connect(this.tone);
    this.low = ctx.createGain(); this.low.gain.value = .9; this.low.connect(out);
    this.cordes = f('lowpass', 1500, .4, out);
    // Chœur : trois formants de « a »
    this.choeur = ctx.createGain(); for (const [fr, g] of [[640, 1], [1080, .55], [2550, .16]]) { const k = ctx.createGain(); k.gain.value = g; k.connect(out); this.choeur.connect(f('bandpass', fr, 5, k)); }
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = nb; this.out = out;
  }

  intensity(v, t = 2.5) { const n = this.ctx.currentTime; this.tone.frequency.setTargetAtTime(1400 + v * 2600, n, t / 3); this.ost.gain.setTargetAtTime(.75 + v * .4, n, t / 3); }

  note(wave, f, t, dur, gain, a, r, dest, det = [-3, 3]) {
    const { ctx } = this, g = ctx.createGain(), fin = Math.max(t + a, t + dur - r * .3); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.setValueAtTime(gain, fin); g.gain.setTargetAtTime(0, fin, r / 3); g.connect(dest);
    for (const c of det) { const o = ctx.createOscillator(); typeof wave === 'string' ? (o.type = wave) : o.setPeriodicWave(wave); o.frequency.value = f; o.detune.value = c + Math.random() * 1.6 - .8; o.connect(g); o.start(t); o.stop(t + dur + r * 1.7); }
  }

  bruit(t, freq, q, gain, dur) { const { ctx } = this, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.nb; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .006); g.gain.exponentialRampToValueAtTime(.00005, t + dur); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * .6); s.stop(t + dur + .02); }

  scheduleBar(t) {
    const b = this.bar % ARC, i = this.bar % 8, ch = CHORDS[i], x = b / (ARC - 1), e = b >= ARC - 1 ? .25 : x * x * (3 - 2 * x), on = (n) => Math.max(0, Math.min(1, (b - n) / 4));
    // Pédale et souffle
    this.note(this.bourdon, hz(ch[0]), t, BAR, .07 + .09 * e, .8, 2.2, this.low); if (b > 9) this.note('sine', hz(ch[0]) / (hz(ch[0]) > 60 ? 2 : 1), t, BAR, .1 * on(9), 1, 2, this.low, [0]);
    this.bruit(t, 420, .7, .006 + .006 * e, 3.6);
    // Battement de seconde dans les passages calmes
    if (b < 10) for (let s = 0; s < 4; s++) this.bruit(t + s, s % 2 ? 2100 : 2800, 9, .02 * (1 - b / 12), .05);
    // Fonds
    if (b > 2) [1, 2, 3].forEach((k) => this.note(this.montre, hz(ch[k]), t, BAR, .011 + .015 * e, .9, 2, this.tone));
    if (b > 5) [2, 3, 4].forEach((k) => this.note('sawtooth', hz(ch[k]), t, BAR, .0075 * on(5), 1.7, 2.6, this.cordes, [-9, 0, 8]));
    if (b > 9) [3, 4, 5].forEach((k) => this.note('sawtooth', hz(ch[k]), t, BAR, .012 * on(9), 1.5, 2.4, this.choeur, [-7, 6]));
    // Ostinato : croches, puis doubles croches au sommet
    if (b > 0) { const d = b >= 14 ? DOUBLE : PATTERN, p = BAR / d.length; d.forEach((k, s) => { const ac = s % 4 === 0 ? 1 : .7, tt = t + s * p; this.note(this.flute, hz(ch[k]) * (s === 5 && i % 2 ? 2 : 1), tt, p, (.03 + .024 * e) * ac, .03, .85, this.ost); if (b > 11) this.note(this.montre, hz(ch[k]), tt, p, .011 * on(11) * ac, .02, .4, this.ost, [0]); if (s % 2 === 0) this.bruit(tt, hz(ch[k]) * 3, 4, .0022, .05); }); }
    // Chant
    if (b >= 8 && b < 16) VOICE.filter((v) => Math.floor(v[1] / BAR) === i).forEach(([n, s, d]) => this.note(this.montre, hz(n), t + s - i * BAR, d, .02, .5, 2, this.tone));
    if (b >= 16 && b < 23) VOICE.filter((v) => Math.floor(v[1] / BAR) === i).forEach(([n, s, d]) => { this.note(this.montre, hz(n), t + s - i * BAR, d, .026, .25, 1.8, this.tone); this.note(this.montre, hz(n) * 2, t + s - i * BAR, d, .015, .25, 1.8, this.tone); });
    if (b >= 18 && b < 23) [2, 3, 4, 5].forEach((k) => this.note(this.plein, hz(ch[k]), t, BAR, .016 * on(17), .12, 1.6, this.tone));
    this.bar++;
  }
}

export function impulse(ctx, sec = 7) {
  const n = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n, k = .55 - .45 * x;
      lp += k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * (1 - x) ** 2.6 * Math.min(1, i / 900);
    }
  }
  return buf;
}

export class Sound {
  constructor(settings) { this.s = settings; this.ctx = null; this.side = 0; this.duck = 1; }

  get on() { return !!this.ctx && !this.s.muet; }

  async start() {
    if (this.ctx) { this.apply(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(ctx.destination);

    this.rev = ctx.createConvolver(); this.rev.buffer = impulse(ctx);
    const wet = ctx.createGain(); wet.gain.value = .9; this.rev.connect(wet); wet.connect(this.master);

    this.music = ctx.createGain(); this.music.gain.value = 0;
    this.music.connect(this.master);
    const send = ctx.createGain(); send.gain.value = .8; this.music.connect(send); send.connect(this.rev);
    this.fx = ctx.createGain(); this.fx.connect(this.master);
    this.fxSend = ctx.createGain(); this.fxSend.gain.value = .35; this.fx.connect(this.fxSend); this.fxSend.connect(this.rev);

    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb;

    // Le contexte doit être réveillé par le geste de l'utilisateur AVANT de lancer le fichier audio.
    await ctx.resume();
    if (!(await this.morceau())) {
      this.score = new Score(ctx, this.music); this.next = ctx.currentTime + .4;
      this.timer = setInterval(() => this.pump(), 250); this.pump();
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { ctx.suspend().catch(() => {}); this.piste?.pause(); }
      else { ctx.resume().catch(() => {}); this.piste?.play().catch(() => {}); }
    });
    this.apply(2.5);
  }

  // Un fichier déposé dans public/audio/ (musique.mp3, .ogg ou .m4a) remplace la partition.
  // On ne teste pas l'en-tête HTTP : certains serveurs le refusent. On essaie simplement de lire.
  async morceau() {
    for (const ext of ['mp3', 'ogg', 'm4a']) {
      const a = new Audio(`${import.meta.env.BASE_URL}audio/musique.${ext}`);
      a.loop = true; a.preload = 'auto'; a.volume = 1;
      try {
        const src = this.ctx.createMediaElementSource(a);
        const g = this.ctx.createGain(); g.gain.value = 1;
        src.connect(g); g.connect(this.music);
        await a.play();
        this.piste = a; this.pisteGain = g;
        return true;
      } catch { a.pause(); a.removeAttribute('src'); a.load(); }
    }
    return false;
  }

  pump() {
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + .05;
    while (this.next < now + 2.2) { this.score.scheduleBar(this.next); this.next += BAR; }
  }

  apply(t = .3) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.s.muet ? 0 : 1, now, t / 3);
    this.music.gain.setTargetAtTime(this.s.muet ? 0 : this.s.volMusique * .95 * this.duck, now, t / 3);
    this.fx.gain.setTargetAtTime(this.s.volEffets, now, .05);
  }

  setDuck(v) { this.duck = v; this.apply(.8); }
  intensity(v, t) { this.score?.intensity(v, t); }

  burst(freq, q, gain, dur, t) {
    const { ctx } = this, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.fx); s.start(t, Math.random()); s.stop(t + dur + .02);
  }

  ping(freq, gain, dur, t, type = 'sine') {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .006);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + dur + .02);
  }

  // Échappement mécanique : deux chocs rapprochés (ancre, puis roue), tic et tac alternés.
  tick(strong = 0) {
    if (!this.on) return;
    const t = this.ctx.currentTime + .005, a = (this.side ^= 1);
    const k = .5 + strong * .5;
    this.burst(a ? 3900 : 3100, 5, .55 * k, .03, t);
    this.ping(a ? 2350 : 1880, .07 * k, .05, t, 'triangle');
    this.burst(a ? 2300 : 1900, 8, .32 * k, .035, t + .021);
    this.ping(a ? 210 : 175, .16 * k, .09, t);
    if (strong > .6) this.ping(98, .28 * strong, .5, t);
  }

  // La roue des années : un cliquet métallique large, comme un cadenas à molette.
  // Le son change de hauteur selon le sens du défilement, et s'épaissit quand on tourne vite.
  annee(dir = 1, force = 1) {
    if (!this.on) return;
    const t = this.ctx.currentTime + .004, d = dir < 0 ? .84 : 1, k = .45 + force * .55;
    this.burst(3300 * d, 5.5, .34 * k, .028, t);
    this.ping(1580 * d, .06 * k, .055, t, 'triangle');
    this.burst(2250 * d, 8.5, .22 * k, .038, t + .014);
    this.ping(246 * d, .12 * k, .12, t);
    this.ping(123 * d, .08 * k, .2, t + .004);
    if (force > .7) this.burst(820 * d, 1.1, .07 * k, .16, t + .01);
  }

  bell(step = 0) {
    if (!this.on) return;
    const t = this.ctx.currentTime + .005;
    [1, 2.01, 2.98].forEach((m, i) => this.ping(587.33 * 2 ** (step / 12) * m, .06 / (i + 1), 1.3 - i * .3, t));
  }

  hover() { if (this.on) this.ping(1174.7, .018, .25, this.ctx.currentTime + .005); }

  open() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    [293.66, 440, 659.26].forEach((f, i) => this.ping(f, .05, 1.4, t + i * .07, 'triangle'));
  }

  restore() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    [293.66, 349.23, 440, 587.33, 880].forEach((f, i) => this.ping(f, .06, 1.8, t + i * .11, 'triangle'));
  }

  no() { if (this.on) { const t = this.ctx.currentTime; this.ping(146.8, .12, .4, t, 'triangle'); this.ping(138.6, .1, .5, t + .1, 'triangle'); } }

  warp(dur) {
    if (!this.on) return;
    const { ctx } = this, t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = .9;
    f.frequency.setValueAtTime(90, t);
    f.frequency.exponentialRampToValueAtTime(1500, t + dur * .55);
    f.frequency.exponentialRampToValueAtTime(110, t + dur);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(.34, t + dur * .55);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur + .3);
    s.connect(f); f.connect(g); g.connect(this.fx); s.start(t); s.stop(t + dur + .4);

    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.setValueAtTime(36, t); o.frequency.exponentialRampToValueAtTime(82, t + dur * .6);
    o.frequency.exponentialRampToValueAtTime(34, t + dur + .5);
    og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(.32, t + dur * .5);
    og.gain.exponentialRampToValueAtTime(.0001, t + dur + .6);
    o.connect(og); og.connect(this.fx); o.start(t); o.stop(t + dur + .7);

    this.intensity(1, dur);
    setTimeout(() => this.intensity(.25, 5), dur * 1000 + 600);
  }

  arrive() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.ping(49, .34, 2, t); this.ping(73.4, .16, 2.4, t);
    [587.33, 880].forEach((f, i) => this.ping(f, .025, 2.6, t + .1 + i * .12));
  }
}

// Guide vocal (lecture à voix haute par le navigateur).
// Les voix arrivent souvent APRÈS le chargement de la page : on attend « voiceschanged »,
// puis on choisit une voix française masculine et on découpe le texte (Chrome coupe les
// longues lectures au bout d'un quart de minute).
export const voice = {
  dispo: 'speechSynthesis' in window,
  _voix: null, _token: 0, _timer: null,
  _voixDispo() { try { return speechSynthesis.getVoices() || []; } catch { return []; } },
  _choisir() {
    const vs = this._voixDispo(); if (!vs.length) return null;
    const fr = vs.filter((v) => /^fr/i.test(v.lang || ''));
    // Voix masculine : noms connus sur Windows, macOS, iOS, Android et Linux.
    const homme = /(thomas|daniel|paul|henri|alain|jacques|pierre|yves|jean|guy|bernard|marc|luc|rémy|remy|male|homme)/i;
    const femme = /(amelie|amélie|audrey|aurelie|aurélie|marie|julie|chantal|virginie|female|femme|google français|google francais)/i;
    return fr.find((v) => homme.test(v.name)) || fr.find((v) => !femme.test(v.name)) || fr[0] || null;
  },
  _attendreVoix(ms = 1500) {
    if (!this.dispo) return Promise.resolve(null);
    if (this._voixDispo().length) { this._voix = this._choisir(); return Promise.resolve(this._voix); }
    return new Promise((ok) => {
      let fini = false, timer = 0;
      const done = () => {
        if (fini) return; fini = true; try { speechSynthesis.onvoiceschanged = null; } catch { /* rien */ }
        clearTimeout(timer); this._voix = this._choisir(); ok(this._voix);
      };
      try { speechSynthesis.onvoiceschanged = done; } catch { /* rien */ }
      timer = setTimeout(done, ms);
      try { speechSynthesis.getVoices(); } catch { /* rien */ }
    });
  },
  preparer() { this._attendreVoix(2200).catch(() => {}); },
  _decouper(texte = '') {
    const phrases = String(texte).replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*/g) || [String(texte)];
    const out = []; let buf = '';
    for (const p of phrases) {
      const s = p.trim(); if (!s) continue;
      if ((buf ? buf.length + 1 : 0) + s.length > 170) { if (buf) out.push(buf); buf = s; }
      else buf = buf ? `${buf} ${s}` : s;
    }
    if (buf) out.push(buf);
    return out.filter(Boolean);
  },
  async lire(texte, sound, fin) {
    if (!this.dispo) { fin?.(); return; }
    const token = ++this._token;
    try { speechSynthesis.cancel(); } catch { /* rien */ }
    clearInterval(this._timer);
    const voix = this._voix || (await this._attendreVoix(1600));
    if (token !== this._token) return;
    const parts = this._decouper(texte); if (!parts.length) { fin?.(); return; }
    sound.setDuck(.26);
    let i = 0;
    const fini = () => { if (token !== this._token) return; clearInterval(this._timer); this._timer = null; sound.setDuck(1); fin?.(); };
    const suivant = () => {
      if (token !== this._token) return;
      if (i >= parts.length) return fini();
      const u = new SpeechSynthesisUtterance(parts[i++]);
      const masculin = /(thomas|daniel|paul|henri|alain|jacques|pierre|yves|jean|guy|bernard|marc|luc|rémy|remy|male|homme)/i.test(voix?.name || '');
      u.lang = 'fr-FR'; u.rate = .92; u.pitch = masculin ? .82 : .74; u.volume = 1;
      if (voix) u.voice = voix;
      u.onend = suivant;
      u.onerror = (e) => { if (e.error === 'interrupted' || e.error === 'canceled') return; suivant(); };
      try { speechSynthesis.speak(u); } catch { suivant(); }
    };
    // Chrome suspend la synthèse après quelques secondes : on la relance en douceur.
    this._timer = setInterval(() => { try { if (speechSynthesis.paused) speechSynthesis.resume(); } catch { /* rien */ } }, 4000);
    suivant();
  },
  stop(sound) {
    this._token++; clearInterval(this._timer); this._timer = null;
    try { speechSynthesis.cancel(); } catch { /* rien */ }
    sound.setDuck(1);
  },
};
