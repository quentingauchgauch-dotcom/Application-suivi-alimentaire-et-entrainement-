/* Tests du lot 1. Lancer : node tests/lot1.cjs (Playwright et Chromium requis).
   Les valeurs attendues ont été calculées à la main, indépendamment du code. */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const PAGE = 'file://' + path.resolve(__dirname, '..', 'index.html');
const captures = process.env.CAPTURES;
const lignes = [];
let echecs = 0;
const court = (v) => (typeof v === 'string' ? v : JSON.stringify(v)).replace(/[\u202f\u00a0]/g, ' ');
const abrege = (v) => (court(v).length > 160 ? court(v).slice(0, 80) + ' [...]' : court(v)); /* affichage seulement */
function verifier(entree, attendu, obtenu, tolerance = 0.005) {
  const ok = typeof attendu === 'number' ? Math.abs(attendu - obtenu) <= tolerance : court(attendu) === court(obtenu);
  if (!ok) echecs++;
  lignes.push(`| ${lignes.length + 1} | ${entree} | ${abrege(attendu)} | ${typeof obtenu === 'number' ? Number(obtenu.toFixed(4)) : abrege(obtenu)} | ${ok ? 'OK' : 'ECHEC'} |`);
}

(async () => {
  const navigateur = await chromium.launch();
  const ouvrir = async (options = {}, avant) => {
    const ctx = await navigateur.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', acceptDownloads: true, ...options });
    const p = await ctx.newPage();
    p.erreurs = [];
    p.on('pageerror', (e) => p.erreurs.push(e.message));
    p.on('console', (m) => m.type() === 'error' && p.erreurs.push(m.text()));
    if (avant) await avant(p, ctx);
    await p.goto(PAGE);
    if (captures) await p.addStyleTag({ content: '#annonce { display: none }' });
    return p;
  };
  const remplir = async (p, { sexe, age, taille, poids, mg = '', activite }) => {
    if (sexe) await p.check(`input[name=sexe][value=${sexe}]`);
    await p.fill('#age', age); await p.fill('#tailleCm', taille); await p.fill('#poidsKg', poids); await p.fill('#masseGrassePct', mg);
    if (activite) await p.check(`input[name=facteurActivite][value="${activite}"]`);
    await p.click('button[type=submit]');
  };
  const texte = (p, id) => p.textContent('#' + id);
  const stocke = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const regler = (p, id, v) => p.evaluate(([id, v]) => {
    const c = document.getElementById(id); c.value = v;
    c.dispatchEvent(new Event('input')); c.dispatchEvent(new Event('change'));
  }, [id, v]);

  /* ---------- 1. Moteur de calcul ---------- */
  let p = await ouvrir();
  const calc = (f, arg) => p.evaluate(([f, arg]) => {
    try { return ({ metabolismeBase, depenseNetteSeance, calculerCible, calculerMacros, calculerJour, projeterPoids, ecartPourDelai, erreurPoidsCible })[f](arg); } catch (e) { return e.message; }
  }, [f, arg]);
  const H = { sexe: 'homme', age: 30, tailleCm: 180, poidsKg: 75, masseGrassePct: null };
  const profilH = { ...H, facteurActivite: 1.4, ecartPct: -10, protGKg: 1.8, lipGKg: 1 };
  verifier('Mifflin, homme 30 ans, 180 cm, 75 kg', 1730, (await calc('metabolismeBase', H)).kcal);
  verifier('Mifflin, femme 30 ans, 165 cm, 60 kg', 1320.25, (await calc('metabolismeBase', { sexe: 'femme', age: 30, tailleCm: 165, poidsKg: 60, masseGrassePct: null })).kcal);
  verifier('Katch-McArdle, 75 kg à 18 %', 1698.4, (await calc('metabolismeBase', { ...H, masseGrassePct: 18 })).kcal);
  verifier('Séance MET 6, 75 kg, 60 min', 375, await calc('depenseNetteSeance', { met: 6, poidsKg: 75, dureeMin: 60 }));
  verifier('Séance MET 1 (repos), 75 kg, 60 min', 0, await calc('depenseNetteSeance', { met: 1, poidsKg: 75, dureeMin: 60 }));
  verifier('Séance de durée −30 min', 'La durée doit être supérieure à 0 minute.', await calc('depenseNetteSeance', { met: 6, poidsKg: 75, dureeMin: -30 }));
  let j = await calc('calculerJour', { profil: profilH, age: 30, poidsKg: 75 });
  verifier('Homme ci-dessus, facteur 1,4 : dépense', 2422, j.depenseKcal);
  verifier('... écart −10 % : cible', 2179.8, j.cible.kcal);
  verifier('... rythme théorique (kg/semaine)', -0.2202, j.kgParSemaine, 0.0001);
  verifier('... macros P / G / L (g)', [135, 241.2, 75], [j.macros.protG, Number(j.macros.glucG.toFixed(3)), j.macros.lipG]);
  j = await calc('calculerJour', { profil: profilH, age: 30, poidsKg: 75, seances: [{ met: 6, dureeMin: 60 }] });
  verifier('... avec la séance MET 6, 60 min : dépense', 2797, j.depenseKcal);
  verifier('... avec la séance : cible', 2517.3, j.cible.kcal);
  j = await calc('calculerJour', { profil: { ...profilH, facteurActivite: 1.2, ecartPct: -20 }, age: 30, poidsKg: 75 });
  verifier('Facteur 1,2 et écart −20 % : cible brute', 1660.8, j.cible.brute);
  verifier('... cible relevée au métabolisme de base', 1730, j.cible.kcal);
  verifier('... écart réel (%)', -16.667, j.cible.ecartReelPct);
  let m = await calc('calculerMacros', { cibleKcal: 1607.75, poidsKg: 110, protGKg: 2.2, lipGKg: 1 });
  verifier('Macros trop hautes (1 607,75 kcal, 110 kg, P 2,2, L 1,0)', ['ajuste', 1.854, 0.8, 0], [m.statut, Number(m.protGKg.toFixed(3)), m.lipGKg, Number(m.glucG.toFixed(3))]);
  m = await calc('calculerMacros', { cibleKcal: 2007.75, poidsKg: 150, protGKg: 1.6, lipGKg: 0.8 });
  verifier('Planchers au-dessus de la cible (2 007,75 kcal, 150 kg)', ['impossible', 32.25], [m.statut, Number(m.depassementKcal.toFixed(3))]);

  /* ---------- 1 bis. Projection vers le poids visé ----------
     Attendus tirés de la solution exacte, sans simulation : jours = ln(B0 / B1) × 7700 / (k × écart × facteur),
     B0 et B1 = métabolisme de base au départ et à l'arrivée, k = 10 (Mifflin) ou 5,4 (Katch, 21,6 × 1/4). */
  const versPoids = { ...profilH, objectif: 'perte', poidsCibleKg: 70, ecartPct: -15 };
  const jours = async (profil, biais = 1) => (await calc('projeterPoids', { profil, age: 30, poidsKg: 75, biais })).jours;
  verifier('75 → 70 kg à −15 %, facteur 1,4 (jours)', 108, await jours(versPoids));
  verifier('... si la dépense réelle est 10 % plus basse', 323, await jours(versPoids, 0.9));
  verifier('... si elle est 10 % plus haute', 65, await jours(versPoids, 1.1));
  verifier('... à −10 % avec une dépense 10 % plus basse : jamais', null, await jours({ ...versPoids, ecartPct: -10 }, 0.9));
  verifier('75 → 78 kg à +10 % (jours)', 95, await jours({ ...versPoids, objectif: 'prise', poidsCibleKg: 78, ecartPct: 10 }));
  verifier('75 → 70 kg, facteur 1,2 à −20 %, plancher actif (jours)', 113, await jours({ ...versPoids, facteurActivite: 1.2, ecartPct: -20 }));
  const katch = await calc('projeterPoids', { profil: { ...versPoids, masseGrassePct: 18 }, age: 30, poidsKg: 75 });
  verifier('75 kg à 18 % → 70 kg : jours, masse grasse finale (%)', [109, 13.93], [katch.jours, Number(katch.masseGrasseFinalePct.toFixed(2))]);
  const delai = (jours, profil = versPoids) => calc('ecartPourDelai', { profil, age: 30, poidsKg: 75, jours });
  let d = await delai(200);
  verifier('75 → 70 kg en 200 jours : écart le plus doux', [true, -9, 180], [d.possible, d.ecartPct, d.jours]);
  d = await delai(30);
  verifier('... en 30 jours : impossible, au plus vite, poids à la date', [false, -20, 81, 73.12], [d.possible, d.ecartPct, d.jours, Number(d.poidsADate.toFixed(2))]);
  d = await delai(30, { ...versPoids, facteurActivite: 1.2 });
  verifier('... facteur 1,2 : pas plus de −17 %, le plancher bloque ensuite', [-17, 113], [d.ecartPct, d.jours]);
  const vise = (objectif, poidsCibleKg) => calc('erreurPoidsCible', { objectif, poidsCibleKg, poidsKg: 75, tailleCm: 180 });
  verifier('Perte avec poids visé de 80 kg (actuel 75)', 'Pour une perte, vise moins que ton poids actuel (75 kg).', await vise('perte', 80));
  verifier('Prise avec poids visé de 70 kg (actuel 75)', 'Pour une prise, vise plus que ton poids actuel (75 kg).', await vise('prise', 70));
  verifier('Perte jusqu\'à 55 kg pour 180 cm', "Trop bas pour ta taille : l'IMC passerait sous 18,5, seuil de maigreur. Minimum : 60 kg.", await vise('perte', 55));
  verifier('Poids visé de −5 kg', 'Le poids visé doit dépasser 0 kg.', await vise('perte', -5));

  /* ---------- 2. Saisies refusées ---------- */
  const msg = (champ, v) => p.evaluate(([c, v]) => validerFormulaire({ [c]: v }).erreurs[c] || 'accepté', [champ, v]);
  verifier('Poids « 0 »', 'Le poids doit dépasser 0 kg.', await msg('poidsKg', '0'));
  verifier('Poids « -72 »', 'Le poids doit dépasser 0 kg.', await msg('poidsKg', '-72'));
  verifier('Poids « abc »', 'Le poids doit être un nombre, par exemple 72,5.', await msg('poidsKg', 'abc'));
  verifier('Poids « 72,5 »', 'accepté', await msg('poidsKg', '72,5'));
  verifier('Taille « 1,80 »', 'La taille se saisit en centimètres : 180 pour 1,8 m.', await msg('tailleCm', '1,80'));
  verifier('Âge « 16 »', "L'application est prévue pour les adultes : 18 ans au minimum.", await msg('age', '16'));
  verifier('Masse grasse « 75 »', 'La masse grasse doit être entre 3 et 60 %.', await msg('masseGrassePct', '75'));
  verifier('Masse grasse vide', 'accepté', await msg('masseGrassePct', ''));

  /* ---------- 3. Parcours complet à l'écran ---------- */
  verifier('Premier lancement : écran affiché', 'Ton profil', await p.textContent('main > section:not([hidden]) h1'));
  await p.click('button[type=submit]');
  verifier('Formulaire vide envoyé : nombre de messages', 5, await p.locator('.erreur:not(:empty)').count());
  verifier('... rien n\'est enregistré', null, await stocke(p));
  if (captures) await p.screenshot({ path: captures + '/1-erreurs.png', fullPage: true });
  await remplir(p, { sexe: 'homme', age: '30', taille: '180', poids: '75', activite: 1.4 });
  verifier('Profil homme valide : cible affichée (maintien)', '2 422', await texte(p, 'cible-kcal'));
  verifier('Maintien : curseur d\'écart masqué', false, await p.isVisible('#ecart'));
  await p.check('input[name=objectif][value=perte]');
  verifier('Choix « Perte de graisse » : écart, protéines, cible', ['−15 %', '2 g/kg', '2 059'], [court(await texte(p, 'ecart-valeur')), court(await texte(p, 'prot-valeur')), court(await texte(p, 'cible-kcal'))]);
  await regler(p, 'ecart', -10);
  verifier('Curseur à −10 % : cible affichée', '2 180', await texte(p, 'cible-kcal'));
  await p.click('[data-pour=ecart][data-pas="-1"]');
  verifier('Bouton « − » : écart affiché', '−11 %', await texte(p, 'ecart-valeur'));
  await regler(p, 'ecart', -50);
  verifier('Écart −50 % forcé : valeur retenue', '−20 %', await texte(p, 'ecart-valeur'));
  await regler(p, 'ecart', -10);
  if (captures) { await p.screenshot({ path: captures + '/2-estimation.png', fullPage: true }); }
  await p.reload();
  verifier('Rechargement : cible conservée', '2 180', await texte(p, 'cible-kcal'));

  await p.click('[data-ecran=profil]');
  await p.fill('#tailleCm', '181'); await p.click('button[type=submit]');
  verifier('Taille modifiée, poids identique : nombre de pesées', 1, (await stocke(p)).pesees.length);
  await p.click('[data-ecran=profil]');
  await p.fill('#tailleCm', '180'); await p.fill('#masseGrassePct', '18'); await p.click('button[type=submit]');
  verifier('Masse grasse 18 % : formule affichée', 'Formule de Katch-McArdle, car la masse grasse est renseignée (18 %).', await p.textContent('#etapes li:first-child p'));

  /* ---------- 4. Export et import ---------- */
  await p.click('[data-ecran=donnees]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#exporter')]);
  const sauvegarde = fs.readFileSync(await dl.path(), 'utf8');
  if (captures) { await p.screenshot({ path: captures + '/3-donnees.png', fullPage: true }); }
  const avant = await stocke(p);
  verifier('Export : contient le profil et la pesée enregistrés', [avant.profils, avant.pesees], [JSON.parse(sauvegarde).profils, JSON.parse(sauvegarde).pesees]);
  const importer = async (page, contenu) => {
    await page.click('[data-ecran=donnees]');
    await page.setInputFiles('#fichier-import', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(contenu) });
    await page.waitForFunction(() => !document.getElementById('import-erreur').hidden || !document.getElementById('import-confirmation').hidden);
  };
  await importer(p, '{ cassé');
  verifier('Import d\'un fichier illisible', "Import refusé. Ce fichier n'est pas un JSON lisible. Tes données actuelles sont intactes.", await texte(p, 'import-erreur'));
  const negatif = JSON.parse(sauvegarde); negatif.pesees[0].poidsKg = -5;
  await importer(p, JSON.stringify(negatif));
  verifier('Import avec un poids de −5 kg : refusé, cause citée', true, court(await texte(p, 'import-erreur')).includes('Le poids doit dépasser 0 kg.'));
  await importer(p, JSON.stringify({ ...JSON.parse(sauvegarde), version: 99 }));
  verifier('Import d\'une version future : refusé', true, (await texte(p, 'import-erreur')).includes('version plus récente'));
  verifier('... données actuelles inchangées', avant, await stocke(p));
  const p2 = await ouvrir();
  await importer(p2, sauvegarde);
  if (captures) await p2.screenshot({ path: captures + '/4-import.png', fullPage: true });
  await p2.click('#import-valider');
  verifier('Import valide sur un autre appareil : données identiques', avant, await stocke(p2));

  /* ---------- 5. Dates : historique et vieillissement ---------- */
  const p3 = await ouvrir({}, (x) => x.clock.install({ time: new Date(2026, 0, 10, 23, 30) }));
  await remplir(p3, { sexe: 'femme', age: '40', taille: '165', poids: '60', activite: 1.3 });
  verifier('Enregistrement à 23 h 30 : date de la pesée', '2026-01-10', (await stocke(p3)).pesees[0].date);
  await p3.clock.setFixedTime(new Date(2026, 1, 1, 9)); await p3.reload();
  await p3.check('input[name=objectif][value=perte]');
  verifier('Objectif changé le 1er février : versions du profil', [['2026-01-10', 'maintien', 0], ['2026-02-01', 'perte', -15]], (await stocke(p3)).profils.map((x) => [x.depuis, x.objectif, x.ecartPct]));
  await p3.clock.setFixedTime(new Date(2027, 0, 10, 9)); await p3.reload();
  await p3.click('[data-ecran=profil]');
  verifier('Un an plus tard : âge affiché', '41', await p3.inputValue('#age'));

  /* ---------- 5 bis. Objectif à l'écran, date figée au 22 décembre 2026 ---------- */
  const V1 = { application: 'suivi', version: 1, profils: [{ ecartPct: -15, protGKg: 1.8, lipGKg: 1, sexe: 'homme', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, age: 30, ageSaisiLe: '2026-12-22', depuis: '2026-12-22' }], pesees: [{ date: '2026-12-22', poidsKg: 75 }], aliments: [], journal: [], seances: [], calibrages: [], reglages: { dernierExport: null } };
  const p6 = await ouvrir({}, async (x) => {
    await x.clock.setFixedTime(new Date(2026, 11, 22, 10));
    await x.addInitScript((v1) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', v1); }, JSON.stringify(V1));
  });
  const saisir = async (id, v) => { await p6.fill('#' + id, v); await p6.dispatchEvent('#' + id, 'change'); };
  verifier('Données de la 1re version du lot 1 : reprises sans perte', ['2 059', 'Perte de graisse : indique ton poids visé plus bas', false], [court(await texte(p6, 'cible-kcal')), court(await texte(p6, 'cible-but')), await p6.isVisible('#alerte')]);
  await saisir('poidsCibleKg', '80');
  verifier('Poids visé incohérent : message, rien d\'enregistré', ['Pour une perte, vise moins que ton poids actuel (75 kg).', true], [court(await texte(p6, 'err-poidsCibleKg')), (await stocke(p6)).profils[0].poidsCibleKg == null]);
  await saisir('poidsCibleKg', '70');
  verifier('Poids visé 70 kg à −15 % : arrivée', '70 kg vers le 9 avril 2027, dans 15 semaines', await texte(p6, 'projection-arrivee'));
  verifier('... premier et dernier repères de la frise', ['75', '70'], [await p6.textContent('#frise li:first-child strong'), await p6.textContent('#frise li:last-child strong')]);
  if (captures) await p6.screenshot({ path: captures + '/6-objectif.png', fullPage: true });
  await saisir('dateCible', '2027-07-10');
  verifier('Date souhaitée au 10 juillet 2027 (200 jours) : écart réglé seul', '−9 %', await texte(p6, 'ecart-valeur'));
  await saisir('dateCible', '2027-01-21');
  verifier('Date trop proche (30 jours)', "Le 21 janvier 2027 est trop proche. Dans les limites de l'application, compte au plus tôt le 13 mars 2027. À la date souhaitée, tu serais vers 73,1 kg. L'écart est réglé au plus rapide.", await texte(p6, 'avis-date-texte'));
  if (captures) await p6.screenshot({ path: captures + '/7-date-impossible.png', fullPage: true });
  await saisir('dateCible', '2026-12-01');
  verifier('Date passée', 'Choisis une date à venir.', await texte(p6, 'err-dateCible'));
  await regler(p6, 'ecart', -10);
  await p6.click('#caler-date');
  verifier('Bouton « Régler l\'écart » après un curseur déplacé', '−20 %', await texte(p6, 'ecart-valeur'));
  await p6.check('input[name=objectif][value=prise]');
  verifier('Passage à « Prise de muscle » : écart, poids visé vidé', ['+10 %', ''], [court(await texte(p6, 'ecart-valeur')), await p6.inputValue('#poidsCibleKg')]);
  await p6.check('input[name=objectif][value=perte]');
  verifier('Retour à « Perte » : réglages retrouvés', ['−20 %', '70', '2027-01-21'], [court(await texte(p6, 'ecart-valeur')), await p6.inputValue('#poidsCibleKg'), await p6.inputValue('#dateCible')]);
  await p6.reload();
  verifier('Rechargement : objectif conservé', ['70', '2027-01-21'], [await p6.inputValue('#poidsCibleKg'), await p6.inputValue('#dateCible')]);
  await p6.click('[data-ecran=profil]'); await p6.fill('#poidsKg', '69,8'); await p6.click('button[type=submit]');
  verifier('Poids passé à 69,8 kg : objectif atteint', 'Perte de graisse : 70 kg atteints', await texte(p6, 'cible-but'));
  await importer(p6, JSON.stringify(V1)); await p6.click('#import-valider');
  verifier('Import d\'une sauvegarde de la 1re version', [2, 'perte', -15], await p6.evaluate(() => [etat.version, etat.profils[0].objectif, etat.profils[0].ecartPct]));

  /* ---------- 6. Stockage défaillant ---------- */
  const p4 = await ouvrir({}, (x) => x.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('bloqué', 'SecurityError'); } })));
  verifier('Stockage bloqué : alerte visible', true, (await texte(p4, 'alerte-texte')).startsWith('Ce navigateur bloque le stockage') && await p4.isVisible('#alerte'));
  await remplir(p4, { sexe: 'homme', age: '30', taille: '180', poids: '75', activite: 1.4 });
  verifier('... le calcul marche quand même', '2 422', await texte(p4, 'cible-kcal'));
  const p5 = await ouvrir({}, (x) => x.addInitScript(() => { if (!localStorage.getItem('suivi.illisible')) localStorage.setItem('suivi.etat', '{"application":'); }));
  verifier('Données corrompues : message', 'Les données enregistrées sont illisibles. Contenu tronqué ou modifié. Une copie est mise de côté.', await texte(p5, 'alerte-texte'));
  verifier('Données corrompues : copie mise de côté', '{"application":', await p5.evaluate(() => localStorage.getItem('suivi.illisible')));

  /* ---------- 7. Affichage ---------- */
  for (const [largeur, theme] of [[320, 'light'], [360, 'light'], [390, 'dark'], [720, 'light']]) {
    const x = await ouvrir({ viewport: { width: largeur, height: 844 }, colorScheme: theme });
    await remplir(x, { sexe: 'homme', age: '30', taille: '180', poids: '75', activite: 1.2 });
    await x.check('input[name=objectif][value=perte]');
    await x.fill('#poidsCibleKg', '62,5'); await x.dispatchEvent('#poidsCibleKg', 'change');
    await regler(x, 'ecart', -20);
    const debords = [];
    for (const e of ['estimation', 'profil', 'donnees']) {
      await x.click(`[data-ecran=${e}]`);
      debords.push(await x.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)
        + [...document.querySelectorAll('.choix span, .frise li, .frise strong, .macros dd, .legendes dd, .onglets button, .bouton')].filter((e) => e.scrollWidth > e.clientWidth && e.clientWidth > 0).length));
      if (captures) { await x.screenshot({ path: `${captures}/5-${e}-${largeur}-${theme}.png`, fullPage: true }); }
    }
    verifier(`Largeur ${largeur} px : débordements de page et de textes (3 écrans)`, [0, 0, 0], debords);
    if (largeur === 390) verifier('Facteur 1,2 et −20 % : avis de plancher affiché', 'Plancher atteint : −20 % donnerait 1 661 kcal, sous ton métabolisme de base. La cible est relevée à 1 730 kcal, soit un écart réel de −16,7 %.', await texte(x, 'avis-plancher'));
    p.erreurs.push(...x.erreurs);
  }
  verifier('Erreurs JavaScript sur tous les parcours', [], [p, p2, p3, p4, p5, p6].flatMap((x) => x.erreurs));

  console.log('| N° | Entrée | Attendu | Obtenu | État |\n|---|---|---|---|---|\n' + lignes.join('\n'));
  console.log(`\n${lignes.length - echecs} tests réussis sur ${lignes.length}.`);
  await navigateur.close();
  process.exit(echecs ? 1 : 0);
})();
