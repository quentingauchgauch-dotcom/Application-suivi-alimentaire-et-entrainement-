/* Tests de la Charte Cobalt : palette, contrastes, ancrage du jaune, polices, proportions, débordements.
   Lancer : node tests/charte.cjs. Données inventées. Aujourd'hui : mardi 29 décembre 2026.
   Les couleurs attendues viennent de la charte, recopiées ici indépendamment du code. */
const { chromium, verifier, terminer, ouvrirPage } = require('./commun.cjs');
const captures = process.env.CAPTURES;

const CHARTE = ['#F8F7F4', '#FFFFFF', '#EFECE6', '#2B6CB0', '#4B6991', '#C83E2F', '#F2B705', '#163561', '#5E799E', '#D9D5CC', '#DCE8F8', '#FBE6E3', '#8F271C', '#FEF5D4', '#E8EDF5'];
const TAILLES = [12, 14, 16, 18, 24, 26, 32, 56];
const jour = (k) => { const d = new Date(2026, 11, 29 - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const aliment = { id: 'saisie:x', nom: 'Yaourt nature', marque: '', unite: 'g', pour100: { kcal: 60, protG: 10, glucG: 4, lipG: 0.2 }, mentions: {}, portion: null, code: null, source: { type: 'saisie', ref: '' } };
const ligne = (id, k, repas, kcal) => ({ id, date: jour(k), repas, alimentId: 'saisie:x', nom: 'Yaourt nature', unite: 'g', quantite: 100, kcal, protG: 20, glucG: 40, lipG: 8 });
const muscu = (id, k, charge) => ({ id, date: jour(k), type: 'muscu', nom: 'Force A', dureeMin: 60, met: null, intensite: 'classique', exercices: [{ nom: 'Squat', series: [8, 8, 8, 8].map((reps) => ({ reps, chargeKg: charge })) }, { nom: 'Tractions', series: [8, 7].map((reps) => ({ reps, chargeKg: 0 })) }] });
const ETAT = {
  application: 'suivi', version: 2, aliments: [aliment], calibrages: [], reglages: { dernierExport: null, vueSeances: 'jour' },
  profils: [{ depuis: jour(60), sexe: 'homme', age: 30, ageSaisiLe: jour(60), tailleCm: 180, masseGrassePct: null, facteurActivite: 1.4, objectif: 'perte', poidsCibleKg: 73, dateCible: null, ecartPct: -15, protGKg: 2, lipGKg: 1 }],
  pesees: Array.from({ length: 30 }, (_, i) => ({ date: jour(60 - 2 * i), poidsKg: 78 - i / 10 + (i % 3) / 5 })),
  journal: [ligne('a', 0, 'petit-dejeuner', 420), ligne('b', 0, 'dejeuner', 610), ...Array.from({ length: 28 }, (_, i) => ligne('j' + i, i + 1, 'dejeuner', 2100))],
  seances: [muscu('m1', 14, 75), muscu('m2', 7, 77.5), muscu('m3', 0, 80), { id: 'c', date: jour(1), type: 'course', nom: 'Footing', dureeMin: 48, met: null, course: { distanceKm: 8, deniveleM: 120 } }],
  programme: { texte: 'Lundi : Footing 8 km\nMardi : Force A\nSquat : 4 × 6 à 90 kg\nTractions : 3 × 6-10 PDC\nJeudi : Force B\nPresse à cuisses : 3 × 8-12 à 100 kg\nDimanche : Repos', modifieLe: jour(15), debut: jour(15), semaines: 10, allegee: true, margeCoursePct: 5, bases: {} }
};

/* Relevé fait dans la page : tout ce qui est affiché dans l'écran ou la fenêtre du dessus */
const relever = ([charte, tailles]) => {
  const zone = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  const lire = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], v: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
  const hexa = ({ r, v, b }) => '#' + [r, v, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase();
  const lum = (c) => { const [r, v, b] = [c.r, c.v, c.b].map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * v + 0.0722 * b; };
  const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const fondDe = (e) => { for (let x = e; x; x = x.parentElement) { const c = lire(getComputedStyle(x).backgroundColor); if (c.a > 0.99) return { c, x }; } return { c: lire('rgb(255,255,255)'), x: null }; };
  const nom = (e) => `${e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '')}`;
  const r = { horsCharte: [], contrastes: [], jaune: [], rouge: [], tailles: [], relief: [], cibles: [], deborde: [], textes: 0 };
  if (document.documentElement.scrollWidth > innerWidth) r.deborde.push('page');
  for (const e of zone.querySelectorAll('*')) {
    if (!e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || e.closest('.lisible-seul-lecteur, video')) continue;
    const s = getComputedStyle(e), dessin = e.closest('.dessin'), boite = e.getBoundingClientRect();
    if (!boite.width || !boite.height) continue;
    /* Débordement : hors de l'écran, ou contenu plus large que son cadre. Les séries d'un exercice défilent, c'est voulu. */
    if (!e.closest('.pastilles, .exo-series, svg') && (boite.right > innerWidth + 1 || boite.left < -1 || (e.matches('.carte, .repas, .bouton, .valeurs dd, .suivi-macros dd, .choix label, .tete, .corps, td, th, select, h1, h2') && e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline'))) r.deborde.push(`${innerWidth} px, ${nom(e)}`);
    /* Palette. Les dessins ont trois bleus-gris de plus pour les machines. */
    if (!dessin) {
      const vues = [s.color, s.backgroundColor, ...(parseFloat(s.borderTopWidth) ? [s.borderTopColor] : []), ...(parseFloat(s.borderBottomWidth) ? [s.borderBottomColor] : [])].map(lire).filter((c) => c.a > 0).map(hexa);
      for (const c of vues) if (!charte.includes(c)) r.horsCharte.push(`${nom(e)} ${c}`);
      for (const pseudo of ['::before', '::after']) { const q = getComputedStyle(e, pseudo); if (q.content !== 'none') { const c = lire(q.backgroundColor); if (c.a > 0 && !charte.includes(hexa(c))) r.horsCharte.push(`${nom(e)}${pseudo} ${hexa(c)}`); } }
      if (/gradient/.test(s.backgroundImage)) r.relief.push(nom(e) + ' dégradé');
      if (s.backdropFilter !== 'none' || /blur/.test(s.filter)) r.relief.push(nom(e) + ' flou');
      if (s.boxShadow !== 'none' && s.boxShadow.split(/,(?![^(]*\))/).some((o) => parseFloat(o.replace(/rgba?\([^)]*\)/, '').trim().split(/\s+/)[2]) > 0)) r.relief.push(nom(e) + ' ombre');
    }
    const fond = lire(s.backgroundColor);
    if (fond.a > 0.99 && hexa(fond) === '#C83E2F' && e.parentElement && ['#2B6CB0', '#F2B705'].includes(hexa(fondDe(e.parentElement).c))) r.rouge.push(nom(e));
    /* Textes : contraste, taille, jaune */
    const propre = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || (e.matches('input:not([type=radio],[type=checkbox],[type=range]), select, textarea') && true);
    if (propre && !dessin && !e.closest('option, svg')) {
      const couleur = lire(s.color), derriere = fondDe(e), taille = parseFloat(s.fontSize), grand = taille >= 24 || (taille >= 18.66 && Number(s.fontWeight) >= 700);
      r.textes++;
      if (!e.closest(':disabled') && contraste(couleur, derriere.c) < (grand ? 3 : 4.5)) r.contrastes.push(`${nom(e)} ${hexa(couleur)} sur ${hexa(derriere.c)} : ${contraste(couleur, derriere.c).toFixed(2)}`);
      if (hexa(couleur) === '#F2B705' && !['#163561', '#2B6CB0'].includes(hexa(derriere.c))) r.jaune.push(nom(e) + ' texte jaune');
      if (hexa(derriere.c) === '#F2B705' && !['#163561', '#2B6CB0'].includes(hexa(couleur))) r.jaune.push(nom(e) + ' texte sur jaune');
      if (taille && !tailles.includes(taille) && !e.closest('.exo-grand .cible, .sans-titres th')) r.tailles.push(`${nom(e)} ${taille}`);
    }
    if (e.matches('button, .choix label, select') && !e.closest('.dessin') && boite.height < (e.matches('#annonce button') ? 32 : 40)) r.cibles.push(`${nom(e)} ${boite.height}`);
  }
  for (const k of Object.keys(r)) if (Array.isArray(r[k])) r[k] = [...new Set(r[k])];
  return r;
};

(async () => {
  const navigateur = await chromium.launch();
  const pages = [];
  const ouvrir = async (contexte = {}, etat = ETAT) => {
    const p = await ouvrirPage(navigateur, { captures: true, contexte: { ...contexte }, avant: async (x) => {
      await x.clock.setFixedTime(new Date(2026, 11, 29, 18));
      if (etat) await x.addInitScript((t) => { if (!localStorage.getItem('suivi.etat')) localStorage.setItem('suivi.etat', t); }, JSON.stringify(etat));
    } });
    pages.push(p);
    return p;
  };
  const fermer = (p) => p.evaluate(() => [...document.querySelectorAll('dialog[open]')].at(-1).close());
  /* Chaque vue : [nom, comment y aller]. Le parcours est le même à toutes les largeurs. */
  const VUES = [
    ['Accueil', (p) => p.click('[data-partie=accueil]')],
    ['Objectif refusé', async (p) => { await p.click('#accueil-objectifs .bouton.large'); await p.selectOption('#objectif-distance', ''); await p.fill('#objectif-km', '-1'); await p.click('#objectif-valider'); }],
    ['Objectif de course, trop court', async (p) => { await p.selectOption('#objectif-distance', '21.0975'); await p.click('#objectif-but label:nth-child(2)'); await p.fill('#objectif-h', '1'); await p.fill('#objectif-m', '20'); await p.fill('#objectif-date', '2027-02-14'); await p.waitForTimeout(320); await p.click('#objectif-apercu summary'); }],
    ['Objectif de trail', async (p) => { await p.click('#objectif-type label:has([value=trail])'); await p.fill('#objectif-km', '25'); await p.fill('#objectif-denivele', '1500'); await p.waitForTimeout(320); }],
    ['Objectif de randonnée', async (p) => { await p.click('#objectif-type label:has([value=rando])'); await p.fill('#objectif-km', '20'); await p.fill('#objectif-denivele', '900'); await p.waitForTimeout(320); }],
    ['Objectif de musculation', async (p) => { await p.click('#objectif-type label:has([value=muscu])'); await p.selectOption('#objectif-exercice', 'Squat'); await p.fill('#objectif-charge', '110'); await p.waitForTimeout(320); }],
    ['Suivi, musculation', (p) => p.click('#objectif-valider')],
    ['Suivi, course', async (p) => { await fermer(p); await p.click('#accueil-objectifs .bouton.large'); await p.fill('#objectif-date', '2027-04-18'); await p.waitForTimeout(320); await p.click('#objectif-valider'); }],
    ['Accueil avec objectifs', (p) => fermer(p)],
    ['Séances, mois', async (p) => { await p.click('[data-partie=seances]'); await p.click('#seances-vue label:nth-child(3)'); await p.click('#seances-mois button:nth-of-type(31)'); }],
    ['Mois du jour J', async (p) => { for (let i = 0; i < 4; i++) await p.click('#seances-apres'); await p.click('#seances-mois button:nth-of-type(18)'); }],
    ['Séance du plan', async (p) => { await p.click('#seances-mois button:nth-of-type(3)'); }],
    ['Objectifs supprimés', async (p) => { await p.evaluate(() => changerListes({ objectifs: [] })); await p.click('#seances-tete button'); await p.click('#seances-vue label:nth-child(1)'); }],
    ['Journal', (p) => p.click('[data-partie=journal]')],
    ['Recherche', async (p) => { await p.click('#repas .rond'); await p.fill('#recherche', 'riz blanc'); await p.waitForSelector('#resultats-ciqual button'); }],
    ['Quantité', async (p) => { await p.click('#resultats-ciqual button'); }],
    ['Quantité en cuillères, refusée', async (p) => { await p.selectOption('#unite', 'soupe'); await p.fill('#quantite', '9000'); await p.click('#quantite-valider'); }],
    ['Nouvel aliment', async (p) => { await fermer(p); await p.click('#ouvrir-perso'); await p.click('#form-perso .bouton'); }],
    ['Idées', async (p) => { await fermer(p); await fermer(p); await p.click('#repas .raccourcis .bouton'); await p.click('#fen-idees summary'); }],
    ['Repas par jour', async (p) => { await fermer(p); await p.click('#repas-choisir'); }],
    ['Séances, jour', async (p) => { await fermer(p); await p.click('[data-partie=seances]'); }],
    ['Séances, semaine', (p) => p.click('#seances-vue label:nth-child(2)')],
    ['Séance du jour, refusée', async (p) => { await p.click('#seances-vue label:nth-child(1)'); await p.click('#seances-apres'); await p.click('#seances-jours button:nth-child(4)'); await p.click('#seances-contenu .gerer button:nth-child(1)'); await p.fill('#seance-nom', ''); await p.fill('#seance-exercices .reps', '-2'); await p.click('#form-seance [type=submit]'); }],
    ['Supprimer une séance', async (p) => { await fermer(p); await p.click('#seances-contenu .gerer button:nth-child(2)'); }],
    ['Page d\'exercice', async (p) => { await fermer(p); await p.click('#seances-jours button:nth-child(4)'); await p.click('#seances-contenu .fiches button'); }],
    ['Tableau de séance', async (p) => { await fermer(p); await p.click('#seances-jours button:nth-child(1)'); await p.click('#seances-avant'); await p.click('#seances-jours button:nth-child(2)'); await p.click('#nouvelle-muscu'); }],
    ['Créer une séance, refusée', async (p) => { await fermer(p); await p.click('#mienne-creer'); await p.click('#form-seance button[type=submit]'); }],
    ['Placer une séance', async (p) => { await p.fill('#seance-nom', 'Jambes maison'); await p.click('#seance-ajouter'); await p.click('#bibliotheque-liste label:nth-of-type(1)'); await p.click('#bibliotheque-valider'); await p.locator('#seance-exercices .charge').fill('40'); await p.click('#form-seance button[type=submit]'); }],
    ['Placer dans le plan', (p) => p.click('#mienne-ou label:nth-child(2)')],
    ['Mes séances du jour', async (p) => { await fermer(p); await p.click('#seance-choisir'); }],
    ['Course', async (p) => { await fermer(p); await p.click('#nouvelle-course'); await p.click('#form-course .bouton'); }],
    ['Plan', async (p) => { await fermer(p); await p.click('#plan-ouvrir'); }],
    ['Cycle', (p) => p.click('#plan-vue label:nth-child(2)')],
    ['Réglage d\'exercice', async (p) => { await p.click('#plan-vue label:nth-child(1)'); await p.click('#plan-seances .nom-exo'); }],
    ['Programme', async (p) => { await fermer(p); await fermer(p); await p.click('#programme-ouvrir'); }],
    ['Bilan', async (p) => { await fermer(p); await p.click('[data-partie=bilan]'); await p.click('#progression-details summary'); }],
    ['Estimation', async (p) => { await p.click('[data-partie=reglages]'); await p.click('#ecran-estimation details summary'); }],
    ['Profil', (p) => p.click('[data-ecran=profil]')],
    ['Données', async (p) => { await p.click('[data-ecran=donnees]'); await p.click('#ecran-donnees details summary'); }],
    ['Effacer le plan', (p) => p.click('#plan-effacer')]
  ];
  const parcourir = async (largeur, prefixe) => {
    const p = await ouvrir({ viewport: { width: largeur, height: 844 } }), releves = {};
    for (const [nom, aller] of VUES) {
      await aller(p);
      releves[nom] = await p.evaluate(relever, [CHARTE, TAILLES]);
      if (captures && prefixe) await p.screenshot({ path: `${captures}/${prefixe}-${String(Object.keys(releves).length).padStart(2, '0')}.png` });
    }
    return releves;
  };
  const LARGEURS = [320, 360, 390, 720];
  const releves = Object.fromEntries(await Promise.all(LARGEURS.map(async (l) => [l, await parcourir(l, captures ? 'charte-' + l : '')])));
  const tous = (cle) => [...new Set(LARGEURS.flatMap((l) => Object.entries(releves[l]).flatMap(([vue, r]) => r[cle].map((x) => `${vue} : ${x}`))))];

  /* ---------- 1. Couleurs ---------- */
  verifier(`${VUES.length} écrans et fenêtres, 4 largeurs : aucune couleur hors charte`, [], tous('horsCharte'));
  verifier('Textes : contraste d\'au moins 4,5 (3 pour les grands)', [], tous('contrastes'));
  verifier('Textes mesurés à 390 px : plus de 500', true, Object.values(releves[390]).reduce((t, r) => t + r.textes, 0) > 500);
  verifier('Jaune : jamais en texte sur fond clair, toujours avec du bleu', [], tous('jaune'));
  verifier('Vermillon : jamais posé sur le cobalt ni sur l\'ocre', [], tous('rouge'));
  verifier('Ni dégradé, ni flou, ni ombre portée', [], tous('relief'));

  /* ---------- 2. Typographie et mise en page ---------- */
  verifier('Tailles de texte : celles de la charte, sauf la charge à soulever', [], tous('tailles'));
  verifier('Boutons d\'au moins 40 px de haut', [], tous('cibles'));
  verifier('Aucun débordement à 320, 360, 390 et 720 px', [], tous('deborde'));
  const p = await ouvrir(); await p.click('[data-partie=journal]');
  verifier('Polices de la charte chargées sans réseau', [true, true], await p.evaluate(async () => { await document.fonts.ready; return ['Bricolage Grotesque', 'Inter'].map((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded')); }));
  verifier('Titres et chiffres en Bricolage Grotesque, texte en Inter', ['"Bricolage Grotesque"', '"Bricolage Grotesque"', 'Inter'], await p.evaluate(() => ['#reste-titre', '#reste-kcal', '#repas small'].map((s) => getComputedStyle(document.querySelector(s)).fontFamily.split(',')[0])));
  const styles = (sel, ...noms) => p.evaluate(([s, n]) => { const g = getComputedStyle(document.querySelector(s)); return n.map((x) => g[x]); }, [sel, noms]);
  verifier('Chiffre principal : 56/60, graisse 700', ['56px', '60px', '700'], await styles('.cible', 'fontSize', 'lineHeight', 'fontWeight'));
  verifier('Bouton principal : vermillon, texte albâtre, en pilule', ['rgb(200, 62, 47)', 'rgb(248, 247, 244)', '24px'], await styles('#form-quantite .bouton', 'backgroundColor', 'color', 'borderTopLeftRadius'));
  verifier('Carte : blanche, coins de 16 px, filet de 1 px', ['rgb(255, 255, 255)', '16px', '1px', 'rgb(217, 213, 204)'], await styles('.repas', 'backgroundColor', 'borderTopLeftRadius', 'borderTopWidth', 'borderTopColor'));

  /* ---------- 3. Téléphone en mode sombre, mouvement réduit ---------- */
  const s = await ouvrir({ colorScheme: 'dark' });
  verifier('Téléphone en mode sombre : fond albâtre, texte cobalt', ['rgb(248, 247, 244)', 'rgb(43, 108, 176)'], await s.evaluate(() => { const g = getComputedStyle(document.body); return [g.backgroundColor, g.color]; }));
  const m = await ouvrir({ reducedMotion: 'no-preference' });
  verifier('Mouvement : 250 ms à l\'arrivée, 150 ms pour un bouton', ['0.25s', '0.15s'], await m.evaluate(() => [getComputedStyle(document.querySelector('main > section:not([hidden])')).animationDuration, getComputedStyle(document.querySelector('.bouton')).transitionDuration.split(',')[0]]));
  verifier('Mouvement réduit demandé : aucune animation', ['none', 'none'], await p.evaluate(() => [getComputedStyle(document.querySelector('main > section:not([hidden])')).animationName, getComputedStyle(document.querySelector('.bouton')).transitionProperty]));

  /* ---------- 4. Proportions, comptées sur les pixels du premier écran ---------- */
  const compter = async (page) => {
    const image = (await page.screenshot()).toString('base64');
    return page.evaluate(async (src) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
      const x = c.getContext('2d'); x.drawImage(i, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, n = { clair: 0, bleu: 0, rouge: 0, jaune: 0 };
      for (let k = 0; k < d.length; k += 4) {
        const [r, v, b] = [d[k], d[k + 1], d[k + 2]];
        if (Math.min(r, v, b) > 214) n.clair++; else if (r > 200 && v > 150 && b < 120) n.jaune++; else if (r > b + 60 && v < 140) n.rouge++; else n.bleu++;
      }
      return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, Math.round((1000 * v) / (d.length / 4)) / 10]));
    }, image);
  };
  const parts = {};
  for (const e of ['accueil', 'journal', 'seances', 'bilan', 'reglages']) { await p.click(`[data-partie=${e}]`); await p.evaluate(() => scrollTo(0, 0)); parts[e] = await compter(p); if (captures) console.error(e, JSON.stringify(parts[e])); }
  const v = Object.values(parts);
  verifier('Premier écran : le clair domine partout (55 % ou plus)', true, v.every((x) => x.clair >= 55));
  verifier('Bleu entre 10 et 40 %', true, v.every((x) => x.bleu >= 10 && x.bleu <= 40));
  verifier('Vermillon sous 7 %, ocre sous 3 %', true, v.every((x) => x.rouge > 0 && x.rouge <= 7 && x.jaune <= 3));

  verifier('Aucune erreur JavaScript', [], pages.flatMap((x) => x.erreurs));
  await navigateur.close();
  terminer();
})();
