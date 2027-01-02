# Round 1: the real app beside the board a fresh Windows brings (its line in the settings), then the board's update.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "screen $([Disp]::Set(1920, 1440))"; Clear-Desk; & tzutil.exe /s 'W. Europe Standard Time'
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "Windows $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR) $($v.BuildLabEx)"; "board $((Get-AppxPackage *WebExperience*).Version)"
Stop-Service w32time -ErrorAction SilentlyContinue; Set-Service w32time -StartupType Disabled; $real = Get-Date; $sw = [Diagnostics.Stopwatch]::StartNew(); Set-Date '2026-11-16 08:30' | Out-Null
Install; Start-App; Steps; Start-Sleep 12; Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 5; Shot '0-old-board'; Names (App) | ? { $_ -match 'Widget' }; "board then $((Get-AppxPackage *WebExperience*).Version)"
Close-App; Set-Date ($real + $sw.Elapsed) | Out-Null; "$(Get-Date)"
function Now { ('*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version)" }) -join ', ' }; "before: $(Now)"; $w = [Diagnostics.Stopwatch]::StartNew(); $old = (Get-AppxPackage *WebExperience*).Version
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $m = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallManager, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]::new()
  $as = [System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  $type = [Windows.ApplicationModel.Store.Preview.InstallControl.AppInstallItem, Windows.ApplicationModel.Store.Preview, ContentType = WindowsRuntime]
  foreach ($i in 1..3) { foreach ($id in '9MSSGKG348SP', '9N3RK8ZV2ZR8') { try { $task = $as.MakeGenericMethod($type).Invoke($null, @($m.StartAppInstallAsync($id, '', ($id -eq '9MSSGKG348SP'), $false))); [void]$task.Wait(30000) } catch { "$id $_" } }
  $t = [Diagnostics.Stopwatch]::StartNew(); while ($t.Elapsed.TotalSeconds -lt 90 -and -not ((Get-AppxPackage *WidgetsPlatformRuntime*) -and (Get-AppxPackage *WebExperience*).Version -ne $old)) { Start-Sleep 2 }; "after $([int]$w.Elapsed.TotalSeconds) s: $(Now)"; if ((Get-AppxPackage *WidgetsPlatformRuntime*) -and (Get-AppxPackage *WebExperience*).Version -ne $old) { break } }
Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3; Clear-Desk; Keys 0x5B, 0x57; Start-Sleep 8; Shot '1-board'; Click 255 135; Start-Sleep 5; Shot '2-picker'; (Names (Board)) -match 'ListItem' | Select-Object -First 12
