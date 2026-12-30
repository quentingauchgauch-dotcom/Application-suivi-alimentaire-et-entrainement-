/* Tests des séances du jour : ajouter, modifier, déplacer, supprimer, et nom obligatoire.
   Lancer : node tests/jours.cjs. Programme inventé. Aujourd'hui : mardi 29 décembre 2026, semaine 2 du plan. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const TEXTE = 'Lundi : Footing 8 km\nMardi : Force A\nSquat : 4 × 6 à 90 kg, +5 kg\nTractions : 3 × 6-10 PDC\nRowing haltère : 3 × 8-12 à 20 kg\nJeudi : Force B\nPresse à cuisses : 3 × 8-12 à 100 kg\nSamedi : Sortie longue 14 km 300 m D+\nDimanche : Repos';
const PLAN = { texte: TEXTE, modifieLe: '2026-12-21', debut: '2026-12-21', semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
const muscu = (id, date, nom, exercices) => ({ id, date, type: 'muscu', nom, dureeMin: 60, met: null, intensite: 'classique', exercices: exercices.map(([e, chargeKg, ...reps]) => ({ nom: e, series: reps.map((r) => ({ reps: r, chargeKg })) })) });
const SEMAINE_1 = [muscu('a', '2026-12-22', 'Force A', [['Squat', 77.5, 8, 8, 8, 8], ['Tractions', 0, 8, 7, 6], ['Rowing haltère', 20, 9, 9, 9]])];
const etat = (seances = SEMAINE_1, programme = PLAN, autres = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme, reglages: { dernierExport: null, vueSeances: 'jour' }, ...autres });

(async () => {
  const navigateur = await chromium.launch();
  const pages = [];
  const ouvrir = async (e = etat(), contexte) => {
    const p = await ouvrirPage(navigateur, { contexte, avant: async (x) => {
      await x.clock.setFixedTime(new Date(2026, 11, 29, 18));
      await x.addInitScript((t) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', t); }, JSON.stringify(e));
    } });
    pages.push(p);
    await p.click('[data-partie=seances]');
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const jour = (p, n) => p.click(`#seances-jours button:nth-child(${n})`);
  const cartes = async (p) => (await p.locator('#seances-contenu .repas').allTextContents()).map(court);
  const noms = async (p) => (await p.locator('#seances-contenu .repas h2').allTextContents()).map(court);
  const fiches = async (p) => (await p.locator('#seances-contenu .fiches button').allTextContents()).map(court);
  const gerer = (p, nom, n = 1) => p.click(`#seances-contenu .repas:nth-child(${n}) .gerer button:text-is("${nom}")`);
  const annuler = (p) => p.click('#annonce button');
  const valider = (p) => p.click('#form-seance button[type=submit]');
  const champ = (p, i, cle) => p.locator(`#seance-exercices li:nth-child(${i}) .${cle}`);
  const choisir = async (p, bouton, ...exercices) => { await p.click(bouton); for (const e of exercices) { await p.fill('#bibliotheque-mot', e); await p.click(`#bibliotheque-liste label:has(strong:text-is("${e}"))`); } await p.click('#bibliotheque-valider'); };
  const photo = async (p, nom) => { if (captures) await p.screenshot({ path: `${captures}/${nom}.png` }); };

  await Promise.all([
  /* ---------- 1. Modifier la séance d'un jour ---------- */
  (async () => {
    const p = await ouvrir();
    verifier('Aujourd\'hui : Force A, avec « Modifier » et « Supprimer »', [['Force A'], ['Modifier', 'Supprimer']], [await noms(p), await p.locator('#seances-contenu .gerer button').allTextContents()]);
    await gerer(p, 'Modifier');
    verifier('Modifier : nom, date et objectifs du plan en gris', ['Modifier la séance', 'Ce jour seulement', 'Force A', '2026-12-29', ['4', '8', '80'], ['3', '9 / 8 / 7', 'PDC']], [await texte(p, 'seance-titre'), await texte(p, 'seance-portee'), await p.inputValue('#seance-nom'), await p.inputValue('#seance-date'), await Promise.all(['series', 'reps', 'charge'].map((c) => champ(p, 1, c).getAttribute('placeholder'))), await Promise.all(['series', 'reps', 'charge'].map((c) => champ(p, 2, c).getAttribute('placeholder')))]);
    await photo(p, '90-modifier');
    await p.fill('#seance-nom', 'Force'); await champ(p, 2, 'reps').click(); await p.keyboard.type('5');
    verifier('Nom changé, puis un champ touché : le champ garde le clavier', ['Force', '5'], [await p.inputValue('#seance-nom'), await champ(p, 2, 'reps').inputValue()]);
    await p.fill('#seance-nom', 'Force A'); await champ(p, 2, 'reps').fill('');
    await valider(p);
    verifier('Enregistrer sans rien changer : rien n\'est écrit', undefined, (await etatDe(p)).jours && Object.keys((await etatDe(p)).jours)[0]);
    await gerer(p, 'Modifier');
    await champ(p, 1, 'series').fill('3'); await champ(p, 1, 'charge').fill('70');
    await p.click('#seance-exercices li:nth-child(2) button[aria-label^="Retirer"]');
    await choisir(p, '#seance-ajouter', 'Hip thrust');
    await p.click('#seance-exercices li:nth-child(3) button[aria-label^="Monter"]');
    await champ(p, 2, 'series').fill('2'); await champ(p, 2, 'reps').fill('12'); await champ(p, 2, 'charge').fill('60');
    await valider(p);
    verifier('3 séries à 70 kg, tractions retirées, hip thrust ajouté puis monté', ['Squat3 × 870kg', 'Hip thrust2 × 1260kg', 'Rowing haltère3 × 1020kg'], await fiches(p));
    verifier('La carte signale le changement', true, (await cartes(p))[0].includes('Modifiée pour ce jour.'));
    await photo(p, '91-modifiee');
    await p.click('#seances-apres'); await jour(p, 2);
    verifier('Mardi suivant : le programme est intact', ['Squat', 'Tractions', 'Rowing haltère'], (await fiches(p)).map((t) => t.replace(/\d.*/, '')));
    await p.click('#seances-tete button'); await p.reload(); await p.click('[data-partie=seances]');
    verifier('Après rechargement : le changement est gardé', 'Squat3 × 870kg', (await fiches(p))[0]);
    await gerer(p, 'Modifier');
    verifier('Rouvrir : les valeurs choisies sont dans les champs', ['3', '8', '70', ''], [await champ(p, 1, 'series').inputValue(), await champ(p, 1, 'reps').inputValue(), await champ(p, 1, 'charge').inputValue(), await champ(p, 3, 'charge').inputValue()]);
    await champ(p, 1, 'reps').fill('0'); await champ(p, 2, 'charge').fill('-5'); await valider(p);
    verifier('0 répétition, charge négative : refus, message sous l\'exercice', ['Le nombre de répétitions doit dépasser 0.', 'La charge ne peut pas être négative.', true], [...(await p.locator('#seance-exercices .erreur').allTextContents()).map(court).slice(0, 2), await p.isVisible('#fen-seance')]);
    await champ(p, 1, 'reps').fill('8'); await champ(p, 2, 'charge').fill('60'); await champ(p, 1, 'series').fill('25'); await valider(p);
    verifier('25 séries : refus', 'Le nombre de séries doit être un entier entre 1 et 20.', court(await p.locator('#seance-exercices .erreur').first().textContent()));
    await champ(p, 1, 'series').fill('3'); await valider(p);

    /* La séance allégée exprès est notée : la progression ne baisse pas. */
    await p.click('#seances-contenu .bouton:text-is("Tableau")');
    verifier('Tableau : charges du jour, mention « Adapté ce jour »', ['70', true], [await p.inputValue('#muscu-exercices .exo:nth-child(1) .charge'), court(await p.textContent('#muscu-exercices .exo:nth-child(1) .exo-prevu')).includes('Adapté ce jour')]);
    for (const c of await p.locator('#muscu-exercices .cocher').all()) await c.click();
    await p.fill('#muscu-duree', '50'); await p.click('#muscu-valider');
    const notee = (await etatDe(p)).seances.at(-1);
    verifier('Séance validée : enregistrée avec son nom', ['Force A', '2026-12-29', [70, 70, 70], true], [notee.nom, notee.date, notee.exercices[0].series.map((v) => v.chargeKg), notee.exercices[0].adapte]);
    await p.click('#seances-apres'); await jour(p, 2);
    /* Semaine 3 du cycle : 108 kg ÷ (1 + 10 ÷ 30) = 81 → 80 kg et une répétition de plus, comme sans l'allègement */
    verifier('Semaine suivante : le squat reprend où il en était, 4 × 9 à 80 kg', 'Squat4 × 980kg', (await fiches(p))[0]);
  })(),

  /* ---------- 2. Ajouter ---------- */
  (async () => {
    const p = await ouvrir();
    await jour(p, 3); await p.click('#seance-preparer'); await valider(p);
    verifier('Ajouter sans nom : refus', ['Donne un nom à la séance.', 'seance-nom', true], [await texte(p, 'err-seance-nom'), await p.evaluate(() => document.activeElement.id), await p.isVisible('#fen-seance')]);
    await p.fill('#seance-nom', 'bras et épaules'); await choisir(p, '#seance-ajouter', 'Curl marteau', 'Pompes');
    await champ(p, 1, 'reps').fill('12'); await champ(p, 1, 'charge').fill('12'); await photo(p, '92-ajouter');
    await p.click('#fen-seance [data-fermer]'); await annuler(p);
    verifier('Fermée sans enregistrer : « Reprendre » rouvre la saisie', ['bras et épaules', '12'], [await p.inputValue('#seance-nom'), await champ(p, 1, 'charge').inputValue()]);
    await valider(p);
    verifier('Mercredi 30 : séance ajoutée, avec une majuscule', [['Bras et épaules'], ['Curl marteau3 × 1212kg', 'PompesPDC']], [await noms(p), (await fiches(p)).map((t) => t.replace(/^(Pompes).*PDC/, '$1PDC'))]);
    await p.click('#seance-preparer'); await p.fill('#seance-nom', 'Bras et épaules'); await valider(p);
    verifier('Même nom, même jour : refus', 'Une séance du même nom est déjà prévue ce jour-là.', await texte(p, 'err-seance-nom'));
    await p.fill('#seance-nom', 'Footing du soir'); await p.click('#seance-type label:nth-child(2)'); await p.fill('#seance-distance', '-4'); await valider(p);
    verifier('Course de −4 km : refus', 'La distance doit dépasser 0 km.', await texte(p, 'err-seance-distance'));
    await p.fill('#seance-distance', '6,5'); await valider(p);
    verifier('Deux séances le même jour', ['Bras et épaules', 'Footing du soir6,5kmEndurancefacileTu parles sans effort.Au ressenti : aucun effort connu pour calculer tes allures.Faire aujourd\'huiModifierSupprimer'], [(await noms(p))[0], (await cartes(p))[1]]);
    await jour(p, 7); await p.click('#seance-preparer'); await p.selectOption('#seance-modele', { label: 'Force B' });
    verifier('Partir de Force B : exercices et objectifs repris', ['Force B', ['Presse à cuisses'], '100'], [await p.inputValue('#seance-nom'), await p.locator('#seance-exercices strong').allTextContents(), await champ(p, 1, 'charge').getAttribute('placeholder')]);
    await valider(p);
    verifier('Dimanche : la séance ajoutée remplace le repos', ['Force B'], await noms(p));
    await jour(p, 4);
    verifier('... et celle du jeudi reste prévue', ['Force B'], await noms(p));
    await jour(p, 5); await p.click('#seance-preparer'); await p.fill('#seance-nom', 'Gainage (court)'); await p.check('#seance-repeter'); await valider(p);
    verifier('Chaque semaine : une parenthèse dans le nom est refusée', 'Écris le nom sans virgule, sans parenthèse et sans distance.', await texte(p, 'err-seance-nom'));
    await p.fill('#seance-nom', 'Gainage'); await choisir(p, '#seance-ajouter', 'Planche', 'Crunch machine'); await champ(p, 2, 'series').fill('3'); await champ(p, 2, 'reps').fill('15'); await champ(p, 2, 'charge').fill('30'); await valider(p);
    verifier('Répétée chaque semaine : écrite dans le programme', 'Vendredi : Gainage\nPlanche : PDC\nCrunch machine : 3 × 15 à 30 kg', (await etatDe(p)).programme.texte.split('\n\n').at(-1));
    await p.click('#seances-apres'); await jour(p, 5);
    verifier('... et présente le vendredi suivant', ['Gainage'], await noms(p));
    const n = Object.keys((await etatDe(p)).jours);
    verifier('Les autres ajouts restent attachés à leur date', ['2026-12-30', '2027-01-03'], n.sort());
  })(),

  /* ---------- 3. Déplacer et supprimer ---------- */
  (async () => {
    const p = await ouvrir();
    await jour(p, 4); const avant = (await cartes(p))[0].includes('mêmes objectifs');
    await gerer(p, 'Modifier'); await champ(p, 1, 'charge').fill('80'); await valider(p);
    verifier('Séance modifiée : la carte n\'annonce plus « mêmes objectifs »', [true, false, true], [avant, (await cartes(p))[0].includes('mêmes objectifs'), (await cartes(p))[0].includes('Modifiée pour ce jour.')]);
    await annuler(p);
    await gerer(p, 'Modifier'); await p.fill('#seance-date', '2027-01-01'); await valider(p);
    verifier('Force B déplacée de jeudi à vendredi', ['Vendredi 1 janvier', ['Force B']], [(await texte(p, 'seances-tete')).replace(/Aujourd.*/, ''), await noms(p)]);
    await jour(p, 4);
    verifier('Jeudi : plus rien, retour au programme possible', ['Rien de prévu.', true], [await texte(p, 'seances-contenu'), await p.isVisible('#jour-retablir')]);
    await jour(p, 6); await gerer(p, 'Supprimer');
    verifier('Supprimer : ce jour ou toutes les semaines', ['Supprimer Sortie longue', 'Seulement samedi 2 janvier', true], [await texte(p, 'retirer-titre'), await texte(p, 'retirer-jour'), await p.isVisible('#retirer-semaines')]);
    await photo(p, '93-supprimer');
    await p.click('#retirer-jour');
    verifier('Ce jour seulement : samedi vide', 'Rien de prévu.', await texte(p, 'seances-contenu'));
    await p.click('#seances-apres'); await jour(p, 6);
    verifier('... le samedi suivant garde sa sortie', ['Sortie longue'], await noms(p));
    await p.click('#seances-avant'); await jour(p, 6); await p.click('#jour-retablir');
    verifier('Rétablir le programme de ce jour', [['Sortie longue'], false], [await noms(p), await p.isVisible('#jour-retablir')]);
    await gerer(p, 'Supprimer'); await p.click('#retirer-semaines');
    verifier('Toutes les semaines : retirée du programme', [false, true], [(await etatDe(p)).programme.texte.includes('Sortie longue'), (await etatDe(p)).programme.texte.includes('Dimanche : Repos')]);
    await annuler(p);
    verifier('Annuler : elle revient', [['Sortie longue'], TEXTE], [await noms(p), (await etatDe(p)).programme.texte]);
    await jour(p, 5); await gerer(p, 'Supprimer');
    verifier('Séance déplacée : supprimée d\'un geste', 'Rien de prévu.', await texte(p, 'seances-contenu'));
    await annuler(p);
    verifier('... et rattrapée avec « Annuler »', ['Force B'], await noms(p));
    await jour(p, 2); await gerer(p, 'Modifier'); await p.fill('#seance-nom', ''); await p.press('#seance-nom', 'Enter');
    verifier('Nom effacé : les objectifs restent affichés', '80', await champ(p, 1, 'charge').getAttribute('placeholder'));
    await p.fill('#seance-nom', 'Jambes légères'); await p.fill('#seance-date', '2026-12-30'); await valider(p);
    verifier('Renommée et déplacée : objectifs de la séance d\'origine', [['Jambes légères'], 'Squat4 × 880kg'], [await noms(p), (await fiches(p))[0]]);
    await annuler(p);
    /* Séances déjà notées */
    await p.click('#seances-avant'); await jour(p, 2);
    verifier('Séance passée et notée : modifiable et supprimable', ['Faite', ['Modifier', 'Supprimer']], [court(await p.textContent('#seances-contenu .tete-bloc > span')), await p.locator('#seances-contenu .gerer button').allTextContents()]);
    await gerer(p, 'Supprimer');
    verifier('Supprimée : elle redevient non faite', [0, true], [(await etatDe(p)).seances.length, (await cartes(p))[0].includes('Non faite')]);
    await annuler(p); await gerer(p, 'Modifier'); await p.fill('#muscu-nom', '');
    await p.click('#muscu-valider');
    verifier('Modifier en effaçant le nom : refus', 'Donne un nom à la séance.', await texte(p, 'err-muscu-nom'));
    await p.click('#fen-muscu [data-fermer]');
    await jour(p, 4); await gerer(p, 'Modifier'); await p.fill('#seance-date', '2026-12-30'); await valider(p);
    verifier('Séance oubliée jeudi dernier, reportée à demain', [['Force B'], 'Aucun'], [await noms(p), (await cartes(p))[0].includes('Non faite') ? 'Non faite' : 'Aucun']);
  })(),

  /* ---------- 4. Nom obligatoire pour valider ---------- */
  (async () => {
    const p = await ouvrir(etat([], null));
    await p.click('#nouvelle-muscu'); await choisir(p, '#muscu-ajouter', 'Pompes');
    await p.fill('#muscu-exercices .reps', '15'); await p.fill('#muscu-duree', '20'); await p.click('#muscu-valider');
    verifier('Musculation sans nom : non enregistrée, champ montré', ['Donne un nom à la séance.', 'muscu-nom', 0, 'Séance non enregistrée : corrige les points en rouge.'], [await texte(p, 'err-muscu-nom'), await p.evaluate(() => document.activeElement.id), (await etatDe(p)).seances.length, await texte(p, 'err-muscu')]);
    await photo(p, '94-nom');
    await p.click('#muscu-fermer');
    verifier('... la saisie n\'est pas perdue', ['Musculation'], await noms(p));
    await p.click('#seances-contenu .bouton[data-ouvre=tableau]'); await p.fill('#muscu-nom', '   '); await p.click('#muscu-valider');
    verifier('Nom fait d\'espaces : refus', 'Donne un nom à la séance.', await texte(p, 'err-muscu-nom'));
    await p.fill('#muscu-nom', 'réveil'); await p.click('#muscu-valider');
    verifier('Nommée : validée et enregistrée, brouillon effacé', ['Réveil', null], [(await etatDe(p)).seances[0].nom, await p.evaluate(() => localStorage.getItem('suivi.brouillon'))]);
    await p.reload(); await p.click('[data-partie=seances]');
    verifier('... toujours là après rechargement', 'RéveilFaite', court(await p.textContent('#seances-contenu .tete-bloc')));
    await p.click('#nouvelle-course'); await p.fill('#course-distance', '5'); await p.fill('#course-m', '30'); await p.click('#course-valider');
    verifier('Course sans nom : non enregistrée', ['Donne un nom à la séance.', 1], [await texte(p, 'err-course-nom'), (await etatDe(p)).seances.length]);
    await p.fill('#course-nom', 'Boucle'); await p.click('#course-valider');
    verifier('Course nommée : enregistrée', ['Réveil', 'Boucle'], (await etatDe(p)).seances.map((s) => s.nom));
    /* Terminer une séance libre : le nom est demandé avant la durée */
    await p.click('#nouvelle-muscu'); await choisir(p, '#muscu-ajouter', 'Dips'); await p.click('#muscu-exercices .exo-titre');
    for (let i = 0; i < 3; i++) { await p.fill('#exo-reps', '8'); await p.click('#exo-valider'); }
    await p.click('#exo-valider');
    verifier('Séries finies : « Terminer » mène au nom manquant', 'muscu-nom', await p.evaluate(() => document.activeElement.id));
    await p.click('#muscu-fermer');
    verifier('Séries finies, pas encore validée : la carte le dit', [true, true], [(await cartes(p)).join().includes('À valider'), (await cartes(p)).join().includes('Valider la séance')]);
    await p.click('#seances-contenu .gerer button:text-is("Supprimer la saisie")');
    verifier('Supprimer la saisie', null, await p.evaluate(() => localStorage.getItem('suivi.brouillon')));
    await annuler(p);
    verifier('... puis Annuler', true, (await p.evaluate(() => localStorage.getItem('suivi.brouillon'))).includes('Dips'));
    /* Sans programme, des séances se préparent aussi */
    await p.click('#seances-apres'); await jour(p, 1); await p.click('#seance-preparer'); await p.fill('#seance-nom', 'Réveil'); await choisir(p, '#seance-ajouter', 'Pompes'); await valider(p);
    verifier('Sans programme : l\'objectif reprend la dernière fois', ['Pompes1 × 15PDC'], await fiches(p));
  })(),

  /* ---------- 5. Programme, plan, sauvegarde ---------- */
  (async () => {
    const p = await ouvrir();
    await gerer(p, 'Modifier'); await p.click('#seance-programme');
    verifier('« Modifier toutes les semaines » : ouvre le programme', [true, 'Footing'], [await p.isVisible('#fen-programme'), await p.inputValue('#programme-apercu .repas:nth-child(1) .nom-seance')]);
    await p.fill('#programme-apercu .repas:nth-child(5) .nom-seance', 'Récupération'); await p.press('#programme-apercu .repas:nth-child(5) .nom-seance', 'Enter');
    await p.fill('#programme-apercu .repas:nth-child(4) .nom-seance', 'Grande sortie'); await p.press('#programme-apercu .repas:nth-child(4) .nom-seance', 'Enter');
    verifier('Renommer dans le programme : distance et dénivelé gardés', 'Samedi : Grande sortie 14 km 300 m D+\nDimanche : Récupération', (await p.inputValue('#programme-texte')).split('\n').slice(-2).join('\n'));
    await p.fill('#programme-apercu .repas:nth-child(2) .nom-seance', ''); await p.press('#programme-apercu .repas:nth-child(2) .nom-seance', 'Enter');
    verifier('Nom vidé : l\'ancien revient', 'Force A', await p.inputValue('#programme-apercu .repas:nth-child(2) .nom-seance'));
    await p.click('#fen-programme [data-fermer]');
    await jour(p, 4); await gerer(p, 'Supprimer'); await p.click('#retirer-jour');
    await jour(p, 3); await p.click('#seance-preparer'); await p.fill('#seance-nom', 'Mobilité'); await choisir(p, '#seance-ajouter', 'Pompes'); await valider(p);
    await p.click('#plan-ouvrir');
    const plan = (await p.locator('#plan-seances h2').allTextContents()).map(court);
    verifier('Plan de la semaine : il suit les changements du jour', [true, false], [plan.some((t) => t.includes('Mobilité')), plan.some((t) => t.includes('Force B'))]);
    await p.click('#fen-plan [data-fermer]');
    const sauvegarde = await etatDe(p);
    const lire = (e) => p.evaluate((t) => { try { return Object.keys(normaliser(verifierEtat(JSON.parse(t)) || JSON.parse(t)).jours).sort(); } catch (x) { return x.message; } }, JSON.stringify(e));
    verifier('Sauvegarde relue : les jours modifiés sont là', ['2026-12-30', '2026-12-31'], await lire(sauvegarde));
    const { jours, ...ancienne } = sauvegarde;
    verifier('Ancienne sauvegarde, sans jours modifiés : acceptée', [], await lire(ancienne));
    const casse = async (faire) => { const e = JSON.parse(JSON.stringify(sauvegarde)); faire(e.jours); return lire(e); };
    verifier('Sauvegarde abîmée : refus', ['Séances prévues le 30 décembre 2026 : valeurs invalides.', 'Les séances prévues par jour sont illisibles.'], [await casse((j) => { j['2026-12-30'].avec[0].nom = ''; }), (await p.evaluate((t) => { try { verifierEtat(JSON.parse(t)); return 'acceptée'; } catch (x) { return x.message; } }, JSON.stringify({ ...sauvegarde, jours: [] })))]);
    verifier('Charge négative, date impossible : refus', [true, true], [(await casse((j) => { j['2026-12-30'].avec[0].exercices[0].series = [{ reps: 5, chargeKg: -1 }]; })).includes('invalides'), (await casse((j) => { j['2026-13-45'] = j['2026-12-30']; })).includes('invalides')]);
    /* 300 changements au hasard, affichés un à un : l'état reste valide et l'écran ne casse pas */
    const hasard = await p.evaluate(() => {
      let g = 7; const tirer = (n) => { g = (g * 16807) % 2147483647; return g % n; }, defauts = [];
      const types = ['Force A', 'Force B', 'Footing', 'Libre'];
      for (let i = 0; i < 300; i++) {
        const date = ajouterJours('2026-12-21', tirer(35)), prevues = prevuesDu(date).filter((x) => x.type !== 'repos'), x = prevues[tirer(prevues.length || 1)];
        if (x && tirer(2)) etat.jours = sansPrevue(etat.jours, x, date);
        else {
          const nom = types[tirer(4)], { sans, avec } = etat.jours[date] || { sans: [], avec: [] };
          const s = nom === 'Footing' ? { id: nouvelId() + i, nom, type: 'course', distanceKm: tirer(2) ? 5 : null, deniveleM: null } : { id: nouvelId() + i, nom, type: 'muscu', exercices: [{ nom: 'Squat', ...(tirer(2) ? { series: [{ reps: 5, chargeKg: tirer(2) ? 60 : null }] } : {}) }, { nom: 'Pompes' }] };
          if (!prevues.some((y) => memeSeance(y, s))) etat.jours = poserJour(etat.jours, date, { sans, avec: [...avec, s] });
        }
        try {
          verifierEtat(JSON.parse(JSON.stringify(etat)));
          jourSeances = date; afficherSeances();
          if ($('seances-contenu').querySelectorAll('.repas').length < prevuesDu(date).length) defauts.push(`${i} : séance prévue non affichée le ${date}`);
          const liste = prevuesDu(date).map(cleSeance);
          if (new Set(liste).size !== liste.length) defauts.push(`${i} : doublon le ${date}`);
        } catch (e) { defauts.push(`${i} : ${e.message}`); }
      }
      return defauts.slice(0, 3);
    });
    verifier('300 ajouts et suppressions au hasard, chaque jour réaffiché', [], hasard);
    const sansNom = etat([{ id: 'v', date: '2026-12-28', type: 'muscu', nom: '', dureeMin: 40, met: null, intensite: 'classique', exercices: [] }]);
    const v = await ouvrir(sansNom); await jour(v, 1);
    verifier('Ancienne séance sans nom : toujours lisible', 'Musculation', (await noms(v)).at(-1));
  })(),

  /* ---------- 6. Affichage ---------- */
  ...[[320, 568], [390, 844], [720, 900]].map(async ([largeur, hauteur]) => {
    const x = await ouvrir(etat(SEMAINE_1, { ...PLAN, texte: TEXTE.replace('Tractions :', 'Élévations latérales penchées à la poulie basse :') }), { viewport: { width: largeur, height: hauteur } });
    const deborde = () => x.evaluate(() => { const f = [...document.querySelectorAll('dialog[open]')].at(-1) || document.querySelector('main'); return Math.max(0, document.documentElement.scrollWidth - innerWidth) + [f, ...f.querySelectorAll('button, h2, strong, label, input, li')].filter((e) => e.clientWidth > 0 && getComputedStyle(e).display !== 'inline' && !['date', 'file'].includes(e.type) && !e.classList.contains('lisible-seul-lecteur') && e.scrollWidth > e.clientWidth + 1).length; });
    const petits = () => x.evaluate(() => [...document.querySelectorAll('dialog[open] :is(button, .regler input, select), #seances-contenu .gerer button')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).length);
    const releve = [await deborde()], boutons = [await petits()];
    await gerer(x, 'Modifier'); await champ(x, 2, 'charge').fill('112,5'); releve.push(await deborde()); boutons.push(await petits());
    if (captures) await x.screenshot({ path: `${captures}/95-modifier-${largeur}.png` });
    await x.click('#fen-seance [data-fermer]'); await gerer(x, 'Supprimer'); releve.push(await deborde()); boutons.push(await petits());
    await x.click('#fen-retirer [data-fermer]'); await x.click('#programme-ouvrir'); releve.push(await deborde());
    verifier(`Largeur ${largeur} px : débordements (jour, modifier, supprimer, programme)`, [0, 0, 0, 0], releve);
    verifier(`Largeur ${largeur} px : boutons d\'au moins 40 px de haut`, [0, 0, 0], boutons);
  })]);
  verifier('Erreurs JavaScript sur tous les parcours', [], pages.flatMap((x) => x.erreurs));
  terminer();
  await navigateur.close();
})();
