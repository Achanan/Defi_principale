# Musée des réussites de l'Humanité, 2006–2046

Nuit de l'Info 2026, frontend (Vite + Three.js, sans framework).

    npm install
    npm run dev       # développement
    npm run build     # site statique dans dist/
    npm run data      # régénère public/data/musee_donnees.json depuis data/catalogue.md

- `src/world/` : 3D (dial = chronographe et trou noir, corridor = couloir du temps, models = les sculptures)
- `src/audio.js` : musique (fichier Hans Zimmer) et effets sonores synthétisés en WebAudio
- `src/ui/` : cartel et plan du musée
- `src/etat.js` : réglages, données, souvenirs qui s'effacent. `labo` stocke en local : c'est là que se branche le backend.
- Lien direct vers une année ou une œuvre : `#2019`, `#f2038`. Qualité 3D forcée : `?q=0` (haute) à `?q=3` (basse). Sans paramètre, la qualité s'adapte à la machine.

## Musique
La bande-son utilise « Main Theme », extrait de la bande originale d’Interstellar composée par Hans Zimmer, dans `public/audio/musique.mp3`. Les droits restent ceux de leurs auteurs ; l’extrait est utilisé à des fins de démonstration. Si le fichier est absent, le site retombe sur une partition pour orgue synthétisée en direct. Les effets sonores (roue des années, cloches, plongée) sont également synthétisés.

## Ressources
`public/modeles` : NASA (domaine public) et Poly Haven (CC0). `public/textures` : planètes Solar System Scope (CC BY 4.0), nébuleuses calculées. Détails dans la page Crédits du site.
