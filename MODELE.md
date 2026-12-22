# Modèle de données, écrans et formats de fichiers

## Principes

1. **Les entrées sont stockées, les résultats sont recalculés.** Métabolisme, dépense, cible, macros, allure et moyenne sur 7 jours ne sont jamais enregistrés.
2. **Tout est daté** (`AAAA-MM-JJ`, heure locale). Changer le profil crée une version datée : un jour passé garde les réglages qui étaient en vigueur.
3. **Un seul poids de référence** : la dernière pesée à la date calculée.
4. **Une valeur nutritionnelle porte toujours sa source.**

## État enregistré (`localStorage`, clé `suivi.etat`)

| Liste | Champs | Lot |
|---|---|---|
| racine | `application`, `version` (schéma : 2), `reglages.dernierExport` | 1 |
| `profils[]` | `depuis`, `sexe`, `age`, `ageSaisiLe`, `tailleCm`, `masseGrassePct` (ou `null`), `facteurActivite`, `objectif` (`perte`, `prise`, `recomposition`, `maintien` ; affichés « Perte de graisse », « Prise de masse », « Prise de muscle et perte de graisse », « Maintien »), `poidsCibleKg` (ou `null`), `dateCible` (ou `null`), `ecartPct`, `protGKg`, `lipGKg` | 1 |
| `pesees[]` | `date` (une par jour), `poidsKg` | 1, écran dédié au lot 4 |
| `aliments[]` (seulement ceux déjà utilisés ou créés) | `id` (`ciqual:<code>`, `off:<code-barres>` ou `saisie:<unique>`), `nom`, `marque`, `unite` (`g` ou `ml`), `pour100` { `kcal`, `protG`, `glucG`, `lipG` } (`null` = inconnu), `mentions` (« traces », « < 0,5 »), `portion`, `code`, `source` { `type` (`ciqual`, `off`, `saisie`), `ref` } | 2 |
| `journal[]` | `id`, `date`, `repas` (`petit-dejeuner`, `dejeuner`, `diner`, `collation`), `alimentId`, `quantite`, copie figée de `nom`, `unite`, `kcal`, `protG`, `glucG`, `lipG` | 2 |
| `seances[]` | `id`, `date`, `type` (`muscu` ou `course`), `nom`, `dureeMin`, `met`, `metSource`, puis `exercices[]` { `nom`, `series[]` { `reps`, `chargeKg` } } ou `course` { `distanceKm`, `deniveleM` } | 3 |
| `calibrages[]` | `id`, `date`, `debut`, `fin`, `poidsPrevuKg`, `poidsObserveKg`, `correctionKcal`, `statut` (`propose`, `accepte`, `refuse`) | 4 |

Schéma 2 : ajout de `objectif`, `poidsCibleKg` et `dateCible`. Les données et sauvegardes du schéma 1 sont converties à la lecture ; l'objectif se déduit du signe de l'écart.

La date d'arrivée est toujours recalculée, jamais enregistrée. `dateCible` est la date souhaitée.

Le journal copie les valeurs au moment de la saisie : corriger un aliment ne réécrit pas les jours passés.

## Sources des valeurs nutritionnelles

| Source | Usage | Accès |
|---|---|---|
| Anses, table Ciqual 2025, 3 484 aliments, [doi:10.57745/RDMHWY](https://doi.org/10.57745/RDMHWY), Licence Ouverte | Aliments bruts et courants, pour 100 g de partie comestible. Énergie selon le règlement UE 1169/2011, protéines N × 6,25 : la règle des étiquettes | Intégrée à la page, hors ligne |
| [Open Food Facts](https://fr.openfoodfacts.org), base collaborative, licence ODbL | Produits emballés, par nom ou code-barres. Le mot ou le code est envoyé à leur site | En ligne, sur demande |
| Saisie personnelle | Étiquette recopiée à la main | Hors ligne |

- Une valeur absente reste inconnue : elle est affichée « ? » et le total du jour est signalé incomplet.
- « traces » et « < 0,5 » sont affichés tels quels et comptés 0 dans les totaux.
- Un aliment sans énergie connue ne peut pas entrer au journal sans saisie de l'étiquette.

## Écrans

| Écran | Contenu | Lot |
|---|---|---|
| Profil | Formulaire : sexe, âge, taille, poids, masse grasse, activité | 1 |
| Estimation | Cible, écart, objectif, poids visé et date d'arrivée, macros, détail du calcul, marge d'erreur | 1 |
| Données | Export et import JSON | 1 |
| Journal | Repas du jour, totaux face à la cible | 2 |
| Ajout d'aliment (fenêtres du journal) | Recherche par nom, scan de code-barres, quantité, saisie d'une étiquette | 2 |
| Séances | Liste, saisie musculation, saisie course, import CSV | 3 |
| Bilan | Mangé, dépensé, reste du jour | 4 |
| Progression | Pesées, tendance sur 7 jours, charges et allures, recalage | 4 |

Navigation en bas de l'écran : Journal et Réglages (Estimation, Profil, Données). Séances s'ajoutera au lot 3, Bilan et Progression au lot 4.

## Décisions prises

- Pas d'import CSV pour les aliments.
- Recalage : première indication après 14 jours sans changer la cible, ajustement proposé après 28 jours, toujours soumis à validation.
- Course et trail : le dénivelé positif (`deniveleM`, facultatif) compte dans la dépense.

## Format CSV proposé pour les séances (lot 3)

UTF-8, séparateur `;`, décimales avec virgule ou point, première ligne = en-têtes.

**`seances.csv`** : une ligne par série de musculation, ou une ligne par course. Les lignes de même `date`, `type` et `seance` forment une séance. `duree_min` et `met` se lisent sur la première ligne de la séance.

```csv
date;type;seance;exercice;serie;reps;charge_kg;distance_km;denivele_m;duree_min;met
```
