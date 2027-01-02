. $PSScriptRoot\common.ps1
try { Set-DisplayResolution -Width 1600 -Height 900 -Force -ErrorAction Stop } catch { Say "resolution stays: $_" }
choco install ffmpeg -y --no-progress | Select-Object -Last 2
$version = (Get-Content made\version.txt).Trim(); (Get-Content apps\desktop\package.json -Raw).Replace('"version": "0.0.0"', "`"version`": `"$version`"") | Set-Content apps\desktop\package.json -Encoding ascii
$env:SA_TEST_PAGE_SITE = 'http://127.0.0.1:8787'; $env:SA_TEST_PAGE_CERTIFICATE = "$PWD\made\certificate.pem"
pnpm --filter '@studium-autopilot/desktop' run build -- --web; Check 'build' ($LASTEXITCODE -eq 0)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
node probe/fixes.mjs 2>&1 | Tee-Object out\fixes.txt; Check 'the fixes' ($LASTEXITCODE -eq 0); Done
