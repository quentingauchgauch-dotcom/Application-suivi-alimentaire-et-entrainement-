# Modèle de données, écrans et formats de fichiers

## Principes

1. **Les entrées sont stockées, les résultats sont recalculés.** Métabolisme, dépense, cible, macros, allure et moyenne sur 7 jours ne sont jamais enregistrés.
2. **Tout est daté** (`AAAA-MM-JJ`, heure locale). Changer le profil crée une version datée : un jour passé garde les réglages qui étaient en vigueur.
3. **Un seul poids de référence** : la moyenne des pesées des 7 derniers jours s'il y en a au moins 3, sinon la dernière pesée à la date calculée.
4. **Une valeur nutritionnelle porte toujours sa source.**

## État enregistré (`localStorage`, clé `suivi.etat`)

| Liste | Champs | Lot |
|---|---|---|
| racine | `application`, `version` (schéma : 2), `reglages.dernierExport` | 1 |
| `profils[]` | `depuis`, `sexe`, `age`, `ageSaisiLe`, `tailleCm`, `masseGrassePct` (ou `null`), `facteurActivite`, `objectif` (`perte`, `prise`, `recomposition`, `maintien` ; affichés « Perte de graisse », « Prise de masse », « Prise de muscle et perte de graisse », « Maintien »), `poidsCibleKg` (ou `null`), `dateCible` (ou `null`), `ecartPct`, `protGKg`, `lipGKg` | 1 |
| `pesees[]` | `date` (une par jour), `poidsKg` | 1, écran dédié au lot 4 |
| `aliments[]` (seulement ceux déjà utilisés ou créés) | `id` (`ciqual:<code>`, `off:<code-barres>` ou `saisie:<unique>`), `nom`, `marque`, `unite` (`g` ou `ml`), `pour100` { `kcal`, `protG`, `glucG`, `lipG` } (`null` = inconnu), `mentions` (« traces », « < 0,5 »), `portion`, `code`, `source` { `type` (`ciqual`, `off`, `saisie`), `ref` } | 2 |
| `journal[]` | `id`, `date`, `repas` (`petit-dejeuner`, `dejeuner`, `diner`, `collation`), `alimentId`, `quantite`, copie figée de `nom`, `unite`, `kcal`, `protG`, `glucG`, `lipG` | 2 |
| `seances[]` | `id`, `date`, `type` (`muscu` ou `course`), `nom` (vide accepté), `dureeMin`, `met` (`null`, sauf MET fourni par un CSV), puis `intensite` (`classique`, `lourde`, `intense`) et `exercices[]` { `nom`, `series[]` { `reps`, `chargeKg` (0 = poids du corps) } }, ou `course` { `distanceKm`, `deniveleM` (ou `null`) } | 3 |
| `programme` (ou `null`) | `texte` (tel que tu l'écris), `modifieLe` | 3 |
| `calibrages[]` | `id`, `date`, `debut`, `fin`, `poidsPrevuKg`, `poidsObserveKg`, `correctionKcal` (total en vigueur, en kcal par jour), `statut` (`accepte`, `refuse`, `retire`). Une proposition n'est pas enregistrée tant que tu n'as pas décidé | 4 |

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

La saisie de musculation en cours est gardée à part (clé `suivi.brouillon`), hors sauvegarde, puis effacée à l'enregistrement.

## Programme de la semaine

Texte libre, relu à chaque affichage. Une ligne « jour : séance », puis une ligne par exercice. Il reste sur le téléphone et dans la sauvegarde JSON.

```
Mardi : Haut du corps
Développé couché : 3 × 10 à 60 kg
Tractions : 4 × 6 PDC
Dimanche : Sortie longue
```

- `2 × 20 kg` se lit comme deux disques, soit 40 kg. `3 × 10 × 60 kg` se lit comme 3 séries de 10 à 60 kg.
- Une séance sans exercice est une course si son nom contient EF, fractionné, sortie, footing, trail, seuil, tempo ou VMA.
- Une séance prévue est faite quand une séance du même nom est notée dans la semaine.
- Préremplissage : dernière performance, sauf si le programme a été modifié depuis. Ce qui n'est pas précisé reste vide.

## Dépense des séances

Dépense nette = (MET − 1) × poids du jour × durée en heures. Elle s'ajoute à la dépense du jour **avant** l'écart de l'objectif : à −15 %, une séance de 188 kcal relève la cible de 159 kcal.

| Activité | MET | Source |
|---|---|---|
| Musculation classique | 3,5 | [2024 Adult Compendium](https://pacompendium.com), code 02054 |
| Musculation lourde | 5 | code 02052 |
| Musculation très intense | 6 | code 02050 |
| Course à plat | 6,5 à 6,6 km/h ; 7,8 à 7,3 ; 8,5 à 8,2 ; 9,3 à 9,9 ; 11 à 11,3 ; 12 à 12,9 ; 13 à 14,5 ; 14,8 à 16,1 | codes 12028, 12029, 12030, 12050, 12070, 12090, 12110, 12120 |
| Montée | + 0,9 × D+ (m) ÷ durée (min) ÷ 3,5 | équation de course de l'ACSM |

Entre deux vitesses, la valeur est interpolée. Hors de la table, le coût net par kilomètre de l'extrémité est conservé. La descente n'est pas créditée.

## Recalage de la dépense

1. **Période** : jusqu'à 28 jours, terminée hier. Elle repart de zéro après une décision, un changement d'écart d'au moins 5 points, d'activité ou de formule. Les 7 premiers jours d'un nouvel écart sont écartés dès qu'il reste 14 jours, car ils reflètent surtout l'eau.
2. **Données exigées** : 80 % des jours notés (un jour compte à partir de la moitié du métabolisme de base), et 8 pesées réparties sur les deux tiers de la période (5 pour l'indice de 14 jours).
3. **Écart** = kcal mangées par jour − pente des pesées (kg par jour) × 7 700 − dépense estimée. La pente est une droite des moindres carrés sur toutes les pesées.
4. **Part retenue** = (10 % de la dépense)² ÷ ((10 % de la dépense)² + erreur type²). Plus les pesées sont dispersées, moins l'écart est retenu.
5. **Limites** : correction totale bornée à ± 20 % de la dépense hors sport, ignorée sous 50 kcal, arrondie à 10. La cible ne descend jamais sous le métabolisme de base.
6. **Effet** : à partir du jour où tu acceptes. Les jours passés gardent leur cible.

Simulation avec le code de l'application (2 000 périodes de 28 jours par cas, pesées bruitées de 0,6 kg, journal imprécis de 150 kcal) : l'erreur type sur la dépense passe d'environ 240 à 100-145 kcal selon la régularité des pesées. Une correction acceptée aggrave l'erreur dans 17 à 29 % des cas, d'où la validation manuelle.

## Progression

- **Charges** : 1RM estimé (Epley) = charge × (1 + répétitions ÷ 30), sur la meilleure série du jour. Peu fiable au-delà de 12 répétitions. Un exercice toujours fait au poids du corps est suivi en répétitions ; s'il est parfois lesté, le poids du corps est ajouté à la charge.
- **Allures** : par nom de séance dès 2 sorties, et toutes courses confondues.
- **Par semaine** : kilomètres, dénivelé, charge soulevée, sur 12 semaines.

## Écrans

| Écran | Contenu | Lot |
|---|---|---|
| Profil | Formulaire : sexe, âge, taille, poids, masse grasse, activité | 1 |
| Estimation | Cible, écart, objectif, poids visé et date d'arrivée, macros, détail du calcul, marge d'erreur | 1 |
| Données | Export et import JSON | 1 |
| Journal | Repas du jour, totaux face à la cible | 2 |
| Ajout d'aliment (fenêtres du journal) | Recherche par nom, scan de code-barres, quantité, saisie d'une étiquette | 2 |
| Séances | Semaine en cours, liste, saisie musculation, saisie course. L'import CSV est dans Données | 3 |
| Bilan | Mangé, dépensé et reste du jour ; pesées et moyenne sur 7 jours ; recalage ; progression des charges, des allures et des totaux par semaine | 4 |

Navigation en bas de l'écran : Journal, Séances, Bilan et Réglages (Estimation, Profil, Données).

## Décisions prises

- Pas d'import CSV pour les aliments.
- Recalage : première indication après 14 jours sans changer la cible, ajustement proposé après 28 jours, toujours soumis à validation.
- Course et trail : le dénivelé positif (`deniveleM`, facultatif) compte dans la dépense.

## Format CSV des séances

UTF-8 ou Windows-1252, séparateur `;` (`,` et tabulation acceptés), décimales avec virgule ou point, dates `AAAA-MM-JJ` ou `JJ/MM/AAAA`, première ligne = en-têtes. Colonnes obligatoires : `date`, `type`, `duree_min`. Une seule erreur fait refuser tout le fichier. Une séance déjà notée à l'identique est ignorée, comme les séances dont le nom commence par « Exemple ».

**`seances.csv`** : une ligne par série de musculation, ou une ligne par course. Les lignes de même `date`, `type` et `seance` forment une séance. `duree_min` et `met` se lisent sur la première ligne de la séance qui les porte. `type` vaut `muscu` ou `course` (`musculation`, `trail` et `running` sont acceptés). Sans `met`, l'application prend ceux du tableau plus haut.

```csv
date;type;seance;exercice;serie;reps;charge_kg;distance_km;denivele_m;duree_min;met
```
