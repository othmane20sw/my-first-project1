#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Khassek Node.js: nzzel LTS mn https://nodejs.org/en/download o 3awd."
  exit 1
fi
exec node start.js
