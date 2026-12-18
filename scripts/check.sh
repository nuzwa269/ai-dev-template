#!/usr/bin/env bash
# The project's quality gate: lint or typecheck, unit tests, build. CI, the loop and deploy all run it,
# and a loop PR can only merge when it passes. The first roadmap batch replaces the placeholder below.
set -euo pipefail

if [ -f package.json ]; then
  npm run --if-present lint
  npm run --if-present typecheck
  npm test --if-present
  npm run --if-present build
  exit 0
fi

echo "check.sh: no project checks are configured yet (placeholder passes)."
echo "The first roadmap batch must replace this with real checks."
