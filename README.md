# Application-suivi-alimentaire-et-entrainement-
Application qui permet de suivre l'apport calorique quotidiennement et le suivi des performances d'entraînement à la musculation, la course à pied et le trail

- `index.html` : l'application complète (un seul fichier, sans serveur ni dépendance).
- `MODELE.md` : modèle de données, liste des écrans, sources nutritionnelles, format CSV.
- `tests/` : tests automatiques (`node tests/lot1.cjs`, `lot2.cjs`, `lot3.cjs`, `lot4.cjs`, `plan.cjs`, `idees.cjs`, `cycle.cjs`, `calendrier.cjs` et `previsions.cjs`, avec Playwright et Chromium).
- `outils/` : scripts qui ont produit la table Ciqual et le lecteur de codes-barres intégrés à la page.

Avancement : lot 1 (profil et calcul métabolique), lot 2 (journal alimentaire), lot 3 (musculation, course et trail, calendrier par jour et par semaine), lot 4 (bilan, poids, recalage et progression), plan d'entraînement sur 10 semaines avec cycle de force, bibliothèque de 222 exercices illustrés, et idées de repas calculées pour ce qui reste à manger.

Valeurs nutritionnelles : Anses, table Ciqual 2025 (Licence Ouverte) et Open Food Facts (licence ODbL). Lecture des codes-barres : ZXing (Apache 2.0). Dépense des séances : 2024 Adult Compendium of Physical Activities et équation de course de l'ACSM.

Les données saisies restent dans le navigateur du téléphone. Ce dépôt est public : n'y dépose jamais une sauvegarde `suivi-*.json`.
