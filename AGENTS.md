# AGENTS.md — kulman (lu par Codex ; Claude Code le lit via CLAUDE.md)

Ce dépôt est **public** : n'y écrivez jamais de secret (clé, mot de passe, URL de base).
Les accès, les identifiants Dokploy et le mode opératoire complet sont dans le dépôt privé
**`kulman-ai/kulman-ops`** (`AGENTS.md` et `README.md`). Clonez-le à côté de celui-ci.

## Stack

Next.js (App Router) · Drizzle ORM sur Postgres · contenu poussé par Payload CMS dans la base du site
(`lib/payload-bridge.ts`) · MCP de l'app sur `POST /api/mcp` (`lib/mcp/`, doc `docs/mcp-neosaas.md`).

## Branches et environnements

| Branche | Environnement | URL |
|---|---|---|
| `preview` | dev | https://dev.kulman.kubinote.fr |
| `main` | prod | https://kulman.kubinote.fr |

Travaillez sur une branche issue de `preview`, PR vers `preview`, puis `preview` → `main` après validation.
Le déploiement n'est pas automatique (Dokploy, un seul build à la fois — voir `kulman-ops`).

## Commandes

- `pnpm install`, `pnpm dev`, `pnpm build`
- Schéma : modifier `db/schema.ts`, puis `pnpm db:generate` et commiter la migration (`drizzle/`).
- Appliquer les migrations : `npx drizzle-kit migrate` (avec `DATABASE_URL`).

## Pièges

- `pnpm db:migrate` et `pnpm db:seed-base` utilisent le pilote HTTP Neon et **échouent** sur notre Postgres
  (`fetch failed`). Utilisez `drizzle-kit migrate`.
- **Interdit** sur une base réelle : `db:reset`, `db:hard-reset`, `db:push --force`, `DROP`, `TRUNCATE`.
- La migration `0000` déclare `user_api_keys.key_prefix` en `varchar(10)` alors que `db/schema.ts` dit 20 :
  corrigé à la main sur dev et prod, à régulariser par une migration.
- Les variables `NEXT_PUBLIC_*` sont figées au build : redéployer après les avoir changées.
- Connexion : 5 essais / 15 min / IP (`app/api/auth/login/route.ts`), e-mail sensible à la casse.

## Documentation de référence

Les guides de ce dépôt documentent le socle NeoSaaS. Pour les opérations propres à KULMAN et la configuration active de Dokploy, suivre le dépôt privé `kulman-ai/kulman-ops`. Les guides Vercel/Neon et leurs commandes d'initialisation servent de référence au socle. Pour les déploiements Dokploy, utiliser les consignes ci-dessus.

| Besoin | Sources |
| --- | --- |
| Architecture, authentification, rôles, données, paiements et e-mails | [Référence développeur](docs/PROJECT.md) |
| Développement local et variables | [Démarrage local](docs/setup/QUICK_START.md) · [Variables d'environnement](docs/setup/ENVIRONMENT.md) · [Scripts et dépendances](package.json) |
| Conventions de l'interface et du code | [Politique de langue](docs/LANGUAGE.md) |
| Pages, articles, blocs et modules | [MCP de l'application](docs/mcp-neosaas.md) · [Pont Payload](lib/payload-bridge.ts) · [Registre du tableau de bord](lib/dashboard/feature-registry.ts) |
| API Payload et droits des collections | [REST API Payload](https://payloadcms.com/docs/rest-api/overview) · [Contrôles d'accès par collection](https://payloadcms.com/docs/access-control/collections) |
| Base de données et déploiement | [Schéma](db/schema.ts) · [Migrations](drizzle/) · [Dockerfile](Dockerfile) · [Documentation Vercel du socle](docs/deployment/VERCEL.md) |
| Dokploy | [Manuel MCP](https://docs.dokploy.com/docs/core/mcp) · [Catalogue des outils](https://github.com/Dokploy/mcp/blob/main/TOOLS.md) · [Référence REST](https://docs.dokploy.com/docs/api) · [Applications et déploiements](https://docs.dokploy.com/docs/api/application) · [Journaux et métriques](https://docs.dokploy.com/docs/core/logs-and-metrics) |
| Configuration MCP côté Codex | [Configuration officielle](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) |

Au relevé du 5 décembre 2026, `/fr/documentation` renvoyait 404 sur dev et production. Le dossier [docs/](docs/) donne accès aux guides versionnés.

## Choisir le bon accès

- **GitHub.** Modifier le code, les modules et les migrations sur une branche issue de `preview`, puis ouvrir une PR vers `preview`. Le commit et le déploiement sont deux étapes distinctes.
- **MCP KULMAN.** Utiliser `POST /api/mcp` sur l'environnement visé. `initialize` et `tools/list` permettent de découvrir le serveur. Les outils opérationnels exigent une authentification. Sur dev, `list_features`, `get_feature` et `list_content_blocks` ont été vérifiés avec une clé MCP. Le registre décrit les modules existants. `propose_feature_module` renvoie une proposition à intégrer au code.
- **Dokploy.** Utiliser le paquet officiel `@dokploy/mcp` en transport stdio, avec `DOKPLOY_URL` et `DOKPLOY_API_KEY` injectés localement. Une vérification a confirmé `project-all` et `application-one` sur le service dev. Pour un diagnostic, identifier l'environnement et le service, relever l'état du dernier déploiement, puis lire des journaux ciblés via `application-readLogs` si l'outil est disponible sur l'instance. Les catégories d'outils sélectionnées facilitent la découverte. Les droits effectifs viennent du compte Dokploy qui a émis la clé.
- **Secrets et journaux.** Conserver les identifiants d'infrastructure et le mode opératoire privé dans `kulman-ops`. Fournir les valeurs secrètes par le mécanisme prévu dans l'environnement d'exécution. Retirer des sorties partagées les en-têtes d'authentification, les variables, les chaînes de connexion et les données de compte.

## Points de contrôle avant une modification

- **MCP de l'application.** La [route HTTP](app/api/mcp/route.ts), le [registre des outils](lib/mcp/neosaas-server.ts) et [l'authentification](lib/mcp/auth.ts) décrivent les capacités effectives. La publication KULMAN et l'application réelle d'actions de pilotage exigent `writer`, `admin` ou `super_admin`. Confirmer le rôle et la cible avant un essai d'écriture sur dev.
- **Payload et permissions.** Utiliser le pont serveur pour les écritures de contenu. Pour les données métier, déterminer l'entreprise et le profil depuis la session. Le proxy générique du tableau de bord est actuellement réservé aux admins et doit recevoir un filtrage par entreprise avant d'être étendu à d'autres profils.
- **Validation.** Exécuter les contrôles adaptés au changement. Utiliser `pnpm lint` pour le code, `pnpm build:local` pour la compilation seule, puis `pnpm test:mcp`, `pnpm test:content-hub-page` ou `pnpm test:content-hub-article` pour les flux concernés, avec un environnement de test. Vérifier la commande et la base ciblée avant les opérations de build avec base, de migration ou de seed.
- **Après un déploiement.** Contrôler le service dev et le commit déployé dans Dokploy, puis l'URL de l'application et [la route de santé](app/api/health/route.ts). Elle vérifie la connexion et les tables `users` et `companies`. Les migrations métier et la validation MCP exigent des contrôles dédiés.
- **Compatibilité MCP.** Les lectures directes validées sur dev sont distinctes du test via un client MCP standard. Lors du relevé, `notifications/initialized` renvoyait `-32601`. Vérifier l'initialisation et le format des retours avant d'annoncer une intégration complète dans Codex.

