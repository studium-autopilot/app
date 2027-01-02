# Round 3: whose are the two widget services? Then the board's own update from the Store, and the cards again.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Who { '*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version) $($_.SignatureKind)" }
  Get-CimInstance Win32_Process | ? { $_.Name -match 'widget|^tool' } | % { "$($_.Name) $($_.ProcessId) parent $($_.ParentProcessId) session $($_.SessionId) $($_.CommandLine) | $($_.ExecutablePath) | $((whoami /groups | Select-String 'Mandatory').Line -replace '\s+', ' ')" } }
Who
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$m = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallManager, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]::new()
$as = [System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$type = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallItem, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]
$old = (Get-AppxPackage *WebExperience*).Version
$task = $as.MakeGenericMethod($type).Invoke($null, @($m.StartAppInstallAsync('9MSSGKG348SP', '', $true, $false))); [void]$task.Wait(40000); "update asked: $($task.Status)"
foreach ($i in 1..40) { if ((Get-AppxPackage *WebExperience*).Version -ne $old) { "updated after $i x 2 s"; break }; Start-Sleep 2 }
Who; Show-Board; Start-Sleep 8; Shot '1-board'; Tool infos; Log | Select-Object -Last 8
