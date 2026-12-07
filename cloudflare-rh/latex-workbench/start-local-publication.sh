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
docker compose --profile texlive up -d --no-build --pull never latex texlive
backend="$(docker compose --profile texlive ps -q texlive)"
frontend="$(docker compose --profile texlive ps -q latex)"
[[ -n "$backend" && -n "$frontend" ]]
network="$(docker inspect --format '{{json .NetworkSettings.Networks}}' "$backend" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert len(d)==1, "Resource backend must have exactly one network"; print(next(iter(d)))')"
[[ -n "$network" && "$(docker network inspect --format '{{.Internal}}' "$network")" == true ]]
docker inspect --format '{{json .NetworkSettings.Networks}}' "$frontend" | python3 -c 'import json,sys; assert sys.argv[1] in json.load(sys.stdin), "Same-origin proxy must share the resource network"' "$network"
docker inspect --format '{{json .HostConfig.PortBindings}}' "$backend" | python3 -c 'import json,sys; assert not json.load(sys.stdin), "Backend must not publish host ports"'
docker inspect --format '{{json .HostConfig.PortBindings}}' "$frontend" | python3 -c 'import json,sys; assert json.load(sys.stdin)=={"80/tcp":[{"HostIp":"127.0.0.1","HostPort":"4173"}]}, "Unexpected frontend port binding"'
echo 'Verified local image startup without build/pull; resource backend is internal-only.'
echo 'Open http://127.0.0.1:4173/texlyre/rhmath-quick/ after resource service is healthy.'
