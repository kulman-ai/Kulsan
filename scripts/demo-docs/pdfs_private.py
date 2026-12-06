"""Department-only PDFs: supplier contract, hotel framework agreement, Q3 2026 management minutes."""
from data import HOTEL_SHARE, Q3_COST, Q3_GROWTH, Q3_MARGIN, Q3_REV, REV2025_Q3, SIREN, eur, fr_pct
from engine import NOTE, OL, P, SIGN, T, UL

SUPPLIER = dict(
    file="contrat-fournisseur-vasseur.pdf", title="Contrat d'approvisionnement en bois : Scierie Vasseur", short="Contrat fournisseur Scierie Vasseur",
    subtitle="Contrat de fourniture de bois massif pour l'atelier de Lille", ref="AM-CTR-2026-01", version="1.0", date="2 février 2026",
    owner="Claire Petit, Responsable comptabilité", audience="Comptabilité, direction (diffusion restreinte)", location="private", visibility="department",
    author="claire", department="Accounting", category="finance", kind="rule",
    sections=[
        ("Parties", [
            T(["Partie", "Identité"], [
                ["Acheteur", f"Atelier Morel, 12 rue des Charpentiers, 59000 Lille, SIREN {SIREN}, représentée par Marc Morel, Directeur"],
                ["Fournisseur", "Scierie Vasseur (société fictive), route de la Forêt, 59190 Hazebrouck, représentée par son gérant"],
            ], [2, 8]),
        ]),
        ("Objet et durée", [
            P("Le fournisseur livre à l'acheteur du bois massif de chêne, de frêne et de noyer, scié et séché, selon les commandes passées par l'acheteur. Le contrat est conclu pour 24 mois, du 1er février 2026 au 31 janvier 2028, puis reconduit tacitement par périodes d'un an."),
            P("Chacune des parties peut résilier à l'échéance avec un préavis de 3 mois, par lettre recommandée. Une résiliation anticipée est possible en cas de manquement grave, après mise en demeure restée sans effet pendant 30 jours."),
        ]),
        ("Prix", [
            T(["Essence et qualité", "Épaisseur", "Prix HT par m³"], [
                ["Chêne 1er choix", "27 mm", "1 480 €"], ["Chêne 2e choix", "27 mm", "1 190 €"], ["Chêne 1er choix", "40 mm", "1 560 €"],
                ["Noyer 1er choix", "27 mm", "2 650 €"], ["Frêne 1er choix", "27 mm", "1 320 €"],
            ], [4, 2, 2.5]),
            P("Les prix sont ceux du 1er février 2026. Ils sont révisés chaque 1er janvier, avec une hausse maximale de 4 % par an sauf accord exprès de l'acheteur. Remise de volume de 3 % au-delà de 40 m³ commandés par an."),
        ], dict(kind="figure")),
        ("Commandes et livraison", [
            UL(["Délai de livraison du chêne massif : 10 jours ouvrés, 15 jours ouvrés en août.",
                "Commande passée avant le jeudi à 12 h pour un débit prévu la semaine suivante.",
                "Livraison franco à l'atelier de Lille pour toute commande supérieure à 1 500 € HT ; en dessous, 60 € de transport.",
                "Bordereau de livraison indiquant essence, qualité, épaisseur, volume et numéro de lot."]),
        ], dict(category="operations", kind="figure")),
        ("Qualité et réclamations", [
            P("L'acheteur contrôle la livraison à réception. Toute non-conformité (humidité au-dessus de 12 %, gauchissement, qualité inférieure) est signalée sous 48 heures avec photos. Le fournisseur remplace ou crédite la marchandise non conforme sous 10 jours ouvrés."),
        ], dict(category="operations")),
        ("Paiement", [
            P("Les factures sont payables à 45 jours à compter de la date de facture, par virement. Elles sont contrôlées par Sophie Durand avec la commande et le bordereau, puis validées par Claire Petit lorsqu'elles dépassent 2 000 € HT. En cas de retard, les pénalités sont égales à 3 fois le taux de l'intérêt légal et l'indemnité forfaitaire de recouvrement est de 40 €."),
        ]),
        ("Signatures", [
            NOTE("Document de démonstration. Un contrat réel doit être relu par un juriste avant signature."),
            SIGN("Fait à Lille, le 2 février 2026, en 2 exemplaires", [("Pour Atelier Morel", "Marc Morel, Directeur"), ("Pour la Scierie Vasseur", "Le gérant")]),
        ]),
    ])

FRAMEWORK = dict(
    file="accord-cadre-hotel-des-flandres.pdf", title="Accord-cadre : Hôtel des Flandres", short="Accord-cadre Hôtel des Flandres",
    subtitle="Fourniture et agencement de mobilier pour l'hôtel et son restaurant", ref="AM-ACC-2026-01", version="1.0", date="9 janvier 2026",
    owner="Marc Morel, Directeur", audience="Direction (contact client exclusivement par Marc Morel)", location="private", visibility="department",
    author="marc", department="Management", category="sales", kind="rule",
    sections=[
        ("Parties et objet", [
            P("L'Hôtel des Flandres (client fictif, Lille) confie à Atelier Morel la fabrication et la pose de mobilier sur mesure pour ses chambres, son bar et son restaurant, selon les commandes émises pendant la durée de l'accord. Le seul interlocuteur de l'hôtel est Marc Morel : aucun autre collaborateur ne négocie ni ne modifie les termes."),
        ]),
        ("Durée", [
            P("L'accord prend effet le 1er janvier 2026 et court jusqu'au 30 juin 2027. Les conditions de renouvellement sont discutées à partir du 1er janvier 2027, à l'initiative de Marc Morel. Sans accord écrit, l'accord prend fin à son terme."),
        ]),
        ("Remise et prix", [
            T(["Élément", "Condition"], [
                ["Remise", "8 % sur toutes les commandes, appliquée au tarif de la date du devis"],
                ["Prix gelés", "Les prix de l'accord ne suivent pas la révision tarifaire de janvier 2027 avant le renouvellement"],
                ["Taux horaire", "Jamais inférieur à 54 € HT, même avec la remise"],
                ["TVA", "Applicable au jour de la facture : 10 % en rénovation avec attestation du client si le bâtiment est un logement de plus de 2 ans, 20 % pour un établissement professionnel"],
            ], [2.5, 7]),
        ], dict(kind="figure")),
        ("Paiement", [
            UL(["Paiement à 45 jours à compter de la date d'émission de la facture, par virement.",
                "Acompte de 30 % pour toute commande de plus de 15 000 € HT.",
                "Retard : pénalités égales à 3 fois le taux de l'intérêt légal et indemnité forfaitaire de recouvrement de 40 €, selon les CGV 2026 v3.",
                "Plafond d'encours accordé à l'hôtel : 40 000 € HT."]),
        ], dict(category="finance")),
        ("Programme 2026 et délais", [
            T(["Projet", "Période", "Montant estimé HT"], [
                ["12 chambres : têtes de lit et dressings", "Février à avril 2026", "42 000 €"],
                ["Bar : comptoir et étagères", "Juin 2026", "16 500 €"],
                ["Restaurant : 14 tables Vauban et banquettes", "Septembre 2026", "31 000 €"],
            ], [5, 3, 2.5]),
            P("Les chantiers se font de préférence hors haute saison. Une commande de plus de 40 000 € HT est signée par Marc Morel. Délai type : 6 semaines pour la gamme standard, 8 à 12 semaines sur mesure."),
        ], dict(category="operations")),
        ("Garantie et signatures", [
            P("Les garanties standard s'appliquent : 10 ans sur la structure du mobilier en bois massif, 2 ans sur la quincaillerie et les finitions."),
            SIGN("Fait à Lille, le 9 janvier 2026", [("Pour Atelier Morel", "Marc Morel, Directeur"), ("Pour l'Hôtel des Flandres", "La direction de l'hôtel")]),
        ]),
    ])

hotel_q3 = round(Q3_REV * 0.24)
MINUTES = dict(
    file="compte-rendu-direction-t3-2026.pdf", title="Compte rendu de la réunion de direction du T3 2026", short="Compte rendu direction T3 2026",
    subtitle="Réunion trimestrielle du 8 octobre 2026", ref="AM-CR-2026-T3", version="1.0", date="9 octobre 2026", owner="Marc Morel, Directeur",
    audience="Direction (diffusion restreinte)", location="private", visibility="department", author="marc", department="Management", category="management", kind="figure",
    sections=[
        ("Participants et ordre du jour", [
            P("Réunion tenue le 8 octobre 2026 à Lille, de 9 h à 11 h 30. Présents : Marc Morel (Directeur), Nadia Lefèvre, Claire Petit, Julien Roux (chef d'atelier)."),
            OL(["Résultats du T3 2026", "Trésorerie", "Atelier et production", "Segment hôtellerie-restauration", "Recrutement et organisation", "Décisions et actions"]),
        ]),
        ("Résultats du T3 2026", [
            T(["Indicateur", "T3 2026", "Commentaire"], [
                ["Chiffre d'affaires", f"{eur(Q3_REV)}", f"+11 % par rapport au T3 2025 ({eur(REV2025_Q3)})"],
                ["Marge brute", f"{fr_pct(Q3_MARGIN)}", f"Marge de {eur(Q3_REV - Q3_COST)} ; hausse du prix du chêne absorbée à moitié"],
                ["Part de l'hôtellerie-restauration", "24 %", f"Environ {eur(hotel_q3)} de chiffre d'affaires"],
                ["Trésorerie", "3,5 mois", "Charges fixes couvertes, aucun découvert utilisé"],
            ], [3, 2.5, 5]),
            P("Le détail par gamme et par mois figure dans le classeur « Ventes et marges 2026 ». Les cuisines restent la première gamme (environ 48 % du chiffre d'affaires du trimestre)."),
        ]),
        ("Trésorerie", [
            P("Claire Petit présente la prévision glissante sur 13 semaines : la trésorerie couvre 3,5 mois de charges. Le point de vigilance est le retard de paiement de quelques clients particuliers : la relance à +5, +15 et +30 jours est maintenue, la mise en demeure restant signée par Marc Morel."),
        ]),
        ("Atelier et production", [
            UL(["Charge d'atelier élevée de septembre à décembre ; le planning est suivi chaque semaine par Nadia Lefèvre.",
                "Fermeture de l'atelier en août respectée : 2 semaines, avec un délai chêne de 15 jours ouvrés chez le fournisseur.",
                "Une demande de plafond d'heures supplémentaires à 8 heures par semaine est déposée dans KULSAN : en attente d'approbation, pas encore en vigueur."]),
        ], dict(category="operations", kind="method")),
        ("Segment hôtellerie-restauration", [
            P("L'accord-cadre avec l'Hôtel des Flandres (remise de 8 %, paiement à 45 jours) est maintenu jusqu'au 30 juin 2027. Une demande d'alignement des clients hôteliers sur une remise de 10 % a été examinée : retour demandé, car la remise signée reste de 8 % ; la proposition doit être justifiée avant décision."),
        ], dict(category="sales")),
        ("Recrutement et organisation", [
            UL(["Un ébéniste est recruté en mars 2027 et un apprenti en septembre 2027 : 2 personnes au maximum.",
                "Le livret du salarié et la checklist d'intégration sont utilisés pour toute arrivée.",
                "Une réunion de 15 minutes chaque lundi à 8 h est testée pour éviter les doubles réservations de la camionnette."]),
        ], dict(category="hr", kind="rule")),
        ("Décisions et actions", [
            T(["Décision ou action", "Responsable", "Échéance"], [
                ["Hausse de 4 % des tarifs standard au 1er janvier 2027, tarifs hôteliers inchangés jusqu'au renouvellement", "Marc Morel", "Décision prise"],
                ["Offre d'emploi ébéniste (embauche mars 2027)", "Nadia Lefèvre", "15 décembre 2026"],
                ["Prévision de trésorerie à 13 semaines : mise à jour chaque vendredi", "Claire Petit", "Hebdomadaire"],
                ["Réponse sur la remise hôtelière : justification à fournir", "Claire Petit", "30 octobre 2026"],
                ["Préparation de la facturation électronique (PME : 1er septembre 2027)", "Nadia Lefèvre", "30 juin 2027"],
            ], [6, 2.2, 2.3]),
            SIGN("Compte rendu établi à Lille, le 9 octobre 2026", [("Directeur", "Marc Morel"), ("Rédaction", "Nadia Lefèvre")]),
        ], dict(kind="rule")),
    ])

DOCS = [SUPPLIER, FRAMEWORK, MINUTES]
