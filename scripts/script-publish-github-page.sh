#!/usr/bin/env bash
set -Eeuo pipefail

usage() {
  cat <<'EOF'
Usage: scripts/script-publish-github-page.sh [-m|--message "Commit message"]

Delete root lock files, dist/ and node_modules/, install dependencies with npm,
build the site, commit ALL repository changes and push main to origin.
Wait for the GitHub Pages deployment; if main is already published to origin,
trigger the deployment workflow again.

Requires: Node.js 24+, npm, git and an authenticated GitHub CLI (gh auth login).
Run only with changes you intend to publish. A new package-lock.json is committed
so that GitHub Actions can install the same dependencies with npm ci.
EOF
}

fail() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

message="Publish GitHub Page $(date -u +%Y-%m-%dT%H:%M:%SZ)"
while (( $# )); do
  case "$1" in
    -m|--message)
      (( $# >= 2 )) && [[ -n "$2" ]] || fail 'Missing commit message.'
      message="$2"
      shift 2
      ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; fail "Unknown argument: $1" ;;
  esac
done

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd -- "$script_dir/.."

for command in node npm git gh; do
  command -v "$command" >/dev/null || fail "Required command not found: $command"
done
[[ "$(node -p 'Number(process.versions.node.split(".")[0])')" -ge 24 ]] \
  || fail 'Node.js 24 or newer is required.'
[[ -f package.json && -f .github/workflows/deploy.yml ]] || fail 'Unexpected repository layout.'
[[ "$(git rev-parse --show-toplevel)" == "$PWD" ]] || fail 'Script must belong to the repository root.'
[[ "$(git branch --show-current)" == main ]] || fail 'Switch to main before publishing.'
[[ -z "$(git ls-files -u)" ]] || fail 'Resolve merge conflicts before publishing.'
for state in MERGE_HEAD CHERRY_PICK_HEAD REVERT_HEAD rebase-merge rebase-apply; do
  [[ ! -e "$(git rev-parse --git-path "$state")" ]] || fail 'Finish the pending Git operation first.'
done
gh auth status
repository="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
git fetch origin main
git merge-base --is-ancestor refs/remotes/origin/main HEAD \
  || fail 'Local main is behind or diverged from origin/main. Integrate remote changes first.'

printf 'Removing lock files, dist/ and node_modules/...\n'
rm -f -- package-lock.json npm-shrinkwrap.json yarn.lock pnpm-lock.yaml bun.lock bun.lockb
rm -rf -- dist node_modules

printf 'Installing dependencies and building the site...\n'
npm install --package-lock=true
npm run build
[[ -f package-lock.json && -f dist/index.html ]] || fail 'Build output or npm lock file is missing.'

printf 'Committing all repository changes...\n'
git add --all
if ! git diff --cached --quiet; then
  git commit -m "$message"
fi
commit_sha="$(git rev-parse HEAD)"
remote_sha="$(git rev-parse refs/remotes/origin/main)"
started_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
if [[ "$commit_sha" == "$remote_sha" ]]; then
  event=workflow_dispatch
  gh workflow run deploy.yml --repo "$repository" --ref main
else
  event=push
  git push origin HEAD:main
fi

printf 'Waiting for the deployment workflow...\n'
run_id=''
for (( attempt = 0; attempt < 30; attempt++ )); do
  run_id="$(gh run list --repo "$repository" --workflow deploy.yml \
    --branch main --commit "$commit_sha" --event "$event" \
    --created ">=$started_at" --limit 1 --json databaseId --jq '.[0].databaseId // empty')"
  [[ -z "$run_id" ]] || break
  sleep 2
done
[[ -n "$run_id" ]] || fail "No deployment run appeared. Check https://github.com/$repository/actions"
gh run watch "$run_id" --repo "$repository" --exit-status
printf 'Deployment completed: https://github.com/%s/actions/runs/%s\n' "$repository" "$run_id"
