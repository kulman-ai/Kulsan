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
Déploiement : fusionner sur `preview` (dev) ou `main` (prod) suffit. GitHub Actions (`build-and-push`) construit
l'image `ghcr.io/kulman-ai/kulman/web:<branche>` puis demande à Dokploy de redémarrer l'app. Rien ne compile sur le serveur.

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
