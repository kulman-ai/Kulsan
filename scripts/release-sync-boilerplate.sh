#!/usr/bin/env bash
# Called by semantic-release's @semantic-release/exec `publishCmd`, only
# when a release is actually being published (never on commit-analysis-only
# runs). Syncs the filtered boilerplate to the public neosaastech/neosaas
# repo, tags it, creates a Release there (the one apply-update.yml reads
# from on client sites), then notifies neosaas-website.
#
# Usage: release-sync-boilerplate.sh <version>   (e.g. "1.1.0", no "v" prefix)
set -euo pipefail

export VERSION="v$1"
TARGET_DIR="${RUNNER_TEMP:-/tmp}/target-repo"

if [ -z "${SYNC_BOT_GITHUB_TOKEN:-}" ]; then
  echo "SYNC_BOT_GITHUB_TOKEN is not set — skipping public sync." >&2
  exit 1
fi

git config --global user.name "Neomnia Bot"
git config --global user.email "bot@neomnia.studio"

# Cloned OUTSIDE this checkout (RUNNER_TEMP) — confirmed live the hard way
# (apply-update.yml, then the release automation itself): cloning into a
# subdirectory of either the source or destination tree makes rsync --delete
# treat that clone as stray content of whichever side it's sitting in.
# Disjoint directories removes the bug.
git clone "https://x-access-token:${SYNC_BOT_GITHUB_TOKEN}@github.com/neosaastech/neosaas.git" "$TARGET_DIR"

rsync -av --delete \
  --exclude='.git/' \
  --exclude='.github/' \
  --exclude='.env*' \
  --exclude='Dockerfile' \
  --exclude='docker-compose*.yml' \
  --exclude='.dockerignore' \
  --exclude='node_modules/' \
  --exclude='.next/' \
  --exclude='out/' \
  --exclude='build/' \
  --exclude='scripts/seed-dev-admin.ts' \
  --exclude='scripts/release-sync-boilerplate.sh' \
  --exclude='.releaserc.json' \
  ./ "$TARGET_DIR/"

cd "$TARGET_DIR"
git add -A
if git diff-index --quiet HEAD; then
  echo "No changes detected for neosaas — skipping tag/release."
  exit 0
fi

git commit -m "chore: sync release ${VERSION} from neosaas-app [skip ci]"
git tag "$VERSION" || true
git push origin main
git push origin "$VERSION" || true

# [skip ci] above is intentional (this commit shouldn't re-trigger lint/CI),
# but it ALSO silently skips docker-image.yml's own push+tag triggers on
# this exact commit — confirmed live 2026-07-08: v1.0.8 through v1.1.0 all
# synced here with zero corresponding docker-image.yml run, so Docker Hub
# (neomnia/neosaas) and GHCR never got a single versioned tag, only
# `latest`/`main`/sha- tags from unrelated pushes. workflow_dispatch is not
# subject to skip-ci, so fire it explicitly instead of relying on the push
# event.
curl -s -X POST \
  -H "Authorization: token ${SYNC_BOT_GITHUB_TOKEN}" \
  -H "Accept: application/vnd.github.v3+json" \
  https://api.github.com/repos/neosaastech/neosaas/actions/workflows/docker-image.yml/dispatches \
  -d "$(node -e "console.log(JSON.stringify({ ref: process.env.VERSION }))")"

# release-please used to only create a plain git tag on the public repo,
# never a Release object — confirmed live 2026-07-07: GET /releases/latest
# there kept returning an old stale release instead of the one just
# published. apply-update.yml reads /releases/latest on the PUBLIC repo, so
# that's the one that actually needs a real Release object, created here
# explicitly.
curl -s -X POST \
  -H "Authorization: token ${SYNC_BOT_GITHUB_TOKEN}" \
  -H "Accept: application/vnd.github.v3+json" \
  https://api.github.com/repos/neosaastech/neosaas/releases \
  -d "$(node -e "
    console.log(JSON.stringify({
      tag_name: process.env.VERSION,
      name: 'Release ' + process.env.VERSION,
      body: 'See CHANGELOG.md for the full list of changes in version ' + process.env.VERSION + '.',
      draft: false,
      prerelease: false,
      make_latest: 'true',
    }))
  ")"

# Notify neosaas-website with a changelog excerpt.
CHANGELOG_CONTENT=$(head -c 3000 CHANGELOG.md 2>/dev/null | node -e "let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>console.log(JSON.stringify(s)))")
curl -s -X POST \
  -H "Authorization: token ${SYNC_BOT_GITHUB_TOKEN}" \
  -H "Accept: application/vnd.github.v3+json" \
  https://api.github.com/repos/neosaastech/neosaas-website/dispatches \
  -d "$(node -e "
    const changelog = JSON.parse(process.argv[1]);
    console.log(JSON.stringify({
      event_type: 'boilerplate_updated',
      client_payload: { version: process.env.VERSION, changelog },
    }));
  " "$CHANGELOG_CONTENT")"

echo "Published ${VERSION} to neosaastech/neosaas and notified neosaas-website."
