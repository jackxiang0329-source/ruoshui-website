#!/usr/bin/env bash
# Only for isolated acceptance runners. No production tree, credentials or manuscript.
set -euo pipefail
cd "$(dirname "$0")"
if [[ $# != 1 || "$1" != /* || -e "$1" ]]; then
  echo 'Usage: stage-texlive-resource.sh NEW_ABSOLUTE_DIRECTORY' >&2
  exit 2
fi
out="$1"
mkdir -m 755 "$out"
mkdir -m 755 "$out/texmf-dist"
# This exact distribution was used by successful Xe/Lua PDF generation in
# run 47780583953. Do not silently move to a different distribution revision.
image=texlive/texlive@sha256:eab4fd9417b9cbbdf2bc4e74cba339b8430c74efe35232ec95eb648119ca5064
docker pull "$image"
image_id="$(docker image inspect --format '{{.Id}}' "$image")"
docker image inspect --format '{{json .RepoDigests}}' "$image"
docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$image" | grep -Fx "$image"
printf '%s\n%s\n' "$image" "$image_id" > "$out/image-identity.txt"
# Resolve the pulled image once; use only that local image ID for extraction.
# Obtain real installation paths and validate the native release. No synthetic marker.
dist="$(docker run --rm --network none --entrypoint kpsewhich "$image_id" -var-value=TEXMFDIST)"
root="$(docker run --rm --network none --entrypoint kpsewhich "$image_id" -var-value=TEXMFROOT)"
[[ "$dist" = /*/texmf-dist && "$root" = /* && "$dist" == "$root/texmf-dist" ]]
docker run --rm --network none --entrypoint cat "$image_id" "$root/release-texlive.txt" > "$out/release-texlive.txt"
grep -Fx 'TeX Live (https://tug.org/texlive) version 2026' "$out/release-texlive.txt"
if [[ "${RHMATH_STAGE_PACKAGE_DB:-0}" == 1 ]]; then
  docker run --rm --network none --read-only --cap-drop ALL --entrypoint cat "$image_id" "$root/tlpkg/texlive.tlpdb" > "$out/texlive.tlpdb"
  test -s "$out/texlive.tlpdb"
fi
for engine in xelatex lualatex; do
  version="$(docker run --rm --network none --entrypoint "$engine" "$image_id" --version)"
  printf '%s\n' "$version"
  grep -F 'TeX Live 2026' <<< "$version" >/dev/null
done
# Copy only the trusted distribution tree; exclude documentation and package sources.
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  --entrypoint tar "$image_id" -C "$dist" --exclude='./doc' --exclude='./source' -cf - . \
  | tar --no-same-owner --no-same-permissions -xf - -C "$out/texmf-dist"
generator="$out/build_font_index.py"
curl --fail --location --retry 3 --max-time 120 \
  https://raw.githubusercontent.com/TeXlyre/texlyre-busytex-build/d45c17bf9e9cff60b1092024730561b51777d453/scripts/build_font_index.py \
  -o "$generator"
[[ "$(git hash-object "$generator")" == 347cc16945ec3ab24f787be9c2edd51aa8d01193 ]]
python_bin="${RHMATH_RESOURCE_PYTHON:-python3}"
"$python_bin" "$generator" --texmf-dist "$out/texmf-dist" --output "$out/texmf-dist/busytex-fontindex.txt"
# All existing service gates must accept the real tree before exposing any resource.
"$python_bin" -B - "$out" <<'PY'
import json, sys
from pathlib import Path
from texlive_server import build_index, engine_index, readiness, ENGINE_TEX_ORDER
root = Path(sys.argv[1])
tree = root / 'texmf-dist'
collisions = {}
index = build_index(tree, collisions)
indexes = {engine: engine_index(index, collisions, tree, engine) for engine in ENGINE_TEX_ORDER}
# Preflight uses all real engine routes, while the public health schema remains unchanged.
for engine, routed in indexes.items():
    report = readiness(routed, root / 'release-texlive.txt', indexes['xe'])
    print(json.dumps({'engine': engine, 'health': report}, ensure_ascii=False))
PY
chmod -R a+rX "$out/texmf-dist"
chmod a+r "$out/release-texlive.txt"
"$python_bin" -B resource_integrity.py write "$out/texmf-dist" "$out/release-texlive.txt" "$out/resource-integrity.json"
printf 'Resource staging ready: %s\n' "$out"
