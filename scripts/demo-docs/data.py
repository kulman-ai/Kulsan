"""Shared fictional data so that every document quotes the same figures."""
from datetime import date

COMPANY = "Atelier Morel"
SIREN = "912 345 678 (fictif)"
ADDRESS = "12 rue des Charpentiers, 59000 Lille"

# Sources publiques vérifiées (service-public.gouv.fr)
SRC_PAYMENT = ("https://entreprendre.service-public.gouv.fr/vosdroits/F23211", "07/08/2026")
SRC_VAT = ("https://entreprendre.service-public.gouv.fr/vosdroits/F23568", "21/02/2026")
SRC_INVOICE = ("https://entreprendre.service-public.gouv.fr/vosdroits/F31808", "11/08/2026")
SRC_LEAVE = ("https://www.service-public.gouv.fr/particuliers/vosdroits/F2258", "30/04/2026")

# (id, name, line, unit, price excl. VAT, target margin)
ITEMS = [
    ("K-FLA", "Cuisine Flandre, chêne massif, 3 m linéaires (hors électroménager)", "Cuisines", "cuisine", 9800, 0.38),
    ("K-BEF", "Cuisine Beffroi, noyer massif, 3 m linéaires", "Cuisines", "cuisine", 12600, 0.38),
    ("K-WEP", "Cuisine Weppes, façades laquées, 3 m linéaires", "Cuisines", "cuisine", 7400, 0.37),
    ("K-ILT", "Îlot central chêne, 2,40 m", "Cuisines", "îlot", 3900, 0.38),
    ("K-PTR", "Plan de travail chêne, huile dure", "Cuisines", "mètre linéaire", 420, 0.40),
    ("D-LYS", "Dressing Lys, portes coulissantes, 2 m", "Dressings", "dressing", 3600, 0.41),
    ("D-OPA", "Dressing Opale sur mesure (sous pente)", "Dressings", "mètre linéaire", 1150, 0.41),
    ("D-AME", "Aménagement intérieur (tiroirs, penderie)", "Dressings", "module", 280, 0.42),
    ("T-VAU", "Table Vauban, chêne massif, 200 x 95 cm", "Tables", "table", 1850, 0.45),
    ("T-CIT", "Table Citadelle, ronde, noyer, Ø 120 cm", "Tables", "table", 1450, 0.45),
    ("T-MAR", "Table basse Marquette, chêne, 110 x 60 cm", "Tables", "table", 520, 0.46),
    ("T-ALL", "Allonge supplémentaire 50 cm (Vauban)", "Tables", "allonge", 240, 0.44),
]
ITEM_ROWS = [(i, n, l, u, p, round(p * (1 - m))) for i, n, l, u, p, m in ITEMS]

# Taux horaires € HT : (id, label, billed, direct cost)
HOURLY = [
    ("H-EBE", "Heure ébéniste (atelier)", 62, 46),
    ("H-FIN", "Heure finition (atelier)", 54, 42),
    ("H-POS", "Heure pose chez le client", 70, 52),
]

# Chiffre d'affaires 2026 par gamme et par mois (janvier à décembre, décembre = prévision)
MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"]
REVENUE = {
    "Cuisines": [31000, 33000, 38000, 40000, 39000, 42000, 40000, 30000, 48000, 45000, 44000, 36000],
    "Dressings": [19000, 20000, 24000, 25000, 24000, 26000, 25000, 19000, 30000, 28000, 27000, 22000],
    "Tables": [9500, 10000, 12000, 13000, 13500, 14000, 14000, 10000, 17000, 16000, 18000, 20000],
    "Réparations": [4000, 4200, 4500, 4600, 4400, 4800, 5000, 4000, 6000, 5000, 5200, 4000],
}
MARGIN = {"Cuisines": 0.376, "Dressings": 0.406, "Tables": 0.446, "Réparations": 0.272}
COST = {k: [round(v * (1 - MARGIN[k])) for v in vals] for k, vals in REVENUE.items()}
REV2025_Q3 = 223400  # T3 2025, tous produits : donne +11 % en 2026

def quarter(q, line=None):
    idx = range(3 * q, 3 * q + 3)
    lines = [line] if line else list(REVENUE)
    return sum(REVENUE[l][i] for l in lines for i in idx), sum(COST[l][i] for l in lines for i in idx)

Q3_REV, Q3_COST = quarter(2)
Q3_MARGIN = (Q3_REV - Q3_COST) / Q3_REV
Q3_GROWTH = Q3_REV / REV2025_Q3 - 1
HOTEL_SHARE = [0.19, 0.20, 0.21, 0.22, 0.20, 0.21, 0.24, 0.24, 0.24, 0.23, 0.23, 0.25]
assert round(Q3_MARGIN * 100) == 39 and round(Q3_GROWTH * 100) == 11, (Q3_MARGIN, Q3_GROWTH)

PEOPLE = [
    ("Marc Morel", "Directeur"), ("Nadia Lefèvre", "Responsable exploitation et informatique"), ("Claire Petit", "Responsable comptabilité"),
    ("Sophie Durand", "Comptable"), ("Léo Martin", "Stagiaire commercial"), ("Julien Roux", "Chef d'atelier, ébéniste"),
    ("Amine Bensaïd", "Ébéniste"), ("Camille Dubois", "Finisseuse"), ("Thomas Garnier", "Poseur"), ("Lucas Vidal", "Apprenti ébéniste"),
]

def eur(v): return f"{v:,.0f}".replace(",", " ") + " €"
def d(y, m, dd): return date(y, m, dd)

def fr_pct(v): return f"{v * 100:.1f}".replace(".", ",") + " %"
