#!/usr/bin/env bash
# CI-only: rebuild from the current main if another writer advances it.
set -euo pipefail
case "${1:-}" in
  dedup)
    message='固化全量同源去重结果及历史编号映射'
    outputs=(open-math-source-dedup.json)
    targets=(research-source-dedup.json)
    ;;
  text)
    message='固化全量研究文本去重候选审计及中文翻译队列'
    outputs=(open-math-text-audit.json open-math-translation-queue.json)
    targets=(research-text-audit.json research-translation-queue.json)
    ;;
  *) echo 'Usage: persist-rh-audit.sh dedup|text' >&2; exit 2 ;;
esac
if [[ ${GITHUB_ACTIONS:-} != true || ${GITHUB_REF:-} != refs/heads/main ]]; then
  echo 'Audit persistence requires a main-branch GitHub Actions checkout' >&2
  exit 2
fi
cd "$(git rev-parse --show-toplevel)"
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
for attempt in 1 2 3; do
  git fetch --no-tags origin refs/heads/main
  base=$(git rev-parse FETCH_HEAD)
  git diff --quiet && git diff --cached --quiet || { echo 'Unexpected tracked changes; refusing to rebuild' >&2; exit 1; }
  git checkout --detach "$base"
  echo "Audit attempt $attempt from $base"
  pnpm install --frozen-lockfile
  GITHUB_SHA="$base" node scripts/build-rh.mjs
  if [[ $1 == text ]]; then
    node --input-type=module -e 'import {readFileSync} from "node:fs";import {mergeIndexes} from "./cloudflare-rh/public/open-math-global.js";const read=n=>JSON.parse(readFileSync("dist-rh/"+n+".json","utf8"));const d=mergeIndexes(["open-math-erdos-index","open-math-global-index","open-math-thesis-index"].map(read),read("open-math-formal-manifest"),read("open-math-unsolved-index"),null,read("open-math-research-links"),read("open-math-text-search"));if(d.textCount!==24825||d.sourceDedupBefore!==81393)throw Error("Unexpected joined catalog count");console.log("TEXT_JOIN "+JSON.stringify({textCount:d.textCount,rows:d.rows.length}))'
  fi
  for i in "${!outputs[@]}"; do
    cp "dist-rh/${outputs[$i]}" "cloudflare-rh/vendor/${targets[$i]}"
    git add -- "cloudflare-rh/vendor/${targets[$i]}"
  done
  if git diff --cached --quiet; then
    git fetch --no-tags origin refs/heads/main
    if [[ $(git rev-parse FETCH_HEAD) == "$base" ]]; then
      echo 'Audit output unchanged on current main'; exit 0
    fi
  else
    git commit -m "$message"
    if git push origin HEAD:refs/heads/main; then exit 0; fi
    # A permission/network failure is not a competing writer. Never force push.
    git fetch --no-tags origin refs/heads/main
    remote=$(git rev-parse FETCH_HEAD)
    if [[ $remote == $(git rev-parse HEAD) ]]; then exit 0; fi
    if [[ $remote == "$base" ]]; then echo 'Push failed without main advancing' >&2; exit 1; fi
  fi
  echo "main advanced during audit attempt $attempt; rebuilding rather than rebasing stale artifacts" >&2
done
echo 'main continued advancing; audit not published after three attempts' >&2
exit 1
