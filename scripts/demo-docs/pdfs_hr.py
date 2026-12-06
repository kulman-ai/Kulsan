"""Internal company-wide documents: handbook, safety rules, onboarding, IT and data policy, expense policy."""
from data import SRC_LEAVE
from engine import NOTE, OL, P, SIGN, T, UL

COMMON = dict(location="public", visibility="company", author="nadia", department=None, kind="rule")

HANDBOOK = dict(
    COMMON, file="livret-accueil-salaries.pdf", title="Livret du salarié", short="Livret du salarié", category="hr",
    subtitle="Organisation du travail, congés, absences et règles de vie à l'atelier", ref="AM-RH-001", version="2026.1", date="9 janvier 2026",
    owner="Nadia Lefèvre, Responsable exploitation", audience="Tous les salariés, stagiaires et apprentis",
    sections=[
        ("Présentation de l'atelier", [
            P("Atelier Morel est un atelier d'ébénisterie de Lille qui fabrique des cuisines, des dressings et des tables en bois massif pour des particuliers et des clients professionnels, notamment des hôtels et des restaurants. L'équipe compte 10 personnes : la direction, la comptabilité, l'atelier et la pose."),
            T(["Fonction", "Personne", "À contacter pour"], [
                ["Directeur", "Marc Morel", "Décisions, remises, signatures, recrutement"],
                ["Exploitation et informatique", "Nadia Lefèvre", "Comptes, matériel, planning, congés"],
                ["Comptabilité", "Claire Petit, Sophie Durand", "Notes de frais, paie, factures"],
                ["Atelier", "Julien Roux (chef d'atelier), Amine Bensaïd, Camille Dubois, Lucas Vidal (apprenti)", "Fabrication, sécurité machines"],
                ["Pose", "Thomas Garnier", "Installations, camionnette"],
                ["Commercial", "Léo Martin (stagiaire)", "Showroom, relances de devis"],
            ], [2.2, 4.5, 4]),
        ]),
        ("Horaires et organisation", [
            UL(["Durée du travail : 35 heures par semaine.",
                "Atelier : du lundi au jeudi de 8 h à 12 h et de 13 h à 16 h 30, le vendredi de 8 h à 12 h.",
                "Bureaux et showroom : du lundi au vendredi, 9 h à 12 h 30 et 13 h 30 à 17 h 30.",
                "Une réunion de 15 minutes est proposée le lundi à 8 h pour partager les installations de la semaine."]),
            P("Les heures supplémentaires sont réalisées sur demande préalable de Marc Morel. Un plafond interne de 8 heures par personne et par semaine est à l'étude pour la haute saison avant Noël : la règle est en attente d'approbation dans KULSAN et n'est pas encore en vigueur."),
        ]),
        ("Congés payés", [
            P(f"Le salarié acquiert « 2,5 jours ouvrables » de congés par mois de travail, soit « 30 jours ouvrables (5 semaines) » par an. La durée maximale de congés pris en une fois est de « 24 jours ouvrables de congés consécutifs ». Le congé principal se prend « du 1er mai au 31 octobre ». Source : {SRC_LEAVE[0]} (consultée le {SRC_LEAVE[1]})."),
            UL(["Toute demande se fait au moins 3 semaines à l'avance dans le calendrier partagé.",
                "Pas plus de 2 personnes de l'atelier absentes en même temps.",
                "Fermeture annuelle de l'atelier : 2 semaines en août (dates fixées chaque année en mars).",
                "Les soldes de chacun sont suivis dans le tableau de suivi des congés et absences."]),
        ]),
        ("Absences, maladie et accident", [
            UL(["Maladie : prévenir Nadia Lefèvre avant 9 h le premier jour, envoyer l'arrêt de travail sous 48 heures.",
                "Accident du travail ou de trajet : prévenir Nadia le jour même ; la déclaration est faite par l'entreprise.",
                "Rendez-vous médicaux et absences exceptionnelles : demande préalable à Nadia."]),
        ]),
        ("Santé, sécurité et équipements", [
            P("Les règles de sécurité de l'atelier sont obligatoires pour tous, y compris les stagiaires et les visiteurs. Personne n'utilise la scie à format ou la toupie seul avant d'avoir une autorisation signée. Les stagiaires ne les utilisent jamais. Voir le document « Règles de sécurité atelier »."),
        ]),
        ("Frais, matériel et informatique", [
            P("Les notes de frais suivent la politique de notes de frais (justificatifs sous 30 jours, repas plafonnés à 20 € par personne). Les outils perdus sur chantier sont déclarés sous 48 heures à Sophie Durand. Les comptes informatiques et l'usage des outils sont décrits dans la politique informatique et données."),
            SIGN("Reçu à Lille, le ........ 2026", [("Le salarié", "Nom et signature"), ("Pour Atelier Morel", "Nadia Lefèvre")]),
        ]),
        ("Congés et absences : exemples", [
            T(["Situation", "Règle"], [
                ["Demande de 2 semaines en juillet", "Demande au moins 3 semaines avant, dans le calendrier partagé"],
                ["3e personne de l'atelier veut les mêmes dates", "Refus : 2 personnes de l'atelier au maximum en même temps"],
                ["Salarié souhaitant 4 semaines de suite en été", "Limite de 24 jours ouvrables consécutifs"],
                ["Fermeture annuelle d'août", "Comptée dans les congés de chacun, sauf stagiaire"],
            ], [5, 6]),
        ]),
        ("Rémunération et paie", [
            UL(["Le salaire est versé le dernier jour ouvré du mois, avec la fiche de paie remise par Claire Petit.",
                "Les notes de frais validées sont remboursées avec la paie du mois.",
                "Les heures supplémentaires approuvées sont payées ou récupérées, au choix décidé avec Marc Morel."]),
        ]),
    ])

SAFETY = dict(
    COMMON, file="regles-securite-atelier.pdf", title="Règles de sécurité de l'atelier", short="Règles de sécurité atelier", category="hr",
    subtitle="Machines, équipements de protection, produits et conduite à tenir", ref="AM-SEC-002", version="2026.2", date="16 janvier 2026",
    owner="Julien Roux, Chef d'atelier", audience="Tous les salariés, stagiaires, apprentis et visiteurs de l'atelier",
    sections=[
        ("Principes", [
            UL(["Aucune machine dangereuse n'est utilisée seul, sans autorisation signée.",
                "Les stagiaires n'utilisent jamais la scie à format ni la toupie.",
                "Tout danger ou presque-accident est signalé à Julien Roux le jour même.",
                "Le téléphone reste dans le casier pendant l'usage des machines."]),
        ]),
        ("Autorisations machines", [
            T(["Machine", "Autorisation signée", "Stagiaire", "Apprenti"], [
                ["Scie à format", "Obligatoire", "Interdit", "Sous surveillance de Julien Roux"],
                ["Toupie (toupie d'établi)", "Obligatoire", "Interdit", "Sous surveillance de Julien Roux"],
                ["Raboteuse et dégauchisseuse", "Obligatoire", "Interdit", "Sous surveillance"],
                ["Ponceuse à bande, défonceuse portative", "Obligatoire", "Sous surveillance", "Autorisé après formation"],
                ["Outillage à main et visseuse", "Non", "Autorisé", "Autorisé"],
            ], [3, 2.2, 2, 3]),
            P("L'autorisation est signée par Julien Roux et Marc Morel après une formation pratique, et renouvelée chaque année. La liste des personnes autorisées est affichée à l'entrée de l'atelier."),
        ]),
        ("Équipements de protection", [
            T(["Poste", "Protection obligatoire"], [
                ["Sciage, toupillage, rabotage", "Casque anti-bruit, lunettes, gants interdits près des lames, masque anti-poussière"],
                ["Ponçage", "Masque FFP2, lunettes, casque anti-bruit"],
                ["Finition et vernis", "Masque à cartouche, gants nitrile, lunettes, ventilation allumée"],
                ["Manutention et pose", "Chaussures de sécurité, gants de manutention"],
            ], [3, 7]),
        ]),
        ("Poussières, produits et incendie", [
            UL(["Aspiration allumée avant chaque machine ; sacs vidés tous les vendredis.",
                "Produits de finition stockés dans l'armoire ventilée ; chiffons imbibés d'huile jetés dans le bac métallique fermé, qui est vidé chaque soir.",
                "Extincteurs vérifiés une fois par an (dernière vérification : 6 mars 2026). Issues de secours dégagées en permanence.",
                "Interdiction de fumer dans l'atelier et dans la camionnette."]),
        ]),
        ("Secours et accidents", [
            OL(["Protéger la victime, couper la machine.",
                "Appeler le 15 ou le 112, puis Julien Roux.",
                "Secouristes de l'atelier : Julien Roux et Camille Dubois (formation à jour en 2026).",
                "Prévenir Nadia Lefèvre le jour même pour la déclaration d'accident du travail."]),
            NOTE("Un manquement répété à ces règles peut donner lieu à une sanction disciplinaire. Toute question relevant de la sécurité critique est validée par le Directeur et, si besoin, par un professionnel de la prévention."),
        ]),
    ])

ONBOARDING = dict(
    COMMON, file="checklist-integration.pdf", title="Checklist d'intégration d'un nouveau collaborateur", short="Checklist d'intégration", category="hr",
    subtitle="Du premier jour au premier trimestre", ref="AM-RH-004", version="2026.1", date="23 janvier 2026", owner="Nadia Lefèvre, Responsable exploitation",
    audience="Responsables, nouveaux arrivants", kind="method",
    sections=[
        ("Avant l'arrivée", [
            T(["Action", "Responsable", "Échéance"], [
                ["Préparer le contrat et le livret du salarié", "Claire Petit", "J-7"],
                ["Commander les équipements de protection à la taille", "Julien Roux", "J-7"],
                ["Réserver un poste et un casier", "Nadia Lefèvre", "J-3"],
                ["Prévenir l'équipe de l'arrivée", "Marc Morel", "J-3"],
            ], [5, 2.5, 1.5]),
        ]),
        ("Jour 1", [
            OL(["Accueil par Marc Morel et présentation de l'équipe.",
                "Tour de sécurité de l'atelier et remise des équipements de protection, avec les autorisations machines à signer (aucune autorisation pour un stagiaire sur la scie à format et la toupie).",
                "Création des comptes par Nadia Lefèvre : e-mail, messagerie instantanée et KULSAN, le jour même.",
                "Signature du livret du salarié, des règles de sécurité et de la politique informatique."]),
        ]),
        ("Première semaine", [
            UL(["Accompagnement d'un ébéniste (Julien Roux ou Amine Bensaïd) sur un chantier d'atelier.",
                "Visite du showroom et lecture du catalogue 2026 et du tarif 2026.",
                "Prise en main de la messagerie, du calendrier partagé (congés, camionnette) et de KULSAN.",
                "Point de fin de semaine avec Nadia Lefèvre : questions et ajustements."]),
        ]),
        ("Premier trimestre", [
            T(["Moment", "Objectif", "Avec qui"], [
                ["Jour 30", "Premiers gestes autonomes validés, bilan d'intégration", "Julien Roux ou Claire Petit"],
                ["Jour 60", "Formation aux machines autorisées, première autorisation signée si adapté au poste", "Julien Roux, Marc Morel"],
                ["Jour 90", "Entretien de fin de période d'intégration", "Marc Morel"],
            ], [1.5, 6, 3]),
            P("Pour les postes commerciaux et comptables, la formation porte sur la procédure de validation des devis, les CGV 2026 et la politique de notes de frais."),
        ]),
        ("Documents à signer et contacts", [
            T(["Document", "Signataire", "Quand"], [
                ["Livret du salarié", "Le salarié et Nadia Lefèvre", "Jour 1"],
                ["Règles de sécurité de l'atelier", "Le salarié et Julien Roux", "Jour 1"],
                ["Politique informatique et données", "Le salarié", "Jour 1"],
                ["Autorisation machine (si le poste le prévoit)", "Julien Roux et Marc Morel", "Après la formation"],
            ], [4, 3.5, 3]),
            P("Questions pendant les 3 premiers mois : Nadia Lefèvre pour l'organisation et l'informatique, Julien Roux pour l'atelier, Claire Petit pour la paie et les frais."),
        ]),
        ("Matériel et accès à remettre", [
            T(["Poste", "Matériel et accès"], [
                ["Atelier", "Équipements de protection, casier, accès à l'atelier, autorisations machines selon la formation"],
                ["Commercial et comptabilité", "Ordinateur, e-mail, messagerie, KULSAN avec les droits du rôle, accès au dossier partagé"],
                ["Pose", "Équipements de protection, accès à la camionnette via le calendrier partagé, carte carburant"],
            ], [3, 8]),
        ]),
    ])

IT_POLICY = dict(
    COMMON, file="politique-informatique-donnees.pdf", title="Politique informatique et données", short="Politique informatique et données", category="operations",
    subtitle="Comptes, mots de passe, sauvegardes, classement des fichiers et usage de KULSAN", ref="AM-IT-003", version="2026.1", date="30 janvier 2026",
    owner="Nadia Lefèvre, Responsable exploitation et informatique", audience="Tous les salariés",
    sections=[
        ("Comptes et accès", [
            UL(["Chaque collaborateur reçoit son e-mail, sa messagerie instantanée et son accès à KULSAN le jour 1.",
                "Les droits sont donnés selon le rôle : un stagiaire n'a pas les mêmes accès qu'un manager.",
                "Le compte est suspendu le jour du départ de la personne, par Nadia Lefèvre.",
                "Les comptes ne se partagent pas."]),
        ]),
        ("Mots de passe et sécurité", [
            UL(["Mot de passe d'au moins 12 caractères, différent pour chaque service.",
                "Les mots de passe d'administration sont stockés dans le gestionnaire de mots de passe de l'entreprise, jamais dans un document ni un message.",
                "Verrouiller l'écran à chaque absence. Signaler tout e-mail suspect à Nadia avant de cliquer.",
                "Aucun secret (mot de passe, clé) n'est saisi dans KULSAN ou dans un outil d'IA."]),
        ]),
        ("Sauvegardes", [
            T(["Donnée", "Fréquence", "Contrôle"], [
                ["Plans et devis", "Chaque nuit", "Test de restauration le premier lundi de chaque mois"],
                ["Comptabilité", "Chaque nuit", "Contrôle mensuel par Claire Petit"],
                ["Photos de chantier", "Chaque semaine", "Contrôle trimestriel"],
            ], [3, 2, 5]),
        ], dict(kind="method")),
        ("Classement des fichiers clients", [
            P("Les dossiers sont nommés ANNÉE-CLIENT-PROJET, par exemple 2026-DUPONT-CUISINE, avec les sous-dossiers Plans, Devis, Factures et Photos. Le modèle de contrat à utiliser est le modèle 2026 (v3)."),
            P("Les dossiers clients sont conservés 5 ans après la dernière facture, sauf obligation légale plus longue. Cette durée interne doit être confirmée par un conseil juridique avant tout usage contractuel."),
        ], dict(category="documents", kind="method")),
        ("Usage de KULSAN et des outils d'IA", [
            UL(["KULSAN sert à retrouver et partager les règles et connaissances de l'atelier.",
                "Chaque carte de connaissance a un auteur et une visibilité (entreprise, service ou privée).",
                "Ne jamais saisir de données personnelles de clients au-delà du contact professionnel.",
                "Une décision financière, juridique ou de sécurité critique est validée par un humain avant toute action.",
                "Incident ou perte de données : prévenir Nadia Lefèvre immédiatement."]),
        ]),
        ("Messagerie et calendrier partagé", [
            UL(["Chaque personne a une adresse e-mail professionnelle ; les messages professionnels n'utilisent jamais une adresse personnelle.",
                "Le calendrier partagé contient les congés, les poses, le showroom et la camionnette.",
                "Les pièces jointes de plus de 20 Mo passent par le dossier partagé."]),
        ]),
        ("Postes de travail et appareils", [
            UL(["Les ordinateurs sont fournis et configurés par Nadia Lefèvre : disque chiffré, mises à jour automatiques.",
                "Un appareil personnel ne se connecte pas aux données de l'entreprise sans accord de Nadia.",
                "Perte ou vol d'un appareil : prévenir Nadia Lefèvre immédiatement, le compte est suspendu."]),
        ]),
        ("Incidents et données personnelles", [
            P("Tout incident (e-mail suspect, perte de données, accès inhabituel) est signalé à Nadia Lefèvre sans attendre. Les données personnelles des clients se limitent à celles nécessaires à la commande et à la facturation. Une violation de données personnelles nécessite un avis juridique avant toute notification : la décision est validée par un expert humain."),
        ]),
    ])

EXPENSES = dict(
    COMMON, file="politique-notes-de-frais.pdf", title="Politique de notes de frais", short="Politique de notes de frais", category="finance",
    subtitle="Ce qui est remboursé, plafonds, justificatifs et circuit de validation", ref="AM-FIN-005", version="2026.1", date="6 février 2026",
    owner="Claire Petit, Responsable comptabilité", audience="Tous les salariés",
    sections=[
        ("Principes", [
            UL(["Seules les dépenses engagées pour l'activité de l'atelier sont remboursées.",
                "Chaque dépense a un justificatif détaillé (facture ou ticket), remis au plus tard 30 jours après la dépense.",
                "Aucune dépense personnelle ne passe par l'entreprise."]),
        ]),
        ("Plafonds et règles", [
            T(["Dépense", "Règle"], [
                ["Repas en déplacement ou sur chantier", "20 € par personne au maximum"],
                ["Carburant", "Remboursé seulement pour un déplacement professionnel, sur justificatif ; carte carburant pour la camionnette"],
                ["Hôtel et transport longue distance", "Accord préalable de Claire Petit"],
                ["Petit matériel et fournitures", "Jusqu'à 100 € : remboursement sur justificatif ; au-delà, bon de commande"],
                ["Dépense supérieure à 300 €", "Accord préalable de Marc Morel"],
                ["Cadeaux et invitations de clients", "Accord préalable de Marc Morel"],
            ], [4, 6]),
        ]),
        ("Circuit de validation et paiement", [
            OL(["Le salarié remplit la note de frais avec les justificatifs.",
                "Sophie Durand contrôle les pièces et la conformité aux plafonds.",
                "Claire Petit valide. Les factures fournisseurs de plus de 2 000 € sont validées par Claire avant paiement.",
                "Remboursement avec la paie du mois, si la note est remise au plus tard le dernier jour ouvré du mois ; la clôture comptable a lieu le 5."]),
        ], dict(kind="method")),
        ("Outils perdus et sinistres", [
            P("Un outil perdu ou volé sur chantier est déclaré sous 48 heures à Sophie Durand, avec la facture d'achat, pour la déclaration à l'assurance. Un accident de la camionnette est déclaré le jour même à Nadia Lefèvre."),
        ], dict(kind="workaround")),
        ("Exemples", [
            T(["Dépense", "Décision"], [
                ["Déjeuner de 2 personnes à 36 € sur un chantier", "Remboursé : 18 € par personne, sous le plafond de 20 €"],
                ["Déjeuner de 2 personnes à 50 € sur un chantier", "Remboursé à hauteur de 40 € ; l'excédent reste à la charge des personnes"],
                ["Plein d'essence de la voiture personnelle pour un rendez-vous client", "Remboursé : déplacement professionnel, avec ticket"],
                ["Plein d'essence pour un week-end", "Refusé : dépense personnelle"],
                ["Visseuse achetée 180 € pour un chantier", "Remboursée sur justificatif, au-dessus de 100 € : bon de commande préalable demandé"],
                ["Dépense de 450 € sans accord", "Refusée sans accord préalable de Marc Morel"],
            ], [5, 5]),
        ]),
        ("Avances, cartes et contrôle", [
            UL(["Une avance pour un déplacement est demandée à Claire Petit au moins 5 jours avant le départ.",
                "La carte carburant de la camionnette est conservée dans la boîte à gants ; les tickets sont remis à Sophie Durand.",
                "Chaque trimestre, Claire Petit contrôle un échantillon de notes de frais."]),
            P("Toute dépense non conforme est signalée au salarié, qui peut la justifier dans les 15 jours."),
        ]),
    ])

DOCS = [HANDBOOK, SAFETY, ONBOARDING, IT_POLICY, EXPENSES]
