#!/usr/bin/env bash
set -euo pipefail

output() {
  printf 'stack=%s\ntags=%s\n' "$1" "$2" >> "${GITHUB_OUTPUT:-/dev/stdout}"
}

if [[ "${GITHUB_EVENT_NAME:-pull_request}" != pull_request ]]; then
  output true ''
  exit 0
fi

files=$(git diff --name-only "${DIFF_RANGE:-origin/${BASE_REF:?}...HEAD}")

declare -A areas=()
react=''
while IFS= read -r path; do
  case "$path" in
    tutor-web/apps/tutor-app/src/app/features/admin-users/*) areas[users]=1 ;;
    tutor-web/apps/tutor-app/src/app/features/courses/*|tutor-web/apps/tutor-app/src/app/features/lessons/*|tutor-web/apps/tutor-app/src/app/features/admin-review/*) areas[lessons]=1 ;;
    tutor-web/apps/tutor-app/src/app/features/question*/*) areas[questions]=1 ;;
    tutor-web/apps/tutor-app/src/app/features/practice/*) areas[practice]=1 ;;
    tutor-web/apps/tutor-app/src/app/features/progress/*) areas[progress]=1 ;;
    tutor-web/apps/tutor-app/src/app/features/chat/*) areas[chat]=1 ;;
    tutor-web/apps/tutor-app/src/app/features/notifications/*) areas[notifications]=1 ;;
    tutor-react/*.md) ;;
    tutor-react/src/features/admin-users/*) areas[users]=1; react=1 ;;
    tutor-react/src/features/courses/*|tutor-react/src/features/lessons/*|tutor-react/src/features/admin-review/*) areas[lessons]=1; react=1 ;;
    tutor-react/src/features/question*/*) areas[questions]=1; react=1 ;;
    tutor-react/src/features/practice/*) areas[practice]=1; react=1 ;;
    tutor-react/src/features/progress/*|tutor-react/src/features/students/*) areas[progress]=1; react=1 ;;
    tutor-react/src/features/chat/*) areas[chat]=1; react=1 ;;
    tutor-react/src/features/notifications/*) areas[notifications]=1; react=1 ;;
    tutor-react/*) react=1 ;;
    tutor-api/*|tutor-web/*|infra/*|dev.sh|.github/workflows/e2e.yml|.github/scripts/*e2e-suites.sh)
      output true ''
      exit 0
      ;;
  esac
done <<< "$files"

tags=@smoke
for area in users lessons questions practice progress chat notifications; do
  if [[ -n "${areas[$area]:-}" ]]; then
    tags+=" or (@ui and @area-$area)"
  fi
done
if [[ "$tags" == '@smoke' && -z "$react" ]]; then
  output false ''
else
  output true "$tags"
fi
