. $PSScriptRoot\common.ps1
try { Set-DisplayResolution -Width 1600 -Height 900 -Force -ErrorAction Stop } catch { Say "resolution stays: $_" }
choco install ffmpeg -y --no-progress | Select-Object -Last 2
pnpm --filter '@studium-autopilot/desktop' run build -- --web; Check 'build' ($LASTEXITCODE -eq 0)
node -e "require(require.resolve('esbuild',{paths:['apps/desktop']})).buildSync({entryPoints:['probe/uni.ts'],bundle:true,platform:'node',format:'cjs',outfile:'out-uni.cjs'})"; Check 'the invented university' ($LASTEXITCODE -eq 0)
# The university's servers don't exist for this machine from here on: nothing the app tries can reach a real one.
$uniHosts = 'mailserv', 'smtpserv', 'ovidius', 'idp', 'alma', 'www', 'uni' | % { "$_.uni-tuebingen.de" }; $uniHosts += 'uni-tuebingen.de'
Add-Content "$env:SystemRoot\System32\drivers\etc\hosts" ($uniHosts | % { "`r`n0.0.0.0 $_" }); ipconfig /flushdns | Out-Null
$open = $uniHosts | ? { ([Net.Dns]::GetHostAddresses($_) | % { "$_" }) -ne '0.0.0.0' }; Check "no university server can be reached ($open)" (-not $open); if ($open) { Done }
Add-Content "$env:SystemRoot\System32\drivers\etc\hosts" "`r`n127.0.0.1 dav.example.org`r`n127.0.0.1 other.example.org`r`n127.0.0.1 fremd.example.org"; ipconfig /flushdns | Out-Null
$ssl = 'C:\Program Files\Git\usr\bin\openssl.exe'; New-Item -ItemType Directory -Force cert | Out-Null
& $ssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=Probe CA' -keyout cert\ca.key -out cert\ca.pem 2>$null
& $ssl req -newkey rsa:2048 -nodes -subj '/CN=dav.example.org' -keyout cert\key.pem -out cert\req.pem 2>$null
'subjectAltName=DNS:dav.example.org,DNS:other.example.org' | Set-Content cert\ext.txt -Encoding ascii
& $ssl x509 -req -in cert\req.pem -CA cert\ca.pem -CAkey cert\ca.key -CAcreateserial -days 2 -extfile cert\ext.txt -out cert\cert.pem 2>$null; Check 'certificate' (Test-Path cert\cert.pem)
& $ssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=fremd.example.org' -addext 'subjectAltName=DNS:fremd.example.org' -keyout cert\fremd.key -out cert\fremd.pem 2>$null
# As a student with a home server does: its own authority goes into Windows, and nothing tells the app.
Import-Certificate cert\ca.pem -CertStoreLocation Cert:\LocalMachine\Root | Out-Null; Check 'Windows trusts the home server' (@(Get-ChildItem Cert:\LocalMachine\Root | ? Subject -eq 'CN=Probe CA').Count -eq 1)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$env:PART = 'rule'; node probe/server.mjs 2>&1 | Tee-Object out\server.txt; Check 'the own server' ($LASTEXITCODE -eq 0); Done
