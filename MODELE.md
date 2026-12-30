# Modèle de données, écrans et formats de fichiers

## Principes

1. **Les entrées sont stockées, les résultats sont recalculés.** Métabolisme, dépense, cible, macros, allure et moyenne sur 7 jours ne sont jamais enregistrés.
2. **Tout est daté** (`AAAA-MM-JJ`, heure locale). Changer le profil crée une version datée : un jour passé garde les réglages qui étaient en vigueur.
3. **Un seul poids de référence** : la moyenne des pesées des 7 derniers jours s'il y en a au moins 3, sinon la dernière pesée à la date calculée.
4. **Une valeur nutritionnelle porte toujours sa source.**

## État enregistré (`localStorage`, clé `suivi.etat`)

| Liste | Champs | Lot |
|---|---|---|
| racine | `application`, `version` (schéma : 2), `reglages` { `dernierExport`, `exclus`, `repas` (clés des repas affichés), `vueSeances` (`jour`, `semaine` ou `mois`), `prenom`, `nom` } (facultatifs dans une ancienne sauvegarde) | 1 |
| `profils[]` | `depuis`, `sexe`, `age`, `ageSaisiLe`, `tailleCm`, `masseGrassePct` (ou `null`), `facteurActivite`, `objectif` (`perte`, `prise`, `recomposition`, `maintien` ; affichés « Perte de graisse », « Prise de masse », « Prise de muscle et perte de graisse », « Maintien »), `poidsCibleKg` (ou `null`), `dateCible` (ou `null`), `ecartPct`, `protGKg`, `lipGKg` | 1 |
| `pesees[]` | `date` (une par jour), `poidsKg` | 1, écran dédié au lot 4 |
| `aliments[]` (seulement ceux déjà utilisés ou créés) | `id` (`ciqual:<code>`, `off:<code-barres>` ou `saisie:<unique>`), `nom`, `marque`, `unite` (`g` ou `ml`), `pour100` { `kcal`, `protG`, `glucG`, `lipG` } (`null` = inconnu), `mentions` (« traces », « < 0,5 »), `portion`, `code`, `source` { `type` (`ciqual`, `off`, `saisie`), `ref` }, `mesures` (facultatif : poids d'une unité corrigés ou pesés par toi, par exemple { `soupe`: 12 }) | 2 |
| `journal[]` | `id`, `date`, `repas` (`petit-dejeuner`, `matin`, `dejeuner`, `gouter`, `diner`, `collation`), `alimentId`, `quantite` (toujours en g ou en ml), `saisie` (facultatif : { `nombre`, `unite` } quand la quantité n'est pas saisie en g ou en ml), copie figée de `nom`, `unite`, `kcal`, `protG`, `glucG`, `lipG` | 2 |
| `seances[]` | `id`, `date`, `type` (`muscu`, `course`, `trail` ou `rando`), `nom` (obligatoire à la saisie ; vide accepté dans une ancienne sauvegarde ou un CSV), `dureeMin`, `met` (`null`, sauf MET fourni par un CSV), puis `intensite` (`classique`, `lourde`, `intense`) et `exercices[]` { `nom`, `series[]` { `reps`, `chargeKg` (0 = poids du corps) } }, ou, pour une course, un trail et une randonnée, `course` { `distanceKm`, `deniveleM` (ou `null`), `test` (facultatif : { `distanceKm`, `dureeMin` }, test chronométré à l'intérieur de la sortie) } | 3 |
| `objectifs[]`, facultatif, triés par date | `id`, `type` (`course`, `trail`, `muscu`, `rando`), `nom`, `debut` (jour de création), `date` (jour J, 104 semaines au plus). Course, trail et randonnée : `distanceKm`, `deniveleM`, `tempsMin` (ou `null`), `jours[]` (0 = lundi), `depart` { `km` par semaine, `longue`, `dplus` (trail : plus gros dénivelé du mois, facultatif), `reference` (facultatif : résultat déclaré { `distanceKm`, `deniveleM`, `dureeMin`, `date` }), `fcMax` (facultatif, bpm) }, `jourLongue` (facultatif : jour choisi pour la sortie longue), `pentePct` (trail, facultatif : pente de la côte d'entraînement, 10 % sinon). Musculation : `exercice`, `chargeKg`, `reps`, `departKg` (maximum estimé au départ) | Objectifs |
| `programme` (ou `null`) | `texte` (tel que tu l'écris), `modifieLe`. Plan, facultatif dans une ancienne sauvegarde : `debut` (lundi de la semaine 1), `semaines` (10 ; une ancienne durée est convertie à la lecture et le cycle démarre cette semaine-là), `allegee` (décharge en semaine 6), `margeCoursePct` (0, 3, 5 ou 10), `bases` (par exercice ou course : date à partir de laquelle l'historique compte), `references` (par grand exercice : `max` gardé au dernier retour manuel en semaine 1, et `depart`, la ligne du programme à laquelle il correspond) | 3, plan |
| `jours` { date : … }, facultatif | Changements d'une seule date. `sans[]` : séances du programme retirées, écrites `type\|nom` en minuscules. `avec[]` { `id`, `nom`, `type`, `remplace` (séance du programme modifiée, même écriture ; absent pour un ajout), `suit` (séance du programme d'origine, facultatif : elle donne les objectifs d'une séance renommée ou déplacée ; `plan\|<id>` pour une séance créée par un objectif), `note` (consigne, facultatif), `blocs[]` (facultatif : contenu d'une séance de plan déplacée), puis `exercices[]` { `nom`, `series[]` { `reps`, `chargeKg` } absent si l'objectif reste celui du plan } ou `distanceKm`, `deniveleM` (`null` : ceux du plan) } |
| `mesSeances[]`, facultatif | Séances créées une fois, à placer ensuite. { `id`, `nom`, `type`, puis `exercices[]` { `nom`, `series[]` (départ écrit, facultatif), `depuis` (date de ce départ) }, ou `distanceKm` et `deniveleM` }. Une séance placée un jour en est une copie dans `jours`, où `series` devient `depart` |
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
| [USDA, FoodData Central, SR Legacy](https://fdc.nal.usda.gov/download-datasets), avril 2018 (domaine public) | Poids d'une cuillère, d'un cl ou d'une pièce, jamais les calories | Intégrée à la page par `outils/mesures.py` |

- Une valeur absente reste inconnue : elle est affichée « ? » et le total du jour est signalé incomplet.
- « traces » et « < 0,5 » sont affichés tels quels et comptés 0 dans les totaux.
- Un aliment sans énergie connue ne peut pas entrer au journal sans saisie de l'étiquette.

La saisie de musculation en cours est gardée à part (clé `suivi.brouillon`), hors sauvegarde, puis effacée à l'enregistrement.

## Unités du journal

| Unité | Valeur |
|---|---|
| g, ml | Unité de l'étiquette ou de Ciqual |
| cl, c. à café, c. à soupe | 10, 5 et 15 ml, cuillères rases |
| verre, bol | 20 et 30 cl, choix de l'application, modifiables |
| pièce, tranche, portion | Poids par aliment. Pièce : taille moyenne, partie comestible seule (ni noyau, ni coquille, ni peau d'agrume ou de banane). Portion : celle d'Open Food Facts si elle existe |

- **Volume vers poids** : g par ml de l'USDA. Une règle relie le début du nom de l'aliment à un aliment de l'USDA ; la première qui convient s'applique. Environ un quart des aliments Ciqual sont reliés. Des aliments voisins partagent parfois la même densité (yaourts et fromage blanc, sauces diverses).
- **Poids inconnu** : l'unité est rangée sous « À peser une fois » et le poids est demandé. Il est gardé dans `mesures`. Aucun poids n'est inventé.
- **Poids modifiable** : ta valeur remplace celle de l'USDA pour cet aliment. Une cuillère corrigée vaut pour l'autre cuillère ; un cl corrigé vaut pour tous les volumes.
- **Lignes déjà notées** : elles gardent le poids du jour de la saisie.
- **Refusé** : poids vide ou négatif, plus de 4 g par ml de contenance, total hors de 0,1 à 5 000 g.
- **Produit en ml** : les grammes n'y sont pas proposés, car sa densité est inconnue.

## Programme de la semaine

Texte libre, relu à chaque affichage. Une ligne « jour : séance », puis une ligne par exercice. Il reste sur le téléphone et dans la sauvegarde JSON.

```
Mardi : Haut du corps
Développé couché : 3 × 10 à 60 kg
Tractions : 4 × 6 PDC
Jeudi : Force
Squat : 4 × 6 à 80 kg, +5 kg
Planche : 3 × 30-60 PDC
Dimanche : Sortie longue 12 km, 300 m D+
```

- `2 × 20 kg` se lit comme deux disques, soit 40 kg. `3 × 10 × 60 kg` se lit comme 3 séries de 10 à 60 kg.
- `30-60` est la plage de répétitions, ou de secondes pour un exercice tenu. `+5 kg` est la hausse, `12 km` la distance de départ.
- `cycle de force` ou `double progression` sur la ligne choisit la méthode. Sans rien, les grands exercices suivent le cycle.
- L'éditeur visuel (jour, ordre, ajout depuis la bibliothèque, réglage) réécrit ces mêmes lignes.
- La première lettre de chaque nom et de chaque note passe en majuscule à la lecture. La progression ignore la casse.
- Une séance sans exercice est une randonnée si son nom contient randonnée, marche ou trek, un trail s'il contient « trail », une course si elle porte une distance ou si son nom contient EF, fractionné, sortie, footing, seuil, tempo ou VMA.
- La même règle vaut partout : une séance ou un objectif de course dont le nom contient « trail » devient un trail, y compris dans une ancienne sauvegarde.
- Trail du programme : si moins de 80 % de la montée prévue est faite, l'objectif est refait. Montée pas notée : supposée faite.
- Une séance prévue est faite quand une séance du même nom est notée dans la semaine.

## Calendrier et page d'exercice

Écran Séances : une semaine à la fois, sept jours en haut, vue « Jour » ou « Semaine ». Tout se déduit du programme, des changements du jour (`jours`), des séances validées et de la saisie en cours.

| Séance prévue | Affichage |
|---|---|
| Une séance du même nom est notée ce jour-là | Faite |
| ... notée un autre jour de la semaine | « Faite mardi… », avec un renvoi vers ce jour |
| Saisie en cours | Séries faites sur séries prévues, « Reprendre » |
| Semaine en cours | « Commencer » ; un jour à venir, « Faire aujourd'hui », notée à la date du jour |
| Semaine passée, rien de noté | « Non faite ». « Faite comme prévu » remplit les séries prévues et la dernière durée ; « Noter après coup » laisse tout à saisir. Date et objectif de cette semaine-là, sans les séances venues après |
| Semaine suivante | Prévision, en lecture seule |

- Le calendrier remonte au plus ancien entre la première séance notée et le début du plan. Il avance de 10 semaines.
- Les séances non faites suivent le programme actuel : ses anciennes versions ne sont pas gardées.
- **Page d'exercice** : charge à mettre et répétitions en grand, une pastille par série, « Valider la série », puis image, consigne, objectif et dernière performance.
- Elle lit et écrit les cases du tableau ci-dessous : une seule saisie, un seul brouillon. La charge changée se reporte sur les séries suivantes pas encore faites. Les répétitions ne comptent qu'une fois validées.
- Boutons − et + : 1 répétition ou 5 secondes ; 1 kg sous 40 kg, puis 2,5 kg. Toute valeur peut être tapée.
- Une seule séance en cours à la fois : les exercices des autres restent consultables, sans saisie.

### Séances d'un jour : ajouter, modifier, déplacer, supprimer

- **Séance prévue** : « Modifier » change le nom, la date, les exercices, leur ordre, les séries, les répétitions, la charge ou la distance, pour cette date seulement. « Supprimer » demande : ce jour, ou toutes les semaines.
- **Ajouter une séance** : aujourd'hui et jusqu'à 10 semaines plus tard, avec ou sans programme. « Répéter chaque semaine » l'écrit dans le programme, et les chiffres saisis deviennent le point de départ de la progression.
- **Séance notée** : « Modifier » et « Supprimer », quelle que soit sa date.
- « Rétablir le programme de ce jour » annule les retraits et les modifications d'une date, sans toucher aux séances ajoutées. Chaque changement s'annule aussi depuis le message affiché.
- Un champ laissé vide suit l'objectif du plan. Un chiffre tapé devient l'objectif de ce jour, et l'exercice est noté avec `adapte: true`.
- **Progression d'un exercice adapté** : plus léger que le plan, il ne compte ni comme un échec ni comme une réussite. Aussi lourd ou plus lourd et réussi, il compte normalement.
- La progression suit le nom : une séance déplacée la garde. Une séance renommée pour un jour suit les objectifs de l'originale, et compte pour elle une fois validée.
- Une séance ajoutée remplace le repos du jour. Deux séances du même nom sont refusées à la même date.
- **Nom obligatoire** pour valider une séance, en musculation comme en course. Sans nom, la saisie reste en cours et n'est pas perdue. Une séance dont toutes les séries sont faites affiche « À valider » : elle ne compte dans les dépenses et l'historique qu'une fois validée.

### Mes séances : créer, enregistrer, placer

| Geste | Effet |
|---|---|
| Créer une séance | Enregistrée dans `mesSeances`. Rien au calendrier. Le nom doit pouvoir se relire dans le programme : ni virgule, ni parenthèse, ni distance |
| Placer un jour | Copie dans `jours`. Refusée si la même séance est déjà prévue ce jour-là |
| Placer dans le plan | Lignes ajoutées au programme, chaque semaine le jour choisi |
| Modifier, supprimer | Les copies déjà placées et l'historique ne changent pas |
| « Garder dans mes séances » | Depuis la fenêtre d'une séance d'un jour. Même nom et même type : mise à jour |

Chiffres d'une séance placée un jour :

1. Rien de validé sous ce nom depuis `depuis` : les chiffres écrits, tels quels.
2. Ensuite : la progression habituelle, cycle de force ou double progression, en partant de ce départ. Sans programme, tous les exercices suivent la double progression.
3. Une date plus lointaine garde le même objectif tant que rien de nouveau n'est validé : aucune semaine type ne garantit les séances entre les deux.
4. Champ laissé vide : objectif calculé comme pour toute séance ajoutée.

Placée dans le plan, la séance part de la charge actuelle si elle dépasse le départ écrit. Placée un jour et chaque semaine, elle ne compte qu'une fois ce jour-là.

## Tableau de la séance

Une ligne par exercice, une colonne par série : ✓, charge, répétitions. Il se remplit pendant la séance.

- La charge de l'objectif est préremplie. Les répétitions visées sont en gris et ne comptent pas tant qu'elles ne sont pas saisies.
- ✓ note la série comme prévu, un second appui l'efface. Changer une charge la reporte sur les séries suivantes pas encore faites.
- Une charge inconnue (« ? ») est demandée à l'enregistrement. « PDC » : case vide, poids du corps.
- Sous le nom : le changement par rapport à la fois précédente et ta note. Toucher le nom ouvre la page de l'exercice ; « Renommer ou retirer » revient au tableau avec ses réglages : nom, ajouter ou retirer une série, retirer l'exercice.
- Chaque chiffre est gardé tout de suite dans `suivi.brouillon`. Une séance fermée avant la fin se reprend depuis l'écran Séances.

## Plan sur 10 semaines

Aucun objectif n'est enregistré. Ils sont recalculés à partir du programme et des séances validées : valider, corriger ou supprimer une séance change la suite. Chaque exercice est suivi par nom de séance, donc le même exercice peut progresser différemment dans deux séances.

**Quand rien n'est enregistré**

| Situation | Effet sur les prévisions |
|---|---|
| Séance manquée, les autres faites | Ses exercices refont la même étape la semaine suivante. Les autres avancent |
| Semaine sans aucune séance notée | Le plan se décale d'une semaine : elle se rejoue, décharge et dernière semaine comprises |
| Semaine de décharge vide | Elle compte : c'était du repos |
| 4 semaines vides de suite | Nouveau cycle, semaine 1 |
| Séance commencée, pas validée | Rien ne change : elle ne compte qu'une fois validée |
| Séance renommée pour ce jour, puis validée | Elle compte pour la séance d'origine |
| Séance validée hors programme | Elle relève le maximum ou l'objectif d'un exercice si elle fait mieux que le plan. Plus légère, elle ne change rien |
| Exercice nouveau dans une séance | Il part du meilleur maximum validé des 12 semaines précédentes, s'il dépasse la charge écrite |
| Course sans distance ni sortie de ce nom | Distance proposée : la plus longue des 30 derniers jours pour une sortie longue, celle du milieu pour les autres. Sans aucune course : 8 km et 5 km, des choix prudents. Signalée, jamais enregistrée d'office, remplacée par la première sortie |
| Charge inconnue | Répétitions prévues, charge « ? ». Aucune charge proposée : elle dépend trop de la machine |

La charge ne baisse pas avant 28 jours sans l'exercice : la force se maintient environ 3 semaines sans entraînement, puis baisse plus vite ([McMaster et coll., 2013](https://doi.org/10.1007/s40279-013-0031-3) ; joueurs de rugby et de football américain, étude lue en résumé seulement). Le décalage du plan est un choix de l'application : aucune étude trouvée ne compare les façons de reprendre après une semaine manquée.

**Cycle de force : développé couché, squat, soulevé de terre (et tout exercice choisi)**

Charge = maximum estimé ÷ (1 + (répétitions + réserve) ÷ 30), arrondie à 2,5 kg (1 kg si le maximum est sous 40 kg).

| Semaine | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Répétitions | 8 | 8 | 8 | 6 | 6 | 5 | 5 | 4 | 3 | 3, dernière série au maximum |
| En réserve | 4 | 3 | 2 | 3 | 2 | décharge : 60 % du maximum, moitié des séries | 2 | 2 | 2 | 1 |

- Si l'arrondi redonne la charge de la semaine d'avant, une répétition s'ajoute.
- **Maximum de départ** : charge et répétitions du programme (6 supposées si elles manquent), par la formule d'Epley. Une meilleure performance d'avant le cycle le relève ; elle le remplace si les répétitions manquaient. Sans charge : la première séance le fixe, avec la réserve demandée.
- **Après chaque séance** : une série meilleure que le maximum le relève ; une série sous l'objectif le baisse de 5 %, sans passer sous ce qui vient d'être soulevé ; sinon il ne bouge pas. La décharge n'est pas jugée. Plus de 28 jours sans l'exercice : charges à −10 %.
- **Fin de la semaine 10** : retour en semaine 1. Si au moins 5 séances sont notées et la dernière réussie, le maximum monte de 2,5 kg (développé couché) ou 5 kg (squat, soulevé de terre), réglable. Sinon, il est gardé tel quel.
- Les semaines à venir supposent les objectifs tenus.
- La périodisation donne de meilleurs gains de force à volume égal ([Moesgaard et coll., 2022](https://pubmed.ncbi.nlm.nih.gov/35044672/)). Les pratiquants interrogés placent une décharge toutes les 5,6 semaines en moyenne ([Rogerson et coll., 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC10948666)). Le découpage exact ci-dessus est un choix de l'application.

**Autres exercices (double progression)**

| Séance faite | Objectif suivant |
|---|---|
| Toutes les séries au maximum de la plage | Charge + marge, répétitions au minimum |
| Toutes les séries dans la plage | Même charge, une répétition de plus par série |
| Une série sous le minimum | Même charge, à refaire |
| Deux fois de suite sous le minimum | Charge − 10 % |
| Séries manquantes, ou séance non notée | Même objectif, reporté |
| Plus de 28 jours sans l'exercice | Charge − 10 % |

- La charge réellement soulevée sert de base, même si elle diffère de l'objectif. S'il y a plus de séries que prévu, les plus lourdes comptent. En dégressif, seule la première série décide.
- Exercice tenu : +5 secondes au lieu d'une répétition.
- Sans précision dans le programme : 3 séries ; 6 à 10 répétitions pour les gros mouvements à la barre et les tractions, 8 à 12 pour les machines et haltères, 10 à 15 pour l'isolation. Marge : 1 kg sous 10 kg, 2 kg sous 40 kg, puis 2,5 kg, et 5 kg dès 80 kg pour le bas du corps. Ces valeurs sont des choix de départ, modifiables par exercice.

**Course**

- Distance tenue à 95 % ou plus : marge choisie (5 % par défaut), une fois par semaine. Sinon, distance reportée. Le dénivelé suit en proportion.
- Fractionné, VMA, seuil, tempo : distance gardée.
- Plafond : 10 % de plus que la plus longue course des 30 derniers jours, d'après [Frandsen et coll., 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110). Aucune course depuis 30 jours : 70 % de la distance.

**Décharge** : semaine 6, facultative. Moitié des séries en bas de la plage, 60 % des distances, sans effet sur la progression. D'un cycle à l'autre, la double progression et les distances continuent là où elles en étaient.

## Bibliothèque d'exercices

- 222 exercices : nom, autres noms, muscles visés et aidants, matériel, consigne en une phrase. Établie à partir de listes publiques (Espace Musculation, MagicFit, Musculaction, Decathlon, MuscleWiki), textes et consignes écrits pour l'application.
- Images : silhouettes dessinées par le code (départ et arrivée, muscles visés en rouge). 174 positions, certaines variantes de prise partagent la même. Aucune image extérieure.
- Un nom écrit librement retrouve son image par ses autres noms, puis par les mots en commun. Un exercice absent s'ajoute par son nom, sans image.

## Objectifs et plans

Un objectif a une date. Le plan n'est jamais enregistré : il est recalculé à partir de l'objectif et des séances validées. Les séances d'un plan de course ou de trail remplacent les courses et les trails du programme pendant sa durée, celles d'un plan de randonnée ses randonnées. La musculation du programme reste.

**Course, trail et randonnée.** Les plans du même type s'enchaînent : le second commence le lendemain du premier jour J. Course et trail comptent comme un seul type : deux plans superposés doubleraient les kilomètres. Une sortie de l'un compte pour l'autre.

| Règle | Valeur | Origine |
|---|---|---|
| Hausse d'une sortie | 10 % au plus au-delà de la plus longue des 30 derniers jours | [Frandsen, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110/) |
| Volume par semaine | + 10 % au plus d'une semaine de charge à l'autre, 3 sorties de 3 km au départ ; au moins une sortie de 3 km en plus de la longue | choix de l'application |
| Semaine légère | une sur 4 : 70 % de la sortie longue, 75 % du volume | usage des entraîneurs |
| Sortie longue et volume au plus fort | semi 19 km et 34 km, marathon 30 km et 50 km | [Fokkema, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7496388/), [Knopp, 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11065819/) |
| ... autres distances | 5 km : 8 et 20 ; 10 km : 14 et 28 ; 100 km : 45 et 70 ; interpolé entre deux | usage des entraîneurs, confiance moyenne |
| ... sans temps visé | 85 % de la sortie longue, 80 % du volume | choix de l'application |
| Séances intenses | une par semaine dès 12 km : fractionné ou côtes, puis seuil, puis allure visée. Le reste est facile | [Muñoz, 2014](https://pubmed.ncbi.nlm.nih.gov/23752040/) |
| Avant le jour J | 3 semaines à 75, 55 et 35 % du volume dès 30 km-effort, sinon 2 à 70 et 45 % ; randonnée, 1 à 50 % | [Bosquet, 2007](https://pubmed.ncbi.nlm.nih.gov/17762369/), [Wang, 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10171681/) |
| Randonnée | sortie la plus longue : 75 % de l'objectif ; marche en côte ou rapide | choix de l'application : aucun plan validé trouvé |

**Trail.** Les règles de la course s'appliquent, avec ces différences :

| Règle | Valeur | Origine |
|---|---|---|
| Unité | km-effort = km + montée ÷ 100. La table des sorties longues et des volumes se lit en km-effort, puis se partage entre distance et montée comme le jour J. Exemple : 25 km et 1 500 m, 40 km-effort, sortie la plus grosse de 18 km et 1 080 m | [ITRA](https://itra.run/About/DiscoverTrailRunning) ; rapport proche de celui des courses de montagne, 1 m monté pour 8 à 10 m à plat ([Scarf, 2007](https://salford-repository.worktribe.com/output/1445738/route-choice-in-mountain-navigation-naismiths-rule-and-the-equivalence-of-distance-and-climb)) |
| Montée d'une sortie | au plus + 20 % ou + 100 m sur la plus grosse des 30 derniers jours | choix de l'application |
| Séance intense | côtes de 1 ou 2 min, puis montées au seuil de 6 ou 10 min, puis blocs de 10 ou 15 min en terrain vallonné | côtes : gain sur 5 km en 6 semaines, 20 coureurs ([2013](https://pubmed.ncbi.nlm.nih.gov/23538293/)) ; enchaînement et durées : choix de l'application |
| Descentes | courues en début et milieu de plan, marchées pendant l'affûtage | qui s'entraîne en descente semble mieux protéger ses muscles : étude exploratoire, 36 coureurs ([2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC12846201/)). Dosage : choix de l'application, confiance faible |
| Temps prévu | meilleure course ou meilleur trail des 12 dernières semaines, en km-effort | aucune correction pour le terrain technique, la chaleur ou l'altitude |
| Durée d'une sortie longue | km-effort × milieu de l'allure facile (1,275 fois le seuil) | choix de l'application |

La sortie longue va au jour choisi, sinon de préférence au week-end ; la séance intense à 2 jours de là, et loin des séances de jambes du programme.

**Musculation.** L'exercice suit le cycle de force. Les étapes se comptent à rebours pour finir sur les charges lourdes. Le maximum monte au rythme demandé par l'objectif, 1 % par semaine au plus, et jamais moins vite que le cycle normal. Les deux dernières semaines gardent les charges et divisent les séries par deux ([Travis, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7552788/)). Le jour J est une montée progressive, plafonnée au maximum prévu.

**Verdict.** « Réaliste », « Ambitieux » ou « Trop court », avec la première date réaliste si elle existe avant 2 ans.
- Course, trail et randonnée : part de la sortie longue conseillée atteinte par le plan (93 %, 70 %), en km-effort pour le trail, puis temps visé face au temps prévu.
- Musculation : gain demandé par tranche de 10 semaines (5 %, 10 %). Les programmes étudiés gagnent 2 à 11 % en 6 à 10 semaines.

## Allures et séances détaillées

**Niveau de départ des allures**, dans l'ordre : le meilleur effort validé des 12 dernières semaines (sortie entière ou `test`), ou le résultat déclaré avec l'objectif s'il est meilleur. Un test validé après le résultat déclaré l'efface. Sans aucun effort connu, les séances se décrivent au ressenti, sans chiffre.

| Zone | Allure | Exemple, 10 km en 50 min | Origine |
|---|---|---|---|
| Endurance | 1,20 à 1,35 × seuil | 6:05 à 6:50 /km | usage des entraîneurs, confiance moyenne |
| Objectif | temps visé, au plus 5 % plus vite que le niveau ; sinon temps prévu. Ramené au km-effort s'il y a du dénivelé | 5:00 /km | choix de l'application |
| Seuil | tenable 60 min (Riegel) | 5:05 /km | usage des entraîneurs |
| 5 km | temps prévu sur 5 km (Riegel) | 4:45 /km | |
| VMA | tenable 6 min (Riegel) | 4:20 /km | durée très variable d'une personne à l'autre ([Billat, 1996](https://pubmed.ncbi.nlm.nih.gov/8857705/)) |

- **Côte** : allure × coût(pente) ÷ coût(0), avec coût = 155,4 i⁵ − 30,4 i⁴ − 43,3 i³ + 46,3 i² + 19,5 i + 3,6 ([Minetti, 2002](https://archive-ouverte.unige.ch/unige:10359), 10 coureurs). Soit × 1,30 à 5 %, × 1,66 à 10 %, × 2,06 à 15 %, × 2,50 à 20 %. Coefficients relevés dans une source secondaire et cohérents avec les valeurs mesurées de l'étude. Au-delà de 15 à 20 %, beaucoup marchent.
- **Pouls**, seulement si le maximum est saisi : endurance 64 à 76 %, seuil 88 à 92 %. Rien pour les répétitions courtes : le cœur réagit trop tard. Pas d'estimation d'après l'âge, à 10 bpm près ([Tanaka, 2001](https://pubmed.ncbi.nlm.nih.gov/11153730/)).
- Affichage à 5 s près. Les allures ne montent pas avec les semaines : elles changent quand un test ou une meilleure course est validé.

**Blocs.** Une séance est une liste de blocs { `nom`, `zone`, `min` ou `km` ou `reste`, `fois`, `recup` (min), `pause`, `pente`, `monteeKm`, `ecart`, `moyenne`, `passages`, `detail` }. Aucune allure n'y est écrite : elle se calcule à l'affichage. Échauffement 15 min et retour au calme 10 min ; si la séance dépasse la sortie longue, jusqu'à 40 % de répétitions en moins, puis 10 et 5 min.

| Phase du plan | Course | Trail |
|---|---|---|
| 1er tiers | n × 1 min à VMA, n × 3 min ou n × 2 min à l'allure 5 km ; côtes si le parcours monte | côtes de 1 min à VMA ou 2 min à l'allure 5 km |
| 2e tiers | seuil : n × 8 min, n × 5 min ou 2 longs blocs | montées au seuil de 6 ou 10 min |
| Dernier tiers | allure visée : blocs de 500 m à 5 km selon la distance ; dès 15 km, dernier quart de la sortie longue à cette allure | blocs vallonnés de 10 ou 15 min |
| Semaine légère | test de 5 km, ou 3 km si la semaine est trop courte | le même |
| Jour J | départ retenu de 5 s par km, allure, fin libre, temps de passage | allure moyenne, sur plat et en montée |

- Bornes : 12 min à VMA, 15 min à l'allure 5 km, 40 min au seuil, 30 % du temps d'une semaine de charge. Si la distance prévue en demande plus, le surplus allonge l'échauffement.
- Le format change d'une semaine à l'autre. Les blocs de 8 min viennent de [Seiler, 2013](https://pubmed.ncbi.nlm.nih.gov/21812820/) (cyclistes, 9 par groupe). Le test de 5 km est reproductible à 1 % près ([étude](https://pure.canterbury.ac.uk/en/publications/reproducibility-of-outdoor-5-km-running-time-trial-in-a-competiti-2/)) ; rien trouvé pour 3 km. Le dosage est un usage d'entraîneur ou un choix de l'application, confiance moyenne.
- **Séances du programme et créées à la main** : blocs déduits du nom (fractionné ou VMA, seuil ou tempo, côtes, test, sinon endurance), répétitions ajustées à la distance. Un nom comme « 10 × 400 » décrit déjà la séance : rien n'est ajouté.
- **Test** : une séance nommée « Test 5 km » demande le temps du test, à part de la sortie. Il recalcule les allures.

## Prédictions

**Séances validées seulement.** Une séance validée est une séance enregistrée avec un nom. Une saisie en cours, une charge écrite au programme ou un niveau déclaré ne produit jamais une performance.

| Valeur | Calcul |
|---|---|
| Aujourd'hui, force | Maximum tenu à jour par les séances validées. Avant la première : « À noter ». Une séance tenue confirme le maximum en supposant la réserve demandée |
| Prévision, force | Aujourd'hui + hausses à venir du plan × régularité |
| Aujourd'hui, course | Meilleure course validée des 12 dernières semaines |
| Prévision, course | Temps d'aujourd'hui × (1 − gain du plan × régularité) |
| Régularité | Séances validées ÷ séances prévues, sur 4 semaines au plus. 100 % au maximum. Avant le début du plan, les séances attendues sont celles que ce plan demande par semaine, à partir de la première validée |
| Aucune séance validée ni prévue en 4 semaines | Pas de prévision, seulement « Si tu valides tout le plan » |
| Objectif manqué au rythme actuel, ou moins de 70 % des sorties validées ; dès 3 séances prévues | Verdict « Ambitieux », avec le compte des séances |

Les charges affichées pour les semaines à venir supposent, elles, que chaque semaine est validée : c'est ce qu'il faudra soulever si le plan est suivi. La régularité comme multiplicateur est un choix de l'application, aucune étude trouvée ne le chiffre.

Un résultat déclaré (`reference`) fixe les allures et sert au verdict « Si tu valides tout le plan ». Il n'apparaît jamais comme une performance.

Le niveau déclaré d'un objectif de course (`depart`) lance le plan. Après deux semaines terminées avec au moins une sortie validée, seules les sorties validées comptent.

`references.valide` (facultatif) : maximum gardé issu d'une séance validée.

**Effacer le plan** (Réglages → Données). Retire les objectifs et les changements de jour. Le programme garde ses exercices et repart de la semaine 1 : maximum de chaque grand exercice tiré des séances validées, calculé sans les objectifs effacés. Au choix, le programme part aussi : il reste le niveau d'aujourd'hui, tiré directement des séries. Séances validées, pesées, journal et profil ne changent pas. « Annuler » rétablit tout.


- **Course** : meilleure performance des 12 dernières semaines sur 3 km ou plus. Temps = temps connu × (distance ÷ distance connue)^1,07. 100 m de montée comptent comme 1 km ([km-effort](https://itra.run/About/DiscoverTrailRunning)). Rien au-delà de 4,5 fois la distance courue.
- **Marathon** : modèle de [Vickers et Vertosick, 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509/), 2 303 coureurs de loisir, qui ajoute les kilomètres par semaine. Un coureur sur deux finit entre 6 min 30 plus vite et 10 min plus lentement que prévu.
- **Jour J** : 0,43 % de temps gagné par semaine jusqu'à la 10e, puis 0,2 % jusqu'à la 30e. Muñoz mesure 3,6 à 5 % en 10 semaines sur 10 km. Confiance moyenne : ce gain varie beaucoup d'une personne à l'autre.
- **Force** : maximum estimé (Epley), puis maximum attendu à la fin du cycle. Développé couché barre, squat et soulevé de terre restent toujours dans le résumé, avec « À noter » tant qu'aucune séance validée n'en contient.
- **Randonnée** : 4 km/h, 300 m de montée et 500 m de descente par heure ; la plus grande des deux durées, plus la moitié de l'autre (norme DIN 33466).

## Dépense des séances

Dépense nette = (MET − 1) × poids du jour × durée en heures. Elle s'ajoute à la dépense du jour **avant** l'écart de l'objectif : à −15 %, une séance de 188 kcal relève la cible de 159 kcal.

| Activité | MET | Source |
|---|---|---|
| Musculation classique | 3,5 | [2024 Adult Compendium](https://pacompendium.com), code 02054 |
| Musculation lourde | 5 | code 02052 |
| Musculation très intense | 6 | code 02050 |
| Course à plat | 6,5 à 6,6 km/h ; 7,8 à 7,3 ; 8,5 à 8,2 ; 9,3 à 9,9 ; 11 à 11,3 ; 12 à 12,9 ; 13 à 14,5 ; 14,8 à 16,1 | codes 12028, 12029, 12030, 12050, 12070, 12090, 12110, 12120 |
| Montée | + 0,9 × D+ (m) ÷ durée (min) ÷ 3,5 | équation de course de l'ACSM |
| Randonnée | (3,5 + 0,1 × vitesse (m/min) + 1,8 × D+ (m) ÷ durée (min)) ÷ 3,5 | équation de marche de l'ACSM |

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
| Accueil | Reste à manger, séance du jour, conseil, objectifs, prédictions de force et de course, semaine en cours | Objectifs |
| Objectif (fenêtre de l'accueil) | Type, cible, date, jours, niveau actuel, verdict et aperçu du plan avant de le créer | Objectifs |
| Suivi d'un objectif (fenêtre de l'accueil) | Visé, aujourd'hui, prévu ; avancement ; semaine par semaine ; modifier, supprimer | Objectifs |
| Profil | Formulaire : prénom et nom (facultatifs), sexe, âge, taille, poids, masse grasse, activité | 1 |
| Estimation | Cible, écart, objectif, poids visé et date d'arrivée, macros, détail du calcul, marge d'erreur | 1 |
| Données | Export et import JSON, import CSV des séances, méthode et sources | 1 |
| Journal | Repas du jour, totaux face à la cible | 2 |
| Ajout d'aliment (fenêtres du journal) | Recherche par nom, scan de code-barres, quantité et unité, saisie d'une étiquette | 2 |
| Idées (fenêtre du journal) | Repas et encas calculés pour la part du repas, repas déjà notés proches, exclusions | Idées |
| Séances | Calendrier par jour, par semaine et par mois, mes séances, programme, historique, saisie musculation, course, trail et randonnée. L'import CSV est dans Données | 3 |
| Exercice en cours (fenêtre de Séances) | Charge et répétitions en grand, validation série par série, exécution | Calendrier |
| Plan (fenêtre de Séances) | Une semaine par page, ou les 10 semaines d'un cycle côte à côte : objectifs, réalisé, prévision ; réglages du cycle et de chaque exercice | Plan |
| Programme (fenêtre de Séances) | Une carte par séance : jour, exercices illustrés, ordre, ajout depuis la bibliothèque, texte brut | 3, bibliothèque |
| Exercices (fenêtre) | Recherche par nom, muscle ou matériel, choix multiple, fiche avec départ et arrivée | Bibliothèque |
| Bilan | Mangé, dépensé et reste du jour ; pesées et moyenne sur 7 jours ; recalage ; progression des charges, des allures et des totaux par semaine | 4 |

L'application s'ouvre sur l'accueil. Navigation en bas de l'écran : Accueil, Journal, Séances, Bilan et Réglages (Estimation, Profil, Données).

## Idées de repas

- **Part de chaque repas** : 25 % petit-déjeuner, 35 % déjeuner, 30 % dîner, 10 % par collation, ramenées à 100 % selon les repas affichés (1 à 6, au choix dans le Journal). C'est un choix de l'application. Ce qui reste est partagé entre les repas à venir, dans ces proportions.
- **Repas à venir** : pas encore passé (11 h pour le petit-déjeuner, 15 h pour le déjeuner) et moins d'un tiers de sa part noté. Une part sous 100 kcal revient aux autres repas. Tout est pris : le reste va au dernier repas de la liste, en général les collations.
- **Plafonds** : 50 % de la cible pour un repas, 25 % pour une collation, davantage s'il y a peu de repas.
- **Quantités** : toutes les combinaisons de portions sont essayées. Priorité aux calories (7 % près), puis aux protéines, puis aux lipides. Valeurs de la table Ciqual, par code.
- **Ordre** : meilleures quantités d'abord, avec une variation par jour. Un aliment principal mangé la veille ou le jour même recule.
- **Exclusions** : `reglages.exclus`, parmi viande, porc, poisson, oeuf, lait, gluten, coque, soja. Elles portent sur les ingrédients, pas sur les traces.
- **Repas déjà notés** : au même moment de la journée, à 10 % près. Les exclusions n'y reconnaissent que les aliments des idées : un produit scanné ou saisi à la main passe toujours.

## Règles d'affichage

- Un texte reste à l'écran s'il porte une donnée, nomme un champ ou une action, ou évite une erreur coûteuse. Les explications sont dans « Détail du calcul » (Estimation) et « Méthode et sources » (Données).
- « ≈ » devant une dépense, un reste ou un rythme : c'est une estimation. « · » sépare les données d'une même ligne.
- Toutes les fenêtres : titre et croix en haut, un bouton principal « Enregistrer » ou « Ajouter », puis « Supprimer ».
- Bloc de repas ou de séance : nom à gauche, valeur au milieu, action à droite.
- Choix courts (sexe, intensité, période) : barre à segments. Choix longs (objectif, activité) : cases.

## Charte graphique (Charte Cobalt)

Tous les jetons sont dans le module « STYLES - COULEURS » d'`index.html`. `tests/charte.cjs` contrôle les règles ci-dessous.

| Rôle | Couleur |
|---|---|
| Fond de page, cartes | albâtre `#F8F7F4`, blanc `#FFFFFF` avec un filet `#D9D5CC` |
| Textes, bloc de tête, série ou séance faite, courbes | cobalt `#2B6CB0`, secondaire `#4B6991` |
| Bouton principal, onglet ou choix actif | vermillon `#C83E2F` |
| Repères : aujourd'hui, cible, muscle visé, étape finale | ocre `#F2B705`, toujours sur ou contre du bleu |
| Erreur, avis | brique `#8F271C` sur `#FBE6E3`, bleu nuit `#163561` sur `#FEF5D4` |
| Protéines, glucides, lipides | cobalt, ocre, bleu nuit |
| Repos, activité, séances | bleu nuit, cobalt, ocre |

- **Un seul bloc cobalt par écran**, avec la réponse principale. Le reste est en cartes blanches.
- **Texte sur ocre** : bleu nuit (jeton `on-accent`). Le cobalt n'y atteint que 2,98 de contraste.
- **Écarts assumés** : la charge à soulever dépasse la plus grande taille de la charte (56 px), car elle se lit à distance. Les dessins d'exercices ont trois bleus-gris de plus pour les bancs et les machines.
- **Thème clair seulement** : la charte n'en définit pas d'autre. Il s'affiche aussi quand le téléphone est en mode sombre.
- **Composants** : `components/*.html`, cités par la charte, n'ont pas été fournis. Boutons, badges et cartes sont déduits des jetons.
- **Polices** : Bricolage Grotesque et Inter, intégrées à la page par `outils/polices.py`, licence SIL Open Font 1.1 (`licences/`).

## Décisions prises

- Pas d'import CSV pour les aliments.
- Recalage : première indication après 14 jours sans changer la cible, ajustement proposé après 28 jours, toujours soumis à validation.
- Course et trail : le dénivelé positif (`deniveleM`, facultatif) compte dans la dépense.

## Format CSV des séances

UTF-8 ou Windows-1252, séparateur `;` (`,` et tabulation acceptés), décimales avec virgule ou point, dates `AAAA-MM-JJ` ou `JJ/MM/AAAA`, première ligne = en-têtes. Colonnes obligatoires : `date`, `type`, `duree_min`. Une seule erreur fait refuser tout le fichier. Une séance déjà notée à l'identique est ignorée, comme les séances dont le nom commence par « Exemple ».

**`seances.csv`** : une ligne par série de musculation, ou une ligne par course, trail ou randonnée. Les lignes de même `date`, `type` et `seance` forment une séance. `duree_min` et `met` se lisent sur la première ligne de la séance qui les porte. `type` vaut `muscu`, `course`, `trail` ou `randonnee` (`musculation`, `running`, `rando` et `marche` sont acceptés). Sans `met`, l'application prend ceux du tableau plus haut.

```csv
date;type;seance;exercice;serie;reps;charge_kg;distance_km;denivele_m;duree_min;met
```
