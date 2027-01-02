. $PSScriptRoot\common.ps1
node apps/desktop/scripts/dist-store.mjs --placeholder-identity 2>&1 | Tee-Object out\dist-store.txt; Check 'dist:store and its checks' ($LASTEXITCODE -eq 0)
$d = 'artifacts\desktop-store\unpacked'; Copy-Item $d\AppxManifest.xml out\
# Developer mode, the unpacked folder registered as it is: nothing is signed.
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; Set-ItemProperty $k AllowDevelopmentWithoutDevLicense 1 -Type DWord
Remove-Item "$d\AppxBlockMap.xml", "$d\[[]Content_Types].xml" -ErrorAction SilentlyContinue
Add-AppxPackage -Register "$PWD\$d\AppxManifest.xml"; $p = Get-AppxPackage *StudiumAutopilot*; Check "registered $($p.PackageFullName)" ([bool]$p)
CheckLinks
$p | Remove-AppxPackage; Done
