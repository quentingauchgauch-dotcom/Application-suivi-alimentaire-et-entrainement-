/* Tests du trail : séances, programme, objectif daté et plan. Lancer : node tests/trail.cjs
   Données inventées. Aujourd'hui : mardi 29 décembre 2026. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');

const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const PLAN = { texte: 'Lundi : Footing 8 km\nMardi : Force A\nSquat : 4 × 6 à 90 kg, +5 kg\nSamedi : Trail des crêtes 12 km, 400 m D+', modifieLe: '2026-12-21', debut: '2026-12-21', semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
const sortie = (id, date, type, nom, distanceKm, deniveleM, dureeMin) => ({ id, date, type, nom, dureeMin, met: null, course: { distanceKm, deniveleM } });
const etat = (seances = [], autres = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme: null, reglages: { dernierExport: null, vueSeances: 'jour' }, ...autres });
const DIX = sortie('dix', '2026-12-20', 'course', '10 km', 10, null, 50);

(async () => {
  const navigateur = await chromium.launch(), pages = [];
  const ouvrir = async (e = etat(), partie = 'seances', contexte = {}) => {
    const p = await ouvrirPage(navigateur, { contexte, partie, avant: async (x) => {
      await x.clock.setFixedTime(new Date(2026, 11, 29, 18));
      await x.addInitScript((t) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', t); }, JSON.stringify(e));
    } });
    pages.push(p);
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const enregistrer = (p) => p.click('#form-seance button[type=submit]');
  const remplir = async (p, champs) => { for (const [id, v] of Object.entries(champs)) await p.fill('#' + id, v); };
  const annonce = async (p) => court(await p.textContent('#annonce')).replace('Annuler', '');
  const objectifTrail = async (p, champs) => { await p.click('[data-partie=accueil]'); await p.click('#accueil-objectifs .bouton.large'); await p.click('#objectif-type label:has([value=trail])'); await remplir(p, champs); };

  await Promise.all([
  /* ---------- 1. Noter un trail ---------- */
  (async () => {
    const p = await ouvrir();
    await p.click('#nouvelle-trail');
    verifier('Noter un trail : le bon sport est choisi', ['Trail', 'trail'], [await texte(p, 'course-titre'), await p.locator('#course-type input:checked').inputValue()]);
    await remplir(p, { 'course-distance': '15', 'course-denivele': '600', 'course-h': '1', 'course-m': '50' });
    verifier('15 km, 600 m, 1 h 50 : 7:20 /km et 21 km-effort', 'Allure7:20 /kmKm-effort21100 m D+ = 1 kmDépense≈ 1 222 kcal', await texte(p, 'course-bilan'));
    await p.click('#course-valider');
    verifier('Sans nom : refus', 'Donne un nom à la séance.', await texte(p, 'err-course-nom'));
    await p.fill('#course-nom', 'tour du pic'); await p.fill('#course-distance', '-15'); await p.click('#course-valider');
    verifier('Distance négative : refus', 'La distance doit dépasser 0 km.', await texte(p, 'err-course-distance'));
    await p.fill('#course-distance', '60'); await p.click('#course-valider');
    verifier('60 km en 1 h 50 : refus', 'Cela ferait 32,7 km/h. Vérifie la distance et la durée.', await texte(p, 'err-course-distance'));
    await p.fill('#course-distance', '15'); await p.click('#course-valider');
    const [s] = (await etatDe(p)).seances;
    verifier('Validé : enregistré comme trail', ['trail', 'Tour du pic', 15, 600], [s.type, s.nom, s.course.distanceKm, s.course.deniveleM]);
    verifier('Message : « Trail enregistré »', 'Trail enregistré : 1 222 kcal', await annonce(p));
    verifier('Même dépense que la même sortie notée en course', true, await p.evaluate(() => { const [x] = etat.seances; return metSeance(x) === metSeance({ ...x, type: 'course' }); }));
    /* Changer de sport après coup */
    await p.evaluate(() => ouvrirCourse(etat.seances[0])); await p.click('#course-type label:has([value=course])');
    verifier('Passer en course : le titre suit, le km-effort disparaît', ['Modifier la course', false], [await texte(p, 'course-titre'), (await texte(p, 'course-bilan')).includes('effort')]);
    await p.click('#course-valider');
    verifier('Enregistré en course', 'course', (await etatDe(p)).seances[0].type);
    await p.evaluate(() => ouvrirCourse(etat.seances[0])); await p.fill('#course-nom', 'Trail du pic'); await p.click('#course-valider');
    verifier('Une course nommée « Trail du pic » est un trail', 'trail', (await etatDe(p)).seances[0].type);
  })(),

  /* ---------- 2. Créer, placer, programme ---------- */
  (async () => {
    const p = await ouvrir(etat([], { programme: PLAN }));
    await p.click('#mienne-creer'); await p.click('#seance-type label:has([value=trail])'); await remplir(p, { 'seance-nom': 'Boucle du lac', 'seance-distance': '14', 'seance-denivele': '500' }); await enregistrer(p);
    verifier('Mes séances : un trail doit porter ce mot pour entrer dans le plan', 'Le nom doit contenir « trail ».', await texte(p, 'err-seance-nom'));
    await p.fill('#seance-nom', 'Trail du lac'); await enregistrer(p);
    verifier('Trail du lac enregistré', ['trail', 14, 500], await etatDe(p).then(({ mesSeances: [m] }) => [m.type, m.distanceKm, m.deniveleM]));
    await p.fill('#mienne-date', '2026-12-31'); await p.click('#form-mienne button[type=submit]');
    verifier('Placé jeudi : 14 km et 500 m D+', [true, true], [(await texte(p, 'seances-contenu')).includes('Trail du lac'), (await texte(p, 'seances-contenu')).includes('14km · 500 m D+')]);
    await p.click('#miennes-liste button:has(strong:text-is("Trail du lac"))'); await p.click('#mienne-ou label:nth-child(2)'); await p.selectOption('#mienne-jour', '6'); await p.click('#form-mienne button[type=submit]');
    verifier('Placé chaque dimanche dans le programme', [true, 'trail'], await p.evaluate(() => [etat.programme.texte.endsWith('Dimanche : Trail du lac 14 km 500 m D+'), lireProgramme(etat.programme.texte).seances.at(-1).type]));
    await p.evaluate(() => preparerSeance({ date: '2027-01-01' })); await p.click('#seance-type label:has([value=trail])'); await remplir(p, { 'seance-nom': 'Reconnaissance', 'seance-distance': '9' }); await enregistrer(p);
    verifier('Ajouté un seul jour : nom libre', ['Reconnaissance', 'trail', 9], await etatDe(p).then(({ jours }) => { const [x] = jours['2027-01-01'].avec; return [x.nom, x.type, x.distanceKm]; }));
  })(),
  (async () => {
    /* La montée compte dans la progression : 12 km, 400 m prévus le samedi */
    const suite = async (deniveleM, distanceKm = 12) => { const p = await ouvrir(etat([sortie('a', '2026-12-26', 'trail', 'Trail des crêtes', distanceKm, deniveleM, 90)], { programme: PLAN })); return p.evaluate(() => { const x = prevuesDu('2027-01-02').find((y) => y.type === 'trail'), { objectif, refaire } = coursePrevue(x, '2026-12-28'); return [objectif.km, objectif.dplus, refaire]; }); };
    const [reussi, plat, oublie, court2] = await Promise.all([suite(400), suite(100), suite(null), suite(400, 8)]);
    verifier('12 km et 400 m faits : 12,5 km (+ 5 %) et 420 m', [12.5, 420, false], reussi);
    verifier('12 km avec 100 m seulement : 12 km et 400 m à refaire', [12, 400, true], plat);
    verifier('Montée pas notée : supposée faite', [12.5, 420, false], oublie);
    verifier('8 km sur 12 : plafonné à 10 % de plus que la plus longue sortie', [8.8, 290], court2.slice(0, 2));
  })(),

  /* ---------- 3. Données d'avant : « course » nommée trail ---------- */
  (async () => {
    const vieux = etat([sortie('a', '2026-12-20', 'course', 'Trail des crêtes', 12, 400, 90), sortie('b', '2026-12-22', 'course', 'Footing', 8, null, 45)], {
      programme: PLAN, mesSeances: [{ id: 'm', nom: 'Trail du soir', type: 'course', distanceKm: 8, deniveleM: null }],
      objectifs: [{ id: 'o', type: 'course', nom: 'Trail 25 km', debut: '2026-12-21', date: '2027-04-04', distanceKm: 25, deniveleM: 1500, tempsMin: null, jours: [1, 3, 6], depart: { km: 20, longue: 12 } }],
      jours: { '2027-05-01': { sans: ['course|trail des crêtes'], avec: [{ id: 'x', nom: 'Trail des crêtes', type: 'course', distanceKm: 9, deniveleM: 200, remplace: 'course|trail des crêtes' }] } }
    });
    const p = await ouvrir(vieux);
    verifier('Anciennes données : ce qui s\'appelle trail devient un trail', [['trail', 'course'], ['trail'], ['trail']], await p.evaluate(() => [etat.seances.map((s) => s.type), etat.mesSeances.map((s) => s.type), etat.objectifs.map((s) => s.type)]));
    verifier('... la séance modifiée pour un jour garde son lien', [1, 9, 200], await p.evaluate(() => { const l = prevuesDu('2027-05-01').filter((x) => x.type === 'trail'); return [l.length, l[0].fixe.km, l[0].fixe.dplus]; }));
    verifier('... et le plan se construit', ['Trail long', true], await p.evaluate(() => { const { semaines } = plansObjectifs().plans.get('o'); return [semaines[2].seances.at(-1).nom, semaines.at(-1).seances.at(-1).jourJ]; }));
    const exporte = await p.evaluate(() => { const copie = JSON.parse(JSON.stringify(etat)); return JSON.stringify(normaliser(verifierEtat(copie))) === JSON.stringify(etat); });
    verifier('Sauvegarde relue à l\'identique', true, exporte);
  })(),

  /* ---------- 4. Objectif et plan ---------- */
  (async () => {
    const p = await ouvrir(etat([DIX]));
    await objectifTrail(p, { 'objectif-km': '25', 'objectif-date': '2027-04-04' }); await p.click('#objectif-but label:nth-child(2)');
    verifier('Trail : distance libre, montée, temps et montée du mois', [false, true, true, true, true], [await p.isVisible('#objectif-distance'), await p.isVisible('#objectif-km'), await p.isVisible('#objectif-denivele'), await p.isVisible('#objectif-h'), await p.isVisible('#objectif-dplus')]);
    await p.click('#objectif-but label:nth-child(1)');
    await p.click('#objectif-valider');
    verifier('Montée oubliée : refus', 'Le dénivelé est à renseigner.', await texte(p, 'err-objectif-denivele'));
    await p.fill('#objectif-denivele', '-5'); verifier('Montée négative : refus', true, (await texte(p, 'err-objectif-denivele')).includes('négatif'));
    await p.fill('#objectif-denivele', '1500'); await p.fill('#objectif-date', '2026-12-29'); await p.click('#objectif-valider');
    verifier('Date du jour : refus', 'Choisis une date à venir.', await texte(p, 'err-objectif-date'));
    await remplir(p, { 'objectif-date': '2027-04-04', 'objectif-semaine': '20', 'objectif-longue': '10', 'objectif-dplus': '200' }); await p.waitForTimeout(320);
    /* 40 km-effort ; 50 min aux 10 km ; Riegel, puis correction du marathon : 245,9 min */
    verifier('25 km et 1 500 m, 10 km en 50 min : 4 h 06 aujourd\'hui, réaliste', [true, true, true], await texte(p, 'objectif-avis').then((t) => [t.startsWith('Réaliste'), t.includes("Aujourd'hui ≈ 4 h 06"), t.includes('un sentier technique prend plus de temps')]));
    verifier('14 semaines', 'Voir les 14 semaines', court(await p.textContent('#objectif-apercu summary')));
    await p.click('#objectif-valider');
    const o = (await etatDe(p)).objectifs[0];
    verifier('Plan créé', ['trail', 'Trail 25 km', 25, 1500, { km: 20, longue: 10, dplus: 200 }], [o.type, o.nom, o.distanceKm, o.deniveleM, o.depart]);
    const pic = await p.evaluate(() => picObjectif(etat.objectifs[0]));
    verifier('Plus grosse sortie : 28,85 km-effort, donc 18 km', 18.03, pic.longue, 0.02);
    verifier('... et 1 082 m de montée', 1082, pic.dplus, 1);
    const plan = await p.evaluate(() => plansObjectifs().plans.get(etat.objectifs[0].id).semaines);
    const longues = plan.map((w) => w.seances.find((x) => x.nom === 'Trail long')).filter(Boolean);
    verifier('Semaine 1 : 10,5 km et 300 m, puis 400 et 500 m', [[10.5, 300], [11, 400], [11.5, 500]], longues.slice(0, 3).map((x) => [x.fixe.km, x.fixe.dplus]));
    verifier('Séances : côtes, montées au seuil, terrain vallonné, footing', true, ['Trail en côtes', 'Trail au seuil', 'Trail vallonné', 'Endurance'].every((n) => plan.some((w) => w.seances.some((x) => x.nom === n))));
    verifier('Jour J : 25 km, 1 500 m, le 4 avril', ['2027-04-04', 25, 1500, 'trail'], plan.at(-1).seances.filter((x) => x.jourJ).map((x) => [x.date, x.fixe.km, x.fixe.dplus, x.type])[0]);
    verifier('Durée annoncée pour la sortie longue : 10,5 km et 300 m à 6:27 /km d\'effort', 87.1, await p.evaluate((x) => detailSortie(x, x.fixe).dureeMin, longues[0]), 0.2);
    verifier('Sortie à atteindre affichée', 'Plus grosse sortie validée : 10 km. À atteindre : 18 km · 1 080 m D+.', await texte(p, 'suivi-semaine'));
    await p.click('#fen-suivi [data-fermer]');
    verifier('Accueil : temps du trail avec ceux des courses', [true, true], await texte(p, 'accueil-courses').then((t) => [t.includes('Trail 25 km≈ 4 h 05') || t.includes('Trail 25 km≈ 4 h 06'), t.includes('10 km≈ 50:00')]));
    /* Un trail validé fait avancer le plan */
    await p.evaluate(() => { etat.seances = [...etat.seances, { id: 'n', date: '2026-12-29', type: 'trail', nom: 'Trail long', dureeMin: 80, met: null, course: { distanceKm: 11, deniveleM: 350 } }]; });
    verifier('11 km et 350 m validés : semaine suivante à 12 km, 450 m au plus', [true, 450], await p.evaluate(() => { const x = prevuesSemaine('2027-01-04').find((y) => y.nom === 'Trail long'); return [x.fixe.km > 11 && x.fixe.km <= 12.1, x.fixe.dplus]; }));
    await p.reload(); verifier('Après fermeture : l\'objectif est là', 'Trail 25 km', (await etatDe(p)).objectifs[0].nom);
  })(),
  (async () => {
    const p = await ouvrir(etat([DIX]));
    await objectifTrail(p, { 'objectif-km': '50', 'objectif-denivele': '3000', 'objectif-date': '2027-02-07', 'objectif-semaine': '15', 'objectif-longue': '10', 'objectif-dplus': '100' }); await p.waitForTimeout(400);
    verifier('50 km, 3 000 m en 6 semaines : « Trop court », montée citée, autre date', [true, true, true], await texte(p, 'objectif-avis').then((t) => [t.startsWith('Trop court'), /Ta plus grosse sortie atteindrait .* m D\+, contre .* m D\+ conseillés/.test(t), t.includes('Viser le')]));
    await p.fill('#objectif-km', '20'); await p.fill('#objectif-denivele', '13000'); await p.evaluate(() => { objectifRegle.tentee = true; actualiserObjectif(); });
    verifier('650 m par km : refus', 'Cela ferait 650 m de montée par km. Vérifie la distance et le dénivelé.', await texte(p, 'err-objectif-denivele'));
  })(),

  /* ---------- 5. Règles, sur 400 objectifs tirés au hasard ---------- */
  (async () => {
    const p = await ouvrir();
    const r = await p.evaluate(() => {
      let g = 33;
      const al = () => (g = (g * 1103515245 + 12345) % 2147483648) / 2147483648, ent = (a, b) => a + Math.floor(al() * (b - a + 1)), auj = dateLocale();
      const c = { plans: 0, km: 0, montee: 0, seule: 0, double: 0, jour: 0, note: 0, jourJ: 0, verdict: 0 };
      for (let t = 0; t < 400; t++) {
        etat.seances = Array.from({ length: ent(0, 15) }, (_, i) => { const distanceKm = ent(30, 250) / 10; return { id: 's' + i, date: ajouterJours(auj, -ent(0, 90)), type: ['course', 'trail', 'rando'][ent(0, 2)], nom: 'Sortie ' + i, dureeMin: distanceKm * ent(6, 10), met: null, course: { distanceKm, deniveleM: al() < 0.6 ? ent(0, 1200) : null } }; });
        const faire = (id, type, distanceKm, deniveleM, dans) => ({ id, type, nom: id, debut: auj, date: ajouterJours(auj, dans), distanceKm, deniveleM, tempsMin: al() < 0.4 ? distanceKm * ent(5, 10) : null, jours: [0, 1, 2, 3, 4, 5, 6].sort(() => al() - 0.5).slice(0, ent(2, 6)).sort(), depart: { km: ent(0, 50), longue: ent(0, 22), dplus: ent(0, 900) } });
        const km = ent(5, 100), o = faire('o', 'trail', km, km * ent(0, 80), ent(20, 300)), autre = al() < 0.4 ? faire('c', 'course', 10, null, ent(5, 200)) : null;
        etat.objectifs = [o, ...(autre && autre.date !== o.date ? [autre] : [])].sort((a, b) => a.date.localeCompare(b.date));
        const { plans, parDate } = plansObjectifs(), { semaines } = plans.get('o'), seul = etat.objectifs.length === 1;
        c.plans++;
        if (!semaines.at(-1).seances.some((x) => x.jourJ && x.date === o.date)) c.jourJ++;
        for (const l of parDate.values()) if (new Set(l.map((x) => x.objectif)).size > 1) c.double++;
        const faits = etat.seances.filter((s) => s.type !== 'rando').map((s) => ({ date: s.date, km: s.course.distanceKm, dplus: s.course.deniveleM || 0 }));
        if (seul) for (const w of semaines) {
          const recents = faits.filter((x) => x.date < w.lundi && joursEntre(x.date, w.lundi) <= 30), declare = joursEntre(lundiDe(auj), w.lundi) < 30, max = Math.max(3, declare ? o.depart.longue : 0, ...recents.map((x) => x.km)), haut = Math.max(declare ? o.depart.dplus : 0, ...recents.map((x) => x.dplus), 0);
          if (w.genre === 'charge' && w.lundi > auj && w.seances.length < 2) c.seule++;
          for (const x of w.seances) {
            if (!(x.note || x.blocs) || /undefined|NaN|null/.test(x.note + JSON.stringify(x.blocs || ''))) c.note++;
            if (!x.jourJ) {
              if (x.fixe.km > max * 1.1 + 0.05 && max > 3) c.km++;
              if ((x.fixe.dplus || 0) > Math.max(haut * 1.2, haut + 100) + 0.01) c.montee++;
              if (!o.jours.includes(x.jour)) c.jour++;
            }
            if (x.date >= auj) faits.push({ date: x.date, km: x.fixe.km, dplus: x.fixe.dplus || 0 });
          }
        }
        const e = evaluerObjectif(o, plans.get('o'));
        if (!['realiste', 'ambitieux', 'court'].includes(e.verdict) || /NaN|undefined/.test(JSON.stringify(e)) || !(e.acquis >= 0 && e.acquis <= 1)) c.verdict++;
      }
      return c;
    });
    verifier('400 plans de trail au hasard', 400, r.plans);
    verifier('... aucune sortie au-delà de + 10 % en distance', 0, r.km);
    verifier('... aucune au-delà de + 20 % ou + 100 m en montée', 0, r.montee);
    verifier('... au moins deux sorties par semaine de charge', 0, r.seule);
    verifier('... jamais un plan de course et un de trail le même jour', 0, r.double);
    verifier('... jours choisis respectés, jour J présent', [0, 0], [r.jour, r.jourJ]);
    verifier('... consignes et verdicts complets', [0, 0], [r.note, r.verdict]);
  })(),

  /* ---------- 6. Progression, CSV, petits écrans ---------- */
  (async () => {
    const p = await ouvrir(etat([sortie('a', '2026-12-13', 'trail', 'Trail des crêtes', 12, 300, 90), sortie('b', '2026-12-20', 'trail', 'Trail des crêtes', 12, 900, 105), DIX]), 'bilan');
    await p.selectOption('#progression-choix', { label: "Tous les trails : allure à l'effort" });
    /* 90 min ÷ 15 = 6:00 ; 105 min ÷ 21 = 5:00 : plus lent au km, meilleur à l'effort */
    verifier('Progression à l\'effort : 6:00 puis 5:00', [360, 300], await p.evaluate(() => suivisPossibles().find((x) => x.cle === 't:').points.map((x) => x.valeur)));
    const lu = await p.evaluate((t) => convertirCsv(t), 'date;type;seance;exercice;serie;reps;charge_kg;distance_km;denivele_m;duree_min;met\n2026-12-13;trail;Boucle;;;;;12;300;90;\n2026-12-14;course;Trail du matin;;;;;8;;50;\n2026-12-15;course;Piste;;;;;5;;25;');
    verifier('CSV : trail, course nommée trail, course', [[], ['trail', 'trail', 'course']], [lu.erreurs, lu.seances.map((s) => s.type)]);
  })(),
  (async () => {
    const releve = [];
    for (const width of [320, 720]) {
      const p = await ouvrir(etat([DIX], { programme: PLAN }), 'seances', { viewport: { width, height: 800 } }), deborde = async () => releve.push(await p.evaluate(() => { const z = [...document.querySelectorAll('dialog[open]')].at(-1) || document.documentElement; return z.scrollWidth - z.clientWidth; }));
      await deborde(); await p.click('#nouvelle-trail'); await deborde(); await p.click('#fen-course [data-fermer]'); await p.click('#mienne-creer'); await deborde(); await p.click('#fen-seance [data-fermer]');
      await objectifTrail(p, { 'objectif-km': '80', 'objectif-denivele': '4500', 'objectif-date': '2027-09-05' }); await p.waitForTimeout(320); await deborde();
      await p.click('#objectif-valider'); await deborde(); await p.click('#fen-suivi [data-fermer]'); await deborde();
    }
    verifier('320 et 720 px : rien ne déborde', Array(12).fill(0), releve);
  })()
  ]);

  verifier('Aucune erreur JavaScript', [], pages.flatMap((p) => p.erreurs));
  await navigateur.close();
  terminer();
})();
