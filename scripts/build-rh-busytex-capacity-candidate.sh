#!/usr/bin/env bash
# Experimental engine pair only: no ISO, no production assets, no deployment.
set -euo pipefail
if [[ $# != 2 ]]; then echo 'Usage: bash scripts/build-rh-busytex-capacity-candidate.sh NEW_WORK_DIR NEW_OUTPUT_DIR' >&2; exit 2; fi
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work="$(realpath -m "$1")"
out="$(realpath -m "$2")"
[[ "$work" != "$out" && "$work/" != "$out/"* && "$out/" != "$work/"* ]]
[[ ! -e "$work" && ! -e "$out" ]]
command -v emcc >/dev/null
emcc --version | head -n 1 | grep -E '(^|[^0-9])5\.0\.4([^0-9]|$)'
mkdir "$work" "$out"
cd "$work"
git init -q
git fetch --depth=1 https://github.com/TeXlyre/texlyre-busytex-build.git 46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86
git checkout --detach FETCH_HEAD
test "$(git rev-parse HEAD)" = 46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86
test "$(git hash-object Makefile)" = d332e4a6a901393c5df204f77113f07451909a2b
mkdir -p source
git init -q source/texlive
git -C source/texlive fetch --depth=1 https://github.com/TeX-Live/texlive-source.git f26cc5ed05a1f784d1e694fe5b9cfc3ce992c03d
git -C source/texlive checkout --detach FETCH_HEAD
test "$(git -C source/texlive rev-parse HEAD)" = f26cc5ed05a1f784d1e694fe5b9cfc3ce992c03d
find source/texlive -path source/texlive/.git -prune -o -print > source/texlive.txt
fetch_verified(){
 local url="$1" hash="$2" dest="$3"
 curl --fail --location --retry 3 --max-time 300 "$url" -o "$dest"
 printf '%s  %s\n' "$hash" "$dest" | sha256sum -c -
}
# Expat hash from CPython SBOM (same upstream archive), fontconfig from upstream release metadata.
fetch_verified https://github.com/libexpat/libexpat/releases/download/R_2_5_0/expat-2.5.0.tar.gz 6b902ab103843592be5e99504f846ec109c1abb692e85347587f237a4ffa1033 source/expat.tar.gz
fetch_verified https://github.com/TeXlyre/texlyre-busytex-build/releases/download/fontconfig-2.13.96/fontconfig-2.13.96.tar.gz dbabc038d41cfc3f14da1b173ae103ba7cc678efb17e091b9e801c6286b3f684 source/fontconfig.tar.gz
for name in expat fontconfig; do
 mkdir "source/$name"
 tar -xzf "source/$name.tar.gz" -C "source/$name" --strip-components=1
 find "source/$name" > "source/$name.txt"
done
native_url=https://github.com/TeXlyre/texlyre-busytex-build/releases/download/build_native_65ee595ef82aa3dd324db210cd0d2827cc0d426e_31380263152_1
native=build/native/texlive/texk/web2c
mkdir -p "$native/web2c" build/native/texlive/libs/icu/icu-build/bin build/native/texlive/libs/freetype2/ft-build
while read -r hash name subdir; do
 fetch_verified "$native_url/$name" "$hash" "$native/$subdir/$name"
 chmod +x "$native/$subdir/$name"
done <<'NATIVE'
91adc69dc6dd1b683edc0fc1ade539e059d4078e0a9a6acd0e6b1faa615a1c8a ctangle .
85333e28f9f9523e87cd91da14cf83b1f2516b73252310bd362b936f8f198d86 ctangleboot .
63226eedb465ae051d1d6673d74827d6163d004d4d2799abfb532b1df85b5774 otangle .
39d530f1ff639ad066ab9b8c49ca1b01e81613f06fe2c15cda7a61604546a183 tangle .
5eff00e7ccfe461f737190061ca355e23d17e89e1215e665066150810a370df4 tangleboot .
47ddb74f650b47f558362a84aa20b36004e536a2d606bd1933b075817546fb59 tie .
e6f7690df23f1e527bab7b1191398eba76cf2847eb070c5411642152af2e8c70 fixwrites web2c
f581ce2dda45e355d1d9437bf56b20a79f51ae0172b27e65201b04c2dcb9f02b makecpool web2c
3ec7e1f7474fa5ef2f8e6b3c219227d82ff7c4420e3ab7725fdd4697956ba452 splitup web2c
b6fa26355ed927e6a9956b970f666614ba44eaf796b94b16b51a047d74ad7627 web2c web2c
NATIVE
for name in icupkg pkgdata; do
 ln -s "$(command -v "$name")" "build/native/texlive/libs/icu/icu-build/bin/$name"
done
# Link only: do not rebuild TeX Live packages or claim old formats compatible.
make -j4 MAXIMUM_MEMORY=1073741824 build/wasm/texlive.configured
make -j4 MAXIMUM_MEMORY=1073741824 build/wasm/texlivedependencies
make -j4 MAXIMUM_MEMORY=1073741824 build/wasm/busytexapplets
make -j4 MAXIMUM_MEMORY=1073741824 build/wasm/busytex.js
node "$repo_root/scripts/verify-rh-busytex-memory.mjs" build/wasm/busytex.wasm 1073741824 | tee "$out/memory-report.txt"
cp build/wasm/busytex.js build/wasm/busytex.wasm "$out/"
(cd "$out"; sha256sum busytex.js busytex.wasm > SHA256SUMS)
printf '%s\n' 'Experimental linked engine pair only. No format compatibility, browser or release readiness asserted.' > "$out/SCOPE.txt"
