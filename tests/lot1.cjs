/* Tests du lot 1. Lancer : node tests/lot1.cjs (Playwright et Chromium requis).
   Les valeurs attendues ont été calculées à la main, indépendamment du code. */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const PAGE = 'file://' + path.resolve(__dirname, '..', 'index.html');
const captures = process.env.CAPTURES;
const lignes = [];
let echecs = 0;
const court = (v) => (typeof v === 'string' ? v : JSON.stringify(v)).replace(/[\u202f\u00a0]/g, ' ');
const abrege = (v) => (court(v).length > 160 ? court(v).slice(0, 80) + ' [...]' : court(v)); /* affichage seulement */
function verifier(entree, attendu, obtenu, tolerance = 0.005) {
  const ok = typeof attendu === 'number' ? Math.abs(attendu - obtenu) <= tolerance : court(attendu) === court(obtenu);
  if (!ok) echecs++;
  lignes.push(`| ${lignes.length + 1} | ${entree} | ${abrege(attendu)} | ${typeof obtenu === 'number' ? Number(obtenu.toFixed(4)) : abrege(obtenu)} | ${ok ? 'OK' : 'ECHEC'} |`);
}

(async () => {
  const navigateur = await chromium.launch();
  const ouvrir = async (options = {}, avant) => {
    const ctx = await navigateur.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', acceptDownloads: true, ...options });
    const p = await ctx.newPage();
    p.erreurs = [];
    p.on('pageerror', (e) => p.erreurs.push(e.message));
    p.on('console', (m) => m.type() === 'error' && p.erreurs.push(m.text()));
    if (avant) await avant(p, ctx);
    await p.goto(PAGE);
    return p;
  };
  const remplir = async (p, { sexe, age, taille, poids, mg = '', activite }) => {
    if (sexe) await p.check(`input[name=sexe][value=${sexe}]`);
    await p.fill('#age', age); await p.fill('#tailleCm', taille); await p.fill('#poidsKg', poids); await p.fill('#masseGrassePct', mg);
    if (activite) await p.check(`input[name=facteurActivite][value="${activite}"]`);
    await p.click('button[type=submit]');
  };
  const texte = (p, id) => p.textContent('#' + id);
  const stocke = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const regler = (p, id, v) => p.evaluate(([id, v]) => {
    const c = document.getElementById(id); c.value = v;
    c.dispatchEvent(new Event('input')); c.dispatchEvent(new Event('change'));
  }, [id, v]);

  /* ---------- 1. Moteur de calcul ---------- */
  let p = await ouvrir();
  const calc = (f, arg) => p.evaluate(([f, arg]) => {
    try { return ({ metabolismeBase, depenseNetteSeance, calculerCible, calculerMacros, calculerJour })[f](arg); } catch (e) { return e.message; }
  }, [f, arg]);
  const H = { sexe: 'homme', age: 30, tailleCm: 180, poidsKg: 75, masseGrassePct: null };
  const profilH = { ...H, facteurActivite: 1.4, ecartPct: -10, protGKg: 1.8, lipGKg: 1 };
  verifier('Mifflin, homme 30 ans, 180 cm, 75 kg', 1730, (await calc('metabolismeBase', H)).kcal);
  verifier('Mifflin, femme 30 ans, 165 cm, 60 kg', 1320.25, (await calc('metabolismeBase', { sexe: 'femme', age: 30, tailleCm: 165, poidsKg: 60, masseGrassePct: null })).kcal);
  verifier('Katch-McArdle, 75 kg à 18 %', 1698.4, (await calc('metabolismeBase', { ...H, masseGrassePct: 18 })).kcal);
  verifier('Séance MET 6, 75 kg, 60 min', 375, await calc('depenseNetteSeance', { met: 6, poidsKg: 75, dureeMin: 60 }));
  verifier('Séance MET 1 (repos), 75 kg, 60 min', 0, await calc('depenseNetteSeance', { met: 1, poidsKg: 75, dureeMin: 60 }));
  verifier('Séance de durée −30 min', 'La durée doit être supérieure à 0 minute.', await calc('depenseNetteSeance', { met: 6, poidsKg: 75, dureeMin: -30 }));
  let j = await calc('calculerJour', { profil: profilH, age: 30, poidsKg: 75 });
  verifier('Homme ci-dessus, facteur 1,4 : dépense', 2422, j.depenseKcal);
  verifier('... écart −10 % : cible', 2179.8, j.cible.kcal);
  verifier('... rythme théorique (kg/semaine)', -0.2202, j.kgParSemaine, 0.0001);
  verifier('... macros P / G / L (g)', [135, 241.2, 75], [j.macros.protG, Number(j.macros.glucG.toFixed(3)), j.macros.lipG]);
  j = await calc('calculerJour', { profil: profilH, age: 30, poidsKg: 75, seances: [{ met: 6, dureeMin: 60 }] });
  verifier('... avec la séance MET 6, 60 min : dépense', 2797, j.depenseKcal);
  verifier('... avec la séance : cible', 2517.3, j.cible.kcal);
  j = await calc('calculerJour', { profil: { ...profilH, facteurActivite: 1.2, ecartPct: -20 }, age: 30, poidsKg: 75 });
  verifier('Facteur 1,2 et écart −20 % : cible brute', 1660.8, j.cible.brute);
  verifier('... cible relevée au métabolisme de base', 1730, j.cible.kcal);
  verifier('... écart réel (%)', -16.667, j.cible.ecartReelPct);
  let m = await calc('calculerMacros', { cibleKcal: 1607.75, poidsKg: 110, protGKg: 2.2, lipGKg: 1 });
  verifier('Macros trop hautes (1 607,75 kcal, 110 kg, P 2,2, L 1,0)', ['ajuste', 1.854, 0.8, 0], [m.statut, Number(m.protGKg.toFixed(3)), m.lipGKg, Number(m.glucG.toFixed(3))]);
  m = await calc('calculerMacros', { cibleKcal: 2007.75, poidsKg: 150, protGKg: 1.6, lipGKg: 0.8 });
  verifier('Planchers au-dessus de la cible (2 007,75 kcal, 150 kg)', ['impossible', 32.25], [m.statut, Number(m.depassementKcal.toFixed(3))]);

  /* ---------- 2. Saisies refusées ---------- */
  const msg = (champ, v) => p.evaluate(([c, v]) => validerFormulaire({ [c]: v }).erreurs[c] || 'accepté', [champ, v]);
  verifier('Poids « 0 »', 'Le poids doit dépasser 0 kg.', await msg('poidsKg', '0'));
  verifier('Poids « -72 »', 'Le poids doit dépasser 0 kg.', await msg('poidsKg', '-72'));
  verifier('Poids « abc »', 'Le poids doit être un nombre, par exemple 72,5.', await msg('poidsKg', 'abc'));
  verifier('Poids « 72,5 »', 'accepté', await msg('poidsKg', '72,5'));
  verifier('Taille « 1,80 »', 'La taille se saisit en centimètres : 180 pour 1,8 m.', await msg('tailleCm', '1,80'));
  verifier('Âge « 16 »', "L'application est prévue pour les adultes : 18 ans au minimum.", await msg('age', '16'));
  verifier('Masse grasse « 75 »', 'La masse grasse doit être entre 3 et 60 %.', await msg('masseGrassePct', '75'));
  verifier('Masse grasse vide', 'accepté', await msg('masseGrassePct', ''));

  /* ---------- 3. Parcours complet à l'écran ---------- */
  verifier('Premier lancement : écran affiché', 'Ton profil', await p.textContent('main > section:not([hidden]) h1'));
  await p.click('button[type=submit]');
  verifier('Formulaire vide envoyé : nombre de messages', 5, await p.locator('.erreur:not(:empty)').count());
  verifier('... rien n\'est enregistré', null, await stocke(p));
  if (captures) await p.screenshot({ path: captures + '/1-erreurs.png', fullPage: true });
  await remplir(p, { sexe: 'homme', age: '30', taille: '180', poids: '75', activite: 1.4 });
  verifier('Profil homme valide : cible affichée (maintien)', '2 422', await texte(p, 'cible-kcal'));
  await regler(p, 'ecart', -10);
  verifier('Curseur à −10 % : cible affichée', '2 180', await texte(p, 'cible-kcal'));
  await p.click('[data-pour=ecart][data-pas="-1"]');
  verifier('Bouton « − » : écart affiché', '−11 %', await texte(p, 'ecart-valeur'));
  await regler(p, 'ecart', -50);
  verifier('Écart −50 % forcé : valeur retenue', '−20 %', await texte(p, 'ecart-valeur'));
  await regler(p, 'ecart', -10);
  if (captures) { await p.waitForTimeout(3000); await p.screenshot({ path: captures + '/2-estimation.png', fullPage: true }); }
  await p.reload();
  verifier('Rechargement : cible conservée', '2 180', await texte(p, 'cible-kcal'));

  await p.click('[data-ecran=profil]');
  await p.fill('#tailleCm', '181'); await p.click('button[type=submit]');
  verifier('Taille modifiée, poids identique : nombre de pesées', 1, (await stocke(p)).pesees.length);
  await p.click('[data-ecran=profil]');
  await p.fill('#tailleCm', '180'); await p.fill('#masseGrassePct', '18'); await p.click('button[type=submit]');
  verifier('Masse grasse 18 % : formule affichée', 'Formule de Katch-McArdle, car la masse grasse est renseignée (18 %).', await p.textContent('#etapes li:first-child p'));

  /* ---------- 4. Export et import ---------- */
  await p.click('[data-ecran=donnees]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#exporter')]);
  const sauvegarde = fs.readFileSync(await dl.path(), 'utf8');
  if (captures) { await p.waitForTimeout(3000); await p.screenshot({ path: captures + '/3-donnees.png', fullPage: true }); }
  const avant = await stocke(p);
  verifier('Export : contient le profil et la pesée enregistrés', [avant.profils, avant.pesees], [JSON.parse(sauvegarde).profils, JSON.parse(sauvegarde).pesees]);
  const importer = async (page, contenu) => {
    await page.click('[data-ecran=donnees]');
    await page.setInputFiles('#fichier-import', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(contenu) });
    await page.waitForFunction(() => !document.getElementById('import-erreur').hidden || !document.getElementById('import-confirmation').hidden);
  };
  await importer(p, '{ cassé');
  verifier('Import d\'un fichier illisible', "Import refusé. Ce fichier n'est pas un JSON lisible. Tes données actuelles sont intactes.", await texte(p, 'import-erreur'));
  const negatif = JSON.parse(sauvegarde); negatif.pesees[0].poidsKg = -5;
  await importer(p, JSON.stringify(negatif));
  verifier('Import avec un poids de −5 kg : refusé, cause citée', true, court(await texte(p, 'import-erreur')).includes('Le poids doit dépasser 0 kg.'));
  await importer(p, JSON.stringify({ ...JSON.parse(sauvegarde), version: 99 }));
  verifier('Import d\'une version future : refusé', true, (await texte(p, 'import-erreur')).includes('version plus récente'));
  verifier('... données actuelles inchangées', avant, await stocke(p));
  const p2 = await ouvrir();
  await importer(p2, sauvegarde);
  if (captures) await p2.screenshot({ path: captures + '/4-import.png', fullPage: true });
  await p2.click('#import-valider');
  verifier('Import valide sur un autre appareil : données identiques', avant, await stocke(p2));

  /* ---------- 5. Dates : historique et vieillissement ---------- */
  const p3 = await ouvrir({}, (x) => x.clock.install({ time: new Date(2026, 0, 10, 23, 30) }));
  await remplir(p3, { sexe: 'femme', age: '40', taille: '165', poids: '60', activite: 1.3 });
  verifier('Enregistrement à 23 h 30 : date de la pesée', '2026-01-10', (await stocke(p3)).pesees[0].date);
  await p3.clock.setFixedTime(new Date(2026, 1, 1, 9)); await p3.reload();
  await regler(p3, 'ecart', -15);
  verifier('Écart changé le 1er février : versions du profil', [['2026-01-10', 0], ['2026-02-01', -15]], (await stocke(p3)).profils.map((x) => [x.depuis, x.ecartPct]));
  await p3.clock.setFixedTime(new Date(2027, 0, 10, 9)); await p3.reload();
  await p3.click('[data-ecran=profil]');
  verifier('Un an plus tard : âge affiché', '41', await p3.inputValue('#age'));

  /* ---------- 6. Stockage défaillant ---------- */
  const p4 = await ouvrir({}, (x) => x.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('bloqué', 'SecurityError'); } })));
  verifier('Stockage bloqué : alerte visible', true, (await texte(p4, 'alerte-texte')).startsWith('Ce navigateur bloque le stockage') && await p4.isVisible('#alerte'));
  await remplir(p4, { sexe: 'homme', age: '30', taille: '180', poids: '75', activite: 1.4 });
  verifier('... le calcul marche quand même', '2 422', await texte(p4, 'cible-kcal'));
  const p5 = await ouvrir({}, (x) => x.addInitScript(() => { if (!localStorage.getItem('suivi.illisible')) localStorage.setItem('suivi.etat', '{"application":'); }));
  verifier('Données corrompues : message', 'Les données enregistrées sont illisibles. Contenu tronqué ou modifié. Une copie est mise de côté.', await texte(p5, 'alerte-texte'));
  verifier('Données corrompues : copie mise de côté', '{"application":', await p5.evaluate(() => localStorage.getItem('suivi.illisible')));

  /* ---------- 7. Affichage ---------- */
  for (const [largeur, theme] of [[320, 'light'], [390, 'dark'], [720, 'light']]) {
    const x = await ouvrir({ viewport: { width: largeur, height: 844 }, colorScheme: theme });
    await remplir(x, { sexe: 'homme', age: '30', taille: '180', poids: '75', activite: 1.2 });
    await regler(x, 'ecart', -20);
    const debords = [];
    for (const e of ['estimation', 'profil', 'donnees']) {
      await x.click(`[data-ecran=${e}]`);
      debords.push(await x.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)));
      if (captures) { if (e === 'estimation') await x.waitForTimeout(3000); await x.screenshot({ path: `${captures}/5-${e}-${largeur}-${theme}.png`, fullPage: true }); }
    }
    verifier(`Largeur ${largeur} px : débordement horizontal (3 écrans)`, [0, 0, 0], debords);
    if (largeur === 390) verifier('Facteur 1,2 et −20 % : avis de plancher affiché', 'Plancher atteint : −20 % donnerait 1 661 kcal, sous ton métabolisme de base. La cible est relevée à 1 730 kcal, soit un écart réel de −16,7 %.', await texte(x, 'avis-plancher'));
    p.erreurs.push(...x.erreurs);
  }
  verifier('Erreurs JavaScript sur tous les parcours', [], [p, p2, p3, p4, p5].flatMap((x) => x.erreurs));

  console.log('| N° | Entrée | Attendu | Obtenu | État |\n|---|---|---|---|---|\n' + lignes.join('\n'));
  console.log(`\n${lignes.length - echecs} tests réussis sur ${lignes.length}.`);
  await navigateur.close();
  process.exit(echecs ? 1 : 0);
})();
