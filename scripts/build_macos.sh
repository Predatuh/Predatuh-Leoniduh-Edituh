#!/bin/bash
# Builds Predatuh Leoniduh Edituh for the Mac it runs on (Apple Silicon or Intel):
#   build_out/dist/PredatuhLeoniduhEdituh.app                                       the app
#   build_out/installer/PredatuhLeoniduhEdituh-<version>-macOS-<AppleSilicon|Intel>.dmg   what people download
# Needs Python 3.10+ (python.org or Homebrew). The rest goes into .venv on the first run.
#
# Signing (Dec 15, Tanner has an Apple Developer account):
#   SIGN_ID="Developer ID Application: Name (TEAMID)"   signs every binary with the hardened runtime, then the app and
#                                                        the disk image. Without it the app is signed ad hoc (it runs,
#                                                        but macOS asks people to allow it in Privacy & Security once).
#   Notarizing (with SIGN_ID), either
#     NOTARY_KEY=<path to AuthKey_XXXX.p8> NOTARY_KEY_ID=<key id> NOTARY_ISSUER=<issuer id>   (App Store Connect API key)
#     NOTARY_APPLE_ID=<apple id email> NOTARY_PASSWORD=<app-specific password> NOTARY_TEAM_ID=<team id>
#   sends the app and then the disk image to Apple and staples the tickets, so the app opens like any other.
# GitHub Actions runs this with CI=true (.github/workflows/release.yml), the secrets turned into these variables.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
PY="${PYTHON:-python3}"
NAME=PredatuhLeoniduhEdituh
BUNDLE_ID=com.predatuh.leoniduhedituh

[ -x .venv/bin/python ] || "$PY" -m venv .venv
if ! .venv/bin/python -c "import psutil, cryptography, PyInstaller, webview" 2>/dev/null; then
  echo "Installing what the build needs..."
  .venv/bin/python -m pip install -q --no-cache-dir --upgrade pip
  .venv/bin/python -m pip install -q --no-cache-dir -r requirements.txt -r requirements-desktop.txt
fi
VERSION=$(.venv/bin/python -c "import json; print(json.load(open('ple.json'))['version'])")
case "$(uname -m)" in arm64) CHIP=AppleSilicon ;; *) CHIP=Intel ;; esac
echo "Predatuh Leoniduh Edituh $VERSION for macOS ($CHIP)"

# Live code (as build_windows.bat): a local build remembers this folder; not for GitHub builds.
mkdir -p build_out
rm -f build_out/ple-build.json
BUILDINFO=()
if [ "${CI:-}" != "true" ]; then
  .venv/bin/python -c "import json, os; json.dump({'devFolder': os.getcwd()}, open(os.path.join('build_out', 'ple-build.json'), 'w'))"
  BUILDINFO=(--add-data "$ROOT/build_out/ple-build.json:.")
fi
EXTRA=()
for f in "$ROOT"/engine/*.json; do EXTRA+=(--add-data "$f:."); done

echo "Building the app..."
.venv/bin/python -m PyInstaller "$ROOT/engine/desktop.py" --name "$NAME" --windowed --onedir --noconfirm --clean \
  --icon "$ROOT/assets/icon.icns" --osx-bundle-identifier "$BUNDLE_ID" \
  --distpath "$ROOT/build_out/dist" --workpath "$ROOT/build_out/work" --specpath "$ROOT/build_out" \
  --paths "$ROOT/engine" \
  --add-data "$ROOT/vendor:vendor" --add-data "$ROOT/ui:ui" --add-data "$ROOT/engine/workers:engine/workers" \
  --add-data "$ROOT/ple.json:." ${BUILDINFO[@]+"${BUILDINFO[@]}"} \
  --add-data "$ROOT/NOTICE:." --add-data "$ROOT/LICENSE:." --add-data "$ROOT/CREDITS.md:." --add-data "$ROOT/README.md:." \
  --hidden-import main --hidden-import app --hidden-import pleshell --hidden-import pleupdate --hidden-import money --hidden-import garlic --hidden-import selftest \
  --hidden-import savedit --hidden-import statnames --hidden-import community --hidden-import mybuilds --hidden-import premades --hidden-import difflib --hidden-import vehicleshare \
  --hidden-import sqlite3 --hidden-import ipaddress --hidden-import select --hidden-import uuid --hidden-import hashlib \
  --hidden-import tempfile --hidden-import argparse --hidden-import contextlib --hidden-import stat --hidden-import zipfile \
  --hidden-import runpy --hidden-import urllib.parse \
  --collect-all cryptography --collect-all psutil --collect-all webview \
  "${EXTRA[@]}"

APP="$ROOT/build_out/dist/$NAME.app"
PLIST="$APP/Contents/Info.plist"
plutil -replace CFBundleDisplayName -string "Predatuh’s Leoniduh Edituh" "$PLIST"
plutil -replace CFBundleShortVersionString -string "$VERSION" "$PLIST"
plutil -replace CFBundleVersion -string "$VERSION" "$PLIST"
# macOS asks once before the app may reach the PS5 on the home network (pairing, download, send-back)
plutil -replace NSLocalNetworkUsageDescription -string "Finds your PS5 on your home network and moves your saves to and from it." "$PLIST"
# the window shows the editor's own page from this Mac (http://127.0.0.1)
plutil -replace NSAppTransportSecurity -json '{"NSAllowsLocalNetworking": true}' "$PLIST"
plutil -replace NSHighResolutionCapable -bool true "$PLIST"

ENT="$ROOT/installer/macos-entitlements.plist"
if [ -n "${SIGN_ID:-}" ]; then
  echo "Signing with: $SIGN_ID"
  KC=()
  [ -n "${SIGN_KEYCHAIN:-}" ] && KC=(--keychain "$SIGN_KEYCHAIN")
  sign() { codesign --force --timestamp --options runtime --entitlements "$ENT" --sign "$SIGN_ID" ${KC[@]+"${KC[@]}"} "$@"; }
  # inside out: every Mach-O file, then the frameworks, then the app itself
  while IFS= read -r -d '' f; do
    if file -b "$f" | grep -q 'Mach-O'; then sign "$f"; fi
  done < <(find "$APP/Contents" -type f ! -path "$APP/Contents/MacOS/$NAME" -print0)
  while IFS= read -r -d '' fw; do sign "$fw"; done < <(find "$APP/Contents" -type d -name '*.framework' -print0)
  sign "$APP"
else
  echo "No SIGN_ID: signing ad hoc (macOS will ask people to allow the app once)."
  codesign --force --deep --sign - "$APP"
fi
codesign --verify --deep --strict "$APP"

notarize() {   # $1 = a .zip or .dmg; waits for Apple's answer and shows the log when it's refused
  local args
  if [ -n "${NOTARY_KEY:-}" ]; then
    args=(--key "$NOTARY_KEY" --key-id "$NOTARY_KEY_ID" --issuer "$NOTARY_ISSUER")
  else
    args=(--apple-id "$NOTARY_APPLE_ID" --password "$NOTARY_PASSWORD" --team-id "$NOTARY_TEAM_ID")
  fi
  local out id status
  out=$(xcrun notarytool submit "$1" "${args[@]}" --wait --output-format json) || true
  echo "$out"
  id=$(echo "$out" | /usr/bin/python3 -c "import json,sys; print(json.load(sys.stdin).get('id',''))" 2>/dev/null || true)
  status=$(echo "$out" | /usr/bin/python3 -c "import json,sys; print(json.load(sys.stdin).get('status',''))" 2>/dev/null || true)
  if [ "$status" != "Accepted" ]; then
    [ -n "$id" ] && xcrun notarytool log "$id" "${args[@]}" || true
    echo "Apple didn't notarize $1 (status: ${status:-unknown})."
    return 1
  fi
}
NOTARIZE=false
if [ -n "${SIGN_ID:-}" ] && { [ -n "${NOTARY_KEY:-}" ] || [ -n "${NOTARY_APPLE_ID:-}" ]; }; then NOTARIZE=true; fi
if $NOTARIZE; then
  echo "Notarizing the app..."
  ditto -c -k --keepParent "$APP" "$ROOT/build_out/notarize-app.zip"
  notarize "$ROOT/build_out/notarize-app.zip"
  xcrun stapler staple "$APP"
  rm -f "$ROOT/build_out/notarize-app.zip"
fi

echo "Building the disk image..."
mkdir -p build_out/installer
DMG="$ROOT/build_out/installer/$NAME-$VERSION-macOS-$CHIP.dmg"
STAGE=$(mktemp -d)
ditto "$APP" "$STAGE/$NAME.app"
ln -s /Applications "$STAGE/Applications"
cp "$ROOT/installer/mac-READ-ME.txt" "$STAGE/READ ME - How to open.txt"   # Dec 16: the first-open steps (not notarized yet)
rm -f "$DMG"
hdiutil create -volname "Predatuh’s Leoniduh Edituh $VERSION" -srcfolder "$STAGE" -ov -format UDZO "$DMG" >/dev/null
rm -rf "$STAGE"
if [ -n "${SIGN_ID:-}" ]; then
  codesign --force --timestamp --sign "$SIGN_ID" ${KC[@]+"${KC[@]}"} "$DMG"
fi
if $NOTARIZE; then
  echo "Notarizing the disk image..."
  notarize "$DMG"
  xcrun stapler staple "$DMG"
fi
echo
echo "Done:"
echo "  Disk image: $DMG"
echo "  App: $APP"
echo "  Signed: $([ -n "${SIGN_ID:-}" ] && echo "yes ($SIGN_ID)" || echo "ad hoc")  Notarized: $NOTARIZE"
