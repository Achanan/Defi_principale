# Musée des réussites de l'Humanité, 2006–2046

Nuit de l'Info 2026, frontend (Vite + Three.js, sans framework).

    npm install
    npm run dev       # développement
    npm run build     # site statique dans dist/
    npm run data      # régénère public/data/musee_donnees.json depuis data/catalogue.md
    python scripts/voix.py fr_FR-tom-medium.onnx   # régénère la narration (voir l'en-tête du script)

- `src/world/` : 3D (dial = chronographe et trou noir, corridor = couloir du temps, models = les sculptures)
- `src/audio.js` : musique originale et sons, synthétisés en WebAudio
- `src/ui/` : cartel et plan du musée
- `src/etat.js` : réglages, données, souvenirs qui s'effacent. `labo` stocke en local : c'est là que se branche le backend.
- Lien direct vers une année ou une œuvre : `#2019`, `#f2038`. Qualité 3D forcée : `?q=0` (haute) à `?q=3` (basse).

## Musique
Par défaut, une partition originale pour orgue est synthétisée. Un fichier `public/audio/musique.mp3` (ou `.ogg`, `.m4a`) la remplace automatiquement : n'y mettez qu'un morceau que vous avez le droit de diffuser. Ce fichier est ignoré par git.

## Voix
`public/voix/` contient la narration de chaque cartel, en voix d'homme (Piper, voix « tom »), générée par `scripts/voix.py`. Si un fichier manque, le navigateur lit le texte avec sa propre voix.

## Navigation
Chronographe : glisser l'anneau, molette ou flèches, Entrée pour partir. Dans une année : glisser pour regarder, balayer vite (ou molette, flèches) pour changer d'année, cliquer une œuvre ; une fois l'œuvre ouverte, glisser la fait tourner. Une consigne courte s'affiche la première fois.

## Performances
La définition s'ajuste en continu pour rester fluide (`src/world/engine.js`, `adapt`) ; les puces graphiques intégrées démarrent un cran plus bas.

## Ressources
`public/modeles` : NASA (domaine public) et Poly Haven (CC0). `public/textures` : planètes Solar System Scope (CC BY 4.0), nébuleuses calculées. Détails dans la page Crédits du site.
