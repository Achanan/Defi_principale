// Réduit le phonétiseur Piper (18 Mo, 100 langues) au français et à l'anglais (les mots anglais cités dans une phrase française).
// Usage : node scripts/build-voix.mjs <dossier build de @diffusionstudio/piper-wasm>
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const src = process.argv[2], out = new URL('../public/voix/', import.meta.url).pathname;
let js = readFileSync(`${src}/piper_phonemize.js`, 'utf8');
const data = readFileSync(`${src}/piper_phonemize.data`);
const debut = js.indexOf('loadPackage({') + 'loadPackage('.length, fin = js.indexOf('})', debut) + 1;
const meta = JSON.parse(js.slice(debut, fin));
const garde = /espeak-ng-data\/(fr_dict|en_dict|intonations|phondata|phondata-manifest|phonindex|phontab|lang\/roa\/fr[^/]*|lang\/gmw\/en[^/]*)$/;
const parts = []; let pos = 0;
meta.files = meta.files.filter((f) => garde.test(f.filename)).map((f) => {
  const b = data.subarray(f.start, f.end), r = { filename: f.filename, start: pos, end: pos + b.length };
  parts.push(b); pos += b.length; return r;
});
meta.remote_package_size = pos;
js = js.slice(0, debut) + JSON.stringify(meta) + js.slice(fin);
writeFileSync(`${out}piper_phonemize.js`, js); writeFileSync(`${out}piper_phonemize.data`, Buffer.concat(parts));
copyFileSync(`${src}/piper_phonemize.wasm`, `${out}piper_phonemize.wasm`);
console.log(`${meta.files.length} fichiers, ${pos} octets`);
