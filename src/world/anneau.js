// L'anneau des années : la même pièce sert au chronographe et à la roue posée dans chaque salle.
import * as THREE from 'three';
import { mat, annee3d } from './matieres.js';

export const Y0 = 2006, Y1 = 2046, N = Y1 - Y0 + 1;
export const STEP = (Math.PI * 2) / 44;
export const tour = (pts, m, seg = 260) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m);

export function creerAnneau({ taille = .36, grossir = .42, fond = null } = {}) {
  const ring = new THREE.Group(), or = mat.or(), ti = mat.titane(), ob = mat.obsidienne();
  ti.color.set('#26231f'); ti.anisotropy = .2; ti.roughness = .8; or.roughness = .42; if (fond) { ob.color.set(fond); ob.roughness = .62; ob.specularIntensity = .22; ob.clearcoat = 0; }
  // Lunette : corps en titane sombre, gorge d'obsidienne, filets d'or.
  ring.add(tour([[9.95, -.9], [10.5, -1.12], [10.86, -1.02], [10.94, -.84], [10.62, -.74], [10.6, .58], [10.9, .7], [10.84, .92], [10.5, 1.04], [10.02, .84], [9.95, -.9]], ti));
  ring.add(tour([[10.615, -.72], [10.63, -.7], [10.63, .55], [10.615, .57]], ob));
  for (const [r, y, e] of [[10.64, .57, .022], [10.64, -.72, .022], [10.86, .82, .03], [10.92, -.93, .034], [10.02, .86, .02]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, e, 10, 320), or); t.rotation.x = Math.PI / 2; t.position.y = y; ring.add(t); }
  const o = new THREE.Object3D();
  // Douze graduations par an, une par mois.
  const tk = new THREE.InstancedMesh(new THREE.BoxGeometry(.02, 1, .03), new THREE.MeshPhysicalMaterial({ color: '#fff', metalness: 1, roughness: .22 }), N * 12), c1 = new THREE.Color('#e9b068'), c2 = new THREE.Color('#f3dcb6');
  for (let i = 0; i < N * 12; i++) { const y = i / 12, a = (y - .5 + 1 / 24) * STEP, g = i % 12 === 0, m = i % 6 === 0, h = g ? .42 : m ? .26 : .14; o.position.set(Math.sin(a) * 10.65, .53 - h / 2, Math.cos(a) * 10.65); o.rotation.set(0, a, 0); o.scale.set(g ? 1.7 : 1, h, 1); o.updateMatrix(); tk.setMatrixAt(i, o.matrix); tk.setColorAt(i, y < 20 + 11 / 12 ? c1 : c2); }
  ring.add(tk);
  const nums = [], hits = [];
  for (let i = 0; i < N; i++) {
    const m = new THREE.MeshPhysicalMaterial({ color: i <= 20 ? '#e2aa62' : '#f0d9b4', metalness: 1, roughness: .2, emissive: '#000' }), g = annee3d(Y0 + i, taille, .05, .014, m, 1.06), a = i * STEP;
    g.position.set(Math.sin(a) * 10.66, -.2, Math.cos(a) * 10.66); g.rotation.y = a; g.userData = { i, m };
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.1), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.i = i; g.add(hit); nums.push(g); hits.push(hit); ring.add(g);
  }
  return {
    ring, nums, hits, or, ti,
    maj(pos) {
      ring.rotation.y = -pos * STEP;
      for (const m of nums) { const d = Math.abs(m.userData.i - pos), f = Math.max(0, 1 - d); m.scale.setScalar(1 + f * grossir); const v = m.userData.i <= 20; m.userData.m.emissive.setRGB((v ? .2 : .22) + .45 * f, (v ? .125 : .18) + .4 * f, (v ? .05 : .11) + .28 * f); }
    },
  };
}

// Index : aiguille de verre et d'or, posée au-dessus de l'année choisie.
export function creerAiguille(or) {
  const n = new THREE.Group(), pt = new THREE.Mesh(new THREE.ConeGeometry(.16, .42, 4), mat.lueur('#ffe6bd', 1.1)); pt.rotation.x = Math.PI; n.add(pt); return n;
}
