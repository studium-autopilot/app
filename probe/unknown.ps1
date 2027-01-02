. $PSScriptRoot\common.ps1
try { Set-DisplayResolution -Width 1600 -Height 900 -Force -ErrorAction Stop } catch { Say "resolution stays: $_" }
choco install ffmpeg -y --no-progress | Select-Object -Last 2
pnpm --filter '@studium-autopilot/desktop' run build -- --web; Check 'build' ($LASTEXITCODE -eq 0)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
node probe/unknown.mjs 2>&1 | Tee-Object out\unknown.txt; Check 'unknown addresses' ($LASTEXITCODE -eq 0); Done
