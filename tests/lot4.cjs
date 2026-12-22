/* Tests du lot 4 : bilan du jour, pesées, recalage, progression. Lancer : node tests/lot4.cjs
   Référence : homme de 30 ans, 180 cm, 75 kg, facteur 1,4. Métabolisme 1 730, dépense hors sport 2 422. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const AUJOURDHUI = [2026, 11, 22]; /* un mardi */
const J = (k) => { const d = new Date(AUJOURDHUI[0], AUJOURDHUI[1], AUJOURDHUI[2] - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const PROFIL = { depuis: '2026-10-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-10-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const repas = (k, kcal) => ({ id: 'r' + k, date: J(k), repas: 'dejeuner', alimentId: 'saisie:x', nom: 'Repas', unite: 'g', quantite: 100, kcal, protG: 100, glucG: 200, lipG: 60 });
const muscu = (k, exercices, id = 'm' + k) => ({ id, date: J(k), type: 'muscu', nom: '', dureeMin: 60, met: null, intensite: 'classique', exercices: exercices.map(([nom, ...series]) => ({ nom, series: series.map(([reps, chargeKg]) => ({ reps, chargeKg })) })) });
const course = (k, nom, distanceKm, dureeMin, deniveleM = null) => ({ id: 'c' + k + nom, date: J(k), type: 'course', nom, dureeMin, met: null, course: { distanceKm, deniveleM } });
const etat = (plus = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: J(60), poidsKg: 75 }], aliments: [], journal: [], seances: [], calibrages: [], reglages: { dernierExport: J(1) }, ...plus });
/* « n » jours terminés hier : « kcal(k) » mangées et « poids(k) » pesés il y a k jours */
const suivi = (n, kcal, poids, plus = {}) => etat({
  pesees: Array.from({ length: n + 1 }, (_, i) => ({ date: J(n - i), poidsKg: poids(n - i) })).filter((p) => p.poidsKg !== null),
  journal: Array.from({ length: n }, (_, i) => repas(n - i, kcal(n - i))).filter((l) => l.kcal !== null), ...plus
});

(async () => {
  const navigateur = await chromium.launch();
  const pages = [];
  const ouvrir = async (e, contexte) => {
    const p = await ouvrirPage(navigateur, { captures, contexte, avant: async (x) => {
      await x.clock.setFixedTime(new Date(...AUJOURDHUI, 18));
      await x.addInitScript((t) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', t); }, JSON.stringify(e));
    } });
    pages.push(p);
    await p.click('[data-partie=bilan]');
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const analyse = (p) => p.evaluate(() => analyserRecalage(dateLocale()));
  const trois = async (p, id) => (await p.$$eval(`#${id} > div`, (d) => d.map((x) => x.children[1].textContent))).map(court);
  const peser = async (p, poids, date) => { await p.fill('#pesee-poids', poids); if (date) await p.fill('#pesee-date', date); await p.click('#pesee-valider'); };

  /* ---------- 1. Calculs ---------- */
  let p = await ouvrir(etat());
  const f = (expression, arg) => p.evaluate(expression, arg);
  verifier('Droite passant par (0 ; 1), (1 ; 3), (2 ; 5) : pente 2, erreur type 0,5 ÷ √2', [2, 0.3536], await f(() => { const r = regression([[0, 1], [1, 3], [2, 5]], 0.5); return [r.pente, Number(r.erreurPente.toFixed(4))]; }));
  verifier('Moyenne sur 7 jours : 75, 76 et 74,6 (la pesée vieille de 7 jours est exclue)', 75.2, await f((d) => moyenne7([{ date: d[0], poidsKg: 90 }, { date: d[1], poidsKg: 75 }, { date: d[2], poidsKg: 76 }, { date: d[3], poidsKg: 74.6 }], d[3]), [J(7), J(6), J(3), J(0)]));
  verifier('Moyenne avec 2 pesées : pas de valeur', null, await f((d) => moyenne7([{ date: d, poidsKg: 75 }, { date: d, poidsKg: 76 }], d), J(0)));
  verifier('1RM estimé : 60 kg × 10, puis 100 kg × 1', [80, 100], await f(() => [unRM(60, 10), unRM(100, 1)]));
  verifier('Lundi de la semaine du mardi 22 et du dimanche 27 décembre 2026', ['2026-12-21', '2026-12-21'], await f(() => [lundiDe('2026-12-22'), lundiDe('2026-12-27')]));

  /* ---------- 2. Bilan du jour ---------- */
  verifier('Journal vide', ['0', "Rien au journal pour l'instant. Ta cible est de 2 422 kcal."], [await texte(p, 'bilan-kcal'), await texte(p, 'bilan-detail')]);
  verifier('Sans séance : message dans Progression, aucun graphique', [true, false], [(await texte(p, 'progression-aide')).startsWith('Note une séance'), await p.isVisible('#progression-graphique')]);
  const jour = suivi(8, () => 2222, () => 75, { seances: [muscu(0, [['Squat', [8, 80]]])] });
  jour.journal.push(repas(0, 1800));
  const b = await ouvrir(jour);
  verifier('1 800 mangées, musculation 187,5 : dépense 2 609,5, reste 809,5', ['1 800', 'Il te reste 810 kcal pour ta cible de 2 610. Mangé moins dépensé : −810 kcal, la dépense étant comptée sur la journée entière.'], [await texte(b, 'bilan-kcal'), await texte(b, 'bilan-detail')]);
  verifier('Repos, activité, séances : 1 730 + 692 + 188', ['1 730', '692', '188'], await trois(b, 'balance-legende'));
  verifier('Semaine : 2 222 mangées, 2 422 dépensées', 'Sur les 7 jours précédents, 7 jours notés : 2 222 kcal mangées et 2 422 dépensées en moyenne, soit −200 par jour.', await texte(b, 'bilan-semaine'));

  /* ---------- 3. Pesées ---------- */
  await peser(p, '75');
  verifier('Poids identique au précédent : nouvelle pesée enregistrée', [2, J(0), 75], await etatDe(p).then((e) => [e.pesees.length, e.pesees[1].date, e.pesees[1].poidsKg]));
  for (const [saisie, message] of [['0', 'Le poids doit dépasser 0 kg.'], ['-70', 'Le poids doit dépasser 0 kg.'], ['', 'Indique ton poids.']]) {
    await peser(p, saisie);
    verifier(`Pesée « ${saisie} » : refus`, [message, 2], [await texte(p, 'err-pesee'), (await etatDe(p)).pesees.length]);
  }
  await peser(p, '75', J(-1));
  verifier('Pesée datée de demain : refus', ['Cette date est à venir : note la pesée le jour même.', 2], [await texte(p, 'err-pesee'), (await etatDe(p)).pesees.length]);
  await peser(p, '57', J(1));
  verifier('57 au lieu de 75 : confirmation demandée', ["18 kg d'écart avec la pesée du 22 décembre 2026 (75 kg). Si c'est exact, appuie encore.", 'Confirmer cette pesée', 2], [await texte(p, 'err-pesee'), await texte(p, 'pesee-valider'), (await etatDe(p)).pesees.length]);
  await p.fill('#pesee-poids', '74,6');
  verifier('Valeur corrigée : le bouton redevient normal', ['', 'Noter la pesée'], [await texte(p, 'err-pesee'), await texte(p, 'pesee-valider')]);
  await p.click('#pesee-valider');
  await peser(p, '76', J(3));
  verifier('Moyenne de 75, 74,6 et 76', ['75,2 kg', '?', '+0,2 kg'], await trois(p, 'poids-valeurs'));
  await p.click('[data-partie=journal]');
  verifier('Cible sur la moyenne de 75,2 kg : 1 732 × 1,4', '2 425', await texte(p, 'reste-kcal'));
  await p.click('[data-partie=bilan]');
  await peser(p, '74,8', J(3));
  verifier('Même date : la pesée est remplacée', [4, 74.8], await etatDe(p).then((e) => [e.pesees.length, e.pesees.find((x) => x.date === J(3)).poidsKg]));
  await p.click('#ecran-bilan details:has(#poids-tableau) summary');
  await p.click(`#poids-tableau tbody tr:first-child button`);
  verifier('Suppression de la dernière pesée', [3, J(1)], await etatDe(p).then((e) => [e.pesees.length, e.pesees.at(-1).date]));
  verifier('Profil resynchronisé sur la dernière pesée', '74,6', await p.inputValue('#poidsKg'));
  if (!captures) { await p.click('#annonce button'); verifier('Annuler : la pesée revient', 4, (await etatDe(p)).pesees.length); }
  const seule = await ouvrir(etat());
  await seule.click('#poids-periode [data-jours="0"]');
  await seule.click('#ecran-bilan details:has(#poids-tableau) summary');
  await seule.click('#poids-tableau tbody button');
  verifier('Seule pesée : suppression refusée', 1, (await etatDe(seule)).pesees.length);

  /* ---------- 4. Recalage ---------- */
  const [a13, a14, a28, stable, eau, trous, serrees, enorme, suite, rapide] = await Promise.all([
    suivi(13, () => 2222, () => 75), suivi(14, () => 2222, () => 75), suivi(28, () => 2222, () => 75), suivi(28, () => 2422, () => 75),
    /* Déficit de 15 % : 1,5 kg d'eau en 7 jours, puis la perte prévue de 0,0441 kg par jour */
    suivi(28, () => 2058.7, (k) => (k > 21 ? 75 - 1.5 * (28 - k) / 7 : 73.5 - 0.0441 * (21 - k)), { profils: [{ ...PROFIL, depuis: J(28), objectif: 'perte', ecartPct: -15 }] }),
    suivi(28, (k) => (k <= 6 ? 500 : 2222), () => 75), suivi(28, () => 2222, (k) => (k >= 19 ? 75 : null)), suivi(28, () => 1200, () => 75),
    suivi(28, () => 2262, () => 75, { calibrages: [{ id: 'c1', date: J(28), debut: J(56), fin: J(29), poidsPrevuKg: 74.27, poidsObserveKg: 75, correctionKcal: -160, statut: 'accepte' }] }),
    suivi(28, () => 1500, (k) => 71 + k * 0.15)
  ].map((e) => ouvrir(e)));
  verifier('13 jours : attente', ['attente', 13, false], [(await analyse(a13)).etape, (await analyse(a13)).jours, await a13.isVisible('#recalage-accepter')]);
  verifier('14 jours : indice, sans bouton', ['indice', false, true], [(await analyse(a14)).etape, await a14.isVisible('#recalage-accepter'), (await texte(a14, 'recalage-suite')).includes('Ta cible ne change pas')]);
  const r = await analyse(a28);
  verifier('28 jours, 2 222 mangées, poids stable : écart −200 kcal', ['propose', -200], [r.etape, Math.round(r.ecartKcal)]);
  verifier('Poids prévu : 75 − 200 × 28 ÷ 7 700', 74.2727, r.prevuKg, 0.0001);
  verifier('Marge : 1,96 × 1,4 × 7 700 × 0,5 ÷ √2 030', 234.47, r.margeKcal, 0.01);
  verifier('Part retenue : 242,2² ÷ (242,2² + 119,63²)', 0.8039, r.part, 0.0001);
  verifier('Correction : −160,8 arrondie à la dizaine, cible 2 422 → 2 262', [-160, 'Passer à 2 262 kcal'], [r.correctionKcal, await texte(a28, 'recalage-accepter')]);
  verifier('Rien ne change avant ton accord', 0, (await etatDe(a28)).calibrages.length);
  if (captures) await a28.screenshot({ path: captures + '/41-recalage.png', fullPage: true });
  await a28.click('#recalage-accepter');
  verifier('Accepté : enregistré, nouvel examen à zéro', ['accepte', -160, 'attente', 0], [...await etatDe(a28).then((e) => [e.calibrages[0].statut, e.calibrages[0].correctionKcal]), (await analyse(a28)).etape, (await analyse(a28)).jours]);
  await a28.click('[data-partie=journal]');
  const cibleDuJour = await texte(a28, 'reste-kcal');
  await a28.click('#jour-avant');
  verifier('Cible du jour corrigée, celle d\'hier inchangée (reste 200)', ['2 262', '200'], [cibleDuJour, await texte(a28, 'reste-kcal')]);
  await a28.click('[data-partie=reglages]');
  verifier('Le détail du calcul montre la correction', true, (await texte(a28, 'ecran-estimation')).includes("Recalage d'après tes pesées−160 kcal"));
  await a28.reload(); await a28.click('[data-partie=bilan]');
  await a28.click('#recalage-retirer');
  verifier('Correction retirée : retour à 2 422, bouton masqué', [2422, false], [await a28.evaluate(() => Math.round(bilanCible(dateLocale()).cible.kcal)), await a28.isVisible('#recalage-retirer')]);
  verifier('2 422 mangées, poids stable : aucune correction', ['stable', false], [(await analyse(stable)).etape, await stable.isVisible('#recalage-accepter')]);
  const e = await analyse(eau);
  verifier('Eau de la première semaine d\'un déficit écartée : 21 jours utiles, écart sous 30 kcal', ['stable', 21, true], [e.etape, e.utiles, Math.abs(e.ecartKcal) < 30]);
  verifier('6 jours à 500 kcal : jugés incomplets, 22 notés sur 23', ['incomplet', 22, 23], await analyse(trous).then((x) => [x.etape, x.notes, x.besoin.notes]));
  verifier('Pesées groupées au début : refus', ['incomplet', true], await analyse(serrees).then((x) => [x.etape, x.etendueCourte]));
  verifier('Écart énorme : correction plafonnée à 20 %, soit −480', [-480, 'Passer à 1 942 kcal'], [(await analyse(enorme)).correctionKcal, await texte(enorme, 'recalage-accepter')]);
  await enorme.click('#recalage-refuser');
  verifier('Refusé : cible inchangée', ['refuse', 2422], [(await etatDe(enorme)).calibrages[0].statut, await enorme.evaluate(() => Math.round(bilanCible(dateLocale()).cible.kcal))]);
  verifier('28 jours après une correction exacte : rien à ajouter', ['stable', 0], await analyse(suite).then((x) => [x.etape, Math.round(x.ecartKcal)]));
  const activite = await ouvrir(suivi(28, () => 2222, () => 75, { profils: [PROFIL, { ...PROFIL, depuis: J(5), facteurActivite: 1.5 }], calibrages: [{ id: 'c1', date: J(28), debut: J(56), fin: J(29), poidsPrevuKg: 74.27, poidsObserveKg: 75, correctionKcal: -160, statut: 'accepte' }] }));
  verifier('Activité modifiée il y a 5 jours : examen repris à zéro, double emploi signalé', ['attente', 5, true], [...await analyse(activite).then((x) => [x.etape, x.jours]), (await texte(activite, 'recalage-suite')).includes('double emploi')]);
  verifier('Perte de 1,05 kg par semaine : alerte', ['−1,05 kg', true], [(await trois(rapide, 'poids-valeurs'))[1], (await texte(rapide, 'poids-aide')).startsWith('Tu perds plus de 1 %')]);

  /* ---------- 5. Progression ---------- */
  const seances = [
    muscu(20, [['Développé couché', [8, 60]], ['Tractions', [6, 0]], ['Dips', [10, 0]]]), muscu(13, [['developpe couche', [10, 60], [5, 70]], ['Tractions', [8, 0], [7, 0]], ['Dips', [8, 10]]]), muscu(6, [['Développé couché', [8, 65]]]),
    course(19, 'EF', 10, 60), course(12, 'EF', 10, 55), course(1, 'Sortie longue', 15, 100, 300), course(0, 'EF', 5, 28)
  ];
  const g = await ouvrir(etat({ seances }));
  const choisir = async (nom) => { await g.selectOption('#progression-choix', { label: nom }); return trois(g, 'progression-valeurs'); };
  verifier('Exercice le plus fréquent proposé d\'abord, malgré casse et accents', 'Développé couché', await g.$eval('#progression-choix', (s) => s.selectedOptions[0].textContent));
  verifier('1RM : 65 × (1 + 8/30), record 70 × (1 + 5/30), départ 60 × (1 + 8/30)', ['82,3 kg', '82,3 kg', '+6,3 kg'], await choisir('Développé couché'));
  verifier('Tractions au poids du corps : répétitions', ['8 rép.', '8 rép.', '+2'], await choisir('Tractions'));
  verifier('Dips lestés : (75 + 10) × (1 + 8/30), départ 75 × (1 + 10/30)', ['107,7 kg', '107,7 kg', '+7,7 kg'], await choisir('Dips'));
  verifier('EF : 5 km en 28 min, record 5:30, départ 6:00', ['5:36', '5:30', '−0:24'], await choisir('EF : allure'));
  const hauteurs = await g.$$eval('#progression-graphique .point', (c) => c.map((x) => Number(x.getAttribute('cy'))));
  verifier('Allure plus rapide : point plus haut', true, hauteurs.length === 3 && hauteurs[1] < hauteurs[2] && hauteurs[2] < hauteurs[0]);
  verifier('Kilomètres : 20 cette semaine, 10 + 10 + 0 avant', ['20 km', '6,7 km', '20 km'], await choisir('Kilomètres courus'));
  await g.focus('#progression-graphique'); await g.keyboard.press('ArrowRight'); await g.keyboard.press('ArrowLeft');
  verifier('Flèche gauche : semaine précédente', 'Semaine du 14 déc.0 km0 séance', court(await g.textContent('#progression-graphique .bulle')));
  await choisir('Développé couché');
  const boite = await g.locator('#progression-graphique').boundingBox();
  await g.mouse.move(boite.x + boite.width / 2, boite.y + 100);
  verifier('Survol du milieu : deuxième séance', 'mer. 9 déc.81,7 kg5 × 70 kg', court(await g.textContent('#progression-graphique .bulle')));

  /* ---------- 6. Graphique du poids ---------- */
  const trou = await ouvrir(etat({ pesees: [40, 39, 38, 37, 10, 9, 8, 0].map((k) => ({ date: J(k), poidsKg: 75 + k / 40 })), profils: [{ ...PROFIL, objectif: 'perte', ecartPct: -15, poidsCibleKg: 74 }] }));
  verifier('Pause de 27 jours : la moyenne est coupée en 2 tracés, 8 pesées', [2, 8], [await trou.$eval('#poids-graphique .courbe', (c) => c.getAttribute('d').split('M').length - 1), await trou.locator('#poids-graphique .mesure').count()]);
  verifier('Poids visé proche : repère affiché', 'Visé : 74 kg', court(await trou.textContent('#poids-graphique .nom-reference')));
  await trou.click('#poids-periode [data-jours="30"]');
  verifier('Période d\'un mois : 4 pesées', 4, await trou.locator('#poids-graphique .mesure').count());

  const doigt = await ouvrir(etat({ pesees: [9, 6, 3, 0].map((k) => ({ date: J(k), poidsKg: 75 + k / 10 })) }), { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await doigt.locator('#poids-graphique').scrollIntoViewIfNeeded();
  const zone = await doigt.locator('#poids-graphique').boundingBox();
  await doigt.touchscreen.tap(zone.x + zone.width - 12, zone.y + 90);
  verifier('Appui du doigt à droite : la dernière pesée reste affichée', 'mar. 22 déc.75 kgpesée75,3 kgmoyenne sur 7 jours', court(await doigt.textContent('#poids-graphique .bulle:not([hidden])')));

  /* ---------- 7. Sauvegarde ---------- */
  const s = await ouvrir(etat({ reglages: { dernierExport: J(31) } }));
  verifier('Dernière sauvegarde il y a 31 jours : rappel, puis masqué après export', [true, false], [await s.isVisible('#bloc-sauvegarde'), await Promise.all([s.waitForEvent('download'), s.click('#sauvegarde-exporter')]).then(async () => { await s.waitForTimeout(100); return s.isVisible('#bloc-sauvegarde'); })]);
  const refus = (c) => s.evaluate((x) => { try { verifierEtat(x); return 'accepté'; } catch (err) { return err.message; } }, etat({ calibrages: [c] }));
  const calibrage = { id: 'c', date: J(2), debut: J(30), fin: J(3), poidsPrevuKg: 74, poidsObserveKg: 75, correctionKcal: -160, statut: 'accepte' };
  verifier('Sauvegarde : recalage valide accepté, correction ou statut faux refusés', ['accepté', 'Recalage n° 1 : valeurs invalides.', 'Recalage n° 1 : valeurs invalides.'], [await refus(calibrage), await refus({ ...calibrage, correctionKcal: -5000 }), await refus({ ...calibrage, statut: 'autre' })]);

  /* ---------- 8. Affichage et robustesse ---------- */
  const charge = suivi(300, (k) => 2100 + (k % 7) * 40, (k) => (k % 3 ? null : 103.4 + k * 0.02 + (k % 5) * 0.2), {
    profils: [{ ...PROFIL, depuis: '2026-01-01', ageSaisiLe: '2026-01-01', objectif: 'perte', ecartPct: -15, poidsCibleKg: 102 }], reglages: { dernierExport: null },
    seances: Array.from({ length: 60 }, (_, i) => [muscu(i * 5, [['<img src=x onerror="window.pirate=1"> Développé couché incliné aux haltères', [8, 100 + (60 - i)]]]), course(i * 5 + 1, 'Trail', 22.5, 185 + (i % 9), 1250)]).flat()
  });
  await Promise.all([[320, 'light'], [390, 'dark'], [720, 'light']].map(async ([largeur, theme]) => {
    const x = await ouvrir(charge, { viewport: { width: largeur, height: 844 }, colorScheme: theme });
    const deborde = () => x.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)
      + [...document.querySelectorAll('#ecran-bilan :is(.valeurs dd, .valeurs dt, .bouton, .legendes dd, .legendes dt, .segments button, .balance p, .cible, td, th), .barre-bas button')].filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1).length
      + [...document.querySelectorAll('.graphique text')].filter((t) => { const r = t.getBoundingClientRect(), g = t.ownerSVGElement.getBoundingClientRect(); return r.left < g.left - 1 || r.right > g.right + 1 || r.top < g.top - 1 || r.bottom > g.bottom + 1; }).length);
    for (const d of await x.$$('#ecran-bilan summary')) await d.click();
    const releve = [await deborde()];
    for (const nom of ['Trail : allure', 'Dénivelé positif', 'Charge soulevée']) { await x.selectOption('#progression-choix', { label: nom }); releve.push(await deborde()); }
    if (captures) { for (const d of await x.$$('#ecran-bilan summary')) await d.click(); await x.screenshot({ path: `${captures}/42-bilan-${largeur}-${theme}.png`, fullPage: true }); }
    verifier(`Largeur ${largeur} px : débordements (exercice, allure, dénivelé, charge)`, [0, 0, 0, 0], releve);
    verifier(`Largeur ${largeur} px : nom contenant du HTML, affiché comme du texte`, [undefined, 0], [await x.evaluate(() => window.pirate), await x.locator('main img').count()]);
  }));
  const ms = await pages.at(-1).evaluate(() => { const t = performance.now(); afficherBilanDuJour(); return performance.now() - t; });
  verifier('300 jours de données : écran redessiné en moins de 500 ms', true, ms < 500);
  verifier('Erreurs JavaScript sur tous les parcours', [], pages.flatMap((x) => x.erreurs));
  terminer();
  await navigateur.close();
})();
