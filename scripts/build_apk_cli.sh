#!/usr/bin/env bash
# Fast, low-memory standalone Android APK builder using official Android SDK
# build-tools (aapt2 + javac + d8 + zipalign + apksigner) without Gradle daemon overhead.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/var/tmp/android-toolchain/sdk}}"
JAVA_HOME="${JAVA_HOME:-/var/tmp/android-toolchain/jdk}"
BUILD_TOOLS_VERSION="${BUILD_TOOLS_VERSION:-34.0.0}"
PLATFORM_VERSION="${PLATFORM_VERSION:-android-34}"

AAPT2="$ANDROID_SDK_ROOT/build-tools/$BUILD_TOOLS_VERSION/aapt2"
D8="$ANDROID_SDK_ROOT/build-tools/$BUILD_TOOLS_VERSION/d8"
ZIPALIGN="$ANDROID_SDK_ROOT/build-tools/$BUILD_TOOLS_VERSION/zipalign"
APKSIGNER="$ANDROID_SDK_ROOT/build-tools/$BUILD_TOOLS_VERSION/apksigner"
ANDROID_JAR="$ANDROID_SDK_ROOT/platforms/$PLATFORM_VERSION/android.jar"
JAVAC="$JAVA_HOME/bin/javac"
KEYTOOL="$JAVA_HOME/bin/keytool"

export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"

VERSION_CODE="${VERSION_CODE:-4}"
VERSION_NAME="${VERSION_NAME:-1.3.0}"

OUT_DIR="$ROOT_DIR/app/build/outputs/apk/release"
WORK_DIR="$ROOT_DIR/app/build/cli-intermediates"
rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR/compiled_res" "$WORK_DIR/gen" "$WORK_DIR/classes" "$WORK_DIR/dex" "$OUT_DIR"

echo "[1/6] Generating PNG launcher & Leanback TV banner assets..."
python3 "$ROOT_DIR/scripts/generate_assets.py"

echo "[2/6] Compiling resources with aapt2..."
"$AAPT2" compile --dir "$ROOT_DIR/app/src/main/res" -o "$WORK_DIR/compiled_res/res.zip"

"$AAPT2" link \
  -I "$ANDROID_JAR" \
  -A "$ROOT_DIR/app/src/main/assets" \
  --manifest "$ROOT_DIR/app/src/main/AndroidManifest.xml" \
  --java "$WORK_DIR/gen" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  -o "$WORK_DIR/unaligned.apk" \
  "$WORK_DIR/compiled_res/res.zip"

echo "[3/6] Compiling Java sources with javac (release 11 bytecode)..."
mapfile -t JAVA_FILES < <(find "$ROOT_DIR/app/src/main/java" "$WORK_DIR/gen" -name "*.java")
"$JAVAC" \
  -encoding UTF-8 \
  --release 11 \
  -Xlint:all \
  -cp "$ANDROID_JAR" \
  -d "$WORK_DIR/classes" \
  "${JAVA_FILES[@]}"

echo "[4/6] Converting bytecode to DEX with d8..."
mapfile -t CLASS_FILES < <(find "$WORK_DIR/classes" -name "*.class")
"$D8" \
  --release \
  --min-api 26 \
  --lib "$ANDROID_JAR" \
  --output "$WORK_DIR/dex" \
  "${CLASS_FILES[@]}"

echo "[5/6] Packaging & 4-byte aligning APK..."
(cd "$WORK_DIR/dex" && python3 -c '
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "a", compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write("classes.dex", "classes.dex")
' "$WORK_DIR/unaligned.apk")

"$ZIPALIGN" -f -p 4 "$WORK_DIR/unaligned.apk" "$WORK_DIR/aligned.apk"

KEYSTORE="${KEYSTORE_PATH:-$ROOT_DIR/debug.keystore}"
KEY_ALIAS="${KEY_ALIAS:-androiddebugkey}"
KEY_PASS="${KEY_PASS:-android}"

if [ ! -f "$KEYSTORE" ]; then
  echo "Generating deterministic local signing keystore ($KEYSTORE)..."
  "$KEYTOOL" -genkeypair \
    -keystore "$KEYSTORE" \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=FourPlay Open Source, O=FourPlay, C=GB"
fi

FINAL_APK="$OUT_DIR/FourPlay-v${VERSION_NAME}.apk"
echo "[6/6] Signing APK (v1 + v2 + v3 schemes) -> $FINAL_APK"
"$APKSIGNER" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$FINAL_APK" \
  "$WORK_DIR/aligned.apk"

"$APKSIGNER" verify --verbose "$FINAL_APK" | head -n 8
ls -lh "$FINAL_APK"
