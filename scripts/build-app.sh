#!/usr/bin/env bash
# app/ SwiftPM paketini derleyip build/PianoTutor.app paketini üretir.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONFIG="${CONFIG:-release}"
APP="$ROOT/build/PianoTutor.app"

swift build -c "$CONFIG" --package-path "$ROOT/app"
BIN="$(swift build -c "$CONFIG" --package-path "$ROOT/app" --show-bin-path)/PianoTutor"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/PianoTutor"
cp -R "$ROOT/app/Resources/web" "$APP/Contents/Resources/web"
[ -f "$ROOT/app/Resources/AppIcon.icns" ] || swift "$ROOT/scripts/make-icon.swift" "$ROOT/app/Resources/AppIcon.icns"
cp "$ROOT/app/Resources/AppIcon.icns" "$APP/Contents/Resources/AppIcon.icns"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>PianoTutor</string>
  <key>CFBundleDisplayName</key><string>PianoTutor</string>
  <key>CFBundleIdentifier</key><string>local.pianotutor</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundleExecutable</key><string>PianoTutor</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSPrincipalClass</key><string>NSApplication</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>LSApplicationCategoryType</key><string>public.app-category.music</string>
</dict>
</plist>
PLIST
codesign --force --sign - "$APP" >/dev/null
echo "Hazır: $APP"
