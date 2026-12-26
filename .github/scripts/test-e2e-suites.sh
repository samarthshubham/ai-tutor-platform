#!/usr/bin/env bash
set -euo pipefail

selector="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/e2e-suites.sh"
fixture=$(mktemp -d)
trap 'rm -rf -- "$fixture"' EXIT
git -C "$fixture" init -q
cd "$fixture"
git -c user.name=Fixture -c user.email=fixture@example.com commit -q --allow-empty -m 'initial fixture'

assert_selection() {
  local event=$1 expected=$2
  shift 2
  local path actual
  for path; do
    mkdir -p "$(dirname "$path")"
    touch "$path"
    git add "$path"
  done
  actual=$(GITHUB_EVENT_NAME="$event" DIFF_RANGE=HEAD GITHUB_OUTPUT=/dev/stdout bash "$selector")
  if [[ "$actual" != "$expected" ]]; then
    printf 'Selection mismatch for %s %s\nExpected:\n%s\nActual:\n%s\n' "$event" "$*" "$expected" "$actual" >&2
    exit 1
  fi
  if (( $# )); then git rm -qf -- "$@"; fi
}

assert_selection push $'stack=true\ntags=' docs/guide.md
assert_selection pull_request $'stack=false\ntags=' docs/guide.md
assert_selection pull_request $'stack=true\ntags=@smoke or (@ui and @area-lessons)' tutor-web/apps/tutor-app/src/app/features/lessons/editor.ts
assert_selection pull_request $'stack=true\ntags=@smoke or (@ui and @area-practice) or (@ui and @area-notifications)' \
  tutor-web/apps/tutor-app/src/app/features/notifications/inbox.ts \
  tutor-web/apps/tutor-app/src/app/features/practice/board.ts
assert_selection pull_request $'stack=true\ntags=' tutor-web/libs/api/src/index.ts
assert_selection pull_request $'stack=true\ntags=@smoke' tutor-react/src/app/AppShell.tsx
assert_selection pull_request $'stack=false\ntags=' tutor-react/README.md
assert_selection pull_request $'stack=true\ntags=@smoke or (@ui and @area-practice) or (@ui and @area-chat)' \
  tutor-react/src/features/practice/WritingBoard.tsx \
  tutor-react/src/features/chat/ChatPage.tsx
assert_selection pull_request $'stack=true\ntags=@smoke or (@ui and @area-progress)' tutor-react/src/features/students/StudentPage.tsx
assert_selection pull_request $'stack=true\ntags=' tutor-api/src/main/resources/application.yml
assert_selection pull_request $'stack=true\ntags=' .github/scripts/e2e-suites.sh
assert_selection pull_request $'stack=true\ntags=' tutor-web/apps/tutor-app-e2e/src/features/journey-core.feature
printf 'All e2e suite selections passed.\n'
