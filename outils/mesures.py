"""Table des mesures ménagères (cuillères, verre, pièce) à partir de la base de l'USDA (domaine public).

Usage : python3 -I outils/mesures.py dossier [--ecrire index.html]

dossier : fichiers food_portion.csv et sr_legacy_food.csv de « SR Legacy », FoodData Central, avril 2018 :
https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip

Chaque règle rattache un début de nom d'aliment à un aliment de l'USDA. Le poids est recopié du fichier, jamais saisi ici.
"""
import csv, os, re, sys

ML = {'cup': 236.588, 'tablespoon': 14.787, 'tbsp': 14.787, 'tsp': 4.929, 'fl oz': 29.574}

# (noms, sauf, volume, pièce). volume et pièce : (code USDA, début de la mesure dans le fichier, nombre d'unités par pièce).
REGLES = [
    (r'\bwhey\b|^proteines? .*poudre|^poudre .*proteine|^isolat', r'\bbar|cookie|boisson|gourde', ('14066', '0.33 cup'), None),
    (r'^eau de vie|^(rhum|whisky|whiskey|vodka|gin|cognac|armagnac|calvados|tequila)\b|^pastis$', None, ('14550', '1 fl oz'), None),
    (r'^(soda|cola|coca|pepsi|orangina|limonade|the glace|ice ?tea)\b|^boisson (gazeuse|plate|au the|a l.eau|rafraichissante|energisante|preparee|energetique)', r'poudre|bonbon', ('14148', '1 fl oz'), None),
    (r'^(eau|tisane|infusion|the|cafe)\b', r'poudre|moulu|feuille|soluble|grain|dosette|capsule|sachet|glace', ('14411', '1 fl oz'), None),
    (r'^(lait|creme) de coco', None, ('12118', '1 cup'), None),
    (r'^(boisson|lait|jus) .*(soja|amande|avoine|\briz\b|coco|noisette|chanvre|epeautre)', r'poudre|chocolat au', ('16120', '1 cup'), None),
    (r'^(jus|nectar|smoothie)\b', r'viande|poudre|concentre', ('09016', '1 cup'), None),
    (r'^(biere|panache|cidre)\b', None, ('14003', '1 fl oz'), None),
    (r'^(vin|champagne|sangria|cremant|prosecco)\b', None, ('14096', '1 fl oz'), None),
    (r'^lait .*poudre.*ecreme|^lait ecreme.*poudre', r'demi', ('01091', '1 cup'), None),
    (r'^lait .*poudre', None, ('01090', '1 cup'), None),
    (r'^lait concentre sucre', None, ('01095', '1 cup'), None),
    (r'^lait concentre', None, ('01096', '1 cup'), None),
    (r'^(lait fermente|yaourt|yogourt|skyr|kefir|fromage blanc|petits?.suisses?|faisselle)\b', r'glace|fouettee|poudre', ('01116', '1 cup'), None),
    (r'^lait\b', r'mais|bain|corps', ('01077', '1 cup'), None),
    (r'^(soupe|veloute|bouillon|potage|gaspacho)\b', r'deshydrate(?!.*reconstitu)|cube|poudre|lyophilise', ('06480', '1 cup'), None),
    (r'^creme (chantilly|fouettee)|^chantilly', None, ('01054', '1 cup'), None),
    (r'^creme dessert', r'poudre', ('19203', '0.5 cup'), None),
    (r'^creme( \d|, | d.isigny| fraiche| liquide| entiere| epaisse| semi.epaisse| legere| fluide| ou specialite| uht|$)', r'glace|marron', ('01053', '1 cup, fluid'), None),
    (r'^(puree|beurre) d.amandes?', None, ('12195', '1 cup'), None),
    (r'^tahin|^(puree|creme) de sesame', None, ('12166', '1 tbsp'), None),
    (r'^(beurre|puree) de (cacahuete|noisette|noix de cajou|cajou|pistache)|^(pate|puree) d.arachide|^peanut butter', None, ('16098', '1 cup'), None),
    (r'^beurre\b', r'noisette|cacao|karite|biscuit|cookie', ('01001', '1 tbsp'), None),
    (r'^(margarine|matiere grasse)\b', None, ('04611', '1 tbsp'), None),
    (r'^huile\b', r'capsule|spray', ('04053', '1 cup'), None),
    (r'^(saindoux|graisse)\b', None, ('04002', '1 cup'), None),
    (r'^miel\b', r'pops|cereale|bonbon', ('19296', '1 cup'), None),
    (r'^sirop d.erable', None, ('19353', '1 tbsp'), None),
    (r'^sirop d.agave', None, ('19912', '1 tsp'), None),
    (r'^sirop\b', r'toux', ('42040', '1 tbsp'), None),
    (r'^(sucre (roux|de canne|complet)|cassonade|vergeoise)\b', r'morceau', ('19908', '1 cup'), None),
    (r'^sucre glace', None, ('19336', '1 cup unsifted'), None),
    (r'^sucre\b', r'morceau|d.orge|petillant', ('19335', '1 tsp'), None),
    (r'^(confiture|marmelade)\b|^gelee(, | de (?!viande|volaille|poisson))', r'de lait|royale', ('19297', '1 tbsp'), None),
    (r'^(pate a tartiner|nutella|nocciolata)\b', None, ('19125', '1 serving 2 tbsp'), None),
    (r'^farine de soja', None, ('16115', '1 cup'), None),
    (r'^farine de seigle', None, ('20064', '1 cup'), None),
    (r'^farine de sarrasin', None, ('20011', '1 cup'), None),
    (r'^farine de mais', None, ('20016', '1 cup'), None),
    (r'^farine de pois chiche', None, ('16157', '1 cup'), None),
    (r'^farine d.orge', None, ('20130', '1 cup'), None),
    (r'^farine de millet', None, ('20647', '1 cup'), None),
    (r'^farine d.avoine', None, ('20132', '1 cup'), None),
    (r'^farine de riz', None, ('20061', '1 cup'), None),
    (r'^farine.*(complete|integrale|t ?1[15]0)', None, ('20080', '1 cup'), None),
    (r'^farine( de (ble|froment)| d.epeautre| blanche| fluide| t ?\d|$)', None, ('20081', '1 cup'), None),
    (r'^(amidon|fecule|maizena)\b', None, ('20027', '1 cup'), None),
    (r'^cacao\b', r'feve|boisson', ('19165', '1 cup'), None),
    (r'^poudre (cacaotee|maltee)|^chocolat en poudre|^(nesquik|ovomaltine|banania|benco)\b', r'cereale', ('14315', '1 cup'), None),
    (r'^flocons? d.avoine.*cuit|^porridge', None, ('08121', '1 cup'), None),
    (r'^(flocons? d.avoine|avoine)\b', None, ('08120', '1 cup'), None),
    (r'^son d.avoine', None, ('20033', '1 cup'), None),
    (r'^son de ble', None, ('20077', '1 cup'), None),
    (r'^muesli floconneux', None, ('43241', '1 cup'), None),
    (r'^(muesli|granola|cruesli)\b', r'barre', ('08037', '1 cup'), None),
    (r'^riz (complet|semi.complet|rouge)\b.*\bcuit', None, ('20037', '1 cup'), None),
    (r'^riz sauvage\b.*\bcuit', None, ('20089', '1 cup'), None),
    (r'^riz\b.*\bcuit', r'lait|cantonais', ('20045', '1 cup'), None),
    (r'^riz\b', r'lait|cantonais|souffle|galette|sauce|poulet|legume', ('20044', '1 cup'), None),
    (r'^quinoa\b.*\bcuit', None, ('20137', '1 cup'), None),
    (r'^quinoa\b', r'legume|poulet', ('20035', '1 cup'), None),
    (r'^semoule.*\bcuite', None, ('20029', '1 cup'), None),
    (r'^graine de couscous', None, ('20028', '1 cup'), None),
    (r'^semoule\b', r'lait|dessert', ('20466', '1 cup'), None),
    (r'^boulgour.*\bcuit', None, ('20013', '1 cup'), None),
    (r'^boulgour\b', None, ('20012', '1 cup'), None),
    (r'^lentilles?\b.*(\bcuit|bouilli|appertise)', r'saucisse|porc', ('16070', '1 cup'), None),
    (r'^lentilles?\b', r'saucisse|porc|salade', ('16069', '1 cup'), None),
    (r'^pois chiches?\b.*(\bcuit|bouilli|appertise)', None, ('16057', '1 cup'), None),
    (r'^pois chiches?\b', None, ('16056', '1 cup'), None),
    (r'^haricots? blancs?\b.*(\bcuit|bouilli|appertise)', None, ('16050', '1 cup'), None),
    (r'^haricots? blancs?\b', None, ('16049', '1 cup'), None),
    (r'^haricots? rouges?\b.*(\bcuit|bouilli|appertise)', None, ('16033', '1 cup'), None),
    (r'^haricots? rouges?\b', None, ('16032', '1 cup'), None),
    (r'^petits? pois\b', r'carotte|puree', ('11305', '1 cup'), None),
    (r'^mais\b', r'\bepi|souffle|puree', ('11172', '1 cup'), None),
    (r'^compote\b|^puree de (fruits|pommes?\b(?! de terre))', None, ('09019', '1 cup'), None),
    (r'^puree de pommes? de terre', r'flocons(?!.*reconstitu)|poudre', ('11371', '1 cup'), None),
    (r'^(tomate, )?(double |triple )?concentre( de tomate|, appertise)|^tomate, (double |triple )?concentre', None, ('11546', '1 cup'), None),
    (r'^sauce tomate|^tomate, (coulis|puree)|^(coulis|puree) de tomate|^passata', None, ('11547', '1 cup'), None),
    (r'^ketchup', None, ('11935', '1 tbsp'), None),
    (r'^moutarde', None, ('02046', '1 cup'), None),
    (r'^mayonnaise', None, ('04025', '1 cup'), None),
    (r'^(sauce )?vinaigrette', None, ('04133', '1 cup'), None),
    (r'^sauce soja', None, ('16123', '1 tbsp'), None),
    (r'^sauce barbecue', None, ('06150', '1 tbsp'), None),
    (r'^(sauce )?pesto', None, ('06626', '0.25 cup'), None),
    (r'^vinaigre balsamique', None, ('02069', '1 cup'), None),
    (r'^vinaigre\b', None, ('02048', '1 cup'), None),
    (r'^sauce\b', r'poudre|deshydrate', ('04114', '1 cup'), None),
    (r'^parmesan', None, ('01032', '1 cup'), None),
    (r'^(emmental|gruyere|mozzarella|comte|fromage)\b.*\brape', None, ('01026', '1 cup, shredded'), None),
    (r'^fromage (frais )?a tartiner|^(philadelphia|saint.moret|st.moret)\b', None, ('01017', '1 tbsp'), None),
    (r'^sel\b', None, ('02047', '1 tsp'), None),
    (r'^poivre\b', None, ('02030', '1 tsp'), None),
    (r'^cannelle', r'biscuit', ('02010', '1 tsp'), None),
    (r'^curry\b', None, ('02015', '1 tsp'), None),
    (r'^paprika', None, ('02028', '1 tsp'), None),
    (r'^levure chimique', None, ('18369', '1 tsp'), None),
    (r'^levure.*(deshydratee|seche)', None, ('18375', '1 tsp'), None),
    (r'^(graines? de )?sesame', None, ('12023', '1 cup'), None),
    (r'^(graines? de )?lin\b', None, ('12220', '1 cup'), None),
    (r'^(graines? de )?tournesol', None, ('12036', '1 cup'), None),
    (r'^graines? de courge', None, ('12014', '1 cup'), None),
    (r'^graines? de chanvre', None, ('12012', '3 tbsp'), None),
    (r'^poudre d.amandes?|^amandes?\b.*(poudre|moulue)', None, ('12061', '1 cup, ground'), None),
    (r'^amandes?\b', r'puree|chocolat|pate|effile', ('12061', '1 cup'), ('12061', '1 almond', 1)),
    (r'^noix de cajou', r'puree', ('12085', '1 cup'), None),
    (r'^noix de pecan', None, ('12142', '1 cup, halves'), None),
    (r'^noix de macadamia', None, ('12131', '1 cup'), None),
    (r'^noix du bresil', None, ('12078', '1 cup'), ('12078', '1 kernel', 1)),
    (r'^noix(, | de grenoble|$)', None, ('12155', '1 cup shelled'), ('12155', '1 cup, in shell, edible yield (7 nuts)', 1 / 7)),
    (r'^noisettes?\b', r'chocolat|puree|pate|poudre', ('12120', '1 cup, whole'), ('12120', '10 nuts', 0.1)),
    (r'^cacahuetes?\b', r'enrobe|puree|chocolat|caramel', ('16087', '1 cup'), ('16090', '1 peanut', 1)),
    (r'^pistaches?\b', r'puree|chocolat|creme|pate|glace', ('12151', '1 cup'), ('12151', '1 kernel', 1)),
    (r'^pignons?\b', None, ('12147', '1 cup'), None),
    (r'^raisins? secs?\b', None, ('09298', '1 cup (not packed)'), None),
    (r'^oeuf, blanc|^blancs? d.oeuf', r'poudre', ('01124', '1 cup'), ('01124', '1 large', 1)),
    (r'^oeuf, jaune|^jaunes? d.oeuf', r'poudre', ('01125', '1 cup'), ('01125', '1 large', 1)),
    (r'^oeuf au plat', None, None, ('01128', '1 large', 1)),
    (r'^oeufs? de caille', None, None, ('01140', '1 egg', 1)),
    (r'^oeufs? de cane', None, None, ('01138', '1 egg', 1)),
    (r'^oeufs? de dinde', None, None, ('01141', '1 egg', 1)),
    (r'^oeufs? d.oie', None, None, ('01139', '1 egg', 1)),
    (r'^oeufs?\b', r'lompe|lump|cabillaud|truite|saumon|poudre|gelee|lait|mimosa|mayonnaise|neige|chocolat|brouille|omelette', None, ('01123', '1 large', 1)),
    (r'^kiwis?\b', None, None, ('09148', '1 fruit', 1)),
    (r'^avocats?\b', None, None, ('09038', '1 fruit', 1)),
    (r'^dattes? medjool', None, None, ('09421', '1 date', 1)),
    (r'^dattes?\b', r'desert|sirop', None, ('09087', '1 date', 1)),
    (r'^prunes?\b', r'mirabelle|reine|quetsche|cythere|sirop|jus|creme', None, ('09279', '1 fruit', 1)),
    (r'^pruneaux?\b', r'cuit|sirop|creme|jus|lard', None, ('09291', '1 prune, pitted', 1)),
    (r'^abricots?\b.*\b(sec|moelleux)', None, None, ('09032', '1 half', 2)),
    (r'^abricots?\b', r'sirop|jus|martinique', None, ('09021', '1 apricot', 1)),
    (r'^bananes?\b', r'plantain|seche|chips|puree|cuite|jus|flambee|split', None, ('09040', '1 medium', 1)),
    (r'^pommes?\b(?! (de terre|dauphine|duchesse|noisette|frite|rissole|saute|cajou|liane|cannelle|d.eau))(?=.*sans peau)', r'sirop|cuite|seche|jus|appertise', None, ('09004', '1 medium', 1)),
    (r'^pommes?\b(?! (de terre|dauphine|duchesse|noisette|frite|rissole|saute|cajou|liane|cannelle|d.eau))', r'sirop|cuite|seche|jus|appertise|puree|compote|four|chips', None, ('09003', '1 medium', 1)),
    (r'^poires?\b', r'sirop|helene|seche|jus|cuite', None, ('09252', '1 medium', 1)),
    (r'^oranges?\b', r'amere|sirop|jus|pressee|confite|sanguine|martinique', None, ('09200', '1 fruit', 1)),
    (r'^clementines?\b', r'sirop|jus|confite', None, ('09433', '1 fruit', 1)),
    (r'^mandarines?\b', r'sirop|jus', None, ('09218', '1 medium', 1)),
    (r'^peches?\b', r'sirop|seche|melba|jus|abricot', None, ('09236', '1 medium', 1)),
    (r'^(nectarines?|brugnons?)\b', r'sirop|jus', None, ('09191', '1 medium', 1)),
    (r'^fraises?\b', r'sirop|bonbon|tagada|jus|chantilly|martinique', None, ('09316', '1 medium', 1)),
    (r'^ceriser?s?\b', r'acerola|sirop|confite|alcool|kirsch|tomate|jus', None, ('09070', '1 cherry', 1)),
    (r'^figues?\b', r'barbarie|seche|confite', None, ('09089', '1 medium', 1)),
    (r'^mangues?\b', r'sirop|jus|seche|verte|martinique|surgele', None, ('09176', '1 fruit', 1)),
    (r'^pamplemousses?\b', r'chinois|sirop|jus|martinique', None, ('09112', '0.5 fruit', 2)),
    (r'^(citrons? verts?|limes?)\b', r'jus|zeste|sirop|martinique', None, ('09159', '1 fruit', 1)),
    (r'^citrons?\b', r'jus|zeste|sirop|confit|vert|givre|martinique', None, ('09150', '1 fruit (2-1/8', 1)),
    (r'^(fruits? de la passion|maracudjas?)\b', r'jus|martinique', None, ('09231', '1 fruit', 1)),
    (r'^litchis?\b', r'sirop|jus|martinique', None, ('09164', '1 fruit', 1)),
    (r'^tomates? cerises?', r'sechee', None, ('11529', '1 cherry', 1)),
    (r'^tomates?\b', r'sechee|concentre|coulis|puree|pelee|farcie|provencale|appertise|confite|sauce|jus|cuite|bouilli|chair,|coeur de boeuf|mozza', None, ('11529', '1 medium whole', 1)),
    (r'^carottes?\b', r'cuite|puree|appertise|surgele|rapee|deshydrate|jus|bouilli|petits pois', None, ('11124', '1 medium', 1)),
    (r'^oignons?\b', r'cuit|frit|surgele|confit|vinaigre|botte|nouveau|grelot|poudre|bouilli|deshydrate|beignet|saute|poele|seche', None, ('11282', '1 medium', 1)),
    (r'^ail\b', r'poudre|puree|surgele|cuit|des ours|noir|grille|poele', None, ('11215', '1 clove', 1)),
    (r'^concombre\b', r'creme|salade|tzatziki', None, ('11205', '1 cucumber', 1)),
    (r'^courgettes?\b', r'cuite|puree|surgele|farcie|bouilli|gratin|poelee', None, ('11477', '1 medium', 1)),
    (r'^poivrons?\b', r'cuit|surgele|farci|appertise|marine|puree|huile|grille|bouilli|saute|poele', None, ('11821', '1 medium', 1)),
    (r'^champignons? de paris', r'cuit|surgele|appertise|puree|grecque|creme|bouilli|saute|poele', None, ('11260', '1 medium', 1)),
    (r'^radis\b', r'noir|cuit|feuille', None, ('11429', '1 medium', 1)),
    (r'^croissants?\b', r'jambon|amande|fromage|chocolat|surimi|cru|appetitif|aperitif', None, ('18239', '1 croissant, medium', 1)),
    (r'^olives? vertes?\b', None, None, ('09195', '1 olive', 1)),
    (r'^olives? noires?\b', None, None, ('09193', '1 large', 1)),
]


def lire_portions(dossier):
    """code -> [(mesure, grammes)] : toutes les portions de FoodData Central, SR Legacy."""
    lire = lambda nom: csv.DictReader(open(os.path.join(dossier, nom), encoding='utf-8-sig'))
    codes = {l['fdc_id']: l['NDB_number'].zfill(5) for l in lire('sr_legacy_food.csv')}
    sortie = {}
    for l in lire('food_portion.csv'):
        if l['fdc_id'] in codes:
            nombre = f"{float(l['amount'] or 1):g}"
            nom = re.sub(r'\s+', ' ', f"{nombre} {l['portion_description']} {l['modifier']}").strip().lower()
            sortie.setdefault(codes[l['fdc_id']], []).append((nom, float(l['gram_weight'])))
    return sortie


def chercher(poids, code, mesure):
    for nom, g in poids.get(code, []):
        if nom == mesure or re.match(re.escape(mesure) + r'(?![a-z0-9])', nom):
            return nom, g
    return None


def millilitres(mesure):
    m = re.search(r'(\d*\.?\d+) (cup|tablespoon|tbsp|tsp|fl oz)', mesure.replace('1 serving ', ''))
    return float(m.group(1)) * ML[m.group(2)]


def troisChiffres(v):
    return f'{float(f"{v:.3g}"):g}'


def table(poids):
    lignes, manquants = [], []
    for noms, sauf, volume, piece in REGLES:
        d = p = None
        notes = []
        if volume:
            r = chercher(poids, *volume)
            if r: d = troisChiffres(r[1] / millilitres(volume[1])); notes.append(f'{volume[0]} : {r[0]} = {r[1]:g} g')
            else: manquants.append((noms, volume))
        if piece:
            r = chercher(poids, *piece[:2])
            if r: p = troisChiffres(r[1] * piece[2]); notes.append(f'{piece[0]} : {r[0]} = {r[1]:g} g')
            else: manquants.append((noms, piece))
        if d or p:
            lignes.append(f"  [/{noms}/, {'/' + sauf + '/' if sauf else 'null'}, {d or 'null'}, {p or 'null'}], /* {' ; '.join(notes)} */")
    return lignes, manquants


if __name__ == '__main__':
    options = sys.argv[1:]
    cible = options[options.index('--ecrire') + 1] if '--ecrire' in options else None
    sources = [o for o in options if o != '--ecrire' and o != cible]
    lignes, manquants = table(lire_portions(sources[0]))
    for m in manquants: print('absent du fichier :', *m, file=sys.stderr)
    bloc = 'const MESURES_USDA = [\n' + '\n'.join(lignes).rstrip() + '\n];'
    if cible:
        page = open(cible, encoding='utf-8').read()
        page, n = re.subn(r'const MESURES_USDA = \[\n(?:.*?\n)??\];', lambda _: bloc, page, count=1, flags=re.S)
        assert n == 1, 'table introuvable dans la page'
        open(cible, 'w', encoding='utf-8').write(page)
        print(len(lignes), 'règles écrites')
    else: print(bloc)
