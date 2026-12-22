/* Tests du lot 2 : journal, Ciqual, Open Food Facts, scanner. Lancer : node tests/lot2.cjs
   Les réponses d'Open Food Facts rejouées ici sont de vraies réponses, enregistrées dans tests/fixtures.
   Fausse caméra : fichier Y4M fabriqué à la volée depuis tests/fixtures/ean-3017620422003.png. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium, court, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;
const fixture = (nom) => fs.readFileSync(path.join(__dirname, 'fixtures', nom), 'utf8');

const AUJOURDHUI = new Date(2026, 11, 22, 10);
const ETAT = {
  application: 'suivi', version: 2,
  profils: [{ depuis: '2026-12-01', sexe: 'homme', age: 30, ageSaisiLe: '2026-12-01', tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'maintien', poidsCibleKg: null, dateCible: null, ecartPct: 0, protGKg: 1.8, lipGKg: 1 }],
  pesees: [{ date: '2026-12-01', poidsKg: 75 }], aliments: [], journal: [], seances: [], calibrages: [], reglages: { dernierExport: null }
};

(async () => {
  const navigateur = await chromium.launch();
  let demandes = [];
  const ouvrir = (options = {}) => ouvrirPage(options.navigateur || navigateur, {
    captures, contexte: options.contexte,
    avant: async (p, ctx) => {
      await p.clock.setFixedTime(AUJOURDHUI);
      await p.addInitScript((e) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', e); }, JSON.stringify(options.etat || ETAT));
      const servir = (motif, reponse) => ctx.route(motif, (r) => { demandes.push(r.request().url()); return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, ...reponse }); });
      if (options.horsLigne) return;
      await servir(/openfoodfacts\.org\/api\/v2\/product\/2798765432102/, { status: 404, body: fixture('produit-absent.json') });
      await servir(/openfoodfacts\.org\/api\/v2\/product\/3017620422003/, { body: fixture('produit-3017620422003.json') });
      await servir(/openfoodfacts\.org\/api\/v2\/product\/3274080005003/, { body: fixture('produit-3274080005003.json') });
      await servir(/search\.openfoodfacts\.org\/search/, { body: fixture('recherche-skyr.json') });
    }
  });
  const texte = async (p, id) => court(await p.textContent('#' + id));
  const etatDe = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('suivi.etat')));
  const ajouter = (p, rang) => p.click(`#repas section:nth-child(${rang}) .actions-repas button:first-child`);
  const choisir = (p, nom) => p.click(`#fen-recherche .liste button:has(strong:text-is("${nom}"))`);

  /* ---------- 1. Calculs ---------- */
  let p = await ouvrir();
  const f = (expression) => p.evaluate(expression);
  const riz = { kcal: 155, protG: 3.31, glucG: 33.2, lipG: 0.7 };
  verifier('180 g de riz cuit (155 kcal, 3,31 / 33,2 / 0,7 pour 100 g)', { kcal: 279, protG: 5.958, glucG: 59.76, lipG: 1.26 }, await p.evaluate((v) => apportsPour(v, 180), riz));
  verifier('Valeur inconnue : reste inconnue, jamais 0', { kcal: 155, protG: null, glucG: 33.2, lipG: 0.7 }, await p.evaluate((v) => apportsPour(v, 100), { ...riz, protG: null }));
  verifier('Total avec une protéine inconnue : 10 g et 1 inconnue', [10, 1], await f(() => { const t = totaliser([{ kcal: 1, protG: 10, glucG: 0, lipG: 0 }, { kcal: 1, protG: null, glucG: 0, lipG: 0 }]); return [t.protG, t.inconnus.protG]; }));
  verifier('Étiquette 250 kcal, 10 / 10 / 5 : macros à 125 kcal, doute', 125, await f(() => energieDouteuse({ kcal: 250, protG: 10, glucG: 10, lipG: 5 })));
  verifier('Nutella 539 kcal, 6,3 / 57,5 / 30,9 : cohérent', null, await f(() => energieDouteuse({ kcal: 539, protG: 6.3, glucG: 57.5, lipG: 30.9 })));
  verifier('Codes 3017620422003, 20213169, 036000291452 : valides', [true, true, true], await f(() => ['3017620422003', '20213169', '036000291452'].map(codeValide)));
  verifier('Codes 3017620422004 (clé fausse), 12345 : refusés', [false, false], await f(() => ['3017620422004', '12345'].map(codeValide)));

  /* ---------- 2. Table Ciqual : valeurs du fichier officiel ---------- */
  const ciqual = (q) => p.evaluate((q) => { const r = chercherCiqual(q); return r.length ? [r[0].nom, ...Object.values(r[0].pour100)] : []; }, q);
  verifier('Nombre d\'aliments Ciqual 2025', 3484, await f(() => JSON.parse(document.getElementById('table-ciqual').textContent).length));
  verifier('« riz blanc cuit »', ['Riz blanc, cuit, sans sel ajouté', 155, 3.31, 33.2, 0.7], await ciqual('riz blanc cuit'));
  verifier('« ŒUF dur » (accents, casse, ligature)', 'Oeuf dur', (await ciqual('ŒUF dur'))[0]);
  verifier('« pâtes » : des pâtes avant les pâtés', true, (await ciqual('pâtes'))[0].startsWith('Pâtes'));
  verifier('« zzz » : aucun résultat', [], await ciqual('zzz'));
  verifier('Vin rouge : lipides « < 0,5 » affichés tels quels, comptés 0', ['< 0,5', 0], await f(() => { const a = chercherCiqual('vin rouge')[0]; return [a.mentions.lipG, a.pour100.lipG]; }));

  /* ---------- 3. Une journée à l'écran ---------- */
  verifier('Ouverture : reste = cible entière (homme, 75 kg, facteur 1,4)', "Il te reste environ 2 422", `${await texte(p, 'reste-titre')} ${await texte(p, 'reste-kcal')}`);
  if (captures) await p.screenshot({ path: captures + '/20-journal-vide.png', fullPage: true });
  await ajouter(p, 2);
  await p.fill('#recherche', 'riz blanc cuit');
  verifier('Taper un mot n\'envoie rien sur le réseau', 0, demandes.length);
  if (captures) await p.screenshot({ path: captures + '/21-recherche.png' });
  await choisir(p, 'Riz blanc, cuit, sans sel ajouté');
  await p.fill('#quantite', '-5'); await p.click('#quantite-valider');
  verifier('Quantité −5', 'La quantité doit dépasser 0.', await texte(p, 'err-quantite'));
  await p.fill('#quantite', '180');
  verifier('Quantité 180 g : énergie en direct', '279 kcal', court(await p.textContent('#quantite-valeurs div:first-child dd')));
  if (captures) await p.screenshot({ path: captures + '/22-quantite.png' });
  await p.click('#quantite-valider');
  await p.fill('#recherche', 'skyr nature');
  await p.click('#resultats-off button');
  await p.waitForSelector('#resultats-off .liste');
  verifier('Recherche « skyr nature » : une seule requête, mot encodé', [1, true], [demandes.length, demandes[0].includes('q=skyr%20nature&')]);
  verifier('... 29 produits affichés, 1 masqué sans énergie', [29, '1 produit masqué : énergie absente de la base.'], [await p.locator('#resultats-off .liste li').count(), court(await p.textContent('#resultats-off p:last-child'))]);
  if (captures) await p.screenshot({ path: captures + '/23-off.png' });
  await choisir(p, 'Skyr nature 850g');
  await p.fill('#quantite', '150'); await p.selectOption('#quantite-repas', 'collation'); await p.click('#quantite-valider');
  await p.click('#fen-recherche [data-fermer]');
  verifier('Riz 279 + skyr 78 : reste 2 422 − 357', '2 065', await texte(p, 'reste-kcal'));
  verifier('Protéines du jour : 5,96 + 13,35 sur 135 g', '19 / 135 g', court(await p.textContent('#suivi-macros div:first-child dd')));
  verifier('Repas : déjeuner et collations', ['Déjeuner279 kcal', 'Collations78 kcal'], [court(await p.textContent('#repas section:nth-child(2) h2')), court(await p.textContent('#repas section:nth-child(4) h2'))]);
  if (captures) await p.screenshot({ path: captures + '/24-journal.png', fullPage: true });

  await p.click('#repas section:nth-child(2) .liste button');
  await p.fill('#quantite', '90'); await p.click('#quantite-valider');
  verifier('Riz ramené à 90 g', '139,5', String((await etatDe(p)).journal.find((l) => l.quantite === 90).kcal).replace('.', ','));
  await p.click('#repas section:nth-child(2) .liste button');
  await p.click('#quantite-supprimer');
  verifier('Suppression', 1, (await etatDe(p)).journal.length);
  if (!captures) { await p.click('#annonce button'); verifier('« Annuler » rétablit la ligne', 2, (await etatDe(p)).journal.length); }
  await p.reload();
  verifier('Rechargement : journal conservé', captures ? 1 : 2, (await etatDe(p)).journal.length);
  await p.click('#jour-apres');
  verifier('Demain : jour vide', ['Demain', '2 422'], [await texte(p, 'jour-nom'), await texte(p, 'reste-kcal')]);
  verifier('... le repas de la veille peut être repris', 'Reprendre la veille (78 kcal)', court(await p.textContent('#repas section:nth-child(4) .actions-repas button:nth-child(2)')));
  await p.click('#repas section:nth-child(4) .actions-repas button:nth-child(2)');
  verifier('... repris', '2 344', await texte(p, 'reste-kcal'));
  verifier('État enregistré : passe le contrôle d\'import', 'ok', await f(() => { try { verifierEtat(JSON.parse(localStorage.getItem('suivi.etat'))); return 'ok'; } catch (e) { return e.message; } }));

  await p.fill('#jour-date', '2026-11-15');
  verifier('Date antérieure au premier profil : la page s\'affiche avec la cible connue', ['Dimanche', '2 422'], [await texte(p, 'jour-nom'), await texte(p, 'reste-kcal')]);
  await p.fill('#jour-date', '2026-12-23');

  /* ---------- 4. Code-barres tapé, produits incomplets, saisie manuelle ---------- */
  await p.click('#jour-avant');
  await ajouter(p, 1);
  verifier('Aliments déjà utilisés proposés d\'emblée', true, await p.isVisible('#resultats-connus .liste'));
  await p.click('#ouvrir-scan');
  await p.waitForFunction(() => /caméra/i.test(document.getElementById('scan-etat').textContent) && !/Ouverture/.test(document.getElementById('scan-etat').textContent));
  verifier('Caméra absente ou refusée : saisie du code proposée', true, /Tape les chiffres|tape les chiffres/.test(await texte(p, 'scan-etat')));
  const chercherCode = async (page, code) => { await page.fill('#code', code); await page.click('#form-code button[type=submit]'); };
  await chercherCode(p, '3017620422004');
  verifier('Code avec clé fausse', 'Un chiffre est faux : la clé de contrôle ne correspond pas.', await texte(p, 'err-code'));
  await chercherCode(p, '2798765432102');
  await p.waitForSelector('#scan-creer:not([hidden])');
  verifier('Produit absent de la base', "Le produit 2798765432102 est absent d'Open Food Facts. Recopie son étiquette : il sera reconnu au prochain scan.", await texte(p, 'scan-etat'));
  await p.click('#scan-creer');
  const perso = async (page, v) => { for (const [k, x] of Object.entries(v)) await page.fill('#perso-' + k, x); };
  await perso(p, { nom: 'Barre maison', kcal: '1650', protG: '20', glucG: '45', lipG: '15' });
  await p.click('#form-perso button[type=submit]');
  verifier('1 650 kcal pour 100 g', "Au-delà de 900 kcal pour 100 g, c'est impossible. As-tu saisi des kJ ?", await texte(p, 'err-perso-kcal'));
  await perso(p, { kcal: '395', protG: '60', glucG: '45' });
  await p.click('#form-perso button[type=submit]');
  verifier('60 + 45 + 15 g pour 100 g', "Protéines, glucides et lipides font 120 g pour 100 g d'aliment : impossible.", await texte(p, 'err-perso-lipG'));
  if (captures) await p.screenshot({ path: captures + '/25-perso.png' });
  await perso(p, { protG: '20' });
  await p.click('#form-perso button[type=submit]');
  await p.fill('#quantite', '40'); await p.click('#quantite-valider');
  verifier('Barre maison, 40 g à 395 kcal', 158, (await etatDe(p)).journal.at(-1).kcal);
  demandes = [];
  await p.click('#ouvrir-scan'); await chercherCode(p, '2798765432102');
  verifier('Même code ensuite : reconnu sans réseau, dernière quantité', ['Barre maison', '40', 0], [await texte(p, 'quantite-nom'), await p.inputValue('#quantite'), demandes.length]);
  await p.click('#fen-quantite [data-fermer]');
  await p.click('#ouvrir-scan'); await chercherCode(p, '3274080005003');
  await p.waitForSelector('#fen-perso[open]');
  verifier('Produit sans valeurs : étiquette demandée, nom repris', ['isabelle', "Open Food Facts ne donne pas l'énergie de cet aliment. Complète avec l'étiquette ou une source que tu connais."], [await p.inputValue('#perso-nom'), await texte(p, 'perso-avis')]);
  await p.click('#fen-perso [data-fermer]'); await p.click('#fen-recherche [data-fermer]');

  /* ---------- 5. Scan à la caméra ---------- */
  const y4m = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'camera-')), 'camera.y4m');
  const fabrique = await navigateur.newPage();
  const luminance = await fabrique.evaluate(async (png) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode();
    const c = new OffscreenCanvas(1280, 720), x = c.getContext('2d');
    x.fillStyle = '#999'; x.fillRect(0, 0, 1280, 720); x.filter = 'blur(1.2px)'; x.translate(640, 360); x.rotate(0.1);
    x.drawImage(im, -280, -280 * im.height / im.width, 560, 560 * im.height / im.width); x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none';
    const g = x.createLinearGradient(0, 0, 1280, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g; x.fillRect(0, 0, 1280, 720);
    const d = x.getImageData(0, 0, 1280, 720).data; let s = '';
    for (let i = 0; i < d.length; i += 4) s += String.fromCharCode(16 + Math.round(d[i] * 0.86));
    return btoa(s);
  }, fs.readFileSync(path.join(__dirname, 'fixtures', 'ean-3017620422003.png')).toString('base64'));
  const image = Buffer.concat([Buffer.from('FRAME\n'), Buffer.from(luminance, 'base64'), Buffer.alloc(640 * 360 * 2, 128)]);
  fs.writeFileSync(y4m, Buffer.concat([Buffer.from('YUV4MPEG2 W1280 H720 F10:1 Ip A1:1 C420jpeg\n'), image, image, image]));
  const avecCamera = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`] });
  const c = await ouvrir({ navigateur: avecCamera });
  verifier('Lecteur intégré absent ici : c\'est ZXing qui est testé', false, await c.evaluate(() => 'BarcodeDetector' in window));
  await ajouter(c, 1); await c.click('#ouvrir-scan');
  if (captures) { await c.waitForFunction(() => document.getElementById('video').readyState >= 2); await c.screenshot({ path: captures + '/26-scan.png' }); }
  await c.waitForSelector('#fen-quantite[open]');
  verifier('Code filmé de biais, avec ombre et flou : produit trouvé', ['Nutella', 'Ferrero, Open Food Facts'], [await texte(c, 'quantite-nom'), await texte(c, 'quantite-source')]);
  await c.fill('#quantite', '15');
  verifier('15 g à 539 kcal', '81 kcal', court(await c.textContent('#quantite-valeurs div:first-child dd')));
  verifier('Caméra coupée après la lecture', null, await c.evaluate(() => flux));
  await avecCamera.close();
  fs.rmSync(path.dirname(y4m), { recursive: true });

  /* ---------- 6. Pannes et données hostiles ---------- */
  const h = await ouvrir({ horsLigne: true });
  await ajouter(h, 2); await h.fill('#recherche', 'poulet'); await h.click('#resultats-off button');
  await h.waitForSelector('#resultats-off .bouton.second');
  verifier('Hors ligne : message, Ciqual toujours là', ['Open Food Facts est injoignable. Vérifie ta connexion. Tes aliments et la table Ciqual restent disponibles.', true], [court(await h.textContent('#resultats-off p:nth-child(2)')), await h.isVisible('#resultats-ciqual .liste')]);
  const hostile = JSON.parse(JSON.stringify(ETAT));
  hostile.journal.push({ id: 'x', date: '2026-12-22', repas: 'diner', alimentId: 'x', nom: '<img src=x onerror="window.pirate=1">', unite: 'g', quantite: 100, kcal: 3000, protG: null, glucG: 1, lipG: 1 });
  const m = await ouvrir({ etat: hostile });
  verifier('Nom contenant du HTML : affiché comme du texte', [undefined, 0], [await m.evaluate(() => window.pirate), await m.locator('#repas img').count()]);
  verifier('3 000 kcal mangées : dépassement', 'Au-dessus de la cible de 578', `${await texte(m, 'reste-titre')} ${await texte(m, 'reste-kcal')}`);
  verifier('Protéines inconnues : signalé', 'Totaux incomplets, valeur inconnue pour : protéines (1 aliment).', await texte(m, 'avis-manquants'));
  if (captures) await m.screenshot({ path: captures + '/27-depassement.png', fullPage: true });
  const refus = (modifier) => m.evaluate(([e, code]) => { new Function('e', code)(e); try { verifierEtat(e); return 'accepté'; } catch (x) { return x.message; } }, [hostile, modifier]);
  verifier('Import : quantité −1 au journal', 'Ligne n° 1 du journal : valeurs invalides.', await refus('e.journal[0].quantite = -1'));
  verifier('Import : repas inconnu', 'Ligne n° 1 du journal : valeurs invalides.', await refus('e.journal[0].repas = "constructor"'));
  verifier('Import : même ligne en double', 'Deux entrées de la liste « journal » ont le même identifiant.', await refus('e.journal.push(e.journal[0])'));

  /* ---------- 7. Affichage ---------- */
  for (const [largeur, theme] of [[320, 'light'], [390, 'dark'], [720, 'light']]) {
    const x = await ouvrir({ etat: await etatDe(p), contexte: { viewport: { width: largeur, height: 844 }, colorScheme: theme } });
    const deborde = () => x.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)
      + [...document.querySelectorAll('dialog[open], .suivi-macros dd, .valeurs dd, .valeurs dt, .bouton, .repas h2, .liste button, .onglets button, .barre-bas button')].filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth).length);
    const releve = [await deborde()];
    if (captures) await x.screenshot({ path: `${captures}/28-journal-${largeur}-${theme}.png`, fullPage: true });
    await ajouter(x, 1); await x.fill('#recherche', 'poulet'); releve.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/28-recherche-${largeur}-${theme}.png` });
    await x.click('#resultats-ciqual .liste button'); releve.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/28-quantite-${largeur}-${theme}.png` });
    await x.click('#fen-quantite [data-fermer]'); await x.click('#ouvrir-perso'); releve.push(await deborde());
    if (captures) await x.screenshot({ path: `${captures}/28-perso-${largeur}-${theme}.png` });
    verifier(`Largeur ${largeur} px : débordements (journal, recherche, quantité, saisie)`, [0, 0, 0, 0], releve);
    p.erreurs.push(...x.erreurs);
  }
  verifier('Erreurs JavaScript sur tous les parcours', [], [p, c, h, m].flatMap((x) => x.erreurs));
  terminer();
  await navigateur.close();
})();
