/* Tests du plan sur plusieurs semaines, exercices en double progression et courses (cycle de force : tests/cycle.cjs) : progression selon les séances faites. Lancer : node tests/plan.cjs
   Programme inventé. Aujourd'hui : mardi 22 décembre 2026, semaine 4 d'un cycle de 10 commencé le lundi 30 novembre. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const PROFIL = { depuis: '2026-10-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-10-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const TEXTE = `Lundi : Footing 8 km
Mardi : Force A
Squat : 3 × 6-8 à 80 kg, +5 kg, double progression
Crunch : 15 kg
Jeudi : VMA 6 km
Vendredi : Force B
Squat : 3 × 6-8 à 60 kg, +5 kg, double progression
Samedi : Grand tour 12,5 km, 250 m D+
Dimanche : Repos`;
const PLAN = { texte: TEXTE, modifieLe: '2026-11-30', debut: '2026-11-30', semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
let n = 0;
const muscu = (date, nom, exercices) => ({ id: 'm' + n++, date, type: 'muscu', nom, dureeMin: 60, met: null, intensite: 'classique', exercices: exercices.map(([e, charge, ...reps]) => ({ nom: e, series: reps.map((x) => ({ reps: x, chargeKg: charge })) })) });
const course = (date, nom, distanceKm, deniveleM = null) => ({ id: 'c' + n++, date, type: 'course', nom, dureeMin: distanceKm * 6, met: null, course: { distanceKm, deniveleM } });
const etat = (seances = [], programme = PLAN) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-10-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme, reglages: { dernierExport: null, vueSeances: 'jour' } });
const TROIS_SEMAINES = [
  muscu('2026-12-01', 'Force A', [['Squat', 80, 8, 8, 8], ['Crunch', 15, 15, 15, 15]]), course('2026-12-01', 'Footing', 8),
  muscu('2026-12-08', 'Force A', [['Squat', 85, 6, 6, 6], ['Crunch', 17, 10, 10, 10]]), course('2026-12-08', 'Footing', 8.4),
  muscu('2026-12-15', 'Force A', [['squat', 85, 7, 7, 7], ['Crunch', 17, 9, 10, 10]]), course('2026-12-15', 'Footing', 6), course('2026-12-19', 'Grand tour', 12.5, 250), course('2026-12-17', 'VMA', 6)
];
const [S1, S4, S5, S6, S7] = ['2026-11-30', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'];

(async () => {
  const navigateur = await chromium.launch();
  const pages = [];
  const ouvrir = async (e, contexte) => {
    const p = await ouvrirPage(navigateur, { captures, contexte, avant: async (x) => {
      await x.clock.setFixedTime(new Date(2026, 11, 22, 18));
      await x.addInitScript((t) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', t); }, JSON.stringify(e));
    } });
    pages.push(p);
    await p.click('[data-partie=seances]');
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  /* Objectif d'un exercice ou d'une course pour une semaine : [charge ou km, répétitions ou D+, écart affiché] */
  const vise = (p, seance, exercice, lundi) => p.evaluate(([a, b, l]) => {
    const plan = planActif(), s = lireProgramme(plan.texte).seances.find((x) => x.nom === a);
    const w = b ? semaineExercice(plan, s, s.exercices.find((x) => x.nom === b), l) : semaineCourse(plan, s, l);
    if (w.etat !== 'prevu') return [w.etat, w.verdict || ''];
    return b ? [w.objectif[0].chargeKg, w.objectif.map((o) => o.reps).join('-'), texteEcart(w)] : [w.objectif.km, w.objectif.dplus, w.limite];
  }, [seance, exercice, lundi]);

  /* ---------- 1. Lecture ---------- */
  let p = await ouvrir(etat());
  verifier('« Squat : 3 × 6-8 à 80 kg, +5 kg » : plage et marge lues', [6, 8, 80, 5, ''], await p.evaluate(() => { const x = lireExercice('Squat : 3 × 6-8 à 80 kg, +5 kg'); return [x.repsMin, x.repsMax, x.chargeKg, x.pasKg, x.note]; }));
  verifier('Distances de départ, avec virgule, D+ et parenthèses', [['Grand tour', 12.5, 250, ''], ['EF', 8, null, ''], ['EF', 8, null, 'Facultatif']], await p.evaluate(() => ['Samedi : Grand tour 12,5 km, 250 m D+', 'Lundi : EF (8 km)', 'Lundi : EF 8 km (facultatif)'].map((t) => { const [s] = lireProgramme(t).seances; return [s.nom, s.distanceKm, s.deniveleM, s.note]; })));
  verifier('Marge par défaut : squat 90, couché 75, militaire 26, curl 8', [5, 2.5, 2, 1], await p.evaluate(() => [['Squat', 90], ['Développé couché', 75], ['Développé militaire', 26], ['Curl incliné', 8]].map(([a, b]) => pasParDefaut(a, b))));
  verifier('Plages proposées : squat, presse, élévations', [[6, 10], [8, 12], [10, 15]], await p.evaluate(() => ['Squat : 90 kg, double progression', 'Presse pieds écartés : 60 kg', 'Élévations latérales : 6 kg'].map((t) => { const r = reglageExercice(lireExercice(t)); return [r.min, r.max]; })));

  /* ---------- 2. Règle de progression ---------- */
  const suite = (ligne, fait, echecs = 0) => p.evaluate(([l, f, e]) => {
    const x = lireExercice(l), r = reglageExercice(x);
    const s = suiteExercice(r, Array.from({ length: r.series }, () => ({ reps: r.min, chargeKg: x.chargeKg })), f.map(([reps, chargeKg]) => ({ reps, chargeKg })), e);
    return [s.verdict, s.objectif.map((o) => `${o.reps}@${o.chargeKg}`).join(' ')];
  }, [ligne, fait, echecs]);
  const SQUAT = 'Squat : 3 × 6-8 à 80 kg, +5 kg, double progression';
  verifier('8, 8, 8 à 80 kg : toute la plage, +5 kg et retour à 6', ['charge', '6@85 6@85 6@85'], await suite(SQUAT, [[8, 80], [8, 80], [8, 80]]));
  verifier('8, 7, 6 : dans la plage, +1 répétition sans dépasser 8', ['reps', '8@80 8@80 7@80'], await suite(SQUAT, [[8, 80], [7, 80], [6, 80]]));
  verifier('7, 6, 5 : une série sous 6, on garde', ['maintien', '7@80 6@80 6@80'], await suite(SQUAT, [[7, 80], [6, 80], [5, 80]]));
  verifier('Deuxième échec de suite : 80 − 10 % arrondi aux pas de 5 kg', ['baisse', '6@70 6@70 6@70'], await suite(SQUAT, [[6, 80], [5, 80], [5, 80]], 1));
  verifier('Deux séries sur trois : objectif reporté', ['incomplet', '6@80 6@80 6@80'], await suite(SQUAT, [[8, 80], [8, 80]]));
  verifier('Charge plus lourde que prévu : on part de la charge réelle', ['reps', '7@90 7@90 7@90'], await suite(SQUAT, [[6, 90], [6, 90], [6, 90]]));
  verifier('Poids du corps, 3 × 12 réussis : lest de 2,5 kg', ['charge', '10@2.5 10@2.5 10@2.5'], await suite('Pompes : 3 × 10 PDC', [[12, 0], [12, 0], [12, 0]]));
  verifier('Dégressif : seule la première série décide', ['charge', '10@22 8@17 6@12'], await suite('Triceps : 3 × 10-12 à 20 kg, +2 kg, dégressif', [[12, 20], [8, 15], [6, 10]]));
  verifier('Marge de 0 kg : plafond, charge inchangée', ['plafond', '8@80 8@80 8@80'], await suite('Squat : 3 × 6-8 à 80 kg, +0 kg, double progression', [[8, 80], [8, 80], [8, 80]]));

  verifier('Échauffement noté : les 3 séries les plus lourdes comptent', ['8@80 7@80 8@80', '8@80 8@80 8@80', '10@20 8@15 6@10'], await p.evaluate(() => {
    const t = (d, l) => seriesDeTravail({ degressif: d }, d ? 2 : 3, l.map(([reps, chargeKg]) => ({ reps, chargeKg }))).map((o) => `${o.reps}@${o.chargeKg}`).join(' ');
    return [t(false, [[10, 40], [5, 60], [8, 80], [7, 80], [8, 80]]), t(false, [[8, 80], [8, 80], [8, 80], [4, 80]]), t(true, [[10, 20], [8, 15], [6, 10]])];
  }));

  /* ---------- 3. Répercussion d'une semaine sur l'autre ---------- */
  const q = await ouvrir(etat(TROIS_SEMAINES));
  verifier('Chaque fenêtre se ferme par une seule croix, au même endroit', true, await q.$$eval('dialog', (l) => l.every((d) => d.querySelectorAll('.tete .fermer[data-fermer]').length === 1 && d.querySelectorAll('[data-fermer]').length === 1)));
  const historique = () => q.$$eval('#seances-liste small', (l) => [l.length, l.every((x) => /^[A-Z][a-zé]{2}\. \d/.test(x.textContent))]);
  const cinq = await historique(); await q.evaluate(() => { document.getElementById('historique').open = true; }); await q.click('#seances-plus');
  verifier('Historique : 5 séances datées, puis toutes avec « Voir plus »', [[5, true], [TROIS_SEMAINES.length, true]], [cinq, await historique()]);
  verifier('Semaine affichée', 'Semaine 4/10', await texte(q, 'seances-semaine'));
  verifier('Squat semaine 4 : 7, 7, 7 à 85 faits, donc 8 à 85', [85, '8-8-8', '+1 rép.'], await vise(q, 'Force A', 'Squat', S4));
  verifier('Squat semaine 5, si réussi : 6 à 90', [90, '6-6-6', '+5 kg'], await vise(q, 'Force A', 'Squat', S5));
  verifier('Squat semaine 6, allégée : 2 séries à la charge suivante', [90, '6-6', 'Décharge'], await vise(q, 'Force A', 'Squat', S6));
  verifier('Squat semaine 7 : reprise à 7 répétitions', [90, '7-7-7', '+1 rép.'], await vise(q, 'Force A', 'Squat', S7));
  verifier('Crunch : une série à 9 pour 10 à 15, donc 10 à 17 à nouveau', [17, '10-10-10', 'À refaire'], await vise(q, 'Force A', 'Crunch', S4));
  verifier('Même exercice dans une autre séance : progression séparée', [60, '6-6-6', ''], await vise(q, 'Force B', 'Squat', S4));
  verifier('Footing : 8, 8,4 puis 6 km au lieu de 8,8 : 8,8 reporté', [8.8, null, ''], await vise(q, 'Footing', null, S4));
  verifier('Footing allégé : 8,8 → 9,2 → 9,7, puis 60 %', [5.8, null, ''], await vise(q, 'Footing', null, S6));
  verifier('Grand tour : 12,5 × 1,05 = 13 km, D+ proportionnel', [13, 260, ''], await vise(q, 'Grand tour', null, S4));
  verifier('Séance de vitesse : distance gardée', [6, null, ''], await vise(q, 'VMA', null, S5));
  verifier('Semaine 1 : faite pour Force A, non notée pour Force B', [['fait', 'charge'], ['manque', '']], [await vise(q, 'Force A', 'Squat', S1), await vise(q, 'Force B', 'Squat', S1)]);

  /* ---------- 4. À l'écran : noter, corriger, voir la suite changer ---------- */
  await q.click('#plan-ouvrir');
  verifier('Plan ouvert sur la semaine en cours', ['Semaine 4/10', '21 déc. – 27 déc.'], [await texte(q, 'plan-semaine'), await texte(q, 'plan-dates')]);
  if (captures) await q.screenshot({ path: captures + '/50-plan.png' });
  await q.click('#fen-plan [data-fermer]');
  await q.click('#seances-contenu [data-ouvre=tableau]');
  verifier('Objectif rappelé dans la séance', ['+1 rép.', 'Objectif : 3 × 8 à 85 kg'], [court(await q.textContent('#muscu-exercices .exo-prevu')), court(await q.textContent('#muscu-exercices .exo-avant')).split('\n')[0]]);
  if (captures) await q.screenshot({ path: captures + '/51-seance.png' });
  await q.fill('#muscu-duree', '60');
  await q.click('#form-muscu button[type=submit]');
  verifier('Rien de saisi : refus', ['Note au moins une série : tape tes répétitions, ou touche ✓.', 8], [await texte(q, 'err-muscu'), (await etatDe(q)).seances.length]);
  for (const b of await q.$$('#muscu-exercices .cocher')) await b.click();
  await q.click('#form-muscu button[type=submit]');
  verifier('Message après la séance', true, (await texte(q, 'annonce')).includes('Prochaine fois : 1 charge en hausse, 1 exercice à +1 rép.'));
  verifier('Semaine 5 : squat 6 à 90, crunch 11 à 17', [[90, '6-6-6', '+5 kg'], [17, '11-11-11', '+1 rép.']], [await vise(q, 'Force A', 'Squat', S5), await vise(q, 'Force A', 'Crunch', S5)]);
  await q.click('#seances-liste button:has-text("Force A")');
  await q.fill('#muscu-exercices .exo:first-child .serie:nth-child(3) .reps', '5');
  await q.click('#form-muscu button[type=submit]');
  verifier('Séance corrigée à 8, 8, 5 : la semaine 5 garde 85 kg', [85, '8-8-6', 'À refaire'], await vise(q, 'Force A', 'Squat', S5));
  await q.click('#plan-ouvrir');
  verifier('Le plan l\'explique', true, (await texte(q, 'plan-seances')).includes('Squat3 × 885 kg8, 8, 585 kgÀ refaire'));
  await q.click('#plan-avant');
  verifier('Semaine 3 : quatre séances faites, dont une course sans mot-clé reconnue à sa distance', [4, true], [await q.locator('#plan-seances .tete-bloc > span:text-is("Fait")').count(), (await texte(q, 'plan-seances')).includes('12,5 km · 250 m D+1:15:0013 km')]);
  await q.click('#plan-apres');
  await q.click('#plan-apres'); await q.click('#plan-apres');
  verifier('Semaine 6 : décharge', ['Semaine 6/10 · décharge', true], [await texte(q, 'plan-semaine'), (await texte(q, 'plan-dates')).endsWith('prévision')]);
  await q.selectOption('#plan-allegee', '0');
  verifier('Décharge désactivée : la semaine 6 redevient normale', ['Semaine 6/10', 3], [await texte(q, 'plan-semaine'), (await vise(q, 'Force A', 'Squat', S6))[1].split('-').length]);
  await q.selectOption('#plan-marge', '0');
  verifier('Marge des courses à 0 : la dernière distance réussie, 8,4 km, est gardée', [8.4, null, ''], await vise(q, 'Footing', null, S5));

  /* ---------- 5. Régler un exercice ---------- */
  const g = await ouvrir(etat(TROIS_SEMAINES));
  await g.click('#plan-ouvrir');
  await g.click('#plan-seances button:has-text("Squat")');
  verifier('Réglages préremplis avec l\'objectif actuel', ['3', '6', '8', '85', '5'], await Promise.all(['series', 'min', 'max', 'charge', 'pas'].map((c) => g.inputValue('#exercice-' + c))));
  await g.fill('#exercice-min', '9'); await g.click('#form-exercice button[type=submit]');
  verifier('Minimum au-dessus du maximum : refus', 'Le maximum de répétitions doit être au moins égal au minimum.', await texte(g, 'err-exercice'));
  await g.fill('#exercice-min', '6'); await g.fill('#exercice-pas', '-2'); await g.click('#form-exercice button[type=submit]');
  verifier('Marge négative : refus', 'La hausse doit être entre 0 et 50 kg.', await texte(g, 'err-exercice'));
  await g.fill('#exercice-pas', '2,5'); await g.click('#form-exercice button[type=submit]');
  verifier('Marge seule modifiée : ligne réécrite, historique gardé', ['Squat : 3 × 6-8 à 80 kg, +2,5 kg, double progression', [82.5, '8-8-8']], [(await etatDe(g)).programme.texte.split('\n')[2], [82.5, (await vise(g, 'Force A', 'Squat', S4))[1]]]);
  await g.click('#plan-seances button:has-text("Squat")');
  await g.fill('#exercice-charge', '100'); await g.click('#form-exercice button[type=submit]');
  verifier('Charge fixée à 100 kg : nouveau départ', [100, '6-6-6', ''], await vise(g, 'Force A', 'Squat', S4));
  verifier('Séances d\'avant le réglage : toujours affichées, sans décider de la suite', ['fait', 'ancien'], await vise(g, 'Force A', 'Squat', S1));
  await g.click('#fen-plan [data-fermer]'); await g.click('#nouvelle-course');
  await g.fill('#course-nom', 'Footing'); await g.fill('#course-distance', '8,8'); await g.fill('#course-m', '53'); await g.click('#form-course button[type=submit]');
  verifier('Course notée : distance de la semaine suivante annoncée, 8,8 × 1,05', true, (await texte(g, 'annonce')).includes('Semaine prochaine : 9,2 km'));
  await g.click('#nouvelle-course'); await g.fill('#course-nom', 'Footing'); await g.fill('#course-distance', '8,8'); await g.fill('#course-m', '53'); await g.click('#form-course button[type=submit]');
  verifier('Deux sorties du même nom dans la semaine : une seule hausse', [9.2, null, ''], await vise(g, 'Footing', null, S5));
  await g.click('#plan-ouvrir');
  verifier('L\'autre séance n\'est pas touchée', 'Squat : 3 × 6-8 à 60 kg, +5 kg, double progression', (await etatDe(g)).programme.texte.split('\n')[6]);
  await g.click('#fen-plan [data-fermer]'); await g.reload(); await g.click('[data-partie=seances]');
  verifier('Réglage conservé après rechargement', [100, '6-6-6', ''], await vise(g, 'Force A', 'Squat', S4));

  /* ---------- 6. Garde-fous ---------- */
  const [pause, pic, vieux, vide] = await Promise.all([
    etat([muscu('2026-11-17', 'Force A', [['Squat', 85, 7, 7, 7]]), course('2026-11-10', 'Footing', 10)], { ...PLAN, modifieLe: '2026-11-02', debut: '2026-11-02' }),
    etat([course('2026-11-07', 'Grand tour', 20), course('2026-12-15', 'Footing', 8)], { ...PLAN, modifieLe: '2026-11-02', debut: '2026-11-02' }),
    etat([], { texte: 'Mardi : Force A\nSquat : 80 kg, double progression', modifieLe: '2026-12-16' }),
    etat([], { ...PLAN, texte: 'Mardi : Footing\nVendredi : Libre' })
  ].map((e) => ouvrir(e)));
  verifier('Pause de 35 jours : 85 kg − 10 kg, retour à 6', [75, '6-6-6', '-10 kg'].map((v) => (v === '-10 kg' ? '−10 kg' : v)), await vise(pause, 'Force A', 'Squat', S4));
  verifier('Aucune course depuis 42 jours : 10,5 km × 70 %', [7.4, null, 'reprise'], await vise(pause, 'Footing', null, S4));
  verifier('Plus longue course récente 8 km : 21 km ramenés à 8,8', [8.8, null, 'plafond'], await vise(pic, 'Grand tour', null, S4));
  verifier('Programme enregistré avant cette version : le cycle de 10 semaines démarre cette semaine', ['Semaine 1/10', [80, '6-6-6', '']], [await texte(vieux, 'seances-semaine'), await vise(vieux, 'Force A', 'Squat', S4)]);
  await vide.click('#plan-ouvrir');
  verifier('Course sans distance ni historique : distance proposée, signalée comme telle', true, (await texte(vide, 'plan-seances')).includes('5 kmFacile. Distance proposée : ta première sortie la remplace.'));
  await vide.click('#fen-plan [data-fermer]'); await vide.click('#seances-contenu .bouton');
  verifier('... jamais remplie d\'office dans la saisie', ['Proposition : 5 km', ''], [await texte(vide, 'course-objectif'), await vide.inputValue('#course-distance')]);
  const refus = (changements) => p.evaluate((x) => { try { verifierEtat(x); return 'accepté'; } catch (err) { return err.message; } }, etat([], { ...PLAN, ...changements }));
  verifier('Import : plan valide accepté, cycle de 7 semaines ou date fausse refusés', ['accepté', 'Les réglages du plan sont invalides.', 'Les réglages du plan sont invalides.'], [await refus({}), await refus({ semaines: 7 }), await refus({ bases: { x: 'hier' } })]);

  /* ---------- 7. Tableau rempli pendant la séance ---------- */
  const t = await ouvrir(etat([], { ...PLAN, texte: 'Mardi : Force A\nSquat : 3 × 6-8 à 80 kg, double progression\nTirage : 4 × 10-12\nVendredi : Force B\nPresse : 60 kg' }));
  const colonne = (n, rang) => `#muscu-exercices .exo:nth-child(${n}) .serie:nth-child(${rang})`;
  const ligne = (n, classe) => t.$$eval(`#muscu-exercices .exo:nth-child(${n}) .${classe}`, (l) => l.map((x) => x.value).join('|'));
  await t.click('#plan-ouvrir');
  await t.click('#plan-seances button[aria-label="Noter Force A"]');
  verifier('« Noter » ouvre le tableau de la séance', ['Force A', '0/7 séries', false], [await texte(t, 'muscu-titre'), await texte(t, 'muscu-avance'), await t.isVisible('#fen-plan')]);
  await t.click(colonne(1, 1) + ' .cocher');
  verifier('✓ : la série est faite comme prévu', ['6||', '80|80|80', '1/7 séries'], [await ligne(1, 'reps'), await ligne(1, 'charge'), await texte(t, 'muscu-avance')]);
  await t.click(colonne(1, 1) + ' .cocher');
  verifier('Second appui : la série redevient à faire', ['||', 'false'], [await ligne(1, 'reps'), await t.getAttribute(colonne(1, 1) + ' .cocher', 'aria-pressed')]);
  await t.click(colonne(1, 1) + ' .cocher');
  await t.fill(colonne(1, 2) + ' .charge', '77,5'); await t.fill(colonne(1, 2) + ' .reps', '7');
  verifier('Charge changée en série 2 : la série 3 suit, la série 1 déjà faite ne bouge pas', ['80|77,5|77,5', '6|7|'], [await ligne(1, 'charge'), await ligne(1, 'reps')]);
  await t.click('#muscu-exercices .exo:nth-child(1) .exo-titre'); await t.click('#exo-modifier'); await t.click('#muscu-exercices .exo:nth-child(1) [data-action=ajouter-serie]');
  verifier('Série ajoutée : même charge, répétitions à faire', ['80|77,5|77,5|77,5', '6|7||', '6'], [await ligne(1, 'charge'), await ligne(1, 'reps'), await t.getAttribute(colonne(1, 4) + ' .reps', 'placeholder')]);
  await t.click('#muscu-exercices .exo:nth-child(1) [data-action=retirer-serie]');
  await t.reload(); await t.click('[data-partie=seances]');
  verifier('Application fermée en pleine séance : bouton de reprise', ['Reprendre', 'Force A2/7 séries'], [await t.textContent('#seances-contenu .actions .bouton'), court(await t.textContent('#seances-contenu .tete-bloc'))]);
  await t.click('#seances-contenu [data-ouvre=tableau]');
  verifier('... tout est encore là', ['80|77,5|77,5', '6|7|', '2/7 séries'], [await ligne(1, 'charge'), await ligne(1, 'reps'), await texte(t, 'muscu-avance')]);
  await t.click(colonne(2, 1) + ' .cocher'); await t.fill('#muscu-duree', '60'); await t.click('#form-muscu button[type=submit]');
  verifier('Charge inconnue laissée vide : demandée, jamais comptée comme poids du corps', ['Série 1 : Note la charge, ou 0 pour le poids du corps.', 0], [court(await t.textContent('#muscu-exercices .exo:nth-child(2) .erreur')), (await etatDe(t)).seances.length]);
  await t.fill(colonne(2, 1) + ' .charge', '45'); await t.press(colonne(2, 1) + ' .charge', 'Tab');
  verifier('Charge trouvée : reprise dans les séries suivantes', '45|45|45|45', await ligne(2, 'charge'));
  await t.click('#fen-muscu [data-fermer]');
  await t.click('#seances-jours button:nth-child(5)'); await t.click('#seances-contenu [data-ouvre=tableau]');
  verifier('Autre séance ouverte : la première n\'est pas perdue', ['« Force A » n\'est pas encore enregistrée.', 'Effacer et ouvrir Force B'], [await texte(t, 'muscu-repris'), await texte(t, 'muscu-vider')]);
  await t.click('#muscu-vider');
  const apres = await texte(t, 'muscu-titre');
  await t.click('#annonce button');
  verifier('Effacement annulable', ['Force B', 'Force A', '6|7|'], [apres, await texte(t, 'muscu-titre'), await ligne(1, 'reps')]);
  await t.click('#form-muscu button[type=submit]'); await t.click('#form-muscu button[type=submit]');
  verifier('Séance enregistrée : ce qui a été fait, série par série', [[[6, 80], [7, 77.5]], [[10, 45]]], (await etatDe(t)).seances[0].exercices.map((x) => x.series.map((v) => [v.reps, v.chargeKg])));
  await t.click('#plan-ouvrir');
  verifier('Le plan met le prévu face au fait', true, (await texte(t, 'plan-seances')).includes('ExercicePrévuFaitEnsuiteSquat3 × 680 kg6, 780 / 77,5 kgÀ refaire'));

  /* ---------- 8. Affichage ---------- */
  const lourd = etat(TROIS_SEMAINES, { ...PLAN, texte: TEXTE.replace('Crunch : 15 kg', 'Crunch : 15 kg\nÉlévations latérales <b>penchées</b> aux haltères : 4 × 12-15 à 12,5 kg, +1,25 kg, superset avec le développé') });
  await Promise.all([[320, 'light'], [390, 'dark'], [720, 'light']].map(async ([largeur, theme]) => {
    const x = await ouvrir(lourd, { viewport: { width: largeur, height: 844 }, colorScheme: theme });
    const deborde = () => x.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth) + [...document.querySelectorAll('dialog[open], dialog[open] :is(.bouton, button, h2, strong, small, .tete-bloc > *, select, input:not(.exo-nom), .exo-titre, td), #ecran-seances :is(.bouton, p)')].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1).length);
    const releve = [await deborde()];
    await x.click('#plan-ouvrir'); releve.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/52-plan-${largeur}-${theme}.png` });
    await x.click('#plan-avant'); releve.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/53-passe-${largeur}-${theme}.png` });
    await x.click('#plan-apres'); await x.click('#plan-seances button:has-text("Élévations")'); releve.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/54-reglage-${largeur}-${theme}.png` });
    await x.click('#fen-exercice [data-fermer]'); await x.click('#fen-plan [data-fermer]'); await x.click('#seances-contenu [data-ouvre=tableau]'); releve.push(await deborde());
    await x.evaluate(() => Promise.all(document.getAnimations().map((n) => n.finished.catch(() => {})))); /* pendant le glissement d'ouverture, 44 px se lisent 43,99997 */
    const cotes = await x.evaluate(() => {
      const b = (s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect());
      const colonnes = [...document.querySelectorAll('#muscu-exercices .exo')].map((e) => Math.round(e.querySelector('.serie:nth-child(2)').getBoundingClientRect().left));
      return [new Set(colonnes).size, b('.serie input').every((r) => r.width >= 44 && r.height >= 44), b('.cocher').every((r) => r.width >= 44 && r.height >= 40)];
    });
    verifier(`Largeur ${largeur} px : colonnes alignées d'un exercice à l'autre, cases assez grandes au doigt`, [1, true, true], cotes);
    verifier(`Largeur ${largeur} px : débordements (séances, plan, semaine passée, réglage, saisie)`, [0, 0, 0, 0, 0], releve);
  }));
  verifier('Erreurs JavaScript sur tous les parcours', [], pages.flatMap((x) => x.erreurs));
  terminer();
  await navigateur.close();
})();
