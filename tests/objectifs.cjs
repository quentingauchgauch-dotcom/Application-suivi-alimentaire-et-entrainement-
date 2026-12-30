/* Tests des objectifs, de leurs plans et des prédictions. Lancer : node tests/objectifs.cjs. CAPTURES=dossier pour des images.
   Données inventées. Aujourd'hui : mardi 29 décembre 2026. Les valeurs attendues sont calculées à la main, hors du code. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;
const copie = (x) => JSON.parse(JSON.stringify(x));
const jour = (k) => { const d = new Date(Date.UTC(2026, 11, 29 + k)); return d.toISOString().slice(0, 10); };
const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const course = (id, date, nom, distanceKm, dureeMin, deniveleM = null, type = 'course') => ({ id, date, type, nom, dureeMin, met: null, course: { distanceKm, deniveleM } });
/* Quatre semaines à 18 km, sortie longue de 12 km, puis 10 km en 50 min */
const COURSES = [...[1, 2, 3, 4].flatMap((i) => [course('f' + i, jour(-1 - 7 * i), 'Fractionné', 6, 33), course('l' + i, jour(4 - 7 * i), 'Sortie longue', 12, 74)]), course('dix', jour(-9), '10 km', 10, 50)];
const PLAN = { texte: 'Lundi : Fractionné 6 km\nMardi : Force A\nSquat : 4 × 8 à 80 kg, +5 kg\nRowing barre : 3 × 8-12 à 60 kg\nJeudi : Force B\nDéveloppé couché : 4 × 8 à 60 kg\nSamedi : Sortie longue 12 km\nDimanche : Repos', modifieLe: jour(-1), debut: jour(-1), semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
const etat = (seances = [], programme = null, autres = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme, jours: {}, reglages: { dernierExport: null, vueSeances: 'jour' }, ...autres });
const SEMI = { id: 'semi', type: 'course', nom: 'Semi du printemps', debut: jour(0), date: '2027-04-18', distanceKm: 21.0975, deniveleM: null, tempsMin: 110, jours: [0, 2, 3, 5], depart: { km: 18, longue: 12 } };

(async () => {
  const navigateur = await chromium.launch();
  const pages = [];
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
  const attendreAvis = (p) => p.waitForFunction(() => document.getElementById('objectif-avis').childElementCount > 0 && !document.getElementById('objectif-avis').hidden);
  const nouvel = async (p, type) => { await p.click('#accueil-objectifs .bouton.large'); if (type) await p.click(`#objectif-type label:has([value=${type}])`); };
  const creer = async (p) => { await p.waitForTimeout(300); await p.click('#objectif-valider'); };

  /* ---------- 1. Formules ---------- */
  const v = await ouvrir(etat());
  const f = (g, arg) => v.evaluate(g, arg);
  verifier('10 km en 50 min : 5 km = 50 × (5 ÷ 10)^1,07', 23.8159, await f(() => riegel(50, 10, 5)));
  verifier('... semi = 50 × (21,0975 ÷ 10)^1,07', 111.1469, await f(() => predireTemps({ dureeMin: 50, km: 10 }, 21.0975, 0)));
  verifier('... marathon, 40 km par semaine : modèle de Vickers et Vertosick', 249.0635, await f(() => predireTemps({ dureeMin: 50, km: 10 }, 42.195, 40)));
  verifier('... marathon sans volume : plus lent', 263.9913, await f(() => predireTemps({ dureeMin: 50, km: 10 }, 42.195, 0)));
  verifier('Allure tenue une heure : 60 ÷ (10 × (60 ÷ 50)^(1 ÷ 1,07))', 5.06, await f(() => allureTenue({ dureeMin: 50, km: 10 }, 60)));
  verifier('Gain d\'un plan suivi 10 semaines : 4,3 %', 0.043, await f(() => gainCourse(10)), 1e-9);
  verifier('Randonnée 20 km, 1 200 m : 6,4 h de pente + 5 h ÷ 2 = 8 h 54', 534, await f(() => dureeRando(20, 1200)));
  verifier('Randonnée 12 km, 900 m, 3 h : (3,5 + 6,67 + 9) ÷ 3,5 = 5,48 MET', 5.4762, await f(() => metSeance({ type: 'rando', met: null, dureeMin: 180, course: { distanceKm: 12, deniveleM: 900 } })));
  verifier('... dépense à 75 kg : 4,476 × 75 × 3', 1007.14, await f(() => depenseNetteSeance({ met: metSeance({ type: 'rando', met: null, dureeMin: 180, course: { distanceKm: 12, deniveleM: 900 } }), poidsKg: 75, dureeMin: 180 })), 0.01);
  verifier('Semi : sortie longue de 19 km, 34 km par semaine au plus fort', [19, 34], await f(() => { const p = picCourse(21.1); return [p.longue, p.volume]; }));

  /* ---------- 2. Règles d'un plan, sur 400 objectifs tirés au hasard ---------- */
  const bilan = await f(() => {
    let g = 2026;
    const al = () => (g = (g * 1103515245 + 12345) % 2147483648) / 2147483648, ent = (a, b) => a + Math.floor(al() * (b - a + 1));
    const r = { plans: 0, hausse: 0, jour: 0, veille: 0, court: 0, noms: 0, sansLegere: 0, sansJourJ: 0, note: 0, date: 0, affutage: 0 };
    for (let t = 0; t < 400; t++) {
      const type = al() < 0.7 ? 'course' : 'rando', jours = [0, 1, 2, 3, 4, 5, 6].sort(() => al() - 0.5).slice(0, ent(type === 'course' ? 2 : 1, 6)).sort(), debut = ajouterJours(dateLocale(), -ent(0, 60));
      etat.seances = Array.from({ length: ent(0, 20) }, (_, i) => { const distanceKm = ent(30, 250) / 10; return { id: 's' + i, date: ajouterJours(dateLocale(), -ent(0, 100)), type: al() < 0.7 ? 'course' : 'rando', nom: ['Endurance', 'Sortie longue', 'Autre'][ent(0, 2)], dureeMin: distanceKm * ent(5, 9), met: null, course: { distanceKm, deniveleM: al() < 0.3 ? ent(0, 900) : null } }; });
      const o = { id: 'o', type, nom: 'Jour', debut, date: ajouterJours(dateLocale(), ent(1, 300)), distanceKm: [5, 10, 21.0975, 42.195, ent(5, 100)][ent(0, 4)], deniveleM: al() < 0.4 ? ent(100, 3000) : null, tempsMin: null, jours, depart: { km: al() < 0.5 ? 0 : ent(0, 60), longue: al() < 0.5 ? 0 : ent(0, 25) } };
      if (type === 'course' && al() < 0.5) o.tempsMin = o.distanceKm * (3.5 + 3.5 * al());
      etat.objectifs = [o];
      const { semaines } = plansObjectifs().plans.get('o'), faits = etat.seances.filter((s) => compteVers(type, s)).map((s) => ({ date: s.date, km: s.course.distanceKm }));
      const mini = type === 'rando' ? 5 : 3;
      let charges = 0, fort = 0;
      r.plans++;
      if (!semaines.at(-1).seances.some((x) => x.jourJ && x.date === o.date)) r.sansJourJ++;
      for (const w of semaines.filter((x) => x.lundi >= lundiDe(dateLocale()))) {
        const dans = (n) => Math.max(0, ...faits.filter((x) => x.date < w.lundi && joursEntre(x.date, w.lundi) <= n).map((x) => x.km));
        const niveau = Math.max(joursEntre(lundiDe(debut), w.lundi) < 30 ? o.depart.longue : 0, dans(30)) || 0.7 * dans(84), limite = Math.max(mini, niveau) * 1.1 + 0.05;
        charges = w.genre === 'charge' ? charges + 1 : 0;
        if (charges > 5) r.sansLegere++;
        if (w.genre !== 'affutage') fort = Math.max(fort, w.km); else if (semaines.length > 8 && w === semaines.at(-1) && w.km > 0.75 * fort && fort > 15) r.affutage++;
        if (new Set(w.seances.map((x) => x.nom)).size < w.seances.length || new Set(w.seances.map((x) => x.date)).size < w.seances.length) r.noms++;
        for (const x of w.seances) {
          if (!(x.note || x.blocs) || /undefined|NaN|null/.test(x.note + JSON.stringify(x.blocs || ''))) r.note++;
          if (x.jourJ) continue;
          if (!jours.includes(x.jour) || x.date < debut) r.jour++;
          if (x.date >= ajouterJours(o.date, -1)) r.veille++;
          if (!(x.fixe.km >= 3)) r.court++;
          if (x.fixe.km > limite && !/^Marche/.test(x.nom)) r.hausse++;
          if (x.date >= dateLocale()) faits.push({ date: x.date, km: x.fixe.km });
        }
      }
      if (t < 60) { const e = evaluerObjectif(o), d = e.possible === 'realiste' ? null : dateRealiste(o); if (d && evaluerObjectif({ ...o, date: d }).possible !== 'realiste') r.date++; }
    }
    return r;
  });
  verifier('400 plans : jamais plus de 10 % au-delà de la plus longue sortie en 30 jours', [400, 0], [bilan.plans, bilan.hausse]);
  verifier('... séances aux jours choisis, rien la veille ni le jour J, 3 km au moins', [0, 0, 0], [bilan.jour, bilan.veille, bilan.court]);
  verifier('... le jour J y est toujours, noms et dates uniques, notes complètes', [0, 0, 0], [bilan.sansJourJ, bilan.noms, bilan.note]);
  verifier('... une semaine légère au moins toutes les 5, volume réduit avant le jour J', [0, 0], [bilan.sansLegere, bilan.affutage]);
  verifier('... la date proposée est toujours réaliste, si le plan est suivi', 0, bilan.date);

  /* ---------- 3. Course : saisie, plan, calendrier ---------- */
  const p = await ouvrir(etat(COURSES, PLAN));
  await nouvel(p);
  verifier('Niveau repris des 28 derniers jours : (3 × 6 + 4 × 12 + 10) ÷ 4 = 19 km, 12 km', ['19', '12'], [await p.inputValue('#objectif-semaine'), await p.inputValue('#objectif-longue')]);
  verifier('Jours proposés : ceux des courses du programme, lundi et samedi', ['0', '5'], await p.$$eval('#objectif-jours input:checked', (l) => l.map((c) => c.value)));
  await p.click('#objectif-valider');
  verifier('Sans date : refusé', ['Choisis une date.', true], [await texte(p, 'err-objectif-date'), await p.isVisible('#fen-objectif')]);
  await p.fill('#objectif-date', '2026-12-29'); await p.click('#objectif-valider');
  verifier('Date du jour : refusée', 'Choisis une date à venir.', await texte(p, 'err-objectif-date'));
  await p.selectOption('#objectif-distance', ''); await p.fill('#objectif-km', '-5'); await p.click('#objectif-valider');
  verifier('Distance négative : refusée', true, (await texte(p, 'err-objectif-km')).length > 10);
  await p.selectOption('#objectif-distance', '21.0975'); await p.fill('#objectif-date', '2027-04-18'); await p.click('#objectif-but label:nth-child(2)'); await p.fill('#objectif-m', '30'); await p.click('#objectif-valider');
  verifier('Semi en 30 min : refusé, 42,2 km/h', 'Cela ferait 42,2 km/h. Vérifie la distance et la durée.', await texte(p, 'err-objectif-temps'));
  await p.fill('#objectif-h', '1'); await p.fill('#objectif-m', '50');
  await p.click('#objectif-jours label:nth-child(6)'); await p.click('#objectif-valider');
  verifier('Un seul jour : refusé', 'Choisis au moins 2 jours.', await texte(p, 'err-objectif-jours'));
  for (const n of [3, 4, 6]) await p.click(`#objectif-jours label:nth-child(${n})`);
  await attendreAvis(p); await p.waitForTimeout(300);
  verifier('Aperçu : réaliste. Aujourd\'hui 1 h 51, puis −5,4 % en 15,7 semaines : 1 h 45 ; 8 courses validées en 24 jours sur 14 attendues : −3,1 %, 1 h 48', 'RéalisteAujourd\'hui ≈ 1 h 51. Le jour J ≈ 1 h 48 à ton rythme actuel. Si tu valides tout le plan : ≈ 1 h 45, pour 1 h 50 visé.', await texte(p, 'objectif-avis'));
  verifier('Rien n\'est enregistré avant la validation', undefined, (await etatDe(p)).objectifs);
  await p.click('#objectif-apercu summary');
  verifier('Aperçu du plan : du 28 décembre au 12 avril, 16 semaines', [16, 'Jour J'], [await p.locator('#objectif-apercu tbody tr').count(), court(await p.textContent('#objectif-apercu tbody tr:last-child td:last-child'))]);
  if (captures) await p.screenshot({ path: captures + '/o1-saisie.png', fullPage: true });
  await creer(p);
  const [o] = (await etatDe(p)).objectifs;
  verifier('Objectif enregistré', ['course', '2027-04-18', '2026-12-29', 21.0975, 110, [0, 2, 3, 5], 'Semi'], [o.type, o.date, o.debut, o.distanceKm, o.tempsMin, o.jours, o.nom]);
  verifier('Suivi ouvert : date et compte à rebours', ['Semi', 'Dimanche 18 avril · J−110'], [await texte(p, 'suivi-titre'), await texte(p, 'suivi-date')]);
  verifier('... avancement : 12 km sur 19', 'Plus longue sortie validée : 12 km sur 19 km conseillés.', await texte(p, 'suivi-semaine'));
  await p.click('#suivi-plan li:last-child button');
  verifier('Séance du plan ouverte dans le calendrier', ['Samedi 2 janvier', 'Sortie longue'], [court(await p.textContent('#seances-tete h2')), court(await p.textContent('#seances-contenu h2'))]);
  const longue = Number(court(await p.textContent('#seances-contenu .distance')).replace(',', '.').match(/[\d.]+/)[0]);
  verifier('Première sortie longue : plus que 12 km, 13,2 km au plus', true, longue > 12 && longue <= 13.2);
  const semaine = await p.evaluate(() => prevuesSemaine('2027-01-04').filter((x) => x.type !== 'repos').map((x) => [x.jour, x.type, x.objectif ? 'plan' : 'programme']));
  verifier('Semaine du 4 janvier : musculation du programme, 3 courses du plan (4 jours choisis, 21 km : une sortie de moins)', [[0, 'course', 'plan'], [1, 'muscu', 'programme'], [2, 'course', 'plan'], [3, 'muscu', 'programme'], [5, 'course', 'plan']], semaine.sort((a, b) => a[0] - b[0] || b[1].localeCompare(a[1])));
  verifier('Séance intense le lundi : le mercredi suit le squat du mardi', [['Fractionné', 0]], await p.evaluate(() => prevuesSemaine('2027-01-04').filter((x) => x.objectif && !/Endurance|longue/.test(x.nom)).map((x) => [x.nom, x.jour])));

  /* ---------- 4. Le plan suit ce qui est noté ---------- */
  const prochaine = () => p.evaluate(() => prevuesSemaine('2027-01-04').find((x) => x.nom === 'Sortie longue').fixe.km);
  const avant = await prochaine();
  await p.evaluate(() => { const [x] = prevuesSemaine('2026-12-28').filter((y) => y.nom === 'Sortie longue'); return x.fixe.km; });
  const note = async (km, date) => p.evaluate(([d, k]) => { etat.seances = [...etat.seances, { id: 'essai', date: d, type: 'course', nom: 'Sortie longue', dureeMin: k * 6.2, met: null, course: { distanceKm: k, deniveleM: null } }]; const r = prevuesSemaine('2027-01-04').find((x) => x.nom === 'Sortie longue').fixe.km; etat.seances = etat.seances.filter((s) => s.id !== 'essai'); return r; }, [date, km]);
  verifier('Sortie plus longue que prévu (15 km) : la suite monte', true, (await note(15, '2026-12-29')) > avant);
  verifier('... sans dépasser +10 % : 16,5 km', true, (await note(15, '2026-12-29')) <= 16.5);
  const manquee = await ouvrir(etat(COURSES, PLAN, { objectifs: [{ ...SEMI, debut: jour(-15) }] }));
  verifier('Semaines passées sans sortie longue : la suite repart de la plus longue vraiment faite', true, await manquee.evaluate(() => { const s = prevuesSemaine('2026-12-28').find((x) => x.nom === 'Sortie longue'); return s.fixe.km <= 13.2; }));

  /* ---------- 5. Modifier, déplacer, supprimer une séance du plan ---------- */
  const gerer = (nom) => p.click(`#seances-contenu .gerer button:text-is("${nom}")`);
  verifier('Séance du plan : trois actions', ['Voir le plan', 'Modifier', 'Supprimer'], await p.locator('#seances-contenu .gerer button').allTextContents());
  await gerer('Modifier');
  verifier('Modifier : ce jour seulement, distance du plan remplie', ['Ce jour seulement', longue, false], [await texte(p, 'seance-portee'), Number((await p.inputValue('#seance-distance')).replace(',', '.')), await p.isVisible('#seance-programme')]);
  await p.click('#form-seance button[type=submit]');
  verifier('Rien de changé : rien n\'est enregistré', {}, (await etatDe(p)).jours);
  await gerer('Modifier'); await p.fill('#seance-distance', '9'); await p.click('#form-seance button[type=submit]');
  verifier('Sortie raccourcie à 9 km pour ce jour', ['9km', true], [court(await p.textContent('#seances-contenu .distance')), (await p.locator('#seances-contenu .discret').allTextContents()).includes('Modifiée pour ce jour.')]);
  await p.click('#jour-retablir');
  verifier('Rétablir : la distance du plan revient', [longue, {}], [Number(court(await p.textContent('#seances-contenu .distance')).replace(',', '.').match(/[\d.]+/)[0]), (await etatDe(p)).jours]);
  await gerer('Modifier'); await p.fill('#seance-date', '2027-01-03'); await p.click('#form-seance button[type=submit]');
  const deplacee = await p.evaluate(() => [prevuesDu('2027-01-02').length, prevuesDu('2027-01-03').map((x) => [x.nom, x.fixe.km, x.blocs.map((b) => b.zone).join()])]);
  verifier('Déplacée au dimanche, avec sa distance et sa consigne', [0, [['Sortie longue', longue, 'facile']]], deplacee);
  await gerer('Supprimer');
  verifier('Supprimée : plus rien samedi ni dimanche', [0, 0], await p.evaluate(() => [prevuesDu('2027-01-02').length, prevuesDu('2027-01-03').filter((x) => x.type !== 'repos').length]));

  /* ---------- 6. Noter une séance du plan ---------- */
  await p.click('#seances-jours button:nth-child(3)');
  const [prevue] = await p.evaluate(() => prevuesDu('2026-12-30').map((x) => [x.nom, x.fixe.km]));
  await p.evaluate(() => { const [x] = prevuesDu('2026-12-30'); ouvrirCourse(null, x, dateLocale()); });
  verifier('Saisie d\'une séance du plan : nom rempli, distance en gris', [prevue[0], String(prevue[1]).replace('.', ',')], [await p.inputValue('#course-nom'), await p.getAttribute('#course-distance', 'placeholder')]);
  await p.fill('#course-distance', '8'); await p.fill('#course-m', '45'); await p.click('#course-valider');
  verifier('Après l\'enregistrement : objectif de la semaine suivante', true, /Course enregistrée : \d+ kcal\. Semaine prochaine : [\d,]+ km/.test(court(await p.textContent('#annonce'))));

  /* ---------- 7. Supprimer l'objectif ---------- */
  await p.click('[data-partie=accueil]'); await p.click('#accueil-objectifs li button'); await p.click('#suivi-supprimer');
  const vide = await etatDe(p);
  verifier('Objectif supprimé avec ses changements de jour ; séances notées gardées', [[], {}, COURSES.length + 1], [vide.objectifs, vide.jours, vide.seances.length]);
  verifier('Les courses du programme reviennent', ['Fractionné', 'Sortie longue'], await p.evaluate(() => prevuesSemaine('2027-01-04').filter((x) => x.type === 'course').map((x) => x.nom)));
  await p.click('#annonce button');
  verifier('Annuler : l\'objectif revient', 1, (await etatDe(p)).objectifs.length);

  /* ---------- 8. Musculation ---------- */
  const m = await ouvrir(etat([], PLAN));
  await nouvel(m, 'muscu');
  verifier('Exercices proposés : ceux du programme avec charge, sans doublon', [true, true, 1], await m.$$eval('#objectif-exercice option', (l) => { const n = l.map((x) => x.value); return [n.includes('Squat'), n.includes('Rowing barre'), n.filter((x) => x === 'Squat').length]; }));
  await m.selectOption('#objectif-exercice', 'Squat'); await m.fill('#objectif-charge', '0'); await m.fill('#objectif-date', '2027-03-06'); await m.click('#objectif-valider');
  verifier('Charge nulle : refusée', true, (await texte(m, 'err-objectif-charge')).length > 10);
  await m.fill('#objectif-charge', '105'); await m.fill('#objectif-reps', '15'); await m.click('#objectif-valider');
  verifier('15 répétitions : refusé', '12 au plus : au-delà, l\'estimation n\'est plus fiable.', await texte(m, 'err-objectif-reps'));
  await m.fill('#objectif-reps', '1'); await attendreAvis(m); await m.waitForTimeout(300);
  verifier('Rien de validé, 80 kg × 8 au programme = 101,3 kg : point de départ ; 105 kg en 9,6 semaines : +3,6 %, réaliste', true, (await texte(m, 'objectif-avis')).startsWith('RéalisteNiveau déclaré, à confirmer par une séance validée. Si tu valides tout le plan : ≈ 10'));
  await m.fill('#objectif-charge', '150'); await m.waitForTimeout(350);
  const trop = await texte(m, 'objectif-avis');
  verifier('150 kg : trop court, avec une date réaliste à la place', [true, true, true], [trop.startsWith('Trop court'), trop.includes('+48 %'), /Viser le \d+ \p{L}+ 202[78]/u.test(trop)]);
  await m.fill('#objectif-charge', '105'); await creer(m);
  const suivi = await m.locator('#suivi-plan tbody tr').allTextContents();
  verifier('Plan : une ligne par semaine jusqu\'au test', [10, true], [suivi.length, court(suivi.at(-1)).includes('Test : 1')]);
  const charges = await m.evaluate(() => { const plan = planActif(), s = seancesProgramme(plan)[1], x = s.exercices[0]; return ['2027-01-11', '2027-02-15', '2027-02-22'].map((l) => { const w = semaineExercice(plan, s, x, l).objectif; return [w.length, w[0].chargeKg]; }); });
  verifier('Deux dernières semaines : séries divisées par deux, charges tenues', [true, true, true], [charges[0][0] === 4, charges[2][0] === 2, charges[2][1] >= charges[1][1]]);
  const test = await m.evaluate(() => prevuesDu('2027-03-06').filter((x) => x.jourJ).map((x) => [x.nom, x.exercices[0].fixe.map((v) => [v.reps, v.chargeKg])])[0]);
  verifier('Jour J : montée progressive, puis 105 kg', ['Test Squat', [5, 3, 2, 1, 1], 105, true], [test[0], test[1].map((x) => x[0]), test[1].at(-1)[1], test[1].every((x, i) => !i || x[1] > test[1][i - 1][1])]);
  const propose = (texteProgramme) => m.evaluate((x) => { const garder = etat.programme; etat.programme = x ? { ...garder, texte: x } : null; const l = [joursProposes('course'), joursProposes('rando')]; etat.programme = garder; return l; }, texteProgramme);
  verifier('Jours proposés sans programme : mardi, jeudi, dimanche ; randonnée mercredi, dimanche', [[1, 3, 6], [2, 6]], await propose(''));
  const [libres] = await propose('Lundi : Footing 8 km\nMardi : A\nSquat : 90 kg\nMercredi : B\nCurl : 10 kg\nJeudi : C\nPresse à cuisses : 100 kg');
  verifier('Avec jambes mardi et jeudi, footing lundi : lundi gardé, jours de jambes évités, un jour de week-end', [true, false, false, true], [libres.includes(0), libres.includes(1), libres.includes(3), libres.some((j) => j >= 5)]);
  verifier('Le programme n\'est pas réécrit : le squat y suivait déjà un cycle', PLAN.texte, (await etatDe(m)).programme.texte);
  await m.click('#fen-suivi [data-fermer]');

  await nouvel(m, 'muscu'); await m.selectOption('#objectif-exercice', 'Développé militaire'); await m.fill('#objectif-charge', '50'); await m.fill('#objectif-date', '2027-05-08');
  verifier('Exercice jamais noté : série récente et séance demandées', [true, true], [await m.isVisible('#bloc-objectif-serie'), await m.isVisible('#bloc-objectif-place')]);
  await m.click('#objectif-valider');
  verifier('... obligatoires', true, (await texte(m, 'err-objectif-serie')).length > 10);
  await m.fill('#objectif-serie-charge', '37,5'); await m.fill('#objectif-serie-reps', '8'); await creer(m);
  const militaire = await etatDe(m);
  verifier('37,5 kg × 8 = 47,5 kg ; ajouté à la première séance de musculation, en cycle', [47.5, true], [militaire.objectifs.find((x) => x.exercice === 'Développé militaire').departKg, militaire.programme.texte.includes('Rowing barre : 3 × 8-12 à 60 kg\nDéveloppé militaire : 4 × 8 à 37,5 kg, +2,5 kg, cycle de force')]);
  await m.click('#fen-suivi [data-fermer]');
  await nouvel(m, 'muscu'); await m.selectOption('#objectif-exercice', 'Rowing barre'); await m.fill('#objectif-charge', '70'); await m.fill('#objectif-reps', '5'); await m.fill('#objectif-date', '2027-04-30'); await creer(m);
  verifier('Exercice en double progression : il passe en cycle, départ 60 × (1 + 8 ÷ 30) = 76 kg', [true, 76], await m.evaluate(() => { const plan = planActif(), s = seancesProgramme(plan)[1], x = s.exercices[1]; return [reglageExercice(x).cycle, suivreCycle(plan, s, x).max]; }));
  const seul = await ouvrir(etat());
  await nouvel(seul, 'muscu'); await seul.selectOption('#objectif-exercice', 'Squat'); await seul.fill('#objectif-charge', '100'); await seul.fill('#objectif-serie-charge', '75'); await seul.fill('#objectif-serie-reps', '8'); await seul.selectOption('#objectif-place', 'jour 2'); await seul.fill('#objectif-date', '2027-04-30'); await creer(seul);
  verifier('Sans programme : une séance « Force » est créée le jour choisi', 'Mercredi : Force\nSquat : 4 × 8 à 75 kg, +5 kg', (await etatDe(seul)).programme.texte);

  const rythme = await seul.evaluate(() => { const garder = etat.objectifs, lire = () => maxPrevu('Squat', '2027-05-10'); etat.objectifs = []; const sans = lire(); etat.objectifs = [{ ...garder[0], chargeKg: 92.5, date: '2027-06-12' }]; const facile = lire(); etat.objectifs = garder; return [Math.round(sans), facile >= sans * 0.98]; });
  verifier('Objectif facile : la progression normale n\'est pas freinée', true, rythme[1]);

  /* ---------- 9. Randonnée ---------- */
  const r = await ouvrir(etat());
  await nouvel(r, 'rando'); await r.fill('#objectif-km', '20'); await r.fill('#objectif-denivele', '1200'); await r.fill('#objectif-date', '2027-03-21'); await r.fill('#objectif-semaine', '10'); await r.fill('#objectif-longue', '8'); await r.waitForTimeout(350);
  verifier('Randonnée 20 km, 1 200 m, 12 semaines : réaliste, 8 h 54 de marche', 'RéalisteMarche ≈ 8 h 54, sans les pauses.', await texte(r, 'objectif-avis'));
  await creer(r);
  const rando = await r.evaluate(() => { const { semaines } = [...plansObjectifs().plans.values()][0]; return { max: Math.max(...semaines.map((w) => w.longue)), dplus: Math.max(...semaines.flatMap((w) => w.seances.filter((x) => !x.jourJ).map((x) => x.fixe.dplus || 0))), noms: [...new Set(semaines.flatMap((w) => w.seances.map((x) => x.nom)))] }; });
  verifier('Sortie la plus longue : 75 % du jour J, 15 km et 900 m au plus', [true, true, true], [rando.max >= 14 && rando.max <= 15, rando.dplus >= 700 && rando.dplus <= 900, rando.noms.includes('Marche en côte')]);
  await r.click('#fen-suivi [data-fermer]'); await r.click('[data-partie=seances]'); await r.click('#nouvelle-rando');
  await r.fill('#course-nom', 'Tour du lac'); await r.fill('#course-distance', '12'); await r.fill('#course-denivele', '900'); await r.fill('#course-h', '1');
  verifier('Randonnée à 12 km/h : aucun chiffre affiché', ['–'], [court(await r.textContent('#course-bilan div:nth-child(1) dd'))]);
  await r.click('#course-valider');
  verifier('12 km/h en marchant : refusé', 'Cela ferait 12 km/h. Vérifie la distance et la durée.', await texte(r, 'err-course-distance'));
  await r.fill('#course-h', '3'); await r.click('#course-valider');
  verifier('Une fois notée : 12 km en 3 h, 4 km/h', 'Randonnée enregistrée : 1 007 kcal', court(await r.textContent('#annonce')).replace('Annuler', ''));
  verifier('En 3 h : notée, 1 007 kcal', ['rando', 'Tour du lac'], await r.evaluate(() => [etat.seances.at(-1).type, etat.seances.at(-1).nom]));
  verifier('... affichée', true, court(await r.textContent('#seances-contenu')).includes('12 km · 3 h · 900 m D+ · ≈ 1 007 kcal'));

  const bilanMedical = async (age, sexe) => { const x = await ouvrir({ ...etat(), profils: [{ ...PROFIL, age, sexe }] }); await nouvel(x); return (await texte(x, 'objectif-sante')).includes('bilan médical'); };
  verifier('Bilan médical conseillé dès 35 ans pour un homme, 45 ans pour une femme', [false, true, false, true], [await bilanMedical(33, 'homme'), await bilanMedical(35, 'homme'), await bilanMedical(43, 'femme'), await bilanMedical(45, 'femme')]);
  verifier('Consigne de sécurité toujours affichée', true, /poitrine/.test(await texte(r, 'objectif-sante')));

  /* ---------- 10. Réussite, date passée, deux objectifs ---------- */
  const fini = await ouvrir(etat([...COURSES, course('j', jour(-2), 'Semi', 21.2, 108)], null, { objectifs: [{ ...SEMI, debut: jour(-60), date: jour(-2) }, { ...SEMI, id: 'b', nom: 'Dix', distanceKm: 10, tempsMin: 40, debut: jour(-60), date: jour(-5) }] }));
  const lignes = (await fini.locator('#accueil-objectifs li').allTextContents()).map(court);
  verifier('Semi couru en 1:48:00 pour 1:50:00 visé : atteint', true, lignes.some((l) => l.startsWith('Semi du printemps') && l.includes('✓ Atteint')));
  verifier('10 km en 50 min pour 40 visé : date passée', true, lignes.some((l) => l.startsWith('Dix') && l.includes('Date passée')));
  const suite = await ouvrir(etat(COURSES, null, { objectifs: [{ ...SEMI, id: 'a', distanceKm: 10, tempsMin: null, date: '2027-02-14' }, SEMI] }));
  verifier('Deux courses : le second plan commence le lendemain de la première', ['2027-02-15', 0], await suite.evaluate(() => { const { plans, parDate } = plansObjectifs(); return [plans.get('semi').debut, [...parDate.values()].filter((l) => l.length > 1).length]; }));

  /* ---------- 11. Sauvegarde ---------- */
  const sauvegarde = etat(COURSES, PLAN, { objectifs: [SEMI] });
  const lire = (x) => suite.evaluate((e) => { try { return normaliser(verifierEtat(e)).objectifs.length; } catch (err) { return err.message; } }, x);
  verifier('Sauvegarde avec objectif : relue', 1, await lire(sauvegarde));
  verifier('Ancienne sauvegarde, sans objectif : acceptée', 0, await lire((({ objectifs, ...reste }) => reste)(copie(sauvegarde))));
  const abime = copie(sauvegarde); abime.objectifs[0].distanceKm = -3;
  verifier('Objectif abîmé : fichier refusé', true, String(await lire(abime)).includes('Objectif n° 1'));

  /* ---------- 12. Petits et grands écrans ---------- */
  for (const largeur of [320, 390, 720]) {
    const x = await ouvrir(etat(COURSES, PLAN, { objectifs: [SEMI, { id: 'k', type: 'muscu', nom: 'Squat 110 kg', debut: jour(0), date: '2027-03-06', exercice: 'Squat', chargeKg: 110, reps: 1, departKg: 101.33 }] }), { viewport: { width: largeur, height: 844 } });
    const deborde = () => x.evaluate(() => { const z = [...document.querySelectorAll('dialog[open]')].at(-1) || document.documentElement; return z.scrollWidth > z.clientWidth; }), l = [await deborde()];
    for (const n of [1, 2]) { await x.click(`#accueil-objectifs li:nth-child(${n}) button`); l.push(await deborde()); await x.click('#suivi-modifier'); await x.waitForTimeout(300); l.push(await deborde()); await x.click('#fen-objectif [data-fermer]'); await x.click('#fen-suivi [data-fermer]'); }
    verifier(`Largeur ${largeur} px : aucun débordement`, [false, false, false, false, false], l);
  }

  verifier('Aucune erreur JavaScript', [], pages.flatMap((x) => x.erreurs));
  await navigateur.close();
  terminer();
})();
