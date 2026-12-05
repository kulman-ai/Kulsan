# Kulman

Kulman est un projet open source porté par **Kulman AI**. Son objectif est d'orchestrer des projets et de coordonner des équipes d'agents IA dans un espace de travail partagé.

## État du projet

Le dépôt s'appuie sur **NeoSaaS**, un socle web multi-entreprise qui fournit les comptes, les rôles, les permissions et l'administration. Il inclut un tableau de bord, un éditeur de contenu, des notifications, du support, ainsi que des modules de commerce, de facturation et de prise de rendez-vous.

Le code comprend des routes de chat LLM et une [API MCP](docs/mcp-neosaas.md). Via cette API, un agent autorisé peut découvrir les fonctions exposées, préparer et prévisualiser des changements, puis publier certains contenus selon ses droits. L'orchestration de projets et la coordination entre plusieurs agents constituent la direction du projet.

## Socle technique

- **Application web** — Next.js, React, TypeScript, Tailwind CSS et shadcn/ui.
- **Données** — PostgreSQL et Drizzle ORM.
- **Déploiement** — pnpm, Docker et Vercel.

## Démarrage local

1. Installer les dépendances avec `pnpm install`.
2. Copier `.env.example` vers `.env` et configurer une base PostgreSQL locale.
3. Initialiser la base locale avec `pnpm db:push` puis `pnpm db:seed`.
4. Lancer `pnpm dev` et ouvrir [localhost:3000](http://localhost:3000).

[Guide de démarrage](docs/setup/QUICK_START.md) · [Configuration](docs/setup/ENVIRONMENT.md) · [Référence développeur](docs/PROJECT.md) · [Déploiement Vercel](docs/deployment/VERCEL.md)

## Licence

Le projet est distribué sous [licence open source MIT](LICENSE). Kulman AI maintient le projet. Le socle NeoSaaS est crédité à Charles Van den Driessche / Neomnia Studio.
