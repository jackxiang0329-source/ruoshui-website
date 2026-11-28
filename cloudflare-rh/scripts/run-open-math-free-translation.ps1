param(
  [int]$Offset = 0,
  [int]$Limit = 10000,
  [int]$MaxChars = 450000,
  [switch]$Store
)
$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$compose = Join-Path $repoRoot "docker-compose.open-math-free.yml"
$script = Join-Path $repoRoot "cloudflare-rh/scripts/translate-open-math-free.mjs"
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "请先安装并启动 Docker Desktop，然后重试。" }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "请先安装 Node.js 22 或更高版本。" }
if (-not (Test-Path $compose) -or -not (Test-Path $script)) { throw "未找到仓库中的免费翻译文件。" }
Write-Host "启动本机免费英文→中文翻译引擎。第一次启动需要下载模型，请耐心等待。" -ForegroundColor Cyan
docker compose -f $compose up -d
if ($LASTEXITCODE -ne 0) { throw "LibreTranslate 容器启动失败。" }
$ready = $false
for ($i = 0; $i -lt 180; $i++) {
  try {
    $languages = Invoke-RestMethod -Uri "http://127.0.0.1:5000/languages" -TimeoutSec 5
    if ($languages) { $ready = $true; break }
  } catch { Start-Sleep -Seconds 5 }
}
if (-not $ready) { throw "翻译引擎尚未就绪。可运行 docker logs open-math-libretranslate 查看模型下载情况。" }
Write-Host "翻译引擎已就绪。开始批量翻译，译稿保存在仓库根目录 open-math-free-drafts.jsonl。" -ForegroundColor Green
Push-Location $repoRoot
try {
  node $script --self-test
  if ($LASTEXITCODE -ne 0) { throw "离线质检失败。" }
  $cliArgs = @('--offset', $Offset, '--limit', $Limit, '--max-chars', $MaxChars, '--execute')
  if ($Store) {
    if (-not $env:OM_ADMIN_TOKEN) { throw "如需写入本站草稿，请先在当前 PowerShell 设置 OM_ADMIN_TOKEN。" }
    $cliArgs += '--store'
  }
  node $script @cliArgs
  if ($LASTEXITCODE -ne 0) { throw "批量翻译未完整完成。已保存的草稿可续跑，不会重复翻译同版本内容。" }
} finally { Pop-Location }
