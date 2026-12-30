/* Tests du calendrier des séances (jour et semaine) et de la page d'exercice.
   Lancer : node tests/calendrier.cjs. Programme inventé. Aujourd'hui : mardi 29 décembre 2026, semaine 2 du plan. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const TEXTE = 'Lundi : Footing 8 km\nMardi : Force A, avec un ami\nSquat : 4 × 6 à 90 kg, +5 kg\nTractions : 3 × 6-10 PDC\nCurl pupitre : 2 × 10-15\nPlanche : 2 × 30-60 PDC\nJeudi : Force B\nPresse à cuisses : 3 × 8-12 à 100 kg\nSamedi : Sortie longue 14 km, 300 m D+\nDimanche : Repos';
const PLAN = { texte: TEXTE, modifieLe: '2026-12-21', debut: '2026-12-21', semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
const muscu = (id, date, nom, exercices) => ({ id, date, type: 'muscu', nom, dureeMin: 60, met: null, intensite: 'classique', exercices: exercices.map(([e, chargeKg, ...reps]) => ({ nom: e, series: reps.map((r) => ({ reps: r, chargeKg })) })) });
const FOOTING = { id: 'f', date: '2026-12-28', type: 'course', nom: 'Footing', dureeMin: 48, met: null, course: { distanceKm: 8, deniveleM: null } };
const SEMAINE_1 = [muscu('a', '2026-12-22', 'Force A', [['Squat', 77.5, 8, 8, 8, 8], ['Tractions', 0, 8, 7, 6]])];
const etat = (seances = [], programme = PLAN) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme, reglages: { dernierExport: null, vueSeances: 'jour' } });

(async () => {
  const navigateur = await chromium.launch();
  const pages = [];
  const ouvrir = async (e, contexte) => {
    const p = await ouvrirPage(navigateur, { captures, contexte, avant: async (x) => {
      await x.clock.setFixedTime(new Date(2026, 11, 29, 18));
      await x.addInitScript((t) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', t); }, JSON.stringify(e));
    } });
    pages.push(p);
    await p.click('[data-partie=seances]');
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const brouillon = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.brouillon')));
  const jour = (p, n) => p.click(`#seances-jours button:nth-child(${n})`);
  const vue = (p, n) => p.click(`#seances-vue label:nth-child(${n})`);
  const cartes = async (p) => (await p.locator('#seances-contenu .repas').allTextContents()).map(court);
  const bouton = (p, nom) => p.click(`#seances-contenu .bouton:text-is("${nom}")`);
  const exercice = (p, n) => p.click(`#seances-contenu .fiches li:nth-child(${n}) button`);
  const grand = async (p) => [`${await texte(p, 'exo-poids')}${await p.isVisible('#exo-kg') ? ' kg' : ''}`, await texte(p, 'exo-vise')];
  const series = async (p) => (await p.locator('#exo-series strong').allTextContents()).map(court);
  const plus = (p, champ, sens = 1) => p.click(`[data-pas-exo=${champ}][data-sens="${sens}"]`);
  const valider = (p) => p.click('#exo-valider');

  /* ---------- 1. Calendrier ---------- */
  const p = await ouvrir(etat([...SEMAINE_1, FOOTING]));
  verifier('Semaine en cours, ouverte sur aujourd\'hui', ['Semaine 2/10', '28 déc. – 3 janv. 2027', 'Aujourd\'hui'], [await texte(p, 'seances-semaine'), await texte(p, 'seances-dates'), await texte(p, 'seances-tete')]);
  verifier('Sept jours : ✓ fait, un point par séance prévue', ['L28✓', 'M29.', 'M30', 'J31.', 'V1', 'S2.', 'D3'], await p.$$eval('#seances-jours button', (l) => l.map((b) => b.textContent + '.'.repeat(b.querySelectorAll('b').length))));
  verifier('Chaque jour est lu en entier par un lecteur d\'écran', ['Lundi 28 décembre : Footing, faite', 'Mardi 29 décembre : Force A, prévue', 'Mercredi 30 décembre'], (await p.$$eval('#seances-jours button', (l) => l.map((b) => b.getAttribute('aria-label')))).slice(0, 3));
  /* Squat : 90 × 6 → 108 kg de maximum. Semaine 2 : 108 ÷ (1 + 11 ÷ 30) = 79 → 80 kg */
  verifier('Jour : chaque exercice avec ses répétitions et sa charge en grand', ['Squat4 × 880kg', 'Tractions9, 8, 7PDC', 'Curl pupitre2 × 10?kg', 'Planche2 × 30 sPDC'], (await p.locator('#seances-contenu .fiches button').allTextContents()).map(court));
  await jour(p, 1);
  /* 10 km/h : MET 9,42 ; (9,42 − 1) × 75 kg × 0,8 h = 505 kcal */
  verifier('Lundi : la course faite', ['Lundi 28 décembreAujourd\'hui', ['FootingFaite8 km · 48:00 · 6:00 /km · ≈ 505 kcalModifierSupprimer']], [await texte(p, 'seances-tete'), await cartes(p)]);
  await jour(p, 3); verifier('Mercredi : rien', 'Rien de prévu.', await texte(p, 'seances-contenu'));
  await jour(p, 7); verifier('Dimanche : repos', ['Repos'], await cartes(p));
  verifier('Jour à venir : une séance s\'ajoute, sans pouvoir être notée', [true, false], [await p.isVisible('#seance-preparer'), await p.isVisible('#seances-noter')]);
  await jour(p, 6);
  verifier('Samedi : distance en grand', ['Sortie longueRien de noté la semaine dernière : même objectif.14km · 300 m D+Compte ≈ 1 h 50.Endurance7:20 à 8:15 /kmTu parles sans effort.Faire aujourd\'huiModifierSupprimer'], await cartes(p));
  await p.click('#seances-tete button');
  verifier('Bouton « Aujourd\'hui » : retour', 'Aujourd\'hui', await texte(p, 'seances-tete'));
  await vue(p, 2);
  verifier('Semaine : les sept jours en liste', ['Lun.28Footing✓8 km · 48:00 · 6:00 /km', 'Mar.29Force ASquat 4 × 8 à 80 kg', 'Mer.30–', 'Jeu.31Force B1 exercice', 'Ven.1–', 'Sam.2Sortie longue14 km · 300 m D+ · 7:20 à 8:15 /km', 'Dim.3Repos'], (await p.locator('.agenda li').allTextContents()).map(court));
  if (captures) await p.screenshot({ path: captures + '/80-semaine.png', fullPage: true });
  await p.click('#seances-avant');
  verifier('Semaine passée : fait et non fait', ['Semaine 1/10', 'Lun.21FootingNon faite', 'Mar.22Force A✓1 h · 7 séries · 2 480 kg', 'Jeu.24Force BNon faite', true], [await texte(p, 'seances-semaine'), ...(await p.locator('.agenda li').allTextContents()).map(court).filter((_, i) => [0, 1, 3].includes(i)), await p.isDisabled('#seances-avant')]);
  await p.click('.agenda li:nth-child(2) button');
  verifier('Toucher un jour de la liste ouvre ce jour', ['Mardi 22 décembreAujourd\'hui', true], [await texte(p, 'seances-tete'), await p.isChecked('[name=seances-vue][value=jour]')]);
  await p.click('#seances-tete button');
  for (let i = 0; i < 10; i++) await p.click('#seances-apres');
  verifier('Semaines à venir : jusqu\'à la première du cycle suivant', ['Semaine 2/10', true], [await texte(p, 'seances-semaine'), await p.isDisabled('#seances-apres')]);
  await p.click('#seances-tete button'); await p.click('#seances-apres');
  verifier('Semaine 3 prévue : 108 ÷ (1 + 10 ÷ 30) = 81 → 80 kg, une répétition de plus', ['Force APrévision', 'Squat4 × 980kg', 0], [court(await p.textContent('#seances-contenu .tete-bloc')), court(await p.textContent('#seances-contenu .fiches button')), await p.locator('#seances-contenu .bouton').count()]);
  await exercice(p, 1);
  verifier('Prévision : charge en grand, rien à valider', [['80 kg', '9 répétitions'], 'Force A · prévision', false, false], [await grand(p), await texte(p, 'exo-seance'), await p.isVisible('#exo-saisie'), await p.isVisible('#exo-valider')]);
  await p.click('#fen-exo [data-fermer]'); await p.click('#seances-tete button');

  /* ---------- 2. Un exercice, série par série ---------- */
  await exercice(p, 1);
  verifier('Toucher le squat : charge et répétitions en grand', [['80 kg', '8 répétitions'], 'Squat', 'Exercice 1/4', 'Série 1 sur 4', 'Garde 3 rép. en réserve.'], [await grand(p), await texte(p, 'exo-nom'), await texte(p, 'exo-rang'), await texte(p, 'exo-serie'), await texte(p, 'exo-conseil')]);
  const detail = await texte(p, 'exo-detail');
  verifier('Détail : départ, arrivée, objectif, dernière fois, muscles', [2, true, true, true], [await p.locator('#exo-detail .duo svg').count(), ...['Objectif4 × 8 à 80 kg', 'Dernière foisMar. 22 déc. : 4 × 8 à 77,5 kg', 'MusclesQuadriceps, Fessiers'].map((t) => detail.includes(t))]);
  verifier('Ouvrir un exercice ne commence pas la séance', null, await brouillon(p));
  await valider(p);
  verifier('Valider : série 1 faite, série 2 affichée', [['✓ 8', '8', '8', '8'], 'Série 2 sur 4'], [await series(p), await texte(p, 'exo-serie')]);
  await plus(p, 'charge', -1);
  verifier('Charge baissée de 2,5 kg : affichée en grand', ['77,5 kg', '8 répétitions'], await grand(p));
  await plus(p, 'reps', -1); await plus(p, 'reps', -1); await valider(p);
  verifier('6 répétitions à 77,5 kg notées, la charge suit sur les séries restantes', [['8|80', '6|77,5', '|77,5', '|77,5'], ['✓ 8', '✓ 6', '8', '8']], [(await brouillon(p)).exercices[0].series.map((s) => `${s.reps}|${s.charge}`), await series(p)]);
  await p.fill('#exo-reps', '0'); await valider(p);
  verifier('0 répétition : refus', ['Le nombre de répétitions doit dépasser 0.', '✓ 6'], [await texte(p, 'err-exo'), (await series(p))[1]]);
  await p.fill('#exo-reps', '7'); await p.fill('#exo-charge', '-5'); await valider(p);
  verifier('Charge négative : refus, rien d\'écrit', ['La charge ne peut pas être négative.', '|77,5'], [await texte(p, 'err-exo'), (await brouillon(p)).exercices[0].series.map((s) => `${s.reps}|${s.charge}`)[2]]);
  await p.fill('#exo-charge', '82,5');
  verifier('Charge tapée : le grand chiffre suit la frappe', '82,5 kg', (await grand(p))[0]);
  await p.press('#exo-charge', 'Enter');
  verifier('Entrée valide la série', ['7|82,5', 'Série 4 sur 4'], [(await brouillon(p)).exercices[0].series.map((s) => `${s.reps}|${s.charge}`)[2], await texte(p, 'exo-serie')]);
  await p.click('#exo-series button:nth-child(2)'); await plus(p, 'reps');
  verifier('Série déjà faite : retouchée, elle est corrigée tout de suite', ['7|77,5', 'Série suivante'], [(await brouillon(p)).exercices[0].series.map((s) => `${s.reps}|${s.charge}`)[1], await texte(p, 'exo-valider')]);
  await p.click('#exo-annuler');
  verifier('Annuler : la série redevient à faire', ['✓ 8', '8', '✓ 7', '8'], await series(p));
  await valider(p); await p.click('#exo-series button:nth-child(4)'); await valider(p);
  verifier('Exercice fini : bouton vers le suivant', 'Exercice suivant', await texte(p, 'exo-valider'));
  await p.click('#exo-series button:nth-child(5)');
  verifier('« + » : une cinquième série, à faire', [['✓ 8', '✓ 8', '✓ 7', '✓ 8', '8'], 'Série 5 sur 5'], [(await series(p)).slice(0, 5), await texte(p, 'exo-serie')]);
  await p.reload(); await p.click('[data-partie=seances]'); await vue(p, 1); /* la vue « Semaine » choisie plus haut est gardée */
  verifier('Application fermée en pleine séance : jour, avancement et charge retrouvés', ['Force A4/12 séries', 'Squat4/5 séries82,5kg', 'Reprendre'], [court(await p.textContent('#seances-contenu .tete-bloc')), court(await p.textContent('#seances-contenu .fiches button')), await p.textContent('#seances-contenu .actions .bouton')]);
  if (captures) await p.screenshot({ path: captures + '/81-reprise.png', fullPage: true });
  await bouton(p, 'Reprendre');
  verifier('Reprendre : là où la séance s\'est arrêtée', ['Squat', 'Série 5 sur 5'], [await texte(p, 'exo-nom'), await texte(p, 'exo-serie')]);
  await valider(p); await valider(p);
  verifier('Tractions : poids du corps en grand', [['PDC', '9 répétitions'], 'Exercice 2/4'], [await grand(p), await texte(p, 'exo-rang')]);
  await valider(p); await valider(p); await valider(p); await valider(p);
  verifier('Curl pupitre : charge inconnue', [['? kg', '10 répétitions'], '?'], [await grand(p), await p.getAttribute('#exo-charge', 'placeholder')]);
  await valider(p);
  verifier('... demandée, jamais inventée', ['Note la charge, ou 0 pour le poids du corps.', ['10', '10']], [await texte(p, 'err-exo'), (await series(p)).slice(0, 2)]);
  await p.fill('#exo-charge', '20'); await valider(p); await valider(p); await valider(p);
  verifier('Planche : en secondes, par pas de 5', ['30 secondes', 'Secondes', '35'], [(await grand(p))[1], await texte(p, 'exo-reps-nom'), await (async () => { await plus(p, 'reps'); return p.inputValue('#exo-reps'); })()]);
  await valider(p); await valider(p);
  verifier('Dernière série faite : fin de séance', 'Terminer la séance', await texte(p, 'exo-valider'));
  await valider(p);
  verifier('Terminer : durée demandée, tout est coché', ['muscu-duree', '12/12 séries', false], [await p.evaluate(() => document.activeElement.id), await texte(p, 'muscu-avance'), await p.isVisible('#fen-exo')]);
  await p.click('#muscu-exercices .exo:nth-child(2) .exo-titre');
  verifier('Depuis le tableau, le nom d\'un exercice ouvre la même page', ['Tractions', ['✓ 9', '✓ 8', '✓ 7']], [await texte(p, 'exo-nom'), (await series(p)).slice(0, 3)]);
  await p.click('#fen-exo [data-fermer]');
  await p.fill('#muscu-duree', '70'); await p.click('#form-muscu button[type=submit]');
  const notee = (await etatDe(p)).seances.at(-1);
  verifier('Séance enregistrée, série par série', ['2026-12-29', [[8, 80], [8, 77.5], [7, 82.5], [8, 82.5], [8, 82.5]], [35, 30], null], [notee.date, notee.exercices[0].series.map((s) => [s.reps, s.chargeKg]), notee.exercices[3].series.map((s) => s.reps), await brouillon(p)]);
  verifier('Le calendrier la marque faite', ['M29✓', 'Force AFaite'], [await p.textContent('#seances-jours button:nth-child(2)'), court(await p.textContent('#seances-contenu .tete-bloc'))]);
  await exercice(p, 1);
  verifier('Exercice d\'une séance faite : ce qui a été soulevé, puis la suite', [['80 kg', '8 répétitions'], 'Corriger', true], [await grand(p), await texte(p, 'exo-valider'), (await texte(p, 'exo-detail')).includes('Ensuite4 × ')]);
  await valider(p);
  verifier('Corriger : ouvre le tableau de cette séance', ['Modifier la séance', '70'], [await texte(p, 'muscu-titre'), await p.inputValue('#muscu-duree')]);
  await p.click('#fen-muscu [data-fermer]');

  /* ---------- 3. Autres jours, autres séances ---------- */
  const a = await ouvrir(etat([]));
  await exercice(a, 1); await valider(a); await a.click('#fen-exo [data-fermer]');
  await jour(a, 4); await exercice(a, 1);
  verifier('Autre séance pendant qu\'une est en cours : visible, sans rien écraser', [['100 kg', '8 répétitions'], '« Force A » n\'est pas encore enregistrée. Termine-la avant de noter Force B.', false, 'Reprendre Force A'], [await grand(a), await texte(a, 'exo-message'), await a.isVisible('#exo-saisie'), await texte(a, 'exo-valider')]);
  await valider(a);
  verifier('... et la première se reprend en un geste', ['Force A', '1/11 séries'], [await texte(a, 'muscu-titre'), await texte(a, 'muscu-avance')]);
  await a.click('#muscu-vider'); await a.click('#fen-muscu [data-fermer]');
  await jour(a, 4); await bouton(a, 'Faire aujourd\'hui'); await valider(a); await valider(a); await valider(a); await valider(a);
  await a.fill('#muscu-duree', '30'); await a.click('#form-muscu button[type=submit]');
  verifier('Séance de jeudi faite mardi : notée au 29', ['2026-12-29', 'Force B'], [(await etatDe(a)).seances[0].date, (await etatDe(a)).seances[0].nom]);
  await jour(a, 4);
  verifier('... jeudi renvoie à mardi', ['Force BFaite mardi 29 décembre.VoirLa refaireSupprimer'], await cartes(a));
  await bouton(a, 'Voir');
  verifier('« Voir » : retour au jour de la séance', ['Aujourd\'hui', ['Force A', 'Force B']], [await texte(a, 'seances-tete'), await a.locator('#seances-contenu h2').allTextContents()]);
  await a.click('#seances-avant'); await jour(a, 2);
  verifier('Semaine 1 oubliée', ['Force ANon faiteAvec un amiComptée comme non faite : mêmes objectifs la fois suivante.Faite comme prévuNoter après coupModifierSupprimer'], await cartes(a));
  await bouton(a, 'Noter après coup');
  verifier('Notée après coup : date et objectif de cette semaine-là (108 ÷ 1,4 = 77,5 kg)', ['2026-12-22', '77,5', '8'], [await a.inputValue('#muscu-date'), await a.inputValue('#muscu-exercices .charge'), await a.getAttribute('#muscu-exercices .reps', 'placeholder')]);
  await a.click('#fen-muscu [data-fermer]'); await jour(a, 1); await bouton(a, 'Noter après coup');
  verifier('Course oubliée : à sa date', ['2026-12-21', 'Footing'], [await a.inputValue('#course-date'), await a.inputValue('#course-nom')]);
  await a.click('#fen-course [data-fermer]'); await jour(a, 5); await a.click('#nouvelle-muscu');
  verifier('Autre séance : à la date du jour choisi', '2026-12-25', await a.inputValue('#muscu-date'));
  await a.click('#fen-muscu [data-fermer]');

  const l = await ouvrir(etat([], null));
  verifier('Sans programme : les semaines suivantes restent ouvertes, pour y ajouter des séances', ['Cette semaine', 'Aucune séance.', false, false], [await texte(l, 'seances-semaine'), await texte(l, 'seances-contenu'), await l.isVisible('#plan-ouvrir'), await l.isDisabled('#seances-apres')]);
  await l.click('#nouvelle-muscu'); await l.click('#muscu-ajouter'); await l.fill('#bibliotheque-mot', 'Pompes'); await l.click('#bibliotheque-liste label:has(strong:text-is("Pompes"))'); await l.click('#bibliotheque-valider');
  await l.click('#muscu-exercices .exo-titre');
  verifier('Séance libre : répétitions à noter', ['PDC', 'Répétitions à noter'], await grand(l));
  await l.fill('#exo-reps', '15'); await valider(l);
  verifier('... la série suivante propose les mêmes répétitions', ['Série 2 sur 3', '15'], [await texte(l, 'exo-serie'), await l.inputValue('#exo-reps')]);
  await l.click('#exo-modifier');
  verifier('Renommer ou retirer : réglages de l\'exercice dans le tableau', [true, 'Pompes'], [await l.isVisible('#muscu-exercices .exo-detail'), await l.inputValue('#muscu-exercices .exo-nom')]);
  await l.click('#muscu-exercices .exo-titre'); await l.click('#fen-muscu [data-fermer]');
  await l.waitForSelector('#seances-contenu .repas'); /* l'écran se redessine juste après la fermeture */
  verifier('Séance libre en cours : proposée aujourd\'hui', ['Musculation1/3 sériesPompes1/3 sériesPDCReprendreTableauSupprimer la saisie'], await cartes(l));

  const neuf = [[8, 77.5], [8, 80], [9, 80], [6, 82.5], [6, 85], [5, 65], [5, 87.5], [4, 90], [3, 92.5]].map(([r, c], i) => muscu('n' + i, new Date(Date.UTC(2026, 9, 27 + 7 * i)).toISOString().slice(0, 10), 'Force A', [['Squat', c, r, r, r, r]]));
  const m = await ouvrir(etat(neuf, { ...PLAN, debut: '2026-10-26', modifieLe: '2026-10-26' })); /* 29 décembre : semaine 10 */
  await exercice(m, 1); await m.click('#exo-series button:nth-child(4)');
  verifier('Semaine 10, dernière série au maximum', [['95 kg', '3 répétitions ou plus'], '3', true], [await grand(m), await m.inputValue('#exo-reps'), (await texte(m, 'exo-conseil')).startsWith('Dernière série')]);
  await plus(m, 'reps'); await plus(m, 'reps'); await valider(m);
  verifier('... 5 répétitions réussies, notées', '✓ 5', (await series(m))[3]);
  await m.click('#fen-exo [data-fermer]');
  await m.clock.setFixedTime(new Date(2026, 11, 30, 0, 10)); await m.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  verifier('Passage de minuit : aujourd\'hui devient mercredi, la séance commencée la veille reste proposée', ['Aujourd\'hui', 'M30', true], [await texte(m, 'seances-tete'), (await m.textContent('#seances-jours .jour-meme')).slice(0, 3), (await cartes(m))[0].includes('Commencée mardi 29 décembre.')]);

  /* ---------- 4. Affichage ---------- */
  const long = etat([...SEMAINE_1, FOOTING], { ...PLAN, texte: TEXTE.replace('Curl pupitre : 2 × 10-15', 'Élévations latérales penchées à la poulie basse : 7 × 12-15 à 112,5 kg, superset avec le tirage') });
  await Promise.all([[320, 568, 'light'], [360, 740, 'dark'], [390, 844, 'light'], [720, 900, 'dark']].map(async ([largeur, hauteur, theme]) => {
    const x = await ouvrir(long, { viewport: { width: largeur, height: hauteur }, colorScheme: theme });
    const deborde = () => x.evaluate(() => { const f = [...document.querySelectorAll('dialog[open]')].at(-1) || document.querySelector('main'); return Math.max(0, document.documentElement.scrollWidth - innerWidth) + [f, ...f.querySelectorAll('button, h2, strong, small, .poids, .cible, .bloc, dd, input, .exo-vise')].filter((e) => e.clientWidth > 0 && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).length; });
    const r = [await deborde()]; await vue(x, 2); r.push(await deborde()); await vue(x, 1); await exercice(x, 3); await plus(x, 'charge'); r.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/82-exercice-${largeur}-${theme}.png` });
    const cotes = await x.evaluate(() => [[...document.querySelectorAll('#seances-jours button, .pas button, .pastilles button, .fiches button')].filter((e) => e.offsetParent).every((e) => { const b = e.getBoundingClientRect(); return b.width >= 36 && b.height >= 56; }), document.querySelector('#exo-valider').getBoundingClientRect().bottom <= innerHeight]);
    verifier(`Largeur ${largeur} px : débordements (jour, semaine, exercice)`, [0, 0, 0], r);
    verifier(`${largeur} × ${hauteur} : boutons larges au doigt, « Valider » visible sans défiler`, [true, hauteur > 600], cotes);
  }));
  verifier('Erreurs JavaScript sur tous les parcours', [], pages.flatMap((x) => x.erreurs));
  terminer();
  await navigateur.close();
})();
