# Modèle de données, écrans et formats de fichiers

## Principes

1. **Les entrées sont stockées, les résultats sont recalculés.** Métabolisme, dépense, cible, macros, allure et moyenne sur 7 jours ne sont jamais enregistrés.
2. **Tout est daté** (`AAAA-MM-JJ`, heure locale). Changer le profil crée une version datée : un jour passé garde les réglages qui étaient en vigueur.
3. **Un seul poids de référence** : la dernière pesée à la date calculée.
4. **Une valeur nutritionnelle porte toujours sa source.**

## État enregistré (`localStorage`, clé `suivi.etat`)

| Liste | Champs | Lot |
|---|---|---|
| racine | `application`, `version` (schéma : 1), `reglages.dernierExport` | 1 |
| `profils[]` | `depuis`, `sexe`, `age`, `ageSaisiLe`, `tailleCm`, `masseGrassePct` (ou `null`), `facteurActivite`, `ecartPct`, `protGKg`, `lipGKg` | 1 |
| `pesees[]` | `date` (une par jour), `poidsKg` | 1, écran dédié au lot 4 |
| `aliments[]` | `id`, `nom`, `marque`, `unite` (`g` ou `ml`), `pour100` { `kcal`, `protG`, `glucG`, `lipG`, `fibresG` }, `source` { `type`, `ref` } | 2 |
| `journal[]` | `id`, `date`, `repas`, `alimentId`, `quantite`, copie figée de `nom`, `kcal`, `protG`, `glucG`, `lipG` | 2 |
| `seances[]` | `id`, `date`, `type` (`muscu` ou `course`), `nom`, `dureeMin`, `met`, `metSource`, puis `exercices[]` { `nom`, `series[]` { `reps`, `chargeKg` } } ou `course` { `distanceKm`, `deniveleM` } | 3 |
| `calibrages[]` | `id`, `date`, `debut`, `fin`, `poidsPrevuKg`, `poidsObserveKg`, `correctionKcal`, `statut` (`propose`, `accepte`, `refuse`) | 4 |

Le journal copie les valeurs au moment de la saisie : corriger un aliment ne réécrit pas les jours passés.

## Écrans

| Écran | Contenu | Lot |
|---|---|---|
| Profil | Formulaire : sexe, âge, taille, poids, masse grasse, activité | 1 |
| Estimation | Cible, écart, macros, détail du calcul, marge d'erreur | 1 |
| Données | Export et import JSON (import CSV à partir du lot 2) | 1 |
| Journal | Repas du jour, totaux face à la cible | 2 |
| Aliments | Recherche, saisie, import CSV | 2 |
| Séances | Liste, saisie musculation, saisie course, import CSV | 3 |
| Bilan | Mangé, dépensé, reste du jour | 4 |
| Progression | Pesées, tendance sur 7 jours, charges et allures, recalage | 4 |

Navigation finale, en bas de l'écran : Bilan, Journal, Séances, Progression, Réglages. Réglages regroupera Estimation, Profil et Données.

## Formats CSV proposés

UTF-8, séparateur `;`, décimales avec virgule ou point, première ligne = en-têtes.

**`aliments.csv`** : valeurs pour 100 g ou 100 ml. `source` est obligatoire.

```csv
nom;marque;unite;kcal;proteines;glucides;lipides;fibres;source
```

**`seances.csv`** : une ligne par série de musculation, ou une ligne par course. Les lignes de même `date`, `type` et `seance` forment une séance. `duree_min` et `met` se lisent sur la première ligne de la séance.

```csv
date;type;seance;exercice;serie;reps;charge_kg;distance_km;denivele_m;duree_min;met
```
