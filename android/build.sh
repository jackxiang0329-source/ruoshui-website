#!/usr/bin/env bash
# Required environment: ANDROID_SDK_ROOT, SQRS_SIGNING_KEYSTORE, SQRS_SIGNING_PASSWORD_FILE.
# Optional: ANDROID_BUILD_TOOLS (default 35.0.0), ECJ_JAR, SQRS_SIGNING_ALIAS.
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_SDK_ROOT:?Set ANDROID_SDK_ROOT to your Android SDK}"
signing_key="${SQRS_SIGNING_KEYSTORE:?Set SQRS_SIGNING_KEYSTORE to the existing release keystore}"
password_file="${SQRS_SIGNING_PASSWORD_FILE:?Set SQRS_SIGNING_PASSWORD_FILE to the release password file}"
build_tools="$sdk/build-tools/${ANDROID_BUILD_TOOLS:-35.0.0}"
platform="$sdk/platforms/android-35/android.jar"
version="$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' app/AndroidManifest.xml)"
out="out/SQRS-Chat-Android-$version.apk"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/classes" out
java_sources=(app/java/com/sqrs/chat/*.java)
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -8 -proc:none -warn:none -cp "$platform" -d "$stage/classes" "${java_sources[@]}"
else
  javac --release 8 -classpath "$platform" -d "$stage/classes" "${java_sources[@]}"
fi
"$build_tools/d8" --min-api 26 --lib "$platform" --output "$stage" "$stage"/classes/com/sqrs/chat/*.class
"$build_tools/aapt2" compile --dir app/res -o "$stage/resources.zip"
"$build_tools/aapt2" link --manifest app/AndroidManifest.xml -I "$platform" -A app/assets -o "$stage/unsigned.apk" "$stage/resources.zip"
python3 - "$stage" <<'PY'
from pathlib import Path
from sys import argv
from zipfile import ZipFile, ZIP_DEFLATED

stage = Path(argv[1])
with ZipFile(stage / "unsigned.apk", "a", compression=ZIP_DEFLATED) as archive:
    archive.write(stage / "classes.dex", "classes.dex")
PY
"$build_tools/zipalign" -f -P 16 4 "$stage/unsigned.apk" "$stage/aligned.apk"
"$build_tools/apksigner" sign --ks "$signing_key" --ks-key-alias "${SQRS_SIGNING_ALIAS:-sqrs-chat}" \
  --ks-pass "file:$password_file" --v4-signing-enabled false --out "$out" "$stage/aligned.apk"
"$build_tools/apksigner" verify --verbose "$out"
printf 'APK: %s/%s\n' "$PWD" "$out"
