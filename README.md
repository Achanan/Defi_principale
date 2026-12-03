# Musée des réussites de l'Humanité, 2006–2046

Nuit de l'Info 2026, frontend (Vite + Three.js, sans framework).

    npm install
    npm run dev       # développement
    npm run build     # site statique dans dist/
    npm start         # serveur de production (dist/ + guide IA), port 8080
    npm run data      # régénère public/data/musee_donnees.json depuis data/catalogue.md

- `src/world/` : 3D (dial = chronographe et trou noir, corridor = couloir du temps, models = les sculptures)
- `src/audio.js` : musique (fichier Hans Zimmer) et effets sonores synthétisés en WebAudio
- `src/ui/` : cartel et plan du musée
- `src/etat.js` : réglages, données, souvenirs qui s'effacent. `labo` stocke en local : c'est là que se branche le backend.
- Lien direct vers une année ou une œuvre : `#2019`, `#f2038`. Qualité 3D forcée : `?q=0` (haute) à `?q=3` (basse). Sans paramètre, la qualité s'adapte à la machine.

## Le guide vocal
- Écoute (Whisper) et réponses (gpt-oss-120b) passent par `serveur/ia.mjs`, qui garde la clé. Copier `.env.example` en `.env.local` et y mettre `GROQ_API_KEY`. La clé ne doit jamais être dans `src/`.
- Sans clé ou sans réseau, le guide répond avec les fiches du musée (`reponseLocale`).
- Voix du guide : homme, 31 langues, calculée sur le serveur (Supertonic 3, OpenRAIL-M). `npm run voix` télécharge le modèle (400 Mo) dans `modeles/`, hors du dépôt. `VOIX_GUIDE=M1` à `M5` change de voix (M3 par défaut).
- Voix et écoute sans Internet : `npm run ia` (environ 500 Mo, hors du dépôt). Voir `docs/IA-FRUGALE.md`.
- Narration des fiches, si le serveur ne parle pas : `public/voix/*.mp3` (Piper, voix d'homme « tom »), générée par `python scripts/voix.py fr_FR-tom-medium.onnx`.
- Le micro exige `https` ou `localhost`.
- Le site doit être servi par `npm start` : un hébergement de fichiers seuls n'a pas le relais IA.

## Défi EROOM
Le lien « Défi EROOM » (accueil et Plan) mène à `/eroom`, qui renvoie vers le projet https://github.com/Achanan/EROOM, à lancer à part :

    git clone https://github.com/Achanan/EROOM.git && cd EROOM && npm start   # port 4367

En ligne, donner son adresse au musée : `EROOM_URL=https://… npm start`.

## Musique
La bande-son utilise « Main Theme », extrait de la bande originale d’Interstellar composée par Hans Zimmer, dans `public/audio/musique.mp3`. Les droits restent ceux de leurs auteurs ; l’extrait est utilisé à des fins de démonstration. Si le fichier est absent, le site retombe sur une partition pour orgue synthétisée en direct. Les effets sonores (roue des années, cloches, plongée) sont également synthétisés.

## Ressources
`public/modeles` : NASA (domaine public) et Poly Haven (CC0). `public/textures` : planètes Solar System Scope (CC BY 4.0), nébuleuses calculées. Détails dans la page Crédits du site.
