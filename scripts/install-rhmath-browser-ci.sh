#!/usr/bin/env bash
# 共用真实浏览器环境；只在系统工具缺失时安装，绝不跳过真实浏览器测试。
set -euo pipefail
case "${1:-}" in project|engine|lab|standalone) ;; *) echo "Invalid acceptance profile" >&2; exit 2 ;; esac
profile="$1"
venv="/tmp/rhmath-latex-e2e"
if [[ "$profile" == standalone ]]; then
  # Only the two fixed runner-local virtual environments are supported.
  case "${2:-}" in
    "${RUNNER_TEMP:?}/rhmath-latex-venv"|"$RUNNER_TEMP/overlay-venv") venv="$2" ;;
    *) echo "Invalid standalone browser environment" >&2; exit 2 ;;
  esac
elif [[ $# != 1 ]]; then
  echo "Unexpected browser installer argument" >&2; exit 2
fi
# 固定受支持的系统，不伪造平台版本或降级到非固定浏览器。
. /etc/os-release
test "$ID" = ubuntu && test "$VERSION_ID" = 24.04 || { echo "Unsupported browser runner: $ID $VERSION_ID" >&2; exit 1; }
echo "Browser runner: $PRETTY_NAME ($profile)"
packages=()
if [[ "$profile" != lab ]] && ! command -v pdftotext >/dev/null; then packages+=(poppler-utils); fi
if [[ "$profile" == engine ]] && ! command -v ffmpeg >/dev/null; then packages+=(ffmpeg); fi
if [[ "$profile" == engine ]] && { ! command -v xelatex >/dev/null || ! command -v kpsewhich >/dev/null; }; then packages+=(texlive-xetex texlive-fonts-recommended fonts-dejavu-core); fi
if (( ${#packages[@]} )); then
  sudo apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=45 -o Acquire::https::Timeout=45 update
  sudo apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=45 -o Acquire::https::Timeout=45 install -y "${packages[@]}"
fi
# Keep fonttools in the existing overlay environment; do not recreate or clear it.
if [[ ! -x "$venv/bin/python" ]]; then python3 -m venv "$venv"; fi
export PATH="$venv/bin:$PATH"
# 保留各验收原有固定版本；实验室与独立出版1.57，主站1.56。
if [[ "$profile" == lab || "$profile" == standalone ]]; then
  pip install --disable-pip-version-check --timeout 45 --retries 2 playwright==1.57.0
else
  pip install --disable-pip-version-check --timeout 45 --retries 2 playwright==1.56.0
fi
export PLAYWRIGHT_DOWNLOAD_CONNECTION_TIMEOUT=45000
playwright install chromium
smoke() {
  python - <<'PY'
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page()
    page.set_content("<p>RHMath</p>")
    assert page.locator("p").inner_text()=="RHMath"
    browser.close()
PY
}
# Missing system libraries must be remedied; the second smoke test is mandatory.
if ! smoke; then
  playwright install-deps chromium
  smoke
fi
playwright --version
if [[ "$profile" != lab ]]; then pdftotext -v; fi
if [[ "$profile" == engine ]]; then
  ffmpeg -version
  xelatex --version
  kpsewhich --version
fi
