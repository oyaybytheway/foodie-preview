#!/usr/bin/env bash
# Build the folder that gets uploaded to Cloudflare Pages / the preview repo: ONLY public site files.
# Never upload the repo root: keep worker code, tests, screenshots and notes out of the public site.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-site-out}"
rm -rf "$OUT" && mkdir -p "$OUT"
cp index.html config.js closed-places.js whats-new.js members.js boost.js members.css manifest.json sw.js _headers "$OUT"/
cp -r icons images "$OUT"/
echo "built $OUT"; ls "$OUT"
