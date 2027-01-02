# Round 20: the normal installer: does the board list an app without a package, and a package that only points at the app's folder?
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Fresh { Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3; Up; Start-Sleep 4; Wheel 190 500 20; Click 315 166; Start-Sleep 5 }
function Listed($n) { Shot $n; (Names (Board)) -match "ListItem '" -replace "' .*", "'" | Select-Object -First 12 }
$id = '{3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036}'; Get-AppxPackage Probe.Real | Remove-AppxPackage; Get-Process widgets -ErrorAction SilentlyContinue | Stop-Process -Force
New-Item -ItemType Directory -Force C:\ext | Out-Null; Copy-Item C:\real\app C:\ext -Recurse -Force; Copy-Item C:\real\Microsoft.Windows.Widgets.winmd C:\ext
'== an app without a package, its class in the registry'; $c = "HKCU:\Software\Classes\CLSID\$id\LocalServer32"; New-Item -Force $c | Out-Null; Set-Item $c '"C:\ext\app\widgets.exe"'
try { $o = [Activator]::CreateInstance([Type]::GetTypeFromCLSID($id.Trim('{}'))); "Windows starts the program: $(@(Get-Process widgets | ? { $_.Path -like 'C:\ext*' }).Count)" } catch { "$_" }
Fresh; Listed '1-without-package'; Remove-Item -Recurse "HKCU:\Software\Classes\CLSID\$id"; Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\ext*' } | Stop-Process -Force
'== a package that points at the app'; New-Item -ItemType Directory -Force C:\sparse | Out-Null; Copy-Item "$Probe\real\sparse\*" C:\sparse -Recurse -Force; Copy-Item C:\real\Microsoft.Windows.Widgets.winmd C:\sparse
try { Add-AppxPackage -Register C:\sparse\AppxManifest.xml -ExternalLocation C:\ext -ErrorAction Stop } catch { "$_" }; Get-AppxPackage Probe.Sparse | % { "$($_.PackageFullName) $($_.Status) signed: $($_.SignatureKind)" }
Fresh; Listed '2-sparse'; Press '^Sparse Probe$' (Board); Start-Sleep 2; Press '^Pin$' (Board); Start-Sleep 6; Shot '3-pinned'; Get-Process widgets -ErrorAction SilentlyContinue | % { "  runs: $($_.Path)" }
