<div align="center">

<img src="docs/readme/banner.svg" alt="KULSAN : la mémoire de votre entreprise, au service de chaque salarié" width="100%" />

<br />

KULSAN transforme les usages d'IA dispersés de vos équipes en une mémoire commune et des règles validées,<br />
que tous les assistants de l'entreprise respectent.

[**Voir la démo**](https://dev.kulman.kubinote.fr) · [Lancer en local](#lancer-en-local)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle-4169E1?logo=postgresql&logoColor=white)
![Claude](https://img.shields.io/badge/LLM-Claude-D97757?logo=anthropic&logoColor=white)
![Odoo](https://img.shields.io/badge/ERP-Odoo-714B67?logo=odoo&logoColor=white)

</div>

---

## Le problème

En France, 2 salariés sur 3 utilisent déjà l'IA générative, mais seulement 32 % utilisent systématiquement des outils homologués par leur entreprise ([Ipsos pour Greenworking, juin 2025](https://www.ipsos.com/fr-fr/node/1049801)).

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#CD8032", "titleColor": "#7A4A1C"}}}}%%
xychart-beta
    title "Salariés en France (%)"
    x-axis ["Utilisent l'IA", "Outils homologués"]
    y-axis "Part des salariés (%)" 0 --> 100
    bar [67, 32]
```

Chacun travaille dans son coin. Le stagiaire qui part emporte son outil, la comptable garde sa méthode pour elle, et le dirigeant ne voit rien de ce que l'IA produit dans son entreprise.

## La solution

KULSAN donne à l'entreprise un seul assistant, **My Kulsan**, branché sur ce qu'elle sait vraiment : ses fiches validées, ses documents, ses règles et son ERP. Chaque réponse cite ses sources, et chaque bonne pratique trouvée dans une conversation peut devenir une connaissance partagée.

| | |
|---|---|
| **Un agent, pas un simple chat** | My Kulsan choisit ses outils : il cherche dans la mémoire, lit Odoo, applique les règles, calcule et dessine des graphiques. |
| **Une mémoire validée** | L'IA propose une fiche, une personne la valide. Chaque fiche garde son auteur, sa source, sa date et sa visibilité. |
| **Des règles versionnées** | Les règles de l'entreprise sont proposées, approuvées, historisées. Changer une règle ne demande aucune ligne de code. |
| **Des droits par rôle** | Admin, direction, manager, salarié, stagiaire : chacun ne voit que les documents et fiches de son service. |
| **Des réponses traçables** | Entre la question et la réponse, le chat montre ce que l'agent a fait : agents appelés, documents lus, règles appliquées. |

## Ce qu'on peut lui demander

> « Fais un graphique de nos clients par chiffre d'affaires. »

L'agent lit les factures dans Odoo, fait les totaux par client, dessine un graphique en barres sous sa réponse et cite ses sources. Un bouton affiche les chiffres en tableau. Voici les chiffres qu'il a renvoyés sur la démo, à partir des 5 factures validées d'Atelier Morel (clients fictifs) :

```mermaid
%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "#CD8032", "titleColor": "#7A4A1C"}}}}%%
xychart-beta horizontal
    title "Chiffre d'affaires par client, factures validées (EUR HT)"
    x-axis ["Studio Mosaïque", "Comptoir des Lucioles", "Collectif des Courants", "Atelier Horizon", "Fabrique du Cap"]
    y-axis "EUR HT" 0 --> 1600
    bar [1500, 1400, 1250, 1000, 1000]
```

> *« Studio Mosaïque arrive en tête avec 1 500 EUR HT, suivi de près par le Comptoir des Lucioles (1 400 EUR). Le chiffre d'affaires total sur les 5 clients s'élève à 6 150 EUR HT. Source : Odoo. »*

> « Ce devis à 33 % de marge respecte-t-il notre politique ? »

L'agent lit la politique de marge et le devis dans Odoo, puis dit s'il est admissible ou s'il demande une validation.

> « Comment améliorer mon outil de devis ? »

L'agent retrouve la méthode de contrôle de marge d'une collègue, la cite avec son auteur, puis propose d'enregistrer l'amélioration dans la mémoire.

> « Peut-on croître de 30 % sans recruter ? »

En mode dirigeant, l'agent croise la mémoire et les chiffres, cite ses sources et liste les données qui manquent au lieu d'inventer.

## Comment ça marche

```mermaid
flowchart LR
    Q([Question du salarié]) --> R{My Kulsan}
    R --> K[Knowledge<br/>fiches validées]
    R --> D[Documents<br/>PDF et tableurs]
    R --> B[Business Rules<br/>règles versionnées]
    R --> S[Sales & Finance<br/>Odoo en lecture seule]
    K & D & B & S --> A([Réponse sourcée<br/>+ graphique + journal])
    A -.->|bonne pratique| M[(Mémoire commune)]
    M -.-> K
    classDef core fill:#CD8032,stroke:#9A5A1F,color:#fff,font-weight:bold
    classDef tool fill:#FBF1E6,stroke:#CD8032,color:#3B2614
    classDef io fill:#2A1E15,stroke:#2A1E15,color:#FFF8F1
    class R core
    class K,D,B,S tool
    class Q,A,M io
```

1. **Les droits filtrent d'abord.** Le serveur vérifie le rôle et le service de la personne avant que l'agent ne lise quoi que ce soit.
2. **L'agent choisit ses outils** parmi 6 agents spécialisés : Knowledge, Research, Business Rules, Quote, Sales & Finance et Executive.
3. **Les chiffres viennent des outils, jamais du modèle.** Les totaux d'un graphique sont calculés dans le code à partir d'Odoo. Sans source, pas de graphique.
4. **La réponse arrive avec sa preuve.** Un clic sur une source ouvre le document, la fiche ou la règle dans le panneau de droite.

### Une question, pas à pas

```mermaid
%%{init: {"theme": "base", "themeVariables": {"actorBkg": "#FBF1E6", "actorBorder": "#CD8032", "actorTextColor": "#3B2614", "signalColor": "#9A5A1F", "signalTextColor": "#3B2614", "sequenceNumberColor": "#fff", "noteBkgColor": "#FBF1E6"}}}%%
sequenceDiagram
    autonumber
    actor M as Marc, directeur
    participant K as My Kulsan
    participant D as Droits
    participant O as Odoo
    participant C as Calcul
    M->>K: « Graphique de nos clients par chiffre d'affaires »
    K->>D: Marc peut-il lire les ventes ?
    D-->>K: Oui, rôle direction
    K->>O: searchOdoo(factures validées, groupBy client)
    O-->>K: 5 factures
    K->>C: Totaux par client
    C-->>K: 5 montants
    K-->>M: Réponse sourcée + graphique + journal
```

### Qui voit quoi

| | Mémoire de l'entreprise | Comptabilité | Commercial | Direction | Fiches privées des autres |
|---|:---:|:---:|:---:|:---:|:---:|
| **Nadia**, admin | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Marc**, directeur | ✅ | | | ✅ | |
| **Claire**, manager comptable | ✅ | ✅ | | | |
| **Sophie**, comptable | ✅ | ✅ | | | |
| **Léo**, stagiaire commercial | ✅ | | ✅ | | |

Chaque personne voit la mémoire de l'entreprise, celle de son service et ses propres fiches privées. Le filtre s'applique côté serveur, avant que l'agent ne lise quoi que ce soit.

## Ce qui est réel, ce qui est simulé

- **Réel** : l'agent et ses outils (Claude via une passerelle LiteLLM), la mémoire et ses validations, les règles et leurs versions, les droits vérifiés côté serveur, l'isolation entre entreprises, le connecteur Odoo sur une vraie instance, les conversations enregistrées.
- **Simulé** : l'entreprise de démo, **Atelier Morel**, une menuiserie lilloise fictive, avec ses 5 salariés, ses clients, ses 13 PDF et ses 6 tableurs générés par `scripts/demo-docs/generate.py`.
- **Sources officielles** : 4 fiches de service-public.fr (délais de paiement, TVA sur travaux, mentions de facture, congés payés) sont citées mot pour mot, avec leur lien.

## Lancer en local

Prérequis : Node.js 20+, pnpm et une base PostgreSQL.

```bash
pnpm install
cp .env.example .env.local    # DATABASE_URL, NEXTAUTH_SECRET, LITELLM_BASE_URL, LITELLM_API_KEY
npx drizzle-kit migrate

# Entreprise de démo, fiches, règles et documents
KULSAN_DEMO_PASSWORD=... npx tsx scripts/seed-kulsan-demo-company.ts --stage=start
npx tsx scripts/seed-kulsan-rich-data.ts
npx tsx scripts/seed-kulsan-documents.ts

pnpm dev
```

Avant chaque démo, `npx tsx scripts/reset-kulsan-demo.ts` efface les conversations et les fiches créées pendant les répétitions.

## Stack

| Couche | Choix |
|---|---|
| Application | Next.js 16 (App Router), React, TypeScript |
| Interface | Tailwind CSS, shadcn/ui, Recharts, lucide |
| Données | PostgreSQL, Drizzle ORM |
| IA | Claude via LiteLLM, appels d'outils validés par zod |
| Intégrations | Odoo JSON-2, en lecture seule |
| Déploiement | Docker, GitHub Actions, Dokploy |

Outils d'IA utilisés pour développer : Claude Code et Codex.

## L'équipe

- **Charles (Neoweb)** : socle, intégration, déploiement
- **Ikhlas** : My Kulsan, mémoire, droits, documents, connecteur Odoo
- **Paul** : règles et assistant du dirigeant
- **Antoine** : parcours, UX et préparation de la démo
- **Charles (Fouché)** : récit, données fictives et pitch

<div align="center">

Projet réalisé pendant la **Vibe Coding Arena II** à EuraTechnologies (Lille), les 5 et 6 décembre 2026.

Sous licence MIT : voir [LICENSE](./LICENSE).

</div>
