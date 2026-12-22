/* Outils partagés par les tests. Playwright et Chromium requis.
   Les valeurs attendues sont calculées à la main, indépendamment du code. */
const path = require('path');
const { chromium } = require('playwright');

const PAGE = 'file://' + path.resolve(__dirname, '..', 'index.html');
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
async function ouvrirPage(navigateur, { contexte = {}, avant, captures } = {}) {
  const ctx = await navigateur.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', acceptDownloads: true, ...contexte });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.erreurs = [];
  p.on('pageerror', (e) => p.erreurs.push(e.message));
  await ctx.route(/^https?:/, (r) => r.abort());
  if (avant) await avant(p, ctx);
  await p.goto(PAGE);
  if (captures) await p.addStyleTag({ content: '#annonce { display: none !important }' });
  return p;
}
module.exports = { chromium, PAGE, court, verifier, terminer, ouvrirPage };
