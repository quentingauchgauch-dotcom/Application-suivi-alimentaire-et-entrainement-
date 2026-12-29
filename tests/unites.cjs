/* Tests des unités du journal : cuillères, cl, verre, pièce, portion. Lancer : node tests/unites.cjs
   Poids attendus calculés à la main à partir des mesures de l'USDA (1 cup = 236,588 ml). Données inventées. */
const { chromium, verifier, terminer, ouvrirPage, court } = require('./commun.cjs');
const captures = process.env.CAPTURES;
const JOUR = '2026-12-22', VEILLE = '2026-12-21';
const vide = { kcal: 45, protG: 1, glucG: 10, lipG: 0 };
const produit = (id, nom, unite, plus = {}) => ({ id, nom, marque: '', unite, pour100: vide, mentions: {}, portion: null, code: null, source: { type: 'off', ref: '1' }, ...plus });
const ETAT = {
  application: 'suivi', version: 2, calibrages: [], seances: [], programme: null, reglages: { dernierExport: null },
  profils: [{ depuis: '2026-12-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-12-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 }],
  pesees: [{ date: '2026-12-01', poidsKg: 75 }],
  aliments: [produit('off:1', 'Boisson pétillante', 'ml'), produit('off:2', 'Galette croquante', 'g', { portion: 30 }), produit('off:3', 'Gratin maison', 'g')],
  journal: [{ id: 'ancienne', date: JOUR, repas: 'dejeuner', alimentId: 'off:3', nom: 'Gratin maison', unite: 'g', quantite: 250, kcal: 112.5, protG: 2.5, glucG: 25, lipG: 0 }]
};

(async () => {
  const navigateur = await chromium.launch();
  const ouvrir = ({ etat = ETAT, contexte } = {}) => ouvrirPage(navigateur, { partie: 'journal', captures, contexte, avant: async (p) => {
    await p.clock.setFixedTime(new Date(`${JOUR}T12:00:00`));
    await p.addInitScript((e) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', e); }, JSON.stringify(etat));
  } });
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const chercher = async (p, mots, nom) => {
    if (!await p.isVisible('#fen-recherche')) await p.click('#repas section:nth-child(2) .rond');
    await p.fill('#recherche', mots);
    await p.click(`#fen-recherche .liste button:has(strong:text-is("${nom}"))`);
  };
  const fermer = async (p) => { await p.click('#fen-quantite [data-fermer]'); };
  const kcal = async (p) => court(await p.textContent('#quantite-valeurs div:first-child dd'));

  /* ---------- 1. Poids d'une unité ---------- */
  const p = await ouvrir();
  const poids = (nom, unite, plus = {}) => p.evaluate(([nom, unite, plus]) => { const r = poidsUnite({ nom, unite: 'g', portion: null, ...plus }, unite); return r && [r.poids, r.origine]; }, [nom, unite, plus]);
  verifier('Huile d\'olive, 1 c. à soupe : 216 g / 236,588 ml × 15', [13.7, 'usda'], await poids("Huile d'olive vierge extra", 'soupe'));
  verifier('Miel, 1 c. à café : 339 / 236,588 × 5', [7.15, 'usda'], await poids('Miel', 'cafe'));
  verifier('Farine T55, 1 c. à soupe rase : 125 / 236,588 × 15', [7.92, 'usda'], await poids('Farine de blé tendre ou froment T55 (pour pains)', 'soupe'));
  verifier('Même volume, poids différents : beurre, sucre, flocons d\'avoine (c. à soupe)', [14.4, 12.8, 5.13], [(await poids('Beurre à 80% MG minimum, doux', 'soupe'))[0], (await poids('Sucre blanc', 'soupe'))[0], (await poids("Flocons d'avoine", 'soupe'))[0]]);
  verifier('Lait demi-écrémé, 1 verre de 20 cl', [206, 'usda'], await poids('Lait demi-écrémé, UHT', 'verre'));
  verifier('Riz cuit et riz cru, 1 c. à soupe', [10, 11.7], [(await poids('Riz blanc, cuit, sans sel ajouté', 'soupe'))[0], (await poids('Riz blanc, cru', 'soupe'))[0]]);
  verifier('Oeuf entier, blanc, jaune, au plat : 1 pièce', [50, 33, 17, 46], [(await poids('Oeuf dur', 'piece'))[0], (await poids("Oeuf, blanc (blanc d'oeuf), cru", 'piece'))[0], (await poids("Oeuf, jaune (jaune d'oeuf), cru", 'piece'))[0], (await poids('Oeuf au plat, sans matière grasse', 'piece'))[0]]);
  verifier('Fruits et légumes, taille moyenne : banane, pomme avec et sans peau, clémentine, abricot, tomate, tomate cerise, gousse d\'ail', [118, 182, 161, 74, 35, 123, 17, 3], (await Promise.all(['Banane, chair sans peau, crue', 'Pomme, chair et peau, crue', 'Pomme Golden, chair sans peau, crue', 'Clémentine ou mandarine, chair sans peau, sans pépins, crue', 'Abricot, dénoyauté, cru', 'Tomate ronde, crue', 'Tomate cerise, crue', 'Ail, cru'].map((n) => poids(n, 'piece')))).map((r) => r[0]));
  verifier('Autres formes, sans poids de pièce : plantain, pomme de terre, compote, citron givré, oignon séché, carottes râpées', [null, null, null, null, null, null], await Promise.all(['Banane plantain, crue', 'Pomme de terre, crue', 'Compote de pomme', 'Citron givré ou orange givrée (sorbet)', 'Oignon, séché', 'Carottes râpées, avec sauce, préemballées'].map((n) => poids(n, 'piece'))));
  verifier('Produit en ml : 1 cl, 1 c. à café, 1 c. à soupe', [[10, 'volume'], [5, 'volume'], [15, 'volume']], [await poids('Boisson', 'cl', { unite: 'ml' }), await poids('Boisson', 'cafe', { unite: 'ml' }), await poids('Boisson', 'soupe', { unite: 'ml' })]);
  verifier('Portion de l\'étiquette Open Food Facts', [30, 'etiquette'], await poids('Galette', 'portion', { portion: 30 }));
  verifier('Poids inconnus : jamais inventés', [null, null, null, null, null], [await poids('Boeuf, steak haché 5% MG cru', 'piece'), await poids('Boeuf, steak haché 5% MG cru', 'soupe'), await poids('Riz au lait, au caramel, rayon frais', 'soupe'), await poids('Miel Pops', 'soupe'), await poids('Pain de mie', 'tranche')]);
  verifier('Faux amis : laitue, nectarine, poireau, œufs de lompe, eau-de-vie', [null, null, null, null, [14.1, 'usda']], [await poids('Laitue, crue', 'verre'), await poids('Nectarine ou brugnon, chair et peau', 'verre'), await poids('Poireau, cru', 'piece') && 'pièce', await poids('Oeufs de lompe ou oeufs de lump, semi-conserve', 'piece'), await poids('Eau de vie de fruits', 'soupe')]);
  verifier('Poids corrigé : c. à soupe 12 g, donc c. à café 4 g, cl inchangé', [[12, 'mesure'], [4, 'mesure'], [9.13, 'usda']], await Promise.all(['soupe', 'cafe', 'cl'].map((u) => poids("Huile d'olive vierge extra", u, { mesures: { soupe: 12 } }))));
  const table = await p.evaluate(() => MESURES_USDA.map(([, , v, piece]) => [v, piece]));
  verifier('Table : densités entre 0,1 et 1,5 g/ml, pièces entre 0,5 et 400 g', [], table.filter(([v, piece]) => (v === null && piece === null) || (v !== null && (v < 0.1 || v > 1.5)) || (piece !== null && (piece < 0.5 || piece > 400))));
  verifier('Chaque règle sert, ou vise un nom de produit du commerce', true, await p.evaluate(() => { const noms = tableCiqual().map((x) => x.nom); return noms.filter((n) => { const m = mesuresUsda(n); return m.gParMl || m.piece; }).length > 800; }));

  /* ---------- 2. Saisie à l'écran ---------- */
  await chercher(p, 'huile d olive', "Huile d'olive vierge extra");
  verifier('À l\'ouverture : 100 g, pas de ligne de conversion', ['100', 'g', false], [await p.inputValue('#quantite'), await p.inputValue('#unite'), await p.isVisible('#equivalence')]);
  verifier('Unités proposées', ['g', 'ml', 'cl', 'c. à café', 'c. à soupe', 'verre', 'bol', 'pièce', 'tranche', 'portion'], await p.$$eval('#unite option', (l) => l.map((o) => o.textContent)));
  verifier('Unités sans poids connu, à part', ['pièce', 'tranche', 'portion'], await p.$$eval('#unite optgroup[label="À peser une fois"] option', (l) => l.map((o) => o.textContent)));
  await p.selectOption('#unite', 'soupe');
  verifier('Choisir « c. à soupe » : 1, poids affiché', ['1', '1 c. à soupe rase =', '13,7', 'Moyenne USDA · total 13,7 g', '123 kcal'], [await p.inputValue('#quantite'), await texte(p, 'poids-unite-nom'), await p.inputValue('#poids-unite'), await texte(p, 'poids-unite-note'), await kcal(p)]);
  await p.selectOption('#unite', 'g');
  verifier('Retour en g : même quantité', '13,7', await p.inputValue('#quantite'));
  await p.fill('#quantite', '2'); await p.selectOption('#unite', 'soupe');
  verifier('Nombre déjà tapé : gardé. 2 × 13,7 g × 899 kcal', ['2', '246 kcal'], [await p.inputValue('#quantite'), await kcal(p)]);
  if (captures) await p.screenshot({ path: captures + '/un-1-cuillere.png' });
  await p.click('#quantite-valider');
  const huile = (await etatDe(p)).journal.at(-1);
  verifier('Enregistré : grammes et mesure', [27.4, 'g', { nombre: 2, unite: 'soupe' }], [huile.quantite, huile.unite, huile.saisie]);
  verifier('Récents : même unité, même nombre', ['2', 'soupe'], await (async () => { await chercher(p, 'huile d olive', "Huile d'olive vierge extra"); const r = [await p.inputValue('#quantite'), await p.inputValue('#unite')]; await fermer(p); return r; })());

  /* ---------- 3. Poids inconnu, saisi une fois ---------- */
  await chercher(p, 'steak hache 5', 'Boeuf, steak haché 5% MG cru');
  await p.selectOption('#unite', 'piece');
  verifier('Pièce de poids inconnu : champ vide, prêt à remplir', ['', 'poids-unite', '–', "À peser une fois, ou à lire sur l'étiquette"], [await p.inputValue('#poids-unite'), await p.evaluate(() => document.activeElement.id), await kcal(p), await texte(p, 'poids-unite-note')]);
  await p.click('#quantite-valider');
  verifier('Sans poids : refus', ['Le poids est à renseigner.', true], [await texte(p, 'err-poids-unite'), await p.isVisible('#fen-quantite')]);
  await p.fill('#poids-unite', '-3'); await p.click('#quantite-valider');
  verifier('Poids −3 : refus', 'Le poids doit dépasser 0.', await texte(p, 'err-poids-unite'));
  await p.fill('#poids-unite', '125'); await p.click('#quantite-valider');
  await chercher(p, 'steak hache 5', 'Boeuf, steak haché 5% MG cru');
  verifier('Fois suivante : poids retenu', ['1', 'piece', '125', 'Ton poids · total 125 g', 0], [await p.inputValue('#quantite'), await p.inputValue('#unite'), await p.inputValue('#poids-unite'), await texte(p, 'poids-unite-note'), await p.locator('#unite optgroup option[value="piece"]').count()]);
  await fermer(p);

  /* ---------- 4. Saisies impossibles ---------- */
  await chercher(p, 'miel', 'Miel');
  await p.selectOption('#unite', 'soupe'); await p.fill('#poids-unite', '215'); await p.click('#quantite-valider');
  verifier('215 g dans une cuillère à soupe : refus', 'Vérifie : 1 c. à soupe contient 15 ml.', await texte(p, 'err-poids-unite'));
  await p.fill('#poids-unite', '21,5'); await p.fill('#quantite', '0'); await p.click('#quantite-valider');
  verifier('0 cuillère : refus', 'La quantité doit dépasser 0.', await texte(p, 'err-quantite'));
  await p.fill('#quantite', '600'); await p.click('#quantite-valider');
  verifier('600 cuillères : refus, avec le total', 'Cela ferait 12 900 g. La quantité doit être entre 0,1 et 5 000.', await texte(p, 'err-quantite'));
  if (captures) await p.screenshot({ path: captures + '/un-2-refus.png' });
  await p.fill('#quantite', '1,5'); await p.click('#quantite-valider');
  const miel = await etatDe(p);
  verifier('1,5 cuillère de 21,5 g', [32.25, { nombre: 1.5, unite: 'soupe' }, { soupe: 21.5 }], [miel.journal.at(-1).quantite, miel.journal.at(-1).saisie, miel.aliments.find((a) => a.nom === 'Miel').mesures]);

  /* ---------- 5. Boisson en ml, portion d'étiquette ---------- */
  await chercher(p, 'petillante', 'Boisson pétillante');
  verifier('Produit en ml : pas de grammes proposés', false, (await p.$$eval('#unite option', (l) => l.map((o) => o.value))).includes('g'));
  await p.selectOption('#unite', 'cl'); await p.fill('#quantite', '33');
  verifier('33 cl à 45 kcal pour 100 ml, sans ligne de conversion', ['149 kcal', false], [await kcal(p), await p.isVisible('#equivalence')]);
  await p.selectOption('#unite', 'verre'); await p.fill('#quantite', '1');
  verifier('Verre : 20 cl, réglable', ['1 verre de 20 cl =', '200', 'ml'], [await texte(p, 'poids-unite-nom'), await p.inputValue('#poids-unite'), await texte(p, 'poids-unite-base')]);
  await p.fill('#poids-unite', '250'); await p.click('#quantite-valider');
  verifier('Mon verre de 25 cl : 250 ml', 250, (await etatDe(p)).journal.at(-1).quantite);
  await chercher(p, 'galette', 'Galette croquante');
  await p.selectOption('#unite', 'portion');
  verifier('Portion de 30 g', ['1 portion =', '30', 'Open Food Facts · total 30 g'], [await texte(p, 'poids-unite-nom'), await p.inputValue('#poids-unite'), await texte(p, 'poids-unite-note')]);
  await p.click('#quantite-valider');
  await p.click('#fen-recherche [data-fermer]');

  /* ---------- 6. Journal, modification, valeurs figées ---------- */
  const details = async (q) => (await q.$$eval('#repas .liste small', (l) => l.map((x) => x.textContent))).map(court);
  verifier('Journal : mesure et poids. Ancienne ligne inchangée', ['250 g', '2 c. à soupe · 27,4 g', '1 pièce · 125 g', '1,5 c. à soupe · 32,3 g', '1 verre · 250 ml', '1 portion · 30 g'], await details(p));
  if (captures) await p.screenshot({ path: captures + '/un-3-journal.png', fullPage: true });
  const ligneJournal = (nom) => p.click(`#repas .liste button:has(strong:text-is("${nom}"))`);
  await ligneJournal("Huile d'olive vierge extra");
  verifier('Modifier : la ligne rouvre dans son unité', ['2', 'soupe', '13,7', 'Moyenne USDA · total 27,4 g'], [await p.inputValue('#quantite'), await p.inputValue('#unite'), await p.inputValue('#poids-unite'), await texte(p, 'poids-unite-note')]);
  await p.fill('#poids-unite', '10'); await p.click('#quantite-valider');
  let e = await etatDe(p);
  verifier('Poids corrigé sur la ligne : appliqué et retenu', [20, { soupe: 10 }], [e.journal.find((l) => l.id === huile.id).quantite, e.aliments.find((a) => a.id === 'ciqual:17270').mesures]);
  await chercher(p, 'huile d olive', "Huile d'olive vierge extra"); await p.fill('#poids-unite', '14'); await p.click('#quantite-valider'); await p.click('#fen-recherche [data-fermer]');
  e = await etatDe(p);
  verifier('Nouveau poids 14 g : la ligne déjà notée garde ses 20 g', [20, 28, { soupe: 14 }], [e.journal.find((l) => l.id === huile.id).quantite, e.journal.at(-1).quantite, e.aliments.find((a) => a.id === 'ciqual:17270').mesures]);
  await p.locator('#repas .liste button').filter({ hasText: /2 c\. à soupe · 20\sg/ }).click();
  verifier('La rouvrir montre le poids du jour de la saisie', ['2', '10'], [await p.inputValue('#quantite'), await p.inputValue('#poids-unite')]);
  await p.selectOption('#unite', 'g'); await p.click('#quantite-valider');
  verifier('Repasser une ligne en g', [20, undefined], await (async () => { const l = (await etatDe(p)).journal.find((x) => x.id === huile.id); return [l.quantite, l.saisie]; })());
  await p.evaluate(() => { memoriserAliment(alimentCiqual(tableCiqual().find((x) => x.ligne[0] === '17270').ligne)); });
  verifier('Aliment repris par une idée de repas : poids corrigé gardé', { soupe: 14 }, await p.evaluate(() => etat.aliments.find((a) => a.id === 'ciqual:17270').mesures));
  await p.reload(); await p.click('[data-partie=journal]');
  verifier('Après rechargement', true, (await details(p)).includes('2 c. à soupe · 28 g'));

  /* ---------- 7. Idées, sauvegarde, données hostiles ---------- */
  verifier('Repas passé dans les idées', 'huile (1 c. à soupe) · œufs (2 pièces) · 150 g riz', await p.evaluate(() => texteLignes([{ court: 'huile', quantite: 13.7, unite: 'g', saisie: { nombre: 1, unite: 'soupe' } }, { court: 'œufs', quantite: 100, unite: 'g', saisie: { nombre: 2, unite: 'piece' } }, { court: 'riz', quantite: 150, unite: 'g' }])));
  const sauvegarde = await etatDe(p);
  const essai = (code) => p.evaluate(([e, code]) => { new Function('e', code)(e); try { verifierEtat(e); return 'accepté'; } catch (x) { return x.message; } }, [sauvegarde, code]);
  verifier('Sauvegarde avec mesures : acceptée', 'accepté', await essai(''));
  verifier('Sauvegarde d\'avant les unités : acceptée', 'accepté', await essai('e.journal.forEach((l) => delete l.saisie); e.aliments.forEach((a) => delete a.mesures)'));
  const rang = sauvegarde.journal.findIndex((l) => l.saisie) + 1;
  for (const [nom, code] of [['unité inconnue', 'unite = "constructor"'], ['nombre négatif', 'nombre = -1'], ['nombre en texte', 'nombre = "2"']]) verifier(`Import, mesure : ${nom}`, `Ligne n° ${rang} du journal : valeurs invalides.`, await essai(`e.journal[${rang - 1}].saisie.${code}`));
  const rangA = sauvegarde.aliments.findIndex((a) => a.mesures) + 1;
  verifier('Import : poids d\'unité négatif', `Aliment n° ${rangA} : valeurs invalides.`, await essai(`e.aliments[${rangA - 1}].mesures = { soupe: -2 }`));
  verifier('Import : unité inconnue dans un aliment', `Aliment n° ${rangA} : valeurs invalides.`, await essai(`e.aliments[${rangA - 1}].mesures = { louche: 20 }`));

  /* ---------- 8. Affichage ---------- */
  await Promise.all([320, 360, 720].map(async (largeur) => {
    const x = await ouvrir({ contexte: { viewport: { width: largeur, height: 740 } } });
    const deborde = () => x.evaluate(() => [...document.querySelectorAll('#fen-quantite *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1 || (e.matches('label, dd, p, select, .bouton') && e.scrollWidth > e.clientWidth + 1)); }).map((e) => e.id || e.tagName));
    const releve = [];
    for (const [mots, nom, unite] of [['huile d olive', "Huile d'olive vierge extra", 'soupe'], ['petillante', 'Boisson pétillante', 'verre'], ['steak hache 5', 'Boeuf, steak haché 5% MG cru', 'piece']]) {
      await chercher(x, mots, nom); await x.selectOption('#unite', unite); await x.fill('#quantite', '900'); await x.click('#quantite-valider');
      releve.push(...await deborde()); await fermer(x);
    }
    verifier(`Largeur ${largeur} px : débordements, avec messages d'erreur`, [], releve);
    p.erreurs.push(...x.erreurs);
  }));
  verifier('Erreurs JavaScript', [], p.erreurs);
  terminer();
  await navigateur.close();
})();
