/* Outils partagés par les tests. Playwright et Chromium requis.
   Les valeurs attendues sont calculées à la main, indépendamment du code. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

/* Adresse https simulée, comme en usage réel. En file://, Chromium relit parfois un stockage vide au rechargement. */
const PAGE = 'https://suivi.test/';
const HTML = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf-8');
const lignes = [];
let echecs = 0;
const court = (v) => (typeof v === 'string' ? v : String(JSON.stringify(v))).replace(/[\u202f\u00a0]/g, ' ');
const abrege = (v) => (court(v).length > 160 ? court(v).slice(0, 80) + ' [...]' : court(v)); /* affichage seulement */

function verifier(entree, attendu, obtenu, tolerance = 0.005) {
  const ok = typeof attendu === 'number' ? typeof obtenu === 'number' && Math.abs(attendu - obtenu) <= tolerance : court(attendu) === court(obtenu);
  if (!ok) echecs++;
  lignes.push(`| ${lignes.length + 1} | ${entree} | ${abrege(attendu)} | ${typeof obtenu === 'number' ? Number(obtenu.toFixed(4)) : abrege(obtenu)} | ${ok ? 'OK' : 'ECHEC'} |`);
}
function terminer() {
  console.log('| N° | Entrée | Attendu | Obtenu | État |\n|---|---|---|---|---|\n' + lignes.join('\n'));
  console.log(`\n${lignes.length - echecs} tests réussis sur ${lignes.length}.`);
  process.exitCode = echecs ? 1 : 0;
}
/* Page de téléphone, sans réseau sauf « routes » : { motif: réponse }. Les erreurs JavaScript sont relevées dans p.erreurs. */
/* « partie » : onglet du bas à ouvrir. Sans lui, l'application s'ouvre sur l'accueil. */
async function ouvrirPage(navigateur, { contexte = {}, avant, captures, partie } = {}) {
  const ctx = await navigateur.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', acceptDownloads: true, ...(captures ? { reducedMotion: 'reduce' } : {}), ...contexte });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.erreurs = [];
  p.on('pageerror', (e) => p.erreurs.push(e.message));
  await ctx.route(/^https?:/, (r) => (r.request().url() === PAGE ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: HTML }) : r.abort()));
  if (avant) await avant(p, ctx);
  await p.goto(PAGE);
  if (partie) await p.click(`[data-partie=${partie}]`);
  if (captures) await p.addStyleTag({ content: '#annonce { display: none !important }' });
  return p;
}
module.exports = { chromium, PAGE, court, verifier, terminer, ouvrirPage };
