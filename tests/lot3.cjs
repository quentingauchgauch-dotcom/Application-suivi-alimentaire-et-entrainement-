/* Tests du lot 3 : musculation, course et trail, import CSV. Lancer : node tests/lot3.cjs */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const AUJOURDHUI = new Date(2026, 11, 22, 18); /* un mardi */
const ETAT = {
  application: 'suivi', version: 2,
  profils: [{ depuis: '2026-12-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-12-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 }],
  pesees: [{ date: '2026-12-01', poidsKg: 75 }], aliments: [], journal: [], seances: [], calibrages: [], reglages: { dernierExport: null, vueSeances: 'jour' }
};
const copie = (x) => JSON.parse(JSON.stringify(x));

(async () => {
  const navigateur = await chromium.launch();
  const ouvrir = (options = {}) => ouvrirPage(navigateur, { partie: 'journal',
    captures, contexte: options.contexte,
    avant: async (p) => {
      await p.clock.setFixedTime(AUJOURDHUI);
      await p.addInitScript((e) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', e); }, JSON.stringify(options.etat || ETAT));
    }
  });
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const partie = async (p, nom) => { await p.click(`[data-partie=${nom}]`); if (nom === 'seances') await p.evaluate(() => { document.getElementById('historique').open = true; }); };
  const boutons = async (p) => (await p.locator('#seances-contenu .actions .bouton:first-child').allTextContents()).map(court);
  const TABLEAU = '#seances-contenu [data-ouvre=tableau]';
  const exo = (n) => `#muscu-exercices .exo:nth-child(${n})`;
  const serie = async (p, n, rang, reps, charge) => { await p.fill(`${exo(n)} .exo-series .serie:nth-child(${rang}) .reps`, reps); await p.fill(`${exo(n)} .exo-series .serie:nth-child(${rang}) .charge`, charge); };
  const enregistrer = (p, nom) => p.click(`#form-${nom} button[type=submit]`);
  const bilan = async (p, id, rang) => court(await p.textContent(`#${id} div:nth-child(${rang}) dd`));

  /* ---------- 1. Calculs, attendus posés à la main ---------- */
  let p = await ouvrir();
  const f = (expression, arg) => p.evaluate(expression, arg);
  const course = (distanceKm, dureeMin, deniveleM = null) => f((c) => metSeance({ type: 'course', met: null, dureeMin: c.dureeMin, course: c }), { distanceKm, dureeMin, deniveleM });
  verifier('Musculation classique, 60 min, 75 kg : (3,5 − 1) × 75 × 1', 187.5, await f(() => depenseNetteSeance({ met: metSeance({ type: 'muscu', met: null, intensite: 'classique' }), poidsKg: 75, dureeMin: 60 })));
  verifier('Course à 12,9 km/h : valeur de la table', 12, await course(12.9, 60));
  verifier('Course à 10 km/h : 9,3 + 1,7 × 0,1 / 1,4', 9.4214, await course(10, 60), 0.0001);
  verifier('Course à 3,3 km/h, sous la table : 1 + 5,5 ÷ 2', 3.75, await course(3.3, 60));
  verifier('Course à 20 km/h, au-dessus de la table : 1 + 13,8 × 20 ÷ 16,1', 18.1429, await course(20, 60), 0.0001);
  verifier('10 km/h avec 200 m D+ : + 0,9 × 200 ÷ 60 ÷ 3,5', 10.2786, await course(10, 60, 200), 0.0001);
  verifier('Coût de 200 m D+ pour 75 kg, à 60 ou 90 min : identique, 64,3 kcal', [64.3, 64.3], [((await course(10, 60, 200)) - (await course(10, 60))) * 75, ((await course(10, 90, 200)) - (await course(10, 90))) * 75 * 1.5].map((x) => Number(x.toFixed(1))));
  verifier('MET fourni par un fichier : prioritaire', 7, await f(() => metSeance({ type: 'muscu', met: 7, intensite: 'classique' })));
  verifier('Volume : 10 × 60 + 8 × 62,5 + 8 au poids du corps', 1100, await f(() => volumeKg([{ reps: 10, chargeKg: 60 }, { reps: 8, chargeKg: 62.5 }, { reps: 8, chargeKg: 0 }])));
  verifier('Allure : 10 km en 52:30', '5:15 /km', await f(() => allure(52.5, 10)));
  verifier('Allure : 59,99 s arrondies sans afficher « 4:60 »', '5:00 /km', await f(() => allure(4.9999, 1)));
  verifier('Durée 1 h 5 min 30 s', ['1:05:30', '1 h 05'], await f(() => [chrono(3930), heures(65)]));

  /* ---------- 2. Musculation à l'écran ---------- */
  await partie(p, 'seances');
  verifier('Écran vide', ['Cette semaine', 'Aujourd\'hui', 'Aucune séance.', true], [await texte(p, 'seances-semaine'), await texte(p, 'seances-tete'), await texte(p, 'seances-contenu'), await p.isVisible('#seances-vide')]);
  if (captures) await p.screenshot({ path: captures + '/30-seances-vide.png' });
  await p.click('#nouvelle-muscu');
  await p.fill('#muscu-nom', 'Haut du corps');
  await p.fill(`${exo(1)} .exo-nom`, 'developpe couche');
  await serie(p, 1, 1, '10', '60');
  await p.click(`${exo(1)} [data-action=ajouter-serie]`);
  verifier('Nouvelle série : reprend la précédente', ['10', '60'], [await p.inputValue(`${exo(1)} .serie:nth-child(2) .reps`), await p.inputValue(`${exo(1)} .exo-series .serie:nth-child(2) .charge`)]);
  await serie(p, 1, 2, '8', '62,5');
  await p.press(`${exo(1)} .exo-series .serie:nth-child(2) .charge`, 'Enter');
  verifier('Touche Entrée : la séance ne s\'enregistre pas', [true, 0], [await p.isVisible('#fen-muscu'), (await etatDe(p)).seances.length]);
  await p.reload();
  await partie(p, 'seances');
  verifier('Application fermée en pleine séance : saisie retrouvée', 'Haut du corpsÀ validerDeveloppe couche', (await texte(p, 'seances-contenu')).slice(0, 38));
  await p.click('#nouvelle-muscu');
  verifier('... avec ses séries', ['Haut du corps', '62,5'], [await p.inputValue('#muscu-nom'), await p.inputValue(`${exo(1)} .exo-series .serie:nth-child(2) .charge`)]);
  await p.click('#muscu-ajouter'); await p.fill('#bibliotheque-mot', 'tractions'); await p.click('#bibliotheque-liste label'); await p.click('#bibliotheque-valider');
  await serie(p, 2, 1, '8', '');
  await enregistrer(p, 'muscu');
  verifier('Durée oubliée', 'La durée est à renseigner.', await texte(p, 'err-muscu-duree'));
  await p.fill('#muscu-duree', '-60'); await enregistrer(p, 'muscu');
  verifier('Durée −60', 'La durée doit dépasser 0 min.', await texte(p, 'err-muscu-duree'));
  await p.fill('#muscu-duree', '60');
  verifier('Bilan en direct', ['3 séries', '1 100 kg', '≈ 188 kcal'], [await texte(p, 'muscu-avance'), await bilan(p, 'muscu-bilan', 1), await bilan(p, 'muscu-bilan', 2)]);
  await serie(p, 1, 1, '-10', '60'); await enregistrer(p, 'muscu');
  verifier('−10 répétitions', 'Série 1 : Le nombre de répétitions doit dépasser 0.', court(await p.textContent(`${exo(1)} .erreur`)));
  await serie(p, 1, 1, '10', '-60'); await enregistrer(p, 'muscu');
  verifier('Charge −60 kg', 'Série 1 : La charge ne peut pas être négative.', court(await p.textContent(`${exo(1)} .erreur`)));
  await serie(p, 1, 1, '10', '60');
  await p.fill('#muscu-date', '2026-12-24'); await enregistrer(p, 'muscu');
  verifier('Date à venir', 'Cette date est à venir : une séance se note une fois faite.', await texte(p, 'err-muscu-date'));
  await p.fill('#muscu-date', '2026-12-22');
  if (captures) await p.screenshot({ path: captures + '/31-muscu.png' });
  if (captures) { await p.evaluate(() => { document.getElementById('fen-muscu').scrollTop = 9999; }); await p.screenshot({ path: captures + '/32-muscu-bas.png' }); }
  await enregistrer(p, 'muscu');
  verifier('Séance enregistrée, brouillon effacé, orthographe unifiée', [1, 'Développé couché', null], await f(() => { const e = JSON.parse(localStorage.getItem('suivi.etat')); return [e.seances.length, e.seances[0].exercices[0].nom, localStorage.getItem('suivi.brouillon')]; }));
  await p.click('#seances-vue label:nth-child(2)');
  verifier('Semaine', '1 séance faite1 h · ≈ 188 kcal · 1 100 kg', await texte(p, 'seances-tete'));
  await p.click('#seances-vue label:nth-child(1)');

  await partie(p, 'journal');
  verifier('Journal : cible 2 422 + 187,5', ['2 610', '0 / 2 610 kcal · séances +188'], [await texte(p, 'reste-kcal'), await texte(p, 'reste-detail')]);
  await p.click('#jour-avant');
  verifier('Hier : cible sans séance', '2 422', await texte(p, 'reste-kcal'));
  await partie(p, 'reglages');
  verifier('Estimation : cible sans séance inchangée, détail affiché', ['2 422', true], [await texte(p, 'cible-kcal'), (await texte(p, 'etapes')).includes('Haut du corps : (3,5 MET − 1) × 75 kg × 1 h')]);

  await partie(p, 'seances');
  await p.click('#nouvelle-muscu');
  await p.selectOption('#muscu-modele', { index: 1 });
  verifier('Partir d\'une séance passée : exercices repris, durée à remplir', ['Développé couché', 'Tractions', ''], [await p.inputValue(`${exo(1)} .exo-nom`), await p.inputValue(`${exo(2)} .exo-nom`), await p.inputValue('#muscu-duree')]);
  verifier('Rappel de la dernière performance', 'Mar. 22 déc. : 10 × 60 kg, 8 × 62,5 kg', court(await p.textContent(`${exo(1)} .exo-avant`)));
  await p.click('#muscu-fermer');
  verifier('Préremplir sans rien taper ne crée pas de brouillon', null, await f(() => localStorage.getItem('suivi.brouillon')));
  await p.click('#nouvelle-muscu'); await p.fill('#muscu-nom', 'Essai'); await p.click('#muscu-fermer');
  await p.click('#nouvelle-muscu'); await p.click('#muscu-vider');
  verifier('Repartir de zéro', ['', null], [await p.inputValue(`${exo(1)} .exo-nom`), await f(() => localStorage.getItem('suivi.brouillon'))]);
  await p.click('#muscu-fermer');

  await p.click('#seances-liste button');
  await p.click('#form-muscu label:has(input[value=lourde])'); await enregistrer(p, 'muscu');
  verifier('Intensité passée à « Lourde » : (5 − 1) × 75', '+300 kcal', court(await p.textContent('#seances-liste button span')));
  await p.click('#seances-liste button'); await p.click('#muscu-supprimer');
  verifier('Suppression', 0, (await etatDe(p)).seances.length);
  if (!captures) { await p.click('#annonce button'); verifier('« Annuler » rétablit la séance', 1, (await etatDe(p)).seances.length); }

  /* ---------- 3. Course à l'écran ---------- */
  const c = await ouvrir();
  const remplir = async (v) => { for (const [k, x] of Object.entries(v)) await c.fill('#course-' + k, x); };
  await partie(c, 'seances'); await c.click('#nouvelle-course');
  await enregistrer(c, 'course');
  verifier('Course vide', ['Donne un nom à la séance.', 'La distance est à renseigner.', 'La durée est à renseigner.'], [await texte(c, 'err-course-nom'), await texte(c, 'err-course-distance'), await texte(c, 'err-course-duree')]);
  await remplir({ nom: 'Tour du lac', distance: '-5', m: '-30' }); await enregistrer(c, 'course');
  verifier('Distance −5, durée −30', ['La distance doit dépasser 0 km.', 'La durée ne peut pas être négative.'], [await texte(c, 'err-course-distance'), await texte(c, 'err-course-duree')]);
  await remplir({ distance: '10', m: '15' }); await enregistrer(c, 'course');
  verifier('10 km en 15 min', 'Cela ferait 40 km/h. Vérifie la distance et la durée.', await texte(c, 'err-course-distance'));
  await remplir({ m: '60', denivele: '-20' }); await enregistrer(c, 'course');
  verifier('Dénivelé −20', 'Le dénivelé ne peut pas être négatif.', await texte(c, 'err-course-denivele'));
  await remplir({ denivele: '9000' }); await enregistrer(c, 'course');
  verifier('9 000 m D+ sur 10 km', 'Cela ferait 900 m de montée par km. Vérifie la distance et le dénivelé.', await texte(c, 'err-course-denivele'));
  await remplir({ m: '61', s: '75', denivele: '' }); await enregistrer(c, 'course');
  verifier('75 secondes', 'Les secondes vont de 0 à 59.', await texte(c, 'err-course-duree'));
  await remplir({ m: '60', s: '', denivele: '200' });
  verifier('10 km en 1 h, 200 m D+ : (10,28 − 1) × 75', ['6:00 /km', '≈ 696 kcal'], [await bilan(c, 'course-bilan', 1), await bilan(c, 'course-bilan', 2)]);
  verifier('... les messages d\'erreur corrigés disparaissent', ['', '', ''], [await texte(c, 'err-course-distance'), await texte(c, 'err-course-denivele'), await texte(c, 'err-course-duree')]);
  if (captures) await c.screenshot({ path: captures + '/33-course.png' });
  await enregistrer(c, 'course');
  verifier('Liste', 'Tour du lac+696 kcalMar. 22 déc. · 10 km · 1:00:00 · 6:00 /km · 200 m D+', court(await c.textContent('#seances-liste button')));
  await c.click('#seances-liste button');
  verifier('Réouverture : 1 h 00', ['1', '0', ''], [await c.inputValue('#course-h'), await c.inputValue('#course-m'), await c.inputValue('#course-s')]);
  await c.click('#fen-course [data-fermer]');
  await partie(c, 'journal');
  verifier('Journal du jour : séance listée', 'Séances+696 kcal', court(await c.textContent('#journal-seances .tete-bloc')));
  if (captures) await c.screenshot({ path: captures + '/34-journal-seance.png', fullPage: true });

  /* Déficit : l'écart s'applique aussi à la dépense de la séance */
  const enPerte = copie(ETAT); Object.assign(enPerte.profils[0], { objectif: 'perte', ecartPct: -15 });
  enPerte.seances.push({ id: 'a', date: '2026-12-22', type: 'muscu', nom: '', dureeMin: 60, met: null, intensite: 'classique', exercices: [] });
  const d = await ouvrir({ etat: enPerte });
  verifier('Perte à −15 % : (2 422 + 187,5) × 0,85, dont 159 pour la séance', '0 / 2 218 kcal · séances +159', await texte(d, 'reste-detail'));

  /* ---------- 4. Import CSV ---------- */
  await partie(c, 'reglages'); await c.click('[data-ecran=donnees]');
  const importer = async (contenu) => { await c.setInputFiles('#fichier-csv', { name: 's.csv', mimeType: 'text/csv', buffer: Buffer.isBuffer(contenu) ? contenu : Buffer.from(contenu) }); await c.waitForSelector('#csv-erreur:not([hidden]), #csv-confirmation:not([hidden])'); };
  const ENTETE = 'date;type;seance;exercice;serie;reps;charge_kg;distance_km;denivele_m;duree_min;met\n';
  await importer(await c.evaluate(() => MODELE_CSV));
  verifier('Modèle non modifié', 'Import refusé, rien n\'a été ajouté.Ce fichier ne contient que les lignes « Exemple » du modèle.', await texte(c, 'csv-erreur'));
  await importer(ENTETE + '2026-12-10;muscu;Jambes;Squat;1;-5;100;;;60;\n32/12/2026;muscu;Jambes;Squat;1;5;100;;;60;\n2026-12-11;velo;;;;;;20;;60;\n2026-12-12;course;;;;;;10;;;\n');
  verifier('4 lignes fautives : chacune citée, rien d\'importé', ['Import refusé, rien n\'a été ajouté.', 'Ligne 2 : Le nombre de répétitions doit dépasser 0.', 'Ligne 3 : date « 32/12/2026 » refusée. Cette date est incomplète.', 'Ligne 4 : type « velo » inconnu, écris muscu, course, trail ou randonnée.', 'Ligne 5 : La durée est à renseigner.'],
    (await c.locator('#csv-erreur p').allTextContents()).map(court));
  verifier('... séances inchangées', 1, (await etatDe(c)).seances.length);
  await importer('nom;kcal\nriz;155\n');
  verifier('Autre fichier CSV', 'Import refusé, rien n\'a été ajouté.Colonnes absentes de la première ligne : date, type, duree_min. Pars du modèle.', await texte(c, 'csv-erreur'));
  const bon = ENTETE + '10/12/2026;musculation;Épaules;Développé militaire;1;10;40;;;50;\r\n10/12/2026;musculation;Épaules;Développé militaire;2;8;42,5;;;;\r\n10/12/2026;musculation;Épaules;Dips;1;12;;;;;\r\n2026-12-13;trail;"Sortie ; boue";;;;;12.4;350;82,5;\r\n';
  await importer(Buffer.from(bon, 'latin1'));
  verifier('Fichier d\'un Excel français (Windows-1252, JJ/MM/AAAA)', '2 nouvelles séances : 1 de musculation et 1 trail, du 10 décembre 2026 au 13 décembre 2026.', await texte(c, 'csv-resume'));
  if (captures) await c.screenshot({ path: captures + '/35-csv.png', fullPage: true });
  await c.click('#csv-valider');
  const { seances } = await etatDe(c);
  verifier('Séries regroupées, accents et virgules lus', ['Épaules', 50, [['Développé militaire', [[10, 40], [8, 42.5]]], ['Dips', [[12, 0]]]]], [seances[1].nom, seances[1].dureeMin, seances[1].exercices.map((x) => [x.nom, x.series.map((s) => [s.reps, s.chargeKg])])]);
  verifier('Course importée, « ; » entre guillemets', ['Sortie ; boue', 12.4, 350, 82.5], [seances[2].nom, seances[2].course.distanceKm, seances[2].course.deniveleM, seances[2].dureeMin]);
  await importer(bon);
  verifier('Même fichier une seconde fois', 'Import refusé, rien n\'a été ajouté.Toutes les séances de ce fichier sont déjà notées.', await texte(c, 'csv-erreur'));

  /* ---------- 5. Programme de la semaine (exemple inventé) ---------- */
  const lireLigne = (ligne) => f((l) => { const x = lireExercice(l); return [x.nom, x.series, x.repsTexte, x.chargeKg, x.note]; }, ligne);
  verifier('« Squat : 80 kg »', ['Squat', null, '', 80, ''], await lireLigne('Squat : 80 kg'));
  verifier('« Tractions : 5 x 5 PDC »', ['Tractions', 5, '5', 0, ''], await lireLigne('Tractions : 5 x 5 PDC'));
  verifier('« Dips : 3 × 8-12 à 10 kg »', ['Dips', 3, '8-12', 10, ''], await lireLigne('Dips : 3 × 8-12 à 10 kg'));
  verifier('« Rowing : 3 × 10-12 × 52,5kg »', ['Rowing', 3, '10-12', 52.5, ''], await lireLigne('Rowing : 3 × 10-12 × 52,5kg'));
  verifier('« Presse : 2 x 25 kg » : deux disques', ['Presse', null, '', 50, ''], await lireLigne('Presse : 2 x 25 kg'));
  verifier('« Curl : 14 kg et » (charge oubliée)', ['Curl', null, '', 14, ''], await lireLigne('Curl : 14 kg et '));
  verifier('« Triceps : dégressif »', ['Triceps', null, '', null, 'Dégressif'], await lireLigne('Triceps : dégressif'));
  const jours = (t) => f((x) => { const r = lireProgramme(x); return r.erreurs.length ? r.erreurs : r.seances.map((s) => [s.jour, s.type, s.nom, s.note]); }, t);
  verifier('Jours, types et notes', [[0, 'course', 'EF', 'Facultatif'], [1, 'muscu', 'Dos et EF', ''], [6, 'repos', 'Repos', '']], await jours('Mon programme\nDimanche : Repos\nmardi : Dos et EF ?\nRowing : 50 kg\nLundi : EF (facultatif)'));
  verifier('Exercice avant tout jour', ['Ligne 1 : commence par un jour, par exemple « Mardi : Haut du corps ».'], await jours('Squat : 80 kg'));
  verifier('Charge impossible', ['Ligne 2 : La charge doit être entre 0 et 1 000 kg.'], await jours('Lundi : Jambes\nSquat : 8000 kg'));

  const g = await ouvrir();
  await partie(g, 'seances');
  verifier('Sans programme : rien de prévu', [0, 'Ajouter un programme'], [await g.locator('#seances-contenu .bouton').count(), await texte(g, 'programme-ouvrir')]);
  await g.click('#programme-ouvrir'); await g.click('#form-programme button[type=submit]');
  verifier('Programme vide', 'Ajoute au moins une séance.', await texte(g, 'err-programme-texte'));
  await g.setInputFiles('#programme-fichier', { name: 'p.txt', mimeType: 'text/plain', buffer: Buffer.from('Programme\r\nMardi : Force A\r\nSquat : 3 x 5 à 80 kg, double progression\r\nCrunch : 15 kg\r\nMardi : Footing\r\nMercredi : Repos\r\n') });
  await g.waitForSelector('#programme-apercu .exos');
  if (captures) await g.screenshot({ path: captures + '/37-programme.png' });
  await g.click('#form-programme button[type=submit]');
  verifier('Mardi : deux séances proposées', [['Force A', 'Footing'], ['Commencer', 'Noter la course']], [await g.locator('#seances-contenu h2').allTextContents(), await boutons(g)]);
  if (captures) await g.screenshot({ path: captures + '/38-prevu.png', fullPage: true });
  await g.click(TABLEAU);
  const vise = (n, rang) => g.getAttribute(`${exo(n)} .exo-series .serie:nth-child(${rang}) .reps`, 'placeholder');
  const valeur = (n, rang, champ) => g.inputValue(`${exo(n)} .exo-series .serie:nth-child(${rang}) .${champ}`);
  verifier('Séance prévue : 3 séries à 80 kg, 5 répétitions visées en gris et rien de saisi', ['Force A', 3, '5', '', '80', 'Objectif : 3 × 5 à 80 kg'], [await g.inputValue('#muscu-nom'), await g.locator(`${exo(1)} .exo-series .serie`).count(), await vise(1, 3), await valeur(1, 3, 'reps'), await valeur(1, 3, 'charge'), court(await g.textContent(`${exo(1)} .exo-avant`))]);
  verifier('... répétitions absentes du programme : plage proposée, à partir de 10 pour un crunch', ['10', '15'], [await vise(2, 1), await valeur(2, 1, 'charge')]);
  for (const rang of [1, 2, 3]) await g.click(`${exo(1)} .serie:nth-child(${rang}) .cocher`);
  verifier('✓ remplit les répétitions visées, série par série', ['5', '5', '5'], [await valeur(1, 1, 'reps'), await valeur(1, 2, 'reps'), await valeur(1, 3, 'reps')]);
  await serie(g, 1, 3, '4', '82,5'); await serie(g, 2, 1, '12', '15'); await g.fill('#muscu-duree', '50'); await enregistrer(g, 'muscu');
  verifier('Deux séries prévues sans répétitions : confirmation demandée, rien d\'enregistré', ['2 séries vides. Appuie encore pour les compter comme non faites.', 0], [await texte(g, 'err-muscu'), (await etatDe(g)).seances.length]);
  await enregistrer(g, 'muscu');
  verifier('... second appui : seules les séries faites sont notées', [3, 1], (await etatDe(g)).seances[0].exercices.map((x) => x.series.length));
  verifier('Une fois notée : plus proposée, marquée « Faite »', [['Noter la course'], 'Force AFaite'], [await boutons(g), court(await g.textContent('#seances-contenu .repas:last-child .tete-bloc'))]);
  await g.evaluate(() => ouvrirMuscu(null, lireProgramme(etat.programme.texte).seances[0]));
  verifier('Fois suivante : 4 répétitions sous la plage de 5 à 7, mêmes charges visées', ['5', '82,5', '10'], [await vise(1, 3), await valeur(1, 3, 'charge'), await vise(2, 1)]);
  await g.click('#muscu-fermer');
  await g.clock.setFixedTime(new Date(2026, 11, 29, 18)); await partie(g, 'journal'); await partie(g, 'seances');
  await g.click('#programme-ouvrir'); await g.click('#programme-details summary'); await g.fill('#programme-texte', 'Mardi : Force A\nSquat : 85 kg, double progression'); await g.click('#form-programme button[type=submit]');
  await g.click(TABLEAU);
  verifier('Charge réécrite à 85 kg : elle l\'emporte sur l\'historique', ['85', '6', 3], [await valeur(1, 3, 'charge'), await vise(1, 3), await g.locator(`${exo(1)} .exo-series .serie`).count()]);
  await g.click('#muscu-fermer');
  verifier('Programme conservé et valide à l\'import JSON', 'ok', await g.evaluate(() => { try { verifierEtat(JSON.parse(localStorage.getItem('suivi.etat'))); return 'ok'; } catch (x) { return x.message; } }));
  verifier('Sauvegarde d\'avant ce lot, sans programme : acceptée', null, await g.evaluate((e) => normaliser(verifierEtat(e)).programme, ETAT));
  p.erreurs.push(...g.erreurs);

  /* ---------- 6. Sauvegarde et robustesse ---------- */
  const complet = await etatDe(c);
  verifier('État enregistré : passe le contrôle d\'import JSON', 'ok', await c.evaluate((e) => { try { verifierEtat(e); return 'ok'; } catch (x) { return x.message; } }, complet));
  const refus = (code) => c.evaluate(([e, code]) => { new Function('e', code)(e); try { verifierEtat(e); return 'accepté'; } catch (x) { return x.message; } }, [copie(complet), code]);
  verifier('JSON : durée négative', 'Séance n° 1 : La durée doit dépasser 0 min.', await refus('e.seances[0].dureeMin = -3'));
  verifier('JSON : séries absentes', 'Séance n° 2 : Développé militaire : séries manquantes.', await refus('e.seances[1].exercices[0].series = []'));
  verifier('JSON : identifiant en double', 'Deux séances ont le même identifiant.', await refus('e.seances[1].id = e.seances[0].id'));
  const hostile = copie(ETAT);
  hostile.seances.push({ id: 'h', date: '2026-12-22', type: 'muscu', nom: '<img src=x onerror="window.pirate=1">', dureeMin: 30, met: null, intensite: 'classique', exercices: [{ nom: '<b>Squat</b>', series: [{ reps: 5, chargeKg: 100 }] }] });
  const h = await ouvrir({ etat: hostile });
  await partie(h, 'seances'); await h.click('#seances-liste button');
  verifier('Nom contenant du HTML : affiché comme du texte', [undefined, 0], [await h.evaluate(() => window.pirate), await h.locator('main img, dialog img, dialog b').count()]);

  /* ---------- 7. Affichage ---------- */
  const charge = copie(complet);
  charge.programme = { texte: 'Mardi : Renforcement général du haut du corps (salle)\nDéveloppé couché avec haltères : 3 × 20 kg, superset avec les élévations\nMardi : Sortie longue\nDimanche : Repos', modifieLe: '2026-12-01' };
  charge.seances.push({ id: 'gros', date: '2026-12-21', type: 'course', nom: 'Ultra-trail de la montagne noire', dureeMin: 1500, met: null, course: { distanceKm: 102.55, deniveleM: 5800 } });
  for (const [largeur, theme] of [[320, 'light'], [390, 'dark'], [720, 'light']]) {
    const x = await ouvrir({ etat: charge, contexte: { viewport: { width: largeur, height: 844 }, colorScheme: theme } });
    const deborde = () => x.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)
      + [...document.querySelectorAll('dialog[open], .valeurs dd, .valeurs dt, .bouton, .tete-bloc > *, .liste button, .barre-bas button, .serie span, .choix label, .cible, .calendrier button, .fiches button, .ligne, .etapes li')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth).length);
    await partie(x, 'seances');
    const releve = [await deborde()];
    if (captures) await x.screenshot({ path: `${captures}/36-seances-${largeur}-${theme}.png`, fullPage: true });
    await x.click('#programme-ouvrir'); releve[0] += await deborde(); await x.click('#fen-programme [data-fermer]');
    await x.click('#nouvelle-muscu'); await x.selectOption('#muscu-modele', { index: 1 }); await x.fill('#muscu-duree', '75'); releve.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/36-muscu-${largeur}-${theme}.png` });
    if (captures) { await x.evaluate(() => { document.getElementById('fen-muscu').scrollTop = 9999; }); await x.screenshot({ path: `${captures}/36-muscubas-${largeur}-${theme}.png` }); }
    await x.click('#muscu-fermer');
    await x.click('#seances-liste button:has-text("Ultra")'); releve.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/36-course-${largeur}-${theme}.png` });
    await x.click('#fen-course [data-fermer]'); await partie(x, 'journal'); await x.fill('#jour-date', '2026-12-21'); releve.push(await deborde());
    verifier(`Largeur ${largeur} px : débordements (séances, musculation, course, journal)`, [0, 0, 0, 0], releve);
    p.erreurs.push(...x.erreurs);
  }
  verifier('Erreurs JavaScript sur tous les parcours', [], [p, c, d, h].flatMap((x) => x.erreurs));
  terminer();
  await navigateur.close();
})();
