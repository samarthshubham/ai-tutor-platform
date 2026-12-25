#!/usr/bin/env bash
set -euo pipefail

dev_sh="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)/dev.sh"
failures=0

choose() {
  local interactive=$1 input=$2
  shift 2
  env "$@" bash -c '
    source "$1"
    if [[ "$2" == yes ]]; then menu_is_interactive() { true; }; else menu_is_interactive() { false; }; fi
    choose_frontend
    echo "chosen=$chosen_frontend service=$(frontend_service "$chosen_frontend")"
  ' _ "$dev_sh" "$interactive" <<<"$input" 2>&1
}

expect() {
  local name=$1 expected_status=$2 expected_text=$3 actual_status=0 output
  shift 3
  output=$(choose "$@") || actual_status=$?
  if [[ "$actual_status" != "$expected_status" || "$output" != *"$expected_text"* ]]; then
    printf 'FAIL %s\n  expected status %s and text: %s\n  got status %s and output:\n%s\n' \
      "$name" "$expected_status" "$expected_text" "$actual_status" "$output" >&2
    failures=$((failures + 1))
  fi
}

expect "1 starts Angular" 0 "chosen=angular service=tutor-app" yes "1"
expect "2 starts React" 0 "chosen=react service=tutor-react" yes "2"
expect "Enter starts Angular" 0 "chosen=angular service=tutor-app" yes ""
expect "menu text is shown" 0 $'Select frontend framework:\n\n1. Angular\n2. React' yes "1"
expect "invalid then 2 asks again" 0 "'x' is not a choice" yes $'x\n2'
expect "invalid then 2 starts React" 0 "chosen=react" yes $'x\n2'
expect "three invalid choices exit" 1 "no valid choice after 3 attempts" yes $'x\n3\nabc'
expect "FRONTEND=react skips the menu" 0 "chosen=react service=tutor-react" yes "" FRONTEND=react
expect "FRONTEND=angular skips the menu" 0 "chosen=angular" yes "2" FRONTEND=angular
expect "bad FRONTEND fails" 1 "FRONTEND must be one of: angular react (got 'vue')" yes "" FRONTEND=vue
expect "no terminal starts Angular" 0 "chosen=angular service=tutor-app" no "2"

eof_status=0
eof_output=$(bash -c 'source "$1"; menu_is_interactive() { true; }; choose_frontend' _ "$dev_sh" </dev/null 2>&1) || eof_status=$?
if [[ "$eof_status" != 1 || "$eof_output" != *"no valid choice after 3 attempts"* ]]; then
  printf 'FAIL end of input exits\n  got status %s and output:\n%s\n' "$eof_status" "$eof_output" >&2
  failures=$((failures + 1))
fi

if ((failures > 0)); then
  printf '%s dev.sh frontend checks failed.\n' "$failures" >&2
  exit 1
fi
printf 'All dev.sh frontend checks passed.\n'
