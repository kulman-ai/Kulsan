"""Commercial documents: CGV, price list, catalogue, quote approval procedure, after-sales policy."""
from data import ADDRESS, HOURLY, ITEM_ROWS, SIREN, SRC_INVOICE, SRC_PAYMENT, SRC_VAT, eur
from engine import H2, NOTE, OL, P, SIGN, T, UL

COMMON = dict(location="public", visibility="company", author="nadia", department=None)

def price_rows(line):
    return [[i, n, u, eur(p)] for i, n, l, u, p, _ in ITEM_ROWS if l == line]

CGV = dict(
    COMMON, file="cgv-2026-v3.pdf", title="Conditions générales de vente 2026 (v3)", short="CGV 2026 v3", category="sales", kind="rule",
    subtitle="Ventes de meubles sur mesure, avec ou sans pose, aux particuliers et aux professionnels", ref="AM-CGV-2026", version="3.0",
    date="12 janvier 2026", owner="Marc Morel, Directeur", audience="Clients, équipe commerciale",
    sections=[
        ("Objet et champ d'application", [
            P(f"Les présentes conditions générales de vente (CGV) s'appliquent à toute commande de meubles, d'agencements et de prestations de pose passée auprès de la société Atelier Morel, atelier d'ébénisterie situé {ADDRESS} (SIREN {SIREN})."),
            P("Elles sont remises au client avec chaque devis. La signature du devis vaut acceptation sans réserve des CGV. Toute dérogation doit figurer par écrit sur le devis ou dans un accord-cadre signé par le Directeur (par exemple l'accord-cadre conclu avec un client hôtelier)."),
            NOTE("Version 3 (janvier 2026) : mise à jour de la TVA sur travaux de rénovation, des pénalités de retard et de l'indemnité forfaitaire de recouvrement. Toute modification de la clause de garantie doit être approuvée par Marc Morel."),
        ]),
        ("Devis, commande et acompte", [
            P("Le devis est gratuit et valable <b>30 jours</b> à compter de sa date d'émission, car le prix du bois évolue chaque mois. Passé ce délai, l'atelier peut le réviser."),
            T(["Étape", "Règle", "Responsable"], [
                ["Remise", "Remise maximale de 12 % sans accord du Directeur. Au-delà : approbation de Marc Morel avant envoi.", "Équipe commerciale"],
                ["Montant supérieur à 15 000 € HT", "Relecture du devis par Claire Petit avant envoi au client.", "Comptabilité"],
                ["Montant supérieur à 40 000 € HT", "Signature du devis par Marc Morel.", "Direction"],
                ["Acompte", "30 % du montant à la commande pour tout nouveau client, solde à la livraison.", "Comptabilité"],
            ], [2.2, 6, 2]),
            P("La commande n'est ferme qu'après retour du devis signé, réception de l'acompte et validation du plan 3D par le client. Une modification du plan après lancement de la production peut entraîner un supplément et un nouveau délai."),
        ]),
        ("Prix et TVA", [
            P("Les prix s'entendent en euros hors taxes, selon le tarif en vigueur à la date du devis (voir « Tarifs 2026 »). La TVA est ajoutée au taux applicable le jour de la facturation."),
            T(["Situation", "Taux de TVA", "Justificatif"], [
                ["Travaux d'amélioration, de transformation, d'aménagement ou d'entretien dans un logement achevé depuis plus de 2 ans (France métropolitaine), pose comprise", "10 %", "Attestation signée du client sur le devis ou la facture"],
                ["Travaux de rénovation énergétique éligibles", "5,5 %", "Attestation signée du client"],
                ["Local à usage autre que d'habitation, ou logement de moins de 2 ans", "20 %", "Aucun"],
                ["Fourniture de meubles sans pose", "20 %", "Aucun (en cas de doute, avis de Claire Petit)"],
            ], [6, 1.5, 3.5]),
            P(f"Pour bénéficier du taux de 10 %, le client doit « certifier sur le devis ou la facture » que les conditions sont remplies. L'atelier conserve 2 exemplaires de l'attestation « jusqu'au 31 décembre de la 5e année ». Source : {SRC_VAT[0]} (consultée le {SRC_VAT[1]})."),
        ], dict(category="finance")),
        ("Facturation", [
            P(f"Chaque facture comporte les mentions obligatoires rappelées par l'administration (source : {SRC_INVOICE[0]}, consultée le {SRC_INVOICE[1]}) :"),
            UL(["date d'émission et numéro unique, dans une séquence continue (exemple : 2026-118) ;",
                "date de la vente ou de la prestation ;",
                "identité du vendeur et de l'acheteur, SIREN, adresse ;",
                "désignation des produits et services, quantités, prix unitaire hors taxes ;",
                "« taux de TVA applicable », total hors taxes, total TTC ;",
                "date de paiement, taux des pénalités de retard et indemnité forfaitaire de 40 €."]),
            P("Le numéro de TVA de l'acheteur n'est pas exigé sur une facture d'un montant inférieur ou égal à 150 € HT. Les nouvelles mentions liées à la facturation électronique s'appliquent aux grandes entreprises dès le 1er septembre 2026 et aux PME comme Atelier Morel « à partir du 1er septembre 2027 » : la préparation est suivie par Nadia Lefèvre."),
        ], dict(category="finance")),
        ("Paiement et pénalités de retard", [
            P("Sauf accord écrit contraire, les factures sont payables à <b>30 jours fin de mois</b>. Les clients ayant un accord-cadre peuvent bénéficier d'un délai plus long, jamais supérieur à <b>45 jours</b>."),
            P(f"Rappel légal : « en principe, le délai de paiement est de 30 jours à partir de la réception de la marchandise », avec une dérogation possible « de 60 jours à compter de la date d'émission de la facture ». Les délais d'Atelier Morel restent dans ces limites (source : {SRC_PAYMENT[0]}, consultée le {SRC_PAYMENT[1]})."),
            T(["Retard de paiement", "Conséquence"], [
                ["Dès le lendemain de l'échéance", "Pénalités de retard égales à 3 fois le taux de l'intérêt légal, taux minimal prévu par la loi (« les pénalités de retard ne peuvent pas être inférieures à 3 fois le taux de l'intérêt légal »)."],
                ["Dès le premier jour de retard", "Indemnité forfaitaire de recouvrement de 40 €, due « une seule fois et non à chaque jour de retard »."],
                ["Jour +5, +15, +30", "Relance par e-mail, appel de la comptabilité, mise en demeure signée par Marc Morel."],
            ], [3, 8]),
        ], dict(category="finance")),
        ("Livraison, pose et déplacements", [
            P("Les délais indiqués sont donnés à titre indicatif. Le chêne massif est livré par notre fournisseur en 10 jours ouvrés (15 jours en août). La gamme standard est livrée en 6 semaines environ après réception de l'acompte et validation du plan."),
            UL(["Déplacement du poseur : 0,60 € par km à partir de l'atelier de Lille, gratuit dans un rayon de 15 km.",
                "La date de pose est confirmée 48 heures à l'avance. Le client libère l'accès et les réseaux (eau, électricité, évacuations).",
                "Réserves : à noter sur le bon de livraison, avec photos, le jour de la livraison."]),
        ], dict(category="operations")),
        ("Garantie", [
            P("L'atelier garantit la structure des meubles en bois massif pendant <b>10 ans</b>, et la quincaillerie et les finitions pendant <b>2 ans</b>, à compter de la date de livraison. Le détail de la prise en charge figure dans la politique SAV et garantie."),
            P("Sont exclus : l'usure normale, les dégâts des eaux, l'exposition prolongée au soleil, un entretien non conforme ou une modification du meuble par un tiers."),
        ]),
        ("Échantillons, données personnelles et litiges", [
            P("Trois échantillons de bois sont offerts par client, puis facturés 15 € pièce, déduits de la commande si elle est signée dans les 2 mois."),
            P("Les données du client sont utilisées pour la commande, la facturation et le service après-vente, et conservées selon la politique informatique et données. Le client dispose d'un droit d'accès, de rectification et d'effacement en écrivant à l'atelier."),
            P("Les CGV sont soumises au droit français. À défaut d'accord amiable ou de médiation, le tribunal compétent est celui de Lille pour les clients professionnels."),
            NOTE("Validation juridique : la rédaction définitive de ces CGV doit être relue par un juriste avant toute diffusion réelle."),
            SIGN("Fait à Lille, le 12 janvier 2026", [("Pour Atelier Morel", "Marc Morel, Directeur"), ("Le client", "Lu et approuvé, date et signature")]),
        ]),
    ])

PRICES = dict(
    COMMON, file="tarifs-2026.pdf", title="Tarifs 2026", short="Tarifs 2026", category="sales", kind="figure",
    subtitle="Prix publics hors taxes de la gamme standard et des prestations", ref="AM-TAR-2026", version="1.2", date="5 janvier 2026",
    owner="Marc Morel, Directeur", audience="Clients, équipe commerciale",
    sections=[
        ("Cuisines", [
            P("Prix hors taxes, fourniture et fabrication en atelier. La pose est facturée à part (voir « Prestations et taux horaires »). Gamme standard livrée en 6 semaines environ."),
            T(["Référence", "Désignation", "Unité", "Prix HT"], price_rows("Cuisines"), [1.2, 6, 2, 1.6]),
        ]),
        ("Dressings", [
            T(["Référence", "Désignation", "Unité", "Prix HT"], price_rows("Dressings"), [1.2, 6, 2, 1.6]),
            P("Le dressing sur mesure (Opale) est livré en 8 à 12 semaines selon le chantier. Un relevé de cotes sur place est nécessaire."),
        ]),
        ("Tables", [
            T(["Référence", "Désignation", "Unité", "Prix HT"], price_rows("Tables"), [1.2, 6, 2, 1.6]),
        ]),
        ("Prestations et taux horaires", [
            T(["Référence", "Prestation", "Prix HT"], [[i, n, f"{p} € / heure"] for i, n, p, _ in HOURLY] + [
                ["DEP", "Déplacement du poseur (au-delà de 15 km de Lille)", "0,60 € / km"],
                ["ECH", "Échantillon de bois (3 offerts par client, puis à l'unité)", "15 €"],
            ], [1.2, 6, 2.2]),
            NOTE("Le tarif horaire minimal facturable est de 54 € HT. Aucune prestation ne peut être vendue en dessous, quelle que soit la remise."),
        ]),
        ("Remises, TVA et conditions", [
            UL(["Remise maximale sans accord du Directeur : 12 %. Client hôtelier sous accord-cadre : 8 % sur toutes les commandes.",
                "Devis valable 30 jours. Acompte de 30 % pour un nouveau client.",
                "TVA : 10 % sur les travaux dans un logement de plus de 2 ans avec attestation du client, 5,5 % en rénovation énergétique, 20 % dans les autres cas (voir CGV 2026 v3).",
                "Paiement à 30 jours fin de mois, 45 jours maximum.",
                "Tarifs 2026 valables jusqu'au 31 décembre 2026. Une révision de 4 % est prévue en janvier 2027 pour la gamme standard."]),
        ]),
    ])

CATALOGUE = dict(
    COMMON, file="catalogue-produits-2026.pdf", title="Catalogue produits 2026", short="Catalogue produits 2026", category="sales", kind="figure",
    subtitle="Cuisines, dressings et tables en bois massif : fiches techniques", ref="AM-CAT-2026", version="2.0", date="5 janvier 2026",
    owner="Marc Morel, Directeur", audience="Clients, équipe commerciale, salons",
    sections=[
        ("Cuisines", [
            T(["Modèle", "Essence et façades", "Dimensions de référence", "Délai"], [
                ["Flandre (K-FLA)", "Chêne massif, façades à cadre", "3 m linéaires, profondeur 60 cm, hauteur 90 cm", "6 semaines (gamme standard)"],
                ["Beffroi (K-BEF)", "Noyer massif, façades planes", "3 m linéaires, profondeur 60 cm, hauteur 90 cm", "8 à 10 semaines"],
                ["Weppes (K-WEP)", "Médium laqué, 12 coloris", "3 m linéaires, profondeur 60 cm, hauteur 90 cm", "6 semaines (gamme standard)"],
                ["Îlot (K-ILT)", "Chêne massif, plateau 40 mm", "240 x 100 cm, hauteur 90 cm", "6 semaines"],
            ], [2, 3, 4, 2.4]),
            P("Les plans de travail en chêne reçoivent 3 couches d'huile dure, avec 24 heures entre deux couches. Toute cuisine commence par un relevé de cotes sur place, puis un plan 3D validé par le client."),
        ]),
        ("Dressings", [
            T(["Modèle", "Description", "Dimensions", "Délai"], [
                ["Lys (D-LYS)", "Caisson chêne, 2 portes coulissantes, 1 penderie, 3 tiroirs", "200 x 60 cm, hauteur 240 cm", "6 semaines"],
                ["Opale (D-OPA)", "Sur mesure sous pente ou en alcôve, façades au choix", "À la demande, au mètre linéaire", "8 à 12 semaines"],
                ["Aménagement (D-AME)", "Module intérieur : tiroir, penderie ou étagères", "Largeur 40 à 100 cm", "Avec le dressing"],
            ], [2, 5, 3, 2]),
        ]),
        ("Tables", [
            T(["Modèle", "Description", "Dimensions", "Poids"], [
                ["Vauban (T-VAU)", "Chêne massif, 1 allonge possible de 50 cm (T-ALL)", "200 x 95 cm, hauteur 75 cm", "environ 48 kg"],
                ["Citadelle (T-CIT)", "Noyer massif, pied central", "Ø 120 cm, hauteur 75 cm", "environ 36 kg"],
                ["Marquette (T-MAR)", "Table basse chêne, plateau 30 mm", "110 x 60 cm, hauteur 40 cm", "environ 18 kg"],
            ], [2, 5, 3, 2]),
        ]),
        ("Finitions", [
            T(["Finition", "Usage", "Application"], [
                ["Naturel huilé", "Chêne, tables et plans de travail", "Huile dure, 3 couches"],
                ["Blanchi", "Chêne, meubles d'intérieur", "Vernis aqueux mat, 2 couches"],
                ["Fumé", "Chêne et noyer, meubles d'intérieur", "Vernis aqueux mat, 2 couches"],
            ], [2.5, 4, 4]),
            P("Trois échantillons sont offerts par client, puis facturés 15 € pièce. Le showroom de Lille présente les 3 finitions du chêne."),
        ]),
        ("Options, entretien et commande", [
            H2("Options"),
            UL(["Poignées en bois tourné (chêne ou noyer), poignées métal noir ou laiton.",
                "Éclairage LED sous meuble, prises intégrées dans le plan de travail.",
                "Tiroirs à l'anglaise, coulisses à fermeture amortie, rangements d'angle.",
                "Les options sont chiffrées sur devis : elles ne figurent pas dans le tarif 2026."]),
            H2("Entretien"),
            P("Les surfaces vernies se nettoient à l'éponge humide, sans produit abrasif. Les plans de travail huilés reçoivent une huile d'entretien une à deux fois par an. Les taches d'eau se traitent immédiatement."),
            H2("Comment commander"),
            OL(["Visite du showroom de Lille ou prise de rendez-vous, avec échantillons (3 offerts).",
                "Relevé de cotes sur place, puis plan 3D validé par le client.",
                "Devis valable 30 jours, signé avec l'acompte de 30 % pour un nouveau client.",
                "Fabrication en atelier, puis pose confirmée 48 heures à l'avance.",
                "Garantie de 10 ans sur la structure en bois massif et de 2 ans sur la quincaillerie et les finitions."]),
        ]),
        ("Clients professionnels", [
            P("Les hôtels, restaurants et cabinets peuvent commander des séries : tables Vauban pour les salles de restaurant, dressings Opale pour les chambres, comptoirs sur mesure. Les conditions particulières d'un grand compte sont fixées par un accord-cadre signé par le Directeur ; l'équipe commerciale ne les négocie pas."),
            P("Pour un projet de plus de 15 000 € HT, le devis est relu par la comptabilité avant envoi, ce qui ajoute 2 jours ouvrés au délai."),
        ]),
    ])

APPROVAL = dict(
    COMMON, file="procedure-validation-devis.pdf", title="Procédure de validation des devis", short="Procédure de validation des devis", category="sales", kind="method",
    subtitle="Qui relit, qui signe, dans quels délais", ref="AM-PRO-007", version="2.1", date="20 février 2026", owner="Claire Petit, Responsable comptabilité",
    audience="Équipe commerciale, comptabilité, direction",
    sections=[
        ("Objet", [P("Cette procédure fixe le circuit de validation d'un devis avant son envoi au client. Elle s'applique à tous les devis, quel que soit le produit, et complète les CGV 2026 v3 et le tarif 2026.")]),
        ("Seuils de validation", [
            T(["Situation", "Validation requise", "Délai de réponse"], [
                ["Remise jusqu'à 12 %", "Aucune validation supplémentaire", "Immédiat"],
                ["Remise supérieure à 12 %", "Accord de Marc Morel", "2 jours ouvrés"],
                ["Montant supérieur à 15 000 € HT", "Relecture de Claire Petit avant envoi", "2 jours ouvrés"],
                ["Montant supérieur à 40 000 € HT", "Signature de Marc Morel", "3 jours ouvrés"],
                ["Taux horaire inférieur à 54 €", "Interdit, quelle que soit la remise", "Sans objet"],
                ["Modification de la clause de garantie", "Accord de Marc Morel", "3 jours ouvrés"],
            ], [4, 4, 2]),
        ]),
        ("Étapes du circuit", [
            OL(["Relevé de cotes sur place puis plan 3D.",
                "Rédaction du devis avec le modèle 2026 (v3), validité de 30 jours.",
                "Contrôle du taux de TVA : 10 % avec attestation signée du client si le logement a plus de 2 ans, sinon 20 %.",
                "Vérification de la remise, de la marge et du taux horaire par rapport aux règles actives dans KULSAN.",
                "Validation selon les seuils ci-dessus, puis envoi au client.",
                "Relance commerciale 2 jours après le showroom, devis envoyé sous 5 jours, dernière relance au jour 15."]),
            NOTE("Les règles chiffrées (remise maximale, acompte, seuils) sont celles approuvées dans le Harness de KULSAN. En cas d'écart avec ce document, la règle active du Harness fait foi."),
        ]),
        ("Acompte, conditions et traçabilité", [
            UL(["Nouveau client : acompte de 30 % à la commande, solde à la livraison.",
                "Paiement à 30 jours fin de mois, 45 jours au maximum, y compris pour un accord-cadre.",
                "L'attestation de TVA à 10 % est conservée en 2 exemplaires jusqu'au 31 décembre de la 5e année.",
                "Le dossier est classé selon la règle ANNÉE-CLIENT-PROJET (exemple : 2026-DUPONT-CUISINE), avec les sous-dossiers Plans, Devis, Factures, Photos."]),
            SIGN("Approuvé à Lille, le 20 février 2026", [("Responsable comptabilité", "Claire Petit"), ("Directeur", "Marc Morel")]),
        ]),
        ("Exemples chiffrés", [
            T(["Cas", "Validation", "Pourquoi"], [
                ["Cuisine Flandre à 9 800 € HT, remise de 5 %", "Aucune", "Remise sous 12 %, montant sous 15 000 €"],
                ["Cuisine et îlot à 18 500 € HT, remise de 10 %", "Claire Petit avant envoi", "Montant supérieur à 15 000 € HT"],
                ["Restaurant : 14 tables Vauban, 31 000 € HT", "Claire Petit avant envoi", "Montant supérieur à 15 000 € HT, inférieur à 40 000 €"],
                ["Projet de chambres à 44 000 € HT", "Claire Petit puis signature de Marc Morel", "Montant supérieur à 40 000 € HT"],
                ["Dressing à 8 000 € HT, remise de 15 %", "Accord de Marc Morel", "Remise supérieure à 12 %"],
            ], [4, 3, 4]),
        ]),
        ("Rôles et responsabilités", [
            T(["Rôle", "Responsabilité"], [
                ["Équipe commerciale (Léo Martin, Marc Morel)", "Préparer le devis, appliquer le tarif, vérifier la TVA, expliquer les CGV au client"],
                ["Claire Petit", "Relire les devis de plus de 15 000 € HT, contrôler la marge et le taux horaire, suivre l'acompte"],
                ["Sophie Durand", "Enregistrer la commande, émettre l'acompte et suivre les encaissements"],
                ["Marc Morel", "Accorder les remises supérieures à 12 %, signer au-dessus de 40 000 € HT, approuver toute modification de la garantie"],
                ["Nadia Lefèvre", "Tenir à jour les règles dans KULSAN et le modèle de devis 2026 (v3)"],
            ], [4, 7]),
        ]),
        ("Cas particuliers", [
            UL(["Client hôtelier sous accord-cadre : remise de 8 % sur toutes les commandes, paiement à 45 jours, contact uniquement par Marc Morel.",
                "Devis périmé (plus de 30 jours) : le devis est refait au tarif du jour, sans validation supplémentaire si le montant et la remise restent dans les seuils.",
                "Modification du plan après acceptation : avenant au devis, mêmes seuils de validation sur le montant total.",
                "Réparation de moins de 300 € : approuvée par Claire Petit, sans passer par le Directeur (voir politique SAV et garantie).",
                "Commande urgente : le délai de la gamme standard (6 semaines) ne se raccourcit pas sans l'accord du chef d'atelier."]),
        ]),
        ("Contrôle et indicateurs", [
            T(["Indicateur", "Objectif", "Suivi"], [
                ["Délai d'envoi d'un devis après la visite", "5 jours au maximum", "Hebdomadaire"],
                ["Devis de plus de 15 000 € relus avant envoi", "100 %", "Mensuel, Claire Petit"],
                ["Remises supérieures à 12 % sans accord", "0", "Mensuel, Claire Petit"],
                ["Devis envoyés avec attestation de TVA à 10 % quand elle s'applique", "100 %", "Trimestriel, Nadia Lefèvre"],
            ], [5, 3, 3]),
        ]),
    ])

WARRANTY = dict(
    COMMON, file="politique-sav-garantie.pdf", title="Politique SAV et garantie", short="Politique SAV et garantie", category="operations", kind="rule",
    subtitle="Prise en charge des défauts après livraison", ref="AM-SAV-2026", version="1.4", date="2 mars 2026", owner="Nadia Lefèvre, Responsable exploitation",
    audience="Toute l'équipe, clients",
    sections=[
        ("Garanties", [
            T(["Élément", "Durée", "Point de départ"], [
                ["Structure des meubles en bois massif", "10 ans", "Date de livraison"],
                ["Quincaillerie (charnières, coulisses, poignées)", "2 ans", "Date de livraison"],
                ["Finitions (huile, vernis, laque)", "2 ans", "Date de livraison"],
                ["Prestation de pose", "2 ans", "Date de fin de chantier"],
            ], [5, 1.5, 3]),
            P("Toute modification de la clause de garantie du modèle de contrat nécessite l'accord de Marc Morel."),
        ], dict(category="sales", kind="figure")),
        ("Procédure en cas de défaut", [
            OL(["Le client signale le défaut par téléphone ou e-mail, avec photos.",
                "Le collaborateur photographie le défaut et ouvre un ticket dans la feuille SAV.",
                "Une visite est proposée sous 5 jours ouvrés.",
                "Le chef d'atelier évalue la cause : défaut de fabrication ou de pose, ou cause extérieure.",
                "Réparation planifiée dans le planning de production, puis fermeture du ticket avec photos."]),
        ], dict(kind="workaround")),
        ("Qui approuve quoi", [
            T(["Coût de la réparation", "Approbation"], [
                ["Jusqu'à 300 € HT", "Claire Petit, sans passer par le Directeur"],
                ["Au-delà de 300 € HT", "Marc Morel"],
                ["Geste commercial (avoir)", "Marc Morel, avoir émis par la comptabilité"],
            ], [3, 6]),
            P("Les réparations sous garantie sont gratuites. Hors garantie, elles sont facturées au tarif horaire en vigueur (62 € l'heure d'atelier, 54 € l'heure de finition, 70 € l'heure de pose, déplacement en sus au-delà de 15 km)."),
        ]),
        ("Exclusions et conseils d'entretien", [
            UL(["Exclus : usure normale, dégâts des eaux, exposition solaire prolongée, entretien non conforme, modification par un tiers.",
                "Meubles vernis : nettoyage à l'éponge humide, sans produit abrasif.",
                "Plans de travail huilés : huile d'entretien 1 à 2 fois par an."]),
            P("Un meuble réparé conserve la garantie d'origine. Un défaut non pris en charge est expliqué au client par écrit."),
        ]),
        ("Exemples de cas", [
            T(["Situation", "Décision"], [
                ["Charnière qui se détache 14 mois après la livraison", "Garantie quincaillerie (2 ans) : remplacement gratuit"],
                ["Fissure d'un plateau en chêne massif 4 ans après la livraison", "Garantie structure (10 ans) : expertise par le chef d'atelier, réparation ou remplacement gratuit si le défaut vient de la fabrication"],
                ["Vernis qui s'écaille après un nettoyage à l'acétone", "Hors garantie (entretien non conforme) : devis de réparation"],
                ["Dégât des eaux sous un évier", "Exclu : conseil au client de contacter son assurance"],
                ["Défaut constaté le jour de la livraison", "Réserve sur le bon de livraison, visite sous 5 jours ouvrés"],
            ], [5, 6]),
        ]),
        ("Délais de traitement", [
            T(["Étape", "Délai maximal"], [
                ["Accusé de réception du signalement", "1 jour ouvré"],
                ["Proposition de visite", "5 jours ouvrés"],
                ["Décision de prise en charge", "2 jours ouvrés après la visite"],
                ["Réparation planifiée", "Sous 15 jours ouvrés, selon la charge de l'atelier"],
            ], [6, 4]),
            P("Si le délai ne peut pas être tenu, Nadia Lefèvre prévient le client et propose une nouvelle date."),
        ]),
        ("Contact et suivi", [
            P("Le client contacte l'atelier par téléphone ou par e-mail. Chaque signalement est enregistré dans la feuille SAV, avec la date, la photo, la décision et le coût. Un point mensuel entre Nadia Lefèvre et Claire Petit passe en revue les tickets ouverts et le coût du SAV."),
        ]),
    ])

DOCS = [CGV, PRICES, CATALOGUE, APPROVAL, WARRANTY]
