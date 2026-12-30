# Application-suivi-alimentaire-et-entrainement-
Application qui permet de suivre l'apport calorique quotidiennement et le suivi des performances d'entraînement à la musculation, la course à pied, le trail et la randonnée

- `index.html` : l'application complète (un seul fichier, sans serveur ni dépendance).
- `MODELE.md` : modèle de données, liste des écrans, sources nutritionnelles, format CSV.
- `tests/` : tests automatiques (`node tests/lot1.cjs`, `lot2.cjs`, `lot3.cjs`, `lot4.cjs`, `plan.cjs`, `idees.cjs`, `cycle.cjs`, `calendrier.cjs`, `previsions.cjs`, `charte.cjs`, `unites.cjs`, `miennes.cjs`, `jours.cjs`, `objectifs.cjs`, `accueil.cjs`, `validees.cjs`, `trail.cjs` et `allures.cjs`, avec Playwright et Chromium).
- `outils/` : scripts qui ont produit la table Ciqual, la table des mesures ménagères, le lecteur de codes-barres et les polices intégrés à la page.
- `licences/` : licences des polices.

Avancement : lot 1 (profil et calcul métabolique), lot 2 (journal alimentaire), lot 3 (musculation, course et trail, calendrier par jour, par semaine et par mois), lot 4 (bilan, poids, recalage et progression), plan d'entraînement sur 10 semaines avec cycle de force, bibliothèque de 222 exercices illustrés, idées de repas calculées pour ce qui reste à manger, écran d'accueil avec prédictions, et objectifs datés de course, de trail, de force ou de randonnée avec leur plan.

Valeurs nutritionnelles : Anses, table Ciqual 2025 (Licence Ouverte) et Open Food Facts (licence ODbL). Poids des cuillères et des pièces : USDA (domaine public). Lecture des codes-barres : ZXing (Apache 2.0). Polices : Bricolage Grotesque et Inter (SIL Open Font 1.1). Dépense des séances : 2024 Adult Compendium of Physical Activities et équation de course de l'ACSM.

Les données saisies restent dans le navigateur du téléphone. Ce dépôt est public : n'y dépose jamais une sauvegarde `suivi-*.json`.
