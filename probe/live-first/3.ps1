# Round 3: the normal installer's case: an app without a package, then a package that only points at the app's folder.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Picker($n) { Clear-Desk; if (-not (Board)) { Keys 0x5B, 0x57; Start-Sleep 6 }; Click 255 150; Start-Sleep 4; Shot $n; (Names (Board)) -match 'ListItem' -notmatch 'Probe Klein' }
$d = 'C:\ext'; New-Item -ItemType Directory -Force "$d" | Out-Null; Copy-Item C:\real\app $d -Recurse -Force
Get-AppxPackage Probe.Real | Remove-AppxPackage; Start-Sleep 2
$c = 'HKCU:\Software\Classes\CLSID\{3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036}\LocalServer32'; New-Item -Force $c | Out-Null; Set-Item $c '"C:\ext\app\widgets.exe"'
'== without a package: the class is registered in the registry'; try { $o = [Activator]::CreateInstance([Type]::GetTypeFromCLSID('3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036')); "Windows starts it: $(@(Get-Process widgets | ? { $_.Path -like 'C:\ext*' }).Count)" } catch { "$_" }
Picker '1-without-package'; Keys 0x1B; Start-Sleep 1; if (Board) { Keys 0x5B, 0x57; Start-Sleep 2 }
Remove-Item -Recurse 'HKCU:\Software\Classes\CLSID\{3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036}'; Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\ext*' } | Stop-Process -Force
'== a package with the app outside it'; New-Item -ItemType Directory -Force C:\sparse | Out-Null; Copy-Item "$Probe\real\sparse\*" C:\sparse -Recurse -Force
try { Add-AppxPackage -Register C:\sparse\AppxManifest.xml -ExternalLocation $d -ErrorAction Stop } catch { "$_" }; Get-AppxPackage Probe.Sparse | % { "$($_.PackageFullName) $($_.Status) $($_.SignatureKind)" }; Start-Sleep 3
Picker '2-sparse'; Press '^Sparse Probe$' (Board); Start-Sleep 2; Press '^Pin$' (Board); Start-Sleep 5; Shot '3-sparse-pinned'
Get-Process widgets -ErrorAction SilentlyContinue | % { "$($_.Path)" }
Get-AppxPackage Probe.Sparse | Remove-AppxPackage
