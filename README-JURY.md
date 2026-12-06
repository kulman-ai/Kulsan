# KULSAN

KULSAN permet à une PME de transformer les usages d'IA dispersés de ses salariés en une mémoire commune et en règles validées, que tous les assistants de l'entreprise respectent.

**Démo en ligne** : https://dev.kulman.kubinote.fr

Vibe Coding Arena II, EuraTechnologies (Lille), arène 04 « Company Brain » avec RTK, les 5 et 6 décembre 2026.

## Le problème

En France, 2 salariés sur 3 utilisent déjà l'IA générative, mais seulement 32 % utilisent systématiquement des outils homologués par leur entreprise ([Ipsos pour Greenworking, juin 2025](https://www.ipsos.com/fr-fr/node/1049801)). Chacun travaille dans son coin : le stagiaire qui part emporte son outil, la comptable garde sa méthode, le dirigeant ne voit rien.

## Ce que fait la démo

Entreprise fictive **Atelier Morel**, une menuiserie lilloise, avec 5 comptes : admin, directeur, responsable comptable, comptable et stagiaire.

1. Le stagiaire décrit son outil de devis dans My Kulsan. L'IA propose une fiche de connaissance, il la valide.
2. La comptable partage sa méthode de contrôle de marge. Elle rejoint la mémoire commune, avec son auteur et sa source.
3. La responsable comptable propose la règle « marge minimale 30 % ». Une personne autorisée l'approuve, et un devis à 33 % est admissible.
4. La règle passe à 35 %. Tant qu'elle est en attente, rien ne change. Une fois approuvée, le même devis demande une validation exceptionnelle. **Les règles sont versionnées, et aucune ligne de code n'a changé.**
5. Le stagiaire demande comment améliorer son outil. KULSAN cite la méthode de la comptable et la règle active, puis enregistre son amélioration.
6. Le dirigeant demande s'il peut croître de 30 % sans recruter. KULSAN mobilise la mémoire, cite ses sources et liste les données qui manquent au lieu d'inventer.

Entre la question et la réponse, le chat affiche ce que l'agent a réellement fait : agents appelés, fiches et documents trouvés, règles appliquées avec leur version, données Odoo lues. Un clic sur une source ouvre le document (PDF, tableur, règle) dans le panneau de droite.

## Ce qui marche, ce qui est simulé

- **Marche réellement** :
  - **L'agent** : un LLM (Claude via la passerelle LiteLLM) qui appelle des outils.
  - **La mémoire** : fiches proposées par l'IA puis validées par une personne, avec auteur, source, date, catégorie, visibilité et versions.
  - **Les règles** : proposition, approbation ou renvoi, versions et historique, contrôle des devis.
  - **Les droits** : rôles et permissions vérifiés côté serveur, isolation entre entreprises, visibilité par service.
  - **Le reste** : conversations et projets enregistrés, journal d'activité, connecteur Odoo en lecture seule (instance Odoo réelle), catalogue d'agents activables.
- **Simulé** :
  - **L'entreprise** : Atelier Morel, ses salariés, ses clients, ses 13 PDF et ses 6 tableurs sont fictifs, générés par `scripts/demo-docs/generate.py`.
  - **Les sources officielles** : 4 fiches de service-public.fr sont réelles. Délais de paiement, TVA sur travaux de rénovation, mentions obligatoires sur une facture et congés payés sont cités mot pour mot, avec leur lien et leur date de vérification.
  - **Le contrôle des devis** : il vérifie la marge minimale. Les autres règles, comme la remise maximale ou l'acompte, sont affichées mais pas encore contrôlées automatiquement.

Les identifiants des comptes de démo sont donnés au jury sur demande : le dépôt est public.

## Lancer en local

```bash
pnpm install
cp .env.example .env.local   # DATABASE_URL, NEXTAUTH_SECRET, LITELLM_BASE_URL, LITELLM_API_KEY
npx drizzle-kit migrate
KULSAN_DEMO_PASSWORD=... npx tsx scripts/seed-kulsan-demo-company.ts --stage=start
npx tsx scripts/seed-kulsan-rich-data.ts
npx tsx scripts/seed-kulsan-documents.ts
npx tsx scripts/reset-kulsan-demo.ts   # avant chaque démo : règle de marge à 30 %, sans conversation
pnpm dev
```

## Stack

Next.js (App Router), TypeScript, Drizzle ORM sur PostgreSQL, Tailwind CSS, shadcn/ui, LiteLLM (Claude), Odoo JSON-2, Docker et Dokploy. Outils d'IA utilisés pour développer : Claude Code et Codex.

**Socle** : [NeoSaaS](https://neosaas.tech), sous licence MIT, de Charles Van den Driessche (Neomnia Studio). Il fournit l'authentification, les entreprises, les utilisateurs, la facturation et les emails. KULSAN ajoute My Kulsan, la mémoire, les règles, les agents, les documents, le connecteur Odoo et les droits par rôle.

## Équipe

- **Charles (Neoweb)** : socle, intégration, déploiement.
- **Ikhlas** : My Kulsan, mémoire, droits, documents, connecteur Odoo.
- **Paul** : règles et assistant du dirigeant.
- **Antoine** : parcours, UX et préparation de la démo.
- **Charles (Fouché)** : récit, données fictives et pitch.

Projet réalisé pendant la Vibe Coding Arena II, du 5 au 6 décembre 2026.
