# Round 1 (set-up): Microsoft's runtime from the Store, the small provider built and registered here, the board open, its picker.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$m = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallManager, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]::new()
$as = [System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$type = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallItem, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]
$task = $as.MakeGenericMethod($type).Invoke($null, @($m.StartAppInstallAsync('9N3RK8ZV2ZR8', '', $false, $false))); [void]$task.Wait(60000)
foreach ($i in 1..60) { if (Get-AppxPackage Microsoft.WidgetsPlatformRuntime) { break }; Start-Sleep 2 }
'*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version)" }
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; Set-ItemProperty $k AllowDevelopmentWithoutDevLicense 1 -Type DWord
& powershell -NoProfile -ExecutionPolicy Bypass -File "$Probe\fx\build.ps1" -Out C:\fx\app; "built $LASTEXITCODE"
New-Item -ItemType Directory -Force C:\fx\Public | Out-Null; Copy-Item "$env:TEMP\w\metadata\Microsoft.Windows.Widgets.winmd" C:\fx; Copy-Item "$Probe\live\package\*" C:\fx -Recurse -Force
Copy-Item C:\fx\app\widgets.exe C:\fx\app\tool.exe
Add-AppxPackage -Register C:\fx\AppxManifest.xml; $p = Get-AppxPackage Probe.Widgets; "$($p.PackageFullName) $($p.Status)"
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command C:\fx\app\widgets.exe -Args 'check'
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command C:\fx\app\widgets.exe -Args 'write C:\fx\entries.json'; Start-Sleep 4; Log
Clear-Desk; Keys 0x5B, 0x57; Start-Sleep 12; Shot '1-board'
foreach ($page in 1, 2, 3, 4) {
  if (-not (Board)) { Keys 0x5B, 0x57; Start-Sleep 5 }
  Click 255 150; Start-Sleep 3; Press '^Widget Probe$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 1; Press '^Pin$' (Board); Start-Sleep 2 }
Shot '2-pinned'; Log
