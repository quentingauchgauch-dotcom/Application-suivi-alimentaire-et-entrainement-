"""Intègre à index.html les deux polices de la Charte Cobalt, réduites aux caractères utiles.

Usage :
  npm pack inter-ui@4.1.1 @fontsource-variable/bricolage-grotesque@6.0.1   (puis décompresser chaque archive)
  python3 outils/polices.py InterVariable.woff2 bricolage-grotesque-latin-standard-normal.woff2
Nécessite fonttools et brotli. Licences : licences/OFL-*.txt (SIL Open Font 1.1).

Inter : graisses 400 à 700, latin étendu et symboles. Bricolage Grotesque : graisses 600 et 700, latin, taille optique automatique.
"""
import base64, io, re, sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

LATIN = set(range(0x20, 0x7F)) | set(range(0xA0, 0x100))
PONCTUATION = {0x2009, 0x202F, 0x2013, 0x2014, 0x2019, 0x2026, 0x2039, 0x203A, 0x2212, 0x2248, 0x20AC}
TEXTE = LATIN | PONCTUATION | set(range(0x100, 0x180)) | {
    0x200A, 0x2018, 0x201C, 0x201D, 0x2022, 0x2030, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2260, 0x2264, 0x2265,
    0x2713, 0x2715, 0x2716, 0x221E, 0x2153, 0x2154, 0x2080, 0x2082}
TITRES = LATIN | PONCTUATION | {0x152, 0x153}

def reduire(chemin, caracteres, axes):
    police = TTFont(chemin, recalcTimestamp=False)
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["kern", "mark", "mkmk", "ccmp", "locl", "tnum", "case"]
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # 0, 13 et 14 : droits et licence, à conserver
    options.hinting = False
    connus = police.getBestCmap()
    trieur = subset.Subsetter(options)
    trieur.populate(unicodes=[c for c in caracteres if c in connus])
    trieur.subset(police)
    police = instancer.instantiateVariableFont(police, axes)
    police.flavor = "woff2"
    sortie = io.BytesIO()
    police.save(sortie)
    return base64.b64encode(sortie.getvalue()).decode()

def regle(nom, graisses, donnees):
    return f'@font-face {{ font-family: "{nom}"; font-weight: {graisses}; font-display: swap; src: url(data:font/woff2;base64,{donnees}) format("woff2"); }}'

texte = reduire(sys.argv[1], TEXTE, {"opsz": 14, "wght": (400, 700)})
titres = reduire(sys.argv[2], TITRES, {"wdth": 100, "wght": (600, 700)})
page = Path(__file__).resolve().parent.parent / "index.html"
html = page.read_text(encoding="utf-8")
html, n = re.subn(r"(?:@font-face [^\n]*\n)+", lambda _: regle("Bricolage Grotesque", "600 700", titres) + "\n" + regle("Inter", "400 700", texte) + "\n", html)
if n != 1:
    raise ValueError("Module « STYLES - POLICES » introuvable")
page.write_text(html, encoding="utf-8")
print(round(len(titres) / 1024), "Ko pour les titres,", round(len(texte) / 1024), "Ko pour le texte")
