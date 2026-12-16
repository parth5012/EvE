#!/usr/bin/env bash
# Rebuilds the custom T3 Code frontend whenever a newer T3 nightly tag appears,
# then publishes it for the laptop's updater to pull.
#
# It never touches the working checkout: builds happen in a dedicated worktree
# rebased onto the newest tag. A conflicted rebase is aborted and keeps the
# previously published build in place.
set -euo pipefail

REPO="/home/parth/projects/t3code-prompt-library"
RELEASE_DIR="/home/parth/projects/t3code-prompt-release"
SERVE_DIR="/home/parth/projects/t3code-frontend-release"
SOURCE_BRANCH="custom"
RELEASE_BRANCH="release/custom-frontend"
PORT="${T3_FRONTEND_PORT:-8100}"
STATE="$SERVE_DIR/version.json"
RUN_STATUS="$SERVE_DIR/last-run.json"
CONFLICT_MARKER="$SERVE_DIR/REBASE-CONFLICT.md"
FORCE="${1:-}"

log() { printf '%s %s\n' "$(date -Iseconds)" "$*"; }

# A machine-readable outcome next to the published build, so a failed rebase is
# visible without reading the automation's logs.
record() {
  mkdir -p "$SERVE_DIR"
  printf '{"status":"%s","tag":"%s","at":"%s"}\n' "$1" "$2" "$(date -Iseconds)" \
    > "$RUN_STATUS"
}

record_conflict() {
  record conflict "$TAG"
  cat > "$CONFLICT_MARKER" <<EOF
# Rebase conflict while releasing $TAG

The script could not rebase the custom frontend onto \`$TAG\`, so it kept the
previous build. The laptop keeps working on that older build.

To fix:

1. Rebase the source branch (\`$SOURCE_BRANCH\`) onto \`$TAG\` in the main
   checkout and resolve the conflicts (or ask the agent to do it):
   \`\`\`
   cd $REPO
   git fetch origin 'refs/tags/*:refs/tags/*'
   git rebase $TAG
   \`\`\`
2. Push the resolved branch to the fork.
3. Rerun:
   \`\`\`
   $REPO/scripts/update-custom-frontend.sh --force
   \`\`\`

This file is removed when a release succeeds.
EOF
}

ensure_server() {
  if ! curl -sf "http://127.0.0.1:$PORT/version.json" >/dev/null 2>&1; then
    log "starting release server on port $PORT"
    nohup python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$SERVE_DIR" \
      >/tmp/t3-frontend-release-serve.log 2>&1 &
  fi
}

export GIT_TERMINAL_PROMPT=0
cd "$REPO"
# A slow or offline remote must not hang the run; local tags are enough then.
# Fetch tags only: the default refspec also pulls every branch and is much slower.
timeout 300 git fetch origin 'refs/tags/*:refs/tags/*' --quiet ||
  log "fetch failed or timed out; using local tags"
# Match every nightly, not one minor line: T3 bumps the minor between nightlies.
# No `head` in the pipeline: it closes the pipe early and pipefail turns that into SIGPIPE.
TAG="$(git for-each-ref --sort=-v:refname --count=1 --format='%(refname:short)' 'refs/tags/v*-nightly.*')"
if [ -z "$TAG" ]; then
  log "no T3 nightly tag found"
  exit 0
fi

if [ "$FORCE" != "--force" ] && [ -f "$STATE" ] && grep -q "\"tag\": *\"$TAG\"" "$STATE"; then
  ensure_server
  record up-to-date "$TAG"
  log "$TAG already published"
  exit 0
fi

if [ ! -e "$RELEASE_DIR" ]; then
  log "creating release worktree at $RELEASE_DIR"
  git worktree add --quiet "$RELEASE_DIR" -B "$RELEASE_BRANCH" "$SOURCE_BRANCH"
fi

# What the new nightly brings over the one last published, so upstream features
# are reported with every update instead of being discovered by surprise.
PREVIOUS_TAG=""
if [ -f "$STATE" ]; then
  PREVIOUS_TAG="$(sed -n 's/.*"tag": *"\([^"]*\)".*/\1/p' "$STATE")"
fi

write_changelog() {
  [ -n "$PREVIOUS_TAG" ] && [ "$PREVIOUS_TAG" != "$TAG" ] || return 0
  git rev-parse --verify --quiet "refs/tags/$PREVIOUS_TAG" >/dev/null || return 0
  local out="$SERVE_DIR/CHANGELOG.md"
  {
    printf '# T3 nightly changes: %s -> %s\n\n' "$PREVIOUS_TAG" "$TAG"
    printf 'Generated %s from upstream commit subjects.\n\n' "$(date -Iseconds)"
    printf '## Web UI (apps/web)\n\n'
    # sed, not head: pipefail turns head's early close into SIGPIPE.
    git log --no-merges --format='- %s' "$PREVIOUS_TAG..$TAG" -- apps/web | sed -n '1,80p'
    printf '\n## Everything else\n\n'
    git log --no-merges --format='- %s' "$PREVIOUS_TAG..$TAG" -- . ':(exclude)apps/web' |
      sed -n '1,120p'
    printf '\n'
  } > "$out"
  log "wrote $out"
  log "web UI changes in $TAG since $PREVIOUS_TAG:"
  git log --no-merges --format='  - %s' "$PREVIOUS_TAG..$TAG" -- apps/web | sed -n '1,20p'
}

cd "$RELEASE_DIR"
git checkout -B "$RELEASE_BRANCH" "$SOURCE_BRANCH" --quiet
if ! timeout 300 git rebase "$TAG" >/dev/null 2>&1; then
  log "rebase onto $TAG conflicted; keeping the previous build"
  git rebase --abort || true
  record_conflict
  exit 1
fi

write_changelog

log "building $TAG"
timeout 3600 pnpm install --frozen-lockfile
cd apps/web
# A busy machine (another worktree building in parallel) can stretch this well past 15 minutes.
timeout 2400 ../../node_modules/.bin/vp build
find dist -name '*.map' -delete

mkdir -p "$SERVE_DIR"
rm -rf "$SERVE_DIR/dist"
cp -r dist "$SERVE_DIR/dist"
(cd "$SERVE_DIR" && rm -f dist.zip && python3 -c "import shutil; shutil.make_archive('dist','zip','.','dist')")
SHA="$(sha256sum "$SERVE_DIR/dist.zip" | cut -d' ' -f1)"
printf '{"tag":"%s","builtAt":"%s","zip":"dist.zip","sha256":"%s"}\n' \
  "$TAG" "$(date -Iseconds)" "$SHA" > "$STATE"

ensure_server
rm -f "$CONFLICT_MARKER"
record published "$TAG"

log "published $TAG ($SHA)"
