#!/usr/bin/env bash
# Build the static site for GitHub Pages: the frontend plus the Python game
# package, which the browser runs itself (Pyodide). Usage: scripts/build_pages.sh [out_dir]
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:-_site}"
mkdir -p "$out/py/oanquan"
cp -R frontend/. "$out/"
for f in __init__ engine bots session tutorial web; do
  cp "backend/oanquan/$f.py" "$out/py/oanquan/"
done
touch "$out/.nojekyll"
echo "Built $out"
