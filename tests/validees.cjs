/* Tests de la règle « séances validées seulement » : évaluation, prévisions et plans. Lancer : node tests/validees.cjs. CAPTURES=dossier pour des images.
   Données inventées. Aujourd'hui : mardi 29 décembre 2026. Les valeurs attendues sont calculées à la main, hors du code. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;
const jour = (k) => new Date(Date.UTC(2026, 11, 29 + k)).toISOString().slice(0, 10);
const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const course = (id, k, nom, distanceKm, dureeMin) => ({ id, date: jour(k), type: 'course', nom, dureeMin, met: null, course: { distanceKm, deniveleM: null } });
const muscu = (id, k, nom, exercices) => ({ id, date: jour(k), type: 'muscu', nom, dureeMin: 60, met: null, intensite: 'classique', exercices: exercices.map(([n, kg, ...reps]) => ({ nom: n, series: reps.map((r) => ({ reps: r, chargeKg: kg })) })) });
/* Plan commencé le lundi 7 décembre : Force A prévue les 8, 15 et 22, puis aujourd'hui */
const TEXTE = 'Mardi : Force A\nSquat : 4 × 8 à 80 kg, +5 kg\nRowing barre : 3 × 8-12 à 60 kg\nJeudi : Force B\nDéveloppé couché : 4 × 8 à 60 kg';
const plan = (k = -22, change = {}) => ({ texte: TEXTE, modifieLe: jour(k), debut: jour(k), semaines: 10, allegee: true, margeCoursePct: 5, bases: {}, ...change });
/* Squat à 101,3 kg : semaines 1 à 3 à 72,5 kg × 8, 75 kg × 8, 75 kg × 9 (même charge arrondie : une répétition de plus) */
const ETAPES = [[72.5, 8], [75, 8], [75, 9]];
const force = (id, k, etape) => muscu(id, k, 'Force A', [['Squat', ETAPES[etape - 1][0], ...Array(4).fill(ETAPES[etape - 1][1])]]);
const etat = (seances = [], programme = plan(), autres = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme, jours: {}, reglages: { dernierExport: null, vueSeances: 'jour' }, ...autres });
const SQUAT = (d) => ({ id: 'k', type: 'muscu', nom: 'Squat 110 kg', debut: jour(-22), date: '2027-03-06', exercice: 'Squat', chargeKg: 110, reps: 1, departKg: 101.33, ...d });
const SEMI = (d) => ({ id: 'semi', type: 'course', nom: 'Semi', debut: jour(0), date: '2027-04-18', distanceKm: 21.0975, deniveleM: null, tempsMin: null, jours: [0, 2, 5], depart: { km: 20, longue: 12 }, ...d });

(async () => {
  const navigateur = await chromium.launch(), pages = [];
  const ouvrir = async (e, brouillon = null) => {
    const p = await ouvrirPage(navigateur, { captures, avant: async (x) => {
      await x.clock.setFixedTime(new Date(2026, 11, 29, 18));
      await x.addInitScript(([t, b]) => { if (!localStorage.getItem('suivi.etat')) { localStorage.setItem('suivi.etat', t); if (b) localStorage.setItem('suivi.brouillon', b); } }, [JSON.stringify(e), brouillon && JSON.stringify(brouillon)]);
    } });
    pages.push(p);
    return p;
  };
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const ligne = async (p, nom) => (await p.$$eval('#accueil-force tbody tr', (l) => l.map((tr) => [...tr.cells].map((c) => c.textContent.replace(/[\u00a0\u202f]/g, ' '))))).find((l) => l[0] === nom);
  /* Objectif prévu : « 4 × 72,5 × 8 » */
  const vise = (p, nom, lundi, rang = 0) => p.evaluate(([n, l, i]) => { const q = planActif(), s = seancesProgramme(q)[i], x = s.exercices.find((e) => e.nom === n), w = semaineExercice(q, s, x, l), series = w.objectif; return `${w.etat} ${series.length} × ${series[0].chargeKg} × ${series[0].reps}`; }, [nom, lundi, rang]);
  const CETTE = jour(-1), APRES = jour(6);

  /* ---------- 1. Rien de validé ---------- */
  const [rien, vierge] = await Promise.all([ouvrir(etat([], plan(), { objectifs: [SQUAT()] })), ouvrir(etat())]);
  verifier('Rien de validé : aucun maximum affiché, même avec 80 kg au programme', true, (await texte(rien, 'accueil-force')).includes('Note une séance'));
  verifier('Le plan donne quand même la charge de départ : 101,3 ÷ 1,4 → 72,5 kg × 8', 'prevu 4 × 72.5 × 8', await vise(vierge, 'Squat', CETTE));
  verifier('Objectif : verdict sans chiffre prévu', false, (await texte(rien, 'accueil-objectifs')).includes('prévu ≈'));
  await rien.click('#accueil-objectifs li button');
  verifier('Suivi : niveau et prévision inconnus', ['?valide une séance', '?après 1 séance'], (await rien.locator('#suivi-valeurs > div').allTextContents()).map(court).slice(1).map((t) => t.replace(/^[^?]+/, '')));
  verifier('... avancement à zéro', 'Valide une séance pour mesurer tes progrès.', await texte(rien, 'suivi-semaine'));
  verifier('... aucun maximum prévu dans le tableau', true, (await rien.$$eval('#suivi-plan tbody tr', (l) => l.every((tr) => tr.lastElementChild.textContent === '–'))));

  /* ---------- 2. Une saisie en cours ne compte qu'une fois validée ---------- */
  const serie = (charge, reps) => ({ reps, vise: '8', charge, inconnue: false });
  const saisie = { date: jour(0), nom: 'Force A', duree: '60', intensite: 'classique', exercices: [{ nom: 'Squat', prevu: '', objectif: '', series: Array(4).fill(serie('90', '8')) }] };
  const encours = await ouvrir(etat([force('a', -21, 1), force('b', -14, 2), force('c', -7, 3)]), saisie);
  const avant = [await ligne(encours, 'Squat'), await vise(encours, 'Squat', APRES)];
  verifier('3 séances validées sur 3 : 101 kg aujourd\'hui, 101 + 5 = 106 kg en fin de cycle', ['Squat', '≈ 101 kg', '≈ 106 kg'], avant[0]);
  await encours.click('#accueil-jour .bouton.large');
  await encours.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); });
  await encours.evaluate(() => ouvrirMuscu(null, prevuesDu(dateLocale())[0]));
  await encours.fill('#muscu-duree', '60'); await encours.click('#muscu-valider');
  await encours.click('[data-partie=accueil]');
  verifier('Validée, 90 × (1 + 8 ÷ 30) = 114 kg : l\'évaluation et la prévision suivent, 114 + 5', ['Squat', '≈ 114 kg', '≈ 119 kg'], await ligne(encours, 'Squat'));
  verifier('... et la semaine suivante du plan aussi', true, avant[1] !== (await vise(encours, 'Squat', APRES)));

  /* ---------- 3. La prévision suit la part de séances validées ---------- */
  const [deux, une] = await Promise.all([ouvrir(etat([force('a', -21, 1), force('b', -14, 2)])), ouvrir(etat([force('a', -21, 1)]))]);
  verifier('2 validées sur 3 prévues : 101,3 + 5 × 2/3 = 105 kg', ['Squat', '≈ 101 kg', '≈ 105 kg'], await ligne(deux, 'Squat'));
  verifier('1 sur 3 : 101,3 + 5 × 1/3 = 103 kg', ['Squat', '≈ 101 kg', '≈ 103 kg'], await ligne(une, 'Squat'));
  if (captures) await deux.screenshot({ path: captures + '/v1-accueil.png', fullPage: true });

  /* ---------- 4. Corriger ou supprimer une séance validée recalcule tout ---------- */
  await deux.evaluate((s) => enregistrerSeance(s, 'Séance modifiée'), muscu('b', -14, 'Force A', [['Squat', 90, 8, 8, 8, 8]]));
  verifier('Séance corrigée à 90 kg : 114 kg, puis 114 + 5 × 2/3 = 117', ['Squat', '≈ 114 kg', '≈ 117 kg'], await ligne(deux, 'Squat'));
  await deux.evaluate(() => changerListes({ seances: etat.seances.filter((s) => s.id !== 'b') }, 'Séance supprimée'));
  verifier('Séance supprimée : retour à 101 kg, 1 sur 3', ['Squat', '≈ 101 kg', '≈ 103 kg'], await ligne(deux, 'Squat'));

  /* ---------- 5. Séance renommée, séance libre ---------- */
  const renommee = { [jour(-7)]: { sans: ['muscu|force a'], avec: [{ id: 'j', nom: 'Jambes du mardi', type: 'muscu', remplace: 'muscu|force a', exercices: [{ nom: 'Squat' }] }] } };
  const jambes = muscu('r', -7, 'Jambes du mardi', [['Squat', 75, 9, 9, 9, 9]]);
  const [liee, libre, legere, sansLien] = await Promise.all([
    ouvrir(etat([force('a', -21, 1), force('b', -14, 2), jambes], plan(), { jours: renommee })),
    ouvrir(etat([force('a', -21, 1), force('b', -14, 2), force('c', -7, 3), muscu('l', -2, 'Avec un ami', [['Squat', 100, 5], ['Rowing barre', 70, 12, 12, 12]])])),
    ouvrir(etat([force('a', -21, 1), force('b', -14, 2), force('c', -7, 3), muscu('l', -2, 'Avec un ami', [['Squat', 40, 10], ['Rowing barre', 30, 8]])])),
    ouvrir(etat([force('a', -21, 1), force('b', -14, 2), force('c', -7, 3)]))
  ]);
  verifier('Séance renommée ce jour-là puis validée : l\'exercice est fait, le plan avance', ['fait', 4], await liee.evaluate((l) => { const q = planActif(), [s] = seancesProgramme(q), x = s.exercices[0]; return [semaineExercice(q, s, x, l).etat, semaineExercice(q, s, x, lundiDe(dateLocale())).numero]; }, jour(-8)));
  verifier('Séance hors programme, 100 kg × 5 = 117 kg : l\'évaluation et le plan montent', ['Squat', '≈ 117 kg', '≈ 122 kg'], await ligne(libre, 'Squat'));
  verifier('... charge de la semaine 4 : 116,7 ÷ (1 + 9 ÷ 30) = 89,7 → 90 kg × 6, au lieu de 77,5', ['prevu 4 × 90 × 6', 'prevu 4 × 77.5 × 6'], [await vise(libre, 'Squat', CETTE), await vise(sansLien, 'Squat', CETTE)]);
  verifier('... rowing 70 kg × 12 au lieu de 60 × 8 : +2,5 kg', 'prevu 3 × 72.5 × 8', await vise(libre, 'Rowing barre', CETTE));
  verifier('Séance hors programme plus légère : rien ne baisse', [await ligne(sansLien, 'Squat'), await vise(sansLien, 'Squat', CETTE), 'prevu 3 × 60 × 8'], [await ligne(legere, 'Squat'), await vise(legere, 'Squat', CETTE), await vise(legere, 'Rowing barre', CETTE)]);

  /* ---------- 6. Séance allégée exprès, plan futur ---------- */
  const adaptee = muscu('d', -7, 'Force A', [['Squat', 50, 8, 8, 8, 8]]); adaptee.exercices[0].adapte = true;
  const objectif = await ouvrir(etat([force('a', -21, 1), force('b', -14, 2), adaptee], plan(), { objectifs: [SQUAT()] }));
  const temoin = await ouvrir(etat([force('a', -21, 1), force('b', -14, 2)], plan(), { objectifs: [SQUAT()] }));
  verifier('Objectif daté, séance allégée exprès : elle ne fait pas monter le maximum', await temoin.evaluate(() => Math.round(maxActuel('Squat') * 10)), await objectif.evaluate(() => Math.round(maxActuel('Squat') * 10)));
  const nouveau = await ouvrir(etat([muscu('v', -10, 'Ancienne séance', [['Squat', 80, 8, 8]])], plan(-1, { texte: 'Mardi : Jambes\nSquat : 4 × 8 à 60 kg, +5 kg' })));
  verifier('Nouveau programme à 60 kg, 80 kg × 8 déjà validés : il part de 101,3 kg, 72,5 kg × 8', 'prevu 4 × 72.5 × 8', await vise(nouveau, 'Squat', CETTE));

  /* ---------- 7. Course : prévision et plan ---------- */
  const BASE = course('dix', -30, '10 km', 10, 50), debut = jour(-22);
  const sorties = (n, km) => [-22, -20, -17, -15, -13, -10, -8, -6, -3].slice(0, n).map((k, i) => course('s' + i, k, 'Sortie', km, km * 6.5));
  const bilan = async (seances, d) => { const p = await ouvrir(etat([BASE, ...seances], null, { objectifs: [SEMI({ debut, ...d })] })); return { p, ...(await p.evaluate(() => { const o = etat.objectifs[0], r = regulariteSortie(o), e = evaluerObjectif(o, plansObjectifs().plans.get(o.id)); return { r, e, gain: gainCourse(joursEntre(dateLocale(), o.date) / 7) }; })) }; };
  const [tout, moitie, aucune] = await Promise.all([bilan(sorties(9, 7)), bilan(sorties(5, 7)), bilan([], { tempsMin: 108 })]);
  const attendu = (b, part) => Math.abs(b.e.prevu - b.e.actuel * (1 - b.gain * part)) < 1e-6;
  verifier('Prévision au jour J : gain du plan × part validée', [true, true, true], [attendu(tout, Math.min(1, 9 / tout.r.prevues)), attendu(moitie, 5 / moitie.r.prevues), attendu(aucune, 0)]);
  verifier('Moins de séances validées, prévision plus lente', true, tout.e.prevu < moitie.e.prevu && moitie.e.prevu < aucune.e.prevu);
  verifier('Aucune séance du plan validée : la prévision reste au niveau d\'aujourd\'hui', aucune.e.actuel, aucune.e.prevu);
  verifier('... réaliste seulement si le plan est suivi : verdict abaissé, raison donnée, aucune autre date proposée', ['ambitieux', 'realiste', true, false], [aucune.e.verdict, aucune.e.possible, aucune.e.raisons.some((x) => x.startsWith('0 séance validée sur ')), await aucune.p.evaluate(() => { ouvrirSuivi('semi'); return document.getElementById('suivi-avis').textContent.includes('Viser le'); })]);
  const [sansTemps, regulier] = await Promise.all([bilan([]), bilan(sorties(8, 7))]);
  verifier('Sans temps visé : 0 séance validée depuis 3 semaines abaisse aussi le verdict, 8 validées non', ['ambitieux', 'realiste'], [sansTemps.e.verdict, regulier.e.verdict]);
  if (captures) await aucune.p.screenshot({ path: captures + '/v2-objectif.png' });
  const debutant = await ouvrir(etat([BASE], null, { objectifs: [SEMI()] }));
  verifier('Plan créé aujourd\'hui : pas encore de prévision, le temps si tout est validé', [null, true], await debutant.evaluate(() => { const e = evaluerObjectif(etat.objectifs[0]); return [e.prevu, e.siPlan < e.actuel]; }));
  const cible = (p) => p.evaluate(() => { const o = etat.objectifs[0], w = plansObjectifs().plans.get(o.id).semaines.find((x) => x.lundi === lundiDe(dateLocale())); return Math.max(...w.seances.map((x) => x.fixe.km)); });
  const ancien = { debut, depart: { km: 20, longue: 12 } };
  const courtes = await ouvrir(etat(sorties(9, 5), null, { objectifs: [SEMI(ancien)] })), longues = await ouvrir(etat(sorties(9, 5).map((s, i) => (i % 3 === 2 ? { ...s, course: { distanceKm: 12, deniveleM: null } } : s)), null, { objectifs: [SEMI(ancien)] }));
  verifier('12 km déclarés, mais 5 km au plus validés en 3 semaines : la suite part de 5 km, +10 % au plus', true, (await cible(courtes)) <= 5.5);
  verifier('12 km validés : la suite part de 12 km', true, (await cible(longues)) > 8 && (await cible(longues)) <= 13.2);
  const manquee = await ouvrir(etat([course('s', -6, 'Sortie', 5, 32)], null, { objectifs: [SEMI({ ...ancien, debut: jour(-8) })] }));
  verifier('Une seule sortie longue manquée la première semaine : le niveau déclaré tient encore', true, (await cible(manquee)) > 8);
  verifier('Avancement : sorties validées seulement', 'Aucune sortie validée depuis 30 jours.', await (async () => { const p = await ouvrir(etat([], null, { objectifs: [SEMI()] })); await p.click('#accueil-objectifs li button'); return (await texte(p, 'suivi-semaine')).split(' À atteindre')[0]; })());

  /* ---------- 8. Retour en semaine 1, sauvegarde ---------- */
  await rien.click('#fen-suivi [data-fermer]');
  await sansLien.evaluate(() => document.getElementById('plan-recommencer').click());
  verifier('Retour en semaine 1 : le maximum validé est gardé', [101, true], await sansLien.evaluate(() => { const r = Object.values(etat.programme.references)[0]; return [Math.round(r.max), r.valide]; }));
  await rien.evaluate(() => document.getElementById('plan-recommencer').click());
  verifier('... sans séance validée, rien n\'est gardé', 0, await rien.evaluate(() => Object.keys(etat.programme.references || {}).length));
  verifier('Sauvegarde relue avec ces réglages', true, await sansLien.evaluate(() => { try { return normaliser(verifierEtat(JSON.parse(JSON.stringify(etat)))).seances.length === 3; } catch (e) { return e.message; } }));

  /* ---------- 9. Effacer le plan, garder les séances validées ---------- */
  const seances = [force('a', -21, 1), force('b', -14, 2), force('c', -7, 3), muscu('d', -5, 'Force B', [['Développé couché', 70, 8, 8, 8, 8]]), course('r', -9, '10 km', 10, 50)];
  const changes = { ...renommee, [jour(9)]: { sans: [], avec: [{ id: 'z', nom: 'Extra', type: 'muscu', exercices: [{ nom: 'Squat' }] }] } };
  const plein = () => ouvrir(etat(seances, plan(-22, { bases: { 'force a|rowing barre': jour(-22) } }), { jours: changes, objectifs: [SQUAT(), SEMI({ debut })] }));
  const effacer = async (p, ...cases) => { await p.click('[data-partie=reglages]'); await p.click('[data-ecran=donnees]'); await p.click('#plan-effacer'); for (const c of cases) await p.click(`#bloc-effacer-${c}`); };
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const [garde, tousEffaces] = await Promise.all([plein(), plein()]);
  await effacer(garde);
  verifier('Fenêtre : ce qui reste est écrit', ['Rien d\'autre n\'est touché : 5 séances validées, pesées, journal et profil.', 'Effacer les 2 objectifs', true, false], [await texte(garde, 'effacer-garde'), await texte(garde, 'effacer-objectifs-nom'), await garde.isChecked('#effacer-objectifs'), await garde.isChecked('#effacer-programme')]);
  if (captures) await garde.screenshot({ path: captures + '/v3-effacer.png' });
  verifier('Rien n\'est effacé avant l\'appui', 2, (await etatDe(garde)).objectifs.length);
  await garde.click('#form-effacer button[type=submit]');
  const net = await etatDe(garde);
  verifier('Effacé : objectifs et changements de jour partis, 5 séances et exercices gardés', [[], {}, seances, TEXTE], [net.objectifs, net.jours, net.seances, net.programme.texte]);
  verifier('Le plan repart de la semaine 1', ['2026-12-28', 1], [net.programme.debut, await garde.evaluate(() => semaineDuPlan(planActif(), dateLocale()).numero)]);
  verifier('Accueil rouvert, prévisions recalculées : squat 3 sur 3, 101 + 5 ; développé couché 70 × 8 = 88,7, 1 sur 1, + 2,5', [true, ['Squat', '≈ 101 kg', '≈ 106 kg'], ['Développé couché barre', '≈ 89 kg', '≈ 91 kg']], [await garde.isVisible('#ecran-accueil'), await ligne(garde, 'Squat'), await ligne(garde, 'Développé couché barre')]);
  verifier('Charges tirées des séances validées : 101,3 ÷ 1,4 → 72,5 kg ; 88,7 ÷ 1,4 = 63,3 → 62,5 kg au lieu de 55', ['prevu 4 × 72.5 × 8', 'prevu 4 × 62.5 × 8'], [await vise(garde, 'Squat', CETTE), await vise(garde, 'Développé couché', CETTE, 1)]);
  if (!captures) { /* le message est masqué sur les images */
    await garde.click('#annonce button');
    verifier('Annuler : tout revient', [2, 2, '2026-12-07'], await etatDe(garde).then((e) => [e.objectifs.length, Object.keys(e.jours).length, e.programme.debut]));
  }

  await effacer(tousEffaces, 'programme');
  verifier('Programme coché : l\'effet est annoncé', 'Sans programme, l\'accueil montre ton niveau actuel, sans prévision de force.', await texte(tousEffaces, 'effacer-suite'));
  await tousEffaces.click('#form-effacer button[type=submit]'); await tousEffaces.reload();
  const vide = await etatDe(tousEffaces);
  verifier('Tout effacé, après rechargement : seules les séances validées restent', [null, [], {}, seances, 1, 1], [vide.programme, vide.objectifs, vide.jours, vide.seances, vide.profils.length, vide.pesees.length]);
  verifier('Niveau tiré des séries : 75 kg × 9 = 97,5 kg, sans prévision', ['Squat', '≈ 98 kg'], await ligne(tousEffaces, 'Squat'));
  verifier('Course : le niveau d\'aujourd\'hui reste', true, (await texte(tousEffaces, 'accueil-courses')).includes('≈ 50:00'));
  await tousEffaces.click('[data-partie=reglages]'); await tousEffaces.click('[data-ecran=donnees]');
  verifier('Plus de plan : le bouton disparaît', false, await tousEffaces.isVisible('#plan-effacer'));
  const seulObjectif = await ouvrir(etat([], null, { objectifs: [SEMI()] })); await effacer(seulObjectif, 'objectifs');
  await seulObjectif.click('#form-effacer button[type=submit]');
  verifier('Objectif décoché : gardé', 1, (await etatDe(seulObjectif)).objectifs.length);
  await effacer(liee); await liee.click('#form-effacer button[type=submit]');
  verifier('Sans objectif ni changement cette semaine : effacé sans erreur', [{}, 3], await etatDe(liee).then((e) => [e.jours, e.seances.length]));

  verifier('Aucune erreur JavaScript', [], pages.flatMap((x) => x.erreurs));
  await navigateur.close();
  terminer();
})();
