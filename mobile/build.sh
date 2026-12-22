#!/bin/bash
# Builds the web game once and puts the same files into both phone apps. Usage: mobile/build.sh [ios] [android]; nothing is uploaded.
set -euo pipefail
cd "$(dirname "$0")/.."; ROOT=$PWD; WANT=" ${*:-ios android} "
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}" ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
(cd web && node tools/release.mjs release)
if [[ $WANT == *" ios "* ]]; then
  (cd mobile/ios && xcodegen generate -q && xcodebuild -project Afterlight.xcodeproj -scheme Afterlight -configuration Debug -destination 'generic/platform=iOS Simulator' -derivedDataPath build -quiet build CODE_SIGNING_ALLOWED=NO)
  echo "iOS: mobile/ios/build/Build/Products/Debug-iphonesimulator/Afterlight.app"
fi
if [[ $WANT == *" android "* ]]; then
  mkdir -p mobile/android/game/src/main/assets; rsync -a --delete web/release/ mobile/android/game/src/main/assets/game/
  mobile/android/gradlew -p mobile/android -q :app:assembleDebug
  echo "Android: mobile/android/app/build/outputs/apk/debug/app-debug.apk"
fi
