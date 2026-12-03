// Traduit une fois pour toutes les fiches du musée en anglais et en arabe, pour que le guide réponde
// dans ces langues sans Internet. Écrit public/data/traductions.json (gardé dans le dépôt).
// Usage : node scripts/traduire.mjs   (clé GROQ_API_KEY dans .env.local ; ne retraduit que ce qui a changé)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
setDefaultAutoSelectFamilyAttemptTimeout(2500);

const racine = new URL('..', import.meta.url).pathname, sortie = `${racine}public/data/traductions.json`;
const cle = process.env.GROQ_API_KEY ?? readFileSync(`${racine}.env.local`, 'utf8').match(/^GROQ_API_KEY=(.+)$/m)?.[1]?.trim();
if (!cle) throw new Error('GROQ_API_KEY absente');
const d = JSON.parse(readFileSync(`${racine}public/data/musee_donnees.json`, 'utf8'));
const ancien = existsSync(sortie) ? JSON.parse(readFileSync(sortie, 'utf8')) : {};
const CHAMPS = ['titre', 'resume', 'impact', 'anecdote', 'qui', 'ou', 'racine_reelle'];
const LANGUES = { en: 'English', ar: 'Modern Standard Arabic (clear and simple, no diacritics)' };
const empreinte = (o) => createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 10);

// Tout ce qui se traduit : fiches, salles, visites. Chaque bloc garde son empreinte pour ne rien refaire.
const blocs = [
  ...d.items.map((it) => ({ cle: `item:${it.id}`, src: Object.fromEntries(CHAMPS.filter((c) => it[c]).map((c) => [c, it[c]])) })),
  ...d.salles.map((s) => ({ cle: `salle:${s.id}`, src: { nom: s.nom, theme: s.theme } })),
  ...d.parcours.map((p) => ({ cle: `parcours:${p.id}`, src: { nom: p.nom } })),
];

async function traduire(lot, langue) {
  const consigne = `You translate the texts of a science museum from French into ${LANGUES[langue]}. Keep every fact, number, year and proper name exactly. Keep museum room names as natural translations. Answer with one JSON object that has exactly the same keys as the input and the same nested keys, values translated.`;
  for (let essai = 1; ; essai++) {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'openai/gpt-oss-120b', temperature: .1, reasoning_effort: 'low', response_format: { type: 'json_object' }, messages: [{ role: 'system', content: consigne }, { role: 'user', content: JSON.stringify(Object.fromEntries(lot.map((b) => [b.cle, b.src]))) }] }),
    }).catch((e) => ({ ok: false, status: e.cause?.code ?? e.message }));
    if (r.ok) { const j = JSON.parse((await r.json()).choices[0].message.content); if (lot.every((b) => Object.keys(b.src).every((c) => typeof j[b.cle]?.[c] === 'string'))) return j; }
    if (essai >= 4) throw new Error(`échec (${r.status})`);
    console.log(`  nouvel essai (${r.status ?? 'réponse incomplète'})`); await new Promise((ok) => setTimeout(ok, 4000 * essai));
  }
}

const out = { ...ancien };
for (const langue of Object.keys(LANGUES)) {
  const reste = blocs.filter((b) => ancien[b.cle]?.[langue]?.h !== empreinte(b.src));
  console.log(`${langue} : ${reste.length} blocs à traduire`);
  for (let i = 0; i < reste.length; i += 6) {
    const lot = reste.slice(i, i + 6), j = await traduire(lot, langue);
    for (const b of lot) (out[b.cle] ??= {})[langue] = { h: empreinte(b.src), ...j[b.cle] };
    writeFileSync(sortie, JSON.stringify(out)); process.stdout.write(`  ${Math.min(i + 6, reste.length)}/${reste.length}\r`);
  }
  console.log('');
}
console.log('écrit', sortie, `${(JSON.stringify(out).length / 1e3).toFixed(0)} ko`);
