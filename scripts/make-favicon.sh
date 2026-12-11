#!/usr/bin/env bash
# Turns a square bitmap (512 × 512 px or larger) into the site's favicons and
# points src/index.html and src/index.prod.html at them.
# Requires ImageMagick 7 (`magick`). Usage: scripts/make-favicon.sh image.png
set -euo pipefail

source_image="${1:?usage: scripts/make-favicon.sh image.png}"
root="$(cd "$(dirname "$0")/.." && pwd)"
public="$root/public"

if ! command -v magick >/dev/null; then
  echo "ImageMagick 7 (magick) is required: brew install imagemagick" >&2
  exit 1
fi

read -r width height < <(magick identify -format '%w %h\n' "$source_image")
if [ "$width" != "$height" ]; then
  echo "The image must be square (got ${width}×${height})." >&2
  exit 1
fi
if [ "$width" -lt 512 ]; then
  echo "Warning: ${width} px is small; 512 px or more gives sharper icons." >&2
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

resize() { magick "$source_image" -filter Lanczos -resize "$1x$1" -strip "$2"; }

for size in 16 32 48 64; do resize "$size" "$work/$size.png"; done
magick "$work/16.png" "$work/32.png" "$work/48.png" "$work/64.png" "$public/favicon.ico"
resize 32 "$public/favicon-32.png"
resize 192 "$public/favicon-192.png"
resize 180 "$public/apple-touch-icon.png"
rm -f "$public/favicon.svg"

# Same icon links in both index files (idempotent).
for index in "$root/src/index.html" "$root/src/index.prod.html"; do
  python3 - "$index" <<'PY'
import re, sys
path = sys.argv[1]
html = open(path, encoding='utf-8').read()
html = re.sub(r'[ \t]*<link rel="(?:icon|apple-touch-icon)"[^>]*>\n', '', html)
links = (
    '  <link rel="icon" href="favicon.ico" sizes="any">\n'
    '  <link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">\n'
    '  <link rel="icon" type="image/png" sizes="192x192" href="favicon-192.png">\n'
    '  <link rel="apple-touch-icon" href="apple-touch-icon.png">\n'
)
html = html.replace('</head>', links + '</head>', 1)
open(path, 'w', encoding='utf-8').write(html)
PY
done

echo "Favicons written to public/ and linked from src/index.html and src/index.prod.html."
