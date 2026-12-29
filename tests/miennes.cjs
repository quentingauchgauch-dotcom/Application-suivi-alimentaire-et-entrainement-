/* Tests de « Mes séances » : créer, enregistrer, placer un jour ou dans le plan, modifier, supprimer.
   Lancer : node tests/miennes.cjs. CAPTURES=dossier pour des images. Programme inventé. Aujourd'hui : mardi 29 décembre 2026, semaine 2 du plan. */
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const PROFIL = { depuis: '2026-06-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-06-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 };
const TEXTE = 'Lundi : Footing 8 km\nMardi : Force A\nSquat : 4 × 6 à 90 kg, +5 kg\nTractions : 3 × 6-10 PDC\nDimanche : Repos';
const PLAN = { texte: TEXTE, modifieLe: '2026-12-21', debut: '2026-12-21', semaines: 10, allegee: true, margeCoursePct: 5, bases: {} };
const series = (n, reps, chargeKg) => Array.from({ length: n }, () => ({ reps, chargeKg }));
const muscu = (id, date, nom, exercices) => ({ id, date, type: 'muscu', nom, dureeMin: 60, met: null, intensite: 'classique', exercices: exercices.map(([e, s]) => ({ nom: e, series: s })) });
const HAUT = { id: 'h', nom: 'Haut maison', type: 'muscu', exercices: [{ nom: 'Développé militaire', series: series(4, 8, 40), depuis: '2026-12-22' }, { nom: 'Rowing haltère' }] };
const JAMBES = { id: 'j', nom: 'Jambes maison', type: 'muscu', exercices: [{ nom: 'Squat', series: series(4, 6, 90), depuis: '2026-12-22' }] };
const FOOTING = { id: 'f', nom: 'Footing du parc', type: 'course', distanceKm: 6, deniveleM: null };
const etat = (mesSeances = [], autres = {}) => ({ application: 'suivi', version: 2, profils: [PROFIL], pesees: [{ date: '2026-06-01', poidsKg: 75 }], aliments: [], journal: [], seances: [], calibrages: [], programme: PLAN, mesSeances, reglages: { dernierExport: null, vueSeances: 'jour' }, ...autres });

(async () => {
  const navigateur = await chromium.launch(), pages = [];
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
  const noms = async (p) => (await p.locator('#seances-contenu .repas h2').allTextContents()).map(court);
  const fiches = async (p) => (await p.locator('#seances-contenu .fiches button').allTextContents()).map(court);
  const lignes = async (p, id) => (await p.locator(`#${id} li`).allTextContents()).map(court);
  const champ = (p, i, cle) => p.locator(`#seance-exercices li:nth-child(${i}) .${cle}`);
  const choisir = async (p, ...exercices) => { await p.click('#seance-ajouter'); for (const e of exercices) { await p.fill('#bibliotheque-mot', e); await p.click(`#bibliotheque-liste label:has(strong:text-is("${e}"))`); } await p.click('#bibliotheque-valider'); };
  const enregistrer = (p) => p.click('#form-seance button[type=submit]');
  const placer = (p) => p.click('#form-mienne button[type=submit]');
  const dansLePlan = async (p, n) => { await p.click('#mienne-ou label:nth-child(2)'); await p.selectOption('#mienne-jour', String(n)); };
  const voir = (p, nom) => p.click(`#miennes-liste button:has(strong:text-is("${nom}"))`);
  const annuler = (p) => p.click('#annonce button');
  const photo = async (p, nom) => { if (captures) { await p.waitForTimeout(300); await p.screenshot({ path: `${captures}/${nom}.png` }); } };
  /* Objectif d'un exercice, le jour choisi : « 4 × 8 × 40 » */
  const vise = (p, nom, date, i = 0) => p.evaluate(([n, d, k]) => { const x = prevuesDu(d).find((y) => y.nom === n), { objectif } = semainePrevue(x, x.exercices[k], lundiDe(d)); return `${objectif.length} × ${objectif[0].reps} × ${objectif[0].chargeKg}`; }, [nom, date, i]);
  const JEUDI = '2026-12-31', MARDI = '2027-01-05';

  await Promise.all([
  /* ---------- 1. Créer et enregistrer ---------- */
  (async () => {
    const p = await ouvrir();
    verifier('Aucune séance : une phrase et « Créer une séance » ; rien à choisir dans le jour', [true, true, false], [await p.isVisible('#miennes-vide'), await p.isVisible('#mienne-creer'), await p.isVisible('#seance-choisir')]);
    await p.click('#mienne-creer');
    verifier('Créer : ni date, ni répétition, ni case « Garder »', ['Créer une séance', false, false, false], [await texte(p, 'seance-titre'), await p.isVisible('#seance-date'), await p.isVisible('#bloc-seance-repeter'), await p.isVisible('#bloc-seance-garder')]);
    await enregistrer(p);
    verifier('Sans nom : refus', 'Donne un nom à la séance.', await texte(p, 'err-seance-nom'));
    await choisir(p, 'Développé militaire', 'Rowing haltère');
    await champ(p, 1, 'series').fill('4'); await champ(p, 1, 'reps').fill('8'); await champ(p, 1, 'charge').fill('-40');
    await p.fill('#seance-nom', 'Haut (maison)'); await enregistrer(p);
    verifier('Parenthèse et charge négative : deux refus, rien n\'est écrit', ['Écris le nom sans virgule, sans parenthèse et sans distance.', 'La charge ne peut pas être négative.', 0], [await texte(p, 'err-seance-nom'), court(await p.locator('#seance-exercices .erreur').first().textContent()), ((await etatDe(p)).mesSeances || []).length]);
    await p.fill('#seance-nom', 'haut maison'); await champ(p, 1, 'charge').fill('40'); await photo(p, 'a0-creer'); await enregistrer(p);
    const [m] = (await etatDe(p)).mesSeances;
    verifier('Enregistrée : majuscule, 4 × 8 à 40 kg, un exercice sans chiffre', ['Haut maison', 'muscu', [{ nom: 'Développé militaire', series: series(4, 8, 40), depuis: '2026-12-29' }, { nom: 'Rowing haltère' }]], [m.nom, m.type, m.exercices]);
    verifier('La fenêtre propose de la placer', ['Haut maison', ['Développé militaire4 × 8 à 40 kg', 'Rowing haltèreObjectif calculé'], '2026-12-29'], [await texte(p, 'mienne-titre'), await lignes(p, 'mienne-contenu'), await p.inputValue('#mienne-date')]);
    const boite = await p.locator('#annonce').boundingBox(), bouton = await p.locator('#form-mienne button[type=submit]').boundingBox();
    verifier('Le message ne recouvre pas « Placer »', true, boite.y + boite.height < bouton.y);
    await photo(p, 'a1-placer');
    await p.click('#fen-mienne [data-fermer]'); await p.reload(); await p.click('[data-partie=seances]');
    verifier('Après rechargement : dans la liste, sans rien dans le calendrier', [['Haut maison2 exercicesDéveloppé militaire, Rowing haltère'], ['Force A']], [await lignes(p, 'miennes-liste'), await noms(p)]);
    await photo(p, 'a2-liste');
    await p.click('#mienne-creer'); await p.selectOption('#seance-modele', '1');
    verifier('Partir d\'une séance enregistrée : ses chiffres sont repris', ['Haut maison', '4', '8', '40'], [await p.inputValue('#seance-nom'), await champ(p, 1, 'series').inputValue(), await champ(p, 1, 'reps').inputValue(), await champ(p, 1, 'charge').inputValue()]);
    await enregistrer(p);
    verifier('Même nom : refus', 'Tu as déjà une séance de ce nom.', await texte(p, 'err-seance-nom'));
    await p.fill('#seance-nom', 'Haut léger'); await champ(p, 1, 'charge').fill('30'); await enregistrer(p);
    verifier('Copie sous un autre nom : deux séances, par ordre alphabétique', ['Haut léger', 'Haut maison'], (await etatDe(p)).mesSeances.map((x) => x.nom));
    await annuler(p);
    verifier('Annuler : la copie disparaît, sa fenêtre se ferme', [1, false], [(await etatDe(p)).mesSeances.length, await p.isVisible('#fen-mienne')]);
  })(),

  /* ---------- 2. Placer un jour ---------- */
  (async () => {
    const p = await ouvrir(etat([HAUT, JAMBES]));
    await jour(p, 4); await p.click('#seance-choisir');
    verifier('Depuis jeudi : la date, puis les deux séances', ['Jeudi 31 décembre', ['Haut maison2 exercicesDéveloppé militaire, Rowing haltère', 'Jambes maison1 exerciceSquat'], false], [await texte(p, 'choisir-date'), await lignes(p, 'choisir-liste'), await p.isVisible('#choisir-jour')]);
    await photo(p, 'a3-choisir');
    await p.click('#choisir-liste li:nth-child(2) button');
    verifier('Un appui : placée jeudi, avec les chiffres écrits (90 kg × 6)', [['Jambes maison'], ['Squat4 × 690kg'], false], [await noms(p), await fiches(p), await p.isVisible('#fen-choisir')]);
    await p.click('#seance-choisir');
    verifier('Déjà prévue ce jour-là : non proposée', ['Jambes maisonDéjà prévueSquat', 0], [(await lignes(p, 'choisir-liste'))[1], await p.locator('#choisir-liste li:nth-child(2) button').count()]);
    await p.click('#fen-choisir [data-fermer]'); await annuler(p);
    verifier('Annuler : jeudi est vide', [], await noms(p));
    await voir(p, 'Haut maison');
    verifier('Depuis la liste : la date choisie dans le calendrier', '2026-12-31', await p.inputValue('#mienne-date'));
    await p.fill('#mienne-date', '2027-06-01'); await placer(p);
    verifier('Au-delà de 10 semaines : refus', 'Choisis une date dans les 10 prochaines semaines.', await texte(p, 'err-mienne'));
    await p.fill('#mienne-date', ''); await placer(p);
    verifier('Sans date : refus', 'Cette date est incomplète.', await texte(p, 'err-mienne'));
    await p.fill('#mienne-date', MARDI); await placer(p);
    verifier('Mardi 5 janvier : à côté de Force A, le calendrier s\'y place', [['Force A', 'Haut maison'], 'Ajoutée au mardi 5 janvierAnnuler'], [await noms(p), await texte(p, 'annonce')]);
    await voir(p, 'Haut maison'); await placer(p);
    verifier('Deux fois le même jour : refus', 'Cette séance est déjà prévue ce jour-là.', await texte(p, 'err-mienne'));
    await p.click('#fen-mienne [data-fermer]'); await p.click('#seances-contenu .repas:nth-child(2) .gerer button:text-is("Modifier")');
    verifier('Modifier ce jour : le départ est en gris', ['', '40'], [await champ(p, 1, 'charge').inputValue(), await champ(p, 1, 'charge').getAttribute('placeholder')]);
    await champ(p, 2, 'charge').fill('20'); await enregistrer(p);
    verifier('Un seul exercice réglé : l\'autre garde son départ', ['4 × 8 × 40', '3 × 8 × 20'], [await vise(p, 'Haut maison', MARDI), await vise(p, 'Haut maison', MARDI, 1)]);
    verifier('L\'original n\'a pas bougé', HAUT, (await etatDe(p)).mesSeances[0]);
  })(),

  /* ---------- 3. La progression suit les séances validées ---------- */
  (async () => {
    const jours = { '2026-12-31': { sans: [], avec: [{ id: 'x', nom: 'Haut maison', type: 'muscu', exercices: [{ nom: 'Développé militaire', depart: series(4, 8, 40), depuis: '2026-12-22' }] }] }, [MARDI]: { sans: [], avec: [{ id: 'y', nom: 'Haut maison', type: 'muscu', exercices: [{ nom: 'Développé militaire', depart: series(4, 8, 40), depuis: '2026-12-22' }] }] } };
    const cas = async (nom, attendu, seances, autres = {}) => { const p = await ouvrir(etat([HAUT], { seances, jours, ...autres })); verifier(nom, attendu, [await vise(p, 'Haut maison', JEUDI), await vise(p, 'Haut maison', MARDI)]); return p; };
    const faite = (reps, kg = 40, date = '2026-12-28') => muscu('s' + date, date, 'Haut maison', [['Développé militaire', series(4, reps, kg)]]);
    const sans = { programme: null };
    const p = await cas('Rien de validé : le départ écrit, à toutes les dates', ['4 × 8 × 40', '4 × 8 × 40'], []);
    await Promise.all([
      cas('4 × 8 validées à 40 kg : + 1 répétition, sans monter toute seule la semaine suivante', ['4 × 9 × 40', '4 × 9 × 40'], [faite(8)]),
      cas('4 × 11 validées, haut de la plage 8-11 : + 2,5 kg', ['4 × 8 × 42.5', '4 × 8 × 42.5'], [faite(11)]),
      cas('Sans programme : même progression', ['4 × 9 × 40', '4 × 9 × 40'], [faite(8)], sans),
      cas('Sans programme, + 2,5 kg', ['4 × 8 × 42.5', '4 × 8 × 42.5'], [faite(11)], sans),
      cas('Deux séances validées : les hausses s\'additionnent', ['4 × 10 × 40', '4 × 10 × 40'], [faite(8, 40, '2026-12-24'), faite(9)]),
      cas('Séance d\'avant le départ : ignorée', ['4 × 8 × 40', '4 × 8 × 40'], [faite(11, 40, '2026-12-20')]),
      cas('Même exercice validé sous un autre nom de séance : le départ écrit reste', ['4 × 8 × 40', '4 × 8 × 40'], [{ ...faite(11), nom: 'Autre séance' }])
    ]);
    /* Noter la séance placée aujourd'hui, du bouton à la suite */
    await voir(p, 'Haut maison'); await p.fill('#mienne-date', '2026-12-29'); await placer(p);
    await p.click('#seances-contenu .repas:nth-child(2) .bouton:text-is("Tableau")');
    const reps = p.locator('#muscu-exercices .exo:nth-child(1) .reps'); for (let i = 0; i < 4; i++) await reps.nth(i).fill('8');
    verifier('Tableau : 40 kg préremplis, sans « Adapté »', ['40', false], [await p.inputValue('#muscu-exercices .exo:nth-child(1) .charge'), (await texte(p, 'muscu-exercices')).includes('Adapté')]);
    verifier('Notée, pas validée : rien ne bouge', '4 × 8 × 40', await vise(p, 'Haut maison', JEUDI));
    await p.fill('#muscu-duree', '45'); await p.click('#form-muscu button[type=submit]'); if (await p.isVisible('#fen-muscu')) await p.click('#form-muscu button[type=submit]');
    verifier('Validée : la suite est annoncée et jeudi passe à 9 répétitions', [true, '4 × 9 × 40'], [(await texte(p, 'annonce')).includes('Prochaine fois : 1 exercice à +1 rép.'), await vise(p, 'Haut maison', JEUDI)]);
    const s = await ouvrir(etat([JAMBES], { seances: [muscu('q', '2026-12-28', 'Jambes maison', [['Squat', series(4, 6, 90)]])], jours: { [JEUDI]: { sans: [], avec: [{ id: 'z', nom: 'Jambes maison', type: 'muscu', exercices: [{ nom: 'Squat', depart: series(4, 6, 90), depuis: '2026-12-22' }] }] } } }));
    verifier('Squat 90 × 6 validé : maximum 108 kg, le cycle de force prend la suite', await s.evaluate(() => { const [o] = semainesCycle(108, 4, true)[1]; return `4 × ${o.reps} × ${o.chargeKg}`; }), await vise(s, 'Jambes maison', JEUDI));
  })(),

  /* ---------- 4. Dans le plan ---------- */
  (async () => {
    const p = await ouvrir(etat([HAUT, FOOTING], { seances: [muscu('a', '2026-12-28', 'Haut maison', [['Développé militaire', series(4, 11, 40)]])] }));
    await voir(p, 'Haut maison'); await dansLePlan(p, 3); await placer(p);
    verifier('Chaque jeudi : au programme, avec la charge actuelle (42,5 kg) au lieu de 40', `${TEXTE}\n\nJeudi : Haut maison\nDéveloppé militaire : 4 × 8 à 42,5 kg\nRowing haltère`, (await etatDe(p)).programme.texte);
    verifier('Le calendrier s\'ouvre sur jeudi', [['Haut maison'], 'Ajoutée chaque jeudiAnnuler'], [await noms(p), await texte(p, 'annonce')]);
    await voir(p, 'Haut maison'); await dansLePlan(p, 3); await placer(p);
    verifier('Déjà chaque jeudi : refus', 'Cette séance est déjà prévue chaque jeudi.', await texte(p, 'err-mienne'));
    await p.click('#fen-mienne [data-fermer]');
    await p.click('#plan-ouvrir'); await p.click('#plan-choisir'); await p.selectOption('#choisir-jour', '3');
    verifier('Depuis le plan, jeudi : Haut maison déjà prévue', ['Footing du parc6 km', 'Haut maisonDéjà prévueDéveloppé militaire, Rowing haltère'], await lignes(p, 'choisir-liste'));
    await p.selectOption('#choisir-jour', '4'); await p.click('#choisir-liste li:nth-child(1) button');
    verifier('Footing chaque vendredi : la fenêtre reste ouverte pour la suite, le plan derrière est à jour', [true, 'Footing du parcDéjà prévue', true], [await p.isVisible('#fen-choisir'), (await lignes(p, 'choisir-liste'))[0], (await texte(p, 'plan-seances')).includes('Footing du parc')]);
    await annuler(p);
    verifier('Annuler : retiré du plan et de nouveau proposé', ['Footing du parc6 km', false], [(await lignes(p, 'choisir-liste'))[0], (await texte(p, 'plan-seances')).includes('Footing du parc')]);
    await p.click('#fen-choisir [data-fermer]'); await p.click('#fen-plan [data-fermer]');

    await p.click('#programme-ouvrir'); await p.selectOption('#programme-jour', '5'); await p.click('#programme-choisir');
    await p.click('#choisir-liste li:nth-child(1) button'); await p.click('#fen-choisir [data-fermer]');
    verifier('Éditeur : ajoutée samedi, rien d\'enregistré', [true, false], [(await p.inputValue('#programme-texte')).endsWith('Samedi : Footing du parc 6 km'), (await etatDe(p)).programme.texte.includes('Footing du parc')]);
    await p.click('#form-programme button[type=submit]');
    verifier('Puis « Enregistrer »', true, (await etatDe(p)).programme.texte.endsWith('Samedi : Footing du parc 6 km'));

    const v = await ouvrir(etat([HAUT], { programme: null }));
    await voir(v, 'Haut maison'); await dansLePlan(v, 0); await placer(v);
    verifier('Sans programme, chaque lundi : le plan est créé, prochain lundi affiché', ['Lundi : Haut maison\nDéveloppé militaire : 4 × 8 à 40 kg\nRowing haltère', '2026-12-28', true], [(await etatDe(v)).programme.texte, (await etatDe(v)).programme.debut, (await texte(v, 'seances-tete')).startsWith('Lundi 4 janvier')]);
    const d = await ouvrir(etat([HAUT]));
    await voir(d, 'Haut maison'); await d.fill('#mienne-date', JEUDI); await placer(d);
    await voir(d, 'Haut maison'); await dansLePlan(d, 3); await placer(d);
    verifier('Placée jeudi puis chaque jeudi : une seule fois ce jeudi, et le suivant', [1, 1], await d.evaluate(() => ['2026-12-31', '2027-01-07'].map((j) => prevuesDu(j).filter((x) => x.nom === 'Haut maison').length)));
  })(),

  /* ---------- 5. Modifier, supprimer, garder ---------- */
  (async () => {
    const seances = [muscu('a', '2026-12-28', 'Haut maison', [['Développé militaire', series(4, 8, 40)]])];
    const p = await ouvrir(etat([HAUT], { seances }));
    await jour(p, 4); await p.click('#seance-choisir'); await p.click('#choisir-liste button');
    await voir(p, 'Haut maison'); await p.click('#mienne-modifier');
    verifier('Modifier : titre, avertissement et chiffres en place', ['Modifier la séance', 'Les séances déjà placées ne changent pas.', '4', '40'], [await texte(p, 'seance-titre'), await texte(p, 'seance-portee'), await champ(p, 1, 'series').inputValue(), await champ(p, 1, 'charge').inputValue()]);
    await choisir(p, 'Élévations latérales'); await enregistrer(p);
    const m = (await etatDe(p)).mesSeances;
    verifier('Exercice ajouté : même séance, départ et date gardés', [1, 'h', '2026-12-22', 3], [m.length, m[0].id, m[0].exercices[0].depuis, m[0].exercices.length]);
    await p.click('#mienne-modifier'); await champ(p, 1, 'charge').fill('45'); await enregistrer(p);
    verifier('Départ changé : il compte à partir d\'aujourd\'hui', [45, '2026-12-29'], await etatDe(p).then((e) => [e.mesSeances[0].exercices[0].series[0].chargeKg, e.mesSeances[0].exercices[0].depuis]));
    await p.fill('#mienne-date', MARDI); await placer(p);
    verifier('Nouvelle copie : 45 kg. Celle de jeudi garde sa progression', ['4 × 8 × 45', '4 × 9 × 40'], [await vise(p, 'Haut maison', MARDI), await vise(p, 'Haut maison', JEUDI)]);
    await voir(p, 'Haut maison'); await p.click('#mienne-supprimer');
    verifier('Supprimer : partie de la liste, toujours au calendrier et dans l\'historique', [0, 2, 1], await etatDe(p).then((e) => [e.mesSeances.length, Object.keys(e.jours).length, e.seances.length]));
    await annuler(p);
    verifier('Annuler : revenue', 1, (await etatDe(p)).mesSeances.length);

    const g = await ouvrir();
    await g.click('#mienne-creer'); await g.fill('#seance-nom', 'Course libre'); await enregistrer(g);
    verifier('Musculation nommée comme une course, sans exercice : refus', 'Ajoute au moins un exercice.', await texte(g, 'err-seance'));
    await g.fill('#seance-nom', 'Mobilité'); await enregistrer(g);
    verifier('Séance libre, sans exercice : acceptée', ['Séance libreSans exercice prévu', 'MobilitéLibre'], [(await lignes(g, 'mienne-contenu'))[0], (await lignes(g, 'miennes-liste'))[0]]);
    await g.click('#mienne-supprimer');
    await g.click('#seance-preparer'); await g.fill('#seance-nom', 'Bras'); await g.click('#seance-garder');
    await choisir(g, 'Curl haltères'); await champ(g, 1, 'charge').fill('10'); await enregistrer(g);
    verifier('« Garder dans mes séances » : placée aujourd\'hui et enregistrée', [['Force A', 'Bras'], 'Bras', 10], [await noms(g), ...await etatDe(g).then((e) => [e.mesSeances[0].nom, e.mesSeances[0].exercices[0].series[0].chargeKg])]);
    await g.click('#seances-contenu .repas:nth-child(2) .gerer button:text-is("Modifier")');
    verifier('Nom déjà enregistré : la case propose une mise à jour', 'Mettre à jour dans mes séances', await texte(g, 'seance-garder-nom'));
    await champ(g, 1, 'charge').fill('12'); await g.click('#seance-garder'); await enregistrer(g);
    verifier('Mise à jour : une seule séance, 12 kg', [1, 12], await etatDe(g).then((e) => [e.mesSeances.length, e.mesSeances[0].exercices[0].series[0].chargeKg]));
    await g.click('#seances-contenu .repas:nth-child(1) .gerer button:text-is("Modifier")'); await g.click('#seance-garder'); await enregistrer(g);
    verifier('Séance du programme gardée sans la changer : le jour ne bouge pas', [['Bras', 'Force A'], ['Squat', 'Tractions'], 1], await etatDe(g).then((e) => [e.mesSeances.map((x) => x.nom), e.mesSeances[1].exercices.map((x) => x.nom), e.jours['2026-12-29'].avec.length]));
  })(),

  /* ---------- 6. Course, randonnée, sauvegarde ---------- */
  (async () => {
    const p = await ouvrir();
    await p.click('#mienne-creer'); await p.click('#seance-type label:has([value=course])'); await p.fill('#seance-nom', 'Tour du lac'); await enregistrer(p);
    verifier('Course sans distance et sans mot de course : refus', 'Note la distance de départ.', await texte(p, 'err-seance-distance'));
    await p.fill('#seance-distance', '6,5'); await p.fill('#seance-denivele', '80'); await enregistrer(p);
    verifier('Course enregistrée', ['Tour du lac', 'course', 6.5, 80], await etatDe(p).then(({ mesSeances: [m] }) => [m.nom, m.type, m.distanceKm, m.deniveleM]));
    await p.fill('#mienne-date', JEUDI); await placer(p);
    verifier('Jeudi : 6,5 km', ['Tour du lac', true], [(await noms(p))[0], (await texte(p, 'seances-contenu')).includes('6,5km · 80 m D+')]);
    await voir(p, 'Tour du lac'); await dansLePlan(p, 5); await placer(p);
    verifier('Chaque samedi', true, (await etatDe(p)).programme.texte.endsWith('Samedi : Tour du lac 6,5 km 80 m D+'));
    await p.click('#mienne-creer'); await p.click('#seance-type label:has([value=rando])'); await p.fill('#seance-nom', 'Sommet'); await p.fill('#seance-distance', '12'); await enregistrer(p);
    verifier('Randonnée : le nom doit la désigner', 'Le nom doit contenir « randonnée », « marche » ou « trek ».', await texte(p, 'err-seance-nom'));
    await p.fill('#seance-nom', 'Randonnée du sommet'); await enregistrer(p); await p.click('#fen-mienne [data-fermer]');
    await p.click('#seance-preparer'); await p.selectOption('#seance-modele', { label: 'Tour du lac' });
    verifier('Ajouter une séance, partir de « Tour du lac » : type et distance repris', ['course', '6,5', '80'], [await p.locator('#seance-type input:checked').inputValue(), await p.inputValue('#seance-distance'), await p.inputValue('#seance-denivele')]);
    await p.evaluate(() => { prevueReglee.touchee = false; }); await p.click('#fen-seance [data-fermer]');

    const avant = await etatDe(p);
    await p.click('[data-partie=reglages]'); await p.click('[data-ecran=donnees]');
    verifier('Données : deux séances créées', true, (await texte(p, 'inventaire')).includes('Séances créées2'));
    await p.click('#plan-effacer');
    verifier('Effacer le plan annonce qu\'elles restent', true, (await texte(p, 'effacer-garde')).includes('séances créées, pesées'));
    await p.click('#effacer-programme'); await p.click('#form-effacer button[type=submit]');
    verifier('Plan effacé : elles restent', [null, avant.mesSeances], await etatDe(p).then((e) => [e.programme, e.mesSeances]));
    const relire = (e) => p.evaluate((x) => { try { return normaliser(verifierEtat(x)).mesSeances.length; } catch (erreur) { return erreur.message; } }, e);
    const casse = (m) => ({ ...avant, mesSeances: [m] }), { mesSeances, ...ancienne } = avant;
    verifier('Sauvegardes : relue ; ancienne, sans cette liste ; chiffre impossible ; doublon', [2, 0, 'Séance enregistrée n° 1 : valeurs invalides.', 'Tes séances enregistrées sont illisibles.'],
      [await relire(avant), await relire(ancienne), await relire(casse({ ...HAUT, exercices: [{ nom: 'Squat', series: series(3, 0, 40) }] })), await relire({ ...avant, mesSeances: [HAUT, HAUT] })]);
  })()
  ]);

  verifier('Aucune erreur JavaScript', [], pages.flatMap((p) => p.erreurs));
  await navigateur.close();
  terminer();
})();
