/* Tests des prévisions quand rien n'est enregistré : séances et semaines manquées, saisie en attente, « Faite comme prévu », distances proposées.
   Lancer : node tests/previsions.cjs. Programme inventé. Aujourd'hui : mardi 22 décembre 2026. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const TEXTE = 'Lundi : Footing 8 km\nMardi : Force\nSquat : 4 × 6 à 90 kg, +5 kg\nCrunch : 3 × 10-15 à 15 kg\nJeudi : Haut\nRowing barre : 3 × 8-10 à 50 kg';
const plus = (date, jours) => { const [a, m, j] = date.split('-').map(Number); return new Date(Date.UTC(a, m - 1, j + jours)).toISOString().slice(0, 10); };
const avant = (semaines) => plus('2026-12-21', -7 * semaines); /* lundi, « semaines » avant cette semaine */
const plan = (semaines, change = {}) => ({ texte: TEXTE, modifieLe: avant(semaines), debut: avant(semaines), semaines: 10, allegee: true, margeCoursePct: 5, bases: {}, ...change });
let n = 0;
const muscu = (date, nom, ...exercices) => ({ id: 'm' + n++, date, type: 'muscu', nom, dureeMin: 55, met: null, intensite: 'classique', exercices: exercices.map(([e, chargeKg, ...reps]) => ({ nom: e, series: reps.map((x) => ({ reps: x, chargeKg })) })) });
const course = (date, nom, distanceKm) => ({ id: 'c' + n++, date, type: 'course', nom, dureeMin: distanceKm * 6, met: null, course: { distanceKm, deniveleM: null } });
/* Squat à 108 kg de maximum estimé, étape par étape (voir cycle.cjs) */
const SQUAT = [[8, 77.5], [8, 80], [9, 80], [6, 82.5], [6, 85], [5, 65], [5, 87.5], [4, 90], [3, 92.5], [3, 95]];
const TEXTES = SQUAT.map(([r, c], i) => (i === 5 ? '2 × 5 à 65 kg' : i === 9 ? '3, 3, 3, 3+ à 95 kg' : `4 × ${r} à ${String(c).replace('.', ',')} kg`));
const force = (lundi, etape) => muscu(plus(lundi, 1), 'Force', ['Squat', SQUAT[etape - 1][1], ...Array(etape === 6 ? 2 : 4).fill(SQUAT[etape - 1][0])]);
const etat = (programme, seances = []) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme, reglages: { dernierExport: null, vueSeances: 'jour' } });
const saisie = (date, nom, ...exercices) => ({ date, nom, duree: '', intensite: 'classique', exercices: exercices.map(([e, charge, ...reps]) => ({ nom: e, prevu: '', objectif: '', series: reps.map((x) => ({ reps: x, vise: '8', charge, inconnue: false })) })) });

(async () => {
  const navigateur = await chromium.launch();
  const pages = [];
  const ouvrir = async (e, brouillon = null, contexte) => {
    const p = await ouvrirPage(navigateur, { captures, contexte, avant: async (x) => {
      await x.clock.setFixedTime(new Date(2026, 11, 22, 18));
      await x.addInitScript(([t, b]) => { if (!localStorage.getItem('suivi.etat')) { localStorage.setItem('suivi.etat', t); if (b) localStorage.setItem('suivi.brouillon', b); } }, [JSON.stringify(e), brouillon && JSON.stringify(brouillon)]);
    } });
    pages.push(p);
    await p.click('[data-partie=seances]');
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  /* Objectif dans « dans » semaines (0 = cette semaine) */
  const vise = (p, nom, dans = 0) => p.evaluate(([x, d]) => {
    const pl = planActif(), { seances } = lireProgramme(pl.texte), l = ajouterJours(lundiDe(dateLocale()), 7 * d), s = seances.find((y) => y.nom === x || y.exercices.some((e) => e.nom === x));
    if (s.type === 'course') { const w = semaineCourse(pl, s, l); return w.etat === 'manque' ? 'manque' : texteCourse(w.objectif); }
    const w = semaineExercice(pl, s, s.exercices.find((e) => e.nom === x), l);
    return w.etat === 'manque' ? 'manque' : texteSeries(w.etat === 'fait' ? w.fait : w.objectif);
  }, [nom, dans]).then(court);
  const suite = async (p, nom, combien) => { const l = []; for (let i = 0; i < combien; i++) l.push(await vise(p, nom, i)); return l; };
  const carte = async (p) => (await p.locator('#seances-contenu .repas').allTextContents()).map(court);
  const jour = (p, i) => p.click(`#seances-jours button:nth-child(${i})`);
  const bouton = (p, nom) => p.click(`#seances-contenu .bouton:text-is("${nom}")`);
  const numeros = (p, ...dans) => p.evaluate((l) => l.map((d) => { const w = semaineDuPlan(planActif(), ajouterJours(dateLocale(), 7 * d)); return `${w.numero}${w.vide ? ' vide' : ''}${w.allegee ? ' décharge' : ''}`; }), dans);

  /* ---------- 1. Semaines vides ---------- */
  const [rien, pause, decharge, long] = await Promise.all([
    etat(plan(3)),
    etat(plan(3), [force(avant(3), 1), force(avant(2), 2)]),
    etat(plan(7), [1, 2, 3, 4, 5].map((e) => force(avant(8 - e), e))),
    etat(plan(8), [1, 2, 3].map((e) => force(avant(9 - e), e)))
  ].map((e) => ouvrir(e)));
  verifier('Trois semaines sans rien : toujours en semaine 1', ['Semaine 1/10', '1 vide', '1 vide', '1 vide', '1', '2'], [await texte(rien, 'seances-semaine'), ...(await numeros(rien, -3, -2, -1, 0, 1))]);
  verifier('... mêmes charges qu\'au départ, puis la suite du plan', TEXTES.slice(0, 5), await suite(rien, 'Squat', 5));
  await rien.click('#seances-avant');
  verifier('Semaine vide : signalée dans l\'en-tête', 'Semaine 1/10 · reportée', await texte(rien, 'seances-semaine'));
  verifier('Deux semaines faites, une vide : la semaine 3 se rejoue', ['3 vide', '3', TEXTES[2], TEXTES[3]], [...(await numeros(pause, -1, 0)), await vise(pause, 'Squat'), await vise(pause, 'Squat', 1)]);
  verifier('Décharge et dernière semaine se décalent avec le plan', ['6 décharge', '10', '1'], await numeros(pause, 3, 7, 8));
  verifier('Semaine de décharge vide : du repos, elle compte. La semaine 7 vide se rejoue', ['6 décharge', '7 vide', '7', TEXTES[6]], [...(await numeros(decharge, -2, -1, 0)), await vise(decharge, 'Squat')]);
  /* 97,2 ÷ 1,4 = 69,4 → 70 kg */
  verifier('Quatre semaines vides et plus : retour en semaine 1, 10 % plus léger', ['4 vide', '1 vide', '1', '4 × 8 à 70 kg'], [...(await numeros(long, -2, -1, 0)), await vise(long, 'Squat')]);

  /* ---------- 2. Une séance manquée, les autres faites ---------- */
  const un = await ouvrir(etat(plan(2), [force(avant(2), 1), course(avant(2), 'Footing', 8), course(avant(1), 'Footing', 8.4), muscu(plus(avant(1), 3), 'Haut', ['Rowing barre', 50, 8, 8, 8])]));
  verifier('Force manquée en semaine 2 : le plan est en semaine 3, le squat reprend l\'étape 2', ['3', TEXTES[1]], [...(await numeros(un, 0)), await vise(un, 'Squat')]);
  verifier('... les prévisions suivent, décharge commune en semaine 6', [TEXTES[1], TEXTES[2], TEXTES[3], TEXTES[5], TEXTES[4], TEXTES[6], TEXTES[7], TEXTES[8]], await suite(un, 'Squat', 8));
  verifier('... les séances faites avancent', ['3 × 9 à 50 kg', '8,8 km'], [await vise(un, 'Rowing barre'), await vise(un, 'Footing')]);
  verifier('Carte du jour : la reprise est dite', true, (await carte(un))[0].startsWith('ForceRien de noté la semaine dernière : mêmes objectifs.Squat4 × 880kg'));
  await jour(un, 4);
  verifier('... pas pour une séance faite', false, (await carte(un))[0].includes('Rien de noté'));

  /* ---------- 3. Notée après coup ---------- */
  await un.click('#seances-avant'); await jour(un, 2);
  verifier('Séance oubliée : comptée comme non faite, deux façons de la noter', ['ForceNon faiteComptée comme non faite : mêmes objectifs la fois suivante.Faite comme prévuNoter après coupModifierSupprimer'], await carte(un));
  if (captures) await un.screenshot({ path: captures + '/90-manquee.png' });
  await bouton(un, 'Faite comme prévu');
  verifier('Faite comme prévu : date, séries et dernière durée remplies', ['2026-12-15', '7/7 séries', '55', '80', '8'], [await un.inputValue('#muscu-date'), await texte(un, 'muscu-avance'), await un.inputValue('#muscu-duree'), await un.inputValue('#muscu-exercices .charge'), await un.inputValue('#muscu-exercices .reps')]);
  if (captures) await un.screenshot({ path: captures + '/91-comme-prevu.png' });
  await un.click('#form-muscu button[type=submit]');
  verifier('... enregistrée, et les prévisions avancent d\'une étape', [[8, 8, 8, 8], [10, 10, 10], TEXTES[2], '3 × 11 à 15 kg'], [...(await etatDe(un)).seances.at(-1).exercices.map((x) => x.series.map((v) => v.reps)), await vise(un, 'Squat'), await vise(un, 'Crunch')]);
  const trou = await ouvrir(etat(plan(1, { texte: 'Mardi : Bras\nCurl pupitre : 2 × 10-15' })));
  await trou.click('#seances-avant'); await jour(trou, 2); await bouton(trou, 'Faite comme prévu'); await trou.fill('#muscu-duree', '20'); await trou.click('#form-muscu button[type=submit]');
  verifier('Charge inconnue : demandée, rien d\'enregistré', [true, 0], [(await trou.textContent('#muscu-exercices')).includes('Note la charge'), (await etatDe(trou)).seances.length]);
  /* Semaine 1 oubliée puis semaine 2 réussie : la semaine 1 garde l'objectif de l'époque */
  const tard = await ouvrir(etat(plan(3), [course(avant(3), 'Footing', 8), muscu(plus(avant(2), 1), 'Force', ['Squat', 100, 8, 8, 8, 8], ['Crunch', 15, 15, 15, 15]), course(avant(1), 'Footing', 8)]));
  verifier('Objectif d\'une semaine passée : sans les records venus après', ['4 × 8 à 77,5 kg', '3 × 10 à 15 kg', '3 × 10 à 17 kg'], (await tard.evaluate(() => { const p = planActif(), [, s] = lireProgramme(p.texte).seances, l = p.debut; return [texteSeries(objectifManque(p, s, s.exercices[0], l)), texteSeries(objectifManque(p, s, s.exercices[1], l)), texteSeries(objectifManque(p, s, s.exercices[1], ajouterJours(l, 14)))]; })).map(court));
  await tard.click('#seances-avant'); await tard.click('#seances-avant'); await jour(tard, 1); await bouton(tard, 'Faite comme prévu');
  verifier('Course oubliée : distance prévue remplie, durée à saisir', ['2026-12-07', '8,4', 'course-m'], [await tard.inputValue('#course-date'), await tard.inputValue('#course-distance'), await tard.evaluate(() => document.activeElement.id)]);
  await tard.click('#form-course button[type=submit]');
  verifier('... jamais enregistrée sans durée', [true, 3], [await tard.isVisible('#fen-course'), (await etatDe(tard)).seances.length]);
  await tard.fill('#course-m', '50'); await tard.click('#form-course button[type=submit]');
  verifier('... puis enregistrée à sa date', ['2026-12-07', 8.4], await etatDe(tard).then((e) => { const s = e.seances.at(-1); return [s.date, s.course.distanceKm]; }));

  /* ---------- 4. Séance commencée, jamais enregistrée ---------- */
  const [direct, oubliee, autre] = await Promise.all([
    ouvrir(etat(plan(0)), saisie('2026-12-22', 'Force', ['Squat', '90', '8', '8', '8', '8'], ['Crunch', '15', '15', '', ''])),
    ouvrir(etat(plan(1)), saisie('2026-12-15', 'Force', ['Squat', '77,5', '8', '8', '8', '8'], ['Crunch', '15', '15', '15', ''])),
    ouvrir(etat(plan(1)), saisie('2026-12-22', 'Haut', ['Rowing barre', '50', '8', '', '']))
  ]);
  /* 90 × 8 → 114. Semaine 1 : 114 ÷ 1,4 = 81,4 → 82,5 kg ; semaine 2 : 83,4 → 82,5 kg aussi, donc une répétition de plus */
  verifier('Séance en cours : un exercice terminé ajuste déjà la semaine suivante', '4 × 9 à 82,5 kg', await vise(direct, 'Squat', 1));
  verifier('... un exercice inachevé attend', '3 × 11 à 15 kg', await vise(direct, 'Crunch', 1));
  verifier('... l\'objectif du jour ne bouge pas', TEXTES[0], await vise(direct, 'Squat'));
  verifier('Séance de la semaine passée jamais enregistrée : elle compte', ['1', '2', TEXTES[1]], [...(await numeros(oubliee, -1, 0)), await vise(oubliee, 'Squat')]);
  verifier('... série manquante : même objectif', '3 × 10 à 15 kg', await vise(oubliee, 'Crunch'));
  await autre.click('#seances-avant'); await jour(autre, 2); await bouton(autre, 'Faite comme prévu');
  verifier('Une autre séance attend : « Faite comme prévu » ne l\'écrase pas', ['Haut', '1/3 séries', '« Haut » n\'est pas encore enregistrée.'], [await texte(autre, 'muscu-titre'), await texte(autre, 'muscu-avance'), await texte(autre, 'muscu-repris')]);
  await autre.click('#fen-muscu [data-fermer]');
  await direct.click('#plan-ouvrir'); await direct.selectOption('#plan-marge', '3');
  verifier('Le programme enregistré ne contient que les réglages', ['allegee', 'bases', 'debut', 'margeCoursePct', 'modifieLe', 'references', 'semaines', 'texte'], Object.keys((await etatDe(direct)).programme).sort());

  /* ---------- 5. Courses sans distance ---------- */
  const sans = 'Lundi : EF\nMercredi : Fractionné\nSamedi : Sortie longue';
  const [vierge, coureur] = await Promise.all([
    etat(plan(0, { texte: sans })),
    etat(plan(1, { texte: sans }), [course(avant(1), 'Reprise', 6), course(plus(avant(1), 2), 'Reprise', 10), course(plus(avant(1), 4), 'Reprise', 14)])
  ].map((e) => ouvrir(e)));
  verifier('Aucune course notée : distances proposées et prévisions', [['5 km', '5,3 km', '5,6 km'], ['5 km', '5 km'], ['8 km', '8,4 km']], [await suite(vierge, 'EF', 3), await suite(vierge, 'Fractionné', 2), await suite(vierge, 'Sortie longue', 2)]);
  verifier('D\'autres courses notées : distance du milieu, la plus longue pour la sortie longue', ['10 km', '14 km'], [await vise(coureur, 'EF'), await vise(coureur, 'Sortie longue')]);
  await jour(vierge, 6);
  verifier('... affichées comme des propositions', ['Sortie longue8kmDistance proposée : ta première sortie la remplace.Faire aujourd\'huiModifierSupprimer'], await carte(vierge));
  await bouton(vierge, 'Faire aujourd\'hui');
  verifier('... la saisie reste vide', ['', 'Proposition : 8 km'], [await vierge.inputValue('#course-distance'), await texte(vierge, 'course-objectif')]);
  await vierge.fill('#course-distance', '12'); await vierge.fill('#course-m', '75'); await vierge.click('#form-course button[type=submit]');
  verifier('La première sortie fixe la suite : 12 km + 5 %', '12,5 km', await vise(vierge, 'Sortie longue', 1));

  /* ---------- 6. Vue des 10 semaines ---------- */
  await pause.click('#plan-ouvrir'); await pause.click('#plan-vue label:nth-child(2)');
  const colonne = (p, i) => p.$$eval('#plan-seances .cycle:first-of-type', (l, k) => [...l[0].tBodies[0].rows].map((x) => x.children[k].innerText.replace(/\s+/g, ' ').trim()), i);
  verifier('Dix lignes, sans la semaine vide', ['1 30 nov.', '2 7 déc.', '3 21 déc.', '4 28 déc.'], (await colonne(pause, 0)).slice(0, 4));
  verifier('... faites, puis prévues', [10, '✓ 4 × 8 77,5 kg', '✓ 4 × 8 80 kg', '4 × 9 80 kg'], await colonne(pause, 1).then((l) => [l.length, ...l.slice(0, 3)]));
  await pause.click('#plan-apres');
  verifier('Cycle suivant puis retour', ['Cycle 2', 'Cycle 1'], [await texte(pause, 'plan-semaine'), await (async () => { await pause.click('#plan-avant'); return texte(pause, 'plan-semaine'); })()]);
  await long.click('#plan-ouvrir'); await long.click('#plan-vue label:nth-child(2)'); await long.click('#plan-avant');
  verifier('Cycle interrompu : seules ses semaines faites', ['Cycle 1', 3, true], [await texte(long, 'plan-semaine'), (await colonne(long, 0)).length, await long.isDisabled('#plan-avant')]);

  /* ---------- 7. Historiques au hasard ---------- */
  const hasard = await ouvrir(etat(plan(0)));
  verifier('400 historiques : rang de semaine sans saut, jamais plus d\'une étape d\'avance, 10 semaines par cycle au plus', [400, []], await hasard.evaluate((T) => {
    let graine = 7; const alea = () => (graine = (graine * 48271) % 2147483647) / 2147483647;
    const lundi = lundiDe(dateLocale()), etapes = [1, 2, 3, 4, 5, 7, 8, 9, 10], sauve = etat; let essais = 0; const ecarts = [];
    for (let e = 0; e < 400; e++) {
      const semaines = Math.floor(alea() * 26), debut = ajouterJours(lundi, -7 * semaines), allegee = alea() > 0.2, taux = alea(), seances = [];
      for (let i = 0; i < semaines; i++) {
        const l = ajouterJours(debut, 7 * i);
        if (alea() < taux) seances.push({ id: 'a' + i, date: ajouterJours(l, 1), type: 'muscu', nom: 'Force', dureeMin: 50, met: null, intensite: 'classique', exercices: [{ nom: 'Squat', series: Array.from({ length: 4 }, () => ({ reps: 1 + Math.floor(alea() * 10), chargeKg: 60 + 2.5 * Math.floor(alea() * 16) })) }] });
        else if (alea() < 0.4) seances.push({ id: 'b' + i, date: l, type: 'course', nom: 'Footing', dureeMin: 48, met: null, course: { distanceKm: 8, deniveleM: null } });
      }
      etat = { ...sauve, seances, programme: { ...sauve.programme, texte: T, debut, modifieLe: debut, allegee } };
      const p = planActif(), s = lireProgramme(T).seances.find((x) => x.nom === 'Force'), [x] = s.exercices, liste = allegee ? etapes : [...etapes, 6].sort((a, b) => a - b);
      const faux = (motif) => ecarts.push(`${e} : ${motif}`);
      let avantW = null, derniere = null;
      for (let i = 0; i < semaines + 12; i++) {
        const l = ajouterJours(debut, 7 * i), w = semaineDuPlan(p, l);
        if (w.numero < 1 || w.numero > 10) faux('numéro ' + w.numero);
        if (avantW && w.index < avantW.index) faux('retour en arrière');
        if (avantW && !avantW.vide && w.index !== avantW.index + 1 && !(w.numero === 1)) faux('saut');
        avantW = w;
        const fini = l < lundi, faite = seances.some((y) => y.nom === 'Force' && lundiDe(y.date) === l);
        if (!fini) {
          const v = semaineExercice(p, s, x, l);
          if (v.etat !== 'prevu' || !v.objectif.every((o) => o.reps >= 1 && o.chargeKg >= 2.5 && Number.isFinite(o.chargeKg))) faux('objectif invalide');
          if (!w.allegee) { const rang = liste.indexOf(v.numero); if (derniere && derniere.cycle === w.cycle ? rang > derniere.rang + 1 : rang > 0) faux(`étape ${v.numero} en semaine ${w.numero}`); derniere = { cycle: w.cycle, rang }; }
        } else if (faite && !w.allegee) {
          const rang = derniere && derniere.cycle === w.cycle ? derniere.rang + 1 : 0;
          derniere = { cycle: w.cycle, rang };
          const v = suivreExercice(p, s, x);
          if (etapeCycle(p, v.semaines, l) !== liste[Math.min(rang, liste.length - 1)]) faux('étape faite');
        }
      }
      for (let c = 1; c <= semaineDuPlan(p, lundi).cycle + 1; c++) { const k = lundisDuCycle(p, c).length; if (k < 1 || k > 10) faux(`cycle ${c} : ${k} semaines`); }
      essais++;
    }
    etat = sauve;
    return [essais, ecarts.slice(0, 5)];
  }, TEXTE));

  /* ---------- 8. Réserve sans décharge, affichage ---------- */
  verifier('Sans semaine de décharge : la semaine 6 garde 2 répétitions en réserve', [[2, null], 2], await hasard.evaluate(() => [[reserveEtape({ allegee: false }, 6), reserveEtape({ allegee: true }, 6)], reserveEtape({ allegee: true }, 5)]));
  await Promise.all([[320, 'light'], [390, 'dark']].map(async ([largeur, theme]) => {
    const x = await ouvrir(etat(plan(2, { texte: `${TEXTE}\nSamedi : Sortie longue` }), [force(avant(2), 1), course(avant(1), 'Footing', 8)]), null, { viewport: { width: largeur, height: 800 }, colorScheme: theme });
    const deborde = () => x.evaluate(() => { const f = [...document.querySelectorAll('dialog[open]')].at(-1) || document.querySelector('main'); return Math.max(0, document.documentElement.scrollWidth - innerWidth) + [f, ...f.querySelectorAll('button, h2, p, strong, small')].filter((e) => e.clientWidth > 0 && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).length; });
    const r = [await deborde()];
    if (captures) await x.screenshot({ path: `${captures}/92-reprise-${largeur}.png`, fullPage: true });
    await jour(x, 6); r.push(await deborde()); if (captures) await x.screenshot({ path: `${captures}/93-proposee-${largeur}.png` });
    await x.click('#seances-vue label:nth-child(2)'); r.push(await deborde()); if (captures) await x.screenshot({ path: `${captures}/94-semaine-${largeur}.png`, fullPage: true });
    await x.click('#seances-vue label:nth-child(1)'); await x.click('#seances-avant'); await jour(x, 2); r.push(await deborde());
    await x.click('#plan-ouvrir'); r.push(await deborde());
    verifier(`Largeur ${largeur} px : débordements (jour, course proposée, semaine, séance manquée, plan)`, [0, 0, 0, 0, 0], r);
  }));
  verifier('Erreurs JavaScript sur tous les parcours', [], pages.flatMap((x) => x.erreurs));
  terminer();
  await navigateur.close();
})();
