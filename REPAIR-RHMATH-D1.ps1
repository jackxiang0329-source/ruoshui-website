$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Push-Location -LiteralPath $PSScriptRoot
$exitCode=1
try {
    Write-Host 'RHMath D1 binding repair - reuse the completed dist-rh build' -ForegroundColor Cyan
    if (-not (Test-Path 'dist-rh/open-math-release.json' -PathType Leaf)) { throw 'Missing dist-rh build. Extract this repair into the previously built RHMath source folder.' }
    $release=Get-Content 'dist-rh/open-math-release.json' -Raw | ConvertFrom-Json
    $revision=[string]$release.revision
    if ($revision -notmatch '^[a-f0-9]{40}$' -or $release.openMathSchema -ne '0009') { throw 'Invalid release metadata.' }
    $env:CLOUDFLARE_ACCOUNT_ID='8c62cf1d29c28e8dab672f4fdf84a0f9'
    $env:RHMATH_D1_DATABASE_ID='1e90aba1-0dd7-4978-bb35-24b929a4dca7'
    Write-Host "Reuse build: $revision. No rebuild, no SQL migrations."
    if ((Read-Host 'Redeploy only rhmath.pages.dev with verified DB binding? Type Y') -ne 'Y') { exit 0 }
    $secret=Read-Host 'Cloudflare API Token (hidden)' -AsSecureString
    try { $env:CLOUDFLARE_API_TOKEN=([System.Net.NetworkCredential]::new('', $secret)).Password.Trim() }
    finally { $secret.Dispose() }
    if ([string]::IsNullOrWhiteSpace($env:CLOUDFLARE_API_TOKEN) -or $env:CLOUDFLARE_API_TOKEN.Length -lt 16) { throw 'Incomplete token.' }
    & node.exe scripts/deploy/publish-rh-pages.mjs --revision $revision
    if ($LASTEXITCODE -ne 0) { throw "Repair or acceptance failed: $LASTEXITCODE" }
    $exitCode=0
} catch { Write-Host $_.Exception.Message -ForegroundColor Red }
finally { Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue; Pop-Location }
exit $exitCode
