#!/usr/bin/env bash
# Build the folder that gets uploaded to Cloudflare Pages / the preview repo: ONLY public site files.
# Never upload the repo root: keep worker code, tests, screenshots and notes out of the public site.
# Pages Functions (functions/_middleware.js) are NOT copied: wrangler bundles them from ./functions
# when `wrangler pages deploy site-out` is run from the repo root.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-site-out}"
rm -rf "$OUT" && mkdir -p "$OUT"
cp index.html config.js closed-places.js whats-new.js members.js boost.js members.css legal.css privacy.html terms.html refunds.html manifest.json sw.js _headers "$OUT"/
cp -r icons images assets "$OUT"/
echo "built $OUT"; ls "$OUT"
