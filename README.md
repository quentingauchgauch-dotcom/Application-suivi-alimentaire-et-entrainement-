# Application-suivi-alimentaire-et-entrainement-
Application qui permet de suivre l'apport calorique quotidiennement et le suivi des performances d'entraînement à la musculation, la course à pied et le trail

- `index.html` : l'application complète (un seul fichier, sans serveur ni dépendance).
- `MODELE.md` : modèle de données, liste des écrans, sources nutritionnelles, format CSV.
- `tests/` : tests automatiques (`node tests/lot1.cjs` et `node tests/lot2.cjs`, avec Playwright et Chromium).
- `outils/` : scripts qui ont produit la table Ciqual et le lecteur de codes-barres intégrés à la page.

Avancement : lot 1 (profil et calcul métabolique) et lot 2 (journal alimentaire).

Valeurs nutritionnelles : Anses, table Ciqual 2025 (Licence Ouverte) et Open Food Facts (licence ODbL). Lecture des codes-barres : ZXing (Apache 2.0).

Les données saisies restent dans le navigateur du téléphone. Ce dépôt est public : n'y dépose jamais une sauvegarde `suivi-*.json`.
