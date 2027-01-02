# Round 7: the bar's button by its place, how long the runtime takes, then our four widgets.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Clear-Desk
function Now { ('*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version)" }) -join ', ' }
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
Up; $w = [Diagnostics.Stopwatch]::StartNew(); Click 754 96; Start-Sleep 4; Shot '1-pressed'
while ($w.Elapsed.TotalSeconds -lt 45 -and -not (Get-AppxPackage *WidgetsPlatformRuntime*)) { Start-Sleep 1 }; "after $([int]$w.Elapsed.TotalSeconds) s: $(Now)"; Shot '2-after'
Get-Process WinStore.App, ApplicationFrameHost -ErrorAction SilentlyContinue | % { "$($_.ProcessName) $($_.MainWindowTitle)" }
if (-not (Get-AppxPackage *WidgetsPlatformRuntime*)) { 'asked from the Store by the script'
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $m = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallManager, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]::new()
  $as = [System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  $type = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallItem, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]
  $task = $as.MakeGenericMethod($type).Invoke($null, @($m.StartAppInstallAsync('9N3RK8ZV2ZR8', '', $false, $false))); [void]$task.Wait(30000)
  while ($w.Elapsed.TotalSeconds -lt 100 -and -not (Get-AppxPackage *WidgetsPlatformRuntime*)) { Start-Sleep 1 }; "after $([int]$w.Elapsed.TotalSeconds) s: $(Now)" }
Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3; Up; Start-Sleep 5; Shot '3-board'; Click 255 135; Start-Sleep 5; Shot '4-picker'; Names (Board) | ? { $_ -match 'ListItem|Button|Tab|Group' } | Select-Object -First 30
