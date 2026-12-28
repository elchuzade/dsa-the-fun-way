#!/bin/sh
# Deploys the game as its own Vercel project: https://dsa-the-fun-way.vercel.app/dsa-the-fun-way
# elchuzade.com/dsa-the-fun-way shows it through a rewrite, see LINKING.md.
# Bump VERSION in sw.js first when files changed. Run: sh deploy.sh
set -e
cd "$(dirname "$0")"
PATH="$HOME/.local/node/bin:$PATH"
OUT=.deploy                       # what gets uploaded; rebuilt every time
AT=/dsa-the-fun-way               # the path the game lives at
rm -rf "$OUT$AT"
mkdir -p "$OUT$AT"
cp -R index.html manifest.webmanifest sw.js css js assets icons "$OUT$AT/"
# Fixed addresses, so the game works with and without a slash at the end.
sed -i '' "s|<meta charset=\"utf-8\">|&<base href=\"$AT/\">|" "$OUT$AT/index.html"
sed -i '' "s|\"start_url\": \"./\"|\"start_url\": \"$AT\"|; s|\"scope\": \"./\"|\"scope\": \"$AT\"|" "$OUT$AT/manifest.webmanifest"
grep -q "<base href=\"$AT/\">" "$OUT$AT/index.html"
grep -q "\"scope\": \"$AT\"" "$OUT$AT/manifest.webmanifest"
# Every room has its own address; they all open the same page (js/engine/address.js).
cat > $OUT/vercel.json <<JSON
{
  "redirects": [{ "source": "/", "destination": "$AT", "permanent": false }],
  "rewrites": [
    { "source": "$AT/:room([A-Za-z-]+)", "destination": "$AT/index.html" },
    { "source": "$AT/:room([A-Za-z-]+)/", "destination": "$AT/index.html" },
    { "source": "$AT/:room([A-Za-z-]+)/:approach([A-Za-z-]+)", "destination": "$AT/index.html" },
    { "source": "$AT/:room([A-Za-z-]+)/:approach([A-Za-z-]+)/", "destination": "$AT/index.html" }
  ],
  "headers": [{ "source": "$AT/sw.js", "headers": [{ "key": "Service-Worker-Allowed", "value": "$AT" }] }]
}
JSON
cd $OUT
[ -f .vercel/project.json ] || vercel link --yes --project dsa-the-fun-way --scope elchuzade-gmailcoms-projects
vercel deploy --prod --yes --scope elchuzade-gmailcoms-projects
