#!/usr/bin/env bash
# Start previously staged local resources; never build or pull.
set -euo pipefail
cd "$(dirname "$0")"
[[ $# == 0 ]] || { echo 'Usage: bash start-local-publication.sh' >&2; exit 2; }
: "${RHMATH_TEXMF_ROOT:?Set the absolute path to staged texmf-dist}"
: "${RHMATH_TEXLIVE_RELEASE_FILE:?Set the absolute path to the staged release marker}"
[[ "$RHMATH_TEXMF_ROOT" = /* && "$RHMATH_TEXLIVE_RELEASE_FILE" = /* && -d "$RHMATH_TEXMF_ROOT" && -f "$RHMATH_TEXLIVE_RELEASE_FILE" ]]
grep -Fx 'TeX Live (https://tug.org/texlive) version 2026' "$RHMATH_TEXLIVE_RELEASE_FILE" >/dev/null
[[ -s "$RHMATH_TEXMF_ROOT/busytex-fontindex.txt" ]]
manifest="${RHMATH_RESOURCE_MANIFEST:-$(dirname "$RHMATH_TEXLIVE_RELEASE_FILE")/resource-integrity.json}"
[[ "$manifest" = /* && -f "$manifest" ]]
python3 -B resource_integrity.py verify "$RHMATH_TEXMF_ROOT" "$RHMATH_TEXLIVE_RELEASE_FILE" "$manifest"
# Use the checked-in compose file, not implicit local overrides.
compose=(docker compose -f compose.yaml --profile texlive)
"${compose[@]}" up -d --no-build --pull never --wait --wait-timeout 300 latex texlive
backend="$("${compose[@]}" ps -q texlive)"
frontend="$("${compose[@]}" ps -q latex)"
[[ -n "$backend" && -n "$frontend" ]]
network="$(docker inspect --type container "$backend" "$frontend" | python3 -I local_publication_contract.py)"
[[ -n "$network" && "$(docker network inspect --format '{{.Internal}}' "$network")" == true ]]
echo 'Verified local image startup without build/pull; resource backend is internal-only.'
echo 'Open http://127.0.0.1:4173/texlyre/rhmath-quick/ (resource service reports healthy).'
