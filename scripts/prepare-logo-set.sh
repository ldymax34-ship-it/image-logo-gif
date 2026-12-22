#!/usr/bin/env bash
set -euo pipefail

# Build-time only. The updater and the separate ZIP must contain the same approved PNGs.
folder="$(mktemp -d)"
archive="$folder/logos.zip"
trap 'rm -f "$archive"; rmdir "$folder"' EXIT
curl -fsSL --retry 3 --max-time 90 -o "$archive" \
  https://github.com/ldymax34-ship-it/ldymax34-ship-it-brand-material-workbench-releases/releases/download/preview-mac-candidate/BrandMaterialWorkbench_1.0.0_Logos.zip
node -e "const bytes = require('node:fs').readFileSync(process.argv[1])
  if (require('node:crypto').createHash('sha256').update(bytes).digest('hex') !== 'cf45a3814f0f9426f39a4ef9e8f6782970df4733f604c52c114b74b5e8c3d1db') throw Error('Logo ZIP checksum mismatch')" "$archive"
if [[ "${RUNNER_OS:-}" == Windows ]]; then
  LOGO_ARCHIVE="$(cygpath -w "$archive")" pwsh -NoProfile -NonInteractive -Command     'Expand-Archive -LiteralPath $env:LOGO_ARCHIVE -DestinationPath src/core/brand/bundled -Force -ErrorAction Stop'
else
  unzip -oq "$archive" zh.png tw.png jr.png kr.png en.png -d src/core/brand/bundled
fi
for locale in zh tw jr kr en; do test -s "src/core/brand/bundled/$locale.png"; done
