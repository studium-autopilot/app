. $PSScriptRoot\common.ps1
try { Set-DisplayResolution -Width 1600 -Height 900 -Force -ErrorAction Stop } catch { Say "resolution stays: $_" }
choco install ffmpeg -y --no-progress | Select-Object -Last 2
pnpm --filter '@studium-autopilot/desktop' run build -- --web; Check 'build' ($LASTEXITCODE -eq 0)
node -e "require(require.resolve('esbuild',{paths:['apps/desktop']})).buildSync({entryPoints:['probe/uni.ts'],bundle:true,platform:'node',format:'cjs',outfile:'out-uni.cjs'})"; Check 'the invented university' ($LASTEXITCODE -eq 0)
# The university's servers don't exist for this machine from here on: nothing the app tries can reach a real one.
$uniHosts = 'mailserv', 'smtpserv', 'ovidius', 'idp', 'alma', 'www', 'uni' | % { "$_.uni-tuebingen.de" }; $uniHosts += 'uni-tuebingen.de'
Add-Content "$env:SystemRoot\System32\drivers\etc\hosts" ($uniHosts | % { "`r`n0.0.0.0 $_" }); ipconfig /flushdns | Out-Null
$open = $uniHosts | ? { ([Net.Dns]::GetHostAddresses($_) | % { "$_" }) -ne '0.0.0.0' }; Check "no university server can be reached ($open)" (-not $open); if ($open) { Done }
node probe/tap.mjs 2>&1 | Tee-Object out\tap.txt; Check 'one click, one login' ($LASTEXITCODE -eq 0); Done
