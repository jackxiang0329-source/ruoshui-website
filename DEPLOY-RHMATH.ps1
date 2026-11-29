$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Push-Location -LiteralPath $PSScriptRoot
$exitCode=1
try {
    Write-Host 'RHMath 完整源码一键部署（仅部署 rhmath.pages.dev）' -ForegroundColor Cyan
    if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { throw '请安装 Node.js 22 LTS。' }
    if (-not (Get-Command npx.cmd -ErrorAction SilentlyContinue)) { throw '未找到 npx，请安装完整 Node.js。' }
    $nodeVersionText = (& node.exe --version)
    if ($LASTEXITCODE -ne 0 -or $nodeVersionText -notmatch '^v?(\d+)\.') { throw '无法读取 Node.js 版本，请重新安装 Node.js 22 LTS 或更高版本。' }
    $nodeMajor = [int]$Matches[1]
    if ($nodeMajor -lt 22) { throw "需要 Node.js 22 或更高版本；当前版本：$nodeVersionText" }
    $env:CLOUDFLARE_ACCOUNT_ID = '8c62cf1d29c28e8dab672f4fdf84a0f9'
    $env:RHMATH_D1_DATABASE_ID = '1e90aba1-0dd7-4978-bb35-24b929a4dca7'
    foreach ($file in @('scripts/build-rh.mjs','scripts/deploy/deploy-rh-token.mjs','scripts/check-rhmath-production.mjs','cloudflare-rh/src/worker.js','cloudflare-rh/migrations/0009_open_math_sources.sql','cloudflare-rh/vendor/formal-snapshot.json.gz','cloudflare-rh/public/open-math-text/manifest.json','cloudflare-rh/public/open-math-local-targets.json')) {
        if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $file) -PathType Leaf)) { throw "压缩包不完整：缺少 $file" }
    }
    $shards = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'cloudflare-rh/public/open-math-text') -File | Where-Object { $_.Name -match '^(mo|oeis)-\d{2}\.json$' })
    if ($shards.Count -ne 128) { throw "数学语料分片不完整：$($shards.Count)/128" }
    if ((Split-Path -Leaf $PSScriptRoot) -match '^ruoshui-website-([a-f0-9]{40})$') { $env:RHMATH_RELEASE_REVISION=$Matches[1] }
    elseif (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.git')) -and -not $env:RHMATH_RELEASE_REVISION) {
        $env:RHMATH_RELEASE_REVISION=Read-Host '文件夹已改名，请填写原始 ZIP 对应的完整 Git 提交 SHA'
    }
    Write-Host '源码及128个语料分片已找到，无需另行下载源码。'
    Write-Host '请输入重新签发且拥有 Pages Write、D1 Read/Write 权限的令牌。账户 ID 和 D1 ID 已预填；若生产 DB 绑定缺失，脚本会尝试自动添加。'
    $secret = Read-Host 'Cloudflare API Token（隐藏输入）' -AsSecureString
    $credential = [System.Net.NetworkCredential]::new('', $secret)
    $tokenText = $credential.Password
    if ([string]::IsNullOrWhiteSpace($tokenText) -or $tokenText.Trim().Length -lt 16) {
        $credential = $null
        $secret.Dispose()
        throw '没有读取到完整令牌。请重新运行部署脚本，并粘贴 Cloudflare API Token 本身（不要粘贴 curl 命令）。'
    }
    $env:CLOUDFLARE_API_TOKEN = $tokenText.Trim()
    $tokenText = $null
    $credential = $null
    $secret.Dispose()
    if ([string]::IsNullOrWhiteSpace($env:CLOUDFLARE_API_TOKEN)) { throw '令牌为空。' }
    Write-Host '已预填账户 ID 与 D1 数据库 ID；部署前会核对 rhmath 生产项目及 DB 绑定。'
    Remove-Item Env:RHMATH_DEPLOY_CONFIRMED -ErrorAction SilentlyContinue
    & node.exe scripts/deploy/deploy-rh-token.mjs --deploy
    if ($LASTEXITCODE -ne 0) { throw "部署脚本退出码 $LASTEXITCODE" }
    $exitCode=0
} catch { Write-Host ("部署未完成：" + $_.Exception.Message) -ForegroundColor Red; Write-Host '保留终端错误信息，不要发送完整令牌。' }
finally {
    Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue
    Pop-Location
}
exit $exitCode
