"""Intègre à index.html les deux blocs générés : la table Ciqual et le lecteur de codes-barres.

Usage : python3 outils/integrer.py Table_Ciqual_2025_FR_2025_11_03.xlsx lecteur.min.js
Table : https://ciqual.anses.fr/ (page Téléchargement). Nécessite openpyxl.

Aucune valeur n'est modifiée : les nombres sont repris tels quels, « traces » devient "t",
« < 0,5 » devient "<0,5" et « - » (valeur inconnue) devient null.
"""
import json, re, sys, warnings
from pathlib import Path
import openpyxl

COLONNES = {  # titres attendus, espaces retirés
    6: "alim_code", 7: "alim_nom_fr",
    10: "Energie,RèglementUEN°11692011(kcal100g)",
    15: "Protéines,Nx6.25(g100g)", 16: "Glucides(g100g)", 17: "Lipides(g100g)",
}

def valeur(v):
    v = str(v if v is not None else "-").strip()
    if v == "-":
        return None
    if v == "traces":
        return "t"
    if re.fullmatch(r"<\s*\d+(,\d+)?", v):
        return re.sub(r"\s", "", v)
    if re.fullmatch(r"\d+(,\d+)?", v):
        n = float(v.replace(",", "."))
        return int(n) if n == int(n) else n
    raise ValueError(f"Valeur Ciqual inattendue : {v!r}")

def table(chemin):
    warnings.simplefilter("ignore")
    lignes = list(openpyxl.load_workbook(chemin, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True))
    for i, titre in COLONNES.items():
        lu = re.sub(r"\s", "", lignes[0][i])
        if lu != re.sub(r"\s", "", titre):
            raise ValueError(f"Colonne {i} inattendue : {lu}")
    return [[l[6], re.sub(r"\s+", " ", l[7]).strip(), *(valeur(l[i]) for i in (10, 15, 16, 17))] for l in lignes[1:]]

def remplacer(html, nom, contenu):
    debut, fin = f"<!-- ===== DEBUT MODULE : {nom} ===== -->\n", f"<!-- ===== FIN MODULE : {nom} ===== -->"
    if html.count(debut) != 1 or html.count(fin) != 1:
        raise ValueError(f"Bloc introuvable : {nom}")
    avant, reste = html.split(debut)
    return avant + debut + contenu + "\n" + fin + reste.split(fin)[1]

aliments = table(sys.argv[1])
lecteur = Path(sys.argv[2]).read_text(encoding="utf-8").strip()
donnees = "[\n" + ",\n".join(json.dumps(a, ensure_ascii=False, separators=(",", ":")) for a in aliments) + "\n]"
assert "</" not in donnees and "</script" not in lecteur
page = Path(__file__).resolve().parent.parent / "index.html"
html = page.read_text(encoding="utf-8")
html = remplacer(html, "TABLE CIQUAL 2025",
    "<!-- Anses. 2025. Table de composition nutritionnelle des aliments Ciqual 2025. https://doi.org/10.57745/RDMHWY (Licence Ouverte).\n"
    "     Bloc généré par outils/integrer.py. Par ligne : code, nom, puis pour 100 g : kcal (règlement UE 1169/2011), protéines (N x 6,25), glucides, lipides.\n"
    "     null = valeur inconnue, \"t\" = traces, \"<0,5\" = sous le seuil de mesure. -->\n"
    f'<script type="application/json" id="table-ciqual">\n{donnees}\n</script>')
html = remplacer(html, "LECTEUR DE CODES-BARRES (ZXING)",
    "<!-- Extrait de @zxing/library 0.21.3, licence Apache 2.0, https://github.com/zxing-js/library. Bloc généré : voir outils/. -->\n"
    f"<script>\n{lecteur}\n</script>")
page.write_text(html, encoding="utf-8")
print(len(aliments), "aliments,", round(len(html.encode()) / 1024), "Ko")
