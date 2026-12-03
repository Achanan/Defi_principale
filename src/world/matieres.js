import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import chiffres from './chiffres.json';

const base = import.meta.env.BASE_URL;
// Les images sont décodées hors du fil principal : leur arrivée ne fige pas l'affichage.
const txl = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), cache = new Map(), prets = new Map();
export function texture(nom, srgb = true) {
  const k = nom + srgb;
  if (!cache.has(k)) {
    const t = new THREE.Texture(); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.flipY = false;
    prets.set(k, new Promise((ok) => txl.load(`${base}textures/${nom}.webp`, (i) => { t.image = i; t.needsUpdate = true; ok(t); }, undefined, () => ok(t))));
    cache.set(k, t);
  }
  return cache.get(k);
}
export const pret = (nom, srgb = true) => { texture(nom, srgb); return prets.get(nom + srgb); };

// Grain de surface : micro-rayures et variations de poli, partagé par toutes les matières.
function grain() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 90; i++) { const r = 20 + Math.random() * 110, x = Math.random() * n, y = Math.random() * n, v = Math.random() > .5 ? 255 : 60; for (const [dx, dy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) { const k = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); k.addColorStop(0, `rgba(${v},${v},${v},.10)`); k.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = k; g.fillRect(0, 0, n, n); } }
  g.lineWidth = .7;
  for (let i = 0; i < 900; i++) { const v = Math.random() > .5 ? 245 : 80; g.strokeStyle = `rgba(${v},${v},${v},${.05 + Math.random() * .16})`; const x = Math.random() * n, y = Math.random() * n, a = Math.random() * 6.3, l = 6 + Math.random() * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4; return t;
}
let _g; const G = () => (_g ||= grain());
const P = (o) => new THREE.MeshPhysicalMaterial(o);
const fin = { riche: true };
export const reglerMatieres = (riche) => { fin.riche = riche; };

// Orfèvrerie : porcelaine, titane, or, obsidienne, émail, verre. Rien d'autre.
export const mat = {
  porcelaine: () => P({ color: '#cfc7b8', roughness: .42, roughnessMap: G(), clearcoat: .55, clearcoatRoughness: .2 }),
  titane: () => P({ color: '#95918b', metalness: 1, roughness: .46, roughnessMap: G(), anisotropy: .55 }),
  acier: () => P({ color: '#c9c6c1', metalness: 1, roughness: .26, roughnessMap: G() }),
  or: () => P({ color: '#d9a052', metalness: 1, roughness: .33, roughnessMap: G() }),
  bronze: () => P({ color: '#7d5a38', metalness: 1, roughness: .44, roughnessMap: G() }),
  obsidienne: () => P({ color: '#0a0908', metalness: .1, roughness: .2, roughnessMap: G(), clearcoat: 1, clearcoatRoughness: .05 }),
  pierre: () => P({ color: '#77706a', roughness: .95, bumpMap: G(), bumpScale: 2 }),
  email: (c) => P({ color: new THREE.Color(c).multiplyScalar(.5), metalness: .35, roughness: .32, roughnessMap: G(), clearcoat: 1, clearcoatRoughness: .06 }),
  chair: (c) => P({ color: new THREE.Color(c).multiplyScalar(.7), roughness: .45, clearcoat: .7, clearcoatRoughness: .25, sheen: 1, sheenColor: new THREE.Color(c), sheenRoughness: .4 }),
  verre: (c = '#f5ecdf') => (fin.riche
    ? P({ color: '#ffffff', transmission: 1, thickness: .9, roughness: .035, ior: 1.46, attenuationColor: new THREE.Color(c), attenuationDistance: 1.5, specularIntensity: 1, side: THREE.FrontSide })
    : P({ color: c, roughness: .05, metalness: .1, transparent: true, opacity: .2, depthWrite: false })),
  lueur: (c, k = 1.6) => { const m = new THREE.MeshBasicMaterial({ color: c }); m.color.multiplyScalar(k); return m; },
};

// Éclairage de studio pour bijoux : boîtes à lumière sur fond noir, plus la nébuleuse de l'époque.
export function environnement(renderer, carte, force = 1) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), jetables = [];
  const pan = (w, h, x, y, z, k, c = '#ffffff') => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }), p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p); jetables.push(p.geometry, m); };
  if (carte) { const m = new THREE.MeshBasicMaterial({ map: carte, side: THREE.BackSide }); m.color.multiplyScalar(1.5 * force); const g = new THREE.SphereGeometry(40, 32, 20); s.add(new THREE.Mesh(g, m)); jetables.push(g, m); }
  pan(12, 5, 1, 11, 4, 9); pan(2.2, 14, -11, 1, 5, 7, '#fff1de'); pan(1.1, 14, 11, 2, 2, 9, '#fff3e2'); pan(9, .6, 0, -5, 10, 2.2); pan(5, 9, 6, 4, -11, 3.4, '#ffe9d0'); pan(.7, 12, -7, 2, -9, 8, '#ffe9d2');
  const t = pm.fromScene(s, .012).texture; pm.dispose(); jetables.forEach((j) => j.dispose()); return t;
}

// ---------- Chiffres en volume ----------
const police = new FontLoader().parse(chiffres), geos = new Map();
export function chiffre(c, taille, prof, biseau, seg = 10) {
  const k = `${c}|${taille}|${prof}`;
  if (!geos.has(k)) geos.set(k, new TextGeometry(c, { font: police, size: taille, depth: prof, curveSegments: seg, bevelEnabled: true, bevelThickness: biseau, bevelSize: biseau * .55, bevelSegments: 3 }));
  return geos.get(k);
}
export function annee3d(y, taille, prof, biseau, m, esp = 1) {
  const g = new THREE.Group(); let x = 0; const k = taille / 1000;
  for (const c of String(y)) { const me = new THREE.Mesh(chiffre(c, taille, prof, biseau), m); me.position.x = x; g.add(me); x += chiffres.glyphs[c].ha * k * esp; }
  g.children.forEach((c) => { c.position.x -= x / 2; c.position.y = -taille * .36; }); g.userData.largeur = x; return g;
}

// ---------- Modèles ----------
try { MeshoptDecoder.useWorkers?.(2); } catch { /* décodage sur place */ }
const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), glc = new Map();
export function modele(nom) {
  if (!glc.has(nom)) glc.set(nom, gl.loadAsync(`${base}modeles/${nom}.glb`).then((r) => { r.scene.traverse((o) => { if (o.isMesh && !o.geometry.attributes.normal) o.geometry.computeVertexNormals(); }); return r.scene; }).catch((e) => { glc.delete(nom); throw e; }));
  return glc.get(nom).then((s) => s.clone(true));
}
