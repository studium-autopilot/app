. $PSScriptRoot\common.ps1
try { Set-DisplayResolution -Width 1600 -Height 900 -Force -ErrorAction Stop } catch { Say "resolution stays: $_" }
choco install ffmpeg -y --no-progress | Select-Object -Last 2
pnpm --filter '@studium-autopilot/desktop' run build -- --web; Check 'build' ($LASTEXITCODE -eq 0)
Push-Location apps\connector
pnpm exec wrangler d1 migrations apply DB --local --env dev | Select-Object -Last 3
$w = Start-Process cmd '/c pnpm exec wrangler dev --local --env dev --ip 127.0.0.1 --port 8787 --var LINK_OPEN:12x4 --var APPROVE_IN_APP:on > ..\..\out\wrangler.txt 2>&1' -PassThru -WindowStyle Hidden
Pop-Location
foreach ($i in 1..60) { Start-Sleep 1; if (Listens 8787) { break } }; Check 'our server''s code runs here' (Listens 8787)
node probe/approve.mjs; Check 'approving by link' ($LASTEXITCODE -eq 0)
taskkill /T /F /PID $w.Id | Out-Null; Done
