#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf "$ROOT_DIR/android/app/src/main/assets/www"
mkdir -p "$ROOT_DIR/android/app/src/main/assets/www"
cp -R "$ROOT_DIR/web/"* "$ROOT_DIR/android/app/src/main/assets/www/"
echo "Web assets synced to android/app/src/main/assets/www/"
