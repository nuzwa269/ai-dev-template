#!/usr/bin/env bash
# Installs the project's dependencies. Used by CI, by the loop before Claude works, and by deploy.
# Replace this with your stack's install command, for example `npm ci` or `pip install -r requirements.txt`.
set -euo pipefail
if [ -f package-lock.json ]; then npm ci; fi
if [ -f requirements.txt ]; then python3 -m pip install -r requirements.txt; fi
echo "setup.sh: done"
