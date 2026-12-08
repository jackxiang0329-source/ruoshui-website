#!/usr/bin/env bash
# Isolated source rebuild candidate. Never install into the deployed asset tree.
set -euo pipefail
: "${RUNNER_TEMP:?}" "${GITHUB_WORKSPACE:?}"
work="$RUNNER_TEMP/rhmath-busytex-source"
out="$RUNNER_TEMP/rhmath-busytex-capacity"
commit=d45c17bf9e9cff60b1092024730561b51777d453
native_release=build_native_65ee595ef82aa3dd324db210cd0d2827cc0d426e_31380263152_1
test ! -e "$work" && test ! -e "$out"
mkdir "$work" "$out"
git -C "$work" init
git -C "$work" remote add origin https://github.com/TeXlyre/texlyre-busytex-build.git
git -C "$work" fetch --depth=1 origin "$commit"
git -C "$work" checkout --detach FETCH_HEAD
test "$(git -C "$work" rev-parse HEAD)" = "$commit"
cd "$work"
grep -Eq '^MAXIMUM_MEMORY[[:space:]]*=[[:space:]]*603979776([[:space:]]|$)' Makefile
grep -F -- '-sMAXIMUM_MEMORY=$(MAXIMUM_MEMORY)' Makefile
emcc --version
# Use the exact upstream native helper release and verify every downloaded executable before use.
mkdir -p build/native/texlive/texk/web2c/web2c build/native/texlive/libs/icu/icu-build/bin
while read -r digest name; do
  case "$name" in
    busytex|busytex.tar) dest="build/native/$name" ;;
    ctangle|ctangleboot|otangle|tangle|tangleboot|tie) dest="build/native/texlive/texk/web2c/$name" ;;
    fixwrites|makecpool|splitup|web2c) dest="build/native/texlive/texk/web2c/web2c/$name" ;;
    *) exit 1 ;;
  esac
  curl --fail --location --retry 2 --connect-timeout 30 --max-time 300 --output "$dest" "https://github.com/TeXlyre/texlyre-busytex-build/releases/download/$native_release/$name"
  printf '%s  %s\n' "$digest" "$dest" | sha256sum --check -
  if [[ "$name" != busytex.tar ]]; then chmod 755 "$dest"; fi
done <<'HASHES'
bb1ceebf056fe84dee0dfa4b5c7900cdc5b35375d0b94eb7970eeb2d22e9d980 busytex
bddb19bb7ad386b429b15dcbc2bca0fb37c8191236434fe6f501fa770a96f0f2 busytex.tar
91adc69dc6dd1b683edc0fc1ade539e059d4078e0a9a6acd0e6b1faa615a1c8a ctangle
85333e28f9f9523e87cd91da14cf83b1f2516b73252310bd362b936f8f198d86 ctangleboot
e6f7690df23f1e527bab7b1191398eba76cf2847eb070c5411642152af2e8c70 fixwrites
f581ce2dda45e355d1d9437bf56b20a79f51ae0172b27e65201b04c2dcb9f02b makecpool
63226eedb465ae051d1d6673d74827d6163d004d4d2799abfb532b1df85b5774 otangle
3ec7e1f7474fa5ef2f8e6b3c219227d82ff7c4420e3ab7725fdd4697956ba452 splitup
39d530f1ff639ad066ab9b8c49ca1b01e81613f06fe2c15cda7a61604546a183 tangle
5eff00e7ccfe461f737190061ca355e23d17e89e1215e665066150810a370df4 tangleboot
47ddb74f650b47f558362a84aa20b36004e536a2d606bd1933b075817546fb59 tie
b6fa26355ed927e6a9956b970f666614ba44eaf796b94b16b51a047d74ad7627 web2c
HASHES
ln -s "$(command -v icupkg)" build/native/texlive/libs/icu/icu-build/bin/icupkg
ln -s "$(command -v pkgdata)" build/native/texlive/libs/icu/icu-build/bin/pkgdata
# Upstream make wasm includes full TeX Live data/format rebuilding after the link.
# This first candidate isolates the source link, not a compatible data package or release.
make source/texlive.txt build/versions.txt EMSCRIPTEN_VERSION=5.0.4
make -j4 build/native/texlive.configured
make -j4 build/wasm/texlive.configured
make -j4 build/wasm/texlivedependencies
make -j4 -C build/native/texlive/texk/web2c tangleboot ctangle otangle tangle tie
make -j4 -C build/native/texlive/texk/web2c/web2c fixwrites makecpool splitup web2c
make -j4 build/wasm/busytexapplets
make -j4 MAXIMUM_MEMORY=805306368 build/wasm/busytex.js
test -s build/wasm/busytex.js && test -s build/wasm/busytex.wasm
cp build/wasm/busytex.js build/wasm/busytex.wasm build/versions.txt LICENSE "$out/"
git archive --format=tar.gz --prefix=busytex-build/ HEAD > "$out/upstream-source.tar.gz"
# Actual compile candidate identity, not proof of browser compilation or source reproducibility.
python3 "$GITHUB_WORKSPACE/scripts/verify-rhmath-busytex-capacity-candidate.py" "$out"
