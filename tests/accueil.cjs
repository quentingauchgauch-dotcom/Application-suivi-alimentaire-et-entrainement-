/* Tests de l'accueil et du calendrier du mois. Lancer : node tests/accueil.cjs. CAPTURES=dossier pour des images.
   Données inventées. Aujourd'hui : mardi 29 décembre 2026. Les valeurs attendues sont calculées à la main, hors du code. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;
const jour = (k) => new Date(Date.UTC(2026, 11, 29 + k)).toISOString().slice(0, 10);
const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const course = (id, date, nom, distanceKm, dureeMin, deniveleM = null) => ({ id, date, type: 'course', nom, dureeMin, met: null, course: { distanceKm, deniveleM } });
const muscu = (id, date, nom, exercices) => ({ id, date, type: 'muscu', nom, dureeMin: 60, met: null, intensite: 'classique', exercices: exercices.map(([n, kg, ...reps]) => ({ nom: n, series: reps.map((r) => ({ reps: r, chargeKg: kg })) })) });
const PLAN = { texte: 'Lundi : Footing 8 km\nMardi : Force A\nSquat : 4 × 8 à 80 kg\nRowing barre : 3 × 8-12 à 60 kg\nJeudi : Force B\nDéveloppé couché : 4 × 8 à 60 kg\nDimanche : Repos', modifieLe: jour(-1), debut: jour(-1), semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
const etat = (seances = [], programme = null, autres = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme, jours: {}, reglages: { dernierExport: null, prenom: 'Camille' }, ...autres });

(async () => {
  const navigateur = await chromium.launch();
  const pages = [];
  const ouvrir = async (e, { contexte, heure = new Date(2026, 11, 29, 18) } = {}) => {
    const p = await ouvrirPage(navigateur, { captures, contexte, avant: async (x) => {
      await x.clock.setFixedTime(heure);
      await x.addInitScript((t) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', t); }, JSON.stringify(e));
    } });
    pages.push(p);
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const tableau = (p, id) => p.$$eval(`#${id} tbody tr`, (l) => l.map((tr) => [...tr.cells].map((c) => c.textContent.replace(/[\u00a0\u202f]/g, ' '))));
  const mois = (p, n) => p.click(`#seances-mois button:nth-of-type(${n})`);

  /* ---------- 1. Accueil sans rien ---------- */
  const v = await ouvrir(etat());
  verifier('L\'application s\'ouvre sur l\'accueil', [true, 'Bonjour Camille'], [await v.isVisible('#ecran-accueil'), await texte(v, 'accueil-titre')]);
  verifier('Reste du jour : 1 730 × 1,4 = 2 422 kcal, 75 × 1,8 = 135 g', ['2 422', 'à manger · 135 g de protéines'], [await texte(v, 'accueil-kcal'), await texte(v, 'accueil-detail')]);
  verifier('Rien de noté : chaque bloc dit quoi faire', [true, true, true], [(await texte(v, 'accueil-jour')).includes('Aucune séance prévue.'), (await texte(v, 'accueil-force')).includes('Note une séance'), (await texte(v, 'accueil-courses')).includes('Note une course')]);
  const neuf = await ouvrir({ ...etat(), profils: [], pesees: [] });
  verifier('Premier lancement : le profil d\'abord', [true, false], [await neuf.isVisible('#ecran-profil'), await neuf.isVisible('#ecran-accueil')]);

  /* ---------- 2. Accueil rempli ---------- */
  const COURSES = [course('dix', jour(-9), '10 km', 10, 50), course('foot', jour(-5), 'Footing', 8, 48, 100)];
  const p = await ouvrir(etat([...COURSES, muscu('a', jour(-7), 'Autre', [['Squat', 80, 8, 8, 8, 8]]), muscu('b', jour(-1), 'Séance libre', [['Soulevé de terre', 100, 5, 5, 5]])], PLAN));
  verifier('Séance du jour, avec le premier exercice : 8 répétitions, 4 en réserve : 101,3 ÷ (1 + 12 ÷ 30) = 72,4 → 72,5 kg', true, (await texte(p, 'accueil-jour')).includes('Force ASquat 4 × 8 à 72,5 kg'));
  verifier('Un seul bouton rouge : commencer', ['Commencer Force A'], await p.locator('#ecran-accueil .bouton:not(.second):visible').allTextContents());
  const force = await tableau(p, 'accueil-force');
  verifier('Force aujourd\'hui : 80 × (1 + 8 ÷ 30) = 101 kg ; 100 × (1 + 5 ÷ 30) = 117 ; développé couché au programme mais jamais validé', [['Développé couché barre', 'À noter'], ['Squat', '≈ 101 kg'], ['Soulevé de terre', '≈ 117 kg']], force.map((l) => l.slice(0, 2)));
  verifier('Squat validé une fois en une semaine, avant ce plan : 101,3 + 5 = 106 kg ; soulevé de terre hors programme : pas de prévision', ['Le 7 mars', '≈ 106 kg', '–'], [court(await p.locator('#accueil-force th').last().textContent()), force[1][2], force[2][2]]);
  const debute = await ouvrir(etat([muscu('a', jour(0), 'Force A', [['Squat', 72.5, 8, 8, 8, 8]])], PLAN));
  verifier('Première séance du plan validée, 72,5 × (1 + 12 ÷ 30) = 101 kg : prévision de fin de cycle, 101 + 5 = 106 kg le 7 mars', [['Exercice', "Aujourd'hui", 'Le 7 mars'], ['Développé couché barre', 'À noter', '–'], ['Squat', '≈ 101 kg', '≈ 106 kg'], ['Soulevé de terre', 'À noter', '–']], [(await debute.locator('#accueil-force th').allTextContents()).map(court), ...(await tableau(debute, 'accueil-force'))]);
  verifier('Courses, d\'après 10 km en 50 min', [['5 km', '≈ 23:504:45 /km'], ['10 km', '≈ 50:005:00 /km'], ['Semi', '≈ 1 h 515:15 /km']], (await tableau(p, 'accueil-courses')).slice(0, 3));
  verifier('Marathon : la fourchette d\'un coureur sur deux', true, /^≈ 4 h \d\d4:\d\d à 4:\d\d$/.test((await tableau(p, 'accueil-courses'))[3][1]));
  verifier('Course de référence citée', 'D\'après 10 km en 50:00 le 20 déc.', (await p.locator('#accueil-courses .discret').allTextContents()).map(court)[0].replace(/ 2026$/, ''));
  verifier('Cette semaine : 1 séance sur 3', ['1/3', '0 km', '75 kg'], (await p.locator('#accueil-semaine dd').allTextContents()).map((x) => court(x).replace(/faites|dernière pesée/, '')).filter(Boolean));
  await p.click('[data-partie=journal]');
  verifier('Même reste que dans le Journal', await texte(p, 'accueil-kcal'), await texte(p, 'reste-kcal'));
  await p.click('[data-partie=accueil]');
  if (captures) await p.screenshot({ path: captures + '/a1-accueil.png', fullPage: true });
  await p.click('#accueil-jour .bouton.large');
  verifier('Commencer : la page du premier exercice s\'ouvre', [true, 'Squat'], [await p.isVisible('#fen-exo'), await texte(p, 'exo-nom')]);
  await p.click('#exo-valider'); await p.click('#fen-exo [data-fermer]'); await p.click('[data-partie=accueil]');
  verifier('Séance commencée : reprendre depuis l\'accueil', ['Reprendre Force A'], await p.locator('#ecran-accueil .bouton:not(.second):visible').allTextContents());

  const lignesForce = async (seances, texteProgramme) => { const x = await ouvrir(etat(seances, texteProgramme && { ...PLAN, texte: texteProgramme })); return (await tableau(x, 'accueil-force')).map((l) => l.slice(0, 2)); };
  verifier('Développé couché sans donnée : la ligne reste, « À noter »', [['Développé couché barre', 'À noter'], ['Squat', '≈ 101 kg'], ['Soulevé de terre', 'À noter']], await lignesForce([muscu('a', jour(-7), 'A', [['Squat', 80, 8]])]));
  verifier('Autres écritures reconnues : 60 kg × 8 = 76 kg', Array(8).fill('≈ 76 kg'), await Promise.all(['Développé couché à la barre', 'Développer coucher', 'DC barre', 'développé couché (barre)', 'Développé couché barre plat', 'Developpe couche barre libre', 'Bench press', 'Développé couché barre'].map(async (n) => (await lignesForce([muscu('a', jour(-7), 'A', [[n, 60, 8]])]))[0][1])));
  verifier('Haltères, incliné et machine : comptés à part', Array(3).fill('À noter'), await Promise.all(['Développé couché haltères', 'Développé incliné', 'Chest press'].map(async (n) => (await lignesForce([muscu('a', jour(-7), 'A', [[n, 60, 8], ['Squat', 80, 8]])]))[0][1])));
  verifier('Charge écrite au programme, rien de validé : aucune performance affichée', [], await lignesForce([], 'Mardi : Haut\nDéveloppé couché barre : 75 kg'));

  /* ---------- 3. Conseils du jour ---------- */
  const conseil = async (e, h) => { const x = await ouvrir(e, h); return (await x.locator('#accueil-jour .discret').allTextContents()).map(court); };
  const SEMI = { id: 'o', type: 'course', nom: 'Semi', debut: jour(-60), distanceKm: 21.0975, deniveleM: null, tempsMin: null, jours: [0, 2, 5], depart: { km: 20, longue: 12 } };
  verifier('Course demain : repos', ['Demain : Semi. Repos, et matériel prêt.'], await conseil(etat(COURSES, PLAN, { objectifs: [{ ...SEMI, date: jour(1) }] })));
  verifier('Course dans 3 jours, squat prévu : éviter', ['Semi dans 3 jours : évite les jambes lourdes.'], await conseil(etat(COURSES, PLAN, { objectifs: [{ ...SEMI, date: jour(3) }] })));
  verifier('Test de squat dans 2 jours : laisser l\'exercice de côté', ['Squat 110 kg dans 2 jours : laisse cet exercice de côté.'], await conseil(etat([], PLAN, { objectifs: [{ id: 'k', type: 'muscu', nom: 'Squat 110 kg', debut: jour(-60), date: jour(2), exercice: 'Squat', chargeKg: 110, reps: 1, departKg: 100 }] })));
  verifier('Jour ordinaire : aucun conseil', [], await conseil(etat([], PLAN)));

  /* ---------- 4. Calendrier du mois ---------- */
  const m = await ouvrir(etat([...COURSES, muscu('a', jour(-7), 'Force A', [['Squat', 80, 8, 8, 8, 8]])], PLAN, { objectifs: [{ ...SEMI, debut: jour(0), date: '2027-02-14' }] }));
  await m.click('[data-partie=seances]');
  verifier('Le mois s\'ouvre par défaut', ['Décembre 2026', '3 séances faites', 31], [await texte(m, 'seances-semaine'), await texte(m, 'seances-dates'), await m.locator('#seances-mois button').count()]);
  verifier('Le 1er décembre 2026 est un mardi : une case vide avant', [['L', 'M', 'M', 'J', 'V', 'S', 'D', ''], '1'], await m.evaluate(() => { const c = [...document.getElementById('seances-mois').children]; const n = c.findIndex((x) => x.tagName === 'BUTTON'); return [c.slice(0, n).map((x) => x.textContent), c[n].querySelector('strong').textContent]; }));
  verifier('Aujourd\'hui marqué et choisi, séance d\'hier non faite, séance du 22 faite', [true, 'true', '✓'], await m.evaluate(() => { const b = document.querySelectorAll('#seances-mois button'); return [b[28].classList.contains('jour-meme'), b[28].getAttribute('aria-pressed'), b[21].querySelector('i').textContent]; }));
  verifier('Chaque jour se lit à voix haute', 'Mardi 22 décembre : Force A, faite', court(await m.getAttribute('#seances-mois button:nth-of-type(22)', 'aria-label')));
  await mois(m, 31);
  verifier('Jeudi 31 : la séance s\'affiche sous le calendrier', ['Jeudi 31 décembre', 'Force B', true], [court(await m.textContent('#seances-tete h2')), court(await m.textContent('#seances-contenu .repas:nth-child(1) h2')), (await texte(m, 'seances-contenu')).includes('Développé couché4 × 855kg')]);
  await m.click('#seances-contenu .fiches button');
  verifier('Choisir l\'exercice : charge en grand, 76 ÷ 1,4 = 54,3 → 55 kg', ['55', '8 répétitions'], [await texte(m, 'exo-poids'), await texte(m, 'exo-vise')]);
  if (captures) await m.screenshot({ path: captures + '/a2-exercice.png' });
  await m.click('#fen-exo [data-fermer]'); await m.click('#seances-apres');
  verifier('Mois suivant', ['Janvier 2027', 31], [await texte(m, 'seances-semaine'), await m.locator('#seances-mois button').count()]);
  await mois(m, 14);
  verifier('Le 14 janvier : charge prévue ce jour-là, sans pouvoir la noter', [true, 0], [/Force B.*Développé couché4 × \d+[\d,]+kg/.test(await texte(m, 'seances-contenu')), await m.locator('#seances-contenu .bouton').count()]);
  await m.click('#seances-apres'); await mois(m, 14);
  verifier('Jour J : drapeau et distance', [1, true], [await m.locator('#seances-mois button:nth-of-type(14) .drapeau').count(), (await texte(m, 'seances-contenu')).includes('Semi')]);
  verifier('Février 2027 : 28 jours, lundi le 1er', [28, 7], await m.evaluate(() => { const c = [...document.getElementById('seances-mois').children]; return [c.filter((x) => x.tagName === 'BUTTON').length, c.findIndex((x) => x.tagName === 'BUTTON')]; }));
  if (captures) await m.screenshot({ path: captures + '/a3-mois.png', fullPage: true });
  await m.click('#seances-tete button');
  verifier('Retour à aujourd\'hui', ['Décembre 2026', "Aujourd'hui"], [await texte(m, 'seances-semaine'), court(await m.textContent('#seances-tete h2'))]);
  await m.click('#seances-vue label:nth-child(1)'); await m.reload(); await m.click('[data-partie=seances]');
  verifier('La vue choisie est gardée', ['jour', false], [(await etatDe(m)).reglages.vueSeances, await m.isVisible('#seances-mois')]);
  for (let i = 0, fin = false; i < 15 && !fin; i++) { await m.evaluate(() => choisirVue('mois')); fin = await m.isDisabled('#seances-apres'); if (!fin) await m.click('#seances-apres'); }
  verifier('Limite : le mois de la dernière semaine consultable, 70 jours plus tard', 'Mars 2027', await texte(m, 'seances-semaine'));
  const clavier = await ouvrir(etat(COURSES, PLAN)); await clavier.click('[data-partie=seances]');
  await clavier.focus('#seances-mois button:nth-of-type(24)'); await clavier.keyboard.press('Enter');
  verifier('Au clavier : le jour s\'ouvre et garde le focus', ['Jeudi 24 décembre', '24'], [court(await clavier.textContent('#seances-tete h2')), await clavier.evaluate(() => document.activeElement.querySelector('strong').textContent)]);

  /* ---------- 5. Changement de jour et formats d'écran ---------- */
  const nuit = await ouvrir(etat([], PLAN), { heure: new Date(2026, 11, 29, 23, 50) });
  await nuit.clock.setFixedTime(new Date(2026, 11, 30, 0, 10)); await nuit.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  verifier('Application rouverte après minuit : le jour change', true, (await texte(nuit, 'accueil-jour')).includes('Prochaine séance jeudi 31 décembre : Force B.'));
  for (const largeur of [320, 390, 720]) {
    const x = await ouvrir(etat([...COURSES, muscu('a', jour(-7), 'Force A', [['Développé couché', 80, 8]])], PLAN, { objectifs: [{ ...SEMI, nom: 'Semi-marathon international de la ville', date: '2027-02-14' }] }), { contexte: { viewport: { width: largeur, height: 844 } } });
    const deborde = () => x.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('main > section:not([hidden]) :is(.repas, table, .tete-bloc, .mois)')].some((e) => e.getBoundingClientRect().right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 1)), l = [await deborde()];
    await x.click('[data-partie=seances]'); l.push(await deborde());
    verifier(`Largeur ${largeur} px : aucun débordement`, [false, false], l);
    await x.click('[data-partie=accueil]'); await x.click('#accueil-objectifs li button');
    verifier(`Largeur ${largeur} px : distances du plan sur une seule ligne`, [], await x.evaluate(() => [...document.querySelectorAll('#suivi-plan td:nth-child(2), #suivi-plan td:nth-child(3), #suivi-plan th')].filter((c) => { const t = document.createTreeWalker(c, NodeFilter.SHOW_TEXT).nextNode(), r = document.createRange(); if (!t) return false; r.selectNodeContents(t); return r.getClientRects().length > 1; }).map((c) => c.textContent)));
  }

  verifier('Aucune erreur JavaScript', [], pages.flatMap((x) => x.erreurs));
  await navigateur.close();
  terminer();
})();
