# Le guide du musée, une IA frugale qui marche sans Internet

## Principe
Le guide répond d'abord sur l'appareil, avec des règles et une recherche BM25 dans les 96 fiches. Les fiches sont traduites d'avance en anglais et en arabe (traduction automatique, non relue par des locuteurs). L'IA en ligne ne sert que si le guide n'est pas sûr et qu'Internet est là. Hors ligne, un petit modèle de langue (LFM2.5-350M, 4 bits, 229 Mo, facultatif) rédige la réponse à partir des fiches trouvées ; une phrase qui s'en écarte est refusée et la fiche est lue. Les ordres et les questions hors sujet ne passent pas par le modèle.

| Étape | Avec Internet | Sans Internet |
|---|---|---|
| Comprendre la voix | Whisper large (Groq) | Whisper base 8 bits, dans le navigateur |
| Répondre | sur l'appareil, puis Groq en cas de doute | sur l'appareil |
| Parler | voix du serveur | Piper, voix d'homme (fr, en, ar) |

Sous chaque réponse : où elle a été calculée, les fiches utilisées, un lien Wikipédia s'il existe, et « réponse incertaine » si besoin.

## Installer
    npm install
    npm run ia       # écoute et voix sans Internet (environ 500 Mo)
    npm run build
    npm start        # http://localhost:8080
Facultatif : `npm run voix` (voix du serveur, 400 Mo) et `GROQ_API_KEY` dans `.env.local`.

## Démonstration
1. En ligne : « parle-moi de CRISPR » (aucun appel à l'IA), puis « Quelle est la capitale de la Mauritanie ? » (un appel).
2. Accessibilité > Visite sans Internet > « Garder » pour chaque ligne.
3. Couper le réseau (outils du navigateur > Réseau > Hors ligne), recharger la page.
4. « Que vois-je ici ? », « tell me about the James Webb telescope », « حدثني عن اللقاحات », « texte plus grand », « emmène-moi en 2031 ».

## Mesures (3 décembre 2026)
Machine : Intel i7-11850H, puce graphique Intel UHD, Linux, Chromium. Écoute mesurée sur un seul fil.

| Mesure | Valeur |
|---|---|
| Réponse locale (Node, 45 questions) | 0,9 ms en moyenne |
| Index des fiches | 33 ms à construire, environ 10 Mo de mémoire Node |
| Une réponse en ligne | 25 à 28 ko échangés, 1 à 2 s |
| Une réponse locale | 0 octet vers l'IA |
| Cœur de l'application | 1,6 Mo |
| Musée complet (3D, narration) | 35 Mo |
| Écoute | 77 Mo, plus le moteur commun de 15 Mo |
| Voix, par langue | 63 Mo |

Écoute, une phrase par langue (voix de synthèse, donc indicatif) :

| Modèle | Temps | Français | Anglais | Arabe | Mémoire Node |
|---|---|---|---|---|---|
| tiny (41 Mo) | 1,3 s | inutilisable | exact | inutilisable | 620 Mo |
| base (77 Mo, retenu) | 2,7 s | année comprise | exact | un mot faux | 815 Mo |

## Petit modèle de langue
Comparé avec Ollama, processeur seul, 4 questions : LFM2.5-350M (229 Mo), Gemma 3 270M (253 Mo), Qwen3 0.6B (397 Mo). Sans fiche, aucun ne donne la capitale de la Mauritanie. Avec fiche, LFM2.5 est le plus rapide (0,2 à 0,7 s). Gemma échoue en français et en arabe.
Dans le navigateur, hors ligne, 6 fils : 1,1 à 2,8 s par réponse.
Avant le contrôle des mots, 4 réponses sur 7 contenaient une erreur de fait : le contrôle est donc indispensable. Il réduit les erreurs sans les exclure. Licence : LFM Open License (restrictions pour les grandes entreprises).

## Limites connues
- Écoute sans Internet peu fiable en français et en arabe : lors de deux essais avec un micro simulé, l'année 2019 a été comprise « 2020 » puis « 209 ». Écrire est plus sûr.
- L'écoute demande beaucoup de mémoire : elle est facultative. Non testé sur un téléphone d'entrée de gamme.
- Hassaniya : une courte liste de mots est reconnue, la réponse est en arabe simple. À faire relire par des locuteurs.
- Voix arabe sans voyelles écrites : prononciation approximative. Licence de « kareem » à vérifier.
- Les questions restent sur l'appareil en mode « Toujours sur l'appareil ». Les compteurs (nombre, durée, octets) sont stockés localement, sans le texte.
