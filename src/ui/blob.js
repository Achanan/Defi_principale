import * as THREE from 'three';

// Boule déformée (shader de bruit de Perlin) : adaptation vanilla du composant
// r3f-blob, sans React ni post-traitement. Sert de visage à l'assistant.
const vertexShader = `
uniform float u_intensity, u_time;
varying vec3 vN, vP, vO; varying float vD;
// Bruit de gradient (Perlin) compact.
vec3 h3(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return -1.+2.*fract(sin(p)*43758.5453); }
float no(vec3 p){ vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(dot(h3(i),f),dot(h3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),mix(dot(h3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(h3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),mix(mix(dot(h3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(h3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),mix(dot(h3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(h3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z); }
float forme(vec3 d){ vec3 q=d*1.25+vec3(0.,u_time*.9,u_time*.6); return no(q)*1.5+no(d*2.7-u_time*1.3)*.22; }
void main(){
  vec3 d=normalize(position); float f=forme(d); vD=f; vec3 p=d*(2.+u_intensity*f);
  // Normale exacte de la surface déformée : la lumière glisse dessus sans facettes.
  vec3 t=normalize(cross(d,abs(d.y)>.9?vec3(1,0,0):vec3(0,1,0))), b=cross(d,t); float e=.035;
  vec3 d1=normalize(d+t*e), d2=normalize(d+b*e); vec3 p1=d1*(2.+u_intensity*forme(d1)), p2=d2*(2.+u_intensity*forme(d2));
  vN=normalMatrix*normalize(cross(p1-p,p2-p)); vO=p; vec4 v=modelViewMatrix*vec4(p,1.); vP=v.xyz; gl_Position=projectionMatrix*v; }`;

// Une goutte de nuit polie : elle reflète une lumière d'or à gauche, une lumière d'ivoire à droite,
// et laisse voir à l'intérieur la braise du même dégradé que l'onde de la voix.
const fragmentShader = `
uniform float u_time, u_vol, u_centre, u_pense; uniform vec3 u_or, u_ivoire, u_glace;
varying vec3 vN, vP, vO; varying float vD;
vec3 rampe(float g){ return g<.5?mix(u_or,u_ivoire,g*2.):mix(u_ivoire,u_glace,g*2.-1.); }
float boite(vec3 r,vec3 d,float a,float b){ return smoothstep(a,b,dot(r,normalize(d))); }
void main(){
  vec3 n=normalize(vN), v=normalize(-vP); if(dot(n,v)<0.)n=-n; vec3 r=reflect(-v,n); float f=pow(1.-clamp(dot(n,v),0.,1.),3.), nv=clamp(dot(n,v),0.,1.);
  float x=(vP.x-u_centre)/3.1, g=clamp(.5+x*.62+(vP.y*.06)+vD*.1,0.,1.); vec3 c=rampe(g), co=rampe(clamp(.5+n.x*.75,0.,1.));
  vec3 col;
    vec3 nuit=vec3(.016,.012,.008); float br=clamp(vD*.5+.5,0.,1.); vec3 ci=rampe(clamp(.5+x*.55+vD*.22,0.,1.));
    // Braise intérieure, plus vive quand il parle ou réfléchit.
    col=nuit+ci*(.05+.34*br*br+.8*u_vol*br)*pow(nv,.8);
    // Liseré : or d'un côté, ivoire de l'autre.
    col+=co*(f*2.1+pow(1.-nv,1.6)*.22);
    col+=mix(u_or,u_ivoire,.12)*pow(boite(r,vec3(-1.,.28,.42),.42,1.),2.2)*1.35+u_glace*pow(boite(r,vec3(1.,.02,.36),.42,1.),2.2)*1.35;
    col+=vec3(1.,.97,.93)*pow(boite(r,vec3(-.22,1.,.5),.72,1.),3.)*1.15+ci*pow(boite(r,vec3(.1,-1.,.35),.5,1.),2.)*.5;
  col+=c*u_pense*.12; col=col/(1.+col*.28); gl_FragColor=vec4(pow(max(col,0.),vec3(.92)),1.);
}`;

// Les couleurs de la voix, partagées par le personnage et par l'onde.
export const VOIX = ['#ffb84a', '#e58a2c', '#fff0d8'];

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.calme === '1';

export function creerBlob(canvas, { or = VOIX[0], ivoire = VOIX[1], glace = VOIX[2], niveau = () => 0 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.debug.checkShaderErrors = import.meta.env.DEV;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 100);
  camera.position.set(0, 0, 11.4);

  const uniforms = {
    u_time: { value: 0 },
    u_intensity: { value: .3 },
    u_or: { value: new THREE.Color(or) },
    u_glace: { value: new THREE.Color(glace) },
    u_ivoire: { value: new THREE.Color(ivoire) },
    u_centre: { value: 0 },
    u_vol: { value: 0 }, u_pense: { value: 0 },
  };
  for (const k of ['u_or', 'u_ivoire', 'u_glace']) uniforms[k].value.convertLinearToSRGB();
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(2, 88, 60),
    new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms })
  );
  mesh.scale.setScalar(1.5);
  scene.add(mesh);

  let pret = false; const prepare = renderer.compileAsync(scene, camera).catch(() => {}).then(() => { pret = true; });
  const etat = { survol: false, pense: false, parle: false, actif: false };
  const cible = new THREE.Vector3(), courante = new THREE.Vector3();
  const souris = new THREE.Vector2();

  let loupe = 1;
  function taille() {
    const w = canvas.clientWidth || 120, h = canvas.clientHeight || 120;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * loupe); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(taille);
  ro.observe(canvas);
  taille();

  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    souris.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    etat.survol = true;
  });
  canvas.addEventListener('pointerleave', () => { etat.survol = false; souris.set(0, 0); });

  let elapsed = 0, avant = performance.now(), vol = 0, tour = 0;
  // Gestes : une suite d'instants, chacun avec une hauteur, un étirement et une inclinaison.
  const GESTES = {
    saut: [1, (k) => { const b = Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k * .45), s = Math.sin(k * Math.PI * 4) * .16 * (1 - k); return { y: b * 1.05, ex: 1 - s, ey: 1 + s, tour: 0, z: 0 }; }],
    salut: [1.7, (k) => { const e = Math.sin(k * Math.PI); return { y: e * .5, ex: 1, ey: 1 + Math.sin(k * 24) * .03 * e, tour: 0, z: Math.sin(k * Math.PI * 5) * .34 * e, x: Math.sin(k * Math.PI * 5) * .3 * e }; }],
    vrille: [1.1, (k) => { const e = k * k * (3 - 2 * k); return { y: Math.sin(k * Math.PI) * .5, ex: 1 - Math.sin(k * Math.PI) * .12, ey: 1 + Math.sin(k * Math.PI) * .16, tour: e * Math.PI * 4, z: 0 }; }],
    pose: [.7, (k) => { const s = Math.sin(k * Math.PI * 3) * (1 - k) * .3; return { y: -Math.abs(s) * .4, ex: 1 + s, ey: 1 - s, tour: 0, z: 0 }; }],
    oui: [.8, (k) => { const s = Math.sin(k * Math.PI * 4) * (1 - k); return { y: s * .35, ex: 1 - s * .06, ey: 1 + s * .06, tour: 0, z: 0 }; }],
  };
  let geste = null;
  const regard = new THREE.Vector2(), N = { y: 0, ex: 1, ey: 1, tour: 0, z: 0, x: 0 };

  renderer.setAnimationLoop(() => {
    if (!pret || !etat.actif || document.hidden || canvas.offsetParent === null) return;
    const ici = performance.now(); let dt = (ici - avant) / 1000;
    // Au repos, trente images par seconde suffisent à le faire respirer.
    const vif = geste || etat.pense || etat.parle || etat.survol || vol > .02 || loupe > 1; if (!vif && dt < 1 / 32) return;
    dt = Math.min(dt, .06); avant = ici; const calme = reduced();
    vol += (niveau() - vol) * (1 - Math.exp(-dt * 20)); elapsed += calme ? dt * .2 : dt;
    const t = .4 * elapsed, base = etat.pense ? .55 : etat.survol ? .42 : .3;
    let g = N; if (geste) { const k = Math.min(1, (ici - geste.t) / 1000 / geste.d); g = calme ? N : { ...N, ...geste.f(k) }; if (k >= 1) { const f = geste.fin; geste = null; f(); } }
    // La boule vibre avec la vraie voix, celle du guide ou celle du visiteur.
    const u = uniforms, s = 1.5 * (1 + vol * .14);
    u.u_intensity.value += (base + vol * .75 - u.u_intensity.value) * (1 - Math.exp(-dt * (4 + vol * 14)));
    u.u_time.value = t; u.u_vol.value = vol; u.u_pense.value += ((etat.pense ? 1 : 0) - u.u_pense.value) * .1;
    // Elle suit légèrement le curseur, avec inertie, ou regarde ce dont elle parle.
    cible.set((etat.survol ? souris.x : regard.x) * .9, (etat.survol ? souris.y : regard.y) * .9, 0); courante.lerp(cible, 1 - Math.exp(-dt * 6));
    mesh.scale.set(s * g.ex, s * g.ey, s * g.ex); mesh.position.set(courante.x + g.x, courante.y + g.y, 0); u.u_centre.value = mesh.position.x;
    tour += dt * (etat.pense ? 1.4 : .18); mesh.rotation.set(Math.sin(t * .5) * .08, tour + g.tour, g.z);
    renderer.render(scene, camera);
  });

  return {
    canvas, prepare,
    activer(v = true) { etat.actif = v; avant = performance.now(); },
    survol(v) { etat.survol = v; },
    pense(v) { etat.pense = v; },
    parle(v) { etat.parle = v; },
    regarde(x = 0, y = 0) { regard.set(x, y); },
    // Rendu plus fin pendant que le personnage est grand, au milieu de l'écran.
    loupe(k) { if (k !== loupe) { loupe = k; taille(); } },
    geste(n) { return new Promise((ok) => { geste?.fin(); const [d, f] = GESTES[n]; geste = { t: performance.now(), d, f, fin: ok }; }); },
    detruire() {
      ro.disconnect();
      renderer.setAnimationLoop(null);
      mesh.geometry.dispose();
      mesh.material.dispose();
      renderer.dispose();
    },
  };
}
