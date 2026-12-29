/* Tests du cycle de force de 10 semaines, de la bibliothèque d'exercices, des repas modifiables et du prénom.
   Lancer : node tests/cycle.cjs. Programme inventé. Aujourd'hui : mardi 22 décembre 2026. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const LUNDI = '2026-12-21';
const plus = (date, jours) => { const [a, m, j] = date.split('-').map(Number); return new Date(Date.UTC(a, m - 1, j + jours)).toISOString().slice(0, 10); };
const PLAN = { texte: 'Mardi : Force\nSquat : 4 × 6 à 90 kg, +5 kg', modifieLe: LUNDI, debut: LUNDI, semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
let n = 0;
const seance = (date, nom, exercices) => ({ id: 'm' + n++, date, type: 'muscu', nom, dureeMin: 60, met: null, intensite: 'classique', exercices: exercices.map(([e, charge, ...reps]) => ({ nom: e, series: reps.map((x) => ({ reps: x, chargeKg: charge })) })) });
const etat = (programme = PLAN, seances = [], reste = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances, calibrages: [], programme, reglages: { dernierExport: null, vueSeances: 'jour' }, ...reste });
/* Les 10 séances d'un squat à 108 kg de maximum estimé (90 × 6), calculées à la main : 108 ÷ (1 + (rép. + réserve) ÷ 30), arrondi à 2,5 kg */
const SQUAT = [[8, 77.5], [8, 80], [9, 80], [6, 82.5], [6, 85], [5, 65], [5, 87.5], [4, 90], [3, 92.5], [3, 95]];
const cycleFait = (debut, jusque = 10, change = {}) => SQUAT.slice(0, jusque).map(([reps, charge], i) => seance(plus(debut, 7 * i + 1), 'Force', [['Squat', ...(change[i + 1] || [charge, ...Array(i === 5 ? 2 : 4).fill(reps)])]]));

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
  /* Objectif de la semaine n° « rang » du plan (1 = première) */
  const semaine = (p, rang, nom = 'Squat') => p.evaluate(([l, x]) => {
    const plan = planActif(), s = lireProgramme(plan.texte).seances.find((y) => y.exercices.some((e) => e.nom === x));
    const w = semaineExercice(plan, s, s.exercices.find((e) => e.nom === x), ajouterJours(plan.debut, 7 * (l - 1)));
    return w.etat === 'manque' ? 'manque' : texteSeries(w.etat === 'fait' ? w.fait : w.objectif);
  }, [rang, nom]);
  const maximum = (p) => p.evaluate(() => { const plan = planActif(), [s] = lireProgramme(plan.texte).seances; return suivreCycle(plan, s, s.exercices[0]).max; });

  /* ---------- 1. Les 10 semaines ---------- */
  let p = await ouvrir(etat());
  verifier('Squat 90 kg × 6 : maximum estimé 108 kg (Epley)', 108, await maximum(p));
  const dix = []; for (let i = 1; i <= 10; i++) dix.push(await semaine(p, i));
  verifier('Les 10 semaines du squat', ['4 × 8 à 77,5 kg', '4 × 8 à 80 kg', '4 × 9 à 80 kg', '4 × 6 à 82,5 kg', '4 × 6 à 85 kg', '2 × 5 à 65 kg', '4 × 5 à 87,5 kg', '4 × 4 à 90 kg', '4 × 3 à 92,5 kg', '3, 3, 3, 3+ à 95 kg'].join(' | '), dix.map(court).join(' | '));
  verifier('Semaine 11 : retour en semaine 1, +5 kg au maximum, 113 ÷ 1,4 = 80 kg', '4 × 8 à 80 kg', court(await semaine(p, 11)));
  verifier('Chaque semaine est plus lourde ou plus longue, pour tout maximum de 30 à 300 kg', 0, await p.evaluate(() => {
    let ecarts = 0;
    for (let max = 30; max <= 300; max += 0.5) {
      const s = semainesCycle(max, 4, true).filter((_, i) => i !== 5).map(([x]) => x);
      for (let i = 1; i < s.length; i++) if (!(s[i].chargeKg > s[i - 1].chargeKg || (s[i].chargeKg === s[i - 1].chargeKg && s[i].reps > s[i - 1].reps) || s[i].reps < s[i - 1].reps)) ecarts++;
    }
    return ecarts;
  }));
  verifier('Aucune semaine au-dessus du maximum estimé, de 30 à 300 kg', 0, await p.evaluate(() => {
    let ecarts = 0;
    for (let max = 30; max <= 300; max += 0.5) for (const s of semainesCycle(max, 4, true)) if (unRM(s[0].chargeKg, s[0].reps) > max * 1.001) ecarts++;
    return ecarts;
  }));
  const methodes = (l) => p.evaluate((x) => x.map((t) => (reglageExercice(lireExercice(t)).cycle ? 'cycle' : 'double')), l);
  verifier('Cycle de force d\'office : couché, squat, soulevé de terre et leurs autres noms', ['cycle', 'cycle', 'cycle', 'cycle', 'cycle', 'cycle'], await methodes(['Développé couché : 70 kg', 'Développé couché barre : 70 kg', 'Squat : 80 kg', 'back squat : 80 kg', 'Soulevé de terre : 100 kg', 'Deadlift : 100 kg']));
  verifier('... les variantes et accessoires gardent la double progression', ['double', 'double', 'double', 'double', 'double', 'double'], await methodes(['Hack squat : 60 kg', 'Développé couché haltères : 24 kg', 'Soulevé de terre roumain : 70 kg', 'Squat : PDC', 'Presse à cuisses : 100 kg', 'Squat : 80 kg, double progression']));
  verifier('Méthode choisie par écrit', ['cycle', 'Tempo lent'], [...(await methodes(['Développé militaire : 40 kg, cycle de force'])), await p.evaluate(() => lireExercice('Squat : 80 kg, cycle de force, tempo lent').note)]);

  /* ---------- 2. Ce que les séances changent ---------- */
  const [tenu, rate, record, sansCharge, facile] = await Promise.all([
    etat({ ...PLAN, modifieLe: '2026-12-07', debut: '2026-12-07' }, cycleFait('2026-12-07', 2)),
    etat({ ...PLAN, modifieLe: '2026-12-07', debut: '2026-12-07' }, cycleFait('2026-12-07', 2, { 2: [80, 8, 8, 6, 5] })),
    etat({ ...PLAN, modifieLe: '2026-12-07', debut: '2026-12-07' }, cycleFait('2026-12-07', 2, { 2: [90, 8, 8, 8, 8] })),
    etat({ ...PLAN, texte: 'Mardi : Force\nSquat' }),
    etat({ ...PLAN, texte: 'Mardi : Force\nSquat', modifieLe: '2026-12-14', debut: '2026-12-14' }, [seance('2026-12-15', 'Force', [['Squat', 70, 8, 8, 8, 8]])])
  ].map((e) => ouvrir(e)));
  verifier('Objectifs tenus deux semaines : semaine 3 comme prévu', [108, '4 × 9 à 80 kg'], [await maximum(tenu), court(await semaine(tenu, 3))]);
  verifier('Semaine 2 ratée (6 et 5 au lieu de 8) : maximum −5 %, 102,6 ÷ 1,333 = 77,5 kg', [102.6, '4 × 8 à 77,5 kg'], [Number((await maximum(rate)).toFixed(1)), court(await semaine(rate, 3))]);
  verifier('8 répétitions à 90 kg : nouveau maximum 114, 114 ÷ 1,333 = 85 kg', [114, '4 × 8 à 85 kg'], [Number((await maximum(record)).toFixed(1)), court(await semaine(record, 3))]);
  verifier('Sans charge au programme : charge à trouver', '4 × 8, charge à trouver', court(await semaine(sansCharge, 1)));
  verifier('Première séance à 70 kg × 8 avec 4 en réserve : maximum 98 kg, semaine 2 à 72,5 kg', [98, '4 × 8 à 72,5 kg'], [Number((await maximum(facile)).toFixed(1)), court(await semaine(facile, 2))]);

  /* ---------- 3. Fin de cycle : retour en semaine 1 avec les performances ---------- */
  const DEBUT = '2026-10-12', ancien = { ...PLAN, modifieLe: DEBUT, debut: DEBUT }; /* semaine 10 : 14 décembre. Le 22 : semaine 1 du cycle 2 */
  const [fini, reussi, manque, court4] = await Promise.all([
    etat(ancien, cycleFait(DEBUT)),
    etat(ancien, cycleFait(DEBUT, 10, { 10: [95, 3, 3, 3, 6] })),
    etat(ancien, cycleFait(DEBUT, 10, { 10: [95, 3, 2, 1, 1] })),
    etat(ancien, cycleFait(DEBUT, 4))
  ].map((e) => ouvrir(e)));
  verifier('Cycle réussi : semaine 1 du cycle 2 à 80 kg au lieu de 77,5', ['Semaine 1/10', '4 × 8 à 80 kg'], [await texte(fini, 'seances-semaine'), court(await semaine(fini, 11))]);
  verifier('Semaine 10 du cycle 2 : 113 ÷ 1,133 = 100 kg', '3, 3, 3, 3+ à 100 kg', court(await semaine(fini, 20)));
  verifier('Record en semaine 10 (6 répétitions à 95 kg) : maximum 114, puis 119 ÷ 1,4 = 85 kg', [114, '4 × 8 à 85 kg'], [Number((await maximum(reussi)).toFixed(1)), court(await semaine(reussi, 11))]);
  verifier('Semaine 10 ratée : pas de hausse. La série de 3 à 95 kg vaut 104,5 ÷ 1,4 = 75 kg', '4 × 8 à 75 kg', court(await semaine(manque, 11)));
  verifier('4 séances sur 10 : cycle trop court, aucune hausse', 108, await maximum(court4));
  verifier('Après 55 jours sans squat : reprise 10 % plus bas, 97,2 ÷ 1,4 = 70 kg', '4 × 8 à 70 kg', court(await semaine(court4, 11)));

  /* ---------- 4. À l'écran ---------- */
  await fini.click('#plan-ouvrir');
  verifier('Plan ouvert sur la semaine 1 du cycle 2', ['Semaine 1/10 · cycle 2', true], [await texte(fini, 'plan-semaine'), (await texte(fini, 'plan-seances')).includes('Squat4 × 880 kgNouveau cycle')]);
  await fini.click('#plan-vue label:nth-child(2)');
  const lignes = () => fini.$$eval('#plan-seances .cycle tbody tr', (l) => l.map((x) => x.children[1].innerText.replace(/\s+/g, ' ').trim()));
  verifier('Vue « 10 semaines » : une ligne par semaine', ['Cycle 2', 10, '4 × 8 80 kg', '3, 3, 3, 3+ 100 kg'], await (async () => { const l = await lignes(); return [await texte(fini, 'plan-semaine'), l.length, l[0], l[9]]; })());
  if (captures) await fini.screenshot({ path: captures + '/70-cycle.png' });
  await fini.click('#plan-avant');
  verifier('Cycle précédent : ce qui a été fait', ['Cycle 1', '✓ 4 × 8 77,5 kg', '✓ 2 × 5 65 kg'], await (async () => { const l = await lignes(); return [await texte(fini, 'plan-semaine'), l[0], l[5]]; })());
  verifier('Avant le premier cycle : rien', true, await fini.isDisabled('#plan-avant'));
  await fini.click('#fen-plan [data-fermer]');

  await p.click('#seances-contenu [data-ouvre=tableau]');
  verifier('Séance du jour : charges et répétitions exactes de la semaine 1', ['77,5', '8', true], [await p.inputValue('#muscu-exercices .serie:nth-child(4) .charge'), await p.getAttribute('#muscu-exercices .serie:nth-child(4) .reps', 'placeholder'), (await p.textContent('#muscu-exercices .exo-avant')).includes('Garde 4 rép. en réserve')]);
  for (const b of await p.$$('#muscu-exercices .cocher')) await b.click();
  await p.fill('#muscu-duree', '60'); await p.click('#form-muscu button[type=submit]');
  verifier('Après la séance : poids et répétitions de la semaine suivante', true, (await texte(p, 'annonce')).includes('Prochaine fois : Squat 4 × 8 à 80 kg'));
  const x10 = await ouvrir(etat({ ...PLAN, modifieLe: '2026-10-19', debut: '2026-10-19' }, cycleFait('2026-10-19', 9)));
  await x10.click('#seances-contenu [data-ouvre=tableau]'); await x10.click('#muscu-exercices .serie:nth-child(4) .cocher');
  verifier('Semaine 10, dernière série « 3+ » : ✓ met 3 et laisse corriger', ['3+', '3', 'reps'], [await x10.getAttribute('#muscu-exercices .serie:nth-child(4) .reps', 'placeholder'), await x10.inputValue('#muscu-exercices .serie:nth-child(4) .reps'), await x10.evaluate(() => document.activeElement.className)]);
  await x10.click('#fen-muscu [data-fermer]');

  /* ---------- 5. Réglage, redémarrage, anciennes données ---------- */
  await rate.click('#plan-ouvrir'); await rate.click('#plan-seances .nom-exo');
  verifier('Réglage du squat : dernière performance et maximum actuel', ['4', '80', '8', '5', 'Max estimé : 102,6 kg. Les 10 semaines en découlent.'], [...(await Promise.all(['series', 'charge', 'reps', 'pas'].map((c) => rate.inputValue('#exercice-' + c)))), await texte(rate, 'aide-exercice')]);
  await rate.fill('#exercice-charge', '100'); await rate.fill('#exercice-reps', '5');
  verifier('Nouvelle charge : maximum recalculé en direct, 100 × (1 + 5 ÷ 30)', 'Max estimé : 116,7 kg. Les 10 semaines en découlent.', await texte(rate, 'aide-exercice'));
  await rate.fill('#exercice-charge', '0'); await rate.click('#form-exercice button[type=submit]');
  verifier('Charge 0 en cycle de force : refus', 'Le cycle de force demande une charge.', await texte(rate, 'err-exercice'));
  await rate.fill('#exercice-charge', '100'); await rate.click('#form-exercice button[type=submit]');
  verifier('Charge fixée à la main : nouveau départ, 116,7 ÷ 1,333 = 87,5 kg', ['Squat : 4 × 5 à 100 kg, +5 kg', '4 × 8 à 87,5 kg'], [(await etatDe(rate)).programme.texte.split('\n')[1], court(await semaine(rate, 3))]);
  await rate.click('#plan-seances .nom-exo'); await rate.click('#exercice-methode label:nth-child(2)');
  verifier('Passage en double progression : champs adaptés', [false, true, '4'], [await rate.isVisible('#exercice-reps'), await rate.isVisible('#exercice-min'), await rate.inputValue('#exercice-series')]);
  await rate.fill('#exercice-min', '6'); await rate.fill('#exercice-max', '8'); await rate.click('#form-exercice button[type=submit]');
  verifier('... écrite dans le programme', 'Squat : 4 × 6-8 à 100 kg, +5 kg, double progression', (await etatDe(rate)).programme.texte.split('\n')[1]);
  await record.click('#plan-ouvrir'); await record.click('#plan-recommencer');
  verifier('Repartir de la semaine 1 : le maximum de 114 kg est gardé, 114 ÷ 1,4 = 82,5 kg', ['Semaine 1/10', 114, '4 × 8 à 82,5 kg'], [await texte(record, 'plan-semaine'), Number((await maximum(record)).toFixed(1)), court(await semaine(record, 1))]);
  verifier('... et la sauvegarde reste valide', 'ok', await record.evaluate(() => { try { verifierEtat(JSON.parse(localStorage.getItem('suivi.etat'))); return 'ok'; } catch (x) { return x.message; } }));
  const vieux = await ouvrir(etat({ ...PLAN, texte: 'Mardi : Force\nSquat : 90 kg', semaines: 6, modifieLe: '2026-11-09', debut: '2026-11-09' }, [seance('2026-12-08', 'Force', [['Squat', 90, 4, 4, 4]]), seance('2026-12-15', 'Force', [['Squat', 90, 5, 5, 5]])]));
  verifier('Ancien plan de 6 semaines : passe à 10, semaine 1 cette semaine, enregistré une fois pour toutes', ['Semaine 1/10', 10, LUNDI], [await texte(vieux, 'seances-semaine'), (await etatDe(vieux)).programme.semaines, (await etatDe(vieux)).programme.debut]);
  verifier('... les performances d\'avant fixent le départ : 90 kg × 5, maximum 105', [105, '4 × 8 à 75 kg'], [await maximum(vieux), court(await semaine(vieux, 1))]);

  /* ---------- 6. Bibliothèque ---------- */
  const b = await ouvrir(etat(null));
  const controle = await b.evaluate(() => {
    const cles = EXERCICES.flatMap((f) => [f.nom, ...f.autres].map(cleExercice)), analyse = new DOMParser();
    const dessins = EXERCICES.flatMap((f) => [null, 0, 1].map((ph) => dessinerExercice(f, ph)));
    return { nombre: EXERCICES.length, doubles: cles.length - new Set(cles).size, sansPose: EXERCICES.filter((f) => !POSES[f.pose] || !POSES[f.pose].c).length, sansMuscle: EXERCICES.filter((f) => !f.muscles.length || !f.materiel).length,
      casses: dessins.filter((d) => /NaN|undefined|null/.test(d) || analyse.parseFromString(d.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml').querySelector('parsererror')).length,
      minuscules: EXERCICES.filter((f) => !/^\p{Lu}/u.test(f.nom)).length, groupes: Object.entries(GROUPES_MUSCLES).filter(([, c]) => !EXERCICES.some((f) => c.includes(f.muscles[0]))).length, perdus: EXERCICES.filter((f) => ficheExercice(f.nom) !== f).length };
  });
  verifier('222 exercices : nom unique, muscle, matériel, repère et dessins valides pour chacun', { nombre: 222, doubles: 0, sansPose: 0, sansMuscle: 0, casses: 0, minuscules: 0, groupes: 0, perdus: 0 }, controle);
  const fiche = (l) => b.evaluate((x) => x.map((t) => { const f = ficheExercice(t); return f ? f.nom : null; }), l);
  verifier('Nom libre relié au bon dessin', ['Développé couché', 'Soulevé de terre', 'Tractions', 'Squat', null], await fiche(['developpe couche BARRE', 'Deadlift', 'tractions lestées', 'Squat tempo', 'Zumba']));
  const chercher = (t, g = '') => b.evaluate(([a, c]) => trouverExercices(a, c).map((f) => f.nom), [t, g]);
  verifier('Recherche par nom, muscle et matériel', ['Curl marteau', true, true, []], [(await chercher('curl mart'))[0], (await chercher('triceps poulie')).length >= 3, (await chercher('', 'Mollets')).every((x) => /mollet|pointes/i.test(x)), await chercher('xyz')]);

  await b.click('#programme-ouvrir');
  await b.click('#programme-ajouter');
  verifier('Séance sans nom : refus', 'Donne un nom à la séance, ou écris « Repos ».', await texte(b, 'err-programme-nom'));
  await b.selectOption('#programme-jour', '1'); await b.fill('#programme-nom', 'haut du corps'); await b.click('#programme-ajouter');
  const ajouter = async (rang, ...noms) => {
    await b.click(`#programme-apercu .repas:nth-child(${rang}) .bouton`);
    for (const nom of noms) { await b.fill('#bibliotheque-mot', nom); await b.click(`#bibliotheque-liste label:has(strong:text-is("${nom}"))`); }
    const bouton = await texte(b, 'bibliotheque-valider');
    await b.click('#bibliotheque-valider');
    return bouton;
  };
  verifier('Trois exercices choisis pour une séance', ['Ajouter (3)', 'Mardi : Haut du corps\nDéveloppé couché\nPompes : PDC\nCurl marteau'], [await ajouter(1, 'Développé couché', 'Pompes', 'Curl marteau'), await b.inputValue('#programme-texte')]);
  await b.selectOption('#programme-jour', '4'); await b.fill('#programme-nom', 'Bas du corps'); await b.press('#programme-nom', 'Enter');
  await ajouter(2, 'Squat', 'Planche');
  verifier('Autre séance : ses propres exercices', 'Vendredi : Bas du corps\nSquat\nPlanche : PDC', (await b.inputValue('#programme-texte')).split('\n\n')[1]);
  await b.click('#programme-apercu .repas:nth-child(1) .bouton'); await b.fill('#bibliotheque-mot', 'Pompes');
  verifier('Exercice déjà dans la séance : signalé, pas ajouté deux fois', [true, true], [await b.isDisabled('#bibliotheque-liste li:first-child input'), (await texte(b, 'bibliotheque-liste')).includes('PompesDéjà dans la séance')]);
  await b.fill('#bibliotheque-mot', 'mon exercice maison'); await b.click('#bibliotheque-libre');
  verifier('Exercice absent de la bibliothèque : ajout par son nom', 'Mon exercice maison', (await b.inputValue('#programme-texte')).split('\n')[4]);
  await b.click('#programme-apercu .repas:nth-child(1) li:nth-child(3) button[aria-label^="Monter"]'); await b.click('#programme-apercu .repas:nth-child(1) li:nth-child(4) button[aria-label^="Retirer"]');
  verifier('Monter et retirer un exercice', ['Développé couché', 'Curl marteau', 'Pompes'], await b.$$eval('#programme-apercu .repas:nth-child(1) .nom-exo strong', (l) => l.map((x) => x.textContent)));
  await b.click('#programme-apercu .repas:nth-child(1) .nom-exo'); await b.fill('#exercice-charge', '70'); await b.fill('#exercice-reps', '6'); await b.click('#form-exercice button[type=submit]');
  await b.click('#programme-apercu .repas:nth-child(2) li:nth-child(2) .nom-exo');
  verifier('Planche : réglée en secondes, sans cycle de force', ['Secondes min', false, '20', '60'], [await texte(b, 'exercice-min-nom'), await b.isVisible('#exercice-methode'), await b.inputValue('#exercice-min'), await b.inputValue('#exercice-max')]);
  await b.click('#fen-exercice [data-fermer]');
  await b.click('#programme-apercu .vignette');
  verifier('Image agrandie : départ, arrivée, muscles et consigne', [2, true, true], [await b.locator('#fiche-contenu .duo svg').count(), (await texte(b, 'fiche-contenu')).includes('MusclesPectoraux'), (await texte(b, 'fiche-contenu')).length > 60]);
  if (captures) await b.screenshot({ path: captures + '/71-fiche.png' });
  await b.click('#fen-fiche [data-fermer]');
  await b.click('#fen-programme [data-fermer]'); await b.waitForSelector('#annonce:has-text("non enregistré")');
  verifier('Fermeture sans enregistrer : signalée', ['Programme non enregistréEnregistrer', null], [await texte(b, 'annonce'), (await etatDe(b)).programme]);
  await b.click('#annonce button');
  verifier('... et rattrapable', 'Développé couché : 4 × 6 à 70 kg, +2,5 kg', (await etatDe(b)).programme.texte.split('\n')[1]);
  await b.click('#seances-contenu [data-ouvre=tableau]');
  verifier('Séance du jour : une image par exercice', [3, '60'], [await b.locator('#muscu-exercices .exo-image svg').count(), await b.inputValue('#muscu-exercices .serie:nth-child(1) .charge')]);
  await b.click('#muscu-ajouter'); await b.fill('#bibliotheque-mot', 'planche'); await b.click('#bibliotheque-liste label:has(strong:text-is("Planche"))'); await b.click('#bibliotheque-valider');
  verifier('Exercice ajouté pendant la séance : 3 séries, en secondes', [4, 3, 's'], [await b.locator('#muscu-exercices .exo').count(), await b.locator('#muscu-exercices .exo:nth-child(4) .serie').count(), await b.textContent('#muscu-exercices .exo:nth-child(4) .exo-unites span:last-child')]);
  for (const s of await b.$$('#muscu-exercices .exo:nth-child(1) .cocher')) await s.click();
  await b.fill('#muscu-exercices .exo:nth-child(4) .serie:nth-child(1) .reps', '45'); await b.fill('#muscu-duree', '45');
  verifier('Volume : 4 × 8 × 60 kg, les secondes ne comptent pas comme des répétitions', '1 920 kg', court(await b.textContent('#muscu-bilan dd')));
  await b.click('#form-muscu button[type=submit]'); await b.click('#form-muscu button[type=submit]');
  verifier('Séance enregistrée', ['Haut du corps', ['Développé couché', 'Planche']], [(await etatDe(b)).seances[0].nom, (await etatDe(b)).seances[0].exercices.map((x) => x.nom)]);

  /* ---------- 7. Majuscules ---------- */
  const m = await ouvrir(etat({ ...PLAN, texte: 'mardi : force du bas, avec un ami\nsquat : 90 kg, tempo lent\nplanche : PDC\njeudi : footing 8 km\ndimanche : repos' }, [seance('2026-12-15', 'force du bas', [['squat', 70, 8, 8]])]));
  const minuscules = () => m.evaluate(() => {
    const vus = [], racine = [...document.querySelectorAll('dialog[open]')].at(-1) || document.querySelector('#ecran-seances');
    for (const e of racine.querySelectorAll('h1, h2, p, strong, small, span, button, summary, label, th, td, dt, dd, option, figcaption, legend')) {
      if (!e.offsetParent && e.tagName !== 'OPTION') continue;
      const t = [...e.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join('').trim();
      if (/^\p{Ll}/u.test(t) && !/^(kg|s|kcal|séances?)$/.test(t) && !['SPAN'].includes(e.tagName + (e.previousSibling ? '' : 'x'))) vus.push(t);
    }
    return vus;
  });
  const releve = {};
  releve.seances = await minuscules(); await m.click('#seances-vue label:nth-child(2)'); releve.semaine = await minuscules(); await m.click('#seances-vue label:nth-child(1)');
  await m.click('#programme-ouvrir'); releve.programme = await minuscules(); await m.click('#programme-apercu .vignette'); releve.fiche = await minuscules(); await m.click('#fen-fiche [data-fermer]'); await m.click('#programme-apercu .bouton'); releve.bibliotheque = await minuscules(); await m.click('#fen-bibliotheque [data-fermer]'); await m.click('#fen-programme [data-fermer]');
  await m.click('#plan-ouvrir'); releve.plan = await minuscules(); await m.click('#plan-vue label:nth-child(2)'); releve.cycle = await minuscules(); await m.click('#fen-plan [data-fermer]');
  await m.click('#seances-contenu [data-ouvre=tableau]'); releve.muscu = await minuscules(); await m.click('#muscu-exercices .exo-titre'); releve.exo = await minuscules(); await m.click('#fen-exo [data-fermer]'); await m.click('#fen-muscu [data-fermer]');
  verifier('Aucun texte des séances ne commence par une minuscule', { seances: [], semaine: [], programme: [], fiche: [], bibliotheque: [], plan: [], cycle: [], muscu: [], exo: [] }, releve);

  /* ---------- 8. Repas et prénom ---------- */
  const j = await ouvrir(etat(null, [], { journal: [{ id: 'l1', date: LUNDI, repas: 'collation', alimentId: 'ciqual:1', nom: 'Banane', unite: 'g', quantite: 100, kcal: 90, protG: 1, glucG: 20, lipG: 0 }] }));
  await j.click('[data-partie=journal]');
  const repas = () => j.$$eval('#repas .tete-bloc h2', (l) => l.map((x) => x.textContent));
  verifier('Quatre repas au départ', ['Petit-déjeuner', 'Déjeuner', 'Dîner', 'Collations'], await repas());
  const cocher = async (...cles) => { await j.click('#repas-choisir'); for (const c of await j.$$('#choix-repas input')) await c.setChecked(cles.includes(await c.getAttribute('value'))); await j.click('#form-repas button[type=submit]'); };
  await cocher('petit-dejeuner', 'matin', 'dejeuner', 'gouter', 'diner', 'collation');
  verifier('Six repas', ['Petit-déjeuner', 'Collation du matin', 'Déjeuner', 'Collation de l\'après-midi', 'Dîner', 'Collation du soir', 'Repas par jour : 6'], [...(await repas()), await texte(j, 'repas-choisir')]);
  await cocher('dejeuner', 'diner');
  verifier('Deux repas', ['Déjeuner', 'Dîner'], await repas());
  await j.click('#repas section .rond'); await j.fill('#recherche', 'riz blanc cuit'); await j.click('#resultats-ciqual button');
  verifier('Ajout d\'un aliment : seuls les repas choisis sont proposés', ['Déjeuner', 'Dîner'], await j.$$eval('#quantite-repas option', (l) => l.map((x) => x.textContent)));
  await j.click('#fen-quantite [data-fermer]'); await j.click('#fen-recherche [data-fermer]');
  await j.click('#jour-avant');
  verifier('La veille, une collation était notée : elle reste visible', ['Déjeuner', 'Dîner', 'Collations'], await repas());
  await j.click('#jour-apres');
  await cocher();
  verifier('Aucun repas coché : refus', 'Garde au moins un repas.', await texte(j, 'err-repas'));
  await j.click('#fen-repas [data-fermer]');
  const partage = (e) => j.evaluate((x) => Object.fromEntries(Object.entries(repartirReste(x)).map(([c, k]) => [c, Math.round(k)])), e);
  verifier('2 000 kcal en deux repas : 35 et 30 parts, soit 1 077 et 923', { dejeuner: 1077, diner: 923 }, await partage({ cibleKcal: 2000, mange: {}, heure: 8, actifs: ['dejeuner', 'diner'] }));
  verifier('Six repas à 8 h : 25, 10, 35, 10, 30 et 10 parts sur 120', { 'petit-dejeuner': 417, matin: 167, dejeuner: 583, gouter: 167, diner: 500, collation: 167 }, await partage({ cibleKcal: 2000, mange: {}, heure: 8, actifs: ['petit-dejeuner', 'matin', 'dejeuner', 'gouter', 'diner', 'collation'] }));
  verifier('Sans collation, il reste 300 kcal le soir : proposées au dîner', { diner: 300 }, await partage({ cibleKcal: 2000, mange: { dejeuner: 1000, diner: 700 }, heure: 21, actifs: ['dejeuner', 'diner'] }));
  await j.click('[data-partie=reglages]'); await j.click('.onglets [data-ecran=profil]');
  await j.fill('#prenom', 'camille'); await j.fill('#nom', 'Dupré-Martin'); await j.click('#form-profil button[type=submit]'); await j.reload(); await j.click('[data-partie=reglages]');
  verifier('Prénom et nom : affichés en tête des Réglages, gardés après rechargement', ['Camille Dupré-Martin', ['dejeuner', 'diner']], [await texte(j, 'reglages-identite'), (await etatDe(j)).reglages.repas]);
  verifier('Réglages abîmés dans un fichier : remis en ordre', [['petit-dejeuner', 'dejeuner', 'diner', 'collation'], '', 40], await j.evaluate((e) => { const r = normaliser(verifierEtat({ ...e, reglages: { repas: ['inconnu'], prenom: 12, nom: 'x'.repeat(90) } })).reglages; return [r.repas, r.prenom, r.nom.length]; }, etat(null)));

  /* ---------- 9. Affichage ---------- */
  const charge = etat({ ...PLAN, texte: 'Mardi : Haut du corps\nDéveloppé couché : 70 kg\nSquat : 90 kg\nSoulevé de terre : 110 kg\nÉlévations latérales penchées à la poulie basse : 4 × 12-15 à 12,5 kg, superset\nPlanche : PDC\nSamedi : Grand tour 12,5 km, 250 m D+' }, [], { reglages: { dernierExport: null, prenom: 'Maximilienne-Alexandra', nom: 'De La Rochefoucauld' } });
  await Promise.all([[320, 'light'], [390, 'dark'], [720, 'light']].map(async ([largeur, theme]) => {
    const x = await ouvrir(charge, { viewport: { width: largeur, height: 844 }, colorScheme: theme });
    const deborde = () => x.evaluate(() => { const f = [...document.querySelectorAll('dialog[open]')].at(-1) || document.querySelector('main'); return Math.max(0, document.documentElement.scrollWidth - innerWidth) + [f, ...f.querySelectorAll('.bouton, h2, strong, small, td, th, select, .choix label, dd, figure, .exos li, .carte-tete, .identite')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).length; });
    const r = [];
    const vue = async (nom) => { r.push(await deborde()); if (captures) await x.screenshot({ path: `${captures}/72-${nom}-${largeur}-${theme}.png` }); };
    await x.click('#programme-ouvrir'); await vue('programme');
    await x.click('#programme-apercu .bouton'); await vue('bibliotheque');
    await x.click('#bibliotheque-liste li:nth-child(2) .vignette'); await vue('fiche');
    await x.click('#fen-fiche [data-fermer]'); await x.click('#fen-bibliotheque [data-fermer]'); await x.click('#programme-apercu .nom-exo'); await vue('reglage');
    await x.click('#fen-exercice [data-fermer]'); await x.click('#fen-programme [data-fermer]'); await x.click('#plan-ouvrir'); await x.click('#plan-vue label:nth-child(2)'); await x.click('#plan-seances summary'); await vue('cycle');
    await x.click('#fen-plan [data-fermer]'); await x.click('#seances-contenu [data-ouvre=tableau]'); await vue('seance');
    await x.click('#fen-muscu [data-fermer]'); await x.click('[data-partie=journal]'); await x.click('#repas-choisir'); await vue('repas');
    await x.click('#fen-repas [data-fermer]'); await x.click('[data-partie=reglages]'); await vue('reglages');
    verifier(`Largeur ${largeur} px : débordements (programme, bibliothèque, fiche, réglage, cycle, séance, repas, réglages)`, [0, 0, 0, 0, 0, 0, 0, 0], r);
  }));
  verifier('Erreurs JavaScript sur tous les parcours', [], pages.flatMap((x) => x.erreurs));
  terminer();
  await navigateur.close();
})();
