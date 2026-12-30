/* Tests des allures, des séances détaillées et de la saisie d'un objectif de course ou de trail. Lancer : node tests/allures.cjs.
   Données inventées. Aujourd'hui : mardi 29 décembre 2026. Les valeurs attendues sont calculées à la main, hors du code. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;
const jour = (k) => { const d = new Date(Date.UTC(2026, 11, 29 + k)); return d.toISOString().slice(0, 10); };
const PROFIL = { depuis: '2026-06-01', sexe: 'femme', age: 34, ageSaisiLe: '2026-06-01', tailleCm: 168, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const course = (id, date, nom, distanceKm, dureeMin, deniveleM = null, type = 'course') => ({ id, date, type, nom, dureeMin, met: null, course: { distanceKm, deniveleM } });
const DIX = course('dix', jour(-9), '10 km', 10, 50);
const PLAN = { texte: 'Mardi : Fractionné 8 km\nMercredi : Seuil 9 km\nJeudi : Côtes 7 km\nVendredi : 10 × 400 6 km\nSamedi : Sortie longue 12 km', modifieLe: jour(-1), debut: jour(-1), semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
const etat = (seances = [], autres = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 60 }], aliments: [], journal: [], seances, calibrages: [], programme: null, jours: {}, reglages: { dernierExport: null, vueSeances: 'jour' }, ...autres });
const DIX_KM = { id: 'o', type: 'course', nom: '10 km', debut: jour(0), date: '2027-03-28', distanceKm: 10, deniveleM: null, tempsMin: null, jours: [1, 3, 6], depart: { km: 25, longue: 10 } };
const TRAIL = { id: 't', type: 'trail', nom: 'Trail', debut: jour(0), date: '2027-04-04', distanceKm: 25, deniveleM: 1500, tempsMin: null, jours: [1, 3, 6], pentePct: 12, depart: { km: 25, longue: 12, dplus: 300 } };

(async () => {
  const navigateur = await chromium.launch(), pages = [];
  const ouvrir = async (e, contexte) => {
    const p = await ouvrirPage(navigateur, { captures, contexte, avant: async (x) => {
      await x.clock.setFixedTime(new Date(2026, 11, 29, 18));
      await x.addInitScript((t) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', t); }, JSON.stringify(e));
    } });
    pages.push(p);
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const nouvel = async (p, type) => { await p.click('#accueil-objectifs .bouton.large'); if (type) await p.click(`#objectif-type label:has([value=${type}])`); };
  const remplir = async (p, champs) => { for (const [id, v] of Object.entries(champs)) await p.fill('#' + id, v); };
  const jourDu = async (p, date) => { await p.evaluate((d) => { $('seances-vue').querySelector('[value=jour]').checked = true; allerSeances(d); }, date); return court(await p.textContent('#seances-contenu')); };

  await Promise.all([
  /* ---------- 1. Formules. Niveau : 10 km en 50 min ---------- */
  (async () => {
    const p = await ouvrir(etat([DIX])), a = await p.evaluate((o) => alluresDe(o), DIX_KM);
    verifier('Seuil, allure tenue 60 min : 60 ÷ (10 × 1,2^(1 ÷ 1,07)) = 5,06 min/km', 5.06, a.seuil);
    verifier('Allure des 5 km : 50 × 0,5^1,07 ÷ 5', 4.7632, a.cinq);
    verifier('VMA, allure tenue 6 min : 6 ÷ (10 × 0,12^(1 ÷ 1,07))', 4.3524, a.vma);
    verifier('Endurance : 1,35 à 1,20 fois le seuil', [6.831, 6.072], a.facile.map((v) => Number(v.toFixed(3))));
    verifier('Affichées à 5 s près', ['6:05 à 6:50 /km', '5:05 /km', '4:45 /km', '4:20 /km', '5:00 /km'], await p.evaluate((o) => ['facile', 'seuil', 'cinq', 'vma', 'course'].map((zone) => texteAllure({ zone }, alluresDe(o))), DIX_KM));
    verifier('Coût de la pente (Minetti) : 5, 10, 15 et 20 %', [1.3014, 1.6578, 2.0603, 2.5019], await p.evaluate(() => [5, 10, 15, 20].map((v) => Number(coutPente(v).toFixed(4)))));
    verifier('Seuil en montée à 10 % : 5,06 × 1,658 = 8:25 /km, 720 m par heure', ['8:25 /km', 720], await p.evaluate((o) => { const x = alluresDe(o), b = { zone: 'seuil', pente: 10 }; return [texteAllure(b, x), montee(allureZone(x, b), 10)]; }, DIX_KM));
    verifier('Temps visé 49 min : 4:55 /km', ['4:55 /km', null], await p.evaluate((o) => { const x = alluresDe({ ...o, tempsMin: 49 }); return [texteAllure({ zone: 'course' }, x), x.bride]; }, DIX_KM));
    verifier('Temps visé 40 min : travail à 47:30, soit 4:45 /km, et 4:00 signalé', ['4:45 /km', 4], await p.evaluate((o) => { const x = alluresDe({ ...o, tempsMin: 40 }); return [texteAllure({ zone: 'course' }, x), x.bride]; }, DIX_KM));
    verifier('Trail de 25 km et 1 500 m : 245,9 min ÷ 40 km-effort = 6,15 min/km sur plat', 6.147, await p.evaluate((o) => alluresDe(o).course, TRAIL), 0.01);
    verifier('Pouls maximal 190 : endurance 122 à 144, seuil 167 à 175, rien pour les efforts courts', ['122 à 144 bpm.', '167 à 175 bpm.', '', ''], await p.evaluate(() => ['facile', 'seuil', 'vma', 'cinq'].map((z) => texteFc(z, 190))));
    verifier('Randonnée ou aucun effort : pas d\'allure', [null, null], await p.evaluate(([o, t]) => { const sans = alluresDe({ ...t, type: 'rando' }); etat.seances = []; return [sans, alluresDe(o)]; }, [DIX_KM, TRAIL]));
  })(),

  /* ---------- 2. Séances du programme, d'après leur nom ---------- */
  (async () => {
    const p = await ouvrir(etat([DIX], { programme: PLAN }));
    const lire = (date) => p.evaluate((d) => { const x = prevuesDu(d)[0], { objectif } = coursePrevue(x, lundiDe(d)), s = detailSortie(x, objectif); return s && [objectif.km, s.blocs.map((b) => [b.nom, b.fois || 1, b.min || b.km || 0]), Math.round(kmBlocs(s.blocs, s.allures) * 10) / 10]; }, date);
    /* Échauffement 15 min et retour 10 min à 6:27 : 3,88 km. Une minute vite et une lente : 0,376 km. (8 − 3,88) ÷ 0,376 ≈ 11 */
    verifier('Fractionné 8 km : 15 min, 11 à 12 × 1 min, 10 min', [8, [['Échauffement', 1, 15], ['Fractionné', 11, 1], ['Retour au calme', 1, 10]]], (await lire('2026-12-29')).slice(0, 2));
    verifier('... les blocs font bien la distance prévue', true, Math.abs((await lire('2026-12-29'))[2] - 8) < 0.4);
    /* 8 min au seuil : 1,58 km, 2 min lentes : 0,29 km. (9 − 3,88) ÷ 1,87 ≈ 3 */
    verifier('Seuil 9 km : 3 × 8 min', ['Seuil', 3, 8], (await lire('2026-12-30'))[1][1]);
    verifier('Côtes 7 km : répétitions en pente', ['Côtes', 1], (await lire('2026-12-31'))[1][1].filter((_, i) => i !== 1));
    verifier('Fractionné 14 km : 12 min vite au plus, le reste en échauffement', [12, 50], await p.evaluate(() => { const s = detailSortie({ type: 'course', nom: 'Fractionné' }, { km: 14, dplus: null }); return [s.blocs[1].fois, s.blocs[0].min]; }));
    verifier('« 10 × 400 » : le nom suffit, aucun détail inventé', null, await lire('2027-01-01'));
    verifier('Sortie longue 12 km : un seul bloc', [12, [['Endurance', 1, 12]], 0], await lire('2027-01-02'));
    verifier('Carte du jour : blocs, allures, récupération et durée', true, await jourDu(p, '2026-12-29').then((t) => ['Fractionné', 'Compte ≈ 45 min.', '15 min6:05 à 6:50 /km', '11 × 1 min4:20 /km', '≈ 230 m chacune', '1 min lente entre chaque', '10 min6:05 à 6:50 /km'].every((x) => t.includes(x)) || t));
    await p.click('[data-partie=accueil]');
    verifier('Accueil : la séance du jour en une ligne', true, (await texte(p, 'accueil-jour')).includes('8 km · 11 × 1 min à 4:20 /km'));
    await p.click('#accueil-jour .bouton.large');
    verifier('Saisie : détail de la séance à portée', [true, false], [await p.isVisible('#course-detail'), await p.isVisible('#bloc-course-test')]);
    await p.click('#course-detail summary'); verifier('... le même que sur la carte', true, (await texte(p, 'course-detail')).includes('11 × 1 min4:20 /km'));
    verifier('Course nommée « Test » sans distance : aucun détail', null, await p.evaluate(() => blocsLibres({ type: 'course', nom: 'Test' }, { km: 8, dplus: null })));
  })(),

  /* ---------- 3. Formulaire ---------- */
  (async () => {
    const p = await ouvrir(etat());
    await nouvel(p); await p.fill('#objectif-date', '2027-03-28'); await p.click('#objectif-valider');
    verifier('Aucune course validée : référence demandée', ['Choisis ta course de référence, ou « Je ne sais pas ».', true], [await texte(p, 'err-objectif-reference'), await p.isVisible('#fen-objectif')]);
    await p.selectOption('#objectif-reference', 'autre'); await p.click('#objectif-valider');
    verifier('Résultat vide : distance et temps demandés', [true, true], [(await texte(p, 'err-objectif-ref-km')).length > 5, (await texte(p, 'err-objectif-ref-temps')).length > 5]);
    await remplir(p, { 'objectif-ref-km': '10', 'objectif-ref-m': '10' }); verifier('10 km en 10 min : refus', 'Cela ferait 60 km/h. Vérifie la distance et la durée.', await texte(p, 'err-objectif-ref-temps'));
    await p.fill('#objectif-ref-km', '2'); verifier('2 km : trop court pour situer un niveau', true, (await texte(p, 'err-objectif-ref-km')).includes('3'));
    await remplir(p, { 'objectif-ref-km': '10', 'objectif-ref-m': '-48' }); verifier('Temps négatif : refus', true, (await texte(p, 'err-objectif-ref-temps')).length > 5);
    await remplir(p, { 'objectif-ref-m': '48', 'objectif-fc': '300', 'objectif-semaine': '25', 'objectif-longue': '10' }); verifier('Pouls maximal 300 : refus', true, (await texte(p, 'err-objectif-fc')).includes('230'));
    await p.fill('#objectif-fc', '190');
    await p.click('#objectif-but label:nth-child(2)'); await p.click('#objectif-valider');
    verifier('« Faire un temps » sans temps : demandé', 'Donne ton temps visé, ou choisis « Finir ».', await texte(p, 'err-objectif-temps'));
    /* 12,7 semaines : gain attendu 4,5 % environ, puis 6,5 % */
    const boutons = await p.locator('#objectif-propositions button').allTextContents();
    verifier('Deux temps proposés, l\'ambitieux plus rapide', [true, true], [/^Réaliste : 45:\d\d$/.test(court(boutons[0])), /^Ambitieux : 44:\d\d$/.test(court(boutons[1]))]);
    await p.fill('#objectif-nom', 'Dix du printemps'); await p.click('#objectif-propositions button:nth-child(1)');
    verifier('Un appui juste après une saisie : temps rempli', '45', await p.inputValue('#objectif-m'));
    await p.waitForTimeout(320);
    verifier('... et jugé réaliste, niveau déclaré annoncé', [true, true], await texte(p, 'objectif-avis').then((t) => [t.startsWith('Réaliste'), t.includes('Niveau déclaré ≈ 48:00, à confirmer par une séance validée.')]));
    await p.click('#objectif-propositions button:nth-child(2)'); await p.waitForTimeout(320);
    verifier('Le temps ambitieux est jugé ambitieux', true, (await texte(p, 'objectif-avis')).startsWith('Ambitieux'));
    for (const n of [1, 3, 5]) if (!(await p.isChecked(`#objectif-jours label:nth-child(${n}) input`))) await p.click(`#objectif-jours label:nth-child(${n})`);
    await p.selectOption('#objectif-jour-long', '4'); await p.waitForTimeout(320);
    await p.click('#objectif-allures summary'); verifier('Allures visibles avant de créer le plan : seuil 4,87 = 4:50 /km', true, (await texte(p, 'objectif-allures')).includes('Seuil4:50 /km'));
    await p.click('#objectif-valider');
    const o = (await etatDe(p)).objectifs[0];
    verifier('Tout est gardé : référence datée, pouls, jour long', [{ distanceKm: 10, deniveleM: null, dureeMin: 48, date: jour(0) }, 190, 4], [o.depart.reference, o.depart.fcMax, o.jourLongue]);
    verifier('Sortie longue le vendredi, chaque semaine', true, await p.evaluate(() => [...plansObjectifs().plans.values()][0].semaines.flatMap((w) => w.seances).filter((x) => x.nom === 'Sortie longue').every((x) => x.jour === 4)));
    verifier('Suivi : allures et origine', true, await texte(p, 'suivi-allures').then((t) => t.includes('Objectif4:') && t.includes("D'après 10 km en 48:00, résultat déclaré.") && t.includes('167 à 175 bpm.') || t));
    await p.click('#fen-suivi [data-fermer]');
    verifier('Accueil : un résultat déclaré n\'est pas une performance', [false, true], await texte(p, 'accueil-courses').then((t) => [t.includes('≈ 48:00'), t.includes('Note une course')]));
    /* Modifier garde la date du résultat */
    await p.evaluate(() => { etat.objectifs = [{ ...etat.objectifs[0], depart: { ...etat.objectifs[0].depart, reference: { ...etat.objectifs[0].depart.reference, date: '2026-12-01' } } }]; ouvrirObjectif(etat.objectifs[0]); });
    verifier('Modifier : tout est rempli', ['autre', '10', '48', '190', '4', true], [await p.inputValue('#objectif-reference'), await p.inputValue('#objectif-ref-km'), await p.inputValue('#objectif-ref-m'), await p.inputValue('#objectif-fc'), await p.inputValue('#objectif-jour-long'), await p.isChecked('#objectif-but [value=temps]')]);
    await p.click('#objectif-valider'); verifier('... la date du résultat reste', '2026-12-01', (await etatDe(p)).objectifs[0].depart.reference.date);
    verifier('Résultat de plus de 12 semaines : ignoré', null, await p.evaluate(() => { const x = etat.objectifs[0]; return alluresDe({ ...x, depart: { ...x.depart, reference: { ...x.depart.reference, date: '2026-10-05' } } }); }));
    await p.click('#fen-suivi [data-fermer]');
    await nouvel(p, 'trail'); await remplir(p, { 'objectif-pente': '80' }); await p.click('#objectif-valider'); verifier('Pente de 80 % : refus', true, (await texte(p, 'err-objectif-pente')).includes('40'));
    await p.click('#objectif-type label:has([value=rando])'); verifier('Randonnée : ni référence, ni temps, ni pouls', [false, false, false, true], [await p.isVisible('#objectif-reference'), await p.isVisible('#objectif-but'), await p.isVisible('#objectif-fc'), await p.isVisible('#objectif-jour-long')]);
    await p.click('#objectif-type label:has([value=muscu])'); verifier('Musculation : formulaire inchangé', [true, false, false], [await p.isVisible('#objectif-charge'), await p.isVisible('#objectif-semaine'), await p.isVisible('#objectif-but')]);
  })(),

  /* ---------- 4. Niveau inconnu, puis test ---------- */
  (async () => {
    const p = await ouvrir(etat());
    await nouvel(p); await remplir(p, { 'objectif-date': '2027-03-28', 'objectif-semaine': '25', 'objectif-longue': '10' }); await p.selectOption('#objectif-reference', 'inconnue');
    for (const n of [1, 3, 6]) if (!(await p.isChecked(`#objectif-jours label:nth-child(${n}) input`))) await p.click(`#objectif-jours label:nth-child(${n})`);
    await p.waitForTimeout(300); await p.click('#objectif-valider');
    verifier('Sans niveau : séances au ressenti, dit clairement', true, (await texte(p, 'suivi-allures')).includes('tes séances se courent au ressenti'));
    const tests = await p.evaluate(() => [...plansObjectifs().plans.values()][0].semaines.map((w) => w.seances.find((x) => /^Test/.test(x.nom))).filter(Boolean).map((x) => [x.date, x.nom]));
    verifier('Test 5 km avant toute séance intense', [true, 'Test 5 km'], [tests[0][0] <= '2027-01-10', tests[0][1]]);
    await p.click('#fen-suivi [data-fermer]'); await p.click('[data-partie=seances]');
    const carte = await jourDu(p, tests[0][0]);
    verifier('Carte du test : consignes en mots, aucune allure inventée', [true, false], [carte.includes('Test') && carte.includes('à fond') || carte.includes('5 kmvite'), /\d:\d\d \/km/.test(carte)]);
    await p.evaluate(() => ouvrirCourse(null)); await remplir(p, { 'course-nom': 'Test 5 km' });
    verifier('Séance « Test 5 km » : son temps est demandé', [true, 'Temps du test, 5 km'], [await p.isVisible('#bloc-course-test'), await texte(p, 'course-test-titre')]);
    await remplir(p, { 'course-distance': '8,5', 'course-h': '', 'course-m': '50', 'course-test-m': '55' }); await p.click('#course-valider');
    verifier('Test plus long que la sortie : refus', 'Le test ne peut pas durer plus que la sortie.', await texte(p, 'err-course-test'));
    await p.fill('#course-test-m', '5'); verifier('5 km en 5 min : refus', 'Cela ferait 60 km/h. Vérifie la distance et la durée.', await texte(p, 'err-course-test'));
    await p.fill('#course-test-m', '24'); await p.fill('#course-distance', '4'); verifier('Sortie plus courte que le test : refus', 'Le test fait 5 km : la sortie ne peut pas être plus courte.', await texte(p, 'err-course-test'));
    await p.fill('#course-distance', '8,5'); await p.click('#course-valider');
    /* 5 km en 24 min : 60 ÷ (5 × 2,5^(1 ÷ 1,07)) = 5,10 min/km */
    verifier('Validé : nouvelle allure annoncée', true, court(await p.textContent('#annonce')).includes('Allure au seuil : 5:05 /km'));
    verifier('... le test compte, pas la sortie entière', [5, 24, 5.097], await p.evaluate(() => { const b = baseCourse(); return [b.distanceKm, b.dureeMin, Number(alluresDe(null).seuil.toFixed(3))]; }));
    verifier('... et le détail le garde', true, await p.evaluate(() => detailSeance(etat.seances[0])).then((t) => court(t).includes('test 5 km en 24:00')));
    verifier('Plan : des allures chiffrées dès maintenant', true, await p.evaluate(() => prevuesSemaine('2027-01-11').filter((x) => x.objectif).every((x) => /\d:\d\d/.test(resumeSortie(x, x.fixe)))));
    await p.reload(); await p.evaluate(() => ouvrirCourse(etat.seances[0]));
    verifier('Rouverte : temps du test toujours là', ['24', '8,5'], [await p.inputValue('#course-test-m'), await p.inputValue('#course-distance')]);
  })(),

  /* ---------- 5. Déclaré, validé, test : qui l'emporte ---------- */
  (async () => {
    const p = await ouvrir(etat([DIX], { objectifs: [{ ...DIX_KM, depart: { ...DIX_KM.depart, reference: { distanceKm: 10, deniveleM: null, dureeMin: 48, date: jour(-2) } } }] }));
    const base = () => p.evaluate(() => { const b = baseAllures(etat.objectifs[0]); return [b.dureeMin, Boolean(b.declaree)]; });
    verifier('Déclaré 48 min, validé 50 min : le meilleur', [48, true], await base());
    await p.evaluate((s) => { etat.seances = [...etat.seances, s]; }, course('v', jour(-1), '10 km', 10, 47)); verifier('Validé 47 min : le validé', [47, false], await base());
    await p.evaluate((s) => { etat.seances = [etat.seances[0], { ...s, course: { ...s.course, test: { distanceKm: 5, dureeMin: 25 } } }]; }, course('t', jour(-1), 'Test 5 km', 9, 55)); verifier('Test validé après le résultat déclaré : la déclaration s\'efface, reste le meilleur validé', [50, false], await base());
    await p.evaluate(() => { etat.seances = []; }); verifier('Séances supprimées : retour au déclaré', [48, true], await base());
  })(),

  /* ---------- 6. Plans : formats, règles, 300 tirages ---------- */
  (async () => {
    const p = await ouvrir(etat([DIX]));
    const formats = (o) => p.evaluate((x) => { etat.objectifs = [x]; return [...plansObjectifs().plans.values()][0].semaines.map((w) => { const q = w.seances.find((s) => s.blocs && !s.jourJ && s.blocs.some((b) => b.fois || b.test)); return q ? `${q.nom} · ${resumeSortie(q, q.fixe)}`.replace(/[\u202f\u00a0]/g, ' ') : ''; }); }, o);
    const dix = await formats({ ...DIX_KM, tempsMin: 48 });
    verifier('10 km en 48 min visé : fractionné, puis seuil, puis allure 4:50 /km', [true, true, true], [/^Fractionné · \d+ × [123] min à 4:(20|45) \/km$/.test(dix[0]), dix.some((t) => /^Seuil · \d × \d+ min à 5:05 \/km$/.test(t)), dix.some((t) => /^Allure course · \d × [12] km à 4:50 \/km$/.test(t))]);
    verifier('Deux semaines de suite : jamais le même format', 0, dix.filter((t, i) => i && t && t === dix[i - 1] && i < dix.length - 2).length);
    verifier('Un test en semaine légère', true, dix.some((t) => t === 'Test 5 km · à fond'));
    const trail = await formats(TRAIL);
    /* VMA 4,352 et 5 km 4,763, à 12 % : × 1,8137. Seuil : 5,06 × 1,8137 = 9,18 */
    verifier('Trail : côtes, montées au seuil à 9:10 /km, terrain vallonné', [true, true, true], [/^Trail en côtes · \d+ × [12] min à (7:55|8:40) \/km$/.test(trail[0]), trail.some((t) => /^Trail au seuil · \d × (6|10) min à 9:10 \/km$/.test(t)), trail.some((t) => /^Trail vallonné · \d × 1[05] min à 6:10 \/km$/.test(t))]);
    const jourJ = await p.evaluate((o) => { etat.objectifs = [{ ...o, distanceKm: 21.0975, tempsMin: 105, nom: 'Semi' }]; const x = [...plansObjectifs().plans.values()][0].semaines.at(-1).seances.find((s) => s.jourJ); return creerBlocs(detailSortie(x, x.fixe)).textContent.replace(/[\u202f\u00a0]/g, ' '); }, DIX_KM);
    /* 105,6 min au plus rapide (5 % de mieux que 111,1) : 5,005 min/km. 5 km en 25:01, 10 km en 50:03, 15 km en 1 h 15 */
    verifier('Jour J : départ retenu, allure, temps de passage', [true, true, true], [jourJ.includes('3 km5:05 /km'), jourJ.includes('5:00 /km'), /Passages : 5 km en 25:0\d, 10 km en 50:0\d, 15 km en 1:15:0\d\./.test(jourJ)]);
    const bilan = await p.evaluate(() => {
      let g = 11; const alea = () => (g = (g * 16807) % 2147483647) / 2147483647, entre = (a, b) => a + alea() * (b - a), r = { plans: 0, seances: 0, sans: 0, distance: 0, texte: 0, forme: 0, dur: 0, part: 0, ordre: 0, testDur: 0 };
      const seances = etat.seances;
      for (let t = 0; t < 300; t++) {
        const type = t % 3 ? 'course' : 'trail', d = type === 'trail' ? Math.round(entre(8, 90)) : [5, 10, 21.0975, 42.195, Math.round(entre(3, 60))][t % 5], volume = Math.round(entre(0, 70));
        etat.seances = t % 4 ? [{ ...seances[0], dureeMin: Math.round(entre(33, 85)) }] : [];
        const o = { id: 'z', type, nom: 'Z', debut: dateLocale(), date: ajouterJours(dateLocale(), Math.round(entre(10, 200))), distanceKm: d, deniveleM: type === 'trail' ? Math.round(d * entre(10, 90)) : null, tempsMin: null, jours: [1, 3, 5, 6].slice(0, 2 + t % 3), pentePct: Math.round(entre(3, 25)), depart: { km: volume, longue: Math.round(volume * entre(0.3, 0.6)), dplus: Math.round(entre(0, 600)) } };
        etat.objectifs = [o]; r.plans++;
        const allures = alluresDe(o);
        let max = 0;
        if (allures && !(allures.vma < allures.cinq && allures.cinq < allures.seuil && allures.seuil < allures.facile[1] && allures.facile[1] < allures.facile[0])) r.ordre++;
        for (const w of [...plansObjectifs().plans.values()][0].semaines) for (const x of w.seances) {
          r.seances++; max = Math.max(max, x.jourJ ? 0 : x.fixe.km);
          if (!x.blocs || !blocsValides(x.blocs)) { r.sans++; continue; }
          const s = detailSortie(x, x.fixe), ligne = creerBlocs(s, 185).textContent + resumeSortie(x, x.fixe);
          if (Math.abs(s.blocs.reduce((k, b) => k + (b.reste ? b.km : kmBloc(b, s.allures || ALLURES_SUPPOSEES)), 0) - x.fixe.km) > 0.8) r.distance++;
          if (/undefined|NaN|null|Infinity/.test(ligne)) r.texte++;
          if (!s.allures && /\d:\d\d/.test(ligne)) r.forme++;
          if (/^Test/.test(x.nom) && x.fixe.km > 1.05 * Math.max(max, o.depart.longue, etat.seances.length ? 10 : 0)) r.testDur++;
          const a = s.allures || ALLURES_SUPPOSEES, minutes = (zones) => s.blocs.filter((b) => b.fois && zones.includes(b.zone)).reduce((k, b) => k + b.fois * (b.min || b.km * allureZone(a, b)), 0);
          if (minutes(['vma']) > 12.1 || minutes(['cinq']) > 15.1 || minutes(['seuil']) > 40.1) r.dur++;
          if (w.genre === 'charge' && minutes(['vma', 'cinq', 'seuil', 'course']) > 0.3 * w.seances.filter((z) => !z.jourJ).reduce((k, z) => k + dureeBlocs(detailSortie(z, z.fixe).blocs, a), 0)) r.part++;
        }
      }
      etat.seances = seances; return r;
    });
    verifier('300 plans : chaque séance a ses blocs, valides', [300, true, 0], [bilan.plans, bilan.seances > 5000, bilan.sans]);
    verifier('... qui font la distance prévue, à 0,8 km près', 0, bilan.distance);
    verifier('... sans texte manquant, sans allure quand le niveau est inconnu', [0, 0], [bilan.texte, bilan.forme]);
    verifier('... VMA plus rapide que 5 km, seuil, puis endurance', 0, bilan.ordre);
    verifier('... 12 min au plus à VMA, 15 min à l\'allure 5 km, 40 min au seuil', 0, bilan.dur);
    verifier('... 30 % au plus du temps de la semaine en intensité', 0, bilan.part);
    verifier('... test jamais plus long que la plus longue sortie', 0, bilan.testDur);
  })(),

  /* ---------- 7. Séance déplacée, sauvegarde, petits écrans ---------- */
  (async () => {
    const p = await ouvrir(etat([DIX], { objectifs: [DIX_KM] })); await p.click('[data-partie=seances]');
    const x = await p.evaluate(() => { const w = [...plansObjectifs().plans.values()][0].semaines.flatMap((s) => s.seances).find((s) => s.blocs.some((b) => b.fois) && s.date > '2027-01-03'); return [w.date, w.nom]; });
    await jourDu(p, x[0]); await p.locator('#seances-contenu button', { hasText: 'Modifier' }).first().click();
    const cible = await p.evaluate((d) => ajouterJours(d, 1), x[0]);
    await p.fill('#seance-date', cible); await p.click('#form-seance button[type=submit]');
    verifier('Déplacée d\'un jour : ses blocs la suivent', [true, true], await p.evaluate(([d, nom]) => { const y = prevuesDu(d).find((z) => z.nom === nom); return [Boolean(y && y.blocs && y.blocs.some((b) => b.fois)), /\d × \d/.test(resumeSortie(y, coursePrevue(y, lundiDe(d)).objectif))]; }, [cible, x[1]]));
    const juger = (change) => p.evaluate((f) => { const e = structuredClone(etat); new Function('e', f)(e); try { verifierEtat(e); return 'accepté'; } catch (err) { return 'refusé'; } }, change);
    verifier('Sauvegarde : contenu correct accepté', ['accepté', 'accepté', 'accepté'], [await juger(''), await juger("e.objectifs[0].depart.reference = { distanceKm: 10, deniveleM: null, dureeMin: 48, date: '2026-12-01' }; e.objectifs[0].depart.fcMax = 188; e.objectifs[0].jourLongue = 6"), await juger('e.seances[0].course.test = { distanceKm: 5, dureeMin: 24 }')]);
    verifier('Sauvegarde abîmée : refusée', Array(6).fill('refusé'), await Promise.all(['e.objectifs[0].depart.fcMax = 500', 'e.objectifs[0].jourLongue = 2', 'e.objectifs[0].depart.reference = { distanceKm: 10, deniveleM: null, dureeMin: 5, date: "2026-12-01" }', 'e.seances[0].course.test = { distanceKm: 20, dureeMin: 24 }', 'Object.values(e.jours).flatMap((j) => j.avec)[0].blocs = [{ nom: "X", zone: "inconnue", min: 5 }]', 'Object.values(e.jours).flatMap((j) => j.avec)[0].blocs[0].min = -4'].map(juger)));
  })(),
  ...[320, 390, 720].map((width) => (async () => {
    const p = await ouvrir(etat([DIX], { programme: PLAN }), { viewport: { width, height: 800 } }), releve = [];
    const deborde = async () => releve.push(await p.evaluate(() => { const z = [...document.querySelectorAll('dialog[open]')].at(-1) || document.documentElement; return Math.max(0, z.scrollWidth - z.clientWidth) + (/undefined|NaN/.test(z.innerText) ? 100 : 0); }));
    await nouvel(p, 'trail'); await p.selectOption('#objectif-reference', 'autre'); await p.click('#objectif-but label:nth-child(2)');
    await remplir(p, { 'objectif-km': '80', 'objectif-denivele': '4500', 'objectif-date': '2027-09-05', 'objectif-ref-km': '21,1', 'objectif-ref-h': '1', 'objectif-ref-m': '45', 'objectif-fc': '190', 'objectif-pente': '15', 'objectif-h': '12' }); await p.waitForTimeout(320);
    await p.evaluate(() => { for (const d of document.querySelectorAll('#fen-objectif details')) d.open = true; }); await deborde();
    await p.click('#objectif-valider'); await deborde(); await p.click('#fen-suivi [data-fermer]');
    await p.evaluate(() => { for (const d of document.querySelectorAll('#ecran-accueil details')) d.open = true; }); await deborde();
    await p.click('[data-partie=seances]');
    for (const d of ['2026-12-29', '2027-02-02', '2027-05-04', '2027-07-06', '2027-09-05']) { await jourDu(p, d); await deborde(); }
    verifier(`${width} px : formulaire, suivi, accueil et séances sans débordement ni valeur vide`, Array(8).fill(0), releve);
  })())
  ]);

  verifier('Aucune erreur JavaScript', [], pages.flatMap((p) => p.erreurs));
  await navigateur.close();
  terminer();
})();
