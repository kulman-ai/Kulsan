"""Excel workbooks (fictional data). Formulas are written for Excel; values are also computed here for the card text."""
import calendar
from datetime import date, timedelta

from data import HOTEL_SHARE, HOURLY, ITEM_ROWS, MARGIN, MONTHS, Q3_COST, Q3_REV, REV2025_Q3, REVENUE, COST, eur, fr_pct
from engine import Fm

CUT = date(2026, 11, 30)  # situation date for receivables and leave
priv = dict(location="private", visibility="department", type="xlsx")

def eom(d): return date(d.year, d.month, calendar.monthrange(d.year, d.month)[1])
def pct(v): return fr_pct(v)

# ---------------------------------------------------------------- 1. Tarifs et coûts
art_rows = []
for n, (i, name, line, unit, price, cost) in enumerate(ITEM_ROWS):
    r = 5 + n
    art_rows.append([i, name, line, unit, cost, price, Fm(f"=F{r}-E{r}", price - cost), Fm(f"=(F{r}-E{r})/F{r}", (price - cost) / price)])
hour_rows = [[i, lab, p, c, Fm(f"=C{5 + n}-D{5 + n}", p - c), Fm(f"=(C{5 + n}-D{5 + n})/C{5 + n}", (p - c) / p), Fm(f'=IF(C{5 + n}>=$C$8,"Oui","Non")', "Oui" if p >= 54 else "Non")] for n, (i, lab, p, c) in enumerate(HOURLY)]
lines = ["Cuisines", "Dressings", "Tables"]
avg = {l: sum((p - c) / p for _, _, ll, _, p, c in ITEM_ROWS if ll == l) / sum(1 for x in ITEM_ROWS if x[2] == l) for l in lines}
m25 = {"Cuisines": 0.38, "Dressings": 0.41, "Tables": 0.45}
gam_rows = []
for n, l in enumerate(lines):
    r = 5 + n
    cnt = sum(1 for x in ITEM_ROWS if x[2] == l)
    gam_rows.append([l, Fm(f'=COUNTIF(Articles!C5:C16,A{r})', cnt), Fm(f'=AVERAGEIF(Articles!C5:C16,A{r},Articles!F5:F16)', sum(x[4] for x in ITEM_ROWS if x[2] == l) / cnt),
                     Fm(f'=AVERAGEIF(Articles!C5:C16,A{r},Articles!H5:H16)', avg[l]), m25[l], Fm(f"=(D{r}-E{r})*100", (avg[l] - m25[l]) * 100)])

COSTSHEET = dict(
    file="tarifs-et-couts-2026.xlsx", title="Tarifs et fiche de coûts 2026", short="Tarifs et coûts 2026", location="private", visibility="department", author="claire",
    department="Accounting", category="finance", kind="figure",
    sheets=[
        dict(name="Articles", title="Articles : coût direct, prix de vente HT et marge", note="Prix HT du tarif 2026. Coût direct = matière + main-d'œuvre d'atelier. Données fictives.",
             summary=["Marge cible par article : 37 % à 46 %. Formules : marge = prix - coût ; marge % = marge / prix."],
             columns=[("Réf.", "text", 9), ("Désignation", "text", 58), ("Gamme", "text", 12), ("Unité", "text", 16), ("Coût direct", "eur0", 13), ("Prix HT", "eur0", 12), ("Marge", "eur0", 11), ("Marge %", "pct1", 10)], rows=art_rows),
        dict(name="TauxHoraires", title="Taux horaires facturés et coûts directs", summary=["Tarif horaire minimal facturable : 54 € HT (règle approuvée). Déplacement du poseur : 0,60 € par km, gratuit dans un rayon de 15 km de Lille."],
             columns=[("Réf.", "text", 9), ("Prestation", "text", 34), ("Tarif HT / h", "eur0", 13), ("Coût direct / h", "eur0", 14), ("Marge / h", "eur0", 11), ("Marge %", "pct1", 10), ("Au-dessus du minimum", "text", 20)],
             rows=hour_rows + [["MIN", "Tarif horaire minimal", 54, None, None, None, None]]),
        dict(name="MargesGamme", title="Marge moyenne par gamme (tarif 2026) et marge réelle 2025", summary=["Les marges réelles 2025 sont : cuisines 38 %, dressings 41 %, tables 45 %, petites réparations 28 %."],
             columns=[("Gamme", "text", 14), ("Nb d'articles", "int", 13), ("Prix moyen HT", "eur0", 14), ("Marge moyenne tarif", "pct1", 18), ("Marge réelle 2025", "pct1", 16), ("Écart (points)", "num1", 14)], rows=gam_rows),
    ])

# ---------------------------------------------------------------- 2. Clients et impayés
CLIENTS = [
    ("Hôtel des Flandres", "Hôtel", "45 jours", 40000), ("Hôtel Le Relais des Weppes", "Hôtel", "30 jours fin de mois", 40000), ("Maison d'hôtes Les Glycines", "Hôtel", "30 jours fin de mois", 40000),
    ("Brasserie du Beffroi", "Restaurant", "30 jours fin de mois", 20000), ("Restaurant Le Vieux Chêne", "Restaurant", "30 jours fin de mois", 20000),
    ("Cabinet Delcourt Architectes", "Professionnel", "30 jours fin de mois", 20000), ("Agence Nord Habitat", "Professionnel", "30 jours fin de mois", 20000), ("Pâtisserie Delmotte", "Professionnel", "30 jours fin de mois", 20000),
    ("M. Caron", "Particulier", "30 jours fin de mois", 20000), ("M. et Mme Lambert", "Particulier", "30 jours fin de mois", 5000), ("Mme Hennebert", "Particulier", "30 jours fin de mois", 5000),
    ("Famille Delattre", "Particulier", "30 jours fin de mois", 5000), ("M. Bouchez", "Particulier", "30 jours fin de mois", 5000), ("Mme Vandenberghe", "Particulier", "30 jours fin de mois", 5000),
]
INV = [
    ("2026-097", "Brasserie du Beffroi", date(2026, 8, 28), 9240.00), ("2026-104", "Cabinet Delcourt Architectes", date(2026, 9, 10), 5880.00), ("2026-109", "M. Caron", date(2026, 9, 25), 2160.00),
    ("2026-118", "Hôtel des Flandres", date(2026, 9, 18), 37200.00), ("2026-121", "Mme Hennebert", date(2026, 10, 3), 4500.00), ("2026-125", "Restaurant Le Vieux Chêne", date(2026, 10, 6), 12600.00),
    ("2026-127", "Famille Delattre", date(2026, 10, 8), 6300.00), ("2026-130", "Hôtel Le Relais des Weppes", date(2026, 10, 12), 18000.00), ("2026-133", "M. Bouchez", date(2026, 10, 15), 3240.00),
    ("2026-136", "Pâtisserie Delmotte", date(2026, 10, 20), 7500.00), ("2026-138", "Mme Vandenberghe", date(2026, 10, 27), 5100.00), ("2026-141", "M. et Mme Lambert", date(2026, 11, 5), 8700.00),
    ("2026-143", "Maison d'hôtes Les Glycines", date(2026, 11, 12), 14400.00), ("2026-145", "Agence Nord Habitat", date(2026, 11, 18), 2880.00),
]
terms = {c[0]: c[2] for c in CLIENTS}
def level(late):
    return "Mise en demeure (Marc)" if late >= 30 else "Appel de la comptabilité" if late >= 15 else "E-mail de relance" if late >= 5 else "Aucune"
inv_rows = []
for n, (num, cl, dt, amt) in enumerate(INV):
    r = 5 + n
    if terms[cl] == "45 jours":
        due, f = dt + timedelta(days=45), f"=C{r}+45"
    else:
        due, f = eom(dt + timedelta(days=30)), f"=EOMONTH(C{r}+30,0)"
    late = max(0, (CUT - due).days)
    inv_rows.append([num, cl, dt, Fm(f, due), amt, Fm(f"=MAX(0,DATE(2026,11,30)-D{r})", late),
                     Fm(f'=IF(F{r}>=30,"Mise en demeure (Marc)",IF(F{r}>=15,"Appel de la comptabilité",IF(F{r}>=5,"E-mail de relance","Aucune")))', level(late))])
n_inv = len(INV)
total_out = sum(i[3] for i in INV)
by_client = {c[0]: sum(i[3] for i in INV if i[1] == c[0]) for c in CLIENTS}
cli_rows = []
for n, (name, typ, term, lim) in enumerate(CLIENTS):
    r = 5 + n
    cli_rows.append([name, typ, term, lim, Fm(f"=SUMIF(Impayes!B5:B{4 + n_inv},A{r},Impayes!E5:E{4 + n_inv})", by_client[name]),
                     Fm(f'=IF(E{r}>D{r},"Oui","Non")', "Oui" if by_client[name] > lim else "Non")])
levels = ["Mise en demeure (Marc)", "Appel de la comptabilité", "E-mail de relance", "Aucune"]
rel_rows = []
for n, lv in enumerate(levels):
    r = 5 + n
    sel = [i for i, row in zip(INV, inv_rows) if row[6].value == lv]
    rel_rows.append([lv, Fm(f"=COUNTIF(Impayes!G5:G{4 + n_inv},A{r})", len(sel)), Fm(f"=SUMIF(Impayes!G5:G{4 + n_inv},A{r},Impayes!E5:E{4 + n_inv})", sum(i[3] for i in sel))])
CUSTOMERS = dict(
    file="clients-factures-impayees.xlsx", title="Clients et factures impayées", short="Clients et factures impayées", location="private", visibility="department", author="sophie",
    department="Accounting", category="finance", kind="figure",
    sheets=[
        dict(name="Clients", title="Liste des clients, conditions de paiement et plafond d'encours", summary=["Situation au 30/11/2026. Plafonds : hôtels 40 000 €, clients réguliers 20 000 €, nouveaux clients 5 000 €. Les clients fictifs ne désignent aucune personne réelle."],
             columns=[("Client", "text", 32), ("Type", "text", 14), ("Conditions de paiement", "text", 22), ("Plafond d'encours", "eur0", 16), ("Encours TTC", "eur2", 14), ("Plafond dépassé", "text", 15)], rows=cli_rows),
        dict(name="Impayes", title="Factures impayées au 30/11/2026", summary=[f"{n_inv} factures impayées pour {eur(total_out)} TTC. Relances : jour +5 e-mail, jour +15 appel de la comptabilité, jour +30 mise en demeure signée par Marc."],
             columns=[("N° facture", "text", 11), ("Client", "text", 30), ("Date", "date", 12), ("Échéance", "date", 12), ("Montant TTC", "eur2", 14), ("Jours de retard", "int", 13), ("Palier de relance", "text", 26)],
             rows=inv_rows, total=["Total", None, None, None, Fm(f"=SUM(E5:E{4 + n_inv})", total_out), None, None]),
        dict(name="Relances", title="Synthèse par palier de relance", summary=[f"Pénalités de retard : 3 fois le taux de l'intérêt légal ; indemnité forfaitaire de recouvrement : 40 € par facture (CGV 2026 v3)."],
             columns=[("Palier", "text", 28), ("Nb de factures", "int", 15), ("Montant TTC", "eur2", 16)], rows=rel_rows),
    ])

# ---------------------------------------------------------------- 3. Ventes et marges 2026
mrows = []
tot_rev = tot_cost = 0
for m in range(12):
    r = 5 + m
    revs = [REVENUE[l][m] for l in REVENUE]
    rev, cost = sum(revs), sum(COST[l][m] for l in COST)
    tot_rev += rev; tot_cost += cost
    mrows.append([MONTHS[m] + (" (prév.)" if m == 11 else "")] + revs + [Fm(f"=SUM(B{r}:E{r})", rev), cost, Fm(f"=F{r}-G{r}", rev - cost), Fm(f"=H{r}/F{r}", (rev - cost) / rev)])
tot = ["Total 2026"] + [Fm(f"=SUM({c}5:{c}16)", sum(REVENUE[l])) for c, l in zip("BCDE", REVENUE)] + [Fm("=SUM(F5:F16)", tot_rev), Fm("=SUM(G5:G16)", tot_cost), Fm("=F17-G17", tot_rev - tot_cost), Fm("=H17/F17", (tot_rev - tot_cost) / tot_rev)]
gr = []
for n, l in enumerate(REVENUE):
    r = 5 + n
    rv, co = sum(REVENUE[l]), sum(COST[l])
    gr.append([l, rv, co, Fm(f"=B{r}-C{r}", rv - co), Fm(f"=D{r}/B{r}", (rv - co) / rv), {"Cuisines": 0.38, "Dressings": 0.41, "Tables": 0.45, "Réparations": 0.28}[l],
               Fm(f"=(E{r}-F{r})*100", ((rv - co) / rv - {"Cuisines": 0.38, "Dressings": 0.41, "Tables": 0.45, "Réparations": 0.28}[l]) * 100)])
t3 = []
for n, l in enumerate(REVENUE):
    r = 5 + n
    rv, co = sum(REVENUE[l][6:9]), sum(COST[l][6:9])
    t3.append([l, rv, co, Fm(f"=B{r}-C{r}", rv - co), Fm(f"=D{r}/B{r}", (rv - co) / rv)])
t3tot = ["Total T3 2026", Fm("=SUM(B5:B8)", Q3_REV), Fm("=SUM(C5:C8)", Q3_COST), Fm("=B9-C9", Q3_REV - Q3_COST), Fm("=D9/B9", (Q3_REV - Q3_COST) / Q3_REV)]
seg = []
hot_tot = 0
for m in range(12):
    r = 5 + m
    rev = sum(REVENUE[l][m] for l in REVENUE)
    hot = round(rev * HOTEL_SHARE[m], -1)
    hot_tot += hot if 6 <= m <= 8 else 0
    seg.append([MONTHS[m], rev, HOTEL_SHARE[m], Fm(f"=ROUND(B{r}*C{r},-1)", hot), Fm(f"=B{r}-D{r}", rev - hot)])
q3hot = sum(round(sum(REVENUE[l][m] for l in REVENUE) * HOTEL_SHARE[m], -1) for m in (6, 7, 8))
SALES = dict(
    file="ventes-marges-2026.xlsx", title="Ventes et marges 2026 par gamme", short="Ventes et marges 2026", location="private", visibility="department", author="marc",
    department="Management", category="management", kind="figure",
    sheets=[
        dict(name="Mensuel", title="Chiffre d'affaires et marge par mois en 2026 (décembre = prévision)", summary=[f"Chiffre d'affaires 2026 : {eur(tot_rev)} (décembre prévu). Marge brute 2026 : {pct((tot_rev - tot_cost) / tot_rev)}."],
             columns=[("Mois", "text", 18), ("Cuisines", "eur0", 12), ("Dressings", "eur0", 12), ("Tables", "eur0", 12), ("Réparations", "eur0", 12), ("CA total", "eur0", 13), ("Coût direct", "eur0", 13), ("Marge", "eur0", 12), ("Marge %", "pct1", 10)], rows=mrows, total=tot),
        dict(name="ParGamme", title="Marge 2026 par gamme et comparaison avec 2025", summary=["Marges réelles 2025 : cuisines 38 %, dressings 41 %, tables 45 %, petites réparations 28 %. Léger recul en 2026 lié au prix du chêne."],
             columns=[("Gamme", "text", 16), ("CA 2026", "eur0", 14), ("Coût direct", "eur0", 14), ("Marge", "eur0", 14), ("Marge % 2026", "pct1", 14), ("Marge % 2025", "pct1", 14), ("Écart (points)", "num1", 14)], rows=gr),
        dict(name="SyntheseT3", title="Synthèse du troisième trimestre 2026 (juillet à septembre)", summary=[f"Chiffre d'affaires T3 2026 : {eur(Q3_REV)}, soit +11 % par rapport au T3 2025 ({eur(REV2025_Q3)}). Marge brute : {pct((Q3_REV - Q3_COST) / Q3_REV)}, soit 39 %. Part de l'hôtellerie-restauration : 24 %."],
             columns=[("Gamme", "text", 18), ("CA T3", "eur0", 14), ("Coût direct", "eur0", 14), ("Marge", "eur0", 14), ("Marge %", "pct1", 12)], rows=t3, total=t3tot),
        dict(name="Segments", title="Part de l'hôtellerie-restauration dans le chiffre d'affaires", summary=[f"Hôtellerie-restauration au T3 2026 : {eur(q3hot)} sur {eur(Q3_REV)}, soit {pct(q3hot / Q3_REV)}."],
             columns=[("Mois", "text", 14), ("CA total", "eur0", 13), ("Part hôtellerie-restauration", "pct0", 18), ("CA hôtellerie-restauration", "eur0", 18), ("Autres clients", "eur0", 14)], rows=seg),
    ])

# ---------------------------------------------------------------- 4. Comparatif fournisseurs
WOOD = [("Chêne 1er choix", "27 mm", 1480, 1520, 1590), ("Chêne 2e choix", "27 mm", 1190, 1160, 1250), ("Chêne 1er choix", "40 mm", 1560, 1610, 1640), ("Noyer 1er choix", "27 mm", 2650, 2780, 2700), ("Frêne 1er choix", "27 mm", 1320, 1290, 1410)]
SUP = ["Scierie Vasseur", "Bois du Nord", "Comptoir du Bois"]
wood_rows = []
for n, (name, ep, a, b, c) in enumerate(WOOD):
    r = 5 + n
    best = min(a, b, c)
    wood_rows.append([name, ep, a, b, c, Fm(f"=MIN(C{r}:E{r})", best), Fm(f"=C{r}/F{r}-1", a / best - 1), Fm(f"=INDEX($C$4:$E$4,MATCH(F{r},C{r}:E{r},0))", SUP[[a, b, c].index(best)])])
SUPPLIES = [("Panneau multiplis bouleau 18 mm", "panneau", 68, None, 74), ("Charnière à fermeture amortie (lot de 10)", "lot", None, 29, 33), ("Coulisse de tiroir 50 cm", "paire", None, 11.5, 12.9),
            ("Vernis aqueux mat, bidon de 5 L", "bidon", 74, 79, 81), ("Huile dure pour plans de travail, 2,5 L", "bidon", 62, None, 58)]
SUP2 = ["Bois du Nord", "Quincaillerie Delporte", "Comptoir du Bois"]
sup_rows = []
for n, (name, unit, a, b, c) in enumerate(SUPPLIES):
    r = 5 + n
    vals = [v for v in (a, b, c) if v is not None]
    best = min(vals)
    sup_rows.append([name, unit, a, b, c, Fm(f"=MIN(C{r}:E{r})", best), Fm(f"=INDEX($C$4:$E$4,MATCH(F{r},C{r}:E{r},0))", SUP2[[a, b, c].index(best)])])
DELAYS = [["Scierie Vasseur", "10 jours ouvrés", "15 jours ouvrés", "Franco dès 1 500 € HT", "45 jours"], ["Bois du Nord", "7 jours ouvrés", "12 jours ouvrés", "Franco dès 2 000 € HT", "30 jours"], ["Comptoir du Bois", "5 jours ouvrés", "10 jours ouvrés", "Pas de franco", "À la commande"]]
SUPCMP = dict(
    file="comparatif-prix-fournisseurs.xlsx", title="Comparatif des prix fournisseurs", short="Comparatif prix fournisseurs", location="private", visibility="department", author="sophie",
    department="Accounting", category="finance", kind="figure",
    sheets=[
        dict(name="Bois", title="Bois massif : prix HT par m³ chez 3 fournisseurs", note="Prix de la Scierie Vasseur = contrat du 02/02/2026. Autres fournisseurs fictifs. Données fictives.",
             summary=["Scierie Vasseur est la moins chère sur le chêne 1er choix 27 mm et 40 mm, le noyer reste moins cher chez elle que chez les 2 autres. Comptoir du Bois est le plus rapide (5 jours), Vasseur le plus favorable pour le franco."],
             columns=[("Essence et qualité", "text", 22), ("Épaisseur", "text", 11), (SUP[0], "eur0", 16), (SUP[1], "eur0", 14), (SUP[2], "eur0", 18), ("Prix minimal", "eur0", 13), ("Écart Vasseur / minimum", "pct1", 20), ("Moins cher", "text", 18)], rows=wood_rows),
        dict(name="Fournitures", title="Panneaux, quincaillerie et finitions : prix HT par unité", summary=["Prix à comparer avant chaque commande de plus de 2 000 € HT (validation de Claire Petit)."],
             columns=[("Article", "text", 40), ("Unité", "text", 10), (SUP2[0], "eur2", 16), (SUP2[1], "eur2", 22), (SUP2[2], "eur2", 18), ("Prix minimal", "eur2", 13), ("Moins cher", "text", 22)], rows=sup_rows),
        dict(name="Delais", title="Délais, franco et paiement par fournisseur", summary=["Le chêne massif est livré par la Scierie Vasseur en 10 jours ouvrés, 15 en août. Commande avant le jeudi 12 h pour un débit la semaine suivante."],
             columns=[("Fournisseur", "text", 20), ("Délai standard", "text", 18), ("Délai en août", "text", 18), ("Franco de port", "text", 24), ("Paiement", "text", 16)], rows=DELAYS),
    ])

# ---------------------------------------------------------------- 5. Congés et absences
STAFF = [("Marc Morel", "Directeur", False), ("Nadia Lefèvre", "Exploitation et informatique", False), ("Claire Petit", "Comptabilité", False), ("Sophie Durand", "Comptabilité", False),
         ("Julien Roux", "Atelier", True), ("Amine Bensaïd", "Atelier", True), ("Camille Dubois", "Atelier", True), ("Thomas Garnier", "Pose", True), ("Lucas Vidal", "Atelier (apprenti)", True)]
LEAVES = [("Marc Morel", date(2026, 4, 13), date(2026, 4, 25), "Congés", date(2026, 3, 9)), ("Marc Morel", date(2026, 10, 19), date(2026, 10, 24), "Congés", date(2026, 9, 14)),
          ("Nadia Lefèvre", date(2026, 5, 18), date(2026, 5, 30), "Congés", date(2026, 4, 20)), ("Claire Petit", date(2026, 9, 14), date(2026, 9, 26), "Congés", date(2026, 8, 17)),
          ("Sophie Durand", date(2026, 6, 22), date(2026, 7, 4), "Congés", date(2026, 5, 25)), ("Julien Roux", date(2026, 5, 4), date(2026, 5, 9), "Congés", date(2026, 3, 30)),
          ("Julien Roux", date(2026, 12, 28), date(2026, 12, 31), "Congés", date(2026, 11, 30)), ("Amine Bensaïd", date(2026, 7, 6), date(2026, 7, 18), "Congés", date(2026, 6, 1)),
          ("Camille Dubois", date(2026, 7, 13), date(2026, 7, 25), "Congés", date(2026, 6, 8)), ("Thomas Garnier", date(2026, 6, 15), date(2026, 6, 20), "Congés", date(2026, 5, 11)),
          ("Lucas Vidal", date(2026, 10, 26), date(2026, 10, 31), "Congés", date(2026, 9, 28))]
CLOSE = (date(2026, 8, 10), date(2026, 8, 22))
LEAVES += [(n, CLOSE[0], CLOSE[1], "Fermeture annuelle", date(2026, 3, 16)) for n, _, _ in STAFF]
def ouvrables(a, b): return sum(1 for k in range((b - a).days + 1) if (a + timedelta(days=k)).weekday() != 6)
LEAVES.sort(key=lambda x: (x[1], x[0]))
plan_rows = []
for n, (who, a, b, why, req) in enumerate(LEAVES):
    r = 5 + n
    notice = (a - req).days
    plan_rows.append([who, a, b, Fm(f"=NETWORKDAYS.INTL(B{r},C{r},11)", ouvrables(a, b)), why, req, Fm(f"=B{r}-F{r}", notice), Fm(f'=IF(G{r}>=21,"Oui","Non")', "Oui" if notice >= 21 else "Non")])
nl = len(LEAVES)
bal_rows = []
for n, (who, role, _) in enumerate(STAFF):
    r = 5 + n
    taken = sum(ouvrables(a, b) for w, a, b, _, _ in LEAVES if w == who and b <= CUT)
    planned = sum(ouvrables(a, b) for w, a, b, _, _ in LEAVES if w == who and b > CUT)
    bal_rows.append([who, role, 30, Fm(f'=SUMIFS(Planning!D5:D{4 + nl},Planning!A5:A{4 + nl},A{r},Planning!C5:C{4 + nl},"<="&DATE(2026,11,30))', taken),
                     Fm(f'=SUMIFS(Planning!D5:D{4 + nl},Planning!A5:A{4 + nl},A{r},Planning!C5:C{4 + nl},">"&DATE(2026,11,30))', planned), Fm(f"=C{r}-D{r}-E{r}", 30 - taken - planned)])
LEAVE = dict(
    file="suivi-conges-absences-2026.xlsx", title="Suivi des congés et absences 2026", short="Suivi des congés et absences 2026", location="private", visibility="department", author="nadia",
    department="Management", category="hr", kind="figure",
    sheets=[
        dict(name="Soldes", title="Soldes de congés payés au 30/11/2026 (jours ouvrables)", summary=["Acquisition légale : 2,5 jours ouvrables par mois, soit 30 jours ouvrables par an. Le stagiaire n'est pas inclus. Personnel fictif."],
             columns=[("Salarié", "text", 20), ("Fonction", "text", 28), ("Acquis", "int", 10), ("Pris au 30/11", "int", 14), ("Planifiés après le 30/11", "int", 22), ("Solde", "int", 10)], rows=bal_rows),
        dict(name="Planning", title="Planning des congés 2026", summary=["Règles internes : demande au moins 3 semaines à l'avance, pas plus de 2 personnes de l'atelier absentes en même temps (hors fermeture annuelle d'août : 12 jours ouvrables, du 10 au 22 août 2026)."],
             columns=[("Salarié", "text", 20), ("Début", "date", 12), ("Fin", "date", 12), ("Jours ouvrables", "int", 15), ("Motif", "text", 20), ("Demandé le", "date", 13), ("Préavis (jours)", "int", 15), ("Préavis de 21 jours respecté", "text", 24)], rows=plan_rows),
        dict(name="Regles", title="Règles de congés applicables", summary=["Source des règles légales : service-public.gouv.fr, page F2258 (consultée le 30/04/2026)."],
             columns=[("Règle", "text", 42), ("Valeur", "text", 40)],
             rows=[["Acquisition par mois travaillé", "2,5 jours ouvrables"], ["Total annuel", "30 jours ouvrables (5 semaines)"], ["Congés consécutifs maximum", "24 jours ouvrables"], ["Congé principal", "Du 1er mai au 31 octobre"],
                   ["Préavis de demande (interne)", "3 semaines, dans le calendrier partagé"], ["Absents simultanés à l'atelier (interne)", "2 personnes au maximum"], ["Fermeture annuelle (interne)", "2 semaines en août"]]),
    ])

# ---------------------------------------------------------------- 6. Planning de production
WEEKS = [(2026, 50, date(2026, 12, 7)), (2026, 51, date(2026, 12, 14)), (2026, 52, date(2026, 12, 21)), (2026, 53, date(2026, 12, 28)), (2027, 1, date(2027, 1, 4)), (2027, 2, date(2027, 1, 11)),
         (2027, 3, date(2027, 1, 18)), (2027, 4, date(2027, 1, 25)), (2027, 5, date(2027, 2, 1)), (2027, 6, date(2027, 2, 8)), (2027, 7, date(2027, 2, 15)), (2027, 8, date(2027, 2, 22))]
wl = lambda i: f"{WEEKS[i][0]}-S{WEEKS[i][1]:02d}"
ORDERS = [  # num, client, produit, gamme, tarif HT, remise, acompte, h ebe, h fin, h pose, start, end, statut
    ("C-2026-147", "M. et Mme Lambert", "Cuisine Flandre + îlot central", "Cuisines", 13700, 0, 4110, 90, 24, 22, 0, 5, "En fabrication"),
    ("C-2026-148", "Restaurant Le Vieux Chêne", "10 tables Vauban", "Tables", 18500, 0, 5550, 100, 30, 6, 1, 4, "En fabrication"),
    ("C-2026-149", "Maison d'hôtes Les Glycines", "6 tables Citadelle et 2 tables Vauban", "Tables", 12400, 0, 3720, 70, 24, 4, 3, 6, "Matière commandée"),
    ("C-2026-150", "Mme Hennebert", "2 dressings Lys", "Dressings", 7200, 0, 2160, 40, 12, 10, 0, 3, "En fabrication"),
    ("C-2026-151", "Famille Delattre", "Dressing Opale sous pente, 4,5 m", "Dressings", 5175, 0, 1553, 46, 14, 12, 2, 5, "Matière commandée"),
    ("C-2026-152", "Brasserie du Beffroi", "Cuisine Weppes + plan de travail 4 m", "Cuisines", 9080, 0, 0, 80, 26, 18, 4, 8, "À planifier"),
    ("C-2026-153", "Hôtel des Flandres", "8 chambres : dressings Opale, 12 m", "Dressings", 13800, 0.08, 0, 96, 30, 30, 5, 10, "À planifier"),
    ("C-2026-154", "Cabinet Delcourt Architectes", "Tables Citadelle et Vauban", "Tables", 3300, 0, 990, 18, 6, 0, 6, 8, "À planifier"),
]
ord_rows = []
for n, (num, cl, prod, g, price, rem, adv, he, hf, hp, s, e, st) in enumerate(ORDERS):
    r = 5 + n
    ord_rows.append([num, cl, prod, g, price, rem, Fm(f"=ROUND(E{r}*(1-F{r}),0)", round(price * (1 - rem))), adv, he, hf, hp, wl(s), wl(e), st])
BASE = [40, 36, 30, 20, 14, 18, 36, 40, 38, 34, 32, 30]
CAP = [128, 128, 128, 100, 128, 128, 128, 128, 128, 128, 128, 128]
load_rows = []
for i, (y, wk, start) in enumerate(WEEKS):
    r = 5 + i
    listed = sum((o[7] + o[8]) / (o[11] - o[10] + 1) for o in ORDERS if o[10] <= i <= o[11])
    listed = round(listed)
    tot = BASE[i] + listed
    ratio = tot / CAP[i]
    load_rows.append([wl(i), start, CAP[i], BASE[i], listed, Fm(f"=D{r}+E{r}", tot), Fm(f"=F{r}/C{r}", ratio), Fm(f'=IF(G{r}>1,"Surcharge",IF(G{r}>0.9,"Tendu","OK"))', "Surcharge" if ratio > 1 else "Tendu" if ratio > 0.9 else "OK")])
DELIV = [["C-2026-150", "Mme Hennebert", wl(3), "Thomas Garnier", "Réservée", "À faire"], ["C-2026-147", "M. et Mme Lambert", wl(5), "Thomas Garnier", "Réservée", "À faire"],
         ["C-2026-148", "Restaurant Le Vieux Chêne", wl(4), "Thomas Garnier", "Réservée", "À faire"], ["C-2026-151", "Famille Delattre", wl(5), "Thomas Garnier", "À réserver", "À faire"],
         ["C-2026-149", "Maison d'hôtes Les Glycines", wl(6), "Thomas Garnier", "À réserver", "À faire"]]
PLANNING = dict(
    file="planning-production-atelier.xlsx", title="Planning de production de l'atelier", short="Planning de production atelier", location="private", visibility="department", author="nadia",
    department="Management", category="operations", kind="figure",
    sheets=[
        dict(name="Commandes", title="Commandes en cours et à planifier (situation au 06/12/2026)", summary=["8 commandes. Remise de 8 % pour l'Hôtel des Flandres (accord-cadre). Acompte de 30 % pour les nouveaux clients."],
             columns=[("N° commande", "text", 13), ("Client", "text", 28), ("Produit", "text", 38), ("Gamme", "text", 12), ("Prix tarif HT", "eur0", 13), ("Remise", "pct0", 9), ("Net HT", "eur0", 12), ("Acompte reçu", "eur0", 13),
                      ("Heures ébéniste", "int", 11), ("Heures finition", "int", 11), ("Heures pose", "int", 11), ("Début", "text", 11), ("Livraison", "text", 11), ("Statut", "text", 18)], rows=ord_rows),
        dict(name="ChargeAtelier", title="Charge de l'atelier par semaine (heures)", summary=["Capacité normale : 128 heures par semaine. Au-dessus de 100 % : heures supplémentaires sur accord de Marc ; le plafond de 8 heures par personne et par semaine est à l'étude et n'est pas encore en vigueur."],
             columns=[("Semaine", "text", 11), ("Lundi", "date", 12), ("Capacité", "int", 11), ("Autres commandes en cours", "int", 16), ("Commandes listées", "int", 14), ("Charge totale", "int", 13), ("Taux de charge", "pct0", 13), ("Alerte", "text", 12)], rows=load_rows),
        dict(name="Livraisons", title="Livraisons et poses planifiées", summary=["La camionnette se réserve dans le calendrier partagé : les poses ont priorité sur les ramassages fournisseurs. La date de pose est confirmée au client 48 heures à l'avance."],
             columns=[("N° commande", "text", 13), ("Client", "text", 28), ("Semaine de pose", "text", 15), ("Poseur", "text", 16), ("Camionnette", "text", 13), ("Confirmation client 48 h", "text", 22)], rows=DELIV),
    ])

DOCS = [COSTSHEET, CUSTOMERS, SALES, SUPCMP, LEAVE, PLANNING]
