#!/usr/bin/env bash
#
# Regenerates every launcher/splash PNG from the brand SVGs.
#
#   npm run icons
#
# Source of truth is assets/brand/*.svg. To change the app's look, edit or
# replace an SVG there and re-run this — never hand-edit the PNGs in
# assets/images/, they are build output and will be overwritten.
#
# The wordmark is not exported: it is live text drawn at runtime
# (components/ui/NookMark.tsx), where the real font is loaded.
#
# Renders with headless Chrome, because the icon uses gradients and a drop
# shadow that ImageMagick's SVG renderer drops. ImageMagick (`convert`) only
# crops the status-bar icon.

set -euo pipefail

cd "$(dirname "$0")/.."

BRAND="assets/brand"
OUT="assets/images"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)}"

if [ -z "$CHROME" ]; then
  echo "error: Chrome or Chromium not found. Install one, or set CHROME=/path/to/it." >&2
  exit 1
fi
if ! command -v convert >/dev/null 2>&1; then
  echo "error: ImageMagick 'convert' not found. Install imagemagick and retry." >&2
  exit 1
fi

mkdir -p "$OUT"

render() {
  local src="$1" dst="$2" size="$3"
  [ -f "$BRAND/$src" ] || { echo "error: $BRAND/$src not found" >&2; exit 1; }
  rm -f "$OUT/$dst"
  # Chrome is noisy on stderr even when it works; the file check is the test.
  "$CHROME" --headless --no-sandbox --disable-gpu --hide-scrollbars \
    --default-background-color=00000000 --window-size="$size,$size" \
    --screenshot="$PWD/$OUT/$dst" "file://$PWD/$BRAND/$src" >/dev/null 2>&1 || true
  [ -s "$OUT/$dst" ] || { echo "error: could not render $src" >&2; exit 1; }
  echo "  $dst  ${size}x${size}"
}

echo "Generating launcher icons from $BRAND …"

# App icon. Full-bleed square: Play and older Android launchers apply their own
# corner mask, so shipping pre-rounded corners here would double-round it.
render tuckaway-icon.svg icon.png 1024

# Splash. The flat mark on its tile, transparent around it — expo-splash-screen
# centres it on the background colour configured in app.json.
render tuckaway-mark.svg splash-icon.png 1024

# Android adaptive icon: the mark over a gradient layer. The foreground already
# carries the 66/108 safe-zone inset.
render tuckaway-adaptive-foreground.svg android-icon-foreground.png 1024
render tuckaway-adaptive-background.svg android-icon-background.png 1024

# Android 13+ themed icon: one flat shape on transparency, tinted by the OS.
render tuckaway-mono.svg android-icon-monochrome.png 1024

# Android status-bar icon. Android uses only the alpha channel here, so the
# flat mark is the right source; cropped tighter because there is no mask.
convert "$OUT/android-icon-monochrome.png" -gravity center -crop 58%x58%+0+0 \
  +repage -resize 96x96 "$OUT/notification-icon.png"
echo "  notification-icon.png  96x96"

echo "Done. Icons written to $OUT/"
echo "Note: a native rebuild is required for launcher/splash changes to appear."
