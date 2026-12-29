/* Tests des idées de repas : partage du reste, quantités, exclusions, écran. Lancer : node tests/idees.cjs */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');

const profil = { depuis: '2026-12-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-12-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const ligne = (id, date, repas, nom, quantite, kcal, protG, glucG, lipG) => ({ id, date, repas, alimentId: 'saisie:' + nom, nom, unite: 'g', quantite, kcal, protG, glucG, lipG });
/* Cible : 1 730 × 1,4 = 2 422 kcal */
const ETAT = { application: 'suivi', version: 2, profils: [profil], pesees: [{ date: '2026-12-01', poidsKg: 75 }], aliments: [], journal: [], seances: [], calibrages: [], reglages: { dernierExport: null } };

(async () => {
  const navigateur = await chromium.launch();
  const ouvrir = (heure, { journal = [], contexte, reglages } = {}) => ouvrirPage(navigateur, { partie: 'journal',
    contexte, avant: async (p) => {
      await p.clock.setFixedTime(new Date(2026, 11, 22, heure));
      await p.addInitScript((e) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', e); }, JSON.stringify({ ...ETAT, journal, reglages: reglages || ETAT.reglages }));
    }
  });
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const boutons = (p) => p.$$eval('#repas section', (s) => s.map((x) => { const b = [...x.querySelectorAll('.raccourcis .bouton')].find((y) => y.textContent.startsWith('Idées')); return b ? b.textContent : ''; })).then((l) => l.map(court));
  const idees = (p, rang) => p.click(`#repas section:nth-child(${rang}) .raccourcis .bouton`);

  /* ---------- 1. Partage de ce qui reste, cible 2 000 kcal ---------- */
  let p = await ouvrir(8);
  const partage = (mange, heure) => p.evaluate(([mange, heure]) => Object.fromEntries(Object.entries(repartirReste({ cibleKcal: 2000, mange, heure })).map(([c, k]) => [c, Math.round(k)])), [mange, heure]);
  verifier('8 h, rien de noté : 25 / 35 / 30 / 10 %', { 'petit-dejeuner': 500, dejeuner: 700, diner: 600, collation: 200 }, await partage({}, 8));
  verifier('12 h, petit-déjeuner sauté : 2 000 partagés en 35 / 30 / 10', { dejeuner: 933, diner: 800, collation: 267 }, await partage({}, 12));
  verifier('12 h, 300 kcal au petit-déjeuner : 1 700 partagés', { dejeuner: 793, diner: 680, collation: 227 }, await partage({ 'petit-dejeuner': 300 }, 12));
  verifier('8 h, un café à 20 kcal : le petit-déjeuner reste à prendre', { 'petit-dejeuner': 480, dejeuner: 700, diner: 600, collation: 200 }, await partage({ 'petit-dejeuner': 20 }, 8));
  verifier('18 h, 500 et 700 kcal notées', { diner: 600, collation: 200 }, await partage({ 'petit-dejeuner': 500, dejeuner: 700 }, 18));
  verifier('18 h, gros déjeuner de 1 200 : le dîner et la collation baissent', { diner: 375, collation: 125 }, await partage({ 'petit-dejeuner': 300, dejeuner: 1200 }, 18));
  verifier('18 h, 300 kcal restantes : 75 est trop peu pour une collation, tout au dîner', { diner: 300 }, await partage({ 'petit-dejeuner': 500, dejeuner: 1200 }, 18));
  verifier('22 h, tout est noté, 300 kcal restantes : un encas', { collation: 300 }, await partage({ 'petit-dejeuner': 400, dejeuner: 600, diner: 500, collation: 200 }, 22));
  verifier('20 h, rien de noté : dîner plafonné à 50 %, collation à 25 %', { diner: 1000, collation: 500 }, await partage({}, 20));
  verifier('80 kcal restantes : aucune idée', {}, await partage({ 'petit-dejeuner': 500, dejeuner: 700, diner: 720 }, 20));
  verifier('Cible dépassée de 200 kcal : aucune idée', {}, await partage({ 'petit-dejeuner': 600, dejeuner: 1000, diner: 600 }, 20));

  /* ---------- 2. Quantités ---------- */
  const A = { pour100: { kcal: 100, protG: 10, lipG: 0 }, niveaux: [100, 200, 300] }, B = { pour100: { kcal: 50, protG: 0, lipG: 0 }, niveaux: [100, 200] };
  verifier('100 et 50 kcal pour 100 g, viser 300 kcal et 20 g de protéines : 200 g + 200 g', [200, 200], await p.evaluate(([A, B]) => ajusterQuantites([A, B], { kcal: 300, protG: 20, lipG: 0 }).quantites, [A, B]));
  verifier('Mêmes aliments, viser 1 000 kcal : impossible', null, await p.evaluate(([A, B]) => ajusterQuantites([A, B], { kcal: 1000, protG: 20, lipG: 0 }), [A, B]));
  verifier('Tous les aliments des idées existent dans Ciqual, énergie et macros connues', [], await p.evaluate(() => {
    const t = new Map(tableCiqual().map((x) => [Number(x.ligne[0]), alimentCiqual(x.ligne)]));
    return Object.keys(ALIMENTS_IDEES).filter((c) => !t.has(Number(c)) || NUTRIMENTS.some((n) => t.get(Number(c)).pour100[n] === null));
  }));
  verifier('Chaque code utilisé a ses portions', [], await p.evaluate(() => Object.values(IDEES).flat().flatMap(([, codes]) => codes).filter((c) => !ALIMENTS_IDEES[Math.abs(c)])));
  verifier('Un nom ne cite jamais un aliment facultatif', [], await p.evaluate(() => Object.values(IDEES).flat().filter(([nom, codes]) => codes.some((c) => c < 0 && nom.toLowerCase().replace(/pommes de terre/g, '').includes(ALIMENTS_IDEES[-c][0].replace(/s? .*$|s$/, '')))).map(([nom]) => nom)));
  const balayage = await p.evaluate(() => {
    const r = { total: 0, horsMarge: [], sommes: [], bornes: [] };
    for (const repas of Object.keys(REPAS)) for (let kcal = 100; kcal <= 1200; kcal += 50) for (const i of trouverIdees({ repas, vise: { kcal, protG: kcal * 0.07, lipG: kcal * 0.036 } })) {
      r.total++;
      if (Math.abs(i.total.kcal - kcal) > Math.max(20, kcal * 0.07) + 0.01) r.horsMarge.push(i.nom + kcal);
      const somme = i.lignes.reduce((t, l) => t + l.aliment.pour100.kcal * l.quantite / 100, 0);
      if (Math.abs(somme - i.total.kcal) > 0.01) r.sommes.push(i.nom);
      for (const l of i.lignes) { const [, min, max] = ALIMENTS_IDEES[l.aliment.source.ref]; if (l.quantite < min && l.quantite % 5 || l.quantite > max) r.bornes.push(l.court + l.quantite); }
    }
    return r;
  });
  verifier('De 100 à 1 200 kcal, tous repas : plus de 800 idées calculées', true, balayage.total > 800);
  verifier('... toutes à 7 % près (ou 20 kcal)', [], balayage.horsMarge);
  verifier('... total affiché = somme des lignes', [], balayage.sommes);
  verifier('... portions dans leurs limites', [], balayage.bornes);
  const couverture = (repas, kcals) => p.evaluate(([repas, kcals]) => kcals.every((kcal) => trouverIdees({ repas, vise: { kcal, protG: kcal * 0.07, lipG: kcal * 0.036 } }).length >= 3), [repas, kcals]);
  verifier('Au moins 3 idées : petit-déjeuner de 100 à 900, déjeuner de 100 à 1 200, encas de 100 à 700 kcal', [true, true, true], [await couverture('petit-dejeuner', [100, 200, 300, 500, 700, 900]), await couverture('dejeuner', [100, 200, 300, 500, 700, 900, 1200]), await couverture('collation', [100, 200, 300, 500, 700])]);

  /* Exclusions : contrôle sur les noms officiels, indépendant des étiquettes du code. */
  const interdits = { viande: /poulet|dinde|boeuf|jambon|porc/i, porc: /jambon|porc/i, poisson: /saumon|cabillaud|thon|sardine|crevette/i, oeuf: /\boeuf|omelette/i, lait: /\blait\b(?! de coco)|fromage|yaourt|beurre à|emmental|feta|mozzarella|omelette|muesli|chocolat/i, gluten: /pain|avoine|muesli|pâtes|semoule/i, coque: /amande|noix|cacahu|muesli|chocolat/i, soja: /soja|tofu|chocolat/i };
  for (const [cle, motif] of Object.entries(interdits)) {
    const noms = await p.evaluate((cle) => Object.keys(REPAS).flatMap((repas) => [150, 300, 600, 900].flatMap((kcal) => trouverIdees({ repas, vise: { kcal, protG: kcal * 0.07, lipG: kcal * 0.036 }, exclus: [cle] }).flatMap((i) => i.lignes.map((l) => l.aliment.nom)))), cle);
    verifier(`Exclure « ${cle} » : ${noms.length > 100 ? 'plus de 100' : noms.length} lignes, aucune interdite`, [true, []], [noms.length > 100, [...new Set(noms.filter((n) => motif.test(n)))]]);
  }
  verifier('Les 3 premières idées du déjeuner ont 3 aliments principaux différents, 60 jours de suite', true, await p.evaluate(() => Array.from({ length: 60 }, (_, j) => new Set(trouverIdees({ repas: 'dejeuner', vise: { kcal: 700, protG: 50, lipG: 25 }, graine: 'j' + j }).slice(0, 3).map((i) => i.principal)).size).every((n) => n === 3)));
  verifier('Sur 14 jours, au moins 8 premières idées différentes au déjeuner', true, await p.evaluate(() => new Set(Array.from({ length: 14 }, (_, j) => ajouterJours('2026-12-01', j)).flatMap((d) => trouverIdees({ repas: 'dejeuner', vise: { kcal: 700, protG: 50, lipG: 25 }, graine: d }).slice(0, 3).map((i) => i.nom))).size >= 8));
  const joursAvecSaumon = (recents) => p.evaluate((recents) => Array.from({ length: 60 }, (_, j) => trouverIdees({ repas: 'dejeuner', vise: { kcal: 700, protG: 50, lipG: 25 }, graine: 'j' + j, recents: new Set(recents) }).slice(0, 3).some((i) => i.principal === 26229)).filter(Boolean).length, recents);
  const [sansSaumon, avecSaumon] = [await joursAvecSaumon([]), await joursAvecSaumon([26229])];
  verifier(`Saumon mangé la veille : proposé ${avecSaumon} jours sur 60 au lieu de ${sansSaumon}`, true, sansSaumon >= 10 && avecSaumon <= sansSaumon / 3);

  /* ---------- 3. Écran ---------- */
  verifier('8 h, cible 2 422 : une part par repas', ['Idées ≈ 610 kcal', 'Idées ≈ 850 kcal', 'Idées ≈ 730 kcal', 'Idées ≈ 240 kcal'], await boutons(p));
  await idees(p, 2);
  verifier('Fenêtre du déjeuner', ['Idées · Déjeuner', '≈ 850 kcal'], [court(await p.textContent('#idees-titre')), court(await p.textContent('#idees-kcal'))]);
  const nomsIdees = () => p.$$eval('#idees-ciqual .idee strong', (s) => s.map((x) => x.textContent));
  const premieres = await nomsIdees();
  verifier('3 idées, puis 6 avec « Voir plus »', [3, 6], [await p.locator('#idees-ciqual .idee').count(), (await p.click('#idees-ciqual > .bouton'), await p.locator('#idees-ciqual .idee').count())]);
  await p.click('#idees-plus');
  verifier('« + » : 900 kcal', '≈ 900 kcal', court(await p.textContent('#idees-kcal')));
  await p.click('#idees-moins'); await p.click('#idees-moins');
  verifier('« − » deux fois : 800 kcal, idées recalculées', ['≈ 800 kcal', true], [court(await p.textContent('#idees-kcal')), (await p.$$eval('#idees-ciqual .idee > span', (s) => s.map((x) => parseInt(x.textContent.replace(/\D/g, ''), 10)))).every((k) => k >= 744 && k <= 856)]);
  const kcalIdee = parseInt((await p.textContent('#idees-ciqual .idee > span')).replace(/\D/g, ''), 10);
  await p.click('#idees-ciqual .idee .bouton');
  let e = await etatDe(p);
  verifier('« Ajouter » : fenêtre fermée, lignes au déjeuner, total identique', [false, true, kcalIdee], [await p.evaluate(() => document.getElementById('fen-idees').open), e.journal.length >= 3 && e.journal.every((l) => l.repas === 'dejeuner' && l.date === '2026-12-22' && l.alimentId.startsWith('ciqual:')), Math.round(e.journal.reduce((t, l) => t + l.kcal, 0))]);
  verifier('... aliments mémorisés avec leur source', true, e.journal.every((l) => e.aliments.some((a) => a.id === l.alimentId && a.source.type === 'ciqual')));
  verifier('... le déjeuner n\'a plus d\'idées, le reste est repartagé', ['Idées', '', 'Idées', 'Idées'], (await boutons(p)).map((t) => t.slice(0, 5)));
  await p.click('#annonce button');
  verifier('« Annuler » : journal vide, mêmes parts qu\'au départ', [0, 'Idées ≈ 850 kcal'], [(await etatDe(p)).journal.length, (await boutons(p))[1]]);
  await idees(p, 2);
  verifier('Même jour, même total : mêmes idées à la réouverture', premieres, await nomsIdees());

  await p.click('#fen-idees summary');
  await p.click('#idees-exclus label:has-text("Viande")'); await p.click('#idees-exclus label:has-text("Lait")');
  verifier('Exclusions affichées et enregistrées', ['Exclu : viande · lait', ['viande', 'lait']], [court(await p.textContent('#idees-exclure')), (await etatDe(p)).reglages.exclus]);
  await p.reload(); await p.click('[data-partie=journal]');
  await idees(p, 2);
  verifier('... conservées après fermeture', 'Exclu : viande · lait', court(await p.textContent('#idees-exclure')));
  for (const nom of ['Porc', 'Poisson, fruits de mer', 'Œufs', 'Gluten', 'Arachide, fruits à coque', 'Soja']) { if (!(await p.evaluate(() => document.querySelector('#fen-idees details').open))) await p.click('#fen-idees summary'); await p.click(`#idees-exclus label:has(span:text-is("${nom}"))`); }
  for (let i = 0; i < 14; i++) await p.click('#idees-plus');
  verifier('Tout exclu et total trop haut : message, pas d\'écran vide', 'Aucune idée pour 1 550 kcal. Change le total ou retire une exclusion.', court(await p.textContent('#idees-ciqual p:last-child')));
  await p.click('#fen-idees .fermer');
  await p.click('#jour-avant');
  verifier('Hier : aucune idée', ['', '', '', ''], await boutons(p));
  await p.click('#jour-apres'); await p.click('#jour-apres');
  verifier('Demain : la journée entière se prépare', 'Idées ≈ 610 kcal', (await boutons(p))[0]);
  verifier('Aucune erreur JavaScript', [], p.erreurs);

  /* ---------- 4. Le soir, et repas déjà notés ---------- */
  const passe = [ligne('a', '2026-12-18', 'diner', 'Gratin maison', 400, 700, 40, 60, 30), ligne('b', '2026-12-19', 'diner', 'Pizza', 500, 1300, 50, 150, 50), ligne('c', '2026-12-17', 'diner', 'Gratin maison', 400, 710, 40, 60, 30)];
  p = await ouvrir(19, { journal: [...passe, ligne('d', '2026-12-22', 'petit-dejeuner', 'Bol', 300, 600, 30, 70, 20), ligne('e', '2026-12-22', 'dejeuner', 'Plat', 500, 822, 50, 80, 30)] });
  verifier('19 h, 1 000 kcal restantes : dîner 750, collation 250', ['', '', 'Idées ≈ 750 kcal', 'Idées ≈ 250 kcal'], await boutons(p));
  await idees(p, 3);
  verifier('« Tes repas » : le gratin à 700 kcal, une seule fois, sans la pizza', ['ven. 18 déc.', '700 kcal', '400 g Gratin maison'], (await p.$$eval('#idees-passees .idee', (l) => l.flatMap((x) => [...x.querySelectorAll('strong, span, p')].map((y) => y.textContent)))).map(court));
  await p.click('#idees-passees .bouton');
  e = await etatDe(p);
  verifier('... repris tel quel, avec ses valeurs figées', [6, 'Gratin maison', 700, '2026-12-22'], (() => { const l = e.journal.at(-1); return [e.journal.length, l.nom, l.kcal, l.date]; })());
  verifier('... puis il reste 300 kcal pour un encas', ['', '', '', 'Idées ≈ 300 kcal'], await boutons(p));
  verifier('Aucune erreur JavaScript', [], p.erreurs);

  const pates = { ...ligne('p', '2026-12-10', 'diner', 'Pâtes', 400, 700, 25, 130, 5), alimentId: 'ciqual:9811' };
  verifier('Plat de pâtes déjà noté : proposé, sauf si le gluten est exclu', [1, 0], await p.evaluate((pates) => [[], ['gluten']].map((exclus) => repasProches({ journal: [pates], repas: 'diner', kcal: 700, date: '2026-12-21', exclus }).length), pates));

  /* ---------- 5. Sauvegardes et écrans ---------- */
  p = await ouvrir(8, { reglages: { dernierExport: null, exclus: ['soja', 'inconnu', 3] } });
  await idees(p, 1);
  verifier('Exclusion inconnue dans une sauvegarde : ignorée', 'Exclu : soja', court(await p.textContent('#idees-exclure')));
  for (const largeur of [320, 360, 390, 720]) {
    p = await ouvrir(8, { journal: [ligne('h', '2026-12-21', 'dejeuner', 'Plat', 500, 1480, 50, 80, 30)], contexte: { viewport: { width: largeur, height: 800 } } });
    const page = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await idees(p, 2);
    await p.click('#fen-idees summary');
    verifier(`${largeur} px : rien ne déborde`, [true, true], [page <= 0, await p.evaluate(() => { const d = document.getElementById('fen-idees'); return d.scrollWidth <= d.clientWidth; })]);
  }
  await navigateur.close();
  terminer();
})();
