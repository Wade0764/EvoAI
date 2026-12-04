#!/bin/bash
# In-memory proof for the claim-name migration. Does not touch the live database.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
PKG="$ROOT/.pglite"
if [ ! -d "$PKG/node_modules/@electric-sql/pglite" ]; then
  mkdir -p "$PKG"
  npm install --prefix "$PKG" @electric-sql/pglite
fi
exec node "$ROOT/claim_keepname_pglite.mjs"
